/**
 * Where a thumbnail sits in the media carousel, by its distance from the one
 * in focus (`t`, in items: 0 is in focus, 1 the next one down, -1 the one
 * above, 1.5 halfway between, while scrolling).
 *
 * The thumbnails lie on an arc bending away to the right, as in
 * selffeedcarousell.svg: each step further from the focus is moved down (or
 * up) and right, turned further and washed out further into the background.
 */
export type Placement = {
  /** Offset of its centre from the focus position, in design px. */
  x: number;
  y: number;
  /** Turn, in degrees (clockwise). */
  rotate: number;
  scale: number;
  /** How far it is faded into the background: 0 not at all, 1 fully. */
  wash: number;
  /** How out of focus it is: blur radius in design px. */
  blur: number;
  opacity: number;
};

/**
 * The thumbnails below the focus as drawn, 0 to 4 steps away. Those above
 * mirror them: y and rotate change sign. Measured from the design's
 * thumbnail centres; the design fades them with layers of background, which
 * `wash` stands for, and each step out is also more out of focus (`blur`).
 * Four steps out they have gone.
 */
export const BELOW: readonly Placement[] = [
  { x: 0, y: 0, rotate: 0, scale: 1, wash: 0, blur: 0, opacity: 1 },
  { x: 11, y: 165, rotate: -15, scale: 0.97, wash: 0.06, blur: 0.6, opacity: 1 },
  { x: 87, y: 245, rotate: -39, scale: 0.83, wash: 0.2, blur: 1.6, opacity: 1 },
  { x: 167, y: 296, rotate: -67, scale: 0.67, wash: 0.42, blur: 2.8, opacity: 1 },
  { x: 235, y: 330, rotate: -95, scale: 0.55, wash: 0.6, blur: 4, opacity: 0 },
];

/** Beyond this many steps from the focus a thumbnail is hidden. */
export const REACH = BELOW.length - 1;

const FIELDS = ['x', 'y', 'rotate', 'scale', 'wash', 'blur', 'opacity'] as const;
/** The fields that change sign above the focus. */
const MIRRORED = new Set<keyof Placement>(['y', 'rotate']);

/** The key placement `k` steps away, for any whole k: mirrored above, carried straight on past the last. */
function key(k: number, field: keyof Placement): number {
  const n = Math.abs(k);
  const value = n <= REACH ? BELOW[n][field] : 2 * BELOW[REACH][field] - BELOW[REACH - 1][field];
  return k < 0 && MIRRORED.has(field) ? -value : value;
}

/**
 * The placement `t` steps from the focus. Between the key placements it
 * follows a smooth curve through them (Catmull-Rom), so a thumbnail moving
 * through the focus has no sudden change of speed or turn.
 */
export function placeAt(t: number): Placement {
  const clamped = Math.max(-REACH - 0.5, Math.min(REACH + 0.5, t));
  const k = Math.floor(clamped);
  const u = clamped - k;
  const out = {} as Placement;
  for (const field of FIELDS) {
    const p0 = key(k - 1, field);
    const p1 = key(k, field);
    const p2 = key(k + 1, field);
    const p3 = key(k + 2, field);
    out[field] =
      0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
  }
  out.wash = Math.min(1, Math.max(0, out.wash));
  out.blur = Math.max(0, out.blur);
  out.opacity = Math.min(1, Math.max(0, out.opacity));
  return out;
}

/** A thumbnail's outline: a landscape frame, a tall one, or a square. */
export type ThumbShape = 'landscape' | 'portrait' | 'square';

/**
 * Thumbnail sizes in design px, as drawn: a landscape video 224.4 x 126.2
 * with 7px corners, a short video 106 x 164 with 10px corners; posts and
 * audio are square.
 */
export const THUMB_SIZES: Record<ThumbShape, { width: number; height: number; radius: number }> = {
  landscape: { width: 224.4, height: 126.2, radius: 7 },
  portrait: { width: 106, height: 164, radius: 10 },
  square: { width: 136, height: 136, radius: 9 },
};

/**
 * Half a thumbnail's height, flat (in focus) and turned as one step away. For
 * a carousel laid sideways (`across`, the board's), half its width.
 */
function halfHeights(shape: ThumbShape, across = false): { flat: number; turned: number } {
  const { width: w, height: h } = THUMB_SIZES[shape];
  const [along, side] = across ? [w, h] : [h, w];
  const turn = (Math.abs(BELOW[1].rotate) * Math.PI) / 180;
  return { flat: along / 2, turned: (along / 2) * Math.cos(turn) + (side / 2) * Math.sin(turn) };
}

/** The design's pair: a landscape video in focus and a short video next to it, 165px apart. */
const DESIGN_SPAN = (() => {
  const a = halfHeights('landscape');
  const b = halfHeights('portrait');
  return (a.flat + b.turned + b.flat + a.turned) / 2;
})();

/** A little more room than drawn between neighbours, so two tall ones don't touch. */
const EXTRA_GAP = 6;

/**
 * How much further apart than one step (`BELOW[1].y`) two neighbouring
 * thumbnails sit, so the gap between them is the same whatever their shapes:
 * two tall ones sit further apart, two landscape ones closer.
 */
export function pairSpacing(a: ThumbShape, b: ThumbShape, across = false): number {
  const ha = halfHeights(a, across);
  const hb = halfHeights(b, across);
  return (ha.flat + hb.turned + hb.flat + ha.turned) / 2 - DESIGN_SPAN + EXTRA_GAP;
}

/** Running totals of `pairSpacing` down the list (or across it, laid sideways): the first item's is 0. */
export function spacingTotals(shapes: readonly ThumbShape[], across = false): number[] {
  const totals = [0];
  for (let i = 1; i < shapes.length; i++) totals.push(totals[i - 1] + pairSpacing(shapes[i - 1], shapes[i], across));
  return totals;
}

/** Only the neighbours this many steps from the focus push the others further out. */
const SPACING_REACH = 2;

/**
 * The extra y offset (design px) of item `i` when the scroll is at
 * `position` (in items): the spacing between it and the focus, counted only
 * over the pairs nearest the focus, so the curve further out keeps its shape.
 */
export function extraOffset(totals: readonly number[], i: number, position: number): number {
  const at = (q: number) => {
    const c = Math.max(0, Math.min(totals.length - 1, q));
    const k = Math.min(totals.length - 2, Math.floor(c));
    return k < 0 ? 0 : totals[k] + (totals[k + 1] - totals[k]) * (c - k);
  };
  const q = Math.max(position - SPACING_REACH, Math.min(position + SPACING_REACH, i));
  return at(q) - at(position);
}
