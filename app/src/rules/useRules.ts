import { useCallback, useEffect, useRef, useState } from 'react';
import type { RuleRecord, RuleTemplate, RulesEvent, RulesStore } from './types';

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
      else setRules((list) => list.filter((r) => r.id !== event.id));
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

  return { rules, templates, status, error, reload, markSeen };
}
