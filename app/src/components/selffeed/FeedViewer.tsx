import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type Variants } from 'motion/react';
import { scaled } from '../../styles/scale';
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

/** The shown item blurs away, and the next blurs in a moment after, as the loading status's lines do. */
const OUT = { duration: 0.45, ease: [0.45, 0, 0.55, 1] as const };
const IN = { duration: 0.65, delay: 0.16, ease: [0.2, 0.6, 0.3, 1] as const };
/** How far (design px) the items travel as they swap: the old one leaves this far, the new one comes from this far. */
const TRAVEL = 48;
const BLUR = 'blur(8px)';

/**
 * The swap follows the scroll: going on to a later item, the shown one
 * drifts up and away and the next rises in from below; going back, the
 * other way. `dir` is 1 going on, -1 going back.
 */
const SWAP: Variants = {
  enter: (dir: number) => ({ opacity: 0, y: scaled(TRAVEL) * dir, filter: BLUR }),
  shown: { opacity: 1, y: 0, filter: 'blur(0px)', transition: IN },
  leave: (dir: number) => ({ opacity: 0, y: -scaled(TRAVEL) * dir, filter: BLUR, transition: OUT }),
};

/**
 * What a search found, one at a time: the item in focus in the media
 * carousel (docked at the right edge) plays in the space beside it.
 * Scrolling anywhere, over the player too, turns the carousel and snaps to
 * the next item; once it comes to rest, the shown item drifts away, blurring
 * out, and the new one blurs in behind it, both moving the way the
 * thumbnails did (up when going on, down when going back). While the person watches (no scrolling for a moment, or
 * they've clicked into the player), the carousel eases aside, a little out
 * of focus; scrolling or pointing at it brings it back.
 */
export function FeedViewer({ items, feedback = {}, onFeedback }: FeedViewerProps) {
  const indexRef = useRef(0);
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    itemsRef.current = items;
  }, [items]);
  /** The item on show, by id (so it stays put when items are added), and which way the last swap went. */
  const [shown, setShown] = useState<{ id: string | undefined; dir: 1 | -1 }>(() => ({ id: items[0]?.id, dir: 1 }));
  const [resting, setResting] = useState(false);
  const restTimer = useRef(0);

  /** Shows the item at `i`, swapping in from below if it comes after the one on show, from above if before. */
  const show = useCallback((i: number) => {
    const next = itemsRef.current[i];
    if (!next) return;
    setShown((prev) => {
      if (prev.id === next.id) return prev;
      const from = itemsRef.current.findIndex((item) => item.id === prev.id);
      return { id: next.id, dir: from === -1 || i > from ? 1 : -1 };
    });
  }, []);

  const restLater = useCallback(() => {
    window.clearTimeout(restTimer.current);
    restTimer.current = window.setTimeout(() => setResting(true), REST_MS);
  }, []);

  const onActivity = useCallback(() => {
    setResting(false);
    restLater();
  }, [restLater]);

  // The carousel says which item is in focus once it comes to rest: that one is shown.
  const onIndexChange = useCallback(
    (i: number) => {
      indexRef.current = i;
      show(i);
    },
    [show],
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

  // The one on show, or, if it has gone from the list, the one in focus.
  const item = items.find((it) => it.id === shown.id) ?? items[Math.min(indexRef.current, items.length - 1)];

  return (
    <MediaCarousel items={items} onIndexChange={onIndexChange} onActivity={onActivity} onOpen={(_, i) => show(i)} resting={resting}>
      <div className="sd-viewer">
        <AnimatePresence initial={false} custom={shown.dir}>
          {item && (
            <motion.div key={item.id} className="sd-viewer__item" custom={shown.dir} variants={SWAP} initial="enter" animate="shown" exit="leave">
              <MediaEmbedCard item={item} feedback={feedback[item.id] ?? null} onFeedback={(value) => onFeedback?.(item, value)} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MediaCarousel>
  );
}
