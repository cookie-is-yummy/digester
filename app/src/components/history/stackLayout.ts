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

/** The most cards a pile has, however long the session. */
export const STACK_MAX = 15;
/** The session size that gets STACK_MAX cards. */
const STACK_MAX_AT = 50;

/**
 * How many cards a session of `n` items is drawn with: one each for small
 * sessions, then growing ever more slowly (with the log of the size), up to
 * STACK_MAX for a session of STACK_MAX_AT items or more. 1 → 1, 2 → 2,
 * 5 → 5, 10 → 9, 20 → 11, 30 → 13, 50 → 15.
 */
export function stackCardCount(n: number): number {
  if (n <= 2) return Math.max(0, n);
  const grown = Math.round(2 + ((STACK_MAX - 2) * Math.log(n / 2)) / Math.log(STACK_MAX_AT / 2));
  return Math.min(n, STACK_MAX, grown);
}

/**
 * How many of the cards each kind gets: in proportion to how many of the
 * session's items are of that kind (largest remainders first), and at least
 * one for every kind there is.
 */
function shareCards(counts: readonly number[], total: number): number[] {
  const items = counts.reduce((a, b) => a + b, 0);
  const present = counts.filter((c) => c > 0).length;
  const cards = Math.max(total, present);
  if (items <= cards) return [...counts];
  const exact = counts.map((c) => (c * cards) / items);
  const share = exact.map((e, k) => (counts[k] > 0 ? Math.max(1, Math.floor(e)) : 0));
  let left = cards - share.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((e, k) => ({ k, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r);
  for (const { k } of byRemainder) {
    if (left <= 0) break;
    if (share[k] < counts[k] && counts[k] > 0) {
      share[k]++;
      left--;
    }
  }
  // A kind lifted to one card may leave too many: taken back from the largest.
  while (left < 0) {
    const k = share.indexOf(Math.max(...share));
    share[k]--;
    left++;
  }
  return share;
}

/** `count` of these, spread evenly from the first to the last. */
function spread<T>(list: readonly T[], count: number): T[] {
  if (count >= list.length) return [...list];
  if (count === 1) return [list[0]];
  return Array.from({ length: count }, (_, k) => list[Math.round((k * (list.length - 1)) / (count - 1))]);
}

/**
 * How far a kind's fan spreads, first card to last, and the most between two
 * cards, in design px (as drawn: 17 to 19 units). A kind with more than
 * FAN_FULL cards spreads a little further for each one, up to FAN_WIDTH_MAX,
 * so a long session's pile looks fuller rather than one card thick.
 */
const FAN_WIDTH = 19;
const FAN_WIDTH_MAX = 30;
const FAN_DX_MAX = 17;
const FAN_DY = -3;
/** The most a kind's fan turns, first card to last (growing like its width, to FAN_TURN_MAX), and the most between two cards (degrees). */
const FAN_TURN = 34;
const FAN_TURN_MAX = 46;
const FAN_TURN_STEP = 16;
/** Up to this many cards, a kind's fan is as drawn. */
const FAN_FULL = 5;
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

/**
 * Lays out a pile for items of these shapes, with cards of these sizes: up
 * to stackCardCount of them, shared between the kinds, each kind's cards
 * picked evenly from first to last. Its left edge (the first card's, unturned) is at x = 0.
 */
export function stackLayout(shapes: readonly ThumbShape[], seed: string, sizes: Record<ThumbShape, StackSize>): StackPiece[] {
  const random = randomFrom(seed);
  const jitter = (amount: number) => (random() * 2 - 1) * amount;
  const pieces: StackPiece[] = [];
  let lastRight: { x: number; width: number } | null = null;
  const byKind = ORDER.map((shape) => shapes.flatMap((s, i) => (s === shape ? [i] : [])));
  const shares = shareCards(
    byKind.map((m) => m.length),
    stackCardCount(byKind.reduce((a, m) => a + m.length, 0)),
  );
  ORDER.forEach((shape, kind) => {
    const members = spread(byKind[kind], shares[kind]);
    if (members.length === 0) return;
    const size = sizes[shape];
    const x0: number = lastRight ? lastRight.x + (lastRight.width / 2 + size.width / 2) * KIND_GAP[shape] : size.width / 2;
    const y0 = KIND_Y[shape] + jitter(3);
    const n = members.length;
    const extra = Math.max(0, n - FAN_FULL) / (STACK_MAX - FAN_FULL);
    const width = FAN_WIDTH + (FAN_WIDTH_MAX - FAN_WIDTH) * extra;
    const turn = FAN_TURN + (FAN_TURN_MAX - FAN_TURN) * extra;
    const dx = n > 1 ? Math.min(FAN_DX_MAX, width / (n - 1)) : 0;
    const turnStep = n > 1 ? Math.min(FAN_TURN_STEP, turn / (n - 1)) : 0;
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
  });
  return pieces;
}
