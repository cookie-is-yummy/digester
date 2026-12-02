import type { Box } from './geometry';

/*
 * Tidy up: new places for things tied together, so that nothing sits on
 * anything else, ties cross as little as they can and don't run through
 * other things, and tied things stay close. Several layouts are tried
 * (where things are now, pulled into shape; in rows by how they're tied;
 * round a circle) and the one that scores best is kept. Pure and
 * repeatable: the same board tidies the same way.
 */

export type TidyNode = { id: string; w: number; h: number; x: number; y: number };
export type TidyEdge = readonly [string, string];
export type Placed = Map<string, { x: number; y: number }>;

const GAP = 48;
/** How far apart tied things sit, edge to edge. */
const TIE = 110;

type P = { x: number; y: number }[];

export function tidy(nodes: readonly TidyNode[], edges: readonly TidyEdge[]): Placed {
  const n = nodes.length;
  const index = new Map(nodes.map((nd, i) => [nd.id, i]));
  const E = dedupe(edges.map(([a, b]) => [index.get(a), index.get(b)] as const).filter((e): e is readonly [number, number] => e[0] !== undefined && e[1] !== undefined && e[0] !== e[1]));
  const sizes = nodes.map((nd) => ({ w: nd.w, h: nd.h }));
  const start: P = nodes.map((nd) => ({ x: nd.x + nd.w / 2, y: nd.y + nd.h / 2 }));
  const centroid = mean(start);
  const L = TIE + GAP;

  const candidates: P[] = [start, layered(n, E, sizes), circle(n, sizes)];
  const rand = seeded(n * 7919 + E.length * 104729);
  for (let k = 0; k < 3; k++) candidates.push(start.map((p) => ({ x: p.x + (rand() - 0.5) * L, y: p.y + (rand() - 0.5) * L })));

  let best: P = start;
  let bestScore = Infinity;
  for (const c of candidates) {
    const laid = separate(relax(c, E, sizes, L), sizes);
    const s = score(laid, E, sizes) + 0.02 * moved(laid, start, centroid);
    if (s < bestScore) {
      bestScore = s;
      best = laid;
    }
  }
  // Keep it where it was on the board: same middle.
  const m = mean(best);
  const out: Placed = new Map();
  nodes.forEach((nd, i) => {
    out.set(nd.id, { x: Math.round(best[i].x - m.x + centroid.x - nd.w / 2), y: Math.round(best[i].y - m.y + centroid.y - nd.h / 2) });
  });
  return out;
}

function dedupe(edges: (readonly [number, number])[]): (readonly [number, number])[] {
  const seen = new Set<string>();
  return edges.filter(([a, b]) => {
    const k = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const mean = (p: P) => ({ x: p.reduce((s, q) => s + q.x, 0) / (p.length || 1), y: p.reduce((s, q) => s + q.y, 0) / (p.length || 1) });

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Pulls tied things to a comfortable distance and pushes everything apart (a spring layout, cooled). */
function relax(start: P, E: readonly (readonly [number, number])[], sizes: { w: number; h: number }[], L: number): P {
  const p = start.map((q) => ({ ...q }));
  const n = p.length;
  let t = L * 0.6;
  for (let it = 0; it < 220; it++) {
    const f = p.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = p[i].x - p[j].x;
        let dy = p[i].y - p[j].y;
        if (!dx && !dy) {
          dx = (i - j) * 0.1;
          dy = 0.1;
        }
        const d = Math.hypot(dx, dy);
        // Room each needs: half their sizes along the line between them, and the gap.
        const need = reach(dx / d, dy / d, sizes[i], sizes[j]) + GAP;
        // Hard apart when too close; beyond that, a faint push so loose things don't bunch.
        const push = d < need ? (need - d) * 0.9 : (need * need) / d / 40;
        f[i].x += (dx / d) * push;
        f[i].y += (dy / d) * push;
        f[j].x -= (dx / d) * push;
        f[j].y -= (dy / d) * push;
      }
    }
    for (const [a, b] of E) {
      const dx = p[b].x - p[a].x;
      const dy = p[b].y - p[a].y;
      const d = Math.hypot(dx, dy) || 1;
      const rest = reach(dx / d, dy / d, sizes[a], sizes[b]) + TIE;
      const pull = (d - rest) * 0.5;
      f[a].x += (dx / d) * pull;
      f[a].y += (dy / d) * pull;
      f[b].x -= (dx / d) * pull;
      f[b].y -= (dy / d) * pull;
    }
    for (let i = 0; i < n; i++) {
      const m = Math.hypot(f[i].x, f[i].y);
      if (m > 0) {
        const step = Math.min(m, t);
        p[i].x += (f[i].x / m) * step;
        p[i].y += (f[i].y / m) * step;
      }
    }
    t *= 0.975;
  }
  return p;
}

/** Centre to centre, how far two things reach towards each other along a direction (unit dx, dy): half of each, edge to edge. */
function reach(ux: number, uy: number, a: { w: number; h: number }, b: { w: number; h: number }): number {
  // Where the line from a centre leaves its box: the nearer of the vertical and horizontal sides.
  const half = (s: { w: number; h: number }) => Math.min(Math.abs(ux) > 1e-6 ? s.w / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? s.h / 2 / Math.abs(uy) : Infinity);
  return half(a) + half(b);
}

/** Moves things apart until no two are closer than the gap (the smaller way out each time). */
function separate(start: P, sizes: { w: number; h: number }[]): P {
  const p = start.map((q) => ({ ...q }));
  for (let pass = 0; pass < 80; pass++) {
    let any = false;
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        const ox = (sizes[i].w + sizes[j].w) / 2 + GAP / 2 - Math.abs(p[i].x - p[j].x);
        const oy = (sizes[i].h + sizes[j].h) / 2 + GAP / 2 - Math.abs(p[i].y - p[j].y);
        if (ox <= 0 || oy <= 0) continue;
        any = true;
        if (ox < oy) {
          const s = (p[i].x < p[j].x ? -1 : 1) * (ox / 2 + 0.5);
          p[i].x += s;
          p[j].x -= s;
        } else {
          const s = (p[i].y < p[j].y ? -1 : 1) * (oy / 2 + 0.5);
          p[i].y += s;
          p[j].y -= s;
        }
      }
    }
    if (!any) break;
  }
  return p;
}

/** In rows by how far each is (in ties) from the most tied one; each row ordered by its neighbours above. */
function layered(n: number, E: readonly (readonly [number, number])[], sizes: { w: number; h: number }[]): P {
  const adj = Array.from({ length: n }, () => [] as number[]);
  for (const [a, b] of E) {
    adj[a].push(b);
    adj[b].push(a);
  }
  const level = new Array<number>(n).fill(-1);
  const order = [...adj.keys()].sort((a, b) => adj[b].length - adj[a].length);
  let next = 0;
  for (const root of order) {
    if (level[root] >= 0) continue;
    const base = next;
    level[root] = base;
    const queue = [root];
    while (queue.length) {
      const v = queue.shift()!;
      for (const w of adj[v]) {
        if (level[w] < 0) {
          level[w] = level[v] + 1;
          queue.push(w);
        }
      }
      next = Math.max(next, level[v] + 1);
    }
  }
  const rows: number[][] = [];
  level.forEach((l, i) => (rows[l] ??= []).push(i));
  const xs = new Array<number>(n).fill(0);
  const p: P = new Array(n);
  let y = 0;
  rows.forEach((row, r) => {
    if (r > 0) row.sort((a, b) => avg(adj[a].filter((x) => level[x] < r).map((x) => xs[x])) - avg(adj[b].filter((x) => level[x] < r).map((x) => xs[x])));
    const h = Math.max(...row.map((i) => sizes[i].h));
    const width = row.reduce((s, i) => s + sizes[i].w, 0) + GAP * 2 * (row.length - 1);
    let x = -width / 2;
    for (const i of row) {
      xs[i] = x + sizes[i].w / 2;
      p[i] = { x: xs[i], y: y + h / 2 };
      x += sizes[i].w + GAP * 2;
    }
    y += h + GAP * 2.5;
  });
  return p;
}

const avg = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);

function circle(n: number, sizes: { w: number; h: number }[]): P {
  const around = sizes.reduce((s, z) => s + Math.max(z.w, z.h) + GAP, 0);
  const r = Math.max(120, around / (2 * Math.PI));
  return sizes.map((_, i) => ({ x: Math.cos((i / n) * 2 * Math.PI) * r, y: Math.sin((i / n) * 2 * Math.PI) * r }));
}

function boxOf(p: { x: number; y: number }, s: { w: number; h: number }): Box {
  return { x: p.x - s.w / 2, y: p.y - s.h / 2, w: s.w, h: s.h };
}

/** Lower is better: overlaps, then ties crossing or running through things, then length. */
function score(p: P, E: readonly (readonly [number, number])[], sizes: { w: number; h: number }[]): number {
  let overlap = 0;
  for (let i = 0; i < p.length; i++) {
    for (let j = i + 1; j < p.length; j++) {
      const ox = (sizes[i].w + sizes[j].w) / 2 - Math.abs(p[i].x - p[j].x);
      const oy = (sizes[i].h + sizes[j].h) / 2 - Math.abs(p[i].y - p[j].y);
      if (ox > 0 && oy > 0) overlap += 1 + (ox * oy) / 1000;
    }
  }
  let crossings = 0;
  for (let a = 0; a < E.length; a++) {
    for (let b = a + 1; b < E.length; b++) {
      const [i, j] = E[a];
      const [k, l] = E[b];
      if (i === k || i === l || j === k || j === l) continue;
      if (segmentsCross(p[i], p[j], p[k], p[l])) crossings++;
    }
  }
  let through = 0;
  for (const [i, j] of E) {
    for (let k = 0; k < p.length; k++) {
      if (k === i || k === j) continue;
      if (segmentHitsBox(p[i], p[j], boxOf(p[k], sizes[k]))) through++;
    }
  }
  const length = E.reduce((s, [i, j]) => s + Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y), 0);
  return overlap * 100000 + crossings * 2000 + through * 1500 + length;
}

function moved(p: P, start: P, centroid: { x: number; y: number }): number {
  const m = mean(p);
  return p.reduce((s, q, i) => s + Math.hypot(q.x - m.x + centroid.x - start[i].x, q.y - m.y + centroid.y - start[i].y), 0);
}

type Pt = { x: number; y: number };
const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function segmentHitsBox(a: Pt, b: Pt, r: Box): boolean {
  const c = [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ];
  const inside = (q: Pt) => q.x > r.x && q.x < r.x + r.w && q.y > r.y && q.y < r.y + r.h;
  if (inside(a) || inside(b)) return true;
  return [0, 1, 2, 3].some((i) => segmentsCross(a, b, c[i], c[(i + 1) % 4]));
}
