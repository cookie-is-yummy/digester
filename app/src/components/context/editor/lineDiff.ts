import { newContextId } from '../../../context/changes';
import { positionBetween } from '../../../context/positions';
import type { ContextChangeBody, ContextLine, LineSectionKey } from '../../../context/types';
import { normalizeLine } from './markdown';

/*
 * What a section's editor changed, as the person's changes (A-009): the
 * lines it shows now against the lines it was given. A line keeps its id
 * while it's edited, so this needs no guessing from text:
 *
 * - a line with no id and some text: added (an id is made for it);
 * - a line whose text changed: edited (an AI line becomes the person's, with a new id);
 * - a line that's gone, or left with no text: removed;
 * - lines out of their old order: moved, as few as possible (the rest keep their places).
 */

export type EditorLine = { id: string | null; text: string };

export type LineDiff = {
  changes: ContextChangeBody[];
  /** Lines removed, as they were (for undo). */
  removed: ContextLine[];
  /** New ids for the editor's lines, by their index: lines just added, and AI lines just made the person's. */
  ids: Map<number, string>;
};

/** Indexes (into `values`) of a longest increasing run: the lines that can keep their places. */
function longestIncreasing(values: readonly string[]): Set<number> {
  const tails: number[] = [];
  const prev: number[] = new Array<number>(values.length).fill(-1);
  for (let i = 0; i < values.length; i++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (values[tails[mid]] < values[i]) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  }
  const keep = new Set<number>();
  for (let k = tails.at(-1) ?? -1; k >= 0; k = prev[k]) keep.add(k);
  return keep;
}

export function diffLines(editor: readonly EditorLine[], base: readonly ContextLine[], { section, projectId }: { section: LineSectionKey; projectId: string | null }): LineDiff {
  const byId = new Map(base.map((l) => [l.id, l]));
  const changes: ContextChangeBody[] = [];
  const ids = new Map<number, string>();

  // The lines still there, in the editor's order (an id seen twice, as after a split: the first keeps it).
  const seen = new Set<string>();
  const rows = editor.map((l, index) => {
    const text = l.text.trim();
    const known = l.id && byId.has(l.id) && !seen.has(l.id) ? byId.get(l.id)! : null;
    if (known) seen.add(known.id);
    return { index, text, known };
  });
  const kept = rows.filter((r) => r.text);

  const removed = base.filter((l) => !kept.some((r) => r.known?.id === l.id));
  for (const l of removed) changes.push({ type: 'line.remove', id: l.id });

  // Which known lines keep their places; the others, and new ones, get a place between their neighbours.
  const known = kept.filter((r) => r.known);
  const stay = longestIncreasing(known.map((r) => r.known!.position));
  const stays = new Set(known.filter((_, i) => stay.has(i)).map((r) => r.index));
  let before: string | null = null;
  kept.forEach((r, i) => {
    let position = r.known?.position ?? null;
    if (!r.known || !stays.has(r.index)) {
      const next = kept.slice(i + 1).find((x) => x.known && stays.has(x.index))?.known?.position ?? null;
      position = positionBetween(before, next);
    }
    before = position;
    if (!r.known) {
      const id = newContextId('ctu');
      ids.set(r.index, id);
      changes.push({ type: 'line.add', line: { id, section, text: r.text, position: position!, projectId } });
      return;
    }
    if (!stays.has(r.index)) changes.push({ type: 'line.move', id: r.known.id, position: position! });
    if (r.text !== normalizeLine(r.known.text)) {
      const newId = newContextId('ctu');
      changes.push({ type: 'line.edit', id: r.known.id, text: r.text, newId });
      if (r.known.author === 'ai') ids.set(r.index, newId);
    }
  });

  return { changes, removed, ids };
}
