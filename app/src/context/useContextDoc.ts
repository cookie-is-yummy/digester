import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyContextChange, newContextId } from './changes';
import type { ContextChange, ContextChangeBody, ContextLine, ContextSettings, ContextSnapshot, ContextStore, LineSectionKey } from './types';

/*
 * The personal context from a store, and what the person can do to it.
 * Like useWorkspace: each change shows at once and is sent in the
 * background, in the order made; one the store turns down is taken back,
 * and `error` says why. Ids for new lines are made here.
 */

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function withPending(snapshot: ContextSnapshot, pending: readonly ContextChange[]): ContextSnapshot {
  return pending.reduce((current, change) => {
    try {
      return applyContextChange(current, change).snapshot;
    } catch {
      return current;
    }
  }, snapshot);
}

export function useContextDoc(store: ContextStore) {
  const [confirmed, setConfirmed] = useState<ContextSnapshot | null>(null);
  const [pending, setPending] = useState<readonly ContextChange[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let live = true;
    store.load().then(
      (s) => {
        if (!live) return;
        setConfirmed(s);
        setStatus('ready');
      },
      (e: unknown) => {
        if (!live) return;
        setError(message(e));
        setStatus('failed');
      },
    );
    const stop = store.subscribe?.((s) => live && setConfirmed(s));
    return () => {
      live = false;
      stop?.();
    };
  }, [store]);

  /** Changes made together: kept or refused whole. */
  const change = useCallback(
    (changes: ContextChangeBody[]) => {
      if (changes.length === 0) return;
      const made: ContextChange = { changeId: newContextId('change'), at: new Date().toISOString(), changes };
      setPending((list) => [...list, made]);
      const drop = () => setPending((list) => list.filter((c) => c.changeId !== made.changeId));
      queue.current = queue.current.then(() =>
        store.apply(made).then(
          (after) => {
            setConfirmed((before) => after ?? (before && withPending(before, [made])));
            drop();
            setError(null);
          },
          (e: unknown) => {
            drop();
            setError(message(e));
          },
        ),
      );
    },
    [store],
  );

  /** Puts a backup back; the snapshot comes from the store. */
  const restore = useCallback(
    async (backupId: string) => {
      try {
        setConfirmed(await store.restore(backupId));
        setError(null);
      } catch (e) {
        setError(message(e));
      }
    },
    [store],
  );

  const actions = useMemo(
    () => ({
      /** Several at once (an editor's save). */
      change,
      addLine: (section: LineSectionKey, text: string, position: string, projectId: string | null) => {
        const id = newContextId('ctu');
        change([{ type: 'line.add', line: { id, section, text, position, projectId } }]);
        return id;
      },
      editLine: (id: string, text: string) => change([{ type: 'line.edit', id, text, newId: newContextId('ctu') }]),
      confirmLine: (id: string) => change([{ type: 'line.confirm', id, newId: newContextId('ctu') }]),
      moveLine: (id: string, position: string, section?: LineSectionKey) => change([{ type: 'line.move', id, position, ...(section ? { section } : {}) }]),
      setLineProject: (id: string, projectId: string | null) => change([{ type: 'line.project', id, projectId }]),
      /** Removes lines, and (optionally) adds a never-mention entry for the first: "Don't bring this back". */
      removeLines: (ids: string[], neverMention?: string) => {
        const entryId = neverMention ? newContextId('nvm') : null;
        change([...ids.map((id): ContextChangeBody => ({ type: 'line.remove', id })), ...(entryId && neverMention ? [{ type: 'never.add', entry: { id: entryId, text: neverMention } } as const] : [])]);
        return entryId;
      },
      /** Undo: the lines as they were, and any never-mention entry added with them taken back. */
      restoreLines: (lines: ContextLine[], neverMentionId?: string | null) =>
        change([...lines.map((line): ContextChangeBody => ({ type: 'line.restore', line })), ...(neverMentionId ? [{ type: 'never.remove', id: neverMentionId } as const] : [])]),
      setUserInput: (markdown: string) => change([{ type: 'input.set', markdown }]),
      addNeverMention: (text: string) => change([{ type: 'never.add', entry: { id: newContextId('nvm'), text } }]),
      removeNeverMention: (id: string) => change([{ type: 'never.remove', id }]),
      acceptSuggestion: (id: string) => change([{ type: 'suggestion.accept', id }]),
      dismissSuggestion: (id: string) => change([{ type: 'suggestion.dismiss', id }]),
      /** New settings; `eraseHistory` also erases the history kept so far (turning history off). */
      setSettings: (settings: ContextSettings, eraseHistory = false) => change([{ type: 'settings.set', settings }, ...(eraseHistory ? [{ type: 'history.clear' } as const] : [])]),
      markSeen: () => change([{ type: 'seen' }]),
      restore,
    }),
    [change, restore],
  );

  const snapshot = useMemo(() => (confirmed ? withPending(confirmed, pending) : null), [confirmed, pending]);
  return { snapshot, status, error, saving: pending.length, ...actions };
}

export type ContextDoc = ReturnType<typeof useContextDoc>;
