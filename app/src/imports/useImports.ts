import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImportConsent, ImportJob, ImportsStore } from './types';

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/**
 * Files being sent from a plugin's page, one after another: how much of all of them has gone, or why one couldn't be.
 * `name` is the one going now; `file` is which of `files` it is, from 1.
 */
export type Sending = { name: string; loaded: number; total: number; file: number; files: number; error?: string };

/** How often the list is read again while a job works and the store sends no events. */
const POLL_MS = 1500;

/**
 * The person's imports, from a store: loaded once, kept up to date while a
 * job works (from the store's events, else by reading the list again), and
 * read again when the window comes back into view.
 *
 * A file sent from a plugin's page belongs to that plugin until the job
 * says what it brought in: the first job the server lists after the upload
 * is taken to be it. `settled` counts jobs that finished while watched, so a
 * page can load what they changed.
 */
export function useImports(store: ImportsStore | null) {
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [sending, setSending] = useState<Record<string, Sending>>({});
  const [claims, setClaims] = useState<Record<string, string>>({});
  const [settled, setSettled] = useState(0);
  // Sent from a plugin, its job not listed yet: the ids listed before it was sent.
  const waiting = useRef<{ pluginId: string; seen: Set<string> } | null>(null);
  const working = useRef(new Set<string>());

  /** Takes in a newer list or one job, and notes a job that finished or is the one just sent. */
  const merge = useCallback((list: ImportJob[], whole: boolean) => {
    setJobs((before) => {
      const byId = new Map(before.map((j) => [j.id, j]));
      for (const j of list) byId.set(j.id, j);
      const next = whole ? list : [...byId.values()].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '') || b.id.localeCompare(a.id));
      const pending = waiting.current;
      if (pending) {
        const fresh = next.find((j) => !pending.seen.has(j.id));
        if (fresh) {
          waiting.current = null;
          setClaims((c) => ({ ...c, [fresh.id]: pending.pluginId }));
          setSending((s) => {
            const { [pending.pluginId]: _, ...rest } = s;
            return rest;
          });
        }
      }
      let ended = 0;
      for (const j of next) {
        if (j.working) working.current.add(j.id);
        else if (working.current.delete(j.id)) ended++;
      }
      if (ended) setSettled((n) => n + ended);
      return next;
    });
  }, []);

  /** Reads the list again. Resolves either way: on a failure the list is kept as it is, and the next look tries again. */
  const refresh = useCallback(
    (): Promise<void> =>
      store
        ? store.list().then(
            (s) => merge(s.imports, true),
            () => undefined,
          )
        : Promise.resolve(),
    [store, merge],
  );

  useEffect(() => {
    if (!store) return;
    void refresh();
    const unsubscribe = store.subscribe?.((job) => merge([job], false), refresh);
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubscribe?.();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [store, refresh, merge]);

  // While a job works (or one just sent hasn't been listed), the list is read again, unless events say how it moves.
  const busy = jobs.some((j) => j.working) || Object.values(sending).some((s) => !s.error);
  useEffect(() => {
    if (!store || !busy || (store.subscribe && !waiting.current)) return;
    const id = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(id);
  }, [store, busy, refresh]);

  /**
   * Sends `files` from plugin `pluginId`'s page, one after another, as one export (a Takeout in parts): the job is
   * the one the server lists after the last.
   */
  const send = useCallback(
    (pluginId: string, files: File[]) => {
      if (!store || files.length === 0) return;
      const total = files.reduce((sum, f) => sum + f.size, 0);
      const at = (i: number, loaded: number): Sending => ({
        name: files[i].name,
        loaded: files.slice(0, i).reduce((sum, f) => sum + f.size, 0) + loaded,
        total,
        file: i + 1,
        files: files.length,
      });
      setSending((s) => ({ ...s, [pluginId]: at(0, 0) }));
      void (async () => {
        let i = 0;
        try {
          for (; i < files.length; i++) {
            const n = i;
            setSending((s) => (s[pluginId] ? { ...s, [pluginId]: at(n, 0) } : s));
            const snapshot = await store.upload(files[n], {
              source: pluginId,
              more: n < files.length - 1,
              onProgress: (loaded) => setSending((s) => (s[pluginId] ? { ...s, [pluginId]: at(n, Math.min(loaded, files[n].size)) } : s)),
            });
            if (n === files.length - 1) {
              setJobs((list) => {
                waiting.current = { pluginId, seen: new Set([...list, ...snapshot.imports].map((j) => j.id)) };
                return list;
              });
              void refresh();
            }
          }
        } catch (e: unknown) {
          setSending((s) => ({ ...s, [pluginId]: { ...at(Math.min(i, files.length - 1), 0), loaded: 0, error: message(e) } }));
        }
      })();
    },
    [store, refresh],
  );

  /** Allows what skipped stages needed, and runs them (A-013 F20). Rejects with the server's words. */
  const allow = useCallback(
    async (what: ImportConsent) => {
      if (!store?.consent) return;
      const snapshot = await store.consent(what);
      merge(snapshot.imports, true);
    },
    [store, merge],
  );

  /** Runs what a stop cut off. Rejects with the server's words. */
  const resume = useCallback(async () => {
    if (!store) return;
    const snapshot = await store.resume();
    merge(snapshot.imports, true);
  }, [store, merge]);

  /** Forgets a failed send, so its note goes. */
  const dismiss = useCallback((pluginId: string) => {
    setSending((s) => {
      const { [pluginId]: _, ...rest } = s;
      return rest;
    });
  }, []);

  /**
   * The job to show on plugin `pluginId`'s page: the newest that brought its files in, or, until a job says what it
   * brought in, the one sent from that page.
   */
  const jobFor = useCallback(
    (pluginId: string): ImportJob | undefined => jobs.find((j) => (j.sources.length ? j.sources.includes(pluginId) : claims[j.id] === pluginId)),
    [jobs, claims],
  );

  /** Every import that brought in plugin `pluginId`'s files (or was sent from its page), newest first. */
  const jobsFor = useCallback((pluginId: string): ImportJob[] => jobs.filter((j) => (j.sources.length ? j.sources.includes(pluginId) : claims[j.id] === pluginId)), [jobs, claims]);

  return { jobs, sending, settled, jobFor, jobsFor, send, resume, allow, canAllow: Boolean(store?.consent), dismiss, refresh };
}
