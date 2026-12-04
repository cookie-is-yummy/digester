/**
 * Where each item sits among the carousel's stops, when some stops are left
 * empty between items (`breaks`: an empty stop before each of these item
 * indexes, e.g. where one search's results end and the next one's begin).
 * Without breaks a stop is an item's index.
 */
export type Slots = {
  /** The stop each item sits at, by item index. */
  slotOf: readonly number[];
  /** The item at each stop, or null for an empty one. */
  itemAt: readonly (number | null)[];
};

export function slotsOf(count: number, breaks: readonly number[] = []): Slots {
  const set = new Set(breaks.filter((b) => b > 0 && b < count));
  const slotOf: number[] = [];
  const itemAt: (number | null)[] = [];
  for (let i = 0; i < count; i++) {
    if (set.has(i)) itemAt.push(null);
    slotOf.push(itemAt.length);
    itemAt.push(i);
  }
  return { slotOf, itemAt };
}

/** The item at a stop, or else the nearest one before it (after it, at the very start). */
export function itemNear(slots: Slots, slot: number): number {
  const { itemAt } = slots;
  for (let s = Math.min(slot, itemAt.length - 1); s >= 0; s--) if (itemAt[s] !== null) return itemAt[s] as number;
  for (let s = Math.max(0, slot); s < itemAt.length; s++) if (itemAt[s] !== null) return itemAt[s] as number;
  return 0;
}
