/*
 * The tracker's colours, as data. Breakdowns use the app's strong palette
 * (the boards' STRONG row) in a fixed order, checked for colour-blind
 * separation on the page colour. Colour follows the thing, never its rank:
 * a platform keeps its colour whatever is filtered, so the order below is
 * by id, not by size. Past six, the rest share "Other".
 *
 * The heatmap is one hue, light to dark: the design's browns.
 */

/** Terracotta, blue, amber, green, plum, raspberry: the order every breakdown takes. */
export const SERIES = ['#c8734f', '#3e7cc2', '#e0a63a', '#4f9a6c', '#7a5c9e', '#c2566a'] as const;
/** What's past the sixth, and anything with no colour of its own. */
export const OTHER = '#a8998f';

/** Which slot each known thing takes. Unknown ids take the free slots in the order they're met. */
export const SLOTS: Record<string, Record<string, number>> = {
  platform: { youtube: 0, instagram: 1, tiktok: 2, x: 3, vimeo: 4, web: 5 },
  sourceKind: { social: 0, streaming: 1, browsing: 2, news: 3 },
};

/** A colour per id, stable for a kind of breakdown: known ids keep their slot, others take what's left, then Other. */
export function coloursFor(kind: string, ids: readonly string[]): Map<string, string> {
  const fixed = SLOTS[kind] ?? {};
  const used = new Set(ids.map((id) => fixed[id]).filter((s): s is number => s !== undefined));
  const free = SERIES.map((_, i) => i).filter((i) => !used.has(i));
  const out = new Map<string, string>();
  for (const id of [...ids].sort()) {
    const slot = fixed[id] ?? free.shift();
    out.set(id, slot === undefined || id === 'other' ? OTHER : SERIES[slot]);
  }
  return out;
}

/** The heatmap's five steps: nothing, then four steps of more. */
export const HEAT = ['#f3eeeb', '#e6dad5', '#d3bfb7', '#b9998d', '#9a7062'] as const;

/** Which step a day takes: its count against the quartiles of the days that have anything. */
export function heatLevels(counts: readonly number[]): (n: number) => number {
  const some = counts.filter((n) => n > 0).sort((a, b) => a - b);
  if (!some.length) return () => 0;
  const q = (p: number) => some[Math.min(some.length - 1, Math.floor(p * some.length))];
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : n <= a ? 1 : n <= b ? 2 : n <= c ? 3 : 4);
}
