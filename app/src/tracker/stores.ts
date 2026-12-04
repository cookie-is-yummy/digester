import { ensureOk } from '../http';
import { dayOf, statsOf, trendsOf, type StatsOptions, type TrackerEvent } from './stats';
import type { TrackerDay, TrackerQuery, TrackerStats, TrackerStore, TrackerTrends, TrackerTrendsQuery } from './types';

/*
 * Where the tracker's numbers come from. Both stores answer the same
 * TrackerStore, so the page doesn't change when the place does:
 *
 * - On this device: createLocalTrackerStore, counting over a list of events
 *   (the synthetic history, for now).
 * - The backend: createHttpTrackerStore, the query API's `history_stats`,
 *   `history_day` and `history_trends` (A-012).
 */

/**
 * Counts over `events` on this device. `readyIn` holds back the sections
 * that wait on processing (topics, records) for that long after the store is
 * made, so the page shows them filling in as it would after an upload.
 * `arrivals` holds back a platform's events for a while, as a new export
 * handed over after the others (TikTok after YouTube and Instagram): it
 * shows as being added, then its counts join the rest.
 */
export function createLocalTrackerStore({
  events,
  platformName,
  topicName,
  readyIn = 0,
  arrivals = {},
  delayMs = 0,
  now = () => Date.now(),
}: {
  events: readonly TrackerEvent[];
  platformName: StatsOptions['platformName'];
  topicName: StatsOptions['topicName'];
  readyIn?: number;
  /** Platform → ms after the store is made when its export's counts are in. */
  arrivals?: Record<string, number>;
  delayMs?: number;
  now?: () => number;
}): TrackerStore {
  const made = now();
  const readyAt = made + readyIn;
  const wait = () => new Promise<void>((done) => setTimeout(done, delayMs));
  /** The events whose exports are in, and the platforms still being added. */
  const current = () => {
    const adding = Object.entries(arrivals)
      .filter(([, after]) => now() < made + after)
      .map(([p]) => p);
    return { list: adding.length ? events.filter((e) => !adding.includes(e.platform)) : events, adding };
  };
  return {
    stats: async (query) => {
      if (delayMs) await wait();
      const { list, adding } = current();
      return statsOf(list, query, { now: now(), platformName, topicName, readyAt, adding });
    },
    day: async (date, query) => {
      if (delayMs) await wait();
      return dayOf(current().list, date, query, topicName);
    },
    trends: async (query) => {
      if (delayMs) await wait();
      return trendsOf(current().list, query, { now: now(), platformName });
    },
  };
}

/** The query as the query API takes it. */
const toRequest = ({ range, action, filters }: TrackerQuery) => ({
  range: range.kind === 'last12' ? 'last_12_months' : range.kind === 'all' ? 'all' : String(range.year),
  filters: {
    ...(filters.platform ? { platform: filters.platform } : {}),
    ...(filters.sourceKind ? { source_kind: filters.sourceKind } : {}),
    ...(filters.topic ? { theme_id: filters.topic } : {}),
    ...(filters.mediaKind ? { media_kind: filters.mediaKind } : {}),
    ...(filters.channel ? { creator: filters.channel } : {}),
    ...(filters.weekday !== undefined ? { weekday: filters.weekday } : {}),
    ...(filters.hour !== undefined ? { hour: filters.hour } : {}),
  },
  ...(action !== 'all' ? { action } : {}),
});

/** The query API answers in snake_case inside an envelope ({ data, evidence, meta }); the page reads camelCase. */
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
function toCamel(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(toCamel);
  if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [camel(k), toCamel(x)]));
  return v;
}
const unwrap = (v: unknown) => toCamel(typeof v === 'object' && v !== null && 'data' in v ? (v as { data: unknown }).data : v);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Whether this browser can show times in that zone. */
function knownZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function toStats(v: unknown): TrackerStats {
  if (!isObject(v) || typeof v.from !== 'string' || typeof v.to !== 'string' || !isObject(v.headline) || !Array.isArray(v.heatmap) || !isObject(v.sources))
    throw new Error('The stats came back in a shape the app doesn’t know.');
  return v as unknown as TrackerStats;
}

function toTrends(v: unknown): TrackerTrends {
  if (!isObject(v) || typeof v.from !== 'string' || !Array.isArray(v.daily) || !Array.isArray(v.months) || !Array.isArray(v.years) || !Array.isArray(v.histogram))
    throw new Error('The trends came back in a shape the app doesn’t know.');
  return v as unknown as TrackerTrends;
}

function toDay(v: unknown): TrackerDay {
  if (!isObject(v) || typeof v.date !== 'string' || !Array.isArray(v.items)) throw new Error('The day came back in a shape the app doesn’t know.');
  return { date: v.date, total: Number(v.total) || v.items.length, friends: Number(v.friends) || 0, private: Number(v.private) || 0, items: v.items as TrackerDay['items'] };
}

/**
 * The query API (A-012; served at `/app/tracker`, search-loop A-046): POST {url}/history_stats, {url}/history_day and
 * {url}/history_trends, the op's params in, its envelope out. With `events` (the plugins' stream), the counts are read
 * again when an import moves: topics wait on themes, records on sessions, a source is adding while its import works.
 */
export function createHttpTrackerStore({
  url,
  headers,
  events,
}: {
  url: string;
  headers?: Record<string, string>;
  events?: (onEvent: (event: { type: string }) => void) => () => void;
}): TrackerStore {
  const base = url.replace(/\/+$/, '');
  const post = async (op: string, body: unknown): Promise<unknown> => {
    const res = await fetch(`${base}/${op}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    await ensureOk(res);
    return res.json();
  };
  return {
    stats: async (query) => toStats(unwrap(await post('history_stats', toRequest(query)))),
    day: async (date, query) => {
      const raw = await post('history_day', { date, ...toRequest(query) });
      const zone = isObject(raw) && isObject(raw.meta) && typeof raw.meta.timezone === 'string' ? raw.meta.timezone : undefined;
      return { ...toDay(unwrap(raw)), ...(zone && knownZone(zone) ? { timeZone: zone } : {}) };
    },
    trends: async ({ period, action, filters }: TrackerTrendsQuery) => {
      const { range: _range, ...rest } = toRequest({ range: { kind: 'all' }, action, filters });
      return toTrends(unwrap(await post('history_trends', { period, ...rest })));
    },
    ...(events ? { changes: (onChange: () => void) => events((e) => (e.type === 'import' || e.type === 'resync') && onChange()) } : {}),
  };
}
