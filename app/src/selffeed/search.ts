import { STOPPED_BY_PERSON } from '../chat/transports';
import { ensureOk } from '../http';
import type { EmbedFeedback } from '../components/embed/types';
import type { FeedSearchAnswer, FeedSearchRunner, FeedSessionLoader, KeptFeedSearch } from '../components/selffeed/useFeedSearch';
import { enrichResults } from './enrich';
import { toFeedResults } from './results';

/** The longest search the backend reads (2,000 characters); it cuts a longer one, so the box stops there. */
export const FEED_QUERY_MAX = 2000;

/*
 * Where self-feed searches go, as chats do (chat/transports.ts): posted as
 * JSON to the backend, which answers with the results to show.
 *
 *   POST { "query": "…", "options": { "includeOutside": false, "model": "haiku-5.5", "effort": "low" } }
 *   200  { "total": 1307, "items": ["https://…", { "url": "https://…", "title": "…" }, …] }
 *
 * Asking for more to add to what's shown (e.g. once the person says yes to
 * suggestions from outside their saves) sends the links already shown, so
 * the answer need only hold what's new:
 *
 *   POST { "query": "…", "options": { "includeOutside": true }, "exclude": ["https://…", …] }
 *
 * A search in a scroll session the backend keeps also names the session (its
 * workspace record's id) and the search; `more` asks for that search's next
 * page. The answer then says whether there's another, and why nothing came:
 *
 *   POST { "query": "…", "options": {…}, "sessionId": "chat_…", "searchId": "q_…", "more": true }
 *   200  { "searchId": "q_…", "total": 24, "items": [{ "id": "…", "url": "…", "title": "…", "source": "…", "feedback": "good" }, …],
 *          "more": true, "message": "No more good matches were found." }
 *
 * `model` and `effort` are the model picked under the prompt box, which runs
 * the session; either may be absent, for the backend's default.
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
  return async (query, options, shown, context = {}) => {
    const { sessionId, searchId, more, signal, fromChatId, fromResponseId } = context;
    const seeded = !!(sessionId && fromChatId && !more);
    const body = {
      // A session started from a chat is seeded with its answers' cards: no query, so the backend doesn't search instead.
      query: seeded ? '' : query,
      // fromResponseId: the one answer the button was pressed under; without it the backend takes all the chat's answers.
      ...(seeded ? { fromChatId, ...(fromResponseId ? { fromResponseId } : {}) } : {}),
      options,
      ...(shown ? { exclude: shown.map((item) => item.url) } : {}),
      ...(sessionId ? { sessionId, ...(searchId ? { searchId } : {}), ...(more ? { more: true } : {}) } : {}),
    };
    // A search stopped by the person (the abort reason says so) also tells the backend: POST <url>/cancel, naming
    // the session. No control of the app stops a search yet; one that does aborts with STOPPED_BY_PERSON.
    const tellServer = () => {
      if (signal?.reason !== STOPPED_BY_PERSON) return; // a search that was only left goes on there
      void fetch(`${url}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(sessionId ? { sessionId } : {}),
      }).catch(() => undefined);
    };
    signal?.addEventListener('abort', tellServer, { once: true });
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
      await ensureOk(res);
      const raw: unknown = await res.json();
      return answerOf(raw, enrich);
    } finally {
      signal?.removeEventListener('abort', tellServer);
    }
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Thumbs the backend kept on items (`feedback: "good" | "bad"`), by the id each item is shown under. */
function feedbackOf(raw: unknown, items: readonly { id: string; url: string }[]): Record<string, EmbedFeedback> {
  const out: Record<string, EmbedFeedback> = {};
  const list = isRecord(raw) && Array.isArray(raw.items) ? raw.items : [];
  for (const it of list) {
    if (!isRecord(it) || (it.feedback !== 'good' && it.feedback !== 'bad')) continue;
    const shown = items.find((x) => x.id === it.id || x.url === it.url);
    if (shown) out[shown.id] = it.feedback;
  }
  return out;
}

/** A search's answer (or a kept search) as the self-feed takes it. */
async function answerOf(raw: unknown, enrich: boolean): Promise<FeedSearchAnswer> {
  let results = toFeedResults(raw);
  if (enrich) results = await enrichResults(results);
  const r = isRecord(raw) ? raw : {};
  return {
    results: results.total,
    items: results.items,
    ...(typeof r.searchId === 'string' ? { searchId: r.searchId } : typeof r.id === 'string' ? { searchId: r.id } : {}),
    ...(typeof r.more === 'boolean' ? { more: r.more } : {}),
    ...(typeof r.message === 'string' && r.message.trim() ? { message: r.message } : {}),
    feedback: feedbackOf(raw, results.items),
  };
}

/**
 * Reads what the backend kept of a scroll session: `GET {url}?sessionId=…`
 * answers `{sessionId, searches: [{id, query, options, at, items, total,
 * more}, …], running: [{searchId, query, state, steps}, …]}` (404: none).
 * Searches in a row with the same words are shown as one (looking beyond the
 * saves is a search of its own there); the last of them is the latest, and
 * the others come before it, to scroll back to.
 */
export function createHttpFeedSessionLoader({ url, headers, enrich = false }: HttpFeedSearchOptions): FeedSessionLoader {
  return async (sessionId, signal) => {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}sessionId=${encodeURIComponent(sessionId)}`, { headers: { Accept: 'application/json', ...headers }, signal });
    if (res.status === 404) return null;
    await ensureOk(res);
    const raw: unknown = await res.json();
    const searches = (isRecord(raw) && Array.isArray(raw.searches) ? raw.searches : []).filter(isRecord);
    const run = (isRecord(raw) && Array.isArray(raw.running) ? raw.running : []).filter(isRecord)[0];
    const startedAt = run && typeof run.at === 'string' ? Date.parse(run.at) : NaN;
    const running =
      run && typeof run.query === 'string'
        ? {
            query: run.query,
            steps: Array.isArray(run.steps) ? run.steps.filter((x): x is string => typeof x === 'string') : [],
            ...(Number.isFinite(startedAt) ? { at: Math.min(startedAt, Date.now()) } : {}),
          }
        : null;
    // Searches in a row with the same words were shown as one list (looking beyond the saves is a search of its own there).
    const groups: Record<string, unknown>[][] = [];
    for (const x of searches) {
      if (typeof x.query !== 'string' || typeof x.id !== 'string') continue;
      const group = groups.at(-1);
      if (group && group[0].query === x.query) group.push(x);
      else groups.push([x]);
    }
    const kept = await Promise.all(groups.map((group) => keptOf(group, enrich)));
    const latest = kept.at(-1) ?? null;
    return { latest, earlier: kept.slice(0, -1), running };
  };
}

/** Searches with the same words, as one: the last one's id and options, all their items. */
async function keptOf(same: Record<string, unknown>[], enrich: boolean): Promise<KeptFeedSearch> {
  const last = same[same.length - 1];
  const joined = {
    ...last,
    items: same.flatMap((x) => (Array.isArray(x.items) ? x.items : [])),
    total: same.reduce((n, x) => n + (typeof x.total === 'number' ? x.total : 0), 0),
  };
  const answer = await answerOf(joined, enrich);
  const o = isRecord(last.options) ? last.options : {};
  return { ...answer, query: last.query as string, searchId: last.id as string, options: { includeOutside: o.includeOutside === true } };
}
