import { browserStorage, type KeyValueStorage } from '../storage';
import { applyChange, EMPTY_WORKSPACE, toSnapshot } from './changes';
import type { WorkspaceSnapshot, WorkspaceStore } from './types';

/*
 * Where projects and chats are kept. Both stores answer the same
 * WorkspaceStore, so the app doesn't change when the place does:
 *
 * - On this device: createLocalWorkspaceStore, in localStorage for now. The
 *   desktop app's own database (and IndexedDB, if a browser build needs more
 *   room) can answer the same way when they come.
 * - The backend: createHttpWorkspaceStore, below.
 */

/** Keeps projects and chats in this browser, under `key`. */
export function createLocalWorkspaceStore({
  key = 'sd.workspace.v1',
  seed = EMPTY_WORKSPACE,
  delayMs = 0,
  storage = browserStorage(),
}: {
  key?: string;
  /** Where it's kept under `key`: this browser's localStorage unless given (storage.ts). */
  storage?: KeyValueStorage | null;
  /** What a device that has nothing kept yet starts with. */
  seed?: WorkspaceSnapshot;
  /** A pause before each answer, to try the app as it would be with a slower store. */
  delayMs?: number;
} = {}): WorkspaceStore {
  // Kept here too, so it works for the session where storage is missing or refuses.
  let memory: WorkspaceSnapshot | null = null;

  const read = (): WorkspaceSnapshot => {
    try {
      const stored = storage?.getItem(key) ?? null;
      if (stored !== null) return toSnapshot(JSON.parse(stored));
    } catch {
      // Unreadable or unavailable: what's in memory, or the seed.
    }
    return memory ?? seed;
  };

  const write = (snapshot: WorkspaceSnapshot) => {
    memory = snapshot;
    try {
      storage?.setItem(key, JSON.stringify(snapshot));
    } catch {
      // Not kept past this session.
    }
  };

  const later = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      const run = () => {
        try {
          resolve(value());
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      };
      if (delayMs > 0) setTimeout(run, delayMs);
      else queueMicrotask(run);
    });

  return {
    load: () => later(read),
    apply: (change) =>
      later(() => {
        const next = applyChange(read(), change);
        write(next);
        return next;
      }),
    // Another tab or window of the app changed them.
    subscribe: (onChange) => {
      if (typeof window === 'undefined' || storage !== browserStorage()) return () => {};
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) onChange(read());
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    },
  };
}

/**
 * Keeps projects and chats on the backend:
 *
 * - `GET {url}` answers with the snapshot: `{ "projects": [...], "chats": [...] }`.
 * - `POST {url}/changes` sends one change (a WorkspaceChange) as JSON. Any
 *   2xx counts as kept; a body, if any, is the snapshot after it. A 4xx
 *   with `{ "error": "..." }` is a change that can't be made, and its reason
 *   is shown. The same `changeId` sent twice should be made once.
 *
 * Optionally, `{url}/events` (server-sent events) sends the snapshot again
 * whenever it changes elsewhere, as `data: {...}` lines, when `live` is on.
 */
export function createHttpWorkspaceStore({ url, headers, live = false }: { url: string; headers?: Record<string, string>; live?: boolean }): WorkspaceStore {
  const base = url.replace(/\/+$/, '');

  const reason = async (res: Response): Promise<string> => {
    try {
      const body: unknown = await res.json();
      if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') return body.error;
    } catch {
      // No reason given.
    }
    return `The server answered ${res.status}.`;
  };

  return {
    load: async () => {
      const res = await fetch(base, { headers: { Accept: 'application/json', ...headers } });
      if (!res.ok) throw new Error(await reason(res));
      return toSnapshot(await res.json());
    },
    apply: async (change) => {
      const res = await fetch(`${base}/changes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
        body: JSON.stringify(change),
      });
      if (!res.ok) throw new Error(await reason(res));
      const text = await res.text();
      return text.trim() ? toSnapshot(JSON.parse(text)) : undefined;
    },
    subscribe: live
      ? (onChange) => {
          const source = new EventSource(`${base}/events`);
          source.onmessage = (e: MessageEvent<string>) => {
            try {
              onChange(toSnapshot(JSON.parse(e.data)));
            } catch {
              // Not a snapshot: ignored.
            }
          };
          return () => source.close();
        }
      : undefined,
  };
}
