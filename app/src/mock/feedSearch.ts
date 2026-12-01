import type { EmbedItem } from '../components/embed/types';
import type { FeedSearchRunner } from '../components/selffeed/useFeedSearch';
import { FEED_RESULTS } from './feedResults';

/** A stand-in count for a query: the same query always finds the same number. */
function countFor(query: string): number {
  let h = 0;
  for (const c of query) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 40 + (h % 1400);
}

/**
 * Pretends to search the self-feed: several seconds (long enough to see the
 * loading messages swap), then a count and the stand-in results (`items`,
 * FEED_RESULTS unless given). A query with "fail" in it fails, to show that
 * state.
 */
export function createMockFeedSearch({ minMs = 6000, maxMs = 10000, items = FEED_RESULTS }: { minMs?: number; maxMs?: number; items?: readonly EmbedItem[] } = {}): FeedSearchRunner {
  return (query) =>
    new Promise((resolve, reject) => {
      const ms = minMs + Math.random() * (maxMs - minMs);
      window.setTimeout(() => {
        if (/\bfail\b/i.test(query)) reject(new Error('Search failed'));
        else resolve({ results: Math.max(items.length, countFor(query)), items });
      }, ms);
    });
}
