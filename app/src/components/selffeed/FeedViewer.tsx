import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MediaCarousel, type MediaCarouselHandle } from '../carousel/MediaCarousel';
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
export function FeedViewer({ items, feedback = {}, onFeedback, end, autoplay = false, onProgress }: FeedViewerProps) {
  const positionRef = useRef(0);
  const [pair, setPair] = useState<[number, number]>([0, 0]);
  /** Where the carousel last came to rest: the item there is the one whose player is loaded (none at the end). */
  const [rest, setRest] = useState(0);
  const playing = items[rest]?.id;
  const [resting, setResting] = useState(false);
  const restTimer = useRef(0);
  const layers = useRef(new Map<number, HTMLDivElement>());
  const carousel = useRef<MediaCarouselHandle>(null);
  /** Places to stop at: each item, and the end if there is one. */
  const stops = items.length + (end ? 1 : 0);

  // Items added after the first list came in fade in where they land (data-arriving).
  const seen = useRef<ReadonlySet<string> | null>(null);
  const arriving = useMemo(() => {
    const before = seen.current;
    return before ? new Set(items.filter((item) => !before.has(item.id)).map((item) => item.id)) : new Set<string>();
  }, [items]);
  useEffect(() => {
    seen.current = new Set(items.map((item) => item.id));
  }, [items]);

  const back = useCallback(() => carousel.current?.bounceTo(items.length - 1), [items.length]);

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
      onProgress?.(progressAt(position, items.length));
    },
    [stops, paint, onProgress, items.length],
  );

  // A new list (more added) moves the line to where the person now is in it.
  useEffect(() => onProgress?.(progressAt(positionRef.current, items.length)), [items.length, onProgress]);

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

  // The carousel says which item is in focus once it comes to rest: that one plays.
  const onIndexChange = useCallback((i: number) => setRest(i), []);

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

  return (
    <MediaCarousel
      items={items}
      end={end !== undefined}
      handleRef={carousel}
      onIndexChange={onIndexChange}
      onPosition={onPosition}
      onActivity={onActivity}
      onOpen={(_, i) => setRest(i)}
      resting={resting}
    >
      <div className="sd-viewer">
        {shown.map((i) => {
          const item = items[i];
          const atEnd = i === items.length && end;
          if (!item && !atEnd) return null;
          return (
            <div
              key={item ? item.id : 'end'}
              ref={(el) => {
                if (el) layers.current.set(i, el);
                else layers.current.delete(i);
              }}
              className={item ? 'sd-viewer__item' : 'sd-viewer__item sd-viewer__end'}
              data-arriving={(item && arriving.has(item.id)) || undefined}
              aria-hidden={i !== focus || undefined}
            >
              {item ? (
                <MediaEmbedCard
                  item={item}
                  feedback={feedback[item.id] ?? null}
                  onFeedback={(value) => onFeedback?.(item, value)}
                  holdPlayer={item.id !== playing}
                  autoplay={autoplay}
                />
              ) : (
                end?.({ back, active: rest === items.length })
              )}
            </div>
          );
        })}
      </div>
    </MediaCarousel>
  );
}
