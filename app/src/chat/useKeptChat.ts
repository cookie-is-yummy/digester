import { useCallback, useEffect, useRef, useState } from 'react';
import { fromRunningTurn, fromStoredTurn, toStoredTurn, type ChatMessagesStore, type KeptChat } from './messages';
import type { Chat, ChatTurn } from './useChat';

/** How often a chat is read again while the backend is still answering in it, and for how long at most. */
const REREAD_MS = 2500;
const REREAD_FOR_MS = 5 * 60_000;

const markOf = (chatId: string, t: { status: string; feedback?: unknown; responseId?: string }) => JSON.stringify([chatId, t.status, t.feedback ?? null, t.responseId ?? null]);

/** The kept turns and those still being answered, as the chat draws them. */
const turnsOf = (kept: KeptChat): ChatTurn[] => [...kept.turns.map(fromStoredTurn), ...kept.running.map(fromRunningTurn)];

/**
 * Keeps a chat's turns in `store` as they finish (and again when one is
 * rated), and opens a kept chat with its turns. `openChat` resolves once
 * they're shown; if they can't be loaded, the chat opens empty and `error`
 * says why. `loading` is true while the chat open now is still being read.
 *
 * With a store whose turns the backend answers (`loadKept`), the open chat is
 * read again every few seconds while that's useful (docs/12-app-backend.md ›
 * Chat): while a turn is still being answered there, and after a turn here
 * stopped or failed, until the backend's finished answer has taken its place.
 */
export function useKeptChat(chat: Chat, store: ChatMessagesStore) {
  /** What was last kept of each turn, so a turn is sent again only when it changes. */
  const kept = useRef(new Map<string, string>());
  const [error, setError] = useState<string | null>(null);
  const { chatId, turns, refresh, open } = chat;

  // Turns stopped or failed here, whose answers the backend may still finish: read again until they're replaced.
  const [awaiting, setAwaiting] = useState<{ chatId: string; ids: string[]; since: number } | null>(null);

  useEffect(() => {
    if (!chatId) return;
    for (const turn of turns) {
      const stored = toStoredTurn(turn);
      if (!stored) continue;
      const mark = markOf(chatId, stored);
      if (kept.current.get(turn.id) === mark) continue;
      kept.current.set(turn.id, mark);
      store.save(chatId, stored).then(
        () => {
          setError(null);
          if (store.loadKept && (stored.status === 'stopped' || stored.status === 'error')) {
            setAwaiting((a) => ({
              chatId,
              ids: a?.chatId === chatId ? [...new Set([...a.ids, stored.id])] : [stored.id],
              since: Date.now(),
            }));
          }
        },
        (e: unknown) => {
          kept.current.delete(turn.id); // sent again with the next change
          setError(e instanceof Error ? e.message : String(e));
        },
      );
    }
  }, [chatId, turns, store]);

  // The chat as it is now, so turns that arrive late don't land on another chat or over a new prompt.
  const now = useRef({ chatId, count: turns.length });
  now.current = { chatId, count: turns.length };

  /** Shows what the store says now, marking it kept so it isn't sent back. */
  const show = useCallback(
    (id: string, got: KeptChat) => {
      for (const t of got.turns) kept.current.set(t.id, markOf(id, t));
      refresh(id, turnsOf(got));
    },
    [refresh],
  );

  /** The chat being opened, until its turns are shown (so the page waits for them rather than showing the empty New page). */
  const [opening, setOpening] = useState<string | null>(null);
  const openChat = useCallback(
    async (id: string) => {
      open(id); // at once, so nothing sent meanwhile goes to the chat before
      setOpening(id);
      setAwaiting(null);
      try {
        const got = store.loadKept ? await store.loadKept(id) : { turns: await store.load(id), running: [] };
        if (now.current.chatId !== id || now.current.count > 0) return; // moved on, or already sent something here
        for (const t of got.turns) kept.current.set(t.id, markOf(id, t));
        open(id, turnsOf(got));
        if (got.running.length) setAwaiting({ chatId: id, ids: [], since: Date.now() });
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setOpening((o) => (o === id ? null : o));
      }
    },
    [open, store],
  );

  // Read the open chat again while its answers are still to come.
  const onServer = turns.some((t) => t.onServer);
  useEffect(() => {
    const loadKept = store.loadKept;
    if (!loadKept || !chatId || !awaiting || awaiting.chatId !== chatId) return;
    let cancelled = false;
    const id = window.setInterval(() => {
      if (Date.now() - awaiting.since > REREAD_FOR_MS) {
        setAwaiting(null);
        return;
      }
      loadKept(chatId).then(
        (got) => {
          if (cancelled || now.current.chatId !== chatId) return;
          const replaced = awaiting.ids.every((x) => !got.turns.some((t) => t.id === x));
          if (replaced || got.running.length || onServer) show(chatId, got);
          if (replaced && !got.running.length) setAwaiting(null);
        },
        () => undefined, // tried again on the next tick
      );
    }, REREAD_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [store, chatId, awaiting, onServer, show]);

  // Another chat (or none) opened meanwhile: this one isn't being opened any more.
  const loading = opening !== null && opening === chatId;

  return { openChat, error, loading };
}
