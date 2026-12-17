import { PLUGIN_KIND_LABELS } from './view';
import type { PluginCategory, PluginKind, PluginRecord } from './types';

/*
 * The Plugins page's search, type toggles and filter. Each page applies the
 * same query to whatever it lists; none of it is sent anywhere.
 */

export type PluginTrust = 'verified' | 'community';

export type PluginsQuery = {
  search: string;
  kind: 'all' | PluginKind;
  /** None chosen shows both. */
  trust: ReadonlySet<PluginTrust>;
};

export const DEFAULT_PLUGINS_QUERY: PluginsQuery = { search: '', kind: 'all', trust: new Set() };

export function isPluginsQueryActive(q: PluginsQuery): boolean {
  return q.search.trim() !== '' || q.kind !== 'all' || q.trust.size > 0;
}

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word of the search is in its name, description, maker, type or a category's name. */
export function matchesPlugin(p: PluginRecord, q: PluginsQuery, categories: readonly PluginCategory[] = []): boolean {
  if (q.kind !== 'all' && p.kind !== q.kind) return false;
  if (q.trust.size > 0 && !q.trust.has(p.verified ? 'verified' : 'community')) return false;
  const words = fold(q.search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const labels = categories.filter((c) => p.categories.includes(c.id)).map((c) => c.label);
  const text = fold([p.name, p.description, p.publisher, PLUGIN_KIND_LABELS[p.kind], ...labels].join(' '));
  return words.every((w) => text.includes(w));
}

export function queryPlugins(list: readonly PluginRecord[], q: PluginsQuery, categories?: readonly PluginCategory[]): PluginRecord[] {
  return list.filter((p) => matchesPlugin(p, q, categories));
}

/** Categories whose name has every word of the search. */
export function queryCategories<T extends { label: string }>(list: readonly T[], search: string): T[] {
  const words = fold(search).split(/\s+/).filter(Boolean);
  return list.filter((c) => words.every((w) => fold(c.label).includes(w)));
}
