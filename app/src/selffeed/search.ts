import type { FeedSearchRunner } from '../components/selffeed/useFeedSearch';
import { enrichResults } from './enrich';
import { toFeedResults } from './results';

/*
 * Where self-feed searches go, as chats do (chat/transports.ts): posted as
 * JSON to the backend, which answers with the results to show.
 *
 *   POST { "query": "…", "options": { "includeOutside": false } }
 *   200  { "total": 1307, "items": ["https://…", { "url": "https://…", "title": "…" }, …] }
 *
 * The answer is a FeedResultsRequest (selffeed/results.ts): bare links or
 * links with what's known about them. It is checked here, so a bad entry is
 * left out rather than breaking the carousel.
 */

export type HttpFeedSearchOptions = {
  url: string;
  headers?: Record<string, string>;
  /** Fill in titles and pictures the answer left out, from each site's oEmbed (selffeed/enrich.ts). */
  enrich?: boolean;
};

export function createHttpFeedSearch({ url, headers, enrich = false }: HttpFeedSearchOptions): FeedSearchRunner {
  return async (query, options) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ query, options }),
    });
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
    let results = toFeedResults(await res.json());
    if (enrich) results = await enrichResults(results);
    return { results: results.total, items: results.items };
  };
}
