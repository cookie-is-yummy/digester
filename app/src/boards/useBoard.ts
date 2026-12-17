import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyOps, invertOps, newBoardId } from './changes';
import type { BoardActor, BoardDoc, BoardOp, BoardStore } from './types';

/*
 * One board from a store, and what can be done to it. Like the other
 * hooks: each change shows at once and is kept in the background, in
 * order. Changes can be undone and redone. A gesture (a drag, a resize)
 * shows as it goes and is kept, and undone, as one change when it ends.
 */

type Step = { ops: BoardOp[]; inverse: BoardOp[] };

export type BoardGesture = {
  /** Shows the board with `ops`, made from where it was when the gesture began. */
  update: (ops: BoardOp[]) => void;
  /** Keeps `ops` (from where it began) as one change. */
  commit: (ops: BoardOp[]) => void;
  /** Puts it back as it was. */
  cancel: () => void;
};

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export function useBoard(store: BoardStore, id: string | null) {
  const [doc, setDocState] = useState<BoardDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The last save to the server that failed, in its words, until one works (a store that saves: server.ts). */
  const [saveError, setSaveError] = useState<string | null>(null);
  const [history, setHistory] = useState({ undo: 0, redo: 0 });
  const current = useRef<BoardDoc | null>(null);
  const undoStack = useRef<Step[]>([]);
  const redoStack = useRef<Step[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const setDoc = (next: BoardDoc | null) => {
    current.current = next;
    setDocState(next);
  };
  const counts = () => setHistory({ undo: undoStack.current.length, redo: redoStack.current.length });

  useEffect(() => {
    if (!id) return;
    let live = true;
    setDoc(null);
    undoStack.current = [];
    redoStack.current = [];
    counts();
    store.load(id).then(
      (d) => live && setDoc(d),
      (e: unknown) => live && setError(message(e)),
    );
    // Saves of this board: one that failed is shown until the next works.
    setSaveError(null);
    const stop = store.saves?.((s) => s.boardId === id && setSaveError(s.ok ? null : s.error));
    return () => {
      live = false;
      stop?.();
      // Left: what isn't saved yet goes now.
      void store.flush?.(id);
    };
  }, [store, id]);

  const save = useCallback(
    (ops: BoardOp[], at: string, by: BoardActor = 'user') => {
      if (!id) return;
      const change = { changeId: newBoardId('bch'), boardId: id, by, at, ops };
      queue.current = queue.current.then(() => store.apply(change)).catch((e: unknown) => setError(message(e)));
    },
    [store, id],
  );

  /** Makes a change (from the board as it is now), and keeps it. An agent's proposal the person accepted is kept as the agent's. */
  const commit = useCallback(
    (ops: BoardOp[], from?: BoardDoc, by: BoardActor = 'user') => {
      const before = from ?? current.current;
      if (!before || !ops.length) return;
      const at = new Date().toISOString();
      const inverse = invertOps(before, ops);
      setDoc(applyOps(before, ops, at));
      undoStack.current.push({ ops, inverse });
      if (undoStack.current.length > 200) undoStack.current.shift();
      redoStack.current = [];
      counts();
      save(ops, at, by);
    },
    [save],
  );

  const begin = useCallback((): BoardGesture => {
    const base = current.current;
    return {
      update: (ops) => base && setDoc(applyOps(base, ops)),
      commit: (ops) => (base ? commit(ops, base) : undefined),
      cancel: () => base && setDoc(base),
    };
  }, [commit]);

  const step = useCallback(
    (from: { current: Step[] }, to: { current: Step[] }, backwards: boolean) => {
      const s = from.current.pop();
      const before = current.current;
      if (!s || !before) return;
      const ops = backwards ? s.inverse : s.ops;
      const at = new Date().toISOString();
      setDoc(applyOps(before, ops, at));
      to.current.push(s);
      counts();
      save(ops, at);
    },
    [save],
  );

  const undo = useCallback(() => step(undoStack, redoStack, true), [step]);
  const redo = useCallback(() => step(redoStack, undoStack, false), [step]);

  return useMemo(
    () => ({
      doc,
      error,
      saveError,
      clearError: () => setError(null),
      /** The board as it is right now (also mid-gesture), for handlers. */
      read: () => current.current,
      commit: (ops: BoardOp[], by?: BoardActor) => commit(ops, undefined, by),
      begin,
      undo,
      redo,
      canUndo: history.undo > 0,
      canRedo: history.redo > 0,
    }),
    [doc, error, commit, begin, undo, redo, history],
  );
}

export type BoardController = ReturnType<typeof useBoard>;
