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
 * Asking for more to add to what's shown (e.g. once the person says yes to
 * suggestions from outside their saves) sends the links already shown, so
 * the answer need only hold what's new:
 *
 *   POST { "query": "…", "options": { "includeOutside": true }, "exclude": ["https://…", …] }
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
  return async (query, options, shown) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(shown ? { query, options, exclude: shown.map((item) => item.url) } : { query, options }),
    });
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
    let results = toFeedResults(await res.json());
    if (enrich) results = await enrichResults(results);
    return { results: results.total, items: results.items };
  };
}
