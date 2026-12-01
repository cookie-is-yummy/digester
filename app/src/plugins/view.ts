import type { CategoryGroupData, CategoryItemData, PluginCardData } from '../components/plugins/types';
import type { PluginCatalog, PluginCategory, PluginKind, PluginRecord, PluginSection } from './types';

export const PLUGIN_KIND_LABELS: Record<PluginKind, string> = {
  social: 'Social media',
  integration: 'Integration',
};

export function toPluginCard(p: PluginRecord): PluginCardData {
  return {
    id: p.id,
    name: p.name,
    logo: p.iconUrl ? { kind: 'url', url: p.iconUrl, fallback: p.id } : { kind: 'id', id: p.id },
    typeLabel: PLUGIN_KIND_LABELS[p.kind],
    publisher: p.publisher ? `By ${p.publisher}` : '',
    description: p.description,
    verified: p.verified,
    included: p.included,
    state: p.state,
  };
}

/** Installed ones (on or off), by name: the ones included with the app first. */
export function installedPlugins(list: PluginRecord[]): PluginRecord[] {
  return list
    .filter((p) => p.state !== 'available')
    .sort((a, b) => Number(b.included) - Number(a.included) || a.name.localeCompare(b.name));
}

/** Not installed (or, from `keep`, just added: they stay, with a tick), by name. */
export function availablePlugins(list: PluginRecord[], keep: ReadonlySet<string> = new Set()): PluginRecord[] {
  return list.filter((p) => p.state === 'available' || keep.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
}

/** A section's plugins, in its order (ids the list doesn't hold are left out). */
export function sectionPlugins(section: PluginSection, list: PluginRecord[]): PluginRecord[] {
  const byId = new Map(list.map((p) => [p.id, p]));
  return section.pluginIds.map((id) => byId.get(id)).filter((p): p is PluginRecord => p !== undefined);
}

/** A category's plugins: not installed first, then by name. */
export function categoryPlugins(categoryId: string, list: PluginRecord[]): PluginRecord[] {
  return list
    .filter((p) => p.categories.includes(categoryId))
    .sort((a, b) => Number(a.state !== 'available') - Number(b.state !== 'available') || a.name.localeCompare(b.name));
}

export function toCategoryItem(c: PluginCategory): CategoryItemData {
  return { id: c.id, label: c.label, icon: c.icon };
}

/** The catalog's groups with their categories, in the catalog's order. */
export function categoryGroups(catalog: PluginCatalog): CategoryGroupData[] {
  return catalog.groups.map((g) => ({
    id: g.id,
    title: g.title,
    categories: catalog.categories.filter((c) => c.group === g.id).map(toCategoryItem),
  }));
}

/** The categories shown on the page itself: the featured ones, in order. */
export function featuredCategories(catalog: PluginCatalog): CategoryItemData[] {
  const byId = new Map(catalog.categories.map((c) => [c.id, c]));
  return catalog.featured.map((id) => byId.get(id)).filter((c): c is PluginCategory => c !== undefined).map(toCategoryItem);
}
