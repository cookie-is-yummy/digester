import { useEffect, useState } from 'react';
import type { ChatMessagesStore } from '../chat/messages';
import { turnsText } from './entries';

/**
 * Chats' kept turns as text, for the search to look in (by chat id). Loaded
 * from wherever the turns are kept (chat/messages.ts: this device, or the
 * backend) each time the search opens, so what's been said since is found;
 * a chat whose turns can't be loaded is searched by its title alone.
 *
 * A backend with a search of its own could answer this instead, one call
 * for the lot; the search itself (match.ts) doesn't change.
 */
export function useChatTexts(store: ChatMessagesStore, chatIds: readonly string[], open: boolean): ReadonlyMap<string, string> {
  const [texts, setTexts] = useState<ReadonlyMap<string, string>>(new Map());
  const key = chatIds.join('\n');
  useEffect(() => {
    if (!open || !key) return;
    let live = true;
    void Promise.all(
      key.split('\n').map(async (id) => {
        try {
          const turns = await store.load(id);
          return turns.length ? ([id, turnsText(turns)] as const) : null;
        } catch {
          return null;
        }
      }),
    ).then((found) => {
      if (live) setTexts(new Map(found.filter((f): f is readonly [string, string] => f !== null)));
    });
    return () => {
      live = false;
    };
  }, [store, key, open]);
  return texts;
}
