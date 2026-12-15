import { useCallback, useEffect, useRef } from 'react';
import type { EmbedItem } from '../components/embed/types';
import type { ScrollSessionRecord } from './types';

/*
 * Measures a scroll session as the person scrolls it, and sends it to History
 * (search-loop A-043: PUT {history}/sessions/{id}, under the scroll session's
 * own id, so History can open it again).
 *
 * What is measured: which item is in focus, when it first came into focus, and
 * for how many seconds in all. Nothing else: no pointer, no keys, no page
 * outside the feed. An item passed in under a second is not counted as seen.
 *
 * The clock runs only while the scroll is being watched (search-loop A-057):
 * it stops while the tab is hidden, while the window is not the one in front,
 * and while another screen of the app is up. Clicking into an embedded player
 * does not stop it: the page still has focus then. The page is asked each second,
 * since no event tells it when focus leaves from inside a player. The session's duration is
 * that measured time and nothing else, so it is never an estimate.
 *
 * Each page load counts from nothing and names itself (`run`), so the backend
 * can add the loads of one session together after a reload.
 *
 * The backend ends a session after its own gap with nothing new; after that it
 * refuses changes (409), and this hook stops sending for that session.
 */

/** An item counts as seen once it has been in focus this long (seconds). */
export const SEEN_AFTER_S = 1;
/** How long after the last change the session is sent (ms). */
export const SEND_AFTER_MS = 4000;
/** While one thing stays in focus, how often its growing time is sent (ms): a long video is still a session going on. */
export const SEND_EVERY_MS = 30000;
/**
 * How often the page asks whether it is still being watched (ms). The window hears no blur or focus once the
 * person has clicked into an embedded player, so the events alone would miss them leaving for another program.
 */
export const WATCH_EVERY_MS = 1000;

type Seen = { item: EmbedItem; seenAt: string; seconds: number };
type Run = { id: string; run: string; startedAt: string; seen: Map<string, Seen>; order: string[]; now: { id: string; since: number } | null; closed: boolean; sent: string; frozen: boolean };

/** An item of a measured session, as it is sent: the card, when it was first seen, and for how long. */
export type MeasuredItem = EmbedItem & { seenAt: string; seconds: number };

/** The record of what has been measured so far (items seen for long enough, in the order first seen). */
export function measuredRecord(run: Pick<Run, 'id' | 'startedAt' | 'seen' | 'order'> & { run?: string }): ScrollSessionRecord | null {
  const items: MeasuredItem[] = run.order
    .map((id) => run.seen.get(id)!)
    .filter((s) => s.seconds >= SEEN_AFTER_S)
    .map((s) => ({ ...s.item, seenAt: s.seenAt, seconds: Math.round(s.seconds) }));
  if (items.length === 0) return null;
  // The duration is the time watched, not the time since the start: time away is not part of it.
  const minutes = items.reduce((sum, i) => sum + i.seconds, 0) / 60;
  return {
    id: run.id,
    startedAt: run.startedAt,
    duration: { minutes: Math.round(minutes * 10) / 10, estimated: false },
    items,
    source: 'app',
    ...(run.run ? { run: run.run } : {}),
  };
}

/** Whether the page is not being watched: its tab is hidden, or its window is not the one in front. */
export function away(doc: Document = document): boolean {
  return doc.hidden || !doc.hasFocus();
}

/**
 * `sessionId`: the scroll session on screen, or null when none is. `save`: the history store's `saveSession`;
 * without one nothing is measured. Returns what FeedViewer's `onFocusChange` should call.
 */
export function useSessionTracker(sessionId: string | null, save: ((session: ScrollSessionRecord) => Promise<void>) | undefined) {
  const runs = useRef(new Map<string, Run>());
  const current = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saveRef = useRef(save);
  saveRef.current = save;

  /** Adds the time the item in focus has had since it was last counted. */
  const settle = (run: Run, nowMs: number, keep: boolean) => {
    if (!run.now) return;
    const seen = run.seen.get(run.now.id);
    if (seen && !run.frozen) seen.seconds += Math.max(0, nowMs - run.now.since) / 1000; // a hidden tab adds no time
    run.now = keep ? { id: run.now.id, since: nowMs } : null;
  };

  const send = useCallback((id: string | null) => {
    const run = id ? runs.current.get(id) : undefined;
    if (!run || run.closed || !saveRef.current) return;
    const nowMs = Date.now();
    settle(run, nowMs, true);
    const record = measuredRecord(run);
    if (!record) return;
    const body = JSON.stringify(record.items);
    if (body === run.sent) return; // nothing new since the last send
    run.sent = body;
    saveRef.current(record).catch((e: unknown) => {
      // Ended on the backend (its gap passed): its items stay as they were, so nothing more is sent for it.
      if (e instanceof Error && /ended|409/i.test(e.message)) run.closed = true;
      else run.sent = ''; // any other failure: the next change sends it again
    });
  }, []);

  const later = useCallback(() => {
    window.clearTimeout(timer.current);
    const id = current.current;
    timer.current = window.setTimeout(() => send(id), SEND_AFTER_MS);
  }, [send]);

  // The session on screen changes, or the page goes: what was measured is sent, and its clock stops.
  useEffect(() => {
    current.current = save ? sessionId : null;
    return () => {
      window.clearTimeout(timer.current);
      const run = sessionId ? runs.current.get(sessionId) : undefined;
      if (run) settle(run, Date.now(), false);
      send(sessionId);
    };
  }, [sessionId, save, send]);

  // One thing watched for a long time changes nothing but its seconds: they are sent as they grow, so the backend
  // does not end the session under a long video, and little is lost if the page goes without warning.
  useEffect(() => {
    const beat = window.setInterval(() => {
      const run = current.current ? runs.current.get(current.current) : undefined;
      if (run && run.now && !run.frozen) send(current.current);
    }, SEND_EVERY_MS);
    return () => window.clearInterval(beat);
  }, [send]);

  // A hidden tab or a window behind another is not being watched: the clock stops, and what there is is sent
  // (the page may never come back).
  useEffect(() => {
    const check = () => {
      const run = current.current ? runs.current.get(current.current) : undefined;
      if (!run) return;
      const gone = away();
      if (gone === run.frozen) return;
      if (gone) {
        settle(run, Date.now(), true);
        run.frozen = true;
        send(current.current);
      } else {
        // Back in front: the card still in focus counts again from now.
        if (run.now) run.now.since = Date.now();
        run.frozen = false;
      }
    };
    // Focus moving into an embedded player blurs the window first; the page has focus again a moment later.
    const soon = () => window.setTimeout(check, 0);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('blur', soon);
    window.addEventListener('focus', check);
    const watch = window.setInterval(check, WATCH_EVERY_MS);
    return () => {
      window.clearInterval(watch);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('blur', soon);
      window.removeEventListener('focus', check);
    };
  }, [send]);

  /** The item now in focus in the feed (null: none). */
  return useCallback(
    (item: EmbedItem | null) => {
      const id = current.current;
      if (!id) return;
      const nowMs = Date.now();
      let run = runs.current.get(id);
      if (!run) {
        if (!item) return;
        run = { id, run: Math.random().toString(36).slice(2, 12), startedAt: new Date(nowMs).toISOString(), seen: new Map(), order: [], now: null, closed: false, sent: '', frozen: away() };
        runs.current.set(id, run);
      }
      if (run.closed) return;
      if (run.now?.id === item?.id) return;
      settle(run, nowMs, false);
      if (item) {
        if (!run.seen.has(item.id)) {
          run.seen.set(item.id, { item, seenAt: new Date(nowMs).toISOString(), seconds: 0 });
          run.order.push(item.id);
        }
        run.now = { id: item.id, since: nowMs };
      }
      later();
    },
    [later],
  );
}
