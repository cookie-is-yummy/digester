import { useCallback, useEffect, useRef, useState } from 'react';
import { applyChange, newRuleRecord } from './stores';
import type { NewRule, RequestAnswer, RuleChange, RuleRecord, RuleRun, RuleTemplate, RulesEvent, RulesStore } from './types';

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/** How often a store that sends no events is asked about a run that's going. */
const POLL_MS = 3000;

/** Calls `onVisible` when the window comes back into view (from another tab, or a laptop that slept). */
function useOnVisible(onVisible: () => void) {
  const ref = useRef(onVisible);
  ref.current = onVisible;
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'visible') ref.current();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
}

/**
 * The person's rules and the templates, from a store. Rules changed
 * elsewhere (a run that wrote new entries) come in as the store hears of
 * them; after a dropped connection, or when the window comes back into
 * view, they're loaded again quietly. Changes show at once and are put back
 * if the store says no.
 */
export function useRules(store: RulesStore) {
  const [rules, setRules] = useState<RuleRecord[]>([]);
  const [templates, setTemplates] = useState<RuleTemplate[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Bumped when the store changes (or loading starts again), so answers from before are dropped. */
  const generation = useRef(0);

  /** Loads the rules again without showing them as loading. */
  const refresh = useCallback(() => {
    const gen = generation.current;
    store.listRules().then(
      (list) => {
        if (gen === generation.current) setRules(list);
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
    Promise.all([store.listRules(), store.listTemplates()]).then(
      ([r, t]) => {
        if (!current()) return;
        setRules(r);
        setTemplates(t);
        setStatus('ready');
      },
      (e: unknown) => {
        if (!current()) return;
        setError(message(e));
        setStatus('failed');
      },
    );
    const onEvent = (event: RulesEvent) => {
      if (!current()) return;
      if (event.type === 'rule') setRules((list) => [...list.filter((r) => r.id !== event.rule.id), event.rule]);
      else if (event.type === 'rule.removed') setRules((list) => list.filter((r) => r.id !== event.id));
      else if (event.type === 'resync') refresh();
    };
    const unsubscribe = store.subscribe?.(onEvent);
    return () => {
      generation.current++;
      unsubscribe?.();
    };
  }, [store, attempt, refresh]);

  useOnVisible(() => {
    if (status === 'ready') refresh();
  });

  /** Loads them again (after they failed to load). */
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const markSeen = useCallback(
    (id: string) => {
      setRules((list) => list.map((r) => (r.id === id && r.unseen > 0 ? { ...r, unseen: 0 } : r)));
      store.markSeen(id).catch((e: unknown) => setError(message(e)));
    },
    [store],
  );

  /** Shows `change` made to rule `id` at once, sends it, then shows the rule as kept (or as it was, if refused). */
  const optimistic = useCallback(
    (id: string, change: (rule: RuleRecord) => RuleRecord, send: () => Promise<RuleRecord>) => {
      let before: RuleRecord | undefined;
      setError(null);
      setRules((list) =>
        list.map((r) => {
          if (r.id !== id) return r;
          before = r;
          return change(r);
        }),
      );
      // Resolves whether it went through, for a caller that says so (a chat's rule card).
      return send().then(
        (kept) => {
          setRules((list) => list.map((r) => (r.id === id ? kept : r)));
          return true;
        },
        (e: unknown) => {
          const old = before;
          if (old) setRules((list) => list.map((r) => (r.id === id ? old : r)));
          setError(message(e));
          return false;
        },
      );
    },
    [],
  );

  /**
   * Makes a rule or task: shown at once as being set up, then as kept, or
   * taken away again if the store says no. Resolves to the kept record, or
   * the store's words for a refusal. The list is read again after, since a
   * new rule waiting for its YES replaces any other that waits (A-036).
   */
  const createRule = useCallback(
    (input: NewRule): Promise<{ rule: RuleRecord } | { error: string }> => {
      setError(null);
      const early = newRuleRecord(input);
      setRules((list) => [...list.filter((r) => r.id !== input.id), { ...early, statusNote: 'Setting it up…' }]);
      return store.createRule(input).then(
        (kept) => {
          setRules((list) => list.map((r) => (r.id === input.id ? kept : r)));
          refresh();
          return { rule: kept };
        },
        (e: unknown) => {
          setRules((list) => list.filter((r) => r.id !== input.id));
          return { error: message(e) };
        },
      );
    },
    [store, refresh],
  );

  const updateRule = useCallback(
    (id: string, change: RuleChange) => optimistic(id, (r) => applyChange(r, change), () => store.updateRule(id, change)),
    [store, optimistic],
  );

  /** Takes an action off a rule's "Always allowed". */
  const removeAllowed = useCallback(
    (id: string, allowedId: string) =>
      optimistic(id, (r) => ({ ...r, allowed: r.allowed.filter((a) => a.id !== allowedId) }), () => store.removeAllowed(id, allowedId)),
    [store, optimistic],
  );

  return { rules, templates, status, error, reload, refresh, markSeen, createRule, updateRule, removeAllowed };
}

const byNewest = (a: RuleRun, b: RuleRun) => b.firedAt.localeCompare(a.firedAt);

/** `list` with `runs` put in (replacing those with their ids), newest first. */
function merge(list: RuleRun[], runs: RuleRun[]): RuleRun[] {
  const ids = new Set(runs.map((r) => r.id));
  return [...list.filter((r) => !ids.has(r.id)), ...runs].sort(byNewest);
}

/**
 * One rule's runs, newest first, a page at a time (`loadMore` for older
 * ones), kept up to date as runs start, end and stop to ask: from the
 * store's events, or, for a store that sends none, by asking again every
 * few seconds while a run is going. `onSettled` is called when a run it saw
 * going has ended (the rule's count of new runs has changed).
 */
export function useRuleRuns(store: RulesStore, ruleId: string | null, { onSettled }: { onSettled?: () => void } = {}) {
  const [runs, setRuns] = useState<RuleRun[]>([]);
  const [next, setNext] = useState<string | undefined>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const settled = useRef(onSettled);
  settled.current = onSettled;

  /** The newest page again, put in with what's shown (older pages stay). */
  const refresh = useCallback(() => {
    if (!ruleId) return;
    const gen = generation.current;
    store.listRuns(ruleId).then(
      (page) => {
        if (gen === generation.current) setRuns((list) => merge(list, page.runs));
      },
      () => {
        // Kept as they are until the next try.
      },
    );
  }, [store, ruleId]);

  useEffect(() => {
    const gen = ++generation.current;
    const current = () => gen === generation.current;
    setRuns([]);
    setNext(undefined);
    setError(null);
    if (!ruleId) return;
    setStatus('loading');
    store.listRuns(ruleId).then(
      (page) => {
        if (!current()) return;
        // Runs heard of while loading are kept.
        setRuns((heard) => merge(page.runs, heard));
        setNext(page.next);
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
      if (event.type === 'resync') refresh();
      else if (event.type === 'run' && event.run.ruleId === ruleId) setRuns((list) => merge(list, [event.run]));
    });
    return () => {
      generation.current++;
      unsubscribe?.();
    };
  }, [store, ruleId, refresh]);

  useOnVisible(refresh);

  const going = runs.some((r) => r.status === 'running');

  // Without events, ask again while a run is going.
  useEffect(() => {
    if (!going || store.subscribe) return;
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, [going, store, refresh]);

  // A run that was going has ended.
  const wasGoing = useRef(false);
  useEffect(() => {
    if (wasGoing.current && !going) settled.current?.();
    wasGoing.current = going;
  }, [going]);

  const loadMore = useCallback(() => {
    if (!ruleId || !next || loadingMore) return;
    const gen = generation.current;
    setLoadingMore(true);
    store.listRuns(ruleId, { cursor: next }).then(
      (page) => {
        if (gen !== generation.current) return;
        setRuns((list) => merge(list, page.runs));
        setNext(page.next);
        setLoadingMore(false);
      },
      (e: unknown) => {
        if (gen !== generation.current) return;
        setError(message(e));
        setLoadingMore(false);
      },
    );
  }, [store, ruleId, next, loadingMore]);

  const markSeen = useCallback(
    (runId: string) => {
      if (!ruleId) return;
      setRuns((list) => list.map((r) => (r.id === runId ? { ...r, seen: true } : r)));
      store.markRunSeen(ruleId, runId).catch((e: unknown) => setError(message(e)));
    },
    [store, ruleId],
  );

  // "Run now" is out: the backend answers once the run is over (A-044), which can take seconds.
  const [pressed, setPressed] = useState(false);
  const runNow = useCallback(() => {
    if (!ruleId) return;
    setError(null);
    setPressed(true);
    store.runNow(ruleId).then(
      (run) => {
        setPressed(false);
        setRuns((list) => merge(list, [run]));
      },
      (e: unknown) => {
        setPressed(false);
        setError(message(e));
      },
    );
  }, [store, ruleId]);

  /** Answers what a waiting run asked. It shows as going on until the store answers. */
  const answer = useCallback(
    (runId: string, reply: RequestAnswer) => {
      const run = runs.find((r) => r.id === runId);
      if (!ruleId || !run?.request) return;
      setError(null);
      setRuns((list) => list.map((r) => (r.id === runId ? { ...r, status: 'running', seen: true } : r)));
      store.answerRequest(ruleId, runId, run.request.id, reply).then(
        (kept) => setRuns((list) => merge(list, [kept])),
        (e: unknown) => {
          setRuns((list) => list.map((r) => (r.id === runId ? run : r)));
          setError(message(e));
        },
      );
    },
    [store, ruleId, runs],
  );

  return {
    runs,
    status,
    error,
    hasMore: next !== undefined,
    loadingMore,
    loadMore,
    markSeen,
    runNow,
    answer,
    running: going || pressed,
  };
}
