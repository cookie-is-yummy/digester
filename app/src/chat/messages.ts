import type { ResponseBlock, ResponseFeedback } from '../components/chat/types';
import { browserStorage, type KeyValueStorage } from '../storage';
import type { ChatTurn } from './useChat';

/*
 * A chat's turns, kept so the chat can be opened again: each prompt and the
 * answer it got, once the answer has finished (or stopped, or failed), and
 * how the person rated it. A store answers for one place they're kept:
 *
 * - On this device: createLocalChatMessagesStore, in localStorage for now
 *   (the desktop app's own database later), as the workspace store is.
 * - The backend: createHttpChatMessagesStore, below.
 *
 * Draft, as the chat protocol is (protocol.ts): chats are on the list of
 * contract changes in docs/11-app-mvp.md and are not in
 * docs/03-data-contract.md yet. These shapes follow the contract once it's
 * written. Only what the person wrote and what the assistant answered is
 * kept: never the text of any message from someone else.
 */

/** One turn as kept: plain JSON, the same in local storage and on the wire. */
export type StoredTurn = {
  /** Made by the app; the same turn saved again (a new rating) replaces it. */
  id: string;
  prompt: string;
  /** The answer: paragraphs, status lines, media (components/chat/types.ts). */
  blocks: ResponseBlock[];
  status: 'done' | 'stopped' | 'error';
  error?: string;
  /** The answer's id from the backend, which feedback names it by. */
  responseId?: string;
  feedback?: ResponseFeedback | null;
  /** When the prompt was sent (ISO 8601): turns are kept in this order. */
  at: string;
};

export type ChatMessagesStore = {
  /** A chat's turns, oldest first; none for a chat with nothing kept. */
  load: (chatId: string) => Promise<StoredTurn[]>;
  /** Keeps a finished turn, or replaces the one with its id. */
  save: (chatId: string, turn: StoredTurn) => Promise<void>;
  /** Forgets chats' turns, when the chats are deleted. */
  remove: (chatIds: readonly string[]) => Promise<void>;
};

const SETTLED = new Set<StoredTurn['status']>(['done', 'stopped', 'error']);

/** A turn to keep, once its answer has finished; null while it's still arriving. */
export function toStoredTurn(turn: ChatTurn): StoredTurn | null {
  if (!SETTLED.has(turn.status as StoredTurn['status'])) return null;
  return {
    id: turn.id,
    prompt: turn.prompt,
    blocks: turn.blocks,
    status: turn.status as StoredTurn['status'],
    ...(turn.error !== undefined ? { error: turn.error } : {}),
    ...(turn.responseId !== undefined ? { responseId: turn.responseId } : {}),
    ...(turn.feedback !== undefined ? { feedback: turn.feedback } : {}),
    at: turn.sentAt ?? new Date().toISOString(),
  };
}

/** A kept turn, as the chat shows it. */
export function fromStoredTurn(turn: StoredTurn): ChatTurn {
  return { ...turn, sentAt: turn.at };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Kept turns from JSON (a store's answer, local storage), oldest first; one that isn't a turn is left out. */
export function readStoredTurns(raw: unknown): StoredTurn[] {
  const list = isObject(raw) && Array.isArray(raw.turns) ? raw.turns : Array.isArray(raw) ? raw : [];
  return list
    .filter(
      (t): t is StoredTurn =>
        isObject(t) &&
        typeof t.id === 'string' &&
        typeof t.prompt === 'string' &&
        Array.isArray(t.blocks) &&
        typeof t.status === 'string' &&
        SETTLED.has(t.status as StoredTurn['status']) &&
        typeof t.at === 'string',
    )
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Every chat's turns, by chat id. */
type Kept = Record<string, StoredTurn[]>;

/** Keeps chats' turns in this browser, under `key`. */
export function createLocalChatMessagesStore({
  key = 'sd.messages.v1',
  seed = {},
  storage = browserStorage(),
}: {
  key?: string;
  seed?: Kept;
  /** Where it's kept under `key`: this browser's localStorage unless given (storage.ts). */
  storage?: KeyValueStorage | null;
} = {}): ChatMessagesStore {
  // Kept here too, so it works for the session where storage is missing or refuses.
  let memory: Kept | null = null;
  const read = (): Kept => {
    try {
      const stored = storage?.getItem(key) ?? null;
      if (stored !== null) {
        const raw: unknown = JSON.parse(stored);
        if (isObject(raw)) return Object.fromEntries(Object.entries(raw).map(([id, turns]) => [id, readStoredTurns(turns)]));
      }
    } catch {
      // Unreadable or unavailable: what's in memory, or the seed.
    }
    return memory ?? seed;
  };
  const write = (kept: Kept) => {
    memory = kept;
    try {
      storage?.setItem(key, JSON.stringify(kept));
    } catch {
      // Not kept past this session.
    }
  };
  return {
    load: async (chatId) => read()[chatId] ?? [],
    save: async (chatId, turn) => {
      const kept = read();
      const turns = (kept[chatId] ?? []).filter((t) => t.id !== turn.id);
      write({ ...kept, [chatId]: [...turns, turn].sort((a, b) => a.at.localeCompare(b.at)) });
    },
    remove: async (chatIds) => {
      const kept = { ...read() };
      for (const id of chatIds) delete kept[id];
      write(kept);
    },
  };
}

/**
 * Keeps chats' turns on the backend:
 *
 * - `GET {url}/chats/{chatId}/turns` answers `{ "turns": [StoredTurn, …] }` (404: none).
 * - `PUT {url}/chats/{chatId}/turns/{turnId}` keeps one (a StoredTurn as JSON). The
 *   same turn sent again replaces it, so a backend that keeps turns itself
 *   as it answers can take it as a no-op.
 * - `DELETE {url}/chats/{chatId}/turns` forgets a deleted chat's turns.
 */
export function createHttpChatMessagesStore({ url, headers }: { url: string; headers?: Record<string, string> }): ChatMessagesStore {
  const base = url.replace(/\/+$/, '');
  const turns = (chatId: string) => `${base}/chats/${encodeURIComponent(chatId)}/turns`;
  const check = (res: Response) => {
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
  };
  return {
    load: async (chatId) => {
      const res = await fetch(turns(chatId), { headers: { Accept: 'application/json', ...headers } });
      if (res.status === 404) return [];
      check(res);
      return readStoredTurns(await res.json());
    },
    save: async (chatId, turn) => {
      check(
        await fetch(`${turns(chatId)}/${encodeURIComponent(turn.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(turn),
        }),
      );
    },
    remove: async (chatIds) => {
      for (const chatId of chatIds) {
        const res = await fetch(turns(chatId), { method: 'DELETE', headers });
        if (res.status !== 404) check(res);
      }
    },
  };
}
