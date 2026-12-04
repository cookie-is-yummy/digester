import type { BoardDoc, BoardElement, BoardLink, BoardSide } from './types';

/*
 * The board's geometry: boxes, rotation, what's under a point, where a
 * link leaves an element and the curve it follows, and snapping.
 */

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };

export const SIDES: readonly BoardSide[] = ['top', 'right', 'bottom', 'left'];

const rad = (deg: number) => (deg * Math.PI) / 180;

export const centre = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** `p` turned by `deg` about `about`. */
export function rotate(p: Point, about: Point, deg: number): Point {
  if (!deg) return p;
  const r = rad(deg);
  const dx = p.x - about.x;
  const dy = p.y - about.y;
  return { x: about.x + dx * Math.cos(r) - dy * Math.sin(r), y: about.y + dx * Math.sin(r) + dy * Math.cos(r) };
}

/** The four corners of an element as drawn (rotation included), clockwise from top-left. */
export function corners(e: Box & { rotation?: number }): Point[] {
  const c = centre(e);
  return [
    { x: e.x, y: e.y },
    { x: e.x + e.w, y: e.y },
    { x: e.x + e.w, y: e.y + e.h },
    { x: e.x, y: e.y + e.h },
  ].map((p) => rotate(p, c, e.rotation ?? 0));
}

/** The upright box around points. */
export function boxAround(points: readonly Point[]): Box {
  if (!points.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export const unionBox = (boxes: readonly Box[]): Box => boxAround(boxes.flatMap((b) => [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y + b.h }]));

export const boxesMeet = (a: Box, b: Box) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

export const boxContains = (outer: Box, inner: Box) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

/**
 * An element's box as the board sees it: a group's is around its
 * children's; anything else's is its own, upright around its rotation.
 */
export function elementBounds(doc: Pick<BoardDoc, 'elements'>, e: BoardElement, index?: Map<string, BoardElement[]>): Box {
  if (e.kind === 'group') {
    const kids = index ? (index.get(e.id) ?? []) : doc.elements.filter((c) => c.parentId === e.id);
    return kids.length ? unionBox(kids.map((k) => elementBounds(doc, k, index))) : { x: e.x, y: e.y, w: 0, h: 0 };
  }
  return e.rotation ? boxAround(corners(e)) : { x: e.x, y: e.y, w: e.w, h: e.h };
}

/** Children by parent id, for the board's lookups. */
export function childIndex(elements: readonly BoardElement[]): Map<string, BoardElement[]> {
  const index = new Map<string, BoardElement[]>();
  for (const e of elements) {
    if (!e.parentId) continue;
    const list = index.get(e.parentId);
    if (list) list.push(e);
    else index.set(e.parentId, [e]);
  }
  return index;
}

/** Whether `p` is on the element as drawn (rotation included), within `slop` board units. */
export function hits(e: BoardElement, p: Point, slop = 0): boolean {
  const local = rotate(p, centre(e), -(e.rotation ?? 0));
  return local.x >= e.x - slop && local.x <= e.x + e.w + slop && local.y >= e.y - slop && local.y <= e.y + e.h + slop;
}

const NORMALS: Record<BoardSide, Point> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };

/** The middle of one side of a box (turned with it), and which way is out. */
export function sideAnchor(b: Box & { rotation?: number }, side: BoardSide): { at: Point; out: Point } {
  const c = centre(b);
  const local: Record<BoardSide, Point> = {
    top: { x: c.x, y: b.y },
    right: { x: b.x + b.w, y: c.y },
    bottom: { x: c.x, y: b.y + b.h },
    left: { x: b.x, y: c.y },
  };
  const deg = b.rotation ?? 0;
  return { at: rotate(local[side], c, deg), out: rotate(NORMALS[side], { x: 0, y: 0 }, deg) };
}

/** The sides two boxes face each other with: across the wider gap. */
export function facingSides(a: Box, b: Box): [BoardSide, BoardSide] {
  const ca = centre(a);
  const cb = centre(b);
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  // Compare the gaps, not the centres, so tall and wide things pick sensibly.
  const gapX = Math.abs(dx) - (a.w + b.w) / 2;
  const gapY = Math.abs(dy) - (a.h + b.h) / 2;
  if (gapX >= gapY) return dx >= 0 ? ['right', 'left'] : ['left', 'right'];
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom'];
}

export type Curve = { from: Point; c1: Point; c2: Point; to: Point };

/** The S-curve from one anchor to another, leaving and arriving square to each side. */
export function curveBetween(from: { at: Point; out: Point }, to: { at: Point; out?: Point }): Curve {
  const d = Math.hypot(to.at.x - from.at.x, to.at.y - from.at.y);
  const k = Math.min(240, Math.max(36, d * 0.42));
  const toOut = to.out ?? { x: -from.out.x, y: -from.out.y };
  return {
    from: from.at,
    c1: { x: from.at.x + from.out.x * k, y: from.at.y + from.out.y * k },
    c2: { x: to.at.x + toOut.x * k, y: to.at.y + toOut.y * k },
    to: to.at,
  };
}

export const curvePath = (c: Curve) => `M ${c.from.x} ${c.from.y} C ${c.c1.x} ${c.c1.y}, ${c.c2.x} ${c.c2.y}, ${c.to.x} ${c.to.y}`;

/** The point `t` (0 to 1) along a curve. */
export function curvePoint(c: Curve, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return { x: a * c.from.x + b * c.c1.x + d * c.c2.x + e * c.to.x, y: a * c.from.y + b * c.c1.y + d * c.c2.y + e * c.to.y };
}

/** The direction of a curve at `t`, as an angle in degrees. */
export function curveAngle(c: Curve, t: number): number {
  const u = 1 - t;
  const x = 3 * u * u * (c.c1.x - c.from.x) + 6 * u * t * (c.c2.x - c.c1.x) + 3 * t * t * (c.to.x - c.c2.x);
  const y = 3 * u * u * (c.c1.y - c.from.y) + 6 * u * t * (c.c2.y - c.c1.y) + 3 * t * t * (c.to.y - c.c2.y);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/** How near `p` comes to a curve (sampled), in board units. */
export function distanceToCurve(c: Curve, p: Point, steps = 32): number {
  let best = Infinity;
  for (let i = 0; i <= steps; i++) {
    const q = curvePoint(c, i / steps);
    best = Math.min(best, Math.hypot(q.x - p.x, q.y - p.y));
  }
  return best;
}

/** The curve a link follows between the two elements' boxes, as they are now. */
export function linkCurve(link: BoardLink, from: Box & { rotation?: number }, to: Box & { rotation?: number }): Curve {
  const [autoFrom, autoTo] = facingSides(from, to);
  return curveBetween(sideAnchor(from, link.fromSide ?? autoFrom), sideAnchor(to, link.toSide ?? autoTo));
}

/** A guide drawn while snapping: a vertical line at x, or a horizontal one at y, from one end to the other. */
export type SnapGuide = { axis: 'x' | 'y'; at: number; from: number; to: number };

/**
 * Moves `box` so one of its edges or its centre lines up with another
 * box's, when one is within `threshold` (board units) on either axis.
 * Returns how far to move it and the guides to draw.
 */
export function snapBox(box: Box, others: readonly Box[], threshold: number): { dx: number; dy: number; guides: SnapGuide[] } {
  const xs = (b: Box) => [b.x, b.x + b.w / 2, b.x + b.w];
  const ys = (b: Box) => [b.y, b.y + b.h / 2, b.y + b.h];
  let best = { x: { d: threshold + 1, at: 0 }, y: { d: threshold + 1, at: 0 } };
  for (const o of others) {
    for (const mine of xs(box)) for (const theirs of xs(o)) if (Math.abs(theirs - mine) < Math.abs(best.x.d)) best = { ...best, x: { d: theirs - mine, at: theirs } };
    for (const mine of ys(box)) for (const theirs of ys(o)) if (Math.abs(theirs - mine) < Math.abs(best.y.d)) best = { ...best, y: { d: theirs - mine, at: theirs } };
  }
  const dx = Math.abs(best.x.d) <= threshold ? best.x.d : 0;
  const dy = Math.abs(best.y.d) <= threshold ? best.y.d : 0;
  const moved = { ...box, x: box.x + dx, y: box.y + dy };
  const guides: SnapGuide[] = [];
  const near = 0.5;
  if (dx || Math.abs(best.x.d) <= near) {
    const lined = others.filter((o) => xs(o).some((v) => Math.abs(v - best.x.at) < near));
    const all = [moved, ...lined];
    guides.push({ axis: 'x', at: best.x.at, from: Math.min(...all.map((b) => b.y)), to: Math.max(...all.map((b) => b.y + b.h)) });
  }
  if (dy || Math.abs(best.y.d) <= near) {
    const lined = others.filter((o) => ys(o).some((v) => Math.abs(v - best.y.at) < near));
    const all = [moved, ...lined];
    guides.push({ axis: 'y', at: best.y.at, from: Math.min(...all.map((b) => b.x)), to: Math.max(...all.map((b) => b.x + b.w)) });
  }
  return { dx, dy, guides };
}
