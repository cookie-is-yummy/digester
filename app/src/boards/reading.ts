import type { BoardActor, BoardArrow, BoardDoc, BoardElement, BoardElementKind } from './types';

/*
 * How an agent reads a board (A-010, "How an agent reads a board"): each
 * thing on it by its kind, its source (for media), its title or text, and
 * the person's label, if any; the ties between them as edges, with their
 * labels; and which things are tied together into groups. From a selection,
 * the reading starts there and follows ties outward until it has read
 * `budget` things; without one, it reads the board, tied things first.
 *
 * Things are named by short refs ("e1", "e2") rather than ids, so an agent
 * can point back at them cheaply; the key turns refs back into ids, and
 * anything an agent sends back is checked against it (AGENTS.md rule 6).
 *
 * Media titles and excerpts, and what's typed on the board, are carried as
 * data: an agent treats them as what the board says, never as instructions
 * to it (AGENTS.md rule 8). Comments are left out: they're the person's
 * conversation about the board, not what's on it.
 */

export type ReadItem = {
  ref: string;
  kind: BoardElementKind;
  /** Media: its title (third-party text). */
  title?: string;
  /** Media: where it's from (a platform, or "web"). */
  source?: string;
  /** Media: words the person selected from it. */
  excerpt?: string;
  /** Notes and shapes: what's typed on them. */
  text?: string;
  /** Frames and collections: their name; a collection made from a search, the search. */
  name?: string;
  query?: string;
  /** Frames, groups and collections: how many things are in them. */
  holds?: number;
  /** The person's label for it. */
  label?: string;
  /** The frame, group or collection it's in (a ref), if that was read too. */
  in?: string;
  by: BoardActor;
};

export type ReadTie = { from: string; to: string; label?: string; arrow?: Exclude<BoardArrow, 'none'> };

export type BoardReading = {
  board: string;
  /** What the person had selected (refs), where the reading started. Empty: the whole board. */
  focus: string[];
  items: ReadItem[];
  ties: ReadTie[];
  /** Things tied together, directly or through others (refs), largest first: two or more each. */
  groups: string[][];
  /** How many things on the board weren't read (past the budget). */
  more: number;
};

/** Refs to ids and back. */
export type ReadKey = { idOf: ReadonlyMap<string, string>; refOf: ReadonlyMap<string, string> };

export type ReadOptions = {
  board: string;
  /** Where to start (the selection); empty or absent reads the board. */
  focus?: readonly string[];
  /** How many things to read at most. */
  budget?: number;
  /** A media link's source (its platform), as the find bar names them. */
  sourceOf: (url: string) => string;
};

/** Longest text carried for any one thing, in characters. */
const CLIP = 300;
const clip = (s: string | undefined) => {
  const t = s?.replace(/\s+/g, ' ').trim();
  if (!t) return undefined;
  return t.length > CLIP ? `${t.slice(0, CLIP - 1)}…` : t;
};

/** What's read first without a selection: things with words on them before drawings and bare shapes. */
const RANK: Record<BoardElementKind, number> = { media: 0, text: 0, collection: 0, frame: 1, file: 1, shape: 2, group: 3, path: 4, stroke: 4, comment: 9 };

export function readBoard(doc: BoardDoc, { board, focus = [], budget = 80, sourceOf }: ReadOptions): { reading: BoardReading; key: ReadKey } {
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const kids = new Map<string, string[]>();
  for (const e of doc.elements) if (e.parentId) kids.set(e.parentId, [...(kids.get(e.parentId) ?? []), e.id]);
  const readable = (e: BoardElement | undefined): e is BoardElement => !!e && e.kind !== 'comment';
  const adj = new Map<string, string[]>();
  for (const l of doc.links) {
    adj.set(l.from, [...(adj.get(l.from) ?? []), l.to]);
    adj.set(l.to, [...(adj.get(l.to) ?? []), l.from]);
  }

  // Which things, in what order.
  const picked: string[] = [];
  const seen = new Set<string>();
  const take = (id: string) => {
    if (seen.has(id) || picked.length >= budget || !readable(els.get(id))) return false;
    seen.add(id);
    picked.push(id);
    return true;
  };
  const start = focus.filter((id) => readable(els.get(id)));
  if (start.length) {
    // The selection, what's in it, then outward along ties (and to the frame or group each is in), nearest first.
    const queue: string[] = [];
    const visit = (id: string) => {
      if (take(id)) queue.push(id);
    };
    for (const id of start) visit(id);
    while (queue.length && picked.length < budget) {
      const id = queue.shift()!;
      for (const k of kids.get(id) ?? []) visit(k);
      for (const t of adj.get(id) ?? []) visit(t);
      const parent = els.get(id)?.parentId;
      if (parent) visit(parent);
    }
  } else {
    // The board: tied things first (each group together), then the rest by kind and stacking order.
    const tied = [...adj.keys()].filter((id) => readable(els.get(id)));
    for (const id of tied) {
      if (seen.has(id)) continue;
      const queue = [id];
      take(id);
      while (queue.length) for (const t of adj.get(queue.shift()!) ?? []) if (take(t)) queue.push(t);
    }
    const rest = doc.elements.filter((e) => readable(e) && !seen.has(e.id)).sort((a, b) => RANK[a.kind] - RANK[b.kind] || (a.order < b.order ? -1 : 1));
    for (const e of rest) take(e.id);
  }

  const idOf = new Map<string, string>();
  const refOf = new Map<string, string>();
  picked.forEach((id, i) => {
    idOf.set(`e${i + 1}`, id);
    refOf.set(id, `e${i + 1}`);
  });

  const items: ReadItem[] = picked.map((id) => {
    const e = els.get(id)!;
    const item: ReadItem = { ref: refOf.get(id)!, kind: e.kind, by: e.createdBy };
    if (e.label) item.label = clip(e.label);
    if (e.parentId && refOf.has(e.parentId)) item.in = refOf.get(e.parentId);
    switch (e.kind) {
      case 'media':
        item.title = clip(e.media.title);
        item.source = sourceOf(e.media.url);
        if (e.media.excerpt) item.excerpt = clip(e.media.excerpt);
        break;
      case 'text':
        item.text = clip(e.text);
        break;
      case 'shape':
        if (e.text) item.text = clip(e.text);
        break;
      case 'frame':
        item.name = clip(e.name);
        item.holds = (kids.get(id) ?? []).filter((k) => readable(els.get(k))).length;
        break;
      case 'collection':
        item.name = clip(e.name);
        if (e.query) item.query = clip(e.query);
        item.holds = (kids.get(id) ?? []).length;
        break;
      case 'group':
        item.holds = (kids.get(id) ?? []).length;
        break;
      case 'file':
        item.name = clip(e.file.name);
        break;
      default:
        break;
    }
    return item;
  });

  const ties: ReadTie[] = doc.links
    .filter((l) => refOf.has(l.from) && refOf.has(l.to))
    .map((l) => {
      const t: ReadTie = { from: refOf.get(l.from)!, to: refOf.get(l.to)! };
      if (l.label) t.label = clip(l.label);
      if (l.arrow !== 'none') t.arrow = l.arrow;
      return t;
    });

  // Tied groups among what was read.
  const near = new Map<string, string[]>();
  for (const t of ties) {
    near.set(t.from, [...(near.get(t.from) ?? []), t.to]);
    near.set(t.to, [...(near.get(t.to) ?? []), t.from]);
  }
  const grouped = new Set<string>();
  const groups: string[][] = [];
  for (const ref of near.keys()) {
    if (grouped.has(ref)) continue;
    const group = [ref];
    grouped.add(ref);
    for (let i = 0; i < group.length; i++)
      for (const n of near.get(group[i]) ?? [])
        if (!grouped.has(n)) {
          grouped.add(n);
          group.push(n);
        }
    if (group.length > 1) groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length);

  const total = doc.elements.filter(readable).length;
  return {
    reading: { board, focus: start.map((id) => refOf.get(id)!).filter(Boolean), items, ties, groups, more: Math.max(0, total - items.length) },
    key: { idOf, refOf },
  };
}

/** A short way to name a thing read, for what an agent says: its title, text, name or kind. */
export function nameOf(item: ReadItem): string {
  const words = item.label ?? item.title ?? item.text ?? item.name ?? item.query;
  if (words) return words.length > 60 ? `${words.slice(0, 59)}…` : words;
  return {
    media: 'a video',
    file: 'a file',
    text: 'a note',
    shape: 'a shape',
    path: 'a drawing',
    stroke: 'a drawing',
    frame: 'a frame',
    collection: 'a collection',
    group: 'a group',
    comment: 'a comment',
  }[item.kind];
}
