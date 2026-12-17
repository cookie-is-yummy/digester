import { useEffect, useRef, useState, type CSSProperties, type UIEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { EmbedInfo } from './embeds';
import { ArrowUpRightGlyph, CloseGlyph } from './glyphs';
import { SiteLogo } from './SiteLogo';
import type { MediaPreview } from './types';
import './MediaPopout.css';
import { scaled } from '../../styles/scale';

export type MediaPopoutProps = {
  open: boolean;
  onClose: () => void;
  /** Shared with the card's thumbnail, which grows into the player. */
  layoutId: string;
  embed: EmbedInfo;
  media: MediaPreview;
  picture?: string;
  logo: string;
  siteName: string;
  /**
   * Scrolling over it (over the player too) goes on to the next item (1) or
   * back to the one before (-1); true if there was one to go to, which then
   * opens in its place. Without it, scrolling does nothing here.
   */
  onStep?: (by: 1 | -1) => boolean;
  /** Handing over to another item's player: this one goes at once, without fading the backdrop, which the next one keeps. */
  handingOver?: boolean;
};

const GROW = { type: 'spring', duration: 0.42, bounce: 0.12 } as const;

/** Room to scroll either way (px): scrolling over the player carries on to here, as a page would. */
const SLACK = 600;
/** How far a scroll goes (px) before it moves to the next item. */
const STEP_AT = 50;
/** A scroll this long (ms) after the last one is a new one: one scroll moves one item, however long its glide. */
const QUIET_MS = 260;

/**
 * A video or reel's own player over the page. The card's thumbnail grows
 * into it, and the player loads over the thumbnail once it is there.
 * Escape, the close button or a click outside shrinks it back. Scrolling
 * moves on to the next item's player, or back to the one before (`onStep`).
 */
export function MediaPopout({ open, onClose, layoutId, embed, media, picture, logo, siteName, onStep, handingOver = false }: MediaPopoutProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);

  // Scrolling: the backdrop scrolls (a scroll over the player is carried on to it, as the player's own page doesn't scroll), and
  // a little way either way is a step; then it's put back in the middle once the scroll is over.
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  });
  // Not until a moment after it opens: a scroll that opened it (from the item before) mustn't carry on past it.
  const wheel = useRef({ armed: false, timer: 0 });
  useEffect(() => {
    if (!open) return;
    const w = wheel.current;
    w.armed = false;
    w.timer = window.setTimeout(() => (w.armed = true), QUIET_MS);
    return () => window.clearTimeout(w.timer);
  }, [open]);
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const w = wheel.current;
    window.clearTimeout(w.timer);
    w.timer = window.setTimeout(() => {
      w.armed = true;
      el.scrollTop = SLACK;
    }, QUIET_MS);
    const d = el.scrollTop - SLACK;
    if (!w.armed || Math.abs(d) < STEP_AT || !step.current) return;
    w.armed = false;
    step.current(d > 0 ? 1 : -1);
  };

  useEffect(() => {
    if (!open) {
      setLoaded(false);
      return;
    }
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="popout"
          className="sd-popout"
          role="dialog"
          aria-modal="true"
          aria-label={media.title}
          initial={{ backgroundColor: 'rgb(43 31 24 / 0)' }}
          animate={{ backgroundColor: 'rgb(43 31 24 / 0.55)' }}
          exit={handingOver ? { opacity: 0, transition: { duration: 0.12 } } : { backgroundColor: 'rgb(43 31 24 / 0)' }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          ref={(el: HTMLDivElement | null) => {
            if (el && el.dataset.placed === undefined) {
              el.dataset.placed = '';
              el.scrollTop = SLACK;
            }
          }}
          onScroll={onScroll}
          onClick={(e) => {
            const t = e.target as HTMLElement;
            if (t === e.currentTarget || t.classList.contains('sd-popout__track') || t.classList.contains('sd-popout__stage')) onClose();
          }}
        >
          <div className="sd-popout__track" style={{ '--sd-popout-slack': `${SLACK}px` } as CSSProperties}>
            <div className="sd-popout__stage">
              <div className="sd-popout__body" style={{ '--sd-popout-aspect': embed.aspect } as CSSProperties}>
                <motion.div layoutId={layoutId} className="sd-popout__frame" style={{ borderRadius: scaled(14) }} transition={GROW}>
                  {picture && <img className="sd-popout__poster" src={picture} alt="" />}
                  <iframe
                    className={`sd-popout__player${loaded ? ' sd-popout__player--loaded' : ''}`}
                    src={embed.src}
                    title={media.title}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    onLoad={() => setLoaded(true)}
                  />
                </motion.div>
                <motion.div
                  className="sd-popout__caption"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { delay: 0.18, duration: 0.2 } }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                >
                  <span className="sd-popout__logo" aria-hidden="true">
                    <SiteLogo src={logo} fallbackSize={14} />
                  </span>
                  <span className="sd-popout__text">
                    <span className="sd-popout__title">{media.title}</span>
                    {media.creator && <span className="sd-popout__by">{media.creator.name}</span>}
                  </span>
                  <a className="sd-popout__open" href={media.url} target="_blank" rel="noopener noreferrer">
                    Open on {siteName}
                    <ArrowUpRightGlyph />
                  </a>
                </motion.div>
              </div>
            </div>
          </div>
          <motion.button
            ref={closeRef}
            type="button"
            className="sd-popout__close"
            aria-label="Close"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            <CloseGlyph />
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
