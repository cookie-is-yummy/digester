/*
 * Where the person was in each scroll session: the item last in focus, by
 * the session's id, so going back into a session starts on it. Kept in this
 * browser (localStorage); without storage, for as long as the page is open.
 */

const KEY = 'sd.feed.places.v1';
/** The most sessions remembered; the ones left longest ago go first. */
const LIMIT = 50;

let places: Record<string, string> | null = null;

function read(): Record<string, string> {
  if (places) return places;
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '{}');
    places = raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};
  } catch {
    places = {};
  }
  return places;
}

function write(next: Record<string, string>) {
  places = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: remembered for this page only.
  }
}

/** The item the person was last on in this session, if any. */
export function placeOf(sessionId: string): string | undefined {
  return read()[sessionId];
}

/** Remembers the item in focus in this session. */
export function rememberPlace(sessionId: string, itemId: string) {
  const current = read();
  if (current[sessionId] === itemId) return;
  const { [sessionId]: _, ...rest } = current;
  const entries = Object.entries(rest).slice(-(LIMIT - 1));
  write({ ...Object.fromEntries(entries), [sessionId]: itemId });
}

/** Forgets where the person was in this session (a new search there starts at its first result). */
export function forgetPlace(sessionId: string) {
  const current = read();
  if (!(sessionId in current)) return;
  const { [sessionId]: _, ...rest } = current;
  write(rest);
}
