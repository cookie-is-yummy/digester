/*
 * The files in projects' context, kept whole. The workspace (types.ts) keeps
 * each file's name, size and (for small text files) its text; a chat that
 * reads the context needs the file itself, so it's kept here, under the
 * context item's id. A store answers for one place:
 *
 * - On this device: createLocalContextFileStore, in IndexedDB (localStorage
 *   is too small for files). The desktop app's own database later.
 * - The backend: createHttpContextFileStore, below.
 *
 * Files are the person's own (core data): kept as they gave them, never
 * changed; taken out only when they take the item out of the context.
 */

export type ContextFileStore = {
  /** Keeps a file under its context item's id (the same id again replaces it). */
  put: (itemId: string, file: Blob) => Promise<void>;
  /** The file, or null if none is kept (pasted text, or a file kept elsewhere). */
  get: (itemId: string) => Promise<Blob | null>;
  /** Forgets files taken out of the context. */
  remove: (itemIds: readonly string[]) => Promise<void>;
};

const STORE = 'files';

/** Keeps context files in this browser's IndexedDB. Without IndexedDB (some private windows), only for this session. */
export function createLocalContextFileStore({ name = 'sd-context-files' }: { name?: string } = {}): ContextFileStore {
  const memory = new Map<string, Blob>();
  let opened: Promise<IDBDatabase | null> | null = null;
  const db = () =>
    (opened ??= new Promise((resolve) => {
      try {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    }));
  const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void, fallback: () => T): Promise<T> => {
    const d = await db();
    if (!d) return fallback();
    return new Promise<T>((resolve, reject) => {
      const tx = d.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : (undefined as T));
      tx.onerror = () => reject(tx.error ?? new Error('Couldn’t keep the file on this device.'));
    });
  };
  return {
    put: (itemId, file) =>
      run('readwrite', (s) => void s.put(file, itemId), () => void memory.set(itemId, file)),
    get: async (itemId) => {
      const found = await run<unknown>('readonly', (s) => s.get(itemId), () => memory.get(itemId));
      return found instanceof Blob ? found : null;
    },
    remove: (itemIds) =>
      run(
        'readwrite',
        (s) => {
          for (const id of itemIds) s.delete(id);
        },
        () => {
          for (const id of itemIds) memory.delete(id);
        },
      ),
  };
}

/**
 * Keeps context files on the backend, beside the workspace (stores.ts):
 *
 * - `PUT {url}/context/{itemId}/file`, the file as the body, with its type
 *   as Content-Type. Sent after the `context.add` change that names the item.
 * - `GET {url}/context/{itemId}/file` answers with the file (404: none).
 * - `DELETE {url}/context/{itemId}/file` after a `context.remove` (a backend
 *   that drops files with their items can take it as a no-op).
 */
export function createHttpContextFileStore({ url, headers }: { url: string; headers?: Record<string, string> }): ContextFileStore {
  const base = url.replace(/\/+$/, '');
  const file = (id: string) => `${base}/context/${encodeURIComponent(id)}/file`;
  const check = (res: Response) => {
    if (!res.ok && res.status !== 404) throw new Error(`The server answered ${res.status}.`);
  };
  return {
    put: async (itemId, blob) => {
      const res = await fetch(file(itemId), {
        method: 'PUT',
        headers: { 'Content-Type': blob.type || 'application/octet-stream', ...headers },
        body: blob,
      });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
    },
    get: async (itemId) => {
      const res = await fetch(file(itemId), { headers });
      if (res.status === 404) return null;
      check(res);
      return res.blob();
    },
    remove: async (itemIds) => {
      for (const id of itemIds) check(await fetch(file(id), { method: 'DELETE', headers }));
    },
  };
}
