import { applyOps } from './changes';
import { hiddenIds, shownAs } from './collections';
import { moveOps, refileOps, selectable } from './edit';
import { elementBounds } from './geometry';
import { tidy } from './layout';
import type { BoardDoc, BoardOp } from './types';

/*
 * What's tied to what, at the level a click picks (a group as a whole, a
 * frame as a whole, unless one is entered): everything a selection is
 * tied to, directly or through others, and tidying that up.
 */

/** The ties between things at the level a click picks, each once. */
export function unitEdges(doc: BoardDoc, entered: string | null): [string, string][] {
  const seen = new Set<string>();
  const out: [string, string][] = [];
  const ids = new Set(doc.elements.map((e) => e.id));
  // A tie to something in a closed collection is a tie to the collection.
  const hidden = hiddenIds(doc);
  for (const l of doc.links) {
    if (!ids.has(l.from) || !ids.has(l.to)) continue;
    const a = selectable(doc, shownAs(doc, l.from, hidden), entered);
    const b = selectable(doc, shownAs(doc, l.to, hidden), entered);
    if (a === b) continue;
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push([a, b]);
  }
  return out;
}

/** The selection and everything tied to it, however far along the ties. */
export function tiedTo(doc: BoardDoc, ids: Iterable<string>, entered: string | null): string[] {
  const edges = unitEdges(doc, entered);
  const adj = new Map<string, string[]>();
  for (const [a, b] of edges) {
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  }
  const found = new Set(ids);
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

/** Whether any of `ids` is tied to something. */
export function hasTies(doc: BoardDoc, ids: Iterable<string>, entered: string | null): boolean {
  const set = new Set(ids);
  return unitEdges(doc, entered).some(([a, b]) => set.has(a) || set.has(b));
}

/** Whether tidying `ids` has anything to work with: two or more of them tied together. */
export function canTidy(doc: BoardDoc, ids: readonly string[], entered: string | null): boolean {
  const set = new Set(ids);
  return ids.length > 1 && unitEdges(doc, entered).some(([a, b]) => set.has(a) && set.has(b));
}

/** Moves `ids` so they overlap as little as they can, and their ties cross as little (layout.ts); one change. */
export function tidyOps(doc: BoardDoc, ids: readonly string[], entered: string | null): BoardOp[] {
  const set = new Set(ids);
  const nodes = ids.flatMap((id) => {
    const e = doc.elements.find((x) => x.id === id);
    if (!e) return [];
    const b = elementBounds(doc, e);
    return [{ id, x: b.x, y: b.y, w: b.w, h: b.h }];
  });
  const edges = unitEdges(doc, entered).filter(([a, b]) => set.has(a) && set.has(b));
  const placed = tidy(nodes, edges);
  const ops = nodes.flatMap((nd) => {
    const to = placed.get(nd.id)!;
    const dx = to.x - nd.x;
    const dy = to.y - nd.y;
    return dx || dy ? moveOps(doc, [nd.id], dx, dy) : [];
  });
  return [...ops, ...refileOps(applyOps(doc, ops), ids)];
}
