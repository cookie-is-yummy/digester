import { embedTarget, posterFor, type PlatformId } from '../components/embed/platforms';
import type { EmbedItem } from '../components/embed/types';
import { formatDuration, type FeedResults } from './results';

/*
 * Filling in what a bare link lacks (a title, a picture, a video's length)
 * from the site's own oEmbed endpoint, for the sites whose endpoint answers a
 * browser (they send CORS headers). The backend normally sends these with
 * each result; this is for lists of bare links. The site sees which link was
 * asked about, as it does when its player loads.
 *
 * A site is added with one line in OEMBED. What comes back is shown as text
 * and pictures only.
 */

const enc = encodeURIComponent;

/** Each site's oEmbed address for a link. */
const OEMBED: Partial<Record<PlatformId, (url: string) => string>> = {
  youtube: (url) => `https://www.youtube.com/oembed?format=json&url=${enc(url)}`,
  vimeo: (url) => `https://vimeo.com/api/oembed.json?url=${enc(url)}`,
  tiktok: (url) => `https://www.tiktok.com/oembed?url=${enc(url)}`,
  spotify: (url) => `https://open.spotify.com/oembed?url=${enc(url)}`,
};

/** The oEmbed fields used (oembed.com, 2.3.4), plus Vimeo's duration in seconds. */
type OEmbed = { title?: unknown; thumbnail_url?: unknown; duration?: unknown };

const str = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

/** What a site says about one link, or null if it doesn't answer in time. */
async function lookUp(endpoint: string, timeoutMs: number, fetcher: typeof fetch): Promise<OEmbed | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher(endpoint, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    return res.ok ? ((await res.json()) as OEmbed) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type EnrichOptions = {
  /** Give up on a site after this long; the item keeps what it had. */
  timeoutMs?: number;
  fetcher?: typeof fetch;
};

/**
 * The item with a title (if it only had a stand-in), a picture and a
 * length filled in where its site says; anything it already had is kept.
 */
export async function enrichItem(item: EmbedItem, untitled: boolean, { timeoutMs = 4000, fetcher = fetch }: EnrichOptions = {}): Promise<EmbedItem> {
  const endpoint = OEMBED[embedTarget(item.url, item.atUri).platform];
  // Only asked when something shows: a title, or a picture where there'd be none.
  const needed = untitled || !posterFor(item.url, item.image);
  if (!endpoint || !needed) return item;
  const found = await lookUp(endpoint(item.url), timeoutMs, fetcher);
  if (!found) return item;
  const title = untitled ? str(found.title) : undefined;
  const image = str(found.thumbnail_url);
  const seconds = typeof found.duration === 'number' && found.duration > 0 ? found.duration : undefined;
  return {
    ...item,
    ...(title && { title }),
    ...(!item.image && image?.startsWith('https://') && { image }),
    ...(!item.duration && seconds && { duration: formatDuration(seconds) }),
  };
}

/** Every item enriched at once; the list keeps its order and ids. */
export async function enrichResults(results: FeedResults, options?: EnrichOptions): Promise<FeedResults> {
  const items = await Promise.all(results.items.map((item) => enrichItem(item, results.untitled.has(item.id), options)));
  const untitled = new Set(items.filter((item, i) => results.untitled.has(item.id) && item.title === results.items[i].title).map((item) => item.id));
  return { ...results, items, untitled };
}
