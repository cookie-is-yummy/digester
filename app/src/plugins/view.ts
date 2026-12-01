import type { PluginCardData } from '../components/plugins/types';
import type { PluginKind, PluginRecord } from './types';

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
