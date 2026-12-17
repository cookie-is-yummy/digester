import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DigestView, ScrollSession } from '../components/history/types';
import { newestFirst, toScrollSession, toSessionDigest } from './records';
import { PageGoneError, type DigestQuota, type HistoryEvent, type HistoryStore, type ScrollSessionRecord } from './types';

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

/** Without events, how often a digest being written is looked for, and for how long. */
const WRITE_POLL_MS = 1500;
const WRITE_POLL_MAX = 40;

/**
 * The session history from a store: the newest sessions first, older ones a
 * page at a time (`loadMore`, as the wheel nears the end of what's loaded),
 * and each session's digest, fetched when it's asked for (`requestDigest`,
 * as a session comes into focus) and kept. Sessions recorded and digests
 * written elsewhere come in as the store hears of them.
 *
 * Where the store writes digests on request (`writeDigest`), a session's is
 * written only when the person asks (`writeDigest` here), under a daily
 * quota (`quota`); it comes as an event, or is looked for until it's there.
 */
export function useScrollHistory(store: HistoryStore, { pageSize = 20 }: { pageSize?: number } = {}) {
  const [records, setRecords] = useState<ScrollSessionRecord[]>([]);
  const [status, setStatus] = useState<ScrollHistoryState['status']>('loading');
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [digests, setDigests] = useState<ReadonlyMap<string, DigestView>>(new Map());
  const [quota, setQuota] = useState<DigestQuota | null>(null);
  // Whether digests are written on request here: the store says (`digests().on`); one that can't say, by having the call.
  const [writes, setWrites] = useState(false);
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
    setWrites(Boolean(store.writeDigest) && !store.digests);
    store.digests?.().then(
      (state) => {
        if (!current()) return;
        setQuota(state.quota);
        setWrites(Boolean(store.writeDigest) && state.on);
      },
      () => {
        // Unknown until the next ask: not offered meanwhile.
      },
    );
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
      } else if (event.type === 'session.ended') {
        setRecords((list) => list.map((s) => (s.id === event.id ? { ...s, status: 'ended', endedAt: event.endedAt } : s)));
      } else if (event.type === 'session.removed') {
        setRecords((list) => list.filter((s) => s.id !== event.id));
      } else if (event.type === 'digest') {
        setDigest(event.digest.sessionId, { status: 'ready', digest: toSessionDigest(event.digest) });
      } else if (event.type === 'digest.failed') {
        setDigest(event.sessionId, { status: 'pending', error: event.error });
      } else {
        // The sessions were built again: their ids may have changed, so the list is read again from the top.
        setAttempt((n) => n + 1);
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
        // The cursor no longer stands (the sessions were built again): start from the top.
        if (e instanceof PageGoneError) setAttempt((n) => n + 1);
        else setError(message(e));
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
      if (known?.status === 'writing' || (!force && (known?.status === 'ready' || known?.status === 'loading'))) return;
      // Still not written: keep saying so while asking again, rather than flashing "loading".
      if (known?.status !== 'pending') setDigest(id, LOADING);
      const gen = generation.current;
      store.loadDigest(id).then(
        (record) => {
          if (gen !== generation.current) return;
          // A digest heard of meanwhile is as new as this one.
          setDigests((map) => {
            const was = map.get(id);
            // Not written yet: a digest heard of meanwhile, one being written, or why the last try failed, stays.
            if (!record && (was?.status === 'ready' || was?.status === 'writing' || (was?.status === 'pending' && was.error))) return map;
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

  /**
   * Asks for a session's digest to be written. A kept one comes at once; else it's "writing" until its event
   * comes (or, without events, until it can be read), and the day's quota is told again. A refusal's words stay
   * on the session.
   */
  const writeDigest = useCallback(
    (id: string) => {
      if (!store.writeDigest || digestsRef.current.get(id)?.status === 'writing') return;
      setDigest(id, { status: 'writing' });
      const gen = generation.current;
      const look = (n: number) => {
        if (gen !== generation.current || n > WRITE_POLL_MAX || digestsRef.current.get(id)?.status !== 'writing') return;
        Promise.all([store.loadDigest(id), store.digests?.()]).then(
          ([record, state]) => {
            if (gen !== generation.current || digestsRef.current.get(id)?.status !== 'writing') return;
            if (record) setDigest(id, { status: 'ready', digest: toSessionDigest(record) });
            else if (state?.failed[id]) setDigest(id, { status: 'pending', error: state.failed[id] });
            else window.setTimeout(() => look(n + 1), WRITE_POLL_MS);
          },
          () => window.setTimeout(() => look(n + 1), WRITE_POLL_MS),
        );
      };
      store.writeDigest(id).then(
        (asked) => {
          if (gen !== generation.current) return;
          if (asked.status === 'kept') {
            setDigest(id, { status: 'ready', digest: toSessionDigest(asked.digest) });
            return;
          }
          if (asked.quota) setQuota(asked.quota);
          if (!store.subscribe) window.setTimeout(() => look(0), WRITE_POLL_MS);
        },
        (e: unknown) => {
          if (gen !== generation.current) return;
          setDigest(id, { status: 'pending', error: message(e) });
          // A refusal for the quota says where it stands: read it again.
          store.digests?.().then(
            (state) => gen === generation.current && setQuota(state.quota),
            () => undefined,
          );
        },
      );
    },
    [store, setDigest],
  );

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
  return { ...state, loadMore, reload, requestDigest, digestOf, writeDigest, canWrite: writes, quota };
}
