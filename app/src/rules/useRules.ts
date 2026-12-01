import { useCallback, useEffect, useRef, useState } from 'react';
import { applyChange } from './stores';
import type { RuleChange, RuleRecord, RuleRun, RuleTemplate, RulesEvent, RulesStore } from './types';

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/**
 * The person's rules and the templates, from a store. Rules changed
 * elsewhere (a run that wrote new entries) come in as the store hears of
 * them. `markSeen` clears a rule's new entries at once and tells the store.
 */
export function useRules(store: RulesStore) {
  const [rules, setRules] = useState<RuleRecord[]>([]);
  const [templates, setTemplates] = useState<RuleTemplate[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Bumped when the store changes (or loading starts again), so answers from before are dropped. */
  const generation = useRef(0);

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
    };
    const unsubscribe = store.subscribe?.(onEvent);
    return () => {
      generation.current++;
      unsubscribe?.();
    };
  }, [store, attempt]);

  /** Loads them again (after they failed to load). */
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const markSeen = useCallback(
    (id: string) => {
      setRules((list) => list.map((r) => (r.id === id && r.unseen > 0 ? { ...r, unseen: 0 } : r)));
      store.markSeen(id).catch((e: unknown) => setError(message(e)));
    },
    [store],
  );

  /** Changes a rule at once, and puts it back as it was if the store says no. */
  const updateRule = useCallback(
    (id: string, change: RuleChange) => {
      let before: RuleRecord | undefined;
      setRules((list) =>
        list.map((r) => {
          if (r.id !== id) return r;
          before = r;
          return applyChange(r, change);
        }),
      );
      store.updateRule(id, change).then(
        (kept) => setRules((list) => list.map((r) => (r.id === id ? kept : r))),
        (e: unknown) => {
          if (before) {
            const old = before;
            setRules((list) => list.map((r) => (r.id === id ? old : r)));
          }
          setError(message(e));
        },
      );
    },
    [store],
  );

  return { rules, templates, status, error, reload, markSeen, updateRule };
}

/**
 * One rule's runs, newest first, kept up to date as runs start and end.
 * `runNow` starts one; `markSeen` opens one (its blue dot goes at once).
 */
export function useRuleRuns(store: RulesStore, ruleId: string | null) {
  const [runs, setRuns] = useState<RuleRun[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    const gen = ++generation.current;
    const current = () => gen === generation.current;
    setRuns([]);
    setError(null);
    if (!ruleId) return;
    setStatus('loading');
    store.listRuns(ruleId).then(
      (list) => {
        if (!current()) return;
        // Runs heard of while loading are kept.
        setRuns((heard) => [...heard, ...list.filter((r) => !heard.some((h) => h.id === r.id))].sort((a, b) => b.firedAt.localeCompare(a.firedAt)));
        setStatus('ready');
      },
      (e: unknown) => {
        if (!current()) return;
        setError(message(e));
        setStatus('failed');
      },
    );
    const unsubscribe = store.subscribe?.((event) => {
      if (!current() || event.type !== 'run' || event.run.ruleId !== ruleId) return;
      const run = event.run;
      setRuns((list) => [run, ...list.filter((r) => r.id !== run.id)].sort((a, b) => b.firedAt.localeCompare(a.firedAt)));
    });
    return () => {
      generation.current++;
      unsubscribe?.();
    };
  }, [store, ruleId]);

  const markSeen = useCallback(
    (runId: string) => {
      if (!ruleId) return;
      setRuns((list) => list.map((r) => (r.id === runId ? { ...r, seen: true } : r)));
      store.markRunSeen(ruleId, runId).catch((e: unknown) => setError(message(e)));
    },
    [store, ruleId],
  );

  const runNow = useCallback(() => {
    if (!ruleId) return;
    setError(null);
    store.runNow(ruleId).then(
      (run) => setRuns((list) => [run, ...list.filter((r) => r.id !== run.id)]),
      (e: unknown) => setError(message(e)),
    );
  }, [store, ruleId]);

  return { runs, status, error, markSeen, runNow, running: runs.some((r) => r.status === 'running') };
}
