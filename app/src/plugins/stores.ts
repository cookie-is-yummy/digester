import { serverReason } from '../http';
import { toActionGroups, toConnection, toPluginCatalog, toPluginDetail, toPluginRecord, toPlugins, toPluginsEvent } from './records';
import type { ActionPermission, PluginCatalog, PluginConnection, PluginDetail, PluginRecord, PluginsEvent, PluginsStore } from './types';

/**
 * Sets `changes` on `groups`. "Always allow" on an action that always asks
 * is refused unless the person confirmed that override (`confirmed`).
 */
export function applyPermissions(
  groups: PluginDetail['actionGroups'],
  changes: Record<string, ActionPermission>,
  confirmed: readonly string[] = [],
): PluginDetail['actionGroups'] {
  return groups.map((g) => ({
    ...g,
    actions: g.actions.map((a) => {
      const next = changes[a.id];
      if (!next) return a;
      if (next === 'allow' && a.alwaysAsks && a.permission !== 'allow' && !confirmed.includes(a.id)) {
        throw new Error(`“${a.label}” always asks first unless you confirm otherwise.`);
      }
      return { ...a, permission: next };
    }),
  }));
}

/**
 * Plugins kept in this tab's memory, starting from `seed`; each answer comes
 * after `delayMs`, as a server's would. Installing a stand-in plugin signs in
 * to nothing: connecting one just shows it as connected. `details` gives a
 * plugin's page; `connection` its connection once connected or signed out.
 */
export function createLocalPluginsStore({
  seed,
  catalog,
  details,
  connection,
  delayMs = 250,
}: {
  seed: PluginRecord[];
  catalog: PluginCatalog;
  details: (plugin: PluginRecord) => PluginDetail;
  connection: (plugin: PluginRecord, status: 'connected' | 'not_connected') => PluginConnection;
  delayMs?: number;
}): PluginsStore {
  let plugins = seed.map((p) => ({ ...p }));
  const pages = new Map<string, PluginDetail>();
  const listeners = new Set<(event: PluginsEvent) => void>();
  const later = <T>(f: () => T) => new Promise<T>((resolve, reject) => setTimeout(() => {
    try {
      resolve(f());
    } catch (e) {
      reject(e);
    }
  }, delayMs));
  const change = (id: string, next: (p: PluginRecord) => PluginRecord) =>
    later(() => {
      const found = plugins.find((p) => p.id === id);
      if (!found) throw new Error('That plugin isn’t listed any more.');
      const kept = next(found);
      plugins = plugins.map((p) => (p.id === id ? kept : p));
      listeners.forEach((l) => l({ type: 'plugin', plugin: kept }));
      return kept;
    });
  const find = (id: string) => {
    const found = plugins.find((p) => p.id === id);
    if (!found) throw new Error('That plugin isn’t listed any more.');
    return found;
  };
  const page = (id: string) => {
    const found = find(id);
    let kept = pages.get(id);
    if (!kept) {
      kept = details(found);
      pages.set(id, kept);
    }
    return kept;
  };
  const connect = (id: string, status: 'connected' | 'not_connected') => {
    const found = find(id);
    const next = connection(found, status);
    pages.set(id, { ...page(id), connection: next });
    listeners.forEach((l) => l({ type: 'connection', id, connection: next }));
    return next;
  };
  return {
    listPlugins: () => later(() => plugins.map((p) => ({ ...p }))),
    getPlugin: (id) => later(() => structuredClone(page(id))),
    connect: (id) =>
      later(() => {
        if (find(id).state === 'available') throw new Error(`Add ${find(id).name} first.`);
        return { connection: connect(id, 'connected') };
      }),
    disconnect: (id) => later(() => connect(id, 'not_connected')),
    setHistory: (id, enabled) =>
      later(() => {
        const kept = { ...page(id), history: { enabled } };
        pages.set(id, kept);
        return structuredClone(kept);
      }),
    setPermissions: (id, changes, confirmed) =>
      later(() => {
        const kept = applyPermissions(page(id).actionGroups, changes, confirmed);
        pages.set(id, { ...page(id), actionGroups: kept });
        return structuredClone(kept);
      }),
    getCatalog: () => later(() => catalog),
    install: (id) => change(id, (p) => (p.state === 'available' ? { ...p, state: 'installed', installedAt: new Date().toISOString() } : p)),
    setEnabled: (id, enabled) =>
      change(id, (p) => {
        if (p.state === 'available') throw new Error(`${p.name} isn’t installed.`);
        return { ...p, state: enabled ? 'installed' : 'disabled' };
      }),
    uninstall: (id) =>
      change(id, (p) => {
        if (p.included) throw new Error(`${p.name} comes with the app; it can be turned off instead.`);
        const { installedAt: _, ...rest } = p;
        if (pages.has(id)) pages.set(id, { ...page(id), connection: connection(p, 'not_connected') });
        return { ...rest, state: 'available' };
      }),
    subscribe: (onEvent) => {
      listeners.add(onEvent);
      return () => listeners.delete(onEvent);
    },
  };
}

/**
 * Plugins on the backend:
 *
 * - `GET {url}/plugins` answers with `{ "plugins": [...] }`: every plugin the
 *   person can see, installed or not.
 * - `GET {url}/plugins/catalog` answers with `{ "sections": [...], "groups":
 *   [...], "categories": [...], "featured": [...] }` (PluginCatalog).
 * - `POST {url}/plugins/{id}/install` answers with `{ "plugin": {...} }`.
 * - `PATCH {url}/plugins/{id}` with `{ "enabled": true | false }` answers with `{ "plugin": {...} }`.
 * - `DELETE {url}/plugins/{id}/install` uninstalls it: `{ "plugin": {...} }`, available again.
 * - `GET {url}/plugins/{id}` answers with `{ "detail": {...} }` (PluginDetail): its page.
 * - `POST {url}/plugins/{id}/connect` starts signing in: `{ "connection": {...},
 *   "signInUrl": "https://…" }`, the platform's page to finish it on, if any.
 * - `DELETE {url}/plugins/{id}/connection` signs out: `{ "connection": {...} }`.
 * - `PATCH {url}/plugins/{id}/history` with `{ "enabled": true | false }`, for
 *   a source that comes in by export, answers with `{ "detail": {...} }`: its
 *   page, with `history` as kept (docs/12-app-backend.md › 4, P-B7).
 * - `PATCH {url}/plugins/{id}/permissions` with `{ "actions": { "calendar.create_event": "allow" | "ask" | "blocked" } }`
 *   answers with `{ "actionGroups": [...] }`, every group as kept.
 * - Optionally, `{url}/plugins/events` (server-sent events) sends
 *   `{ "type": "plugin", "plugin": {...} }` when one changes elsewhere, and
 *   `{ "type": "connection", "id": "…", "connection": {...} }` when a sign-in
 *   finishes or expires, and `{ "type": "import", "import": {...} }` as an
 *   import's job moves (imports/types.ts).
 *
 * Errors are a 4xx or 5xx with `{ "error": "…" }`. Installing and connecting
 * carry an `Idempotency-Key`, sent again unchanged if the connection drops.
 */
export function createHttpPluginsStore({
  url,
  headers,
  credentials,
  live = false,
}: {
  url: string;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  live?: boolean;
}): PluginsStore {
  const base = url.replace(/\/+$/, '');
  const reason = serverReason;
  const send = async (path: string, init: RequestInit = {}, key?: string): Promise<unknown> => {
    const request = () =>
      fetch(`${base}${path}`, {
        ...init,
        ...(credentials ? { credentials } : {}),
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(key ? { 'Idempotency-Key': key } : {}),
          ...headers,
        },
      });
    let res: Response;
    try {
      res = await request();
    } catch (error) {
      if (!key) throw error;
      res = await request();
    }
    if (!res.ok) throw new Error(await reason(res));
    return res.status === 204 ? null : res.json().catch(() => null);
  };
  const one = (v: unknown): PluginRecord => {
    const plugin = toPluginRecord(typeof v === 'object' && v !== null && 'plugin' in v ? v.plugin : v);
    if (!plugin) throw new Error('The server’s answer couldn’t be read.');
    return plugin;
  };
  const plugin = (id: string) => `/plugins/${encodeURIComponent(id)}`;
  const key = () => `key_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const listeners = new Set<(event: PluginsEvent) => void>();
  let source: EventSource | null = null;
  return {
    listPlugins: async () => toPlugins(await send('/plugins')),
    getCatalog: async () => toPluginCatalog(await send('/plugins/catalog')),
    install: async (id) => one(await send(`${plugin(id)}/install`, { method: 'POST' }, key())),
    setEnabled: async (id, enabled) => one(await send(plugin(id), { method: 'PATCH', body: JSON.stringify({ enabled }) })),
    uninstall: async (id) => one(await send(`${plugin(id)}/install`, { method: 'DELETE' })),
    getPlugin: async (id) => {
      const detail = toPluginDetail(await send(plugin(id)));
      if (!detail) throw new Error('The server’s answer couldn’t be read.');
      return detail;
    },
    connect: async (id) => {
      const body = await send(`${plugin(id)}/connect`, { method: 'POST' }, key());
      const url = typeof body === 'object' && body !== null && 'signInUrl' in body && typeof body.signInUrl === 'string' ? body.signInUrl : '';
      return { connection: toConnection(body), ...(/^https:\/\//.test(url) ? { signInUrl: url } : {}) };
    },
    disconnect: async (id) => toConnection(await send(`${plugin(id)}/connection`, { method: 'DELETE' })),
    setHistory: async (id, enabled) => {
      const detail = toPluginDetail(await send(`${plugin(id)}/history`, { method: 'PATCH', body: JSON.stringify({ enabled }) }));
      if (!detail) throw new Error('The server’s answer couldn’t be read.');
      return detail;
    },
    setPermissions: async (id, actions, confirmed = []) =>
      toActionGroups(await send(`${plugin(id)}/permissions`, { method: 'PATCH', body: JSON.stringify(confirmed.length ? { actions, confirmed } : { actions }) })),
    // One stream, shared by every listener (the plugins list, a plugin's page, imports): opened with the first, closed with the last.
    subscribe: live
      ? (onEvent) => {
          listeners.add(onEvent);
          if (!source) {
            const opened = new EventSource(`${base}/plugins/events`, { withCredentials: credentials === 'include' });
            source = opened;
            let dropped = false;
            const tell = (event: PluginsEvent) => listeners.forEach((l) => l(event));
            opened.onerror = () => {
              dropped = true;
            };
            opened.onopen = () => {
              if (dropped) tell({ type: 'resync' });
              dropped = false;
            };
            opened.onmessage = (e: MessageEvent<string>) => {
              try {
                const event = toPluginsEvent(JSON.parse(e.data));
                if (event) tell(event);
              } catch {
                // Not an event: ignored.
              }
            };
          }
          return () => {
            listeners.delete(onEvent);
            if (listeners.size === 0) {
              source?.close();
              source = null;
            }
          };
        }
      : undefined,
  };
}
