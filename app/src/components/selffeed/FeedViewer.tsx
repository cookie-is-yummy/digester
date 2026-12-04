import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MediaCarousel, type MediaCarouselHandle } from '../carousel/MediaCarousel';
import { slotsOf } from '../carousel/slots';
import { MediaEmbedCard } from '../embed/MediaEmbedCard';
import type { EmbedFeedback, EmbedItem } from '../embed/types';
import './FeedViewer.css';

export type FeedViewerProps = {
  items: readonly EmbedItem[];
  /** How the person rated each suggestion, by item id. */
  feedback?: Readonly<Record<string, EmbedFeedback | undefined>>;
  onFeedback?: (item: EmbedItem, feedback: EmbedFeedback | null) => void;
  /**
   * What waits past the last item: scrolling on from it comes to an empty
   * stop showing this (e.g. FeedEndPrompt). `back()` springs back to the
   * last item, with a bounce. `active` is true while the carousel is at
   * rest on the end (so its keys, Enter and Esc, apply). Without it the
   * last item is the end.
   */
  end?: (controls: { back: () => void; active: boolean }) => ReactNode;
  /** More are being found for the end: skeleton thumbnails carry the wheel on past the last item. */
  endLoading?: boolean;
  /** Scrolling has gone on past the last item, into the end (called on every frame there): e.g. to ask for the next page. */
  onReachEnd?: () => void;
  /**
   * An empty stop before each of these items (by index), e.g. where one
   * search's results end and the next one's begin, showing `between(i)` for
   * the stop before item i. `back()` springs back to the item before it,
   * `forward()` on to the item after it.
   */
  breaks?: readonly number[];
  between?: (before: number, controls: { back: () => void; forward: () => void; active: boolean }) => ReactNode;
  /** The item to start on, by id (default the first). */
  startAt?: string;
  /** Called once the carousel comes to rest on an item (null: on an empty stop). */
  onFocusChange?: (item: EmbedItem | null) => void;
  /** Videos, songs and episodes start playing as they come to rest in focus, where the site allows it. */
  autoplay?: boolean;
  /**
   * Called on every frame of scrolling with how far through the items the
   * person is, 0 to 1 (1 on the last), e.g. for FeedProgress.
   */
  onProgress?: (fraction: number) => void;
};

/** After this long without scrolling, the person is watching: the carousel eases out of focus. */
const REST_MS = 1800;
/** How far into the stop past the last item (in items) counts as reaching the end. */
const REACH_END = 0.3;
/** Closer than this to the focus (in items) counts as in it: no blur, no offset. */
const AT_REST = 0.01;

/**
 * How an item beside the carousel looks `t` items from the focus (negative:
 * above, already passed): faded and blurred more the further it is, gone a
 * whole item away. Its offset is `t` times --sd-viewer-travel (CSS).
 */
function look(t: number): { opacity: number; blur: number } {
  const d = Math.min(1, Math.abs(t));
  return { opacity: Math.pow(1 - d, 1.6), blur: d * 10 };
}

/** How far through `count` items `position` is: the first one shows a start, the last a full line. */
function progressAt(position: number, count: number): number {
  return count > 0 ? Math.min(1, (position + 1) / count) : 0;
}

/** Indexes of the items within one step of `position`: the one it's on, or the two it's between. */
function near(position: number, count: number): [number, number] {
  const last = Math.max(0, count - 1);
  const p = Math.abs(position - Math.round(position)) < AT_REST ? Math.round(position) : position;
  return [Math.min(last, Math.max(0, Math.floor(p))), Math.min(last, Math.max(0, Math.ceil(p)))];
}

/**
 * What a search found, one at a time: the item in focus in the media
 * carousel (docked at the right edge) plays in the space beside it, centred
 * under the query bar where the carousel leaves room.
 *
 * The item moves with the carousel, frame by frame: scrolling a little
 * (anywhere, over the player too) lifts it a little, fading and blurring it,
 * and the next one rises in from below as the carousel brings it in; going
 * back, the other way. Only the one in focus once the carousel comes to rest
 * loads its player; one passing by shows its poster.
 *
 * While the person watches (no scrolling for a moment, or they've clicked
 * into the player), the carousel eases aside, a little out of focus;
 * scrolling or pointing at it brings it back.
 */
export function FeedViewer({
  items,
  feedback = {},
  onFeedback,
  end,
  endLoading = false,
  onReachEnd,
  breaks,
  between,
  startAt,
  onFocusChange,
  autoplay = false,
  onProgress,
}: FeedViewerProps) {
  const breaksKey = breaks?.join(',') ?? '';
  const slots = useMemo(() => slotsOf(items.length, breaks), [items.length, breaksKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { slotOf, itemAt } = slots;
  /** The stop of the last item, and past it the end's. */
  const lastSlot = slotOf[items.length - 1] ?? 0;
  const [start] = useState(() => {
    const i = startAt ? items.findIndex((item) => item.id === startAt) : -1;
    return i === -1 ? 0 : slotOf[i];
  });
  const positionRef = useRef(start);
  const [pair, setPair] = useState<[number, number]>([start, start]);
  /** Where the carousel last came to rest: the item there is the one whose player is loaded (none on an empty stop). */
  const [rest, setRest] = useState(start);
  const playing = items[itemAt[rest] ?? -1]?.id;
  const [resting, setResting] = useState(false);
  const restTimer = useRef(0);
  const layers = useRef(new Map<number, HTMLDivElement>());
  const carousel = useRef<MediaCarouselHandle>(null);
  /** Places to stop at: each item, the empty stops between, and the end if there is one. */
  const stops = itemAt.length + (end ? 1 : 0);

  // Items added after the first list came in fade in where they land (data-arriving).
  const seen = useRef<ReadonlySet<string> | null>(null);
  const arriving = useMemo(() => {
    const before = seen.current;
    return before ? new Set(items.filter((item) => !before.has(item.id)).map((item) => item.id)) : new Set<string>();
  }, [items]);
  useEffect(() => {
    seen.current = new Set(items.map((item) => item.id));
  }, [items]);

  const back = useCallback(() => carousel.current?.bounceTo(lastSlot), [lastSlot]);
  const reachEnd = useRef(onReachEnd);
  useEffect(() => {
    reachEnd.current = onReachEnd;
  });

  /** Places each item beside the carousel for where it is. */
  const paint = useCallback((position: number) => {
    layers.current.forEach((layer, i) => {
      const t = Math.abs(i - position) < AT_REST ? 0 : i - position;
      const { opacity, blur } = look(t);
      layer.style.setProperty('--t', t.toFixed(4));
      layer.style.opacity = opacity.toFixed(3);
      layer.style.filter = t === 0 ? '' : `blur(${blur.toFixed(2)}px)`;
      // The one further off lets the pointer through to the one nearer.
      if (Math.abs(t) >= 0.5) layer.dataset.away = '';
      else delete layer.dataset.away;
    });
  }, []);

  const onPosition = useCallback(
    (position: number) => {
      positionRef.current = position;
      const [lo, hi] = near(position, stops);
      setPair((prev) => (prev[0] === lo && prev[1] === hi ? prev : [lo, hi]));
      paint(position);
      onProgress?.(progressAt(position, lastSlot + 1));
      // A little way into the stop past the last item: the end is reached.
      if (end && position > lastSlot + REACH_END) reachEnd.current?.();
    },
    [stops, paint, onProgress, lastSlot, end],
  );

  // Still past the last item once the list or what the end offers changes (e.g. a page came with nothing new): the end is still reached.
  useEffect(() => {
    if (end && positionRef.current > lastSlot + REACH_END) reachEnd.current?.();
  });

  // A new list (more added) moves the line to where the person now is in it.
  useEffect(() => onProgress?.(progressAt(positionRef.current, lastSlot + 1)), [lastSlot, onProgress]);

  // Items that have just come within reach are placed before they're seen.
  useLayoutEffect(() => paint(positionRef.current), [pair, items, paint]);

  const restLater = useCallback(() => {
    window.clearTimeout(restTimer.current);
    restTimer.current = window.setTimeout(() => setResting(true), REST_MS);
  }, []);

  const onActivity = useCallback(() => {
    setResting(false);
    restLater();
  }, [restLater]);

  // The carousel says which stop is in focus once it comes to rest: the item there plays.
  const focusChange = useRef(onFocusChange);
  useEffect(() => {
    focusChange.current = onFocusChange;
  });
  const onIndexChange = useCallback(
    (i: number) => {
      setRest(i);
      focusChange.current?.(items[itemAt[i] ?? -1] ?? null);
    },
    [items, itemAt],
  );

  useEffect(() => {
    restLater();
    // Clicking into a player moves the keyboard into its frame, and this window loses it.
    const onBlur = () => {
      if (document.activeElement instanceof HTMLIFrameElement) {
        window.clearTimeout(restTimer.current);
        setResting(true);
      }
    };
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.clearTimeout(restTimer.current);
    };
  }, [restLater]);

  const shown = pair[0] === pair[1] ? [pair[0]] : pair;
  const focus = Math.round(positionRef.current);

  /** What stands at a stop: an item, the empty stop before item `before`, or the end. */
  const at = (slot: number) => {
    const i = itemAt[slot];
    if (i !== null && i !== undefined) return { item: items[i], key: items[i].id };
    if (i === null) return { before: itemAt[slot + 1] as number, key: `between-${itemAt[slot + 1]}` };
    return slot === itemAt.length && end ? { end: true, key: 'end' } : null;
  };

  return (
    <MediaCarousel
      items={items}
      end={end ? (endLoading ? 'loading' : true) : false}
      breaks={breaks}
      startAt={start}
      handleRef={carousel}
      onIndexChange={onIndexChange}
      onPosition={onPosition}
      onActivity={onActivity}
      onOpen={(_, i) => setRest(slotOf[i])}
      resting={resting}
    >
      <div className="sd-viewer">
        {shown.map((slot) => {
          const here = at(slot);
          if (!here) return null;
          const { item } = here;
          return (
            <div
              key={here.key}
              ref={(el) => {
                if (el) layers.current.set(slot, el);
                else layers.current.delete(slot);
              }}
              className={item ? 'sd-viewer__item' : 'sd-viewer__item sd-viewer__end'}
              data-arriving={(item && arriving.has(item.id)) || undefined}
              aria-hidden={slot !== focus || undefined}
            >
              {item ? (
                <MediaEmbedCard
                  item={item}
                  feedback={feedback[item.id] ?? null}
                  onFeedback={(value) => onFeedback?.(item, value)}
                  holdPlayer={item.id !== playing}
                  autoplay={autoplay}
                />
              ) : here.end ? (
                end?.({ back, active: rest === slot })
              ) : (
                between?.(here.before as number, {
                  back: () => carousel.current?.bounceTo(slot - 1),
                  forward: () => carousel.current?.bounceTo(slot + 1),
                  active: rest === slot,
                })
              )}
            </div>
          );
        })}
      </div>
    </MediaCarousel>
  );
}
