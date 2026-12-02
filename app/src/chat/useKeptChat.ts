import { useCallback, useEffect, useRef, useState } from 'react';
import { fromStoredTurn, toStoredTurn, type ChatMessagesStore } from './messages';
import type { Chat } from './useChat';

/**
 * Keeps a chat's turns in `store` as they finish (and again when one is
 * rated), and opens a kept chat with its turns. `openChat` resolves once
 * they're shown; if they can't be loaded, the chat opens empty and `error`
 * says why.
 */
export function useKeptChat(chat: Chat, store: ChatMessagesStore) {
  /** What was last kept of each turn, so a turn is sent again only when it changes. */
  const kept = useRef(new Map<string, string>());
  const [error, setError] = useState<string | null>(null);
  const { chatId, turns } = chat;

  useEffect(() => {
    if (!chatId) return;
    for (const turn of turns) {
      const stored = toStoredTurn(turn);
      if (!stored) continue;
      const mark = JSON.stringify([chatId, stored.status, stored.feedback ?? null, stored.responseId ?? null]);
      if (kept.current.get(turn.id) === mark) continue;
      kept.current.set(turn.id, mark);
      store.save(chatId, stored).then(
        () => setError(null),
        (e: unknown) => {
          kept.current.delete(turn.id); // sent again with the next change
          setError(e instanceof Error ? e.message : String(e));
        },
      );
    }
  }, [chatId, turns, store]);

  const { open } = chat;
  // The chat as it is now, so turns that arrive late don't land on another chat or over a new prompt.
  const now = useRef({ chatId, count: turns.length });
  now.current = { chatId, count: turns.length };
  const openChat = useCallback(
    async (id: string) => {
      open(id); // at once, so nothing sent meanwhile goes to the chat before
      try {
        const loaded = await store.load(id);
        if (now.current.chatId !== id || now.current.count > 0) return; // moved on, or already sent something here
        for (const t of loaded) kept.current.set(t.id, JSON.stringify([id, t.status, t.feedback ?? null, t.responseId ?? null]));
        open(id, loaded.map(fromStoredTurn));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [open, store],
  );

  return { openChat, error };
}
