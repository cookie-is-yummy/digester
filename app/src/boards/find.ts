import { hiddenIds } from './collections';
import { elementBounds } from './geometry';
import { textOf } from './query';
import type { BoardDoc, BoardElement } from './types';

/*
 * Finding things on a board: by words (in titles, text, labels, names,
 * excerpts, file names), narrowed to some kinds of thing and, for media,
 * some sources. Within kinds or within sources, any picked will do; with
 * both, a thing must be one of each. Something hidden in a closed
 * collection is found as its collection. Comments (pins) and groups aren't
 * searched: a group is found through what's in it.
 */

export type FindKind = 'media' | 'text' | 'shape' | 'drawing' | 'frame' | 'collection' | 'file';

export const FIND_KINDS: readonly { kind: FindKind; name: string }[] = [
  { kind: 'media', name: 'Media' },
  { kind: 'text', name: 'Notes' },
  { kind: 'shape', name: 'Shapes' },
  { kind: 'drawing', name: 'Drawings' },
  { kind: 'frame', name: 'Frames' },
  { kind: 'collection', name: 'Collections' },
  { kind: 'file', name: 'Files' },
];

export type FindQuery = {
  text: string;
  kinds: readonly FindKind[];
  sources: readonly string[];
};

export const EMPTY_FIND: FindQuery = { text: '', kinds: [], sources: [] };

export const isFinding = (q: FindQuery) => !!q.text.trim() || q.kinds.length > 0 || q.sources.length > 0;

export function findKindOf(e: BoardElement): FindKind | null {
  switch (e.kind) {
    case 'path':
    case 'stroke':
      return 'drawing';
    case 'group':
    case 'comment':
      return null;
    default:
      return e.kind;
  }
}

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

function searchable(e: BoardElement): string {
  return (e.kind === 'file' ? `${textOf(e)} ${e.file.name}` : textOf(e)).toLowerCase();
}

export type FindResult = {
  /** What was found, as shown (a closed collection for what's hidden in it), top-left first. */
  hits: string[];
  /** What stays bright: the hits, and the frames, groups and collections they're in. */
  lit: Set<string>;
};

/** What a query finds on the board. `sourceOf` names a link's source (its platform), for media. */
export function findOn(doc: BoardDoc, q: FindQuery, sourceOf: (url: string) => string): FindResult {
  const els = new Map(doc.elements.map((e) => [e.id, e]));
  const hidden = hiddenIds(doc);
  const want = words(q.text);
  const kinds = new Set(q.kinds);
  const sources = new Set(q.sources);
  // A hidden thing shows as the closed collection it's in.
  const shownAs = (e: BoardElement): BoardElement => {
    let cur = e;
    while (hidden.has(cur.id) && cur.parentId) cur = els.get(cur.parentId) ?? cur;
    return cur;
  };
  const found = new Set<string>();
  for (const e of doc.elements) {
    const kind = findKindOf(e);
    if (!kind) continue;
    if (kinds.size && !kinds.has(kind)) continue;
    if (sources.size && !(e.kind === 'media' && sources.has(sourceOf(e.media.url)))) continue;
    if (want.length) {
      const text = searchable(e);
      if (!want.every((w) => text.includes(w))) continue;
    }
    found.add(shownAs(e).id);
  }
  const lit = new Set<string>();
  for (const id of found) {
    for (let cur = els.get(id); cur; cur = cur.parentId ? els.get(cur.parentId) : undefined) lit.add(cur.id);
  }
  const boxes = new Map([...found].map((id) => [id, elementBounds(doc, els.get(id)!)]));
  // Reading order: rows top to bottom (things within half a card's height share a row), then left to right.
  const hits = [...found].sort((a, b) => {
    const p = boxes.get(a)!;
    const r = boxes.get(b)!;
    return Math.abs(p.y - r.y) > 60 ? p.y - r.y : p.x - r.x;
  });
  return { hits, lit };
}

/** The kinds of thing on the board and the sources of its media, with how many of each, for the filters. */
export function findFacets(
  doc: BoardDoc,
  sourceOf: (url: string) => string,
): {
  kinds: { kind: FindKind; name: string; count: number }[];
  sources: { id: string; count: number }[];
} {
  const kinds = new Map<FindKind, number>();
  const sources = new Map<string, number>();
  for (const e of doc.elements) {
    const k = findKindOf(e);
    if (k) kinds.set(k, (kinds.get(k) ?? 0) + 1);
    if (e.kind === 'media') {
      const s = sourceOf(e.media.url);
      sources.set(s, (sources.get(s) ?? 0) + 1);
    }
  }
  return {
    kinds: FIND_KINDS.filter((k) => kinds.has(k.kind)).map((k) => ({
      ...k,
      count: kinds.get(k.kind)!,
    })),
    sources: [...sources].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count })),
  };
}
