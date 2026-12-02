import { applyOps, withDescendants } from './changes';
import { hiddenIds, shownAs } from './collections';
import { moveOps, refileOps, selectionBox } from './edit';
import { elementBounds, type Box } from './geometry';
import { tidy, type TidyEdge } from './layout';
import type { BoardDoc, BoardElement, BoardOp } from './types';

/*
 * What's tied to what, at the level a click picks (a group as a whole, a
 * frame as a whole, unless one is entered): everything a selection is
 * tied to, directly or through others, and tidying that up (a frame
 * moving as one, with what's tied inside it tidied there).
 */

/** Every unit directly in `container` (what a tie there can reach). */
function unitsIn(doc: BoardDoc, container: string | null): string[] {
  return doc.elements.filter((e) => (e.parentId ?? null) === container && e.kind !== 'comment').map((e) => e.id);
}

/**
 * The selection and everything tied to it, however far along the ties,
 * at the level of what the selection is in: a tie to something in a
 * frame (or group) brings in the whole frame, and what's tied to it.
 */
export function tiedTo(doc: BoardDoc, ids: Iterable<string>): string[] {
  const { units, container } = tidyUnits(doc, [...ids]);
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const adj = new Map<string, string[]>();
  for (const { a, b } of tiesAmong(doc, els, new Set(unitsIn(doc, container)), container)) {
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  }
  const found = new Set(units);
  const queue = [...found];
  while (queue.length) {
    for (const next of adj.get(queue.shift()!) ?? []) {
      if (!found.has(next)) {
        found.add(next);
        queue.push(next);
      }
    }
  }
  return [...found];
}

/** Whether any of `ids` (or what's in them) is tied to something at their level. */
export function hasTies(doc: BoardDoc, ids: Iterable<string>): boolean {
  const { units, container } = tidyUnits(doc, [...ids]);
  const set = new Set(units);
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  return tiesAmong(doc, els, new Set(unitsIn(doc, container)), container).some(({ a, b }) => set.has(a) || set.has(b));
}

/** A frame's room round what's in it, once tidied. */
const FRAME_PAD = 40;

type Els = Map<string, BoardElement>;

/** The innermost thing (frame, group or collection) that all of `ids` are in, or null for the board. */
function containerOf(els: Els, ids: readonly string[]): string | null {
  const chain = (id: string) => {
    const out: string[] = [];
    let p = els.get(id)?.parentId ?? null;
    while (p) {
      out.unshift(p);
      p = els.get(p)?.parentId ?? null;
    }
    return out;
  };
  const chains = ids.map(chain);
  let common: string | null = null;
  for (let k = 0; chains.every((c) => k < c.length && c[k] === chains[0][k]); k++) common = chains[0][k];
  return common;
}

/** What `id` counts as among the things directly in `container`: itself, or the frame or group it's in there. */
function unitIn(els: Els, id: string, container: string | null): string | null {
  let at = els.get(id);
  while (at && (at.parentId ?? null) !== container) at = at.parentId ? els.get(at.parentId) : undefined;
  return at?.id ?? null;
}

/** The ties among `units` (things directly in `container`), each pair once, with their arrows. */
function tiesAmong(doc: BoardDoc, els: Els, units: ReadonlySet<string>, container: string | null): TidyEdge[] {
  const hidden = hiddenIds(doc);
  const out: TidyEdge[] = [];
  for (const l of doc.links) {
    const a = unitIn(els, shownAs(doc, l.from, hidden), container);
    const b = unitIn(els, shownAs(doc, l.to, hidden), container);
    if (!a || !b || a === b || !units.has(a) || !units.has(b)) continue;
    if (l.arrow === 'end') out.push({ a, b, directed: true });
    else if (l.arrow === 'start') out.push({ a: b, b: a, directed: true });
    else out.push({ a, b });
  }
  return out;
}

const boxed = (doc: BoardDoc, id: string) => {
  const e = doc.elements.find((x) => x.id === id)!;
  const b = elementBounds(doc, e);
  return { id, x: b.x, y: b.y, w: b.w, h: b.h };
};

/** Lays out `units` (things directly in `container`) by their ties, as one change; frames among them are laid out inside first. */
function layOut(doc: BoardDoc, units: readonly string[], container: string | null, aspect: number): BoardOp[] {
  let now = doc;
  const ops: BoardOp[] = [];
  const els = () => new Map(now.elements.map((e) => [e.id, e]));
  // A frame keeps what's in it together: what's tied inside it is tidied there, and it's fitted round them.
  for (const id of units) {
    if (els().get(id)?.kind !== 'frame') continue;
    const inside = layFrame(now, id, aspect);
    now = applyOps(now, inside);
    ops.push(...inside);
  }
  const set = new Set(units);
  const edges = tiesAmong(now, els(), set, container);
  if (!edges.length) return ops;
  const nodes = units.map((id) => boxed(now, id));
  const placed = tidy(nodes, edges, { aspect });
  for (const nd of nodes) {
    const to = placed.get(nd.id)!;
    if (to.x !== nd.x || to.y !== nd.y) ops.push(...moveOps(now, [nd.id], to.x - nd.x, to.y - nd.y));
  }
  return ops;
}

/** Tidies what's tied inside a frame, and fits the frame round what's in it. Nothing, if nothing in it is tied. */
function layFrame(doc: BoardDoc, frameId: string, aspect: number): BoardOp[] {
  const inside = doc.elements.filter((e) => e.parentId === frameId && e.kind !== 'comment').map((e) => e.id);
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  if (inside.length < 2 || !tiesAmong(doc, els, new Set(inside), frameId).length) return [];
  const ops = layOut(doc, inside, frameId, aspect);
  const after = applyOps(doc, ops);
  const box = selectionBox(after, inside);
  if (!box) return ops;
  return [...ops, { op: 'patch', elements: [{ id: frameId, set: { x: box.x - FRAME_PAD, y: box.y - FRAME_PAD, w: box.w + FRAME_PAD * 2, h: box.h + FRAME_PAD * 2 } }] }];
}

/** For each frame among `units`, what's in it mirrored across or up and down, if that makes fewer ties cross. */
function unturn(doc: BoardDoc, units: readonly string[]): BoardOp[] {
  const ops: BoardOp[] = [];
  let now = doc;
  for (const id of units) {
    const f = now.elements.find((e) => e.id === id);
    if (f?.kind !== 'frame') continue;
    let best: BoardOp[] = [];
    let fewest = crossings(now, units);
    for (const axis of ['x', 'y'] as const) {
      const flip = mirrorInside(now, f, axis);
      const n = crossings(applyOps(now, flip), units);
      if (n < fewest) {
        fewest = n;
        best = flip;
      }
    }
    now = applyOps(now, best);
    ops.push(...best);
  }
  return ops;
}

/** Everything inside a frame mirrored across its middle (`x`: left and right; `y`: up and down). */
function mirrorInside(doc: BoardDoc, f: BoardElement, axis: 'x' | 'y'): BoardOp[] {
  const inside = [...withDescendants(doc, [f.id])].filter((id) => id !== f.id);
  const c = axis === 'x' ? f.x * 2 + f.w : f.y * 2 + f.h;
  return [{ op: 'patch', elements: inside.map((id) => {
    const e = doc.elements.find((x) => x.id === id)!;
    return { id, set: axis === 'x' ? { x: c - e.x - e.w } : { y: c - e.y - e.h } };
  }) }];
}

/** How many ties cross among the things in `units` (and in them), centre to centre. */
function crossings(doc: BoardDoc, units: readonly string[]): number {
  const inside = withDescendants(doc, units);
  const hidden = hiddenIds(doc);
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const mid = (id: string) => {
    const b = elementBounds(doc, els.get(id)!);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  };
  const segs = doc.links.flatMap((l) => {
    const a = shownAs(doc, l.from, hidden);
    const b = shownAs(doc, l.to, hidden);
    return inside.has(a) && inside.has(b) && a !== b && els.has(a) && els.has(b) ? [{ a, b, p: mid(a), q: mid(b) }] : [];
  });
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  let n = 0;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i];
      const t = segs[j];
      if (s.a === t.a || s.a === t.b || s.b === t.a || s.b === t.b) continue;
      if (cross(t.p, t.q, s.p) * cross(t.p, t.q, s.q) < 0 && cross(s.p, s.q, t.p) * cross(s.p, s.q, t.q) < 0) n++;
    }
  }
  return n;
}

/** Room kept between what's tidied and what's around it. */
const CLEAR = 32;

/** Moves `units` together the least way that keeps them off the other things in `container` (nothing, if they're clear). Also places what's added to a board. */
export function clearOf(doc: BoardDoc, units: readonly string[], container: string | null): BoardOp[] {
  const set = new Set(units);
  const hidden = hiddenIds(doc);
  const boxes = units.map((id) => boxed(doc, id));
  const others: Box[] = doc.elements
    .filter((e) => (e.parentId ?? null) === container && !set.has(e.id) && e.kind !== 'comment' && !hidden.has(e.id))
    .map((e) => elementBounds(doc, e));
  if (!others.length) return [];
  const hits = (dx: number, dy: number) =>
    boxes.some((b) => others.some((o) => b.x + dx < o.x + o.w + CLEAR && b.x + b.w + dx > o.x - CLEAR && b.y + dy < o.y + o.h + CLEAR && b.y + b.h + dy > o.y - CLEAR));
  if (!hits(0, 0)) return [];
  // Rings outward, nearest first in each.
  const STEP = 24;
  for (let ring = 1; ring <= 120; ring++) {
    const spots: [number, number][] = [];
    for (let i = -ring; i <= ring; i++) spots.push([i, -ring], [i, ring], [-ring, i], [ring, i]);
    spots.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
    for (const [i, j] of spots) {
      if (!hits(i * STEP, j * STEP)) return moveOps(doc, units, i * STEP, j * STEP);
    }
  }
  return [];
}

/** The things tidying `ids` moves: each at the level of what they're all in. */
function tidyUnits(doc: BoardDoc, ids: readonly string[]): { units: string[]; container: string | null } {
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const container = containerOf(els, ids);
  // An open collection lays out its own sheet.
  if (container && els.get(container)?.kind === 'collection') return { units: [], container };
  const units = [...new Set(ids.map((id) => unitIn(els, id, container)).filter((u): u is string => !!u && els.get(u)?.kind !== 'comment'))];
  return { units, container };
}

/** Whether tidying `ids` has anything to work with: two or more of them tied together (a frame counting as what's in it). */
export function canTidy(doc: BoardDoc, ids: readonly string[]): boolean {
  if (ids.length < 2) return false;
  const { units, container } = tidyUnits(doc, ids);
  return units.length > 1 && tiesAmong(doc, new Map(doc.elements.map((e) => [e.id, e])), new Set(units), container).length > 0;
}

/**
 * Moves `ids` so they overlap as little as they can, their ties cross as
 * little and run straight, arrows run one way, and the whole fits the
 * screen's shape (`aspect`; layout.ts). A frame moves as one, with what's
 * tied inside it tidied there; if they're all in one frame, it grows to
 * hold them. One change.
 */
export function tidyOps(doc: BoardDoc, ids: readonly string[], aspect = 1.6): BoardOp[] {
  const { units, container } = tidyUnits(doc, ids);
  if (units.length < 2) return [];
  const laid = layOut(doc, units, container, aspect);
  if (!laid.length) return [];
  // A frame laid out inside is turned (mirrored) if that uncrosses the ties leaving it.
  const turned = [...laid, ...unturn(applyOps(doc, laid), units)];
  // Clear of everything else there: the whole slides, as laid out, to the nearest free place.
  const ops = [...turned, ...clearOf(applyOps(doc, turned), units, container)];
  const after = applyOps(doc, ops);
  const c = container ? after.elements.find((e) => e.id === container) : undefined;
  if (c?.kind === 'frame') {
    // Everything stays in its frame: it grows if it has to.
    const kids = after.elements.filter((e) => e.parentId === c.id && e.kind !== 'comment').map((e) => e.id);
    const box = selectionBox(after, kids);
    if (box) {
      const x = Math.min(c.x, box.x - FRAME_PAD);
      const y = Math.min(c.y, box.y - FRAME_PAD);
      const w = Math.max(c.x + c.w, box.x + box.w + FRAME_PAD) - x;
      const h = Math.max(c.y + c.h, box.y + box.h + FRAME_PAD) - y;
      if (x !== c.x || y !== c.y || w !== c.w || h !== c.h) ops.push({ op: 'patch', elements: [{ id: c.id, set: { x, y, w, h } }] });
    }
    return ops;
  }
  return [...ops, ...refileOps(applyOps(doc, ops), units)];
}
