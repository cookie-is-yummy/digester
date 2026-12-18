import type {
  CategoryGroupData,
  CategoryItemData,
  PermissionChoiceData,
  PluginActionGroupData,
  PluginCardData,
  PluginConnectionData,
  PluginPageData,
} from '../components/plugins/types';
import type { PluginCatalog, PluginCategory, PluginConnection, PluginDetail, PluginKind, PluginRecord, PluginSection } from './types';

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
  return list.filter((p) => p.state !== 'available').sort((a, b) => Number(b.included) - Number(a.included) || a.name.localeCompare(b.name));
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
  return list.filter((p) => p.categories.includes(categoryId)).sort((a, b) => Number(a.state !== 'available') - Number(b.state !== 'available') || a.name.localeCompare(b.name));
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
  return catalog.featured
    .map((id) => byId.get(id))
    .filter((c): c is PluginCategory => c !== undefined)
    .map(toCategoryItem);
}

/* ── A plugin's own page ─────────────────────────────────────────────────── */

/** The three permissions, the same for every integration. */
export const PERMISSION_CHOICES: PermissionChoiceData[] = [
  { id: 'allow', label: 'Always allow', description: 'Runs without asking.' },
  { id: 'ask', label: 'Needs approval', description: 'Asks you first, unless the task is in auto mode.' },
  { id: 'blocked', label: 'Restricted', description: 'Never runs.' },
];

const CONNECTION_LABELS: Record<PluginConnection['status'], string> = {
  connected: 'Connected',
  attention: 'Needs attention',
  not_connected: 'Not connected',
};

const AUTHORIZATION_LABELS: Record<PluginDetail['authorization'], string> = {
  sign_in: 'Sign-in required',
  export: 'You send a file',
  none: 'None needed',
};

/** "March 2026". */
const month = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function toConnectionData(c: PluginConnection): PluginConnectionData {
  return { status: c.status, label: CONNECTION_LABELS[c.status], ...(c.note ? { note: c.note } : {}), details: c.details, steps: c.steps };
}

/** `plugin`'s page from its record, what the page loaded and the catalog (for its categories' names). */
export function toPluginPage(plugin: PluginRecord, detail: PluginDetail, catalog: PluginCatalog): PluginPageData {
  const byId = new Map(catalog.categories.map((c) => [c.id, c]));
  const actionGroups: PluginActionGroupData[] = detail.actionGroups.map((g) => {
    const first = g.actions[0]?.permission ?? null;
    return {
      id: g.id,
      title: g.title,
      actions: g.actions.map((a) => ({ id: a.id, label: a.label, description: a.description, permission: a.permission, alwaysAsks: a.alwaysAsks === true })),
      permission: g.actions.every((a) => a.permission === first) ? first : null,
    };
  });
  return {
    card: toPluginCard(plugin),
    // Comes in by export, or has an export step beside its sign-in (YouTube's Takeout beside its playlist).
    byExport: detail.authorization === 'export' || detail.connection.steps.some((s) => s.action?.kind === 'import'),
    signIn: detail.authorization === 'sign_in' || detail.actionGroups.length > 0,
    ...(detail.history ? { history: detail.history } : {}),
    tagline: detail.tagline || plugin.description,
    about: detail.about.length > 0 ? detail.about : [{ type: 'text', text: plugin.description }],
    facts: {
      developer: plugin.publisher,
      verified: plugin.verified,
      access: detail.access,
      // A file, with a sign-in offered beside it (Instagram's direct connection, 18 Dec): either way in.
      authorization:
        detail.authorization === 'export' && detail.connection.steps.some((s) => s.id === 'account') ? 'Sign in, or send a file' : AUTHORIZATION_LABELS[detail.authorization],
      categories: plugin.categories
        .map((id) => byId.get(id))
        .filter((c): c is PluginCategory => c !== undefined)
        .map(toCategoryItem),
      ...(detail.listedAt ? { listed: month(detail.listedAt) } : {}),
      links: detail.links,
    },
    connection: {
      ...toConnectionData(detail.connection),
      // What it can do, under each of its headings, after how it signs in.
      details: [...detail.connection.details, ...detail.actionGroups.map((g) => ({ label: g.title, value: g.actions.map((a) => a.label).join(', ') }))],
    },
    actionGroups,
  };
}

/** Plugins that share the most categories with `plugin` (then the same kind, then by name), up to `limit`. */
export function relatedPlugins(plugin: PluginRecord, list: PluginRecord[], limit = 4): PluginRecord[] {
  const shared = (p: PluginRecord) => p.categories.filter((c) => plugin.categories.includes(c)).length;
  return list
    .filter((p) => p.id !== plugin.id && shared(p) > 0)
    .sort((a, b) => shared(b) - shared(a) || Number(b.kind === plugin.kind) - Number(a.kind === plugin.kind) || a.name.localeCompare(b.name))
    .slice(0, limit);
}
