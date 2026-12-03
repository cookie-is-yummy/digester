/*
 * The tracker (A-012): the person's consumption history as stats
 * they can explore. Every part of the page is a filter on the rest; the
 * backend answers with counts (the query API's `history_stats`,
 * `history_day` and `history_trends`), so a page load costs no model calls.
 *
 * These follow A-012's ops (`05-processor.md` › Query API), read as
 * camelCase; they're generated from `schema/query.py` once it exists.
 */

/** Which days the page covers. */
export type TrackerRange = { kind: 'last12' } | { kind: 'all' } | { kind: 'year'; year: number };

/** What's counted: everything, or one kind of interaction. */
export type TrackerAction = 'all' | 'watched' | 'saved' | 'shared' | 'liked';

export type MediaKind = 'video' | 'reel' | 'post' | 'article';

/** The kind of place media came from. */
export type SourceKind = 'social' | 'streaming' | 'browsing' | 'news' | 'other';

/** What the page is narrowed to; each is set by clicking that part of the page. */
export type TrackerFilters = {
  platform?: string;
  sourceKind?: SourceKind;
  topic?: string;
  mediaKind?: MediaKind;
  /** A creator's handle or channel name. */
  channel?: string;
  /** 0 is Sunday. */
  weekday?: number;
  /** 0–23, local time. */
  hour?: number;
};

export type TrackerQuery = { range: TrackerRange; action: TrackerAction; filters: TrackerFilters };

/** A section that depends on processing not yet done says so, and fills in later. */
export type Section<T> = { status: 'ready'; data: T } | { status: 'pending'; reason: string };

/** Where a number comes from: the exports (estimated where it's about time), the app's own measurement, or both. */
export type TrackerBasis = 'export' | 'measured' | 'mixed';

export type TrackerTrend = 'new' | 'rising' | 'steady' | 'fading';

/** A part of a breakdown (a platform, a kind of source). */
export type TrackerPart = { id: string; label: string; count: number };

/** How a bar splits by where it came from, for bars coloured by platform or kind of source. */
export type TrackerSplit = { platform: TrackerPart[]; sourceKind: TrackerPart[] };

/** One column of a bar chart (a topic, a channel, a weekday, an hour). */
export type TrackerBar = { id: string; label: string; count: number; trend?: TrackerTrend; split: TrackerSplit };

/** The bar charts the page can show in one place, picked from its heading. */
export type TrackerBarKind = 'topics' | 'channels' | 'weekdays' | 'hours';

export type TrackerRecord = {
  id: string;
  label: string;
  /** The record itself, as shown large ("41", "12 days"). */
  value: string;
  /** What it was, or when ("on 14 Aug", "Pixel Lab"). */
  detail?: string;
  /** The day it happened, if it was one day: clicking it opens that day. */
  date?: string;
  /** Worked out from estimates (sessions, minutes). */
  estimated?: boolean;
};

/**
 * Each source the person has handed over (an export, a Takeout), and
 * whether its counts are in yet. A new one (TikTok, after YouTube and
 * Instagram) shows as being added while the rest stay as they are.
 */
export type TrackerSource = { platform: string; status: 'ready' | 'adding'; from?: string; to?: string; /** Its name, from the backend (A-046). */ label?: string };

export type TrackerStats = {
  /** The first and last day covered, as YYYY-MM-DD. */
  from: string;
  to: string;
  basis: TrackerBasis;
  /** Years there's anything in, newest first, for the range menu. */
  years: number[];
  sourcesIn: TrackerSource[];
  headline: {
    total: number;
    kinds: { kind: MediaKind; count: number }[];
    daysActive: number;
    longestStreak: { days: number; from?: string; to?: string };
    busiestDay: { date: string; count: number } | null;
    /** Estimated from what kind of media it was (exports have no minutes). */
    estMinutes: number;
  };
  /** One count per day from `from` to `to`. */
  heatmap: number[];
  bars: { topics: Section<TrackerBar[]>; channels: Section<TrackerBar[]>; weekdays: TrackerBar[]; hours: TrackerBar[] };
  sources: { platforms: TrackerPart[]; kinds: TrackerPart[] };
  records: Section<TrackerRecord[]>;
};

export type TrackerDayItem = {
  id: string;
  /** ISO time. */
  at: string;
  title: string;
  platform: string;
  mediaKind: MediaKind;
  action: Exclude<TrackerAction, 'all'>;
  topic?: string;
  channel?: string;
  url?: string;
};

export type TrackerDay = {
  date: string;
  total: number;
  items: TrackerDayItem[];
  /** Friends' posts that day: a count only, never what they were (07-privacy-and-safety.md). */
  friends: number;
  /** Items hidden under the privacy level that day: a count only (A-046). */
  private: number;
  /** The person's own time zone, which the day and its times are in (the backend's `meta.timezone`); else this device's. */
  timeZone?: string;
};

/** The advanced section's own span: its trends read best over everything. */
export type TrendPeriod = 'last_month' | 'last_3_months' | 'last_12_months' | 'all';

export type TrackerTrendsQuery = { period: TrendPeriod; action: TrackerAction; filters: TrackerFilters };

/** How things changed over time, for the advanced section. */
export type TrackerTrends = {
  from: string;
  to: string;
  /** Per day from `from` to `to`: how many, and estimated minutes. */
  daily: { count: number; minutes: number }[];
  /** Per calendar month (YYYY-MM), oldest first, with its split by source. */
  months: { month: string; count: number; minutes: number; split: TrackerSplit }[];
  /** Per calendar year, oldest first. */
  years: { year: number; count: number; minutes: number; daysActive: number; days: number }[];
  /** How many days had how much: buckets of the count per day, days with nothing first. */
  histogram: { label: string; days: number }[];
  /** The same span just before this one, for "up or down". Null for all time. */
  previous: { count: number; minutes: number } | null;
};

/** Where the stats come from: the backend's query API, or this device's stand-in. */
export type TrackerStore = {
  stats: (query: TrackerQuery) => Promise<TrackerStats>;
  day: (date: string, query: TrackerQuery) => Promise<TrackerDay>;
  trends: (query: TrackerTrendsQuery) => Promise<TrackerTrends>;
  /**
   * Calls back when the counts may have changed (an import's stage moved),
   * so the page reads them again; returns how to stop. A store without it is
   * read again on a timer while anything waits.
   */
  changes?: (onChange: () => void) => () => void;
};
