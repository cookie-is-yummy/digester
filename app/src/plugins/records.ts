import { toImportJob } from '../imports/records';
import type { ActionPermission, ConnectionActionKind, ConnectionStep, PluginAboutBlock, PluginAction, PluginActionGroup, PluginConnection, PluginDetail, PluginCatalog, PluginCategory, PluginCategoryGroup, PluginAuthorization, PluginKind, PluginRecord, PluginSection, PluginState, PluginsEvent } from './types';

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
const AUTHORIZATIONS: readonly PluginAuthorization[] = ['sign_in', 'export', 'none'];

/** Only http(s) links are kept: logos (anything else falls back to the app's own mark) and a page's links. */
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
  const categories = Array.isArray(v.categories) ? v.categories.map(str).filter((c): c is string => c !== null) : [];
  const authorization = oneOf(AUTHORIZATIONS, v.authorization);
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
    categories,
    ...(authorization ? { authorization } : {}),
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
  if (v.type === 'connection') {
    const id = str(v.id);
    return id && isObj(v.connection) ? { type: 'connection', id, connection: toConnection(v.connection) } : null;
  }
  if (v.type === 'plugin') {
    const plugin = toPluginRecord(v.plugin);
    return plugin ? { type: 'plugin', plugin } : null;
  }
  if (v.type === 'import') {
    const job = toImportJob(v.import);
    return job ? { type: 'import', import: job } : null;
  }
  return null;
}

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter((s): s is string => s !== null) : []);

function toSection(v: unknown): PluginSection | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  return id && title ? { id, title, pluginIds: ids(v.pluginIds) } : null;
}

function toCategory(v: unknown): PluginCategory | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const label = str(v.label);
  const group = str(v.group);
  return id && label && group ? { id, label, group, icon: str(v.icon) ?? '' } : null;
}

function toGroup(v: unknown): PluginCategoryGroup | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  return id && title ? { id, title } : null;
}

const list = <T>(v: unknown, read: (row: unknown) => T | null): T[] =>
  Array.isArray(v) ? v.map(read).filter((x): x is T => x !== null) : [];

/** The catalog; parts that can't be read are left out, so the page shows less rather than failing. */
export function toPluginCatalog(v: unknown): PluginCatalog {
  const o = isObj(v) && isObj(v.catalog) ? v.catalog : isObj(v) ? v : {};
  const categories = list(o.categories, toCategory);
  const known = new Set(categories.map((c) => c.id));
  return {
    sections: list(o.sections, toSection),
    groups: list(o.groups, toGroup),
    categories,
    featured: ids(o.featured).filter((id) => known.has(id)),
  };
}

/* ── A plugin's own page ─────────────────────────────────────────────────── */

const PERMISSIONS: readonly ActionPermission[] = ['allow', 'ask', 'blocked'];
const ACTION_KINDS: readonly ConnectionActionKind[] = ['connect', 'reconnect', 'disconnect', 'import'];

function toAction(v: unknown): PluginAction | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const label = str(v.label);
  if (!id || !label) return null;
  const alwaysAsks = v.alwaysAsks === true;
  // A record that doesn't say asks first. One that always asks may say "allow":
  // the person overrode it (A-008, proposed), and the backend kept that.
  const permission = oneOf(PERMISSIONS, v.permission) ?? 'ask';
  return { id, label, description: str(v.description) ?? '', permission, ...(alwaysAsks ? { alwaysAsks } : {}) };
}

function toActionGroup(v: unknown): PluginActionGroup | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  const actions = list(v.actions, toAction);
  return id && title && actions.length > 0 ? { id, title, actions } : null;
}

/** The groups from `{ "actionGroups": [...] }` or a bare array. */
export function toActionGroups(v: unknown): PluginActionGroup[] {
  return list(isObj(v) ? v.actionGroups : v, toActionGroup);
}

function toAbout(v: unknown): PluginAboutBlock | null {
  if (typeof v === 'string') return str(v) ? { type: 'text', text: v } : null;
  if (!isObj(v)) return null;
  if (v.type === 'text') {
    const text = str(v.text);
    return text ? { type: 'text', text } : null;
  }
  if (v.type === 'list') {
    const items = list(v.items, (i) => {
      if (typeof i === 'string') return str(i) ? { text: i } : null;
      if (!isObj(i)) return null;
      const text = str(i.text);
      const lead = str(i.lead);
      return text ? { ...(lead ? { lead } : {}), text } : null;
    });
    return items.length > 0 ? { type: 'list', items } : null;
  }
  return null;
}

function toStep(v: unknown): ConnectionStep | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  const status = oneOf(['done', 'warning', 'pending'] as const, v.status);
  if (!id || !title || !status) return null;
  const text = str(v.text);
  const chips = ids(v.chips);
  const a = isObj(v.action) ? v.action : null;
  const kind = a ? oneOf(ACTION_KINDS, a.kind) : null;
  const label = a ? str(a.label) : null;
  return {
    id,
    status,
    title,
    ...(text ? { text } : {}),
    ...(chips.length > 0 ? { chips } : {}),
    ...(kind && label ? { action: { kind, label } } : {}),
  };
}

/** A connection; one that can't be read shows as not connected. */
export function toConnection(v: unknown): PluginConnection {
  const o = isObj(v) && isObj(v.connection) ? v.connection : isObj(v) ? v : {};
  const note = str(o.note);
  return {
    status: oneOf(['connected', 'attention', 'not_connected'] as const, o.status) ?? 'not_connected',
    ...(note ? { note } : {}),
    details: list(o.details, (d) => {
      if (!isObj(d)) return null;
      const label = str(d.label);
      const value = str(d.value);
      return label && value ? { label, value } : null;
    }),
    steps: list(o.steps, toStep),
  };
}

export function toPluginDetail(v: unknown): PluginDetail | null {
  const o = isObj(v) && isObj(v.detail) ? v.detail : v;
  if (!isObj(o)) return null;
  const id = str(o.id);
  if (!id) return null;
  const listedAt = time(o.listedAt);
  return {
    id,
    tagline: str(o.tagline) ?? '',
    about: list(o.about, toAbout),
    access: ids(o.access),
    authorization: oneOf(['sign_in', 'export', 'none'] as const, o.authorization) ?? 'none',
    ...(listedAt ? { listedAt } : {}),
    links: list(o.links, (l) => {
      if (!isObj(l)) return null;
      const label = str(l.label);
      const url = iconUrl(l.url);
      return label && url ? { label, url } : null;
    }),
    connection: toConnection(o.connection),
    ...(isObj(o.history) && typeof o.history.enabled === 'boolean' ? { history: { enabled: o.history.enabled } } : {}),
    actionGroups: toActionGroups(o.actionGroups),
  };
}
