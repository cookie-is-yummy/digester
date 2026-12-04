import { useEffect, useRef, useState, type CSSProperties } from 'react';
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
};

const GROW = { type: 'spring', duration: 0.42, bounce: 0.12 } as const;

/**
 * A video or reel's own player over the page. The card's thumbnail grows
 * into it, and the player loads over the thumbnail once it is there.
 * Escape, the close button or a click outside shrinks it back.
 */
export function MediaPopout({ open, onClose, layoutId, embed, media, picture, logo, siteName }: MediaPopoutProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);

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
          exit={{ backgroundColor: 'rgb(43 31 24 / 0)' }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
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
