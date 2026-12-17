import { useCallback, useEffect, useRef, useState } from 'react';
import { applyPermissions } from './stores';
import type { ActionPermission, PluginConnection, PluginDetail, PluginsStore } from './types';

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/**
 * One plugin's page, from a store, while it's open: loaded when `id`
 * changes (or `version` does: the plugin was added, turned off or
 * uninstalled, or an import finished), kept up to date as sign-ins finish
 * or expire elsewhere, and loaded again quietly when the window comes back
 * into view.
 * Permissions show at once and are put back if the store says no;
 * connecting waits for the store, and opens the platform's sign-in page
 * when it gives one.
 */
export function usePluginDetail(store: PluginsStore, id: string | null, version = '') {
  const [detail, setDetail] = useState<PluginDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState<string | null>(null);
  /** Connecting or signing out: the button waits. */
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  /** The plugin whose page is shown. */
  const loadedId = useRef<string | null>(null);

  useEffect(() => {
    const gen = ++generation.current;
    const current = () => gen === generation.current;
    setError(null);
    if (!id) {
      loadedId.current = null;
      setDetail(null);
      return;
    }
    // The same plugin again (added, turned off) is loaded quietly; another one shows as loading.
    if (loadedId.current !== id) {
      loadedId.current = null;
      setDetail(null);
      setStatus('loading');
    }
    store.getPlugin(id).then(
      (d) => {
        if (!current()) return;
        loadedId.current = id;
        setDetail(d);
        setStatus('ready');
      },
      (e: unknown) => {
        if (!current()) return;
        setError(message(e));
        setStatus('failed');
      },
    );
    const unsubscribe = store.subscribe?.((event) => {
      if (!current()) return;
      if (event.type === 'connection' && event.id === id) setDetail((d) => (d ? { ...d, connection: event.connection } : d));
    });
    return () => {
      generation.current++;
      unsubscribe?.();
    };
  }, [store, id, version, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  // Back in view: loaded again quietly, as the list is (an import may have finished meanwhile).
  useEffect(() => {
    if (!id) return;
    const onVisible = () => document.visibilityState === 'visible' && setAttempt((n) => n + 1);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [id]);

  const setConnection = (connection: PluginConnection) => setDetail((d) => (d ? { ...d, connection } : d));

  const connect = useCallback(() => {
    if (!id) return;
    const gen = generation.current;
    setBusy(true);
    setError(null);
    store.connect(id).then(
      ({ connection, signInUrl }) => {
        if (gen !== generation.current) return;
        setBusy(false);
        setConnection(connection);
        if (signInUrl) window.open(signInUrl, '_blank', 'noopener,noreferrer');
      },
      (e: unknown) => {
        if (gen !== generation.current) return;
        setBusy(false);
        setError(message(e));
      },
    );
  }, [store, id]);

  const disconnect = useCallback(() => {
    if (!id) return;
    const gen = generation.current;
    setBusy(true);
    setError(null);
    store.disconnect(id).then(
      (connection) => {
        if (gen !== generation.current) return;
        setBusy(false);
        setConnection(connection);
      },
      (e: unknown) => {
        if (gen !== generation.current) return;
        setBusy(false);
        setError(message(e));
      },
    );
  }, [store, id]);

  /** Uses a source's history, or leaves it out (A-013 F21): waits for the store, then shows the page as kept. */
  const setHistory = useCallback(
    (enabled: boolean) => {
      if (!id) return;
      const gen = generation.current;
      setBusy(true);
      setError(null);
      store.setHistory(id, enabled).then(
        (d) => {
          if (gen !== generation.current) return;
          setBusy(false);
          setDetail(d);
        },
        (e: unknown) => {
          if (gen !== generation.current) return;
          setBusy(false);
          setError(message(e));
        },
      );
    },
    [store, id],
  );

  /** Sets actions' permissions (one action, or a whole group's); `confirmed` names overrides the person confirmed. */
  const setPermissions = useCallback(
    (changes: Record<string, ActionPermission>, confirmed: readonly string[] = []) => {
      if (!id || !detail) return;
      const before = detail.actionGroups;
      let next: PluginDetail['actionGroups'];
      try {
        next = applyPermissions(before, changes, confirmed);
      } catch (e) {
        setError(message(e));
        return;
      }
      setError(null);
      setDetail((d) => (d ? { ...d, actionGroups: next } : d));
      const gen = generation.current;
      store.setPermissions(id, changes, confirmed).then(
        (kept) => {
          if (gen === generation.current) setDetail((d) => (d ? { ...d, actionGroups: kept } : d));
        },
        (e: unknown) => {
          if (gen !== generation.current) return;
          setDetail((d) => (d ? { ...d, actionGroups: before } : d));
          setError(message(e));
        },
      );
    },
    [store, id, detail],
  );

  return { detail, status, error, busy, reload, connect, disconnect, setHistory, setPermissions };
}
