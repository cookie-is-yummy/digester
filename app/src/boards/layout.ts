import type { Box } from './geometry';

/*
 * Tidy up: new places for things tied together, so that nothing sits on
 * anything else, ties cross as little as they can and don't run through
 * other things, tied things stay close and line up, arrows run the same
 * way (left to right if they can), and the whole fills a box the shape
 * of the screen rather than a tall column. Several layouts are tried
 * (in columns or rows by how things are tied, the long ones wrapped into
 * bands; where things are now, or round a circle, pulled into shape and
 * lined up) and the one that scores best is kept. Pure and repeatable:
 * the same board tidies the same way.
 */

export type TidyNode = { id: string; w: number; h: number; x: number; y: number };
/** A tie between two things; `directed` when it has one arrow, from `a` to `b`. */
export type TidyEdge = { a: string; b: string; directed?: boolean };
export type Placed = Map<string, { x: number; y: number }>;
export type TidyOptions = {
  /** The shape (width over height) the result should fill: the screen's. */
  aspect?: number;
};

const GAP = 48;
/** How far apart tied things sit, edge to edge. */
const TIE = 110;
/** Between columns or rows of a layered layout, and between its bands. */
const LANE = TIE + 30;

type Pt = { x: number; y: number };
type P = Pt[];
type Size = { w: number; h: number };
type E = { a: number; b: number; d: boolean };

export function tidy(nodes: readonly TidyNode[], edges: readonly TidyEdge[], opts: TidyOptions = {}): Placed {
  const n = nodes.length;
  const aspect = opts.aspect && opts.aspect > 0 ? opts.aspect : 1.6;
  const index = new Map(nodes.map((nd, i) => [nd.id, i]));
  const E = dedupe(
    edges.flatMap((e) => {
      const a = index.get(e.a);
      const b = index.get(e.b);
      return a === undefined || b === undefined || a === b ? [] : [{ a, b, d: !!e.directed }];
    }),
  );
  const sizes: Size[] = nodes.map((nd) => ({ w: nd.w, h: nd.h }));
  const start: P = nodes.map((nd) => ({ x: nd.x + nd.w / 2, y: nd.y + nd.h / 2 }));
  const centroid = mean(start);
  const L = TIE + GAP;

  // Laid out in columns or rows (already lined up: only pushed apart where they touch).
  const straight: P[] = [];
  for (const levels of layerings(n, E)) {
    for (const axis of ['x', 'y'] as const) {
      straight.push(place(levels, E, sizes, axis));
      const count = levels.length;
      for (const k of new Set([Math.ceil(count / 2), Math.ceil(count / 3), Math.ceil(Math.sqrt(count))])) {
        if (count >= 4 && k >= 2 && k < count) straight.push(place(levels, E, sizes, axis, k));
      }
    }
  }
  // Where things are now, and other starts, pulled into shape and lined up.
  const organic: P[] = [start, circle(n, sizes)];
  const rand = seeded(n * 7919 + E.length * 104729);
  for (let k = 0; k < 3; k++) organic.push(start.map((p) => ({ x: p.x + (rand() - 0.5) * L, y: p.y + (rand() - 0.5) * L })));

  // Each also mirrored, so the one nearest the order things are in now can win.
  const mirrored = straight.flatMap((c) => [c, c.map((q) => ({ x: -q.x, y: q.y })), c.map((q) => ({ x: q.x, y: -q.y }))]);
  const candidates = [...mirrored.map((c) => separate(c, sizes)), ...organic.map((c) => separate(align(relax(c, E, sizes, L), sizes), sizes))];
  let best: P = start;
  let bestScore = Infinity;
  for (const laid of candidates) {
    const s = score(laid, E, sizes, aspect) + 0.02 * moved(laid, start, centroid);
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

/** One tie per pair; a pair with an arrow keeps it. */
function dedupe(edges: E[]): E[] {
  const seen = new Map<string, E>();
  for (const e of edges) {
    const k = e.a < e.b ? `${e.a}:${e.b}` : `${e.b}:${e.a}`;
    const had = seen.get(k);
    if (!had || (!had.d && e.d)) seen.set(k, e);
  }
  return [...seen.values()];
}

const mean = (p: P) => ({ x: p.reduce((s, q) => s + q.x, 0) / (p.length || 1), y: p.reduce((s, q) => s + q.y, 0) / (p.length || 1) });

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ——— Layered: columns (or rows) by how things are tied ——— */

/**
 * Ways to put things in levels (each a column or row). With arrows, each
 * thing sits after everything pointing at it (cycles broken); things tied
 * without arrows follow their neighbours. Each group of tied things is
 * laid out from its most tied thing, and from one end of it.
 */
function layerings(n: number, E: readonly E[]): number[][][] {
  const und = Array.from({ length: n }, () => [] as number[]);
  for (const e of E) {
    und[e.a].push(e.b);
    und[e.b].push(e.a);
  }
  const directed = E.filter((e) => e.d);
  const out: number[][][] = [];
  for (const pick of ['hub', 'end', 'sides'] as const) {
    const level = new Array<number>(n).fill(0);
    const placed = new Array<boolean>(n).fill(false);
    if (directed.length) {
      // Longest path from the sources, along arrows that don't close a loop.
      const outs = Array.from({ length: n }, () => [] as number[]);
      const keep = acyclic(n, directed);
      for (const e of keep) outs[e.a].push(e.b);
      const indeg = new Array<number>(n).fill(0);
      for (const e of keep) indeg[e.b]++;
      const touched = new Set(directed.flatMap((e) => [e.a, e.b]));
      const queue = [...touched].filter((v) => indeg[v] === 0);
      for (const v of touched) placed[v] = true;
      while (queue.length) {
        const v = queue.shift()!;
        for (const w of outs[v]) {
          level[w] = Math.max(level[w], level[v] + 1);
          if (--indeg[w] === 0) queue.push(w);
        }
      }
    }
    // The rest, outward from what's placed, a level further each tie (`step`: which way).
    const spread = (from: number[], step = 1) => {
      const queue = [...from];
      while (queue.length) {
        const v = queue.shift()!;
        for (const w of und[v]) {
          if (placed[w]) continue;
          placed[w] = true;
          level[w] = level[v] + step;
          queue.push(w);
        }
      }
    };
    const byDegree = [...und.keys()].sort((a, b) => und[b].length - und[a].length || a - b);
    spread(byDegree.filter((v) => placed[v]));
    for (const hub of byDegree) {
      if (placed[hub]) continue;
      const root = pick === 'end' ? farthest(hub, und) : hub;
      placed[root] = true;
      level[root] = 0;
      if (pick !== 'sides') {
        spread([root]);
        continue;
      }
      // What hangs off the root goes half to each side (the biggest first, to whichever side has less).
      const branches = und[root]
        .filter((w) => !placed[w])
        .map((w) => ({ w, size: reachable(w, und, placed, root) }))
        .sort((a, b) => b.size - a.size || a.w - b.w);
      let left = 0;
      let right = 0;
      for (const { w, size } of branches) {
        if (placed[w]) continue;
        const step = left < right ? -1 : 1;
        if (step < 0) left += size;
        else right += size;
        placed[w] = true;
        level[w] = step;
        spread([w], step);
      }
    }
    const min = Math.min(...level);
    const levels: number[][] = [];
    level.forEach((l, i) => (levels[l - min] ??= []).push(i));
    out.push(levels.filter(Boolean));
  }
  return out;
}

/** How many unplaced things `w` reaches without going back through `root`. */
function reachable(w: number, und: number[][], placed: readonly boolean[], root: number): number {
  const seen = new Set([root, w]);
  const queue = [w];
  while (queue.length) {
    for (const x of und[queue.shift()!]) {
      if (seen.has(x) || placed[x]) continue;
      seen.add(x);
      queue.push(x);
    }
  }
  return seen.size - 1;
}

/** The arrows that don't close a loop (a loop's last arrow is left out). */
function acyclic(n: number, directed: readonly E[]): E[] {
  const outs = Array.from({ length: n }, () => [] as E[]);
  for (const e of directed) outs[e.a].push(e);
  const state = new Array<number>(n).fill(0);
  const keep: E[] = [];
  const visit = (v: number) => {
    state[v] = 1;
    for (const e of outs[v]) {
      if (state[e.b] === 1) continue;
      keep.push(e);
      if (state[e.b] === 0) visit(e.b);
    }
    state[v] = 2;
  };
  for (let v = 0; v < n; v++) if (state[v] === 0) visit(v);
  return keep;
}

/** The thing furthest (in ties) from `v`: one end of its group. */
function farthest(v: number, und: number[][]): number {
  const dist = new Map([[v, 0]]);
  const queue = [v];
  let last = v;
  while (queue.length) {
    const u = queue.shift()!;
    last = u;
    for (const w of und[u]) {
      if (!dist.has(w)) {
        dist.set(w, dist.get(u)! + 1);
        queue.push(w);
      }
    }
  }
  return last;
}

/**
 * Levels as columns (axis x: they run left to right) or rows (axis y: top
 * to bottom). Within a level, each thing sits level with what it's tied
 * to, as far as room allows, so chains come out straight. With `wrap`,
 * every `wrap` levels start a new band beside the last (across the other
 * axis); without arrows the bands snake back, so the ties between them
 * stay short.
 */
function place(given: number[][], E: readonly E[], sizes: Size[], axis: 'x' | 'y', wrap?: number): P {
  const levels = given.map((row) => [...row]);
  const along = (i: number) => (axis === 'x' ? sizes[i].w : sizes[i].h);
  const across = (i: number) => (axis === 'x' ? sizes[i].h : sizes[i].w);
  const nb = new Map<number, number[]>();
  for (const e of E) {
    nb.set(e.a, [...(nb.get(e.a) ?? []), e.b]);
    nb.set(e.b, [...(nb.get(e.b) ?? []), e.a]);
  }
  const levelOf = new Map<number, number>();
  levels.forEach((row, l) => row.forEach((i) => levelOf.set(i, l)));
  const cross = new Map<number, number>();
  // Start packed in order, then settle each level toward its neighbours, a few times each way.
  const pack = (row: number[], want: (i: number) => number) => {
    const sorted = [...row].sort((a, b) => want(a) - want(b) || a - b);
    const pos: number[] = [];
    let end = -Infinity;
    for (const i of sorted) {
      const lo = end === -Infinity ? -Infinity : end + across(i) / 2;
      const c = Math.max(want(i), lo);
      pos.push(c);
      end = c + across(i) / 2 + GAP;
    }
    // Keep the level centred on where its things wanted to be.
    const shift = sorted.reduce((s, i, k) => s + (want(i) - pos[k]), 0) / (sorted.length || 1);
    sorted.forEach((i, k) => cross.set(i, pos[k] + shift));
    return sorted;
  };
  levels.forEach((row, l) => (levels[l] = pack(row, () => 0)));
  const wanted = (i: number, from: (l: number) => boolean) => {
    const ns = (nb.get(i) ?? []).filter((j) => from(levelOf.get(j)!));
    return ns.length ? ns.reduce((s, j) => s + cross.get(j)!, 0) / ns.length : (cross.get(i) ?? 0);
  };
  for (let sweep = 0; sweep < 6; sweep++) {
    const down = sweep % 2 === 0;
    const order = levels.map((_, l) => l);
    if (!down) order.reverse();
    for (const l of order) {
      levels[l] = pack(levels[l], (i) => wanted(i, (m) => (down ? m < l : m > l) || (sweep > 3 && m !== l)));
    }
  }
  // Each level's thickness along the axis, and how far it reaches across.
  const thick = levels.map((row) => Math.max(...row.map(along)));
  const lo = levels.map((row) => Math.min(...row.map((i) => cross.get(i)! - across(i) / 2)));
  const hi = levels.map((row) => Math.max(...row.map((i) => cross.get(i)! + across(i) / 2)));
  const directed = E.some((e) => e.d);
  const k = wrap ?? levels.length;
  const p: P = new Array(sizes.length);
  let bandAt = 0;
  for (let b = 0; b * k < levels.length; b++) {
    const ls = levels.map((_, l) => l).slice(b * k, b * k + k);
    const top = Math.min(...ls.map((l) => lo[l]));
    const bottom = Math.max(...ls.map((l) => hi[l]));
    const order = !directed && b % 2 === 1 ? [...ls].reverse() : ls;
    let a = 0;
    for (const l of order) {
      for (const i of levels[l]) {
        const s = a + thick[l] / 2;
        const c = bandAt - top + cross.get(i)!;
        p[i] = axis === 'x' ? { x: s, y: c } : { x: c, y: s };
      }
      a += thick[l] + LANE;
    }
    bandAt += bottom - top + LANE;
  }
  return p;
}

/* ——— Organic: pulled into shape ——— */

/** Pulls tied things to a comfortable distance and pushes everything apart (a spring layout, cooled). */
function relax(start: P, E: readonly E[], sizes: Size[], L: number): P {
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
    for (const { a, b, d: arrow } of E) {
      const dx = p[b].x - p[a].x;
      const dy = p[b].y - p[a].y;
      const d = Math.hypot(dx, dy) || 1;
      const rest = reach(dx / d, dy / d, sizes[a], sizes[b]) + TIE;
      const pull = (d - rest) * 0.5;
      f[a].x += (dx / d) * pull;
      f[a].y += (dy / d) * pull;
      f[b].x -= (dx / d) * pull;
      f[b].y -= (dy / d) * pull;
      // An arrow leans its head to the right.
      if (arrow) {
        f[a].x -= L * 0.08;
        f[b].x += L * 0.08;
      }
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
function reach(ux: number, uy: number, a: Size, b: Size): number {
  // Where the line from a centre leaves its box: the nearer of the vertical and horizontal sides.
  const half = (s: Size) => Math.min(Math.abs(ux) > 1e-6 ? s.w / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? s.h / 2 / Math.abs(uy) : Infinity);
  return half(a) + half(b);
}

/** Lines things up: centres nearly in a column or a row are put exactly in it. */
function align(start: P, sizes: Size[]): P {
  const p = start.map((q) => ({ ...q }));
  for (const key of ['x', 'y'] as const) {
    const dim = key === 'x' ? 'w' : 'h';
    const order = p.map((_, i) => i).sort((a, b) => p[a][key] - p[b][key]);
    let run: number[] = [];
    const flush = () => {
      if (run.length > 1) {
        const m = run.reduce((s, i) => s + p[i][key], 0) / run.length;
        for (const i of run) p[i][key] = m;
      }
      run = [];
    };
    for (const i of order) {
      const last = run[run.length - 1];
      const tol = last === undefined ? 0 : Math.min(110, Math.max(24, 0.45 * Math.min(sizes[i][dim], sizes[last][dim])));
      if (last !== undefined && p[i][key] - p[run[0]][key] > tol) flush();
      run.push(i);
    }
    flush();
  }
  return p;
}

/** Moves things apart until no two are closer than the gap (the smaller way out each time). */
function separate(start: P, sizes: Size[]): P {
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
          const s = (p[i].x < p[j].x || (p[i].x === p[j].x && i < j) ? -1 : 1) * (ox / 2 + 0.5);
          p[i].x += s;
          p[j].x -= s;
        } else {
          const s = (p[i].y < p[j].y || (p[i].y === p[j].y && i < j) ? -1 : 1) * (oy / 2 + 0.5);
          p[i].y += s;
          p[j].y -= s;
        }
      }
    }
    if (!any) break;
  }
  return p;
}

function circle(n: number, sizes: Size[]): P {
  const around = sizes.reduce((s, z) => s + Math.max(z.w, z.h) + GAP, 0);
  const r = Math.max(120, around / (2 * Math.PI));
  return sizes.map((_, i) => ({ x: Math.cos((i / n) * 2 * Math.PI) * r, y: Math.sin((i / n) * 2 * Math.PI) * r }));
}

/* ——— Scoring ——— */

function boxOf(p: Pt, s: Size): Box {
  return { x: p.x - s.w / 2, y: p.y - s.h / 2, w: s.w, h: s.h };
}

/**
 * Lower is better: overlaps, then ties crossing or running through
 * things, arrows running against the rest, a shape far from the
 * screen's (or, for arrows, not left to right), ties that aren't
 * straight across or down, and length.
 */
function score(p: P, E: readonly E[], sizes: Size[], aspect: number): number {
  let overlap = 0;
  for (let i = 0; i < p.length; i++) {
    for (let j = i + 1; j < p.length; j++) {
      const ox = (sizes[i].w + sizes[j].w) / 2 - Math.abs(p[i].x - p[j].x);
      const oy = (sizes[i].h + sizes[j].h) / 2 - Math.abs(p[i].y - p[j].y);
      if (ox > 0 && oy > 0) overlap += 1 + (ox * oy) / 1000;
    }
  }
  let crossings = 0;
  for (let x = 0; x < E.length; x++) {
    for (let y = x + 1; y < E.length; y++) {
      const { a: i, b: j } = E[x];
      const { a: k, b: l } = E[y];
      if (i === k || i === l || j === k || j === l) continue;
      if (segmentsCross(p[i], p[j], p[k], p[l])) crossings++;
    }
  }
  let through = 0;
  for (const { a: i, b: j } of E) {
    for (let k = 0; k < p.length; k++) {
      if (k === i || k === j) continue;
      if (segmentHitsBox(p[i], p[j], boxOf(p[k], sizes[k]))) through++;
    }
  }
  // Edge to edge, so wide cards side by side don't count as further apart than stacked ones.
  const length = E.reduce((s, { a, b }) => {
    const dx = p[b].x - p[a].x;
    const dy = p[b].y - p[a].y;
    const d = Math.hypot(dx, dy) || 1;
    return s + Math.max(0, d - reach(dx / d, dy / d, sizes[a], sizes[b]));
  }, 0);
  // How far each tie is from straight across or straight down.
  const skew = E.reduce((s, { a, b }) => s + Math.min(Math.abs(p[a].x - p[b].x), Math.abs(p[a].y - p[b].y)), 0);
  // Arrows: those running against the way most run, and how far the whole is from left to right.
  const arrows = E.filter((e) => e.d);
  let against = 0;
  let sideways = 0;
  if (arrows.length) {
    const flow = arrows.reduce((s, { a, b }) => ({ x: s.x + Math.sign(p[b].x - p[a].x), y: s.y + Math.sign(p[b].y - p[a].y) }), { x: 0, y: 0 });
    const f = Math.hypot(flow.x, flow.y) || 1;
    for (const { a, b } of arrows) {
      const dx = p[b].x - p[a].x;
      const dy = p[b].y - p[a].y;
      const d = Math.hypot(dx, dy) || 1;
      if ((dx * flow.x + dy * flow.y) / (d * f) < 0.3) against++;
      // Left to right reads best: an arrow not pointing mostly right costs a little.
      if (dx < 0.5 * d) sideways++;
    }
  }
  // The screen it takes: the smallest box the screen's shape that holds it all (a tall column on a wide screen needs a big one).
  const xs = p.map((q, i) => [q.x - sizes[i].w / 2, q.x + sizes[i].w / 2]).flat();
  const ys = p.map((q, i) => [q.y - sizes[i].h / 2, q.y + sizes[i].h / 2]).flat();
  const W = Math.max(...xs) - Math.min(...xs);
  const H = Math.max(...ys) - Math.min(...ys);
  const screenW = Math.max(W, H * aspect);
  const screen = Math.sqrt(screenW * (screenW / aspect));
  return overlap * 100000 + crossings * 2000 + through * 1500 + against * 2500 + sideways * 700 + screen * 0.6 + skew + length;
}

function moved(p: P, start: P, centroid: Pt): number {
  const m = mean(p);
  return p.reduce((s, q, i) => s + Math.hypot(q.x - m.x + centroid.x - start[i].x, q.y - m.y + centroid.y - start[i].y), 0);
}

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
