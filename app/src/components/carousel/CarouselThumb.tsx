import { useState, type CSSProperties } from 'react';
import { chromeRem } from '../../styles/scale';
import { siteFor } from '../chat/sites';
import { EyeGlyph } from '../embed/glyphs';
import { PlatformMark } from '../embed/platformMarks';
import { embedTarget, posterFor, type EmbedShape, type PlatformId } from '../embed/platforms';
import type { EmbedItem } from '../embed/types';
import { THUMB_SIZES, type ThumbShape } from './layout';
import './CarouselThumb.css';

/** The thumbnail's outline for each kind of media. */
export const THUMB_SHAPES: Record<EmbedShape, ThumbShape> = {
  landscape: 'landscape',
  article: 'landscape',
  portrait: 'portrait',
  post: 'square',
  audio: 'square',
};

/** The outline an item's thumbnail takes. */
export function thumbShapeOf(item: EmbedItem): ThumbShape {
  return THUMB_SHAPES[embedTarget(item.url, item.atUri).shape];
}

/**
 * Marks drawn bare on the picture, as YouTube's and Instagram's are in the
 * design: they carry their own background. The rest sit on a small white
 * chip so a dark mark shows on a dark picture.
 */
const BARE = new Set<PlatformId>(['youtube', 'instagram']);

/** The mark's width in design px: YouTube's is 22 at the top left of a landscape thumbnail, as drawn. */
const MARK_SIZE: Record<ThumbShape, number> = { landscape: 22, portrait: 12, square: 12 };

/**
 * One item in the media carousel, labelled with its site's mark: the
 * picture (a video's poster, an article's or a post's picture, cover art),
 * a video's length and how much of it has been watched (the red bar), or a
 * short video's views. Without a picture it shows the title on a plain card.
 */
export function CarouselThumb({ item }: { item: EmbedItem }) {
  const target = embedTarget(item.url, item.atUri);
  const shape = thumbShapeOf(item);
  const size = THUMB_SIZES[shape];
  const poster = posterFor(item.url, item.image);
  const [failed, setFailed] = useState<string | null>(null);
  const picture = poster && failed !== poster ? poster : null;
  const bare = BARE.has(target.platform) && picture !== null;

  return (
    <span
      className="sd-thumb"
      data-shape={shape}
      data-picture={picture !== null || undefined}
      style={{ width: chromeRem(size.width), height: chromeRem(size.height), borderRadius: chromeRem(size.radius) }}
    >
      {picture ? (
        <img className="sd-thumb__picture" src={picture} alt="" draggable={false} decoding="async" onError={() => setFailed(picture)} />
      ) : (
        <span className="sd-thumb__title">{item.title}</span>
      )}
      <span className="sd-thumb__mark" data-bare={bare || undefined}>
        <PlatformMark platform={target.platform} favicon={siteFor(item.url)?.icon} size={bare ? MARK_SIZE[shape] : 9} />
      </span>
      {item.views && (
        <span className="sd-thumb__views">
          <EyeGlyph />
          {item.views}
        </span>
      )}
      {item.duration && <span className="sd-thumb__duration">{item.duration}</span>}
      {item.progress !== undefined && (
        <span className="sd-thumb__progress" style={{ '--sd-thumb-progress': Math.min(1, Math.max(0, item.progress)) } as CSSProperties} />
      )}
    </span>
  );
}
