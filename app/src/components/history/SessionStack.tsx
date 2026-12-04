import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { chromeRem } from '../../styles/scale';
import { CarouselThumb, thumbShapeOf } from '../carousel/CarouselThumb';
import { THUMB_SIZES, type ThumbShape } from '../carousel/layout';
import { stackLayout, type StackPiece, type StackSize } from './stackLayout';
import type { ScrollSession } from './types';
import './SessionStack.css';

/** The plain cards, as drawn in session.svg (1 unit = 1.0557px): a video's 68.4 x 49.5 units, a post's 62.5 x 68.1, a short video's 31.2 x 51. */
const CARD_SIZES: Record<ThumbShape, StackSize> = {
  landscape: { width: 72.2, height: 52.3, radius: 4.7 },
  square: { width: 66, height: 71.9, radius: 5.8 },
  portrait: { width: 32.9, height: 53.8, radius: 3 },
};

/** The pictures are the media carousel's thumbnails at this size, as drawn (a video 96.8 units wide). */
export const PICTURE_SCALE = 0.44;
const PICTURE_SIZES = Object.fromEntries(
  Object.entries(THUMB_SIZES).map(([shape, s]) => [shape, { width: s.width * PICTURE_SCALE, height: s.height * PICTURE_SCALE, radius: s.radius * PICTURE_SCALE }]),
) as Record<ThumbShape, StackSize>;

function pieceStyle(p: StackPiece): CSSProperties {
  return { '--x': p.x.toFixed(2), '--y': p.y.toFixed(2), '--r': p.rotate.toFixed(2), width: chromeRem(p.width), height: chromeRem(p.height), borderRadius: chromeRem(p.radius) } as CSSProperties;
}

/**
 * How long the cards take to fan out into the thumbnails' places (or gather
 * back), and the pictures to fade in or out (ms; as in SessionStack.css).
 * The cards set off one after another, 28ms apart (at most
 * FAN_STAGGER_MAX of them), so the pile opens like a hand of cards; the
 * pictures fade in as the last ones settle.
 */
export const FAN_MS = 640;
export const SWAP_MS = 420;
const FAN_STAGGER_MAX = 8;

/**
 * Where the pile is between plain cards and thumbnails: 'cards' (gathered),
 * 'fanned' (the cards spread to where the thumbnails go), 'pictures' (the
 * thumbnails, faded in over the fanned cards).
 */
type Phase = 'cards' | 'fanned' | 'pictures';

export type SessionStackProps = {
  session: ScrollSession;
  /** Show what was watched (the thumbnails) instead of the plain cards: the cards fan out into the thumbnails' places and the pictures fade in over them; back, the reverse. */
  pictures?: boolean;
};

/**
 * A scroll session drawn as a pile of what was watched: a card per item (fewer
 * for long sessions: stackCardCount),
 * shaped by its kind (wide for videos, tall for short videos, near square for
 * posts), translucent so the pile darkens where they overlap, so how much
 * was watched and of what shows at a glance. With `pictures` the cards fan
 * out and become the items' own thumbnails, those further down the pile more out of focus
 * the more lie on top of them. The pile's anchor is its left end, at mid-height.
 */
export function SessionStack({ session, pictures = false }: SessionStackProps) {
  const shapes = useMemo(() => session.items.map(thumbShapeOf), [session.items]);
  const cards = useMemo(() => stackLayout(shapes, session.id, CARD_SIZES), [shapes, session.id]);
  const photos = useMemo(() => stackLayout(shapes, session.id, PICTURE_SIZES), [shapes, session.id]);
  // To the thumbnails: the cards fan out, then the pictures fade in over them.
  // Back: the pictures fade out, then the cards gather in.
  const [phase, setPhase] = useState<Phase>(pictures ? 'pictures' : 'cards');
  useEffect(() => {
    if (pictures) {
      setPhase((p) => (p === 'cards' ? 'fanned' : p));
      const t = window.setTimeout(() => setPhase('pictures'), FAN_MS);
      return () => window.clearTimeout(t);
    }
    setPhase((p) => (p === 'pictures' ? 'fanned' : p));
    const t = window.setTimeout(() => setPhase('cards'), SWAP_MS);
    return () => window.clearTimeout(t);
  }, [pictures]);
  // The pictures load as the cards fan out, and stay once loaded, so going back is a fade too.
  const [loaded, setLoaded] = useState(pictures);
  if (pictures && !loaded) setLoaded(true);
  const fanned = phase !== 'cards';

  return (
    <span className="sd-stack" data-phase={phase}>
      <span className="sd-stack__layer sd-stack__cards">
        {cards.map((p, k) => (
          <span key={p.item} className="sd-stack__card" style={{ ...pieceStyle(fanned ? photos[k] : p), '--k': Math.min(k, FAN_STAGGER_MAX) } as CSSProperties} />
        ))}
      </span>
      {loaded && (
        <span className="sd-stack__layer sd-stack__pictures">
          {photos.map((p, k) => (
            <span
              key={p.item}
              className="sd-stack__picture"
              // How many pictures lie on top of this one: the deeper, the more out of focus.
              style={{ ...pieceStyle(p), '--under': photos.length - 1 - k } as CSSProperties}
            >
              <span className="sd-stack__thumb">
                <CarouselThumb item={session.items[p.item]} />
              </span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
