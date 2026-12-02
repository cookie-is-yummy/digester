import { generateKeyBetween } from 'fractional-indexing';
import { newBoardId, withDescendants } from './changes';
import { boxContains, centre, childIndex, elementBounds, unionBox, type Box } from './geometry';
import type { BoardActor, BoardDoc, BoardElement, BoardLink, BoardOp, ElementPatch } from './types';

/*
 * What the board's tools do, as changes: making elements, stacking order,
 * moving, frames, groups, copying and pasting. The canvas decides when;
 * these decide what.
 */

/** Fractional indexes compare as plain strings (not by locale). */
const byOrder = (a: BoardElement, b: BoardElement) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0);

export const inOrder = (elements: readonly BoardElement[]) => [...elements].sort(byOrder);

/** A place above everything on the board. */
export function topOrder(doc: Pick<BoardDoc, 'elements'>): string {
  const last = doc.elements.reduce<string | null>((max, e) => (max === null || e.order > max ? e.order : max), null);
  return generateKeyBetween(last, null);
}

type NewElement = { [K in BoardElement['kind']]: Omit<Extract<BoardElement, { kind: K }>, 'id' | 'order' | 'createdBy' | 'createdAt' | 'updatedAt' | 'rotation' | 'parentId'> & {
  rotation?: number;
  parentId?: string | null;
} }[BoardElement['kind']];

/** A new element, on top, made now. */
export function makeElement(doc: Pick<BoardDoc, 'elements'>, fields: NewElement, by: BoardActor = 'user', order = topOrder(doc)): BoardElement {
  const at = new Date().toISOString();
  return { rotation: 0, parentId: null, ...fields, id: newBoardId('bel'), order, createdBy: by, createdAt: at, updatedAt: at } as BoardElement;
}

/**
 * What a click picks: the outermost group the element is in (a group
 * selects as one), unless the person has gone into that group (`entered`).
 */
export function selectable(doc: BoardDoc, id: string, entered: string | null): string {
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  let pick = id;
  let at = els.get(id);
  while (at?.parentId) {
    const parent = els.get(at.parentId);
    if (!parent || parent.kind !== 'group' || parent.id === entered) break;
    pick = parent.id;
    at = parent;
  }
  return pick;
}

/** Drops ids whose ancestor is also given, so nothing moves twice. */
export function outermost(doc: BoardDoc, ids: Iterable<string>): string[] {
  const set = new Set(ids);
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  return [...set].filter((id) => {
    let p = els.get(id)?.parentId ?? null;
    while (p) {
      if (set.has(p)) return false;
      p = els.get(p)?.parentId ?? null;
    }
    return true;
  });
}

/** Moves elements (and what's in them) by dx, dy. */
export function moveOps(doc: BoardDoc, ids: Iterable<string>, dx: number, dy: number): BoardOp[] {
  if (!dx && !dy) return [];
  const all = withDescendants(doc, outermost(doc, ids));
  const patches: ElementPatch[] = doc.elements.filter((e) => all.has(e.id)).map((e) => ({ id: e.id, set: { x: e.x + dx, y: e.y + dy } }));
  return [{ op: 'patch', elements: patches }];
}

/** The selection's box, groups worked out from their children. */
export function selectionBox(doc: BoardDoc, ids: Iterable<string>): Box | null {
  const index = childIndex(doc.elements);
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const boxes = [...ids].flatMap((id) => {
    const e = els.get(id);
    return e ? [elementBounds(doc, e, index)] : [];
  });
  return boxes.length ? unionBox(boxes) : null;
}

/**
 * The frame something dropped at `box` belongs in: the topmost frame that
 * holds its centre, other than itself or anything inside it. Null for the
 * board. Media can go into a collection the same way (`media`).
 */
export function frameAt(doc: BoardDoc, box: Box, moving: ReadonlySet<string>, media = false): string | null {
  const c = centre(box);
  const frames = inOrder(doc.elements).filter((e) => (e.kind === 'frame' || (media && e.kind === 'collection')) && !moving.has(e.id));
  for (let i = frames.length - 1; i >= 0; i--) {
    const f = frames[i];
    if (c.x >= f.x && c.x <= f.x + f.w && c.y >= f.y && c.y <= f.y + f.h) return f.id;
  }
  return null;
}

/**
 * After a move: what was dragged into a frame goes in it, and what was
 * dragged out of one comes out; the same for media and collections.
 * Things inside a group stay in their group.
 */
export function refileOps(doc: BoardDoc, ids: Iterable<string>): BoardOp[] {
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const index = childIndex(doc.elements);
  const patches: ElementPatch[] = [];
  for (const id of outermost(doc, ids)) {
    const e = els.get(id);
    if (!e) continue;
    const parent = e.parentId ? els.get(e.parentId) : undefined;
    if (parent && parent.kind !== 'frame' && parent.kind !== 'collection') continue;
    const moving = withDescendants(doc, [id]);
    const target = frameAt(doc, elementBounds(doc, e, index), moving, e.kind === 'media');
    if (target !== (e.parentId ?? null)) patches.push({ id, set: { parentId: target } });
  }
  return patches.length ? [{ op: 'patch', elements: patches }] : [];
}

/** A new frame around `box` takes in what's wholly inside it (at the top level). */
export function adoptIntoFrame(doc: BoardDoc, frame: BoardElement): BoardOp[] {
  const index = childIndex(doc.elements);
  const patches = doc.elements
    .filter((e) => e.id !== frame.id && e.parentId === null && boxContains(frame, elementBounds(doc, e, index)))
    .map((e) => ({ id: e.id, set: { parentId: frame.id } }));
  return patches.length ? [{ op: 'patch', elements: patches }] : [];
}

/** Puts the elements in a new group, which takes the place of the topmost. Returns the group's id. */
export function groupOps(doc: BoardDoc, ids: Iterable<string>): { ops: BoardOp[]; groupId: string } | null {
  const picked = outermost(doc, ids)
    .map((id) => doc.elements.find((e) => e.id === id))
    .filter((e): e is BoardElement => !!e);
  if (picked.length < 2) return null;
  // A group sits where its members were: in their frame, if they share one.
  const parents = new Set(picked.map((e) => e.parentId));
  const parentId = parents.size === 1 ? [...parents][0] : null;
  const top = inOrder(picked).at(-1)!;
  const box = selectionBox(doc, picked.map((e) => e.id))!;
  // Just above the topmost member, so the group's order is unique.
  const above = inOrder(doc.elements).find((e) => e.order > top.order);
  const group = makeElement(doc, { kind: 'group', ...box, parentId }, 'user', generateKeyBetween(top.order, above?.order ?? null));
  return {
    groupId: group.id,
    ops: [{ op: 'put', elements: [group] }, { op: 'patch', elements: picked.map((e) => ({ id: e.id, set: { parentId: group.id } })) }],
  };
}

/** Takes the groups apart: their members go to the groups' parents. Returns what was in them. */
export function ungroupOps(doc: BoardDoc, ids: Iterable<string>): { ops: BoardOp[]; freed: string[] } | null {
  const groups = doc.elements.filter((e) => e.kind === 'group' && new Set(ids).has(e.id));
  if (!groups.length) return null;
  const freed: string[] = [];
  const patches: ElementPatch[] = [];
  for (const g of groups) {
    for (const e of doc.elements.filter((c) => c.parentId === g.id)) {
      patches.push({ id: e.id, set: { parentId: g.parentId } });
      freed.push(e.id);
    }
  }
  return { freed, ops: [{ op: 'patch', elements: patches }, { op: 'remove', elements: groups.map((g) => g.id) }] };
}

export type LayerMove = 'front' | 'forward' | 'backward' | 'back';

/**
 * Restacks the elements (with their members, which keep their order among
 * themselves).
 */
export function layerOps(doc: BoardDoc, ids: Iterable<string>, move: LayerMove): BoardOp[] {
  const moving = withDescendants(doc, outermost(doc, ids));
  const sorted = inOrder(doc.elements);
  const mine = sorted.filter((e) => moving.has(e.id));
  const rest = sorted.filter((e) => !moving.has(e.id));
  if (!mine.length || !rest.length) return [];
  let below: string | null;
  let above: string | null;
  if (move === 'front') {
    below = rest.at(-1)!.order;
    above = null;
  } else if (move === 'back') {
    below = null;
    above = rest[0].order;
  } else if (move === 'forward') {
    // Past the next thing above the topmost moved element that overlaps it (or just the next).
    const top = mine.at(-1)!;
    const i = rest.findIndex((e) => e.order > top.order);
    if (i < 0) return [];
    below = rest[i].order;
    above = rest[i + 1]?.order ?? null;
  } else {
    const bottom = mine[0];
    const below0 = rest.filter((e) => e.order < bottom.order);
    if (!below0.length) return [];
    const j = rest.indexOf(below0.at(-1)!);
    below = rest[j - 1]?.order ?? null;
    above = rest[j].order;
  }
  const patches: ElementPatch[] = [];
  let prev = below;
  for (const e of mine) {
    prev = generateKeyBetween(prev, above);
    patches.push({ id: e.id, set: { order: prev } });
  }
  return [{ op: 'patch', elements: patches }];
}

/** What a copy holds: the elements (with what's in them) and the links among them. */
export type BoardClip = { elements: BoardElement[]; links: BoardLink[] };

export function copyOf(doc: BoardDoc, ids: Iterable<string>): BoardClip {
  const all = withDescendants(doc, outermost(doc, ids));
  return {
    elements: inOrder(doc.elements.filter((e) => all.has(e.id))),
    links: doc.links.filter((l) => all.has(l.from) && all.has(l.to)),
  };
}

/** A copy put on the board, with new ids, moved by dx, dy, on top. Returns what to select. */
export function pasteOps(doc: BoardDoc, clip: BoardClip, dx: number, dy: number): { ops: BoardOp[]; ids: string[] } {
  const at = new Date().toISOString();
  const ids = new Map(clip.elements.map((e) => [e.id, newBoardId('bel')]));
  let order = topOrder(doc);
  const elements = clip.elements.map((e, i) => {
    if (i > 0) order = generateKeyBetween(order, null);
    const parentId = e.parentId && ids.has(e.parentId) ? ids.get(e.parentId)! : null;
    return { ...structuredClone(e), id: ids.get(e.id)!, parentId, order, x: e.x + dx, y: e.y + dy, createdBy: 'user' as const, createdAt: at, updatedAt: at };
  });
  const links = clip.links.map((l) => ({ ...l, id: newBoardId('bln'), from: ids.get(l.from)!, to: ids.get(l.to)!, createdAt: at }));
  const roots = elements.filter((e) => !e.parentId).map((e) => e.id);
  return { ops: [{ op: 'put', elements, links }], ids: roots };
}
