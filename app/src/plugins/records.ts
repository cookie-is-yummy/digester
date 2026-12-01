import type { PluginKind, PluginRecord, PluginState, PluginsEvent } from './types';

/*
 * Plugins as they come from a store, checked: a record that can't be read is
 * left out rather than shown half-made.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const time = (v: unknown): string | undefined => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : undefined);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);

const KINDS: readonly PluginKind[] = ['social', 'integration'];
const STATES: readonly PluginState[] = ['available', 'installed', 'disabled'];

/** Only http(s) logos are shown; anything else falls back to the app's own mark. */
function iconUrl(v: unknown): string | undefined {
  const s = str(v);
  if (!s) return undefined;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}

export function toPluginRecord(v: unknown): PluginRecord | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const name = str(v.name);
  const kind = oneOf(KINDS, v.kind);
  const state = oneOf(STATES, v.state);
  if (!id || !name || !kind || !state) return null;
  const icon = iconUrl(v.iconUrl);
  const installedAt = time(v.installedAt);
  const included = v.included === true;
  return {
    id,
    name,
    kind,
    description: str(v.description) ?? '',
    publisher: str(v.publisher) ?? '',
    verified: v.verified === true,
    included,
    // One that comes with the app can't be uninstalled: read as turned off.
    state: included && state === 'available' ? 'disabled' : state,
    ...(icon ? { iconUrl: icon } : {}),
    ...(installedAt ? { installedAt } : {}),
  };
}

export function toPlugins(v: unknown): PluginRecord[] {
  const list = isObj(v) ? v.plugins : v;
  if (!Array.isArray(list)) throw new Error('The server’s answer couldn’t be read.');
  return list.map(toPluginRecord).filter((p): p is PluginRecord => p !== null);
}

export function toPluginsEvent(v: unknown): PluginsEvent | null {
  if (!isObj(v)) return null;
  if (v.type === 'resync') return { type: 'resync' };
  if (v.type === 'plugin') {
    const plugin = toPluginRecord(v.plugin);
    return plugin ? { type: 'plugin', plugin } : null;
  }
  return null;
}
