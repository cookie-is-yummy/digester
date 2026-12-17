import { useRef, useState, type CSSProperties } from 'react';
import { useInAppLink } from '../browser/links';
import { ThumbGlyph } from '../chat/glyphs';
import { siteFor } from '../chat/sites';
import { HintButton } from '../tooltip/HintButton';
import { OpenOutGlyph } from './glyphs';
import { PlatformMark } from './platformMarks';
import { embedTarget, PLATFORM_NAMES, posterFor, type EmbedShape } from './platforms';
import type { EmbedFeedback, EmbedItem } from './types';
import { useEmbedHeight, useResolvedPlayer } from './useEmbedHeight';
import './MediaEmbedCard.css';

export type MediaEmbedCardProps = {
  item: EmbedItem;
  feedback?: EmbedFeedback | null;
  /** Rating it again takes the rating back (null). */
  onFeedback?: (feedback: EmbedFeedback | null) => void;
  /** Shows the poster without loading the player yet, e.g. while it only passes by. */
  holdPlayer?: boolean;
  /**
   * Starts the player as soon as it loads, where the site allows it
   * (EmbedPlayer.autoplay). Read when the player loads: changing it later
   * doesn't reload a player that is already showing.
   */
  autoplay?: boolean;
};

/**
 * Where "open" sits: over the top right of a landscape video, as drawn; in
 * the footer for the rest, where the embed puts its own logo in that corner
 * (or, for an article, the picture may be too light for it).
 */
const OPEN_OVER: Record<EmbedShape, boolean> = { landscape: true, article: false, portrait: false, post: false, audio: false };

/**
 * A suggestion in the self-feed that can be played, read or listened to in
 * place, as in selffeedcard.svg: the site's own player on top, then a footer
 * with the site's mark, the title, and thumbs up and down to rate the
 * suggestion. The card's shape follows the media: landscape video, short
 * vertical video, a social post, audio, or an article (which has no player:
 * its picture and opening lines open it in the in-app browser).
 *
 * "Open" (in the in-app browser) sits over the top right of a landscape
 * video, as drawn, and in the footer otherwise. Players load lazily, over the
 * poster where there is one, and fade in once loaded. Posts (X, Bluesky, Instagram, Threads) grow to the height their
 * embed reports.
 */
export function MediaEmbedCard({ item, feedback = null, onFeedback, holdPlayer = false, autoplay = false }: MediaEmbedCardProps) {
  const target = embedTarget(item.url, item.atUri);
  const { player, failed } = useResolvedPlayer(target);
  const shape: EmbedShape = failed ? 'article' : target.shape;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const height = useEmbedHeight(frameRef, player);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  // Whether to autoplay is settled each time the player loads (it's let go while held), not on every change.
  const [startPlaying, setStartPlaying] = useState<boolean | null>(holdPlayer ? null : autoplay);
  if (holdPlayer && startPlaying !== null) setStartPlaying(null);
  if (!holdPlayer && startPlaying === null) setStartPlaying(autoplay);
  const src = player && (startPlaying && player.autoplay ? player.autoplay : player.src);
  const link = useInAppLink(item.url);

  const site = siteFor(item.url);
  const name = target.platform === 'web' ? (item.source ?? site?.domain ?? 'the web') : PLATFORM_NAMES[target.platform];
  const poster = posterFor(item.url, item.image);
  const rate = (value: EmbedFeedback) => onFeedback?.(feedback === value ? null : value);
  const openLabel = target.platform === 'web' ? 'Open in browser' : `Open on ${name}`;

  const open = (over: boolean) => (
    <a className={`sd-embed__open${over ? ' sd-embed__open--over' : ''}`} aria-label={openLabel} title={openLabel} {...link}>
      <OpenOutGlyph />
    </a>
  );

  const mediaStyle: CSSProperties = player?.aspect ? { aspectRatio: player.aspect } : height ? { height } : {};

  return (
    <article className="sd-embed" data-shape={shape} data-platform={target.platform} aria-label={item.title}>
      {shape === 'article' ? (
        <a className="sd-embed__article" {...link}>
          {item.image && (
            <span className="sd-embed__media sd-embed__media--picture">
              <img className="sd-embed__picture" src={item.image} alt="" loading="lazy" />
            </span>
          )}
          {(item.excerpt || item.source || item.date) && (
            <span className="sd-embed__text">
              {(item.source || item.date) && (
                <span className="sd-embed__byline">{[item.source ?? site?.domain, item.date].filter(Boolean).join(' · ')}</span>
              )}
              {item.excerpt && <span className="sd-embed__excerpt">{item.excerpt}</span>}
            </span>
          )}
        </a>
      ) : (
        <div className="sd-embed__media" style={mediaStyle}>
          {poster && <img className="sd-embed__poster" src={poster} alt="" loading="lazy" />}
          {player && src && !holdPlayer && (
            <iframe
              key={src}
              ref={frameRef}
              className="sd-embed__player"
              data-loaded={loadedSrc === src || undefined}
              src={src}
              title={`${item.title} (${name})`}
              loading="lazy"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              scrolling={player.resize ? 'no' : undefined}
              onLoad={() => setLoadedSrc(src)}
            />
          )}
        </div>
      )}
      {OPEN_OVER[shape] && open(true)}

      <div className="sd-embed__foot">
        <span className="sd-embed__mark" title={name}>
          <PlatformMark platform={target.platform} favicon={site?.icon} />
        </span>
        {shape !== 'article' && item.source && !item.title.includes(item.source) ? (
          // A video's creator, after its title (an article names its source in its byline).
          <span className="sd-embed__name">
            <h3 className="sd-embed__title" title={item.title}>
              {item.title}
            </h3>
            <span className="sd-embed__creator" title={item.source}>
              {item.source}
            </span>
          </span>
        ) : (
          <h3 className="sd-embed__title" title={item.title}>
            {item.title}
          </h3>
        )}
        <span className="sd-embed__actions">
          {!OPEN_OVER[shape] && open(false)}
          <HintButton label="Good suggestion" aria-pressed={feedback === 'good'} className="sd-embed__rate" onClick={() => rate('good')}>
            <ThumbGlyph size={8.93} />
          </HintButton>
          <HintButton label="Not for me" aria-pressed={feedback === 'bad'} className="sd-embed__rate" onClick={() => rate('bad')}>
            <ThumbGlyph down size={8.93} />
          </HintButton>
        </span>
      </div>
    </article>
  );
}
