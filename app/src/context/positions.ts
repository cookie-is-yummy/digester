import { generateKeyBetween } from 'fractional-indexing';

/*
 * Where a line sits in its section: a fractional index, a string that sorts
 * between its neighbours, so a line can be added or moved without
 * renumbering the others (and two devices adding at once don't clash).
 */

/** A position after `last` (null: the first). */
export const positionAfter = (last: string | null): string => generateKeyBetween(last, null);

/** A position between two neighbours (either may be null: the start or the end). */
export const positionBetween = (before: string | null, after: string | null): string => {
  try {
    return generateKeyBetween(before, after);
  } catch {
    // Out of order (two lines at the same place): after the first.
    return generateKeyBetween(before, null);
  }
};

export const byPosition = <T extends { position: string; id: string }>(a: T, b: T) => (a.position < b.position ? -1 : a.position > b.position ? 1 : a.id < b.id ? -1 : 1);
