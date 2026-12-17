import { useCallback, useEffect, useRef, useState } from 'react';
import { ServerError } from '../../http';
import type { EmbedFeedback, EmbedItem } from '../embed/types';
import type { FeedSearch, FeedSearchOptions } from './types';

/**
 * Which scroll session a search belongs to, so a backend that keeps sessions
 * (docs/12-app-backend.md › Self-scroll) keeps it there: `sessionId` is the
 * session's record in the workspace, `searchId` names this search in it, and
 * `more` asks for the next page of that search. `signal` aborts the request
 * when a newer search takes over. `fromChatId` starts the session from a
 * chat's answers (their cards) rather than a search: the query is then only
 * what's shown. A runner that keeps nothing ignores them.
 */
export type FeedSearchContext = { sessionId?: string; searchId?: string; more?: boolean; signal?: AbortSignal; fromChatId?: string; fromResponseId?: string };

/** What a search answered: how many it found, the ones to show, and (from a backend that keeps sessions) the rest. */
export type FeedSearchAnswer = {
  results: number;
  items?: readonly EmbedItem[];
  /** The search's id, as kept. */
  searchId?: string;
  /** Whether there's a further page of it. */
  more?: boolean;
  /** Said when nothing (more) was found, e.g. "No more good matches were found." */
  message?: string;
  /** Thumbs already given to items in it, by item id. */
  feedback?: Readonly<Record<string, EmbedFeedback>>;
};

/**
 * Runs one search for a query; resolves with how many results it found, and
 * the ones to show. Given `shown`, it's looking for more to add to those:
 * it need only find what isn't among them.
 */
export type FeedSearchRunner = (query: string, options: FeedSearchOptions, shown?: readonly EmbedItem[], context?: FeedSearchContext) => Promise<FeedSearchAnswer>;

/** A search as a backend kept it. */
export type KeptFeedSearch = FeedSearchAnswer & { query: string; options: FeedSearchOptions; searchId: string };

/** A scroll session as a backend kept it: its latest search (and the ones before it), and whether one is still running (with its step lines). */
export type KeptFeedSession = {
  latest: KeptFeedSearch | null;
  /** The searches before the latest, oldest first. */
  earlier?: readonly KeptFeedSearch[];
  /** `at`: when it started (ms), so its time counts from then. */
  running: { query: string; steps: string[]; at?: number } | null;
};

/** Reads a kept session (null: nothing kept for it). Only a backend that keeps sessions has one. */
export type FeedSessionLoader = (sessionId: string, signal?: AbortSignal) => Promise<KeptFeedSession | null>;

const DEFAULT_OPTIONS: FeedSearchOptions = { includeOutside: false };

/** How many times in a row a further page may fail before the search stops paging (it's tried again when the end is reached again). */
const PAGE_TRIES = 2;

/** How often a running search's step lines are read, while a loader is given. */
const STEPS_MS = 1200;

const newSearchId = () =>
  `q_${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 20) : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`}`;

/**
 * The self-feed's current search. `search(query, options, sessionId,
 * fromChatId?)` starts one (from a chat's answers, given fromChatId) (a newer search aborts one still under way), and the status goes from
 * searching to done, with the count, the seconds it took and the results to
 * show, or to failed. `extend(options, id?)` adds more to a done search;
 * `more(id?)` fetches its next page (the current search's, or the one with
 * that id). `open(sessionId)` shows a session as it was left here, or as a
 * backend kept it, and says whether it had anything. `reset()` goes back
 * to no search. `feedback` holds thumbs the backend kept on its items.
 *
 * A session keeps its searches: a new search in it with other words puts
 * the done one before it in `earlier` (oldest first), where its results
 * stay, to scroll back to and to page further.
 */
export function useFeedSearch(run: FeedSearchRunner, { load }: { load?: FeedSessionLoader } = {}) {
  const [current, setCurrent] = useState<FeedSearch | null>(null);
  const [earlier, setEarlier] = useState<readonly FeedSearch[]>([]);
  /** Each session as it was last left here, done, to show again at once. */
  const sessions = useRef(new Map<string, { current: FeedSearch; earlier: readonly FeedSearch[] }>());
  /** Ids for searches read back from a backend, apart from the requests' (negative, so they never match one). */
  const restoredId = useRef(0);
  /** Searches fetching more right now, by id: a second ask before the state shows it is let go. */
  const fetching = useRef(new Set<number>());
  const [feedback, setFeedback] = useState<Readonly<Record<string, EmbedFeedback>>>({});
  const latest = useRef(0);
  const abort = useRef<AbortController | null>(null);
  /** Further pages that failed in a row, for the search with this id. */
  const pageFailures = useRef({ id: -1, count: 0 });
  const currentRef = useRef(current);
  const earlierRef = useRef(earlier);
  useEffect(() => {
    currentRef.current = current;
    earlierRef.current = earlier;
    if (current?.sessionId && current.status.state === 'done') sessions.current.set(current.sessionId, { current, earlier });
  }, [current, earlier]);

  /** The done search with this id: the current one, or one before it. */
  const find = (id: number | undefined): FeedSearch | undefined =>
    id === undefined ? (currentRef.current ?? undefined) : currentRef.current?.id === id ? currentRef.current : earlierRef.current.find((x) => x.id === id);
  /** Changes the search with this id, wherever it is. */
  const update = (id: number, change: (prev: FeedSearch) => FeedSearch) => {
    setCurrent((prev) => (prev && prev.id === id ? change(prev) : prev));
    setEarlier((list) => (list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? change(x) : x)) : list));
  };

  /** A new request: the one before it is aborted, so the backend's one-at-a-time queue isn't held by it here. */
  const begin = () => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    return { id: ++latest.current, signal: controller.signal };
  };
  const keepFeedback = (answer: FeedSearchAnswer) => {
    if (answer.feedback && Object.keys(answer.feedback).length) setFeedback((f) => ({ ...f, ...answer.feedback }));
  };

  const search = useCallback(
    (query: string, options: FeedSearchOptions = DEFAULT_OPTIONS, sessionId?: string, fromChatId?: string, fromResponseId?: string) => {
      const { id, signal } = begin();
      const startedAt = Date.now();
      const searchId = sessionId ? newSearchId() : undefined;
      const seconds = () => (Date.now() - startedAt) / 1000;
      // The done search before it, in the same session and with other words, stays, before it.
      const prev = currentRef.current;
      const kept = sessionId && prev?.sessionId === sessionId ? earlierRef.current : [];
      const keep = !!(sessionId && prev?.sessionId === sessionId && prev.status.state === 'done' && prev.status.items?.length && prev.query !== query);
      setEarlier(keep && prev ? [...kept, { ...prev, paging: false, extending: false, reopened: false }] : kept);
      if (sessionId) sessions.current.delete(sessionId);
      setCurrent({ id, query, options, sessionId, searchId, status: { state: 'searching', startedAt } });
      run(query, options, undefined, { sessionId, searchId, signal, ...(fromChatId ? { fromChatId, ...(fromResponseId ? { fromResponseId } : {}) } : {}) }).then(
        (answer) => {
          if (id !== latest.current) return; // a newer search took over
          keepFeedback(answer);
          setCurrent({
            id, query, options, sessionId, searchId: answer.searchId ?? searchId, more: answer.more,
            status: { state: 'done', results: answer.results, seconds: seconds(), items: answer.items, message: answer.message },
          });
        },
        (e: unknown) => {
          if (id !== latest.current) return;
          const message = e instanceof ServerError ? e.message : undefined;
          setCurrent({ id, query, options, sessionId, searchId, status: { state: 'failed', seconds: seconds(), message } });
        },
      );
    },
    [run],
  );

  /**
   * Adds `more` items to the done search with this id, leaving out any it
   * shows already (by id or link). Given `pageMore`, the search pages on only
   * while a page brings something new.
   */
  const append = (id: number, answer: FeedSearchAnswer, change: Partial<FeedSearch>, pageMore?: boolean) =>
    update(id, (prev) => {
      if (prev.status.state !== 'done') return prev;
      const have = new Set((prev.status.items ?? []).flatMap((item) => [item.id, item.url]));
      const fresh = (answer.items ?? []).filter((item) => !have.has(item.id) && !have.has(item.url));
      const items = [...(prev.status.items ?? []), ...fresh];
      const more = pageMore === undefined ? {} : { more: pageMore && fresh.length > 0 };
      return { ...prev, ...change, ...more, status: { ...prev.status, items, results: Math.max(answer.results ?? 0, prev.status.results + fresh.length) } };
    });

  /**
   * Looks for more with other options (e.g. beyond the person's own saves)
   * and adds what's new to the end of what the done search found, without
   * starting it over: `extending` is true meanwhile. A new search drops it.
   * In a kept session it is a search of its own there, leaving out what's shown.
   */
  const extend = useCallback(
    (options: FeedSearchOptions, target?: number) => {
      const base = find(target);
      if (!base || base.id === undefined || base.status.state !== 'done' || base.extending || base.paging || fetching.current.has(base.id)) return;
      const id = base.id;
      fetching.current.add(id);
      const shown = base.status.items ?? [];
      const searchId = base.sessionId ? newSearchId() : undefined;
      update(id, (prev) => ({ ...prev, options, extending: true }));
      const done = () => fetching.current.delete(id);
      run(base.query, options, shown, { sessionId: base.sessionId, searchId }).then(
        (answer) => {
          done();
          keepFeedback(answer);
          // The new search is the one to page further from.
          append(id, answer, { extending: false, ...(answer.searchId ? { searchId: answer.searchId, more: answer.more } : {}) });
        },
        () => {
          done();
          append(id, { results: 0 }, { extending: false });
        },
      );
    },
    [run], // eslint-disable-line react-hooks/exhaustive-deps
  );

  /** The next page of a kept session's done search (the current one, or the one with this id), when the backend says there is one: `paging` meanwhile. */
  const more = useCallback(
    (target?: number) => {
      const base = find(target);
      if (!base || base.id === undefined || base.status.state !== 'done' || !base.more || !base.sessionId || !base.searchId || base.paging || base.extending) return;
      const id = base.id;
      if (fetching.current.has(id)) return;
      fetching.current.add(id);
      update(id, (prev) => ({ ...prev, paging: true }));
      run(base.query, base.options, undefined, { sessionId: base.sessionId, searchId: base.searchId, more: true }).then(
        (answer) => {
          fetching.current.delete(id);
          pageFailures.current = { id, count: 0 };
          keepFeedback(answer);
          append(id, answer, { paging: false }, !!answer.more);
        },
        () => {
          fetching.current.delete(id);
          const failed = pageFailures.current.id === id ? pageFailures.current.count + 1 : 1;
          pageFailures.current = { id, count: failed };
          append(id, { results: 0 }, { paging: false, ...(failed >= PAGE_TRIES ? { more: false } : {}) });
        },
      );
    },
    [run], // eslint-disable-line react-hooks/exhaustive-deps
  );

  /**
   * Shows a session as it was last left here, at once; else what the backend
   * kept of it: its searches as they were left, with their thumbs, or the
   * search still running there. Resolves false when nothing is kept (or
   * there's no backend to ask), so the caller can search afresh.
   */
  const open = useCallback(
    async (sessionId: string): Promise<boolean> => {
      const left = sessions.current.get(sessionId);
      if (left) {
        begin(); // a request for another session is let go
        // A page asked for before it was left may have come while it was away: ask again from the end.
        const settled = (x: FeedSearch): FeedSearch => ({ ...x, paging: false, extending: false });
        setEarlier(left.earlier.map(settled));
        setCurrent({ ...settled(left.current), reopened: true });
        return true;
      }
      if (!load) return false;
      const { id, signal } = begin();
      setCurrent(null);
      setEarlier([]);
      let kept: KeptFeedSession | null;
      try {
        kept = await load(sessionId, signal);
      } catch {
        return false;
      }
      if (id !== latest.current || !kept) return false;
      if (kept.running && !kept.latest) {
        const startedAt = kept.running.at ?? Date.now();
        setCurrent({ id, query: kept.running.query, options: DEFAULT_OPTIONS, sessionId, status: { state: 'searching', startedAt, label: kept.running.steps.at(-1) } });
        return true; // the steps poll below reads it again until it's done
      }
      if (!kept.latest) return false;
      const l = kept.latest;
      keepFeedback(l);
      const before = (kept.earlier ?? []).filter((e) => e.items?.length);
      before.forEach(keepFeedback);
      setEarlier(
        before.map((e) => ({
          id: --restoredId.current, query: e.query, options: e.options, sessionId, searchId: e.searchId, more: e.more,
          status: { state: 'done', results: e.results, seconds: 0, items: e.items, message: e.message },
        })),
      );
      setCurrent({
        id, query: l.query, options: l.options, sessionId, searchId: l.searchId, more: l.more, reopened: true,
        status: { state: 'done', results: l.results, seconds: 0, items: l.items, message: l.message },
      });
      return true;
    },
    [load],
  );

  // While a kept session's search runs, read its step lines (and, for one only reopened here, its result).
  const watching = current?.status.state === 'searching' && current.sessionId ? current : null;
  useEffect(() => {
    if (!load || !watching?.sessionId) return;
    const { id, sessionId } = watching;
    const ours = !!watching.searchId; // started here: its own request brings the result
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      load(sessionId, controller.signal).then(
        (kept) => {
          if (id !== latest.current || !kept) return;
          const step = kept.running?.steps.at(-1);
          if (kept.running) {
            if (step) setCurrent((prev) => (prev && prev.id === id && prev.status.state === 'searching' ? { ...prev, status: { ...prev.status, label: step } } : prev));
            return;
          }
          if (!ours && kept.latest) {
            const l = kept.latest;
            keepFeedback(l);
            setCurrent((prev) =>
              prev && prev.id === id
                ? { ...prev, query: l.query, options: l.options, searchId: l.searchId, more: l.more, status: { state: 'done', results: l.results, seconds: 0, items: l.items, message: l.message } }
                : prev,
            );
          }
        },
        () => undefined,
      );
    }, STEPS_MS);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [load, watching?.id, watching?.sessionId, watching?.searchId]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => {
    abort.current?.abort();
    latest.current++;
    setCurrent(null);
    setEarlier([]);
  }, []);

  useEffect(() => () => abort.current?.abort(), []);

  return { current, earlier, feedback, search, extend, more, open, reset };
}
