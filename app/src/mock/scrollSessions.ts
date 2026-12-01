import type { EmbedItem } from '../components/embed/types';
import type { DigestInline, DigestRef, ScrollSession, SessionDigest, SessionDuration } from '../components/history/types';
import { FEED_RESULTS, OUTSIDE_RESULTS } from './feedResults';

/*
 * Stand-in scroll sessions for the session history: the self-feed's public
 * stand-in results (feedResults.ts), mixed into sessions of different sizes
 * and kinds, dated back from now, each with a made-up digest of the kind the
 * agent would write. Nobody's watch history; the chats that aren't in the
 * workspace seed (mock/workspace.ts) are made up too.
 */
const BY_ID = new Map([...FEED_RESULTS, ...OUTSIDE_RESULTS].map((item) => [item.id, item]));

/** The items with these ids, each given an id of its own within the session (one item can be watched in several sessions). */
function pick(session: string, ids: readonly string[]): EmbedItem[] {
  return ids.flatMap((id, k) => {
    const item = BY_ID.get(id);
    return item ? [{ ...item, id: `${session}-${k}-${id}` }] : [];
  });
}

const text = (t: string): DigestInline => ({ type: 'text', text: t });
const cite = (t: string, ref: DigestRef): DigestInline => ({ type: 'cite', text: t, ref });
const chip = (label: string, ref: DigestRef): DigestInline => ({ type: 'chip', label, ref });
const chat = (chatId: string): DigestRef => ({ kind: 'chat', chatId });
const PERSONAL: DigestRef = { kind: 'personal' };
const para = (...inlines: (string | DigestInline)[]) => ({ inlines: inlines.map((i) => (typeof i === 'string' ? text(i) : i)) });

/** Points to the first time the stand-in result `id` was watched in the session. */
type ItemRef = (id: string) => DigestRef;

type Plan = {
  daysAgo: number;
  hour: number;
  minute: number;
  ids: readonly string[];
  duration: SessionDuration;
  digest: (item: ItemRef) => SessionDigest;
};

/** Newest first. */
const PLAN: readonly Plan[] = [
  {
    daysAgo: 0,
    hour: 9,
    minute: 40,
    ids: ['r1', 'o1', 'r9', 'r2', 'r6'],
    duration: { minutes: 32, estimated: true },
    digest: (item) => ({
      title: 'Blender short films and stylised animation',
      themes: ['3D animation', 'Blender', 'Character style'],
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
            para('Sprite Fright and Agent 327 both come from the Blender Studio, which shares its production files alongside the films.', chip('blender', item('r1'))),
            para('You asked how the shading in the animation test was done, and ', cite('that chat', chat('d1')), ' has a short breakdown of toon shaders you can follow along with.'),
            para('If you want to try it yourself, your ', cite('Easy Blender tutorials', chat('r3')), ' board already has two beginner walkthroughs of the same technique.'),
          ],
        },
      ],
      chats: [
        { id: 'd1', title: 'How is the toon shading in this animation done?' },
        { id: 'r3', title: 'Easy Blender tutorials' },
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
    digest: (item) => ({
      title: 'Blender open movies, back to back',
      themes: ['Open movies', 'Blender releases'],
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
      chats: [
        { id: 'd2', title: 'Which open movie is best to study for lighting?' },
        { id: 'c3', title: 'Learning projects' },
      ],
    }),
  },
  {
    daysAgo: 6,
    hour: 13,
    minute: 30,
    ids: ['r4', 'r8', 'o4'],
    duration: { minutes: 21, estimated: true },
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
    duration: { minutes: 9, estimated: true },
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
      chats: [{ id: 'r6', title: 'Identifying the best trends' }],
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
    daysAgo: 17,
    hour: 23,
    minute: 10,
    ids: ['o5', 'r1', 'r12', 'r13', 'o1', 'o2', 'r5', 'r11'],
    duration: { minutes: 95, estimated: true },
    digest: (item) => ({
      title: 'A long run of Blender films, then music',
      themes: ['Open movies', 'Podcasts'],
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
      chats: [{ id: 'c4', title: 'Finding inspiration for art' }],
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

/** The stand-in sessions, dated back from `now`. */
export function mockScrollSessions(now: Date = new Date()): ScrollSession[] {
  return PLAN.map(({ daysAgo, hour, minute, ids, duration, digest }, i) => {
    const startedAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute);
    // Today's session can't have started later than now.
    if (startedAt > now) startedAt.setTime(now.getTime() - 40 * 60 * 1000);
    const id = `s${i + 1}`;
    const items = pick(id, ids);
    const item: ItemRef = (base) => ({ kind: 'item', itemId: items.find((it) => it.id.endsWith(`-${base}`))?.id ?? base });
    return { id, startedAt, duration, items, digest: digest(item) };
  });
}
