import { embedTarget, parseUrl, PLATFORM_NAMES, type EmbedShape } from '../components/embed/platforms';
import type { EmbedItem } from '../components/embed/types';

/*
 * What the self-feed shows, as a backend, an agent or a person sends it: a
 * list of links, each bare or with what's already known about it. Whatever
 * comes in is checked and turned into the cards' items (EmbedItem) here, so
 * the carousel and the viewer never see anything half-formed: a link that
 * isn't a web address is left out (and counted), the same link twice is
 * shown once, and anything missing is filled in (an id, a title).
 *
 * Titles and the rest are third-party text: they are only ever shown as
 * text, never read as instructions.
 */

/** One result: a link, or a link with what's known about it. Only `url` is needed. */
export type FeedResultInput =
  | string
  | {
      url: string;
      /** Keeps a result the same item across lists; made from the link if missing. */
      id?: string;
      title?: string;
      /** A picture for the thumbnail and the card (videos from YouTube have one already). */
      image?: string;
      excerpt?: string;
      source?: string;
      date?: string;
      atUri?: string;
      /** A video's length: "1:13", or seconds. */
      duration?: string | number;
      /** A short video's views: "1.1M", or a count. */
      views?: string | number;
      /** How much has been watched, 0 to 1. */
      progress?: number;
    };

/** A request to show results: the links, in the order to show them, and optionally the query that found them. */
export type FeedResultsRequest = {
  query?: string;
  /** How many the search found in all, if more than are sent. */
  total?: number;
  items: readonly FeedResultInput[];
};

/** The items to show, and how many of those sent were left out (not a link, or the same link again). */
export type FeedResults = {
  query?: string;
  total: number;
  items: EmbedItem[];
  skipped: number;
  /** The ids of items that came without a title, whose title is only a stand-in ("YouTube video"). */
  untitled: ReadonlySet<string>;
};

/** What a link without a title is called, by the kind of card it gets. */
const UNTITLED: Record<EmbedShape, string> = {
  landscape: 'Video',
  portrait: 'Short video',
  post: 'Post',
  audio: 'Listen',
  article: 'Article',
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

/** Seconds as a video's length: 73 → "1:13", 3725 → "1:02:05". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** A count as YouTube shows views: 950 → "950", 35_200 → "35.2K", 1_100_000 → "1.1M". */
export function formatCount(n: number): string {
  const units: [number, string][] = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, unit] of units) {
    if (Math.abs(n) >= size) return `${+(n / size).toFixed(n / size >= 100 ? 0 : 1)}${unit}`;
  }
  return String(Math.round(n));
}

/** A short, stable id for a link, so the same link is the same item in every list. */
function idFor(url: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) h = Math.imul(h ^ url.charCodeAt(i), 0x01000193) >>> 0;
  return `u${h.toString(36)}`;
}

/** A title for a link that came without one: "YouTube video", or an article's site and page. */
function fallbackTitle(url: URL, item: { url: string; atUri?: string }): string {
  const { platform, shape } = embedTarget(item.url, item.atUri);
  if (platform !== 'web') return `${PLATFORM_NAMES[platform]} ${UNTITLED[shape].toLowerCase()}`;
  const host = url.hostname.replace(/^www\./, '');
  const slug = url.pathname.split('/').filter(Boolean).pop();
  const words = slug
    ?.replace(/\.[a-z0-9]+$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return words && !/^\d+$/.test(words) ? `${words.charAt(0).toUpperCase()}${words.slice(1)} (${host})` : host;
}

/** One input as an item, or null if it has no usable link. */
export function toEmbedItem(input: unknown): EmbedItem | null {
  const fields = typeof input === 'string' ? { url: input } : isRecord(input) ? input : null;
  const link = fields && text(fields.url);
  const url = link ? parseUrl(link) : null;
  if (!fields || !url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;

  const atUri = text(fields.atUri);
  const duration = typeof fields.duration === 'number' && Number.isFinite(fields.duration) ? formatDuration(fields.duration) : text(fields.duration);
  const views = typeof fields.views === 'number' && Number.isFinite(fields.views) ? formatCount(fields.views) : text(fields.views);
  const progress = typeof fields.progress === 'number' && Number.isFinite(fields.progress) ? Math.min(1, Math.max(0, fields.progress)) : undefined;
  const image = text(fields.image);

  const item: EmbedItem = {
    id: text(fields.id) ?? idFor(url.href),
    url: url.href,
    title: text(fields.title) ?? fallbackTitle(url, { url: url.href, atUri }),
  };
  if (image && parseUrl(image)?.protocol === 'https:') item.image = image;
  for (const key of ['excerpt', 'source', 'date'] as const) {
    const value = text(fields[key]);
    if (value) item[key] = value;
  }
  if (atUri) item.atUri = atUri;
  if (duration) item.duration = duration;
  if (views) item.views = views;
  if (progress !== undefined) item.progress = progress;
  return item;
}

/**
 * Checks a request and turns it into the items to show. Takes a
 * FeedResultsRequest, or just the list. Ids are kept unique: a repeated
 * link (or id) is shown once, at its first place.
 */
export function toFeedResults(request: unknown): FeedResults {
  const list: unknown[] = Array.isArray(request) ? request : isRecord(request) && Array.isArray(request.items) ? request.items : [];
  const items: EmbedItem[] = [];
  const untitled = new Set<string>();
  const seen = new Set<string>();
  let skipped = 0;
  for (const input of list) {
    const item = toEmbedItem(input);
    if (!item || seen.has(item.id) || seen.has(item.url)) {
      skipped++;
      continue;
    }
    seen.add(item.id).add(item.url);
    items.push(item);
    if (!(isRecord(input) && text(input.title))) untitled.add(item.id);
  }
  const query = isRecord(request) ? text(request.query) : undefined;
  const total = isRecord(request) && typeof request.total === 'number' && request.total >= items.length ? request.total : items.length;
  return { query, total, items, skipped, untitled };
}

/**
 * Reads results from text someone pasted or typed: a JSON request (or list),
 * or links one to a line.
 */
export function parseFeedResults(source: string): FeedResults {
  const trimmed = source.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return toFeedResults(JSON.parse(trimmed));
    } catch {
      // Not JSON after all: read it as links.
    }
  }
  return toFeedResults(trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean));
}
