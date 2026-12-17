import { useEffect, useRef, useState } from 'react';
import type { TrackerDay, TrackerQuery, TrackerStats, TrackerStore, TrackerTrends, TrackerTrendsQuery } from './types';

/** How often to ask again while a section is still being worked out: often on the device, rarely when the store says what changed. */
const PENDING_POLL_MS = 1500;
const PENDING_POLL_WITH_EVENTS_MS = 30_000;

/**
 * The tracker's stats for a query, kept while the next ones load (so the
 * page doesn't flash empty as filters change), and asked for again while
 * any section says it's pending.
 */
export function useTrackerStats(store: TrackerStore, query: TrackerQuery) {
  const [stats, setStats] = useState<TrackerStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(query);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true);
    store
      .stats(JSON.parse(key) as TrackerQuery)
      .then((s) => {
        if (!live) return;
        setStats(s);
        setError(null);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (!live) return;
        setError(e instanceof Error ? e.message : 'The stats couldn’t be loaded.');
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [store, key, tick]);

  // Asked again while a section waits on processing, or a source is still being added.
  const pending = stats?.bars.topics.status === 'pending' || stats?.records.status === 'pending' || stats?.sourcesIn.some((s) => s.status === 'adding');
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setTick((n) => n + 1), store.changes ? PENDING_POLL_WITH_EVENTS_MS : PENDING_POLL_MS);
    return () => clearTimeout(t);
  }, [pending, stats, store]);

  // Read again when the store says the counts moved (an import's stage), a little after, so a burst reads once.
  useEffect(() => {
    if (!store.changes) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = store.changes(() => {
      clearTimeout(t);
      t = setTimeout(() => setTick((n) => n + 1), 400);
    });
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [store]);

  return { stats, error, loading, retry: () => setTick((n) => n + 1) };
}

/** What was consumed on one day, or null while none is open. */
export function useTrackerDay(store: TrackerStore, date: string | null, query: TrackerQuery) {
  const [day, setDay] = useState<TrackerDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(query);
  const asked = useRef(0);

  useEffect(() => {
    if (!date) {
      setDay(null);
      return;
    }
    const n = ++asked.current;
    setError(null);
    store
      .day(date, JSON.parse(key) as TrackerQuery)
      .then((d) => n === asked.current && setDay(d))
      .catch((e: unknown) => n === asked.current && setError(e instanceof Error ? e.message : 'That day couldn’t be loaded.'));
  }, [store, date, key]);

  return { day: day && day.date === date ? day : null, error };
}

/**
 * The advanced section's trends for its own period, asked again when the
 * page's stats change (a source added, a section ready) via `version`.
 */
export function useTrackerTrends(store: TrackerStore, query: TrackerTrendsQuery, version: unknown) {
  const [trends, setTrends] = useState<TrackerTrends | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(query);

  useEffect(() => {
    let live = true;
    store
      .trends(JSON.parse(key) as TrackerTrendsQuery)
      .then((t) => {
        if (!live) return;
        setTrends(t);
        setError(null);
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'The trends couldn’t be loaded.'));
    return () => {
      live = false;
    };
  }, [store, key, version]);

  return { trends, error };
}
