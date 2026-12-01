import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DigestView, ScrollSession } from '../components/history/types';
import { newestFirst, toScrollSession, toSessionDigest } from './records';
import type { HistoryEvent, HistoryStore, ScrollSessionRecord } from './types';

export type ScrollHistoryState = {
  /** The sessions loaded so far, newest first. */
  sessions: ScrollSession[];
  status: 'loading' | 'ready' | 'failed';
  /** Why loading (the first page, or a later one) failed, to show. */
  error: string | null;
  /** Older sessions are still to be loaded. */
  hasMore: boolean;
  loadingMore: boolean;
};

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

const LOADING: DigestView = { status: 'loading' };

/**
 * The session history from a store: the newest sessions first, older ones a
 * page at a time (`loadMore`, as the wheel nears the end of what's loaded),
 * and each session's digest, fetched when it's asked for (`requestDigest`,
 * as a session comes into focus) and kept. Sessions recorded and digests
 * written elsewhere come in as the store hears of them.
 */
export function useScrollHistory(store: HistoryStore, { pageSize = 20 }: { pageSize?: number } = {}) {
  const [records, setRecords] = useState<ScrollSessionRecord[]>([]);
  const [status, setStatus] = useState<ScrollHistoryState['status']>('loading');
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [digests, setDigests] = useState<ReadonlyMap<string, DigestView>>(new Map());
  // For callbacks that mustn't change with every answer.
  const digestsRef = useRef(digests);
  digestsRef.current = digests;
  const moreRef = useRef<{ next: string | null; busy: boolean }>({ next: null, busy: false });
  moreRef.current.next = next;
  /** Bumped when the store changes (or loading starts again), so answers from before are dropped. */
  const generation = useRef(0);
  const [attempt, setAttempt] = useState(0);
  // Each record shown as the same session object while it doesn't change.
  const shown = useRef(new WeakMap<ScrollSessionRecord, ScrollSession>());

  const setDigest = useCallback((id: string, view: DigestView) => {
    setDigests((map) => new Map(map).set(id, view));
  }, []);

  // The first page, and what's heard from elsewhere.
  useEffect(() => {
    const gen = ++generation.current;
    const current = () => gen === generation.current;
    setRecords([]);
    setDigests(new Map());
    setNext(null);
    setStatus('loading');
    setError(null);
    store.listSessions({ limit: pageSize }).then(
      (page) => {
        if (!current()) return;
        setRecords(page.sessions);
        setNext(page.next);
        setStatus('ready');
      },
      (e: unknown) => {
        if (!current()) return;
        setError(message(e));
        setStatus('failed');
      },
    );
    const onEvent = (event: HistoryEvent) => {
      if (!current()) return;
      if (event.type === 'session') {
        setRecords((list) => [...list.filter((s) => s.id !== event.session.id), event.session].sort(newestFirst));
      } else if (event.type === 'session.removed') {
        setRecords((list) => list.filter((s) => s.id !== event.id));
      } else {
        setDigest(event.digest.sessionId, { status: 'ready', digest: toSessionDigest(event.digest) });
      }
    };
    const unsubscribe = store.subscribe?.(onEvent);
    return () => {
      generation.current++;
      unsubscribe?.();
    };
  }, [store, pageSize, setDigest, attempt]);

  /** Loads the history again from the start (after it failed to load). */
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const loadMore = useCallback(() => {
    const more = moreRef.current;
    if (!more.next || more.busy) return;
    more.busy = true;
    setLoadingMore(true);
    const gen = generation.current;
    store.listSessions({ cursor: more.next, limit: pageSize }).then(
      (page) => {
        more.busy = false;
        if (gen !== generation.current) return;
        setLoadingMore(false);
        // A session heard of meanwhile may be on this page too: kept once.
        setRecords((list) => {
          const have = new Set(list.map((s) => s.id));
          return [...list, ...page.sessions.filter((s) => !have.has(s.id))].sort(newestFirst);
        });
        setNext(page.next);
      },
      (e: unknown) => {
        more.busy = false;
        if (gen !== generation.current) return;
        setLoadingMore(false);
        setError(message(e));
      },
    );
  }, [store, pageSize]);

  /**
   * Fetches a session's digest unless it's here or on its way. One not
   * written yet is asked for again each time (it may be by now); `force`
   * asks again whatever it is (after a failure).
   */
  const requestDigest = useCallback(
    (id: string, { force = false }: { force?: boolean } = {}) => {
      const known = digestsRef.current.get(id);
      if (!force && (known?.status === 'ready' || known?.status === 'loading')) return;
      // Still not written: keep saying so while asking again, rather than flashing "loading".
      if (known?.status !== 'pending') setDigest(id, LOADING);
      const gen = generation.current;
      store.loadDigest(id).then(
        (record) => {
          if (gen !== generation.current) return;
          // A digest heard of meanwhile is as new as this one.
          setDigests((map) => {
            if (map.get(id)?.status === 'ready' && !record) return map;
            return new Map(map).set(id, record ? { status: 'ready', digest: toSessionDigest(record) } : { status: 'pending' });
          });
        },
        (e: unknown) => {
          if (gen !== generation.current) return;
          setDigest(id, { status: 'failed', error: message(e) });
        },
      );
    },
    [store, setDigest],
  );

  const digestOf = useCallback((id: string): DigestView => digests.get(id) ?? LOADING, [digests]);

  const sessions = useMemo(
    () =>
      records.map((record) => {
        let session = shown.current.get(record);
        if (!session) shown.current.set(record, (session = toScrollSession(record)));
        return session;
      }),
    [records],
  );
  const state: ScrollHistoryState = { sessions, status, error, hasMore: next !== null, loadingMore };
  return { ...state, loadMore, reload, requestDigest, digestOf };
}
