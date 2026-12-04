/**
 * Where a store on this device keeps its JSON, by key: the browser's
 * localStorage by default. The desktop app's database (or the dev API's
 * file, dev/api.ts) can stand in for it by answering the same two calls, so
 * the local stores work unchanged on top of it.
 */
export type KeyValueStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

/** This browser's localStorage, or null where there's none (or it's refused). */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}
