import { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useInAppLink } from '../browser/links';
import { embedFor, thumbnailFor } from './embeds';
import { ArrowUpRightGlyph, PlayGlyph } from './glyphs';
import { openNeighbour, registerOpener } from './mediaSequence';
import { MediaPopout } from './MediaPopout';
import { SiteLogo } from './SiteLogo';
import { siteFor } from './sites';
import { isOutsideFind, OUTSIDE_SITE_NAME, type MediaPreview } from './types';
import './MediaCard.css';
import { scaled } from '../../styles/scale';

export type MediaCardProps = {
  media: MediaPreview;
};

/** A creator's picture, or their initial when there isn't one (or it won't load). */
export function CreatorAvatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="sd-media__avatar" aria-hidden="true">
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** The picture: the given one, a stand-in with the site's logo when there's none or it won't load. */
function MediaPicture({ src, logo, className }: { src?: string; logo: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return (
      <span className={`sd-media__blank${className ? ` ${className}` : ''}`}>
        <SiteLogo src={logo} fallbackSize={22} />
      </span>
    );
  }
  return <img className={className} src={src} alt="" onError={() => setFailed(src)} />;
}

/** "NYT Cooking ↗": the frosted corner over the picture. The one way out of the app: it opens the link in a new tab. */
function LinkCorner({ label, href }: { label: string; href: string }) {
  return (
    <a className="sd-media__link" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open on ${label} in a new tab`}>
      <span className="sd-media__link-label">{label}</span>
      <span className="sd-media__link-arrow">
        <ArrowUpRightGlyph />
      </span>
    </a>
  );
}

/**
 * A link previewed in the answer, as in chat2.svg: a 540 x 216 card with
 * 17.5px corners and a frosted "Site ↗" corner at its bottom right.
 * An article sets its title, byline and date beside its picture, and the
 * whole card opens it in the in-app browser. A video or reel shows its
 * thumbnail, with the platform, title and creator under it; clicking the
 * thumbnail pops its player out over the page, and the title opens it in the
 * in-app browser. Only the "↗" corner leaves the app.
 */
export function MediaCard({ media }: MediaCardProps) {
  const site = siteFor(media.url);
  const outside = isOutsideFind(media);
  const siteName = (!outside && media.siteName) || (site ? site.name.charAt(0).toUpperCase() + site.name.slice(1) : 'Open');
  const logo = site?.icon ?? '';
  const picture = thumbnailFor(media);
  const embed = embedFor(media);
  const [open, setOpen] = useState(false);
  const playRef = useRef<HTMLButtonElement>(null);
  const figureRef = useRef<HTMLElement>(null);
  /** Closed by handing over to another item's player (scrolling on from this one). */
  const [handingOver, setHandingOver] = useState(false);
  // A card with a player is one of those scrolling goes through while one is open (mediaSequence.ts).
  const playable = !!embed;
  useEffect(() => {
    const figure = figureRef.current;
    if (!playable || !figure) return;
    return registerOpener(figure, () => {
      setHandingOver(false);
      setOpen(true);
    });
  }, [playable]);
  const layoutId = `sd-media-${useId()}`;
  const linkProps = useInAppLink(media.url);

  if (media.kind === 'article') {
    return (
      <div className="sd-media sd-media--article">
        <a className="sd-media__body" {...linkProps}>
          <span className="sd-media__text">
            <span className="sd-media__title">{media.title}</span>
            {media.creator && (
              <span className="sd-media__byline">
                <CreatorAvatar name={media.creator.name} src={media.creator.avatar} />
                <span>
                  By <span className="sd-media__author">{media.creator.name}</span>
                </span>
              </span>
            )}
            {media.date && <span className="sd-media__date">{media.date}</span>}
            {outside && <span className="sd-media__outside">{OUTSIDE_SITE_NAME}</span>}
          </span>
          <span className="sd-media__picture">
            <MediaPicture src={picture} logo={logo} className="sd-media__image" />
          </span>
        </a>
        <LinkCorner label={siteName} href={media.url} />
      </div>
    );
  }

  const portrait = media.kind === 'reel';
  return (
    <figure ref={figureRef} className={`sd-media sd-media--${media.kind}`}>
      <div className="sd-media__stage">
        {/* A portrait thumbnail sits on a blurred copy of itself. */}
        {portrait && picture && <img className="sd-media__backdrop" src={picture} alt="" aria-hidden="true" />}
        {!open && (
          <motion.div layoutId={layoutId} className="sd-media__frame" style={{ borderRadius: portrait ? scaled(8) : 0 }}>
            <MediaPicture src={picture} logo={logo} className="sd-media__image" />
          </motion.div>
        )}
        {embed ? (
          <button
            ref={playRef}
            type="button"
            className="sd-media__play"
            aria-label={`Play ${media.title}`}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <span className="sd-media__play-disc">
              <PlayGlyph />
            </span>
          </button>
        ) : (
          <a className="sd-media__play" {...linkProps} aria-label={`Open ${media.title}`}>
            <span className="sd-media__play-disc">
              <PlayGlyph />
            </span>
          </a>
        )}
        <LinkCorner label={siteName} href={media.url} />
      </div>
      <figcaption className="sd-media__credit">
        <span className="sd-media__credit-logo" aria-hidden="true">
          <SiteLogo src={logo} fallbackSize={14} />
        </span>
        <span className="sd-media__credit-text">
          <a className="sd-media__credit-title" {...linkProps}>
            {media.title}
          </a>
          {media.creator && (
            <span className="sd-media__credit-by">
              <CreatorAvatar name={media.creator.name} src={media.creator.avatar} />
              {media.creator.name}
              {media.date && <span className="sd-media__credit-date"> · {media.date}</span>}
              {outside && <span className="sd-media__credit-date"> · {OUTSIDE_SITE_NAME}</span>}
            </span>
          )}
          {!media.creator && outside && <span className="sd-media__credit-by sd-media__outside">{OUTSIDE_SITE_NAME}</span>}
        </span>
      </figcaption>
      {embed && (
        <MediaPopout
          open={open}
          onClose={() => {
            setOpen(false);
            playRef.current?.focus({ preventScroll: true });
          }}
          onStep={(by) => {
            const figure = figureRef.current;
            if (!figure || !openNeighbour(figure, by)) return false;
            setHandingOver(true);
            setOpen(false);
            return true;
          }}
          handingOver={handingOver}
          layoutId={layoutId}
          embed={embed}
          media={media}
          picture={picture}
          logo={logo}
          siteName={siteName}
        />
      )}
    </figure>
  );
}
