import type { EmbedItem } from '../components/embed/types';
import type { FeedSearchRunner } from '../components/selffeed/useFeedSearch';
import { FEED_RESULTS, OUTSIDE_RESULTS } from './feedResults';

/** A stand-in count for a query: the same query always finds the same number. */
function countFor(query: string): number {
  let h = 0;
  for (const c of query) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 40 + (h % 1400);
}

/** In a scroll session, a search's first page holds this many; each further page, PAGE. */
const FIRST_PAGE = 7;
const PAGE = 5;

/**
 * Pretends to search the self-feed: several seconds (long enough to see the
 * loading messages swap), then a count and the stand-in results (`items`,
 * FEED_RESULTS unless given). With "include outside" on, the stand-ins from
 * outside the person's saves (`outside`) come after them. Asked for more to
 * add to what's shown, it answers sooner (`moreMs`) with what isn't shown
 * yet. A query with "fail" in it fails, to show that state.
 *
 * In a scroll session (a `sessionId`) it pages, as the backend does: the
 * first page, then `more` until the list runs out, each further page after
 * `moreMs`, so the loading past the last result can be seen.
 */
export function createMockFeedSearch({
  minMs = 6000,
  maxMs = 10000,
  moreMs = 2200,
  items = FEED_RESULTS,
  outside = OUTSIDE_RESULTS,
}: { minMs?: number; maxMs?: number; moreMs?: number; items?: readonly EmbedItem[]; outside?: readonly EmbedItem[] } = {}): FeedSearchRunner {
  /** How far each paged search has got, by its id. */
  const pages = new Map<string, { list: readonly EmbedItem[]; at: number }>();
  return (query, options, shown, context = {}) =>
    new Promise((resolve, reject) => {
      const all = options.includeOutside ? [...items, ...outside] : items;
      const have = new Set(shown?.map((item) => item.id));
      const found = all.filter((item) => !have.has(item.id));
      const ms = shown || context.more ? moreMs : minMs + Math.random() * (maxMs - minMs);
      const results = Math.max(all.length, countFor(query) + (options.includeOutside ? 214 : 0));
      const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
      context.signal?.addEventListener('abort', onAbort, { once: true });
      window.setTimeout(() => {
        context.signal?.removeEventListener('abort', onAbort);
        if (context.signal?.aborted) return;
        if (/\bfail\b/i.test(query)) return reject(new Error('Search failed'));
        const { sessionId, searchId } = context;
        if (!sessionId || !searchId || shown) return resolve({ results, items: found });
        const paged = context.more ? pages.get(searchId) : { list: found, at: 0 };
        if (!paged) return resolve({ results, items: [], searchId, more: false });
        const size = paged.at === 0 ? FIRST_PAGE : PAGE;
        const page = paged.list.slice(paged.at, paged.at + size);
        pages.set(searchId, { list: paged.list, at: paged.at + size });
        resolve({ results, items: page, searchId, more: paged.at + size < paged.list.length });
      }, ms);
    });
}
