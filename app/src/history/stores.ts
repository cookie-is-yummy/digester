import { newestFirst, toDigestRecord, toHistoryEvent, toHistoryPage, toSessionRecord } from './records';
import type { HistoryEvent, HistoryPage, HistoryStore, ScrollSessionRecord, SessionDigestRecord } from './types';

/*
 * Where the session history is kept. Both stores answer the same
 * HistoryStore, so the history page doesn't change when the place does:
 *
 * - On this device: createLocalHistoryStore, in memory or localStorage for
 *   now. The desktop app's own database can answer the same way later.
 * - The backend: createHttpHistoryStore, below.
 */

/** How many sessions a page holds when the caller doesn't say. */
const PAGE_SIZE = 20;

type Kept = { sessions: ScrollSessionRecord[]; digests: Record<string, SessionDigestRecord> };

function toKept(v: unknown): Kept {
  const sessions: ScrollSessionRecord[] = [];
  const digests: Record<string, SessionDigestRecord> = {};
  if (typeof v === 'object' && v !== null) {
    const { sessions: s, digests: d } = v as { sessions?: unknown; digests?: unknown };
    if (Array.isArray(s)) for (const row of s) {
      const session = toSessionRecord(row);
      if (session) sessions.push(session);
    }
    if (typeof d === 'object' && d !== null) for (const row of Object.values(d)) {
      const digest = toDigestRecord(row);
      if (digest) digests[digest.sessionId] = digest;
    }
  }
  return { sessions, digests };
}

/** A store on this device that the app (or a stand-in processor) also writes digests to and removes sessions from. */
export type LocalHistoryStore = HistoryStore & {
  saveSession: (session: ScrollSessionRecord) => Promise<void>;
  /** Keeps a digest, as the processor would once the session has been read. */
  saveDigest: (digest: SessionDigestRecord) => Promise<void>;
  removeSession: (id: string) => Promise<void>;
};

/**
 * Keeps the session history on this device: in localStorage under `key`, or
 * only in memory without one (the playgrounds, whose stand-in sessions are
 * dated from now each time).
 */
export function createLocalHistoryStore({
  key,
  seed = { sessions: [], digests: [] },
  delayMs = 0,
}: {
  key?: string;
  /** What a device that has nothing kept yet starts with. */
  seed?: { sessions: ScrollSessionRecord[]; digests: SessionDigestRecord[] };
  /** A pause before each answer, to try the page as it would be with a slower store. */
  delayMs?: number;
} = {}): LocalHistoryStore {
  let memory: Kept = { sessions: [...seed.sessions], digests: Object.fromEntries(seed.digests.map((d) => [d.sessionId, d])) };
  const listeners = new Set<(event: HistoryEvent) => void>();

  const read = (): Kept => {
    if (!key) return memory;
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) return toKept(JSON.parse(stored));
    } catch {
      // Unreadable or unavailable: what's in memory.
    }
    return memory;
  };

  const write = (kept: Kept, event: HistoryEvent) => {
    memory = kept;
    if (key) {
      try {
        window.localStorage.setItem(key, JSON.stringify(kept));
      } catch {
        // Not kept past this session.
      }
    }
    listeners.forEach((listener) => listener(event));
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
      if (delayMs > 0) window.setTimeout(run, delayMs);
      else queueMicrotask(run);
    });

  return {
    listSessions: ({ cursor, limit = PAGE_SIZE } = {}) =>
      later((): HistoryPage => {
        const sorted = [...read().sessions].sort(newestFirst);
        const start = cursor ? sorted.findIndex((s) => s.id === cursor) + 1 : 0;
        if (cursor && start === 0) throw new Error('That page of sessions is gone.');
        const sessions = sorted.slice(start, start + limit);
        const more = start + limit < sorted.length;
        return { sessions, next: more ? sessions[sessions.length - 1].id : null };
      }),
    loadDigest: (sessionId) => later(() => read().digests[sessionId] ?? null),
    saveSession: (session) =>
      later(() => {
        const kept = read();
        write({ ...kept, sessions: [...kept.sessions.filter((s) => s.id !== session.id), session] }, { type: 'session', session });
      }),
    saveDigest: (digest) =>
      later(() => {
        const kept = read();
        write({ ...kept, digests: { ...kept.digests, [digest.sessionId]: digest } }, { type: 'digest', digest });
      }),
    removeSession: (id) =>
      later(() => {
        const kept = read();
        const digests = { ...kept.digests };
        delete digests[id];
        write({ sessions: kept.sessions.filter((s) => s.id !== id), digests }, { type: 'session.removed', id });
      }),
    subscribe: (onEvent) => {
      listeners.add(onEvent);
      // Another tab or window of the app changed it: told as each session and digest again.
      const onStorage = (e: StorageEvent) => {
        if (!key || e.key !== key) return;
        const kept = read();
        kept.sessions.forEach((session) => onEvent({ type: 'session', session }));
        Object.values(kept.digests).forEach((digest) => onEvent({ type: 'digest', digest }));
      };
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onEvent);
        window.removeEventListener('storage', onStorage);
      };
    },
  };
}

/**
 * Keeps the session history on the backend:
 *
 * - `GET {url}/sessions?limit=20` answers with the newest page:
 *   `{ "sessions": [...], "next": "<cursor>" | null }`; `&cursor=<next>`
 *   asks for the page after it.
 * - `GET {url}/sessions/{id}/digest` answers with the session's digest; 404
 *   (or 202) while it isn't written yet.
 * - `PUT {url}/sessions/{id}` records a session the app measured itself
 *   (a ScrollSessionRecord as JSON). The same session sent twice is kept once.
 * - A 4xx or 5xx with `{ "error": "..." }` is shown with its reason.
 *
 * Optionally, `{url}/events` (server-sent events) sends a HistoryEvent as
 * `data: {...}` whenever a session is recorded, changed or removed, or a
 * digest is written, when `live` is on.
 */
export function createHttpHistoryStore({ url, headers, live = false }: { url: string; headers?: Record<string, string>; live?: boolean }): HistoryStore {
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
    listSessions: async ({ cursor, limit = PAGE_SIZE } = {}) => {
      const query = new URLSearchParams({ limit: String(limit) });
      if (cursor) query.set('cursor', cursor);
      const res = await fetch(`${base}/sessions?${query}`, { headers: { Accept: 'application/json', ...headers } });
      if (!res.ok) throw new Error(await reason(res));
      return toHistoryPage(await res.json());
    },
    loadDigest: async (sessionId) => {
      const res = await fetch(`${base}/sessions/${encodeURIComponent(sessionId)}/digest`, { headers: { Accept: 'application/json', ...headers } });
      if (res.status === 404 || res.status === 202) return null;
      if (!res.ok) throw new Error(await reason(res));
      const digest = toDigestRecord(await res.json());
      if (!digest) throw new Error('The digest came back in a shape the app doesn’t know.');
      return digest;
    },
    saveSession: async (session) => {
      const res = await fetch(`${base}/sessions/${encodeURIComponent(session.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
        body: JSON.stringify(session),
      });
      if (!res.ok) throw new Error(await reason(res));
    },
    subscribe: live
      ? (onEvent) => {
          const source = new EventSource(`${base}/events`);
          source.onmessage = (e: MessageEvent<string>) => {
            try {
              const event = toHistoryEvent(JSON.parse(e.data));
              if (event) onEvent(event);
            } catch {
              // Not an event: ignored.
            }
          };
          return () => source.close();
        }
      : undefined,
  };
}
