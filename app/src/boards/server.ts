import { ServerError, ensureOk } from '../http';
import type { LocalBoardStore } from './stores';
import { toBoardDoc } from './changes';
import type { BoardDoc, BoardSave, BoardStore } from './types';

/*
 * Boards kept on the server as well as on this device (search-loop A-040,
 * accepted). Each change is kept on the device at once, as before; the whole
 * board goes to the server at regular points: a while after the first change
 * since the last save, when the board is left, and when the window is
 * hidden. Opening a board, or the Boards page, reads the server's copies and
 * takes one where it's newer (another device saved later). A board only on
 * this device is sent once it's opened.
 *
 *   GET    {url}       200 {"boards":[BoardDoc, …]}
 *   GET    {url}/{id}  200 {"board":BoardDoc} | 404 nothing saved yet
 *   PUT    {url}/{id}  the BoardDoc: 200 | 404 its record isn't on the server yet (tried again a few times)
 *                      | 409 a newer save is kept | 413 too large to save whole
 *   DELETE {url}/{id}
 *
 * A save that fails says so (`saves`), in the server's words; a dropped
 * connection or a record not there yet is tried again at the next point.
 */

/** How long after a change the board is saved, unless it's left first. */
const EVERY_MS = 15_000;
/** A board whose record isn't on the server yet is tried this many times. */
const TRIES = 4;
/** A save sent as the window goes keeps going after it only up to the browser's limit for that. */
const KEEPALIVE_BYTES = 60_000;

export function createServerBoardStore({
  url,
  local,
  everyMs = EVERY_MS,
  headers = {},
}: {
  url: string;
  local: LocalBoardStore;
  everyMs?: number;
  headers?: Record<string, string>;
}): BoardStore {
  const base = url.replace(/\/+$/, '');
  const at = (id: string) => `${base}/${encodeURIComponent(id)}`;
  /** Boards changed since their last save, with how many times the server said it has no such board. */
  const dirty = new Map<string, number>();
  const saving = new Map<string, Promise<void>>();
  const listeners = new Set<(save: BoardSave) => void>();
  const failed = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const tell = (save: BoardSave) => {
    if (save.ok && !failed.delete(save.boardId)) return; // a save that worked is told only after one that didn't
    if (!save.ok) failed.add(save.boardId);
    listeners.forEach((l) => l(save));
  };

  const schedule = () => {
    if (timer || dirty.size === 0) return;
    timer = setTimeout(() => {
      timer = null;
      void Promise.all([...dirty.keys()].map((id) => save(id)));
    }, everyMs);
  };

  const fetchDoc = async (id: string): Promise<BoardDoc | null> => {
    const res = await fetch(at(id), { headers: { Accept: 'application/json', ...headers } });
    if (res.status === 404) return null;
    await ensureOk(res);
    const body = (await res.json()) as { board?: unknown };
    return toBoardDoc(id, body.board);
  };

  /** Sends what's on the device for `id`; one save at a time for a board. */
  const save = (id: string, { leaving = false } = {}): Promise<void> => {
    const going = saving.get(id);
    if (going) return going.then(() => (dirty.has(id) ? save(id, { leaving }) : undefined));
    const tries = dirty.get(id);
    if (tries === undefined) return Promise.resolve();
    dirty.delete(id);
    const run = (async () => {
      const doc = await local.load(id);
      const body = JSON.stringify(doc);
      try {
        const res = await fetch(at(id), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...headers },
          body,
          keepalive: leaving && body.length < KEEPALIVE_BYTES,
        });
        await ensureOk(res);
        tell({ boardId: id, ok: true });
      } catch (e) {
        const status = e instanceof ServerError ? e.status : 0;
        // Not there yet (its record is still on its way), or the connection dropped: again at the next point.
        if ((status === 404 && tries + 1 < TRIES) || status === 0) {
          if (!dirty.has(id)) dirty.set(id, status === 404 ? tries + 1 : tries);
          if (status === 0) tell({ boardId: id, ok: false, error: 'The connection dropped; it’ll try again.' });
        } else tell({ boardId: id, ok: false, error: e instanceof Error ? e.message : 'It wasn’t saved.' });
      }
    })().finally(() => {
      saving.delete(id);
      schedule();
    });
    saving.set(id, run);
    return run;
  };

  const mark = (id: string) => {
    if (!dirty.has(id)) dirty.set(id, 0);
    schedule();
  };

  // What's not saved goes as the window is hidden (a tab closed, the laptop shut).
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') [...dirty.keys()].forEach((id) => void save(id, { leaving: true }));
    });
  }

  /** The newer of the two copies; the server's is kept on the device when it's newer. */
  const newer = async (mine: BoardDoc | undefined, theirs: BoardDoc): Promise<BoardDoc> => {
    if (mine && dirty.has(mine.id)) return mine; // changes here not saved yet win: they go next
    // A board this device has nothing of reads as empty and new: the server's copy wins it.
    const blank = !mine || (!mine.elements.length && !mine.links.length);
    if (mine && !blank && mine.updatedAt >= theirs.updatedAt) return mine;
    await local.put(theirs);
    return theirs;
  };

  return {
    list: async () => {
      const mine = await local.list();
      try {
        const res = await fetch(base, { headers: { Accept: 'application/json', ...headers } });
        await ensureOk(res);
        const raw = ((await res.json()) as { boards?: unknown }).boards;
        const theirs = (Array.isArray(raw) ? raw : []).flatMap((b) =>
          b && typeof b === 'object' && typeof (b as { id?: unknown }).id === 'string' ? [toBoardDoc((b as { id: string }).id, b)] : [],
        );
        const byId = new Map(mine.map((d) => [d.id, d]));
        for (const t of theirs) byId.set(t.id, await newer(byId.get(t.id), t));
        return [...byId.values()];
      } catch {
        return mine; // the device's copies, until the server answers
      }
    },
    load: async (id) => {
      const mine = await local.load(id);
      let theirs: BoardDoc | null;
      try {
        theirs = await fetchDoc(id);
      } catch {
        return mine;
      }
      if (!theirs) {
        // Only on this device: sent at the next point, if there's anything on it.
        if (mine.elements.length || mine.links.length) mark(id);
        return mine;
      }
      return newer(mine, theirs);
    },
    apply: async (change) => {
      await local.apply(change);
      mark(change.boardId);
    },
    remove: async (id) => {
      dirty.delete(id);
      await local.remove(id);
      // The server removes it with the board's record too; this is in case the record went first.
      await fetch(at(id), { method: 'DELETE', headers }).catch(() => undefined);
    },
    copy: async (fromId, toId) => {
      await local.copy(fromId, toId);
      mark(toId);
    },
    flush: (id) => save(id, { leaving: true }),
    saves: (onSave) => {
      listeners.add(onSave);
      return () => listeners.delete(onSave);
    },
  };
}
