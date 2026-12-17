import { useEffect, useMemo, useState } from 'react';
import { findMatch, search, snippetAround } from './match';
import { isRemoteKind, type RemoteSearch, type RemoteSearchHit } from './remote';
import type { SearchEntry, SearchHit, SearchKind } from './types';

/*
 * What's typed, found: on this device at once (match.ts, over `entries`),
 * and, with a backend search (remote.ts), what it found in the records'
 * text added after those, a moment later. Only the last thing typed is
 * asked for; an answer to anything earlier is dropped, and if the backend
 * can't answer, what was found here stays.
 */

/** How long typing must pause before the backend is asked. */
const WAIT_MS = 150;

export function useSearchHits({
  entries,
  query,
  tab,
  remote,
  limit = 60,
}: {
  entries: readonly SearchEntry[];
  query: string;
  tab: SearchKind | 'all';
  remote?: RemoteSearch | null;
  limit?: number;
}): SearchHit[] {
  const q = query.trim();
  const here = useMemo(() => search(entries, q, tab, limit), [entries, q, tab, limit]);

  const [answer, setAnswer] = useState<{ q: string; tab: string; hits: RemoteSearchHit[] } | null>(null);
  const kind = tab !== 'all' && isRemoteKind(tab) ? tab : undefined;
  const asks = Boolean(remote && q && (tab === 'all' || kind));
  useEffect(() => {
    if (!remote || !asks) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      remote.find(q, { kind, limit, signal: stop.signal }).then(
        (hits) => setAnswer({ q, tab, hits }),
        () => {
          // Not answered (or no longer wanted): what's found here stays.
        },
      );
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [remote, asks, q, tab, kind, limit]);

  return useMemo(() => {
    if (!answer || answer.q !== q || answer.tab !== tab) return here;
    const byKey = new Map(entries.map((e) => [`${e.kind}:${e.id}`, e]));
    const listed = new Set(here.map((h) => `${h.entry.kind}:${h.entry.id}`));
    const more: SearchHit[] = [];
    for (const h of answer.hits) {
      const key = `${h.kind}:${h.id}`;
      const entry = byKey.get(key);
      if (!entry || listed.has(key)) continue;
      listed.add(key);
      const titleMatch = findMatch(entry.title, q);
      // The backend's snippet, cut to the length the rows show (it may send more).
      const snippet = !titleMatch && h.snippet ? (snippetAround(h.snippet.text, h.snippet.text.slice(h.snippet.match.start, h.snippet.match.end)) ?? undefined) : undefined;
      more.push({ entry, ...(titleMatch ? { titleMatch } : {}), ...(snippet ? { snippet } : {}) });
    }
    return [...here, ...more].slice(0, limit);
  }, [answer, here, entries, q, tab, limit]);
}
