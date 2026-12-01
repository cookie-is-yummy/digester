import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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

/** After this long without scrolling, the item in focus is the one shown. */
const SETTLE_MS = 160;
/** After this long without scrolling, the person is watching: the carousel eases out of focus. */
const REST_MS = 1800;

/** The shown item blurs away, and the next blurs in a moment after, as the loading status's lines do. */
const OUT = { duration: 0.4, ease: [0.45, 0, 0.55, 1] as const };
const IN = { duration: 0.6, delay: 0.18, ease: [0.2, 0.6, 0.3, 1] as const };

/**
 * What a search found, one at a time: the item in focus in the media
 * carousel (docked at the right edge) plays in the space beside it.
 * Scrolling anywhere, over the player too, turns the carousel and snaps to
 * the next item; once it comes to rest, the shown item blurs out and the new
 * one blurs in. While the person watches (no scrolling for a moment, or
 * they've clicked into the player), the carousel eases aside, a little out
 * of focus; scrolling or pointing at it brings it back.
 */
export function FeedViewer({ items, feedback = {}, onFeedback }: FeedViewerProps) {
  const indexRef = useRef(0);
  const [shown, setShown] = useState(0);
  const [resting, setResting] = useState(false);
  const settleTimer = useRef(0);
  const restTimer = useRef(0);

  const restLater = useCallback(() => {
    window.clearTimeout(restTimer.current);
    restTimer.current = window.setTimeout(() => setResting(true), REST_MS);
  }, []);

  const onActivity = useCallback(() => {
    setResting(false);
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => setShown(indexRef.current), SETTLE_MS);
    restLater();
  }, [restLater]);

  const onIndexChange = useCallback((i: number) => {
    indexRef.current = i;
  }, []);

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
      window.clearTimeout(settleTimer.current);
      window.clearTimeout(restTimer.current);
    };
  }, [restLater]);

  const item = items[Math.min(shown, items.length - 1)];

  return (
    <MediaCarousel
      items={items}
      onIndexChange={onIndexChange}
      onActivity={onActivity}
      onOpen={(_, i) => setShown(i)}
      resting={resting}
    >
      <div className="sd-viewer">
        <AnimatePresence initial={false}>
          {item && (
            <motion.div
              key={item.id}
              className="sd-viewer__item"
              initial={{ opacity: 0, filter: 'blur(6px)' }}
              animate={{ opacity: 1, filter: 'blur(0px)', transition: IN }}
              exit={{ opacity: 0, filter: 'blur(6px)', transition: OUT }}
            >
              <MediaEmbedCard item={item} feedback={feedback[item.id] ?? null} onFeedback={(value) => onFeedback?.(item, value)} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MediaCarousel>
  );
}
