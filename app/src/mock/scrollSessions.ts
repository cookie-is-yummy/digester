import type { EmbedItem } from '../components/embed/types';
import type { DigestInline, DigestRef, DigestSection, LinkedChat, SessionDuration } from '../components/history/types';
import type { ScrollSessionRecord, SessionDigestRecord } from '../history/types';
import { FEED_RESULTS, OUTSIDE_RESULTS } from './feedResults';

/*
 * Stand-in scroll sessions for the session history: the self-feed's public
 * stand-in results (feedResults.ts), mixed into sessions of different sizes
 * and kinds, dated back from now, each with a made-up digest of the kind the
 * agent would write, as the records a history store keeps
 * (history/types.ts). Nobody's watch history; the chats that aren't in the
 * workspace seed (mock/workspace.ts) are made up too.
 */
/** The items with these ids from `byId`, each given an id of its own within the session (one item can be watched in several sessions). */
function pick(byId: ReadonlyMap<string, EmbedItem>, session: string, ids: readonly string[]): EmbedItem[] {
  return ids.flatMap((id, k) => {
    const item = byId.get(id);
    return item ? [{ ...item, id: `${session}-${k}-${id}` }] : [];
  });
}

export const text = (t: string): DigestInline => ({ type: 'text', text: t });
export const cite = (t: string, ref: DigestRef): DigestInline => ({ type: 'cite', text: t, ref });
export const chip = (label: string, ref: DigestRef): DigestInline => ({ type: 'chip', label, ref });
export const chat = (chatId: string): DigestRef => ({ kind: 'chat', chatId });
export const PERSONAL: DigestRef = { kind: 'personal' };
export const para = (...inlines: (string | DigestInline)[]) => ({ inlines: inlines.map((i) => (typeof i === 'string' ? text(i) : i)) });

/** Points to the first time the stand-in result `id` was watched in the session. */
export type ItemRef = (id: string) => DigestRef;

/** What the stand-in processor wrote. */
export type MockDigest = { title: string; sections: DigestSection[] };

export type HistoryPlan = {
  daysAgo: number;
  hour: number;
  minute: number;
  ids: readonly string[];
  duration: SessionDuration;
  chats?: LinkedChat[];
  digest: (item: ItemRef) => MockDigest;
};

/** Estimated sessions say what they were worked out from. */
export const FROM_EXPORT = 'Estimated from the times in your watch history export';

/** A long, late session: fifty things, round and round the same few. */
const LONG_RUN: readonly string[] = Array.from({ length: 50 }, (_, k) => ['r2', 'r6', 'r9', 'r3', 'r1', 'r7', 'o2', 'r2', 'r6', 'r12', 'r8', 'r13'][k % 12]);

/** Newest first. */
const PLAN: readonly HistoryPlan[] = [
  {
    daysAgo: 0,
    hour: 9,
    minute: 40,
    ids: ['r1', 'o1', 'r9', 'r2', 'r6'],
    duration: { minutes: 32, estimated: true, basis: FROM_EXPORT },
    chats: [
      { id: 'd1', title: 'How is the toon shading in this animation done?' },
      { id: 'r3', title: 'Easy Blender tutorials' },
    ],
    digest: (item) => ({
      title: 'Blender short films and stylised animation',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [
            para('In this session you spent about half an hour on five things: two Blender open movies, a stylised animation test, an Instagram post and a TikTok.'),
            para('You mainly watched character animation, and stayed longest on ', cite('Sprite Fright', item('r1')), '.'),
            para('Both open movies have been added to your saved list, and I’ve marked down a growing interest in stylised characters in your ', cite('personal context.', PERSONAL)),
          ],
        },
        {
          id: 'deep-dive',
          heading: 'Deep Dive',
          paragraphs: [
            para(cite('Sprite Fright', item('r1')), ' and ', cite('Agent 327', item('o1')), ' both come from the Blender Studio, which shares its production files alongside the films.', chip('blender', item('r1'))),
            para('You asked how the shading in the ', cite('animation test', item('r6')), ' was done, and ', cite('that chat', chat('d1')), ' has a short breakdown of toon shaders you can follow along with.'),
            para('If you want to try it yourself, your ', cite('Easy Blender tutorials', chat('r3')), ' board already has two beginner walkthroughs of the same technique.'),
          ],
        },
      ],
    }),
  },
  {
    daysAgo: 1,
    hour: 21,
    minute: 15,
    ids: ['r6', 'r13'],
    duration: { minutes: 14 },
    digest: (item) => ({
      title: 'A short evening of Blender films',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [
            para('A short session: a stylised animation test, then ', cite('CHARGE', item('r13')), ', the Blender open movie.'),
            para('Nothing new stood out; it carries on the thread of your other recent sessions.'),
          ],
        },
      ],
    }),
  },
  {
    daysAgo: 4,
    hour: 22,
    minute: 5,
    ids: ['r1', 'r12', 'o2', 'o3', 'r9', 'r3', 'r2', 'r6', 'r2', 'r8'],
    duration: { minutes: 48 },
    chats: [
      { id: 'd2', title: 'Which open movie is best to study for lighting?' },
      { id: 'c3', title: 'Learning projects' },
    ],
    digest: (item) => ({
      title: 'Blender open movies, back to back',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [
            para('In this session you spent 48 minutes on ten things, most of them Blender’s open movies on YouTube.'),
            para('You came back to ', cite('the same TikTok', item('r2')), ' twice, in between the films.'),
            para('The ', cite('Blender 5.3 announcement', item('r3')), ' fits the project you mentioned in ', cite('Learning projects.', chat('c3'))),
          ],
        },
        {
          id: 'deep-dive',
          heading: 'Deep Dive',
          paragraphs: [
            para('Spring, Caminandes and Cosmos Laundromat are all short films made in the open, their files shared under Creative Commons.', chip('spring', item('r12'))),
            para('You asked which of them would be best to study for lighting; the answer is in ', cite('your chat about lighting.', chat('d2'))),
          ],
        },
      ],
    }),
  },
  {
    daysAgo: 6,
    hour: 13,
    minute: 30,
    ids: ['r4', 'r8', 'o4'],
    duration: { minutes: 21, estimated: true, basis: FROM_EXPORT },
    digest: (item) => ({
      title: 'Blender 4.5 and two classic shorts',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [para('You read ', cite('CG Channel’s piece on Blender 4.5', item('r4')), ', then watched Big Buck Bunny and Sintel.')],
        },
      ],
    }),
  },
  {
    daysAgo: 9,
    hour: 19,
    minute: 50,
    ids: ['r2', 'r6', 'r2', 'r6', 'r2', 'r6'],
    duration: { minutes: 9, estimated: true, basis: FROM_EXPORT },
    chats: [{ id: 'r6', title: 'Identifying the best trends' }],
    digest: (item) => ({
      title: 'The same two clips, three times over',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [
            para('A short session spent rewatching two clips, a TikTok and a stylised animation test, three times each.'),
            para('Rewatching usually means something caught your eye: ', cite('the animation test', item('r6')), ' is the one you saved afterwards.', chip('youtube', item('r6'))),
          ],
        },
      ],
    }),
  },
  {
    daysAgo: 12,
    hour: 8,
    minute: 20,
    ids: ['r9', 'r3', 'r7', 'r9'],
    duration: { minutes: 6 },
    digest: (item) => ({
      title: 'Posts from Instagram, Bluesky and X',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [para('Mostly posts rather than videos: the Instagram egg (twice), ', cite('Blender’s post about Project Setup', item('r3')), ', and the first tweet.')],
        },
      ],
    }),
  },
  {
    daysAgo: 14,
    hour: 0,
    minute: 25,
    ids: LONG_RUN,
    duration: { minutes: 130, estimated: true, basis: FROM_EXPORT },
    digest: (item) => ({
      title: 'A two-hour scroll through everything',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [
            para('Your longest session this month: fifty things in a little over two hours, from short clips and posts to whole open movies.'),
            para('Most of it went round the same few clips; ', cite('the animation test', item('r6')), ' came up more than any other.'),
          ],
        },
      ],
    }),
  },
  {
    daysAgo: 17,
    hour: 23,
    minute: 10,
    ids: ['o5', 'r1', 'r12', 'r13', 'o1', 'o2', 'r5', 'r11'],
    duration: { minutes: 95, estimated: true, basis: FROM_EXPORT },
    chats: [{ id: 'c4', title: 'Finding inspiration for art' }],
    digest: (item) => ({
      title: 'A long run of Blender films, then music',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [
            para('A long late session: six Blender open movies one after another, then a podcast and a song.'),
            para('You stopped the films for ', cite('The Andrew Price Podcast', item('r5')), ', which talks through how independent 3D artists find work.'),
          ],
        },
      ],
    }),
  },
  {
    daysAgo: 26,
    hour: 18,
    minute: 0,
    ids: ['r10'],
    duration: { minutes: 38 },
    digest: (item) => ({
      title: 'One podcast on original 3D art',
      sections: [
        {
          id: 'summary',
          heading: 'Summary',
          paragraphs: [para('You listened to ', cite('3DWay', item('r10')), ' for most of the session.')],
        },
      ],
    }),
  },
];

/**
 * Sessions from `plan` (newest first), dated back from `now`, with their digests; the items are `pool`'s, by id.
 * The second has no digest yet, so "Write a digest" can be tried (digests on request, search-loop A-042), and also
 * held what isn't listed: counts only (rule 8).
 */
export function makeHistory(
  plan: readonly HistoryPlan[],
  pool: readonly EmbedItem[],
  now: Date = new Date(),
): { sessions: ScrollSessionRecord[]; digests: SessionDigestRecord[] } {
  const byId = new Map(pool.map((item) => [item.id, item]));
  const sessions: ScrollSessionRecord[] = [];
  const digests: SessionDigestRecord[] = [];
  plan.forEach(({ daysAgo, hour, minute, ids, duration, chats, digest }, i) => {
    const startedAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute);
    // Today's session can't have started later than now.
    if (startedAt > now) startedAt.setTime(now.getTime() - 40 * 60 * 1000);
    const id = `s${i + 1}`;
    const items = pick(byId, id, ids);
    const item: ItemRef = (base) => ({ kind: 'item', itemId: items.find((it) => it.id.endsWith(`-${base}`))?.id ?? base });
    sessions.push({ id, startedAt: startedAt.toISOString(), duration, items, ...(chats ? { chats } : {}), ...(i === 1 ? { notListed: { private: 1, friends: 2 } } : {}) });
    if (i !== 1) digests.push({ sessionId: id, ...digest(item), processorVersion: 'mock', createdAt: new Date(startedAt.getTime() + 60 * 60 * 1000).toISOString() });
  });
  return { sessions, digests };
}

/** The stand-in sessions, dated back from `now`, and their digests. */
export function mockHistory(now: Date = new Date()): { sessions: ScrollSessionRecord[]; digests: SessionDigestRecord[] } {
  return makeHistory(PLAN, [...FEED_RESULTS, ...OUTSIDE_RESULTS], now);
}
