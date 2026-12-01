import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MediaCarousel } from '../carousel/MediaCarousel';
import { MediaEmbedCard } from '../embed/MediaEmbedCard';
import type { EmbedFeedback, EmbedItem } from '../embed/types';
import './FeedViewer.css';

export type FeedViewerProps = {
  items: readonly EmbedItem[];
  /** How the person rated each suggestion, by item id. */
  feedback?: Readonly<Record<string, EmbedFeedback | undefined>>;
  onFeedback?: (item: EmbedItem, feedback: EmbedFeedback | null) => void;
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
export function FeedViewer({ items, feedback = {}, onFeedback }: FeedViewerProps) {
  const positionRef = useRef(0);
  const [pair, setPair] = useState<[number, number]>([0, 0]);
  /** The item in focus when the carousel last came to rest: the one whose player is loaded. */
  const [playing, setPlaying] = useState<string | undefined>(() => items[0]?.id);
  const [resting, setResting] = useState(false);
  const restTimer = useRef(0);
  const layers = useRef(new Map<number, HTMLDivElement>());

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
      const [lo, hi] = near(position, items.length);
      setPair((prev) => (prev[0] === lo && prev[1] === hi ? prev : [lo, hi]));
      paint(position);
    },
    [items.length, paint],
  );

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
  const onIndexChange = useCallback((i: number) => setPlaying(items[i]?.id), [items]);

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
      onIndexChange={onIndexChange}
      onPosition={onPosition}
      onActivity={onActivity}
      onOpen={(item) => setPlaying(item.id)}
      resting={resting}
    >
      <div className="sd-viewer">
        {shown.map((i) => {
          const item = items[i];
          if (!item) return null;
          return (
            <div
              key={item.id}
              ref={(el) => {
                if (el) layers.current.set(i, el);
                else layers.current.delete(i);
              }}
              className="sd-viewer__item"
              aria-hidden={i !== focus || undefined}
            >
              <MediaEmbedCard
                item={item}
                feedback={feedback[item.id] ?? null}
                onFeedback={(value) => onFeedback?.(item, value)}
                holdPlayer={item.id !== playing}
              />
            </div>
          );
        })}
      </div>
    </MediaCarousel>
  );
}
