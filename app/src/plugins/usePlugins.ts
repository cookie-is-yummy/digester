import { useCallback, useEffect, useRef, useState } from 'react';
import type { PluginCatalog, PluginRecord, PluginState, PluginsEvent, PluginsStore } from './types';

const NO_CATALOG: PluginCatalog = { sections: [], groups: [], categories: [], featured: [] };

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/**
 * The plugins and the catalog (sections and categories), from a store. Installing, turning on or off and uninstalling
 * show at once and are put back if the store says no; changes made
 * elsewhere come in as the store hears of them, and the list is loaded
 * again quietly when the window comes back into view.
 */
export function usePlugins(store: PluginsStore) {
  const [plugins, setPlugins] = useState<PluginRecord[]>([]);
  const [catalog, setCatalog] = useState<PluginCatalog>(NO_CATALOG);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);

  const refresh = useCallback(() => {
    const gen = generation.current;
    store.listPlugins().then(
      (list) => {
        if (gen === generation.current) setPlugins(list);
      },
      () => {
        // Kept as they are; the next event or refresh tries again.
      },
    );
  }, [store]);

  useEffect(() => {
    const gen = ++generation.current;
    const current = () => gen === generation.current;
    setStatus('loading');
    setError(null);
    // The catalog is extra: without it the page still lists the plugins.
    Promise.all([store.listPlugins(), store.getCatalog().catch(() => NO_CATALOG)]).then(
      ([list, cat]) => {
        if (!current()) return;
        setPlugins(list);
        setCatalog(cat);
        setStatus('ready');
      },
      (e: unknown) => {
        if (!current()) return;
        setError(message(e));
        setStatus('failed');
      },
    );
    const onEvent = (event: PluginsEvent) => {
      if (!current()) return;
      if (event.type === 'plugin') setPlugins((list) => (list.some((p) => p.id === event.plugin.id) ? list.map((p) => (p.id === event.plugin.id ? event.plugin : p)) : [...list, event.plugin]));
      else if (event.type === 'resync') refresh();
    };
    const unsubscribe = store.subscribe?.(onEvent);
    return () => {
      generation.current++;
      unsubscribe?.();
    };
  }, [store, attempt, refresh]);

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'visible') refreshRef.current();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  /** Shows plugin `id` in `state` at once, sends the change, then shows it as kept (or as it was). */
  const optimistic = useCallback((id: string, state: PluginState, send: () => Promise<PluginRecord>) => {
    let before: PluginRecord | undefined;
    setError(null);
    setPlugins((list) =>
      list.map((p) => {
        if (p.id !== id) return p;
        before = p;
        return { ...p, state };
      }),
    );
    send().then(
      (kept) => setPlugins((list) => list.map((p) => (p.id === id ? kept : p))),
      (e: unknown) => {
        const old = before;
        if (old) setPlugins((list) => list.map((p) => (p.id === id ? old : p)));
        setError(message(e));
      },
    );
  }, []);

  const install = useCallback((id: string) => optimistic(id, 'installed', () => store.install(id)), [store, optimistic]);
  const setEnabled = useCallback(
    (id: string, enabled: boolean) => optimistic(id, enabled ? 'installed' : 'disabled', () => store.setEnabled(id, enabled)),
    [store, optimistic],
  );
  const uninstall = useCallback((id: string) => optimistic(id, 'available', () => store.uninstall(id)), [store, optimistic]);

  return { plugins, catalog, status, error, reload, refresh, install, setEnabled, uninstall };
}
