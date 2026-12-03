/*
 * The tracker's colours, as data. Breakdowns use the app's strong palette
 * (the boards' STRONG row) in a fixed order, checked for colour-blind
 * separation on the page colour. Colour follows the thing, never its rank:
 * a platform keeps its colour whatever is filtered, so the order below is
 * by id, not by size. Past six, the rest share "Other".
 *
 * The heatmap is one hue, light to dark: the design's browns, stepped
 * again for the dark theme (tokens.css).
 */

/** Terracotta, blue, amber, green, plum, raspberry: the order every breakdown takes. */
export const SERIES = ['#c8734f', '#3e7cc2', '#e0a63a', '#4f9a6c', '#7a5c9e', '#c2566a'] as const;
/** What's past the sixth, and anything with no colour of its own. */
export const OTHER = 'var(--sd-chart-other)';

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

/** The heatmap's five steps: nothing, then four steps of more (tokens.css; each theme has its own). */
export const HEAT = ['var(--sd-heat-0)', 'var(--sd-heat-1)', 'var(--sd-heat-2)', 'var(--sd-heat-3)', 'var(--sd-heat-4)'] as const;

/** Which step a day takes: its count against the quartiles of the days that have anything. */
export function heatLevels(counts: readonly number[]): (n: number) => number {
  const some = counts.filter((n) => n > 0).sort((a, b) => a - b);
  if (!some.length) return () => 0;
  const q = (p: number) => some[Math.min(some.length - 1, Math.floor(p * some.length))];
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : n <= a ? 1 : n <= b ? 2 : n <= c ? 3 : 4);
}

/** One series of bars split by source: its id, name and colour. */
export type StackSeries = { id: string; label: string; colour: string };
/** The id every part past the sixth folds into. */
export const REST_ID = '__rest';

/**
 * The series for bars split by platform or kind of source: the six with the
 * most across all the bars, each in its own colour by id, and "Other" for the
 * rest. `seriesOf` says which series a part's id falls in.
 */
export function stackSeries(
  kind: 'platform' | 'sourceKind',
  splits: readonly { id: string; label: string; count: number }[][],
): { series: StackSeries[]; seriesOf: (id: string) => string } {
  const totals = new Map<string, { label: string; count: number }>();
  for (const split of splits) for (const p of split) totals.set(p.id, { label: p.label, count: (totals.get(p.id)?.count ?? 0) + p.count });
  const ranked = [...totals].sort((a, b) => b[1].count - a[1].count);
  const kept = ranked.slice(0, 6);
  const colours = coloursFor(
    kind,
    kept.map(([id]) => id),
  );
  const series: StackSeries[] = kept.map(([id, { label }]) => ({ id, label, colour: colours.get(id) ?? OTHER }));
  if (ranked.length > kept.length) series.push({ id: REST_ID, label: 'Other', colour: OTHER });
  const keptIds = new Set(kept.map(([id]) => id));
  return { series, seriesOf: (id) => (keptIds.has(id) ? id : REST_ID) };
}
