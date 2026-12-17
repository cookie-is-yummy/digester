import { getStroke } from 'perfect-freehand';
import type { Box, Point } from './geometry';
import type { PathPoint } from './types';

/*
 * Drawings: pen paths (Bézier curves) and freehand strokes. Both keep
 * their points as fractions of their box (0 to 1), so resizing the box
 * scales the drawing; their line keeps its width. The canvas works on a
 * path's points in its own frame ("local": board units from the box's
 * top-left corner, before turning) and puts them back as fractions with
 * `reframe`, which also moves the box so the drawing stays where it is.
 */

type Turned = Box & { rotation: number };

/** Points as fractions of a box, to the box's own units. */
export function toLocal(points: readonly PathPoint[], w: number, h: number): PathPoint[] {
  return points.map((p) => ({
    x: p.x * w,
    y: p.y * h,
    ...(p.in ? { in: { x: p.in.x * w, y: p.in.y * h } } : {}),
    ...(p.out ? { out: { x: p.out.x * w, y: p.out.y * h } } : {}),
  }));
}

/** A path's segments as cubic curves: start, its two controls, end. A missing handle sits on its point. */
export function segments(points: readonly PathPoint[], closed: boolean): [Point, Point, Point, Point][] {
  const out: [Point, Point, Point, Point][] = [];
  const n = points.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    out.push([a, { x: a.x + (a.out?.x ?? 0), y: a.y + (a.out?.y ?? 0) }, { x: b.x + (b.in?.x ?? 0), y: b.y + (b.in?.y ?? 0) }, b]);
  }
  return out;
}

/** The SVG path for points in local units. */
export function pathD(points: readonly PathPoint[], closed: boolean): string {
  if (!points.length) return '';
  const f = (n: number) => Math.round(n * 100) / 100;
  let d = `M ${f(points[0].x)} ${f(points[0].y)}`;
  for (const [, c1, c2, b] of segments(points, closed)) d += ` C ${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(b.x)} ${f(b.y)}`;
  return closed && points.length > 2 ? `${d} Z` : d;
}

export function cubicAt([a, b, c, d]: readonly [Point, Point, Point, Point], t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
  };
}

/** The box round the curve itself (not its handles), in local units. */
export function pathBox(points: readonly PathPoint[], closed: boolean): Box {
  const pts: Point[] = [...points];
  for (const seg of segments(points, closed)) for (let i = 1; i < 32; i++) pts.push(cubicAt(seg, i / 32));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Where on the path is nearest `q`: its segment, how far along (0 to 1), and how far off. */
export function nearestOnPath(points: readonly PathPoint[], closed: boolean, q: Point): { seg: number; t: number; d: number } {
  let best = { seg: -1, t: 0, d: Infinity };
  segments(points, closed).forEach((seg, i) => {
    for (let k = 0; k <= 48; k++) {
      const p = cubicAt(seg, k / 48);
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < best.d) best = { seg: i, t: k / 48, d };
    }
  });
  return best;
}

/** Adds a point at `t` along segment `seg`, keeping the curve's shape (de Casteljau). */
export function splitAt(points: readonly PathPoint[], closed: boolean, seg: number, t: number): PathPoint[] {
  const [a, b, c, d] = segments(points, closed)[seg];
  const lerp = (p: Point, q: Point) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const ab = lerp(a, b);
  const bc = lerp(b, c);
  const cd = lerp(c, d);
  const abc = lerp(ab, bc);
  const bcd = lerp(bc, cd);
  const m = lerp(abc, bcd);
  const rel = (p: Point, o: Point) => ({ x: p.x - o.x, y: p.y - o.y });
  const next = (seg + 1) % points.length;
  const out = points.map((p) => ({ ...p }));
  out[seg] = { ...out[seg], out: rel(ab, a) };
  out[next] = { ...out[next], in: rel(cd, d) };
  out.splice(seg + 1, 0, { x: m.x, y: m.y, in: rel(abc, m), out: rel(bcd, m) });
  return out;
}

/** A point made smooth: handles along the line between its neighbours, a third of the way to each. */
export function smoothPoint(points: readonly PathPoint[], closed: boolean, i: number): PathPoint {
  const n = points.length;
  const p = points[i];
  const prev = points[i - 1] ?? (closed ? points[n - 1] : undefined);
  const next = points[i + 1] ?? (closed ? points[0] : undefined);
  const a = prev ?? p;
  const b = next ?? p;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  const before = prev ? Math.hypot(p.x - prev.x, p.y - prev.y) / 3 : 0;
  const after = next ? Math.hypot(next.x - p.x, next.y - p.y) / 3 : 0;
  return { x: p.x, y: p.y, ...(prev ? { in: { x: -dx * before, y: -dy * before } } : {}), ...(next ? { out: { x: dx * after, y: dy * after } } : {}) };
}

export function worldToLocal(e: Turned, p: Point): Point {
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;
  const r = (-e.rotation * Math.PI) / 180;
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: cx + dx * Math.cos(r) - dy * Math.sin(r) - e.x, y: cy + dx * Math.sin(r) + dy * Math.cos(r) - e.y };
}

export function localToWorld(e: Turned, p: Point): Point {
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;
  const r = (e.rotation * Math.PI) / 180;
  const dx = p.x + e.x - cx;
  const dy = p.y + e.y - cy;
  return { x: cx + dx * Math.cos(r) - dy * Math.sin(r), y: cy + dx * Math.sin(r) + dy * Math.cos(r) };
}

/**
 * A path's new box and points (as fractions) after its points changed in
 * its local frame: the box fits the curve again, and moves so that the
 * drawing stays where it is on the board, turned or not.
 */
export function reframe(e: Turned, local: readonly PathPoint[], closed: boolean): { x: number; y: number; w: number; h: number; points: PathPoint[] } {
  const b = pathBox(local, closed);
  const w = Math.max(1, b.w);
  const h = Math.max(1, b.h);
  // The new box's centre, where it is on the board.
  const c = localToWorld(e, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const points = local.map((p) => ({
    x: (p.x - b.x) / w,
    y: (p.y - b.y) / h,
    ...(p.in ? { in: { x: p.in.x / w, y: p.in.y / h } } : {}),
    ...(p.out ? { out: { x: p.out.x / w, y: p.out.y / h } } : {}),
  }));
  return { x: c.x - w / 2, y: c.y - h / 2, w, h, points };
}

/** Points on the board (a path being drawn) as a new path's box and points. */
export function pathFromWorld(points: readonly PathPoint[], closed: boolean) {
  return reframe({ x: 0, y: 0, w: 0, h: 0, rotation: 0 }, points, closed);
}

/* ——— Freehand ——— */

export type StrokePoint = [number, number, number?];

/**
 * How a stroke is drawn: plain (as the hand went) or smoothed. Smoothing
 * only evens out the path; the line keeps its width (only a real pen's
 * pressure thins it).
 */
function strokeOptions(width: number, smoothing: number, pressure: boolean) {
  return {
    size: width,
    thinning: pressure ? 0.5 : 0,
    smoothing: smoothing ? 0.5 + smoothing * 0.4 : 0.1,
    streamline: smoothing ? 0.35 + smoothing * 0.3 : 0.1,
    simulatePressure: false,
    last: true,
  };
}

/** A stroke's outline (it's drawn filled), from points in local units. */
export function strokeD(points: readonly StrokePoint[], width: number, smoothing: number): string {
  if (!points.length) return '';
  const pressure = points.some((p) => p[2] !== undefined && p[2] !== 0.5);
  const outline = getStroke(points.map((p) => (p[2] === undefined ? [p[0], p[1]] : [p[0], p[1], p[2]])), strokeOptions(width, smoothing, pressure));
  if (outline.length < 2) return '';
  const f = (n: number) => Math.round(n * 100) / 100;
  let d = `M ${f(outline[0][0])} ${f(outline[0][1])}`;
  // Through the midpoints, so the outline is round.
  for (let i = 1; i < outline.length; i++) {
    const [x0, y0] = outline[i - 1];
    const [x1, y1] = outline[i];
    d += ` Q ${f(x0)} ${f(y0)} ${f((x0 + x1) / 2)} ${f((y0 + y1) / 2)}`;
  }
  return `${d} Z`;
}

/** Points drawn on the board as a stroke's box (room for its width) and points as fractions of it. */
export function strokeFromWorld(points: readonly StrokePoint[], width: number) {
  const pad = width / 2 + 1;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  const w = Math.max(...xs) + pad - x;
  const h = Math.max(...ys) + pad - y;
  return { x, y, w, h, points: points.map((p): StrokePoint => (p[2] === undefined ? [(p[0] - x) / w, (p[1] - y) / h] : [(p[0] - x) / w, (p[1] - y) / h, p[2]])) };
}
