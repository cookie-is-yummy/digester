import type { MediaKind, SourceKind, TrackerAction, TrackerDay, TrackerFilters, TrackerPart, TrackerQuery, TrackerRange, TrackerRecord, TrackerStats, TrackerTopic } from './types';

/*
 * The tracker's stats, worked out from a list of what was consumed. The
 * backend does the same sums over `consumption_daily` (A-012); this is the
 * device's stand-in, and the reference for what each number means.
 *
 * Each breakdown leaves out its own filter (the platforms still show every
 * platform while one is picked, so the pick can be changed), and applies the
 * rest. The heatmap, the headline and the records apply them all.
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
  /** Who made it (a channel), where the export says. */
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

/** Roughly how long each kind takes, in minutes: exports say what, not for how long. */
const MINUTES: Record<MediaKind, number> = { video: 7, reel: 0.4, post: 0.15, article: 4 };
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
  } else from = events.length ? startOfDay(Math.min(...events.map((e) => e.at))) : addDays(today, -364);
  from = addDays(from, -from.getDay());
  return { from, to };
}

const matches = (e: TrackerEvent, action: TrackerAction, f: TrackerFilters, skip?: keyof TrackerFilters) =>
  (action === 'all' || e.action === action) &&
  (skip === 'platform' || !f.platform || e.platform === f.platform) &&
  (skip === 'sourceKind' || !f.sourceKind || e.sourceKind === f.sourceKind) &&
  (skip === 'topic' || !f.topic || e.topic === f.topic) &&
  (skip === 'mediaKind' || !f.mediaKind || e.mediaKind === f.mediaKind);

function parts(events: readonly TrackerEvent[], key: (e: TrackerEvent) => string, label: (id: string) => string): TrackerPart[] {
  const counts = new Map<string, number>();
  for (const e of events) counts.set(key(e), (counts.get(key(e)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, label: label(id), count }));
}

const short = (key: string) => fromKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export type StatsOptions = {
  now: number;
  platformName: (id: string) => string;
  topicName: (id: string) => string;
  /** Sections that wait on processing (themes, sessions) say so until this time. */
  readyAt?: number;
};

export function statsOf(all: readonly TrackerEvent[], { range, action, filters }: TrackerQuery, { now, platformName, topicName, readyAt = 0 }: StatsOptions): TrackerStats {
  const { from, to } = rangeDays(range, all, now);
  const lo = from.getTime();
  const hi = addDays(to, 1).getTime();
  const inRange = all.filter((e) => e.at >= lo && e.at < hi);
  const shown = inRange.filter((e) => matches(e, action, filters));
  const pending = now < readyAt;

  // Per day.
  const days = Math.round((hi - lo) / DAY);
  const heatmap = new Array<number>(days).fill(0);
  for (const e of shown) heatmap[Math.round((startOfDay(e.at).getTime() - lo) / DAY)]++;
  let busiest: { date: string; count: number } | null = null;
  let streak = { days: 0, from: -1, to: -1 };
  let run = 0;
  heatmap.forEach((n, i) => {
    if (n > 0 && (!busiest || n > busiest.count)) busiest = { date: dayKey(addDays(from, i)), count: n };
    run = n > 0 ? run + 1 : 0;
    if (run > streak.days) streak = { days: run, from: i - run + 1, to: i };
  });

  const kinds = (['video', 'reel', 'post', 'article'] as MediaKind[]).map((kind) => ({ kind, count: shown.filter((e) => e.mediaKind === kind).length })).filter((k) => k.count);

  // Topics, rising or fading over the last three months against the three before.
  const forTopics = inRange.filter((e) => matches(e, action, filters, 'topic'));
  const end = hi;
  const recent = new Map<string, number>();
  const before = new Map<string, number>();
  for (const e of forTopics) {
    if (e.at >= end - 91 * DAY) recent.set(e.topic, (recent.get(e.topic) ?? 0) + 1);
    else if (e.at >= end - 182 * DAY) before.set(e.topic, (before.get(e.topic) ?? 0) + 1);
  }
  const totalRecent = [...recent.values()].reduce((a, b) => a + b, 0) || 1;
  const totalBefore = [...before.values()].reduce((a, b) => a + b, 0) || 1;
  const topics: TrackerTopic[] = parts(forTopics, (e) => e.topic, topicName).map((p) => {
    const r = (recent.get(p.id) ?? 0) / totalRecent;
    const b = (before.get(p.id) ?? 0) / totalBefore;
    const trend = !b && r ? 'new' : r > b * 1.35 && r > 0.02 ? 'rising' : r < b * 0.65 ? 'fading' : 'steady';
    return { id: p.id, name: p.label, count: p.count, trend };
  });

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
  const channels = parts(
    shown.filter((e) => e.channel && e.action === 'watched'),
    (e) => e.channel!,
    (id) => id,
  );
  if (channels[0]) records.push({ id: 'channel', label: 'Most-watched channel', value: channels[0].label, detail: plural(channels[0].count, 'video') });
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
    headline: {
      total: shown.length,
      kinds,
      daysActive: heatmap.filter((n) => n > 0).length,
      longestStreak: streak.days ? { days: streak.days, from: dayKey(addDays(from, streak.from)), to: dayKey(addDays(from, streak.to)) } : { days: 0 },
      busiestDay: busiest,
      estMinutes: Math.round(shown.reduce((m, e) => m + MINUTES[e.mediaKind], 0)),
    },
    heatmap,
    topics: pending ? { status: 'pending', reason: 'Topics are still being worked out from what you watched.' } : { status: 'ready', data: topics },
    sources: {
      platforms: parts(
        inRange.filter((e) => matches(e, action, filters, 'platform')),
        (e) => e.platform,
        platformName,
      ),
      kinds: parts(
        inRange.filter((e) => matches(e, action, filters, 'sourceKind')),
        (e) => e.sourceKind,
        (id) => SOURCE_KIND_NAMES[id as SourceKind] ?? id,
      ),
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
    items: own
      .slice(0, 200)
      .map((e) => ({ id: e.id, at: new Date(e.at).toISOString(), title: e.title, platform: e.platform, mediaKind: e.mediaKind, action: e.action, topic: topicName(e.topic) })),
  };
}
