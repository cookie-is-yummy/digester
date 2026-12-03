import { dayOf, statsOf, type StatsOptions, type TrackerEvent } from './stats';
import type { TrackerDay, TrackerQuery, TrackerStats, TrackerStore } from './types';

/*
 * Where the tracker's numbers come from. Both stores answer the same
 * TrackerStore, so the page doesn't change when the place does:
 *
 * - On this device: createLocalTrackerStore, counting over a list of events
 *   (the synthetic history, for now).
 * - The backend: createHttpTrackerStore, the query API's `history_stats` and
 *   `history_day` (A-012).
 */

/**
 * Counts over `events` on this device. `readyIn` holds back the sections
 * that wait on processing (topics, records) for that long after the store is
 * made, so the page shows them filling in as it would after an upload.
 */
export function createLocalTrackerStore({
  events,
  platformName,
  topicName,
  readyIn = 0,
  delayMs = 0,
  now = () => Date.now(),
}: {
  events: readonly TrackerEvent[];
  platformName: StatsOptions['platformName'];
  topicName: StatsOptions['topicName'];
  readyIn?: number;
  delayMs?: number;
  now?: () => number;
}): TrackerStore {
  const readyAt = now() + readyIn;
  const wait = () => new Promise<void>((done) => setTimeout(done, delayMs));
  return {
    stats: async (query) => {
      if (delayMs) await wait();
      return statsOf(events, query, { now: now(), platformName, topicName, readyAt });
    },
    day: async (date, query) => {
      if (delayMs) await wait();
      return dayOf(events, date, query, topicName);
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

function toStats(v: unknown): TrackerStats {
  if (!isObject(v) || typeof v.from !== 'string' || typeof v.to !== 'string' || !isObject(v.headline) || !Array.isArray(v.heatmap) || !isObject(v.sources))
    throw new Error('The stats came back in a shape the app doesn’t know.');
  return v as unknown as TrackerStats;
}

function toDay(v: unknown): TrackerDay {
  if (!isObject(v) || typeof v.date !== 'string' || !Array.isArray(v.items)) throw new Error('The day came back in a shape the app doesn’t know.');
  return { date: v.date, total: Number(v.total) || v.items.length, friends: Number(v.friends) || 0, items: v.items as TrackerDay['items'] };
}

/** The query API (A-012): POST {url}/history_stats and {url}/history_day, the op's params in, its envelope out. */
export function createHttpTrackerStore({ url, headers }: { url: string; headers?: Record<string, string> }): TrackerStore {
  const base = url.replace(/\/+$/, '');
  const post = async (op: string, body: unknown): Promise<unknown> => {
    const res = await fetch(`${base}/${op}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let reason = `The server answered ${res.status}.`;
      try {
        const err: unknown = await res.json();
        if (isObject(err) && typeof err.error === 'string') reason = err.error;
      } catch {
        // No reason given.
      }
      throw new Error(reason);
    }
    return res.json();
  };
  return {
    stats: async (query) => toStats(unwrap(await post('history_stats', toRequest(query)))),
    day: async (date, query) => toDay(unwrap(await post('history_day', { date, ...toRequest(query) }))),
  };
}
