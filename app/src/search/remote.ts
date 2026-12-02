import type { MatchRange, SearchKind } from './types';

/*
 * The search's backend, when there is one (VITE_SEARCH_URL in backend.ts).
 *
 * On its own the app searches on this device: titles, projects' and rules'
 * text, and chats' kept turns, which it loads each time the search opens
 * (useChatTexts.ts). That's one request per chat once the turns are on the
 * backend, so a backend that keeps them can search them itself instead,
 * and answer with what matched. Everything else stays here: the records'
 * titles and dates come from their own stores, so the app shows them as
 * they are now, matches titles itself (at once, as each letter is typed),
 * and lists what the backend found in their text after those.
 *
 *   GET {url}?q=pasta&kind=chat&limit=60
 *   200 {"hits":[{"kind":"chat","id":"…","snippet":{"text":"…quick pasta for…","match":{"start":7,"end":12}}}, …]}
 *
 * `kind` is left out under All. Hits are best first; `snippet` is a little
 * of the text around the match (the app shortens it to fit), and is left out
 * when the match was in the title. A hit the app has no record of (one just
 * deleted, say) is left out. Only the person's own records are searched,
 * and only their words and the assistant's answers: never anyone else's
 * messages (docs/07-privacy-and-safety.md).
 */

/** The kinds of record the backend searches: the person's own (pages and actions are the app's). */
export type RemoteSearchKind = Extract<SearchKind, 'chat' | 'scroll' | 'project' | 'rule'>;
const REMOTE_KINDS: ReadonlySet<string> = new Set<RemoteSearchKind>(['chat', 'scroll', 'project', 'rule']);
export const isRemoteKind = (kind: string): kind is RemoteSearchKind => REMOTE_KINDS.has(kind);

export type RemoteSearchHit = {
  kind: RemoteSearchKind;
  id: string;
  snippet?: { text: string; match: MatchRange };
};

export type RemoteSearch = {
  find: (query: string, options: { kind?: RemoteSearchKind; limit?: number; signal?: AbortSignal }) => Promise<RemoteSearchHit[]>;
};

/** Hits from the wire, keeping only well-formed ones (a snippet whose range doesn't fit its text is dropped, not the hit). */
export function readRemoteHits(raw: unknown): RemoteSearchHit[] {
  const list = raw && typeof raw === 'object' ? (raw as { hits?: unknown }).hits : undefined;
  if (!Array.isArray(list)) return [];
  const hits: RemoteSearchHit[] = [];
  for (const h of list) {
    if (!h || typeof h !== 'object') continue;
    const { kind, id, snippet } = h as { kind?: unknown; id?: unknown; snippet?: unknown };
    if (typeof kind !== 'string' || !isRemoteKind(kind) || typeof id !== 'string' || !id) continue;
    hits.push({ kind, id, ...(readSnippet(snippet) ? { snippet: readSnippet(snippet) } : {}) });
  }
  return hits;
}

function readSnippet(raw: unknown): RemoteSearchHit['snippet'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { text, match } = raw as { text?: unknown; match?: unknown };
  if (typeof text !== 'string' || !match || typeof match !== 'object') return undefined;
  const { start, end } = match as { start?: unknown; end?: unknown };
  if (typeof start !== 'number' || typeof end !== 'number' || !(start >= 0 && start < end && end <= text.length)) return undefined;
  return { text, match: { start, end } };
}

export function createHttpSearch({ url, headers }: { url: string; headers?: Record<string, string> }): RemoteSearch {
  return {
    find: async (query, { kind, limit = 60, signal } = {}) => {
      const params = new URLSearchParams({ q: query, limit: String(limit) });
      if (kind) params.set('kind', kind);
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}${params}`, { headers: { Accept: 'application/json', ...headers }, signal });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      return readRemoteHits(await res.json());
    },
  };
}
