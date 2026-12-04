import { generateKeyBetween } from 'fractional-indexing';
import { applyOps, withDescendants } from './changes';
import { inOrder, makeElement, outermost, selectionBox } from './edit';
import type { BoardDoc, BoardElement, BoardLink, BoardOp, CollectionElement, ElementPatch } from './types';

/*
 * Collections: media gathered into a stack. Closed, what's in it is
 * hidden and ties to it are bundled onto the stack (with a count, so "3"
 * on a tie says three of the stack's things are tied to what's at the
 * other end). Open, it's a sheet with what's in it in a grid. Opening,
 * closing, adding and taking out are changes like any other.
 */

/** A closed collection's size: a card, with room for the stack behind it and its name. */
export const STACK = { w: 260, h: 250 } as const;
const HEAD = 48;
const PAD = 20;
const GAP = 20;

/** Everything inside a closed collection (and what's in that). */
export function hiddenIds(doc: Pick<BoardDoc, 'elements'>): Set<string> {
  const closed = doc.elements.filter((e) => e.kind === 'collection' && !e.open).map((e) => e.id);
  const all = withDescendants(doc as BoardDoc, closed);
  for (const id of closed) all.delete(id);
  // A closed collection inside another closed one is hidden too.
  for (const id of closed) if (isInside(doc, id, closed)) all.add(id);
  return all;
}

function isInside(doc: Pick<BoardDoc, 'elements'>, id: string, closed: readonly string[]): boolean {
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  let p = els.get(id)?.parentId ?? null;
  while (p) {
    if (closed.includes(p)) return true;
    p = els.get(p)?.parentId ?? null;
  }
  return false;
}

/** What's drawn for an element: itself, or the outermost closed collection it's hidden in. */
export function shownAs(doc: Pick<BoardDoc, 'elements'>, id: string, hidden: ReadonlySet<string>): string {
  if (!hidden.has(id)) return id;
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  let at = els.get(id);
  let shown = id;
  while (at?.parentId) {
    const parent = els.get(at.parentId);
    if (!parent) break;
    if (parent.kind === 'collection' && !parent.open) shown = parent.id;
    at = parent;
  }
  return hidden.has(shown) ? id : shown;
}

/** A tie as drawn: a real one, or several to hidden things bundled into one (with how many, and which). */
export type DrawnLink = BoardLink & { count: number; bundled: boolean };

/** The ties to draw: those to hidden things go to their stack, and those between the same two ends become one. */
export function drawnLinks(doc: BoardDoc, hidden: ReadonlySet<string>): DrawnLink[] {
  if (!hidden.size) return doc.links.map((l) => ({ ...l, count: 1, bundled: false }));
  const out: DrawnLink[] = [];
  const bundles = new Map<string, DrawnLink>();
  for (const l of doc.links) {
    const from = shownAs(doc, l.from, hidden);
    const to = shownAs(doc, l.to, hidden);
    if (from === l.from && to === l.to) {
      out.push({ ...l, count: 1, bundled: false });
      continue;
    }
    if (from === to) continue;
    const key = from < to ? `${from}|${to}` : `${to}|${from}`;
    const b = bundles.get(key);
    if (b) {
      b.count++;
      b.label = undefined;
    } else bundles.set(key, { ...l, id: `bundle:${key}`, from, to, fromSide: undefined, toSide: undefined, arrow: 'none', count: 1, bundled: true });
  }
  return [...out, ...bundles.values()];
}

/** Whether these can be made a collection: two or more things, all media. */
export function canCollect(doc: BoardDoc, ids: readonly string[]): boolean {
  const els = outermost(doc, ids).map((id) => doc.elements.find((e) => e.id === id));
  return els.length > 1 && els.every((e) => e?.kind === 'media');
}

/** Gathers media into a new, closed collection where they were, just under them. Returns its id. */
export function collectOps(doc: BoardDoc, ids: readonly string[], name?: string): { ops: BoardOp[]; id: string } | null {
  if (!canCollect(doc, ids)) return null;
  const picked = inOrder(outermost(doc, ids).map((id) => doc.elements.find((e) => e.id === id)!));
  const parents = new Set(picked.map((e) => e.parentId));
  const parentId = parents.size === 1 ? [...parents][0] : null;
  const box = selectionBox(doc, ids)!;
  const below = inOrder(doc.elements).filter((e) => e.order < picked[0].order).at(-1);
  const n = doc.elements.filter((e) => e.kind === 'collection').length + 1;
  const c = makeElement(doc, { kind: 'collection', name: name ?? `Collection ${n}`, x: box.x, y: box.y, w: STACK.w, h: STACK.h, parentId }, 'user', generateKeyBetween(below?.order ?? null, picked[0].order)) as CollectionElement;
  return {
    id: c.id,
    ops: [{ op: 'put', elements: [c] }, { op: 'patch', elements: picked.map((e) => ({ id: e.id, set: { parentId: c.id } })) }],
  };
}

/** The groups among `ids` that hold only media (through any groups inside them), with their media. */
function mediaGroups(doc: BoardDoc, ids: readonly string[]): { group: BoardElement; media: BoardElement[]; inner: string[] }[] {
  const out: { group: BoardElement; media: BoardElement[]; inner: string[] }[] = [];
  for (const id of outermost(doc, ids)) {
    const g = doc.elements.find((e) => e.id === id);
    if (!g || g.kind !== 'group') continue;
    const inside = [...withDescendants(doc, [id])].filter((x) => x !== id).map((x) => doc.elements.find((e) => e.id === x)!);
    const media = inOrder(inside.filter((e) => e.kind === 'media'));
    const inner = inside.filter((e) => e.kind === 'group').map((e) => e.id);
    if (media.length && media.length + inner.length === inside.length) out.push({ group: g, media, inner });
  }
  return out;
}

/** Whether any of these is a group of media only, which can become a collection. */
export const canTurnIntoCollection = (doc: BoardDoc, ids: readonly string[]) => mediaGroups(doc, ids).length > 0;

/**
 * Groups of media become collections: closed, where the group was, with
 * its media in it; ties to the group go to the collection. Returns the
 * new collections' ids.
 */
export function groupToCollectionOps(doc: BoardDoc, ids: readonly string[]): { ops: BoardOp[]; ids: string[] } {
  const ops: BoardOp[] = [];
  const made: string[] = [];
  for (const { group: g, media, inner } of mediaGroups(doc, ids)) {
    const box = selectionBox(doc, [g.id])!;
    const name = g.label ?? `Collection ${doc.elements.filter((e) => e.kind === 'collection').length + made.length + 1}`;
    const c = makeElement(doc, { kind: 'collection', name, x: box.x, y: box.y, w: STACK.w, h: STACK.h, parentId: g.parentId }, 'user', g.order) as CollectionElement;
    const retie = doc.links.flatMap((l) => (l.from === g.id || l.to === g.id ? [{ id: l.id, set: l.from === g.id ? { from: c.id } : { to: c.id } }] : []));
    ops.push(
      { op: 'put', elements: [c] },
      { op: 'patch', elements: media.map((m) => ({ id: m.id, set: { parentId: c.id } })), links: retie },
      { op: 'remove', elements: [g.id, ...inner] },
    );
    made.push(c.id);
  }
  return { ops, ids: made };
}

const membersOf = (doc: Pick<BoardDoc, 'elements'>, id: string) => inOrder(doc.elements.filter((e) => e.parentId === id));

/** Lays what's in a collection out in a grid on its sheet, and opens it. */
export function openOps(doc: BoardDoc, id: string): BoardOp[] {
  const c = doc.elements.find((e) => e.id === id);
  if (!c || c.kind !== 'collection') return [];
  const members = membersOf(doc, id);
  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(members.length))));
  const cellW = Math.max(160, ...members.map((m) => m.w));
  const rows: BoardElement[][] = [];
  members.forEach((m, i) => (rows[Math.floor(i / cols)] ??= []).push(m));
  const patches: ElementPatch[] = [];
  let y = c.y + HEAD;
  for (const row of rows) {
    const h = Math.max(...row.map((m) => m.h));
    row.forEach((m, i) => {
      const x = c.x + PAD + i * (cellW + GAP) + (cellW - m.w) / 2;
      const top = y + (h - m.h) / 2;
      // Each moves with what's in it.
      for (const d of withDescendants(doc, [m.id])) {
        const e = doc.elements.find((q) => q.id === d)!;
        patches.push({ id: d, set: { x: e.x + x - m.x, y: e.y + top - m.y } });
      }
    });
    y += h + GAP;
  }
  const w = PAD * 2 + Math.min(cols, Math.max(1, members.length)) * cellW + (Math.min(cols, Math.max(1, members.length)) - 1) * GAP;
  const h = Math.max(HEAD + 80, y - GAP + PAD - c.y);
  return [{ op: 'patch', elements: [...patches, { id, set: { open: true, w, h } }] }];
}

/** Closes a collection into its stack. */
export function closeOps(doc: BoardDoc, id: string): BoardOp[] {
  const c = doc.elements.find((e) => e.id === id);
  if (!c || c.kind !== 'collection') return [];
  return [{ op: 'patch', elements: [{ id, set: { open: false, w: STACK.w, h: STACK.h } }] }];
}

/** Takes things out of their collections (to where the collection is); an open one closes up, an emptied one goes. */
export function takeOutOps(doc: BoardDoc, ids: readonly string[]): BoardOp[] {
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const picked = outermost(doc, ids).filter((id) => els.get(els.get(id)?.parentId ?? '')?.kind === 'collection');
  if (!picked.length) return [];
  const ops: BoardOp[] = [{ op: 'patch', elements: picked.map((id) => ({ id, set: { parentId: els.get(els.get(id)!.parentId!)!.parentId } })) }];
  return [...ops, ...tidyCollections(applyOps(doc, ops), new Set(picked.map((id) => els.get(id)!.parentId!)))];
}

/** Takes everything out of the collections and removes them; what was hidden is laid out where the stack was. */
export function uncollectOps(doc: BoardDoc, ids: readonly string[]): BoardOp[] {
  const cs = ids.map((id) => doc.elements.find((e) => e.id === id)).filter((e): e is CollectionElement => e?.kind === 'collection');
  let now = doc;
  const ops: BoardOp[] = [];
  for (const c of cs) {
    const laid = c.open ? [] : openOps(now, c.id);
    now = applyOps(now, laid);
    const out: BoardOp[] = [{ op: 'patch', elements: membersOf(now, c.id).map((m) => ({ id: m.id, set: { parentId: c.parentId } })) }, { op: 'remove', elements: [c.id] }];
    now = applyOps(now, out);
    ops.push(...laid, ...out);
  }
  return ops;
}

/** After things came into or left collections: open ones are laid out again, emptied ones go. */
export function tidyCollections(doc: BoardDoc, ids: ReadonlySet<string>): BoardOp[] {
  const ops: BoardOp[] = [];
  let now = doc;
  for (const id of ids) {
    const c = now.elements.find((e) => e.id === id);
    if (!c || c.kind !== 'collection') continue;
    const step: BoardOp[] = membersOf(now, id).length ? (c.open ? openOps(now, id) : []) : [{ op: 'remove', elements: [id] }];
    now = applyOps(now, step);
    ops.push(...step);
  }
  return ops;
}

/** After a refile (`edit.ts`): the collections something came into or left are laid out again (or go, if emptied). */
export function afterRefile(before: BoardDoc, refile: readonly BoardOp[]): BoardOp[] {
  const touched = new Set<string>();
  for (const op of refile) {
    if (op.op !== 'patch') continue;
    for (const p of op.elements ?? []) {
      if (!('parentId' in p.set)) continue;
      const was = before.elements.find((e) => e.id === p.id)?.parentId;
      for (const id of [was, p.set.parentId]) if (id && before.elements.find((e) => e.id === id)?.kind === 'collection') touched.add(id);
    }
  }
  return touched.size ? tidyCollections(applyOps(before, refile), touched) : [];
}
