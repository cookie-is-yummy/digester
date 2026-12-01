import { toPluginCatalog, toPluginRecord, toPlugins, toPluginsEvent } from './records';
import type { PluginCatalog, PluginRecord, PluginsEvent, PluginsStore } from './types';

/**
 * Plugins kept in this tab's memory, starting from `seed`; each answer comes
 * after `delayMs`, as a server's would. Installing a stand-in plugin signs in
 * to nothing.
 */
export function createLocalPluginsStore({ seed, catalog, delayMs = 250 }: { seed: PluginRecord[]; catalog: PluginCatalog; delayMs?: number }): PluginsStore {
  let plugins = seed.map((p) => ({ ...p }));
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
  return {
    listPlugins: () => later(() => plugins.map((p) => ({ ...p }))),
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
 * - Optionally, `{url}/plugins/events` (server-sent events) sends
 *   `{ "type": "plugin", "plugin": {...} }` when one changes elsewhere.
 *
 * Errors are a 4xx or 5xx with `{ "error": "…" }`. Installing carries an
 * `Idempotency-Key`, sent again unchanged if the connection drops.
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
  const reason = async (res: Response): Promise<string> => {
    try {
      const body: unknown = await res.json();
      if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') return body.error;
    } catch {
      // No reason given.
    }
    return `The server answered ${res.status}.`;
  };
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
  return {
    listPlugins: async () => toPlugins(await send('/plugins')),
    getCatalog: async () => toPluginCatalog(await send('/plugins/catalog')),
    install: async (id) => one(await send(`${plugin(id)}/install`, { method: 'POST' }, key())),
    setEnabled: async (id, enabled) => one(await send(plugin(id), { method: 'PATCH', body: JSON.stringify({ enabled }) })),
    uninstall: async (id) => one(await send(`${plugin(id)}/install`, { method: 'DELETE' })),
    subscribe: live
      ? (onEvent) => {
          const source = new EventSource(`${base}/plugins/events`, { withCredentials: credentials === 'include' });
          let dropped = false;
          source.onerror = () => {
            dropped = true;
          };
          source.onopen = () => {
            if (dropped) onEvent({ type: 'resync' });
            dropped = false;
          };
          source.onmessage = (e: MessageEvent<string>) => {
            try {
              const event = toPluginsEvent(JSON.parse(e.data));
              if (event) onEvent(event);
            } catch {
              // Not an event: ignored.
            }
          };
          return () => source.close();
        }
      : undefined,
  };
}
