import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyChange, newId } from './changes';
import type { ContextItem, SessionKind, WorkspaceChange, WorkspaceChangeBody, WorkspaceSnapshot, WorkspaceStore } from './types';

export type WorkspaceState = {
  /** Projects and chats as the person sees them: what the store has, with their changes on top. Null until loaded. */
  snapshot: WorkspaceSnapshot | null;
  status: 'loading' | 'ready' | 'failed';
  /** Why loading or the last change failed, to show; cleared by the next change that's kept. */
  error: string | null;
  /** Changes made but not yet kept. */
  saving: number;
};

/** Changes still to be confirmed, shown over the confirmed snapshot. One that no longer applies is left out. */
function withPending(snapshot: WorkspaceSnapshot, pending: readonly WorkspaceChange[]): WorkspaceSnapshot {
  return pending.reduce((current, change) => {
    try {
      return applyChange(current, change);
    } catch {
      return current;
    }
  }, snapshot);
}

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/**
 * The person's projects and chats from a store, and what they can do to
 * them. Each change shows at once and is sent to the store in the
 * background, one at a time in the order made; if the store turns one down,
 * it's taken back and `error` says why. Ids for new projects and chats are
 * made here and returned, so the new one can be selected straight away.
 */
export function useWorkspace(store: WorkspaceStore) {
  const [confirmed, setConfirmed] = useState<WorkspaceSnapshot | null>(null);
  const [pending, setPending] = useState<readonly WorkspaceChange[]>([]);
  const [status, setStatus] = useState<WorkspaceState['status']>('loading');
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let live = true;
    setStatus('loading');
    store.load().then(
      (snapshot) => {
        if (!live) return;
        setConfirmed(snapshot);
        setStatus('ready');
      },
      (e: unknown) => {
        if (!live) return;
        setError(message(e));
        setStatus('failed');
      },
    );
    const unsubscribe = store.subscribe?.((snapshot) => live && setConfirmed(snapshot));
    return () => {
      live = false;
      unsubscribe?.();
    };
  }, [store]);

  const change = useCallback(
    (body: WorkspaceChangeBody) => {
      const made = { ...body, changeId: newId('change'), at: new Date().toISOString() } as WorkspaceChange;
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

  const actions = useMemo(
    () => ({
      createProject: (name: string, options: { description?: string; instructions?: string; parentId?: string | null; pinned?: boolean } = {}) => {
        const id = newId('project');
        change({ type: 'project.create', project: { id, name, ...options } });
        return id;
      },
      renameProject: (id: string, name: string) => change({ type: 'project.rename', id, name }),
      describeProject: (id: string, description: string) => change({ type: 'project.describe', id, description }),
      pinProject: (id: string, pinned: boolean) => change({ type: 'project.pin', id, pinned }),
      /** The person's order for these projects (the pinned ones, dragged in the sidebar). */
      reorderProjects: (ids: string[]) => change({ type: 'project.reorder', ids }),
      archiveProject: (id: string, archived: boolean) => change({ type: 'project.archive', id, archived }),
      instructProject: (id: string, instructions: string) => change({ type: 'project.instruct', id, instructions }),
      setAccountMemory: (id: string, on: boolean) => change({ type: 'project.accountMemory', id, on }),
      /** Adds to a project's context (ids made by the caller: see contextItemsFrom). */
      addContext: (projectId: string, items: Omit<ContextItem, 'projectId' | 'createdAt'>[]) => change({ type: 'context.add', projectId, items }),
      removeContext: (projectId: string, ids: string[]) => change({ type: 'context.remove', projectId, ids }),
      moveProject: (id: string, parentId: string | null) => change({ type: 'project.move', id, parentId }),
      deleteProject: (id: string, chats: 'keep' | 'delete' = 'keep') => change({ type: 'project.delete', id, chats }),
      createChat: (title: string, projectId: string | null = null, kind: SessionKind = 'chat') => {
        const id = newId(kind === 'scroll' ? 'scroll' : kind === 'board' ? 'brd' : 'chat');
        change({ type: 'chat.create', chat: { id, title, projectId, kind } });
        return id;
      },
      renameChat: (id: string, title: string) => change({ type: 'chat.rename', id, title }),
      moveChat: (id: string, projectId: string | null) => change({ type: 'chat.move', id, projectId }),
      deleteChat: (id: string) => change({ type: 'chat.delete', id }),
    }),
    [change],
  );

  const snapshot = useMemo(() => (confirmed ? withPending(confirmed, pending) : null), [confirmed, pending]);
  const state: WorkspaceState = { snapshot, status, error, saving: pending.length };
  return { ...state, ...actions };
}
