import type { ThumbShape } from '../carousel/layout';

/** A shape's size in design px and its corner radius. */
export type StackSize = { width: number; height: number; radius: number };

/** One shape in a session's pile: its centre (design px, from the pile's anchor), turn and size. */
export type StackPiece = StackSize & {
  /** Which of the session's items it stands for. */
  item: number;
  shape: ThumbShape;
  x: number;
  y: number;
  rotate: number;
};

/**
 * A session's pile, as in session.svg (1 unit = 1.0557px): its items as
 * cards of their kind's shape, gathered by kind (videos, then posts, then
 * short videos), each kind fanned out a little, the kinds overlapping left
 * to right. The turns and nudges come from the session's id, so a session
 * always looks the same.
 */
const ORDER: readonly ThumbShape[] = ['landscape', 'square', 'portrait'];

/** At most this many of each kind are drawn. */
export const STACK_PER_KIND = 5;

/** How far a kind's fan spreads, first card to last, and the most between two cards, in design px (as drawn: 17 to 19 units). */
const FAN_WIDTH = 19;
const FAN_DX_MAX = 17;
const FAN_DY = -3;
/** The most a kind's fan turns, first card to last, and the most between two cards (degrees). */
const FAN_TURN = 34;
const FAN_TURN_STEP = 16;
/** The fan's middle is turned this far (clockwise), give or take FAN_JITTER. */
const FAN_LEAN = 5;
const FAN_JITTER = 4;
/** Each kind sits this far above or below the line, as drawn: posts higher, short videos lower. */
const KIND_Y: Record<ThumbShape, number> = { landscape: 0, square: -9, portrait: 6 };
/**
 * How far a kind's first card sits from the last of the kind before it: this
 * share of their half-widths added together. As drawn, posts tuck well into
 * the videos (0.3) and short videos sit further out (0.65).
 */
const KIND_GAP: Record<ThumbShape, number> = { landscape: 0, square: 0.32, portrait: 0.65 };

/** A small, repeatable random sequence from a string (mulberry32 on a string hash). */
function randomFrom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lays out a pile for items of these shapes, with cards of these sizes. Its left edge (the first card's, unturned) is at x = 0. */
export function stackLayout(shapes: readonly ThumbShape[], seed: string, sizes: Record<ThumbShape, StackSize>): StackPiece[] {
  const random = randomFrom(seed);
  const jitter = (amount: number) => (random() * 2 - 1) * amount;
  const pieces: StackPiece[] = [];
  let lastRight: { x: number; width: number } | null = null;
  for (const shape of ORDER) {
    const members = shapes.flatMap((s, i) => (s === shape ? [i] : [])).slice(0, STACK_PER_KIND);
    if (members.length === 0) continue;
    const size = sizes[shape];
    const x0: number = lastRight ? lastRight.x + (lastRight.width / 2 + size.width / 2) * KIND_GAP[shape] : size.width / 2;
    const y0 = KIND_Y[shape] + jitter(3);
    const n = members.length;
    const dx = n > 1 ? Math.min(FAN_DX_MAX, FAN_WIDTH / (n - 1)) : 0;
    const turnStep = n > 1 ? Math.min(FAN_TURN_STEP, FAN_TURN / (n - 1)) : 0;
    const lean = FAN_LEAN + jitter(FAN_JITTER);
    members.forEach((item, k) => {
      pieces.push({
        ...size,
        item,
        shape,
        x: x0 + k * dx + jitter(1.5),
        y: y0 + k * FAN_DY + jitter(2),
        rotate: lean + (k - (n - 1) / 2) * turnStep + jitter(3),
      });
    });
    lastRight = { x: x0 + (n - 1) * dx, width: size.width };
  }
  return pieces;
}
