import type {
  MediaKind,
  SourceKind,
  TrackerAction,
  TrackerBar,
  TrackerDay,
  TrackerFilters,
  TrackerPart,
  TrackerQuery,
  TrackerRange,
  TrackerRecord,
  TrackerSource,
  TrackerSplit,
  TrackerStats,
  TrackerTrend,
  TrackerTrends,
  TrackerTrendsQuery,
} from './types';

/*
 * The tracker's stats, worked out from a list of what was consumed. The
 * backend does the same sums over its rollup (A-012); this is the device's
 * stand-in, and the reference for what each number means.
 *
 * Each breakdown leaves out its own filter (the platforms still show every
 * platform while one is picked, so the pick can be changed), and applies the
 * rest. The heatmap, the headline, the records and the trends apply them all.
 * Friends' posts are counted, never named: they're left out of channels and
 * of a day's list.
 */

export type TrackerEvent = {
  id: string;
  /** Epoch ms. */
  at: number;
  platform: string;
  sourceKind: SourceKind;
  mediaKind: MediaKind;
  action: Exclude<TrackerAction, 'all'>;
  topic: string;
  title: string;
  /** The same thing seen again has the same item. */
  item: string;
  /** Who made it (a channel, a handle), where the export says. */
  channel?: string;
  /** A friend's post: counted, never shown. */
  friend?: boolean;
};

export const SOURCE_KIND_NAMES: Record<SourceKind, string> = {
  social: 'Social media',
  streaming: 'Streaming services',
  browsing: 'Browsing',
  news: 'News and traditional media',
  other: 'Other',
};

export const MEDIA_KIND_NAMES: Record<MediaKind, [string, string]> = {
  video: ['video', 'videos'],
  reel: ['reel', 'reels'],
  post: ['post', 'posts'],
  article: ['article', 'articles'],
};

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Monday first, as the bars show them. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** Roughly how long each kind takes, in minutes: exports say what, not for how long. */
export const MINUTES: Record<MediaKind, number> = { video: 7, reel: 0.4, post: 0.15, article: 4 };
/** A gap longer than this ends an estimated session. */
const SESSION_GAP = 30 * 60_000;
const DAY = 86_400_000;

export const dayKey = (t: number | Date) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfDay = (t: number | Date) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);
const earliest = (events: readonly TrackerEvent[]) => events.reduce((m, e) => Math.min(m, e.at), Infinity);
const emptySplit = (): TrackerSplit => ({ platform: [], sourceKind: [] });

/** The days a range covers: whole weeks (Sunday to Saturday) for the heatmap, never past today. */
export function rangeDays(range: TrackerRange, events: readonly TrackerEvent[], now: number): { from: Date; to: Date } {
  const today = startOfDay(now);
  let from: Date;
  let to = today;
  if (range.kind === 'last12') from = addDays(today, -364);
  else if (range.kind === 'year') {
    from = new Date(range.year, 0, 1);
    const end = new Date(range.year, 11, 31);
    to = end < today ? end : today;
  } else from = events.length ? startOfDay(earliest(events)) : addDays(today, -364);
  from = addDays(from, -from.getDay());
  return { from, to };
}

const matches = (e: TrackerEvent, action: TrackerAction, f: TrackerFilters, skip?: keyof TrackerFilters) => {
  if (action !== 'all' && e.action !== action) return false;
  if (skip !== 'platform' && f.platform && e.platform !== f.platform) return false;
  if (skip !== 'sourceKind' && f.sourceKind && e.sourceKind !== f.sourceKind) return false;
  if (skip !== 'topic' && f.topic && e.topic !== f.topic) return false;
  if (skip !== 'mediaKind' && f.mediaKind && e.mediaKind !== f.mediaKind) return false;
  if (skip !== 'channel' && f.channel && (e.friend || e.channel !== f.channel)) return false;
  if (skip !== 'weekday' && f.weekday !== undefined && new Date(e.at).getDay() !== f.weekday) return false;
  if (skip !== 'hour' && f.hour !== undefined && new Date(e.at).getHours() !== f.hour) return false;
  return true;
};

function parts(events: readonly TrackerEvent[], key: (e: TrackerEvent) => string, label: (id: string) => string): TrackerPart[] {
  const counts = new Map<string, number>();
  for (const e of events) counts.set(key(e), (counts.get(key(e)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, label: label(id), count }));
}

const sourceKindName = (id: string) => SOURCE_KIND_NAMES[id as SourceKind] ?? id;

const splitOf = (events: readonly TrackerEvent[], platformName: (id: string) => string): TrackerSplit => ({
  platform: parts(events, (e) => e.platform, platformName),
  sourceKind: parts(events, (e) => e.sourceKind, sourceKindName),
});

/** Each group's share of the last 91 days against its share of the 91 before. */
function trendsOfGroups(groups: Map<string, TrackerEvent[]>, end: number): Map<string, TrackerTrend> {
  const recent = new Map<string, number>();
  const before = new Map<string, number>();
  let totalRecent = 0;
  let totalBefore = 0;
  for (const [id, list] of groups)
    for (const e of list) {
      if (e.at >= end - 91 * DAY) {
        recent.set(id, (recent.get(id) ?? 0) + 1);
        totalRecent++;
      } else if (e.at >= end - 182 * DAY) {
        before.set(id, (before.get(id) ?? 0) + 1);
        totalBefore++;
      }
    }
  const out = new Map<string, TrackerTrend>();
  for (const id of groups.keys()) {
    const r = (recent.get(id) ?? 0) / (totalRecent || 1);
    const b = (before.get(id) ?? 0) / (totalBefore || 1);
    out.set(id, !b && r ? 'new' : r > b * 1.35 && r > 0.02 ? 'rising' : r < b * 0.65 ? 'fading' : 'steady');
  }
  return out;
}

/** Bars by a key, biggest first, each with its split and, with `trendEnd`, whether it's rising or fading. */
function barsBy(
  events: readonly TrackerEvent[],
  key: (e: TrackerEvent) => string | undefined,
  label: (id: string) => string,
  platformName: (id: string) => string,
  trendEnd?: number,
): TrackerBar[] {
  const groups = new Map<string, TrackerEvent[]>();
  for (const e of events) {
    const k = key(e);
    if (k === undefined) continue;
    const g = groups.get(k);
    if (g) g.push(e);
    else groups.set(k, [e]);
  }
  const trend = trendEnd === undefined ? null : trendsOfGroups(groups, trendEnd);
  return [...groups]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([id, list]) => ({ id, label: label(id), count: list.length, split: splitOf(list, platformName), ...(trend ? { trend: trend.get(id) } : {}) }));
}

const short = (key: string) => fromKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export type StatsOptions = {
  now: number;
  platformName: (id: string) => string;
  topicName: (id: string) => string;
  /** Sections that wait on processing (themes, sessions) say so until this time. */
  readyAt?: number;
  /** Sources handed over whose counts aren't in yet. */
  adding?: readonly string[];
};

/** Each source that's in, with the days it covers, oldest first, then those still being added. */
function sourcesOf(all: readonly TrackerEvent[], adding: readonly string[]): TrackerSource[] {
  const spans = new Map<string, [number, number]>();
  for (const e of all) {
    const s = spans.get(e.platform);
    spans.set(e.platform, s ? [Math.min(s[0], e.at), Math.max(s[1], e.at)] : [e.at, e.at]);
  }
  return [
    ...[...spans].sort((a, b) => a[1][0] - b[1][0]).map(([platform, [lo, hi]]): TrackerSource => ({ platform, status: 'ready', from: dayKey(lo), to: dayKey(hi) })),
    ...adding.filter((p) => !spans.has(p)).map((platform): TrackerSource => ({ platform, status: 'adding' })),
  ];
}

export function statsOf(
  all: readonly TrackerEvent[],
  { range, action, filters }: TrackerQuery,
  { now, platformName, topicName, readyAt = 0, adding = [] }: StatsOptions,
): TrackerStats {
  const { from, to } = rangeDays(range, all, now);
  const lo = from.getTime();
  const hi = addDays(to, 1).getTime();
  const inRange = all.filter((e) => e.at >= lo && e.at < hi);
  const shown = inRange.filter((e) => matches(e, action, filters));
  const without = (skip: keyof TrackerFilters) => inRange.filter((e) => matches(e, action, filters, skip));
  const pending = now < readyAt;

  // Per day.
  const heatmap = new Array<number>(daysBetween(from, to) + 1).fill(0);
  for (const e of shown) heatmap[daysBetween(from, startOfDay(e.at))]++;
  let busiest: { date: string; count: number } | null = null;
  let streak = { days: 0, from: -1, to: -1 };
  let run = 0;
  heatmap.forEach((n, i) => {
    if (n > 0 && (!busiest || n > busiest.count)) busiest = { date: dayKey(addDays(from, i)), count: n };
    run = n > 0 ? run + 1 : 0;
    if (run > streak.days) streak = { days: run, from: i - run + 1, to: i };
  });

  const kinds = (['video', 'reel', 'post', 'article'] as MediaKind[]).map((kind) => ({ kind, count: shown.filter((e) => e.mediaKind === kind).length })).filter((k) => k.count);

  // The bar charts.
  const topics = barsBy(without('topic'), (e) => e.topic, topicName, platformName, hi);
  const channels = barsBy(
    without('channel'),
    (e) => (e.friend ? undefined : e.channel),
    (id) => id,
    platformName,
    hi,
  );
  const weekdayBars = barsBy(
    without('weekday'),
    (e) => String(new Date(e.at).getDay()),
    (id) => WEEKDAY_NAMES[Number(id)].slice(0, 3),
    platformName,
  );
  const weekdays = WEEK_ORDER.map((d) => weekdayBars.find((b) => b.id === String(d)) ?? { id: String(d), label: WEEKDAY_NAMES[d].slice(0, 3), count: 0, split: emptySplit() });
  const hourBars = barsBy(
    without('hour'),
    (e) => String(new Date(e.at).getHours()),
    (id) => hourLabel(Number(id)),
    platformName,
  );
  const hours = Array.from({ length: 24 }, (_, h) => hourBars.find((b) => b.id === String(h)) ?? { id: String(h), label: hourLabel(h), count: 0, split: emptySplit() });

  const records: TrackerRecord[] = [];
  if (busiest) {
    const b = busiest as { date: string; count: number };
    records.push({ id: 'busiest', label: 'Most in one day', value: b.count.toLocaleString(), detail: short(b.date), date: b.date });
  }
  if (streak.days > 1)
    records.push({
      id: 'streak',
      label: 'Longest streak',
      value: plural(streak.days, 'day'),
      detail: `${short(dayKey(addDays(from, streak.from)))} to ${short(dayKey(addDays(from, streak.to)))}`,
    });
  const watchedChannels = parts(
    shown.filter((e) => e.channel && !e.friend && e.action === 'watched'),
    (e) => e.channel!,
    (id) => id,
  );
  if (watchedChannels[0])
    records.push({ id: 'channel', label: 'Most-watched channel', value: watchedChannels[0].label, detail: plural(watchedChannels[0].count, 'watch', 'watches') });
  const items = new Map<string, { n: number; title: string }>();
  for (const e of shown) if (e.action === 'watched' && !e.friend) items.set(e.item, { n: (items.get(e.item)?.n ?? 0) + 1, title: e.title });
  const rewatched = [...items.values()].sort((a, b) => b.n - a.n)[0];
  if (rewatched && rewatched.n > 1) records.push({ id: 'rewatched', label: 'Most rewatched', value: `${rewatched.n} times`, detail: rewatched.title });
  if (shown.length) {
    const first = shown.reduce((a, b) => (b.at < a.at ? b : a));
    records.push({ id: 'oldest', label: 'Oldest record here', value: short(dayKey(first.at)), detail: first.friend ? 'A friend’s post' : first.title, date: dayKey(first.at) });
  }
  // The longest run on one topic within one (estimated) session.
  const timeline = [...shown].sort((a, b) => a.at - b.at);
  let deep = { n: 0, topic: '', at: 0 };
  let cur = { n: 0, topic: '', at: 0 };
  timeline.forEach((e, i) => {
    const sameSession = i > 0 && e.at - timeline[i - 1].at <= SESSION_GAP;
    cur = sameSession && e.topic === cur.topic ? { ...cur, n: cur.n + 1 } : { n: 1, topic: e.topic, at: e.at };
    if (cur.n > deep.n) deep = cur;
  });
  if (deep.n > 2)
    records.push({
      id: 'rabbit-hole',
      label: 'Deepest rabbit hole',
      value: `${deep.n} in a row`,
      detail: `${topicName(deep.topic)}, ${short(dayKey(deep.at))}`,
      date: dayKey(deep.at),
      estimated: true,
    });

  return {
    from: dayKey(from),
    to: dayKey(to),
    basis: 'export',
    years: [...new Set(all.map((e) => new Date(e.at).getFullYear()))].sort((a, b) => b - a),
    sourcesIn: sourcesOf(all, adding),
    headline: {
      total: shown.length,
      kinds,
      daysActive: heatmap.filter((n) => n > 0).length,
      longestStreak: streak.days ? { days: streak.days, from: dayKey(addDays(from, streak.from)), to: dayKey(addDays(from, streak.to)) } : { days: 0 },
      busiestDay: busiest,
      estMinutes: Math.round(shown.reduce((m, e) => m + MINUTES[e.mediaKind], 0)),
    },
    heatmap,
    bars: {
      topics: pending ? { status: 'pending', reason: 'Topics are still being worked out from what you watched.' } : { status: 'ready', data: topics },
      channels: { status: 'ready', data: channels },
      weekdays,
      hours,
    },
    sources: {
      platforms: parts(without('platform'), (e) => e.platform, platformName),
      kinds: parts(without('sourceKind'), (e) => e.sourceKind, sourceKindName),
    },
    records: pending ? { status: 'pending', reason: 'Records come once your sessions are estimated.' } : { status: 'ready', data: records },
  };
}

/** What was consumed on one day, as the page lists it: friends' posts as a count only. */
export function dayOf(all: readonly TrackerEvent[], date: string, { action, filters }: TrackerQuery, topicName: (id: string) => string): TrackerDay {
  const lo = fromKey(date).getTime();
  const hi = addDays(fromKey(date), 1).getTime();
  const that = all.filter((e) => e.at >= lo && e.at < hi && matches(e, action, filters)).sort((a, b) => a.at - b.at);
  const own = that.filter((e) => !e.friend);
  return {
    date,
    total: that.length,
    friends: that.length - own.length,
    private: 0,
    items: own.slice(0, 200).map((e) => ({
      id: e.id,
      at: new Date(e.at).toISOString(),
      title: e.title,
      platform: e.platform,
      mediaKind: e.mediaKind,
      action: e.action,
      topic: topicName(e.topic),
      ...(e.channel ? { channel: e.channel } : {}),
    })),
  };
}

const PERIOD_DAYS = { last_month: 30, last_3_months: 91, last_12_months: 365 } as const;
const monthKey = (t: number | Date) => dayKey(t).slice(0, 7);
const minutesOf = (events: readonly TrackerEvent[]) => Math.round(events.reduce((m, e) => m + MINUTES[e.mediaKind], 0));

/** The advanced section: per day, per month and per year over its period, how busy days were, and the span before. */
export function trendsOf(
  all: readonly TrackerEvent[],
  { period, action, filters }: TrackerTrendsQuery,
  { now, platformName }: Pick<StatsOptions, 'now' | 'platformName'>,
): TrackerTrends {
  const today = startOfDay(now);
  const span = period === 'all' ? null : PERIOD_DAYS[period];
  const from = span ? addDays(today, -(span - 1)) : all.length ? startOfDay(earliest(all)) : addDays(today, -364);
  const days = daysBetween(from, today) + 1;
  const lo = from.getTime();
  const hi = addDays(today, 1).getTime();
  const matching = all.filter((e) => matches(e, action, filters));
  const shown = matching.filter((e) => e.at >= lo && e.at < hi);

  const daily = Array.from({ length: days }, () => ({ count: 0, minutes: 0 }));
  for (const e of shown) {
    const d = daily[daysBetween(from, startOfDay(e.at))];
    d.count++;
    d.minutes += MINUTES[e.mediaKind];
  }
  daily.forEach((d) => (d.minutes = Math.round(d.minutes)));

  const byMonth = new Map<string, TrackerEvent[]>();
  for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= today; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) byMonth.set(monthKey(d), []);
  for (const e of shown) byMonth.get(monthKey(e.at))?.push(e);
  const months = [...byMonth].map(([month, list]) => ({ month, count: list.length, minutes: minutesOf(list), split: splitOf(list, platformName) }));

  const years: TrackerTrends['years'] = [];
  daily.forEach((d, i) => {
    const year = addDays(from, i).getFullYear();
    let y = years[years.length - 1];
    if (!y || y.year !== year) years.push((y = { year, count: 0, minutes: 0, daysActive: 0, days: 0 }));
    y.count += d.count;
    y.minutes += d.minutes;
    y.days++;
    if (d.count) y.daysActive++;
  });

  // Buckets of the count per day: nothing, then steps of 5, 10 or 25.
  const max = Math.max(0, ...daily.map((d) => d.count));
  const step = max <= 40 ? 5 : max <= 100 ? 10 : 25;
  const histogram = [{ label: '0', days: daily.filter((d) => !d.count).length }];
  for (let a = 1; a <= max; a = a === 1 ? step : a + step) {
    const b = a === 1 ? step - 1 : a + step - 1;
    histogram.push({ label: a === b ? String(a) : `${a}–${b}`, days: daily.filter((d) => d.count >= a && d.count <= b).length });
  }

  let previous: TrackerTrends['previous'] = null;
  if (span) {
    const plo = addDays(from, -span).getTime();
    const before = matching.filter((e) => e.at >= plo && e.at < lo);
    previous = { count: before.length, minutes: minutesOf(before) };
  }

  return { from: dayKey(from), to: dayKey(today), daily, months, years, histogram, previous };
}
