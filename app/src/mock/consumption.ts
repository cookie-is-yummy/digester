import type { MediaKind, SourceKind, TrackerAction } from '../tracker/types';
import type { TrackerEvent } from '../tracker/stats';

/*
 * A stand-in consumption history for the tracker: about eighteen months of
 * made-up watching, saving, sharing and liking, dated back from now, from a
 * fixed seed so it's the same on every load. The titles and channel names
 * are invented; nobody's real history. Its shape follows what the exports
 * give (04-intake.md): YouTube's watch history has every watch with its
 * channel; Instagram's export has views only for its last ~10 days, so
 * before that Instagram shows saves, likes and shares.
 */

export type Topic = { id: string; name: string; titles: string[]; channels: string[]; platforms: [string, number][]; weight: (monthsAgo: number) => number };

export const yt = (n: number): [string, number] => ['youtube', n];
export const ig = (n: number): [string, number] => ['instagram', n];
export const tt = (n: number): [string, number] => ['tiktok', n];
export const web = (n: number): [string, number] => ['web', n];
export const news = (n: number): [string, number] => ['news', n];
export const vimeo = (n: number): [string, number] => ['vimeo', n];
export const x = (n: number): [string, number] => ['x', n];
export const twitch = (n: number): [string, number] => ['twitch', n];

/** Steady, growing toward now, or fading. */
export const steady = (w: number) => () => w;
export const rising =
  (w: number, from = 8) =>
  (m: number) =>
    m > from ? w * 0.15 : w * (1 - (m / from) * 0.85);
export const fading = (w: number) => (m: number) => w * Math.min(1, 0.2 + m / 10);

export const TOPICS: Topic[] = [
  {
    id: 'gaming',
    name: 'gaming',
    titles: [
      'Any% route breakdown, frame by frame',
      'Every boss ranked by how unfair it is',
      'I played the cosiest farming game for 100 days',
      'Why this level design works',
      'Speedrun world record explained',
    ],
    channels: ['Frame Perfect', 'Cosy Corner Games', 'Level Notes'],
    platforms: [yt(8), tt(2), x(1)],
    weight: fading(14),
  },
  {
    id: 'art',
    name: 'art',
    titles: ['Gouache landscape in 20 minutes', 'Sketchbook tour, one year', 'How to see colour temperature', 'Ink wash trees, step by step', 'Painting light through windows'],
    channels: ['Paper and Pigment', 'Studio Hours'],
    platforms: [ig(6), yt(4), tt(2)],
    weight: steady(12),
  },
  {
    id: 'reality-tv',
    name: 'reality tv',
    titles: ['The most chaotic dinner party episode', 'Reunion recap: who was right', 'Every challenge, ranked', 'Behind the scenes of the villa'],
    channels: ['Recap Room'],
    platforms: [tt(5), ig(4), yt(2)],
    weight: steady(10),
  },
  {
    id: 'economics',
    name: 'economics',
    titles: ['Why rent keeps rising, in five charts', 'Inflation explained with a sandwich', 'What a central bank actually does', 'The economics of airline seats'],
    channels: ['Margin Notes', 'Supply Side Up'],
    platforms: [yt(6), news(3), web(1)],
    weight: rising(10, 10),
  },
  {
    id: 'programming',
    name: 'programming',
    titles: [
      'Build a tiny database from scratch',
      'Rust ownership in 12 minutes',
      'Why your React app re-renders',
      'Writing a ray tracer in a weekend',
      'Git internals you actually need',
    ],
    channels: ['Compile Time', 'Byte Garden'],
    platforms: [yt(7), web(3), x(1)],
    weight: steady(9),
  },
  {
    id: 'math',
    name: 'math',
    titles: ['The most beautiful proof I know', 'Linear algebra, visually', 'Why eigenvectors matter', 'A puzzle that broke the internet, solved'],
    channels: ['Proof Sketch', 'Grid Paper'],
    platforms: [yt(9), web(1)],
    weight: rising(8, 6),
  },
  {
    id: 'physics',
    name: 'physics',
    titles: ['What is a field, really?', 'Building a cloud chamber at home', 'Why the sky is blue, properly', 'Orbits explained with a bucket'],
    channels: ['Lab Notes', 'Small Forces'],
    platforms: [yt(8), web(1)],
    weight: steady(6),
  },
  {
    id: 'animation',
    name: 'animation',
    titles: [
      '12 principles of animation, in one short',
      'How this short film was lit',
      'Low-poly character in Blender',
      'Timing and spacing for walk cycles',
      'Stylised shading breakdown',
    ],
    channels: ['Keyframe Club', 'Open Shorts'],
    platforms: [yt(6), ig(3), vimeo(2)],
    weight: rising(9, 6),
  },
  {
    id: 'biology',
    name: 'biology',
    titles: ['How a cell divides, animated', 'The strangest animal in the deep sea', 'Why octopuses are so clever'],
    channels: ['Tide Pool'],
    platforms: [yt(6), ig(2)],
    weight: steady(4),
  },
  {
    id: 'documentaries',
    name: 'documentaries',
    titles: ['A year on a remote island', 'The people who keep the lighthouses', 'Inside a working shipyard'],
    channels: ['Long View'],
    platforms: [yt(5), vimeo(4)],
    weight: steady(3),
  },
  {
    id: 'comedy',
    name: 'comedy',
    titles: ['Stand-up set about flat-pack furniture', 'When the group chat plans a trip', 'Sketch: the overly honest waiter'],
    channels: ['Short Laughs'],
    platforms: [tt(6), ig(4), yt(2)],
    weight: steady(4),
  },
  {
    id: 'research',
    name: 'research',
    titles: ['How to read a paper in an evening', 'A new result on sleep and memory', 'What replication actually means'],
    channels: [],
    platforms: [web(5), news(3)],
    weight: rising(2.5, 5),
  },
  {
    id: 'chinese',
    name: 'chinese',
    titles: ['Tones practice, ten minutes a day', 'Ordering food in Mandarin', '100 everyday characters'],
    channels: ['Daily Tones'],
    platforms: [yt(5), ig(2)],
    weight: steady(2),
  },
  {
    id: 'tourism',
    name: 'tourism',
    titles: ['Three days in a mountain town', 'The best night markets, ranked', 'Travelling by sleeper train'],
    channels: ['Slow Routes'],
    platforms: [ig(5), yt(3), tt(2)],
    weight: steady(1.6),
  },
  {
    id: 'planes',
    name: 'planes',
    titles: ['Why planes fly the routes they do', 'Cockpit view: landing in fog', 'How a jet engine starts'],
    channels: ['Flight Deck'],
    platforms: [yt(8)],
    weight: steady(1.2),
  },
  {
    id: 'politics',
    name: 'politics',
    titles: ['How a bill becomes law, briefly', 'What changed in this week’s budget'],
    channels: [],
    platforms: [news(6), x(3)],
    weight: steady(0.8),
  },
  {
    id: 'dance',
    name: 'dance',
    titles: ['Learn this routine in 8 counts', 'Footwork basics for beginners'],
    channels: ['Count of Eight'],
    platforms: [tt(6), ig(3)],
    weight: steady(0.6),
  },
];

export const TOPIC_NAME: Record<string, string> = Object.fromEntries(TOPICS.map((t) => [t.id, t.name]));

/** Where a platform's media come from, and what it is. */
const PLATFORMS: Record<string, { platform: string; sourceKind: SourceKind; kinds: [MediaKind, number][] }> = {
  youtube: {
    platform: 'youtube',
    sourceKind: 'streaming',
    kinds: [
      ['video', 85],
      ['reel', 15],
    ],
  },
  instagram: {
    platform: 'instagram',
    sourceKind: 'social',
    kinds: [
      ['reel', 70],
      ['post', 30],
    ],
  },
  tiktok: { platform: 'tiktok', sourceKind: 'social', kinds: [['reel', 1]] },
  x: { platform: 'x', sourceKind: 'social', kinds: [['post', 1]] },
  vimeo: { platform: 'vimeo', sourceKind: 'streaming', kinds: [['video', 1]] },
  twitch: {
    platform: 'twitch',
    sourceKind: 'streaming',
    kinds: [
      ['video', 60],
      ['reel', 40],
    ],
  },
  web: { platform: 'web', sourceKind: 'browsing', kinds: [['article', 1]] },
  news: { platform: 'web', sourceKind: 'news', kinds: [['article', 1]] },
};

/** A small fixed-seed random generator (mulberry32). */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(r: () => number, items: readonly [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let n = r() * total;
  for (const [v, w] of items) if ((n -= w) <= 0) return v;
  return items[items.length - 1][0];
}

/** How busy each stretch was: quieter long ago, much busier over the last five months. */
function busyness(daysAgo: number): number {
  if (daysAgo < 150) return 15 + 7 * Math.sin(daysAgo / 9);
  if (daysAgo < 200) return 6;
  if (daysAgo < 330) return 2.4;
  if (daysAgo < 380) return 4.5;
  return 3;
}

/** A channel as each platform names it: YouTube and Vimeo by name, the rest by handle. */
const channelOn = (platform: string, name: string) => (platform === 'youtube' || platform === 'vimeo' ? name : `@${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}`);

/** Other videos on the same idea: the same title with a different ending. */
const SUFFIXES = ['', ' (part 2)', ', revisited', ' in 60 seconds', ', explained', ' (live)', ': the follow-up', ', a beginner’s take'];

/** The hour a thing was seen: mostly evenings, some lunchtimes, a few late nights. */
const HOURS: [number, number][] = [
  [7, 2],
  [8, 3],
  [9, 1],
  [12, 4],
  [13, 3],
  [17, 3],
  [18, 4],
  [19, 6],
  [20, 8],
  [21, 9],
  [22, 7],
  [23, 4],
  [0, 2],
  [1, 1],
];

export function makeConsumption({
  now = Date.now(),
  days = 540,
  seed = 7,
  topics = TOPICS,
}: { now?: number; days?: number; seed?: number; topics?: readonly Topic[] } = {}): TrackerEvent[] {
  const r = seeded(seed);
  const events: TrackerEvent[] = [];
  const today = new Date(now);
  let n = 0;
  for (let ago = days; ago >= 0; ago--) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    // Some days nothing at all, more of them when things were quiet.
    const quiet = busyness(ago) < 5;
    if (r() < (quiet ? 0.58 : 0.08)) continue;
    const count = Math.max(0, Math.round(busyness(ago) * (weekend ? 1.35 : 1) * (0.35 + r() * 1.3)));
    const months = ago / 30.4;
    const topicWeights = topics.map((t): [Topic, number] => [t, t.weight(months)]);
    // A session or two a day, each mostly on one or two topics (rabbit holes).
    let left = count;
    while (left > 0) {
      const size = Math.min(left, 1 + Math.floor(r() * 14));
      left -= size;
      const hour = pickWeighted(r, HOURS);
      let at = day.getTime() + hour * 3_600_000 + Math.floor(r() * 50) * 60_000;
      let topic = pickWeighted(r, topicWeights);
      for (let i = 0; i < size; i++) {
        if (i > 0 && r() < 0.3) topic = pickWeighted(r, topicWeights);
        const source = PLATFORMS[pickWeighted(r, topic.platforms)];
        const kind = pickWeighted(r, source.kinds);
        // What the export says was done: Instagram's views only for its last ten days.
        const igViews = source.platform !== 'instagram' || ago <= 10;
        const action: Exclude<TrackerAction, 'all'> = igViews
          ? pickWeighted(r, [
              ['watched', 88],
              ['liked', 6],
              ['saved', 4],
              ['shared', 2],
            ])
          : pickWeighted(r, [
              ['liked', 58],
              ['saved', 27],
              ['shared', 15],
            ]);
        const itemNo = Math.floor(r() * (topic.titles.length * 40));
        const title = topic.titles[itemNo % topic.titles.length];
        const friend = source.platform === 'instagram' && r() < 0.07;
        events.push({
          id: `ev_${++n}`,
          at,
          platform: source.platform,
          sourceKind: source.sourceKind,
          mediaKind: kind,
          action,
          topic: topic.id,
          title: `${title}${SUFFIXES[Math.floor(itemNo / topic.titles.length) % SUFFIXES.length]}`,
          item: `${topic.id}:${itemNo}`,
          channel: friend || !topic.channels.length || source.platform === 'web' ? undefined : channelOn(source.platform, topic.channels[itemNo % topic.channels.length]),
          friend: friend || undefined,
        });
        at += (kind === 'video' ? 4 + r() * 10 : kind === 'article' ? 3 + r() * 6 : 0.3 + r() * 1.5) * 60_000;
      }
    }
  }
  return events;
}
