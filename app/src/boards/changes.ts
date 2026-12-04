import type { BoardDoc, BoardElement, BoardLink, BoardOp, ElementPatch, LinkPatch } from './types';

/*
 * What each change does to a board, and the change that takes it back.
 * Plain functions over plain JSON, so a backend can do the same.
 */

export const newBoardId = (prefix: 'bel' | 'bln' | 'bch' | 'brd') => `${prefix}_${crypto.randomUUID()}`;

export const emptyBoard = (id: string, at = new Date().toISOString()): BoardDoc => ({ id, elements: [], links: [], settings: { snap: true }, updatedAt: at });

const byId = <T extends { id: string }>(list: readonly T[]) => new Map(list.map((x) => [x.id, x]));

function putAll<T extends { id: string }>(list: readonly T[], put: readonly T[] | undefined): T[] {
  if (!put?.length) return list as T[];
  const incoming = byId(put);
  const kept = list.map((x) => incoming.get(x.id) ?? x);
  const known = new Set(list.map((x) => x.id));
  return [...kept, ...put.filter((x) => !known.has(x.id))];
}

function patchAll<T extends { id: string }>(list: readonly T[], patches: readonly { id: string; set: object }[] | undefined, stamp?: string): T[] {
  if (!patches?.length) return list as T[];
  const sets = new Map<string, object>();
  for (const p of patches) sets.set(p.id, { ...(sets.get(p.id) ?? {}), ...p.set });
  return list.map((x) => {
    const set = sets.get(x.id);
    return set ? ({ ...x, ...set, ...(stamp ? { updatedAt: stamp } : {}) } as T) : x;
  });
}

/** The board after `ops`, made at `at`. Unknown ids are skipped: a change made against an older board still applies what it can. */
export function applyOps(doc: BoardDoc, ops: readonly BoardOp[], at = doc.updatedAt): BoardDoc {
  let { elements, links, settings } = doc;
  for (const op of ops) {
    switch (op.op) {
      case 'put':
        elements = putAll(elements, op.elements);
        links = putAll(links, op.links);
        break;
      case 'patch':
        elements = patchAll(elements, op.elements, at);
        links = patchAll(links, op.links);
        break;
      case 'remove': {
        const goneEls = new Set(op.elements ?? []);
        const goneLinks = new Set(op.links ?? []);
        if (goneEls.size) elements = elements.filter((e) => !goneEls.has(e.id));
        if (goneLinks.size) links = links.filter((l) => !goneLinks.has(l.id));
        break;
      }
      case 'settings':
        settings = { ...settings, ...op.settings };
        break;
    }
  }
  return { ...doc, elements, links, settings, updatedAt: at };
}

const pick = (from: object, keys: readonly string[]) => {
  const source = from as Record<string, unknown>;
  // A field that wasn't there is put back as undefined, which takes it away again.
  return Object.fromEntries(keys.map((k) => [k, source[k]]));
};

/** The ops that undo `ops`, worked out against the board as it was before them. */
export function invertOps(before: BoardDoc, ops: readonly BoardOp[]): BoardOp[] {
  const inverse: BoardOp[] = [];
  let doc = before;
  for (const op of ops) {
    const els = byId(doc.elements);
    const lns = byId(doc.links);
    switch (op.op) {
      case 'put': {
        const newEls = (op.elements ?? []).filter((e) => !els.has(e.id)).map((e) => e.id);
        const oldEls = (op.elements ?? []).flatMap((e) => els.get(e.id) ?? []);
        const newLinks = (op.links ?? []).filter((l) => !lns.has(l.id)).map((l) => l.id);
        const oldLinks = (op.links ?? []).flatMap((l) => lns.get(l.id) ?? []);
        inverse.unshift({ op: 'put', elements: oldEls, links: oldLinks }, { op: 'remove', elements: newEls, links: newLinks });
        break;
      }
      case 'patch': {
        const elementBack: ElementPatch[] = (op.elements ?? []).flatMap((p) => {
          const was = els.get(p.id);
          return was ? [{ id: p.id, set: { ...pick(was, Object.keys(p.set)), updatedAt: was.updatedAt } }] : [];
        });
        const linkBack: LinkPatch[] = (op.links ?? []).flatMap((p) => {
          const was = lns.get(p.id);
          return was ? [{ id: p.id, set: pick(was, Object.keys(p.set)) as LinkPatch['set'] }] : [];
        });
        inverse.unshift({ op: 'patch', elements: elementBack, links: linkBack });
        break;
      }
      case 'remove': {
        const elements: BoardElement[] = (op.elements ?? []).flatMap((id) => els.get(id) ?? []);
        const links: BoardLink[] = (op.links ?? []).flatMap((id) => lns.get(id) ?? []);
        inverse.unshift({ op: 'put', elements, links });
        break;
      }
      case 'settings':
        inverse.unshift({ op: 'settings', settings: pick(doc.settings, Object.keys(op.settings)) });
        break;
    }
    doc = applyOps(doc, [op]);
  }
  return inverse;
}

/**
 * Every element under `ids` (their children, and theirs), with the ids
 * themselves: what moves, copies or goes with them.
 */
export function withDescendants(doc: BoardDoc, ids: Iterable<string>): Set<string> {
  const out = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of doc.elements) {
      if (e.parentId && out.has(e.parentId) && !out.has(e.id)) {
        out.add(e.id);
        grew = true;
      }
    }
  }
  return out;
}

/** Removes elements with what's in them and the links that touch any of them. */
export function removeOps(doc: BoardDoc, ids: Iterable<string>, linkIds: Iterable<string> = []): BoardOp[] {
  const gone = withDescendants(doc, ids);
  const links = new Set(linkIds);
  for (const l of doc.links) if (gone.has(l.from) || gone.has(l.to)) links.add(l.id);
  return [{ op: 'remove', elements: [...gone], links: [...links] }];
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const KINDS = new Set(['media', 'file', 'text', 'shape', 'path', 'stroke', 'frame', 'collection', 'group', 'comment']);

/** A board read back from storage or the wire, with anything unreadable left out. */
export function toBoardDoc(id: string, raw: unknown): BoardDoc {
  if (!isRecord(raw)) return emptyBoard(id);
  const elements = (Array.isArray(raw.elements) ? raw.elements : []).filter(
    (e): e is BoardElement => isRecord(e) && typeof e.id === 'string' && KINDS.has(String(e.kind)) && [e.x, e.y, e.w, e.h].every((n) => typeof n === 'number'),
  );
  const ids = new Set(elements.map((e) => e.id));
  const links = (Array.isArray(raw.links) ? raw.links : []).filter(
    (l): l is BoardLink => isRecord(l) && typeof l.id === 'string' && ids.has(String(l.from)) && ids.has(String(l.to)),
  );
  const settings = isRecord(raw.settings) ? { snap: raw.settings.snap !== false } : { snap: true };
  return { id, elements, links, settings, updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString() };
}
