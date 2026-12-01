import type { EmbedItem } from '../components/embed/types';
import type { FeedSearchRunner } from '../components/selffeed/useFeedSearch';
import { FEED_RESULTS, OUTSIDE_RESULTS } from './feedResults';

/** A stand-in count for a query: the same query always finds the same number. */
function countFor(query: string): number {
  let h = 0;
  for (const c of query) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 40 + (h % 1400);
}

/**
 * Pretends to search the self-feed: several seconds (long enough to see the
 * loading messages swap), then a count and the stand-in results (`items`,
 * FEED_RESULTS unless given). With "include outside" on, the stand-ins from
 * outside the person's saves (`outside`) come after them. Asked for more to
 * add to what's shown, it answers sooner (`moreMs`) with what isn't shown
 * yet. A query with "fail" in it fails, to show that state.
 */
export function createMockFeedSearch({
  minMs = 6000,
  maxMs = 10000,
  moreMs = 2200,
  items = FEED_RESULTS,
  outside = OUTSIDE_RESULTS,
}: { minMs?: number; maxMs?: number; moreMs?: number; items?: readonly EmbedItem[]; outside?: readonly EmbedItem[] } = {}): FeedSearchRunner {
  return (query, options, shown) =>
    new Promise((resolve, reject) => {
      const all = options.includeOutside ? [...items, ...outside] : items;
      const have = new Set(shown?.map((item) => item.id));
      const found = all.filter((item) => !have.has(item.id));
      const ms = shown ? moreMs : minMs + Math.random() * (maxMs - minMs);
      window.setTimeout(() => {
        if (/\bfail\b/i.test(query)) reject(new Error('Search failed'));
        else resolve({ results: Math.max(all.length, countFor(query) + (options.includeOutside ? 214 : 0)), items: found });
      }, ms);
    });
}
