import type { EmbedItem } from '../components/embed/types';
import type { ScrollSession } from '../components/history/types';
import { FEED_RESULTS, OUTSIDE_RESULTS } from './feedResults';

/*
 * Stand-in scroll sessions for the session history: the self-feed's public
 * stand-in results (feedResults.ts), mixed into sessions of different sizes
 * and kinds, dated back from now. Nobody's watch history.
 */
const BY_ID = new Map([...FEED_RESULTS, ...OUTSIDE_RESULTS].map((item) => [item.id, item]));

/** The items with these ids, each given an id of its own within the session (one item can be watched in several sessions). */
function pick(session: string, ids: readonly string[]): EmbedItem[] {
  return ids.flatMap((id, k) => {
    const item = BY_ID.get(id);
    return item ? [{ ...item, id: `${session}-${k}-${id}` }] : [];
  });
}

/** [days ago, hour, minute, item ids] for each session, newest first. */
const PLAN: readonly [number, number, number, readonly string[]][] = [
  [0, 9, 40, ['r1', 'o1', 'r9', 'r2', 'r6']],
  [1, 21, 15, ['r6', 'r13']],
  [4, 22, 5, ['r1', 'r12', 'o2', 'o3', 'r9', 'r3', 'r2', 'r6', 'r2', 'r8']],
  [6, 13, 30, ['r4', 'r8', 'o4']],
  [9, 19, 50, ['r2', 'r6', 'r2', 'r6', 'r2', 'r6']],
  [12, 8, 20, ['r9', 'r3', 'r7', 'r9']],
  [17, 23, 10, ['o5', 'r1', 'r12', 'r13', 'o1', 'o2', 'r5', 'r11']],
  [26, 18, 0, ['r10']],
];

/** The stand-in sessions, dated back from `now`. */
export function mockScrollSessions(now: Date = new Date()): ScrollSession[] {
  return PLAN.map(([daysAgo, hour, minute, ids], i) => {
    const startedAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute);
    // Today's session can't have started later than now.
    if (startedAt > now) startedAt.setTime(now.getTime() - 40 * 60 * 1000);
    const id = `s${i + 1}`;
    return { id, startedAt, items: pick(id, ids) };
  });
}
