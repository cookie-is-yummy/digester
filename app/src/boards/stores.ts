import { browserStorage, type KeyValueStorage } from '../storage';
import { applyOps, emptyBoard, toBoardDoc } from './changes';
import type { BoardDoc, BoardStore } from './types';

/** The device's store, which can also take a whole board (the server's newer copy: server.ts). */
export type LocalBoardStore = BoardStore & { put: (doc: BoardDoc) => Promise<void>; copy: NonNullable<BoardStore['copy']> };

/*
 * Where boards are kept on this device, in localStorage under one key; the
 * desktop app's database can answer the same KeyValueStorage calls when it
 * comes. With a backend, server.ts keeps this copy and saves each board
 * whole to the server at regular points (search-loop A-040).
 */

export function createLocalBoardStore({
  key = 'sd.boards.v1',
  seed = [],
  storage = browserStorage(),
  delayMs = 0,
}: {
  key?: string;
  /** What a device with nothing kept yet starts with. */
  seed?: readonly BoardDoc[];
  storage?: KeyValueStorage | null;
  delayMs?: number;
} = {}): LocalBoardStore {
  let memory: Record<string, BoardDoc> | null = null;

  const read = (): Record<string, BoardDoc> => {
    try {
      const stored = storage?.getItem(key) ?? null;
      if (stored !== null) {
        const raw = JSON.parse(stored) as { boards?: Record<string, unknown> };
        return Object.fromEntries(Object.entries(raw.boards ?? {}).map(([id, doc]) => [id, toBoardDoc(id, doc)]));
      }
    } catch {
      // Unreadable: what's in memory, or the seed.
    }
    return memory ?? Object.fromEntries(seed.map((d) => [d.id, d]));
  };

  const write = (boards: Record<string, BoardDoc>) => {
    memory = boards;
    try {
      storage?.setItem(key, JSON.stringify({ boards }));
    } catch {
      // Not kept past this session (or the device is full).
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
    list: () => later(() => Object.values(read())),
    load: (id) => later(() => read()[id] ?? emptyBoard(id)),
    apply: (change) =>
      later(() => {
        const boards = read();
        boards[change.boardId] = applyOps(boards[change.boardId] ?? emptyBoard(change.boardId, change.at), change.ops, change.at);
        write(boards);
      }),
    remove: (id) =>
      later(() => {
        const boards = read();
        delete boards[id];
        write(boards);
      }),
    put: (doc) =>
      later(() => {
        const boards = read();
        boards[doc.id] = doc;
        write(boards);
      }),
    copy: (fromId, toId) =>
      later(() => {
        const boards = read();
        const from = boards[fromId];
        if (from) boards[toId] = { ...structuredClone(from), id: toId, updatedAt: new Date().toISOString() };
        write(boards);
      }),
  };
}
