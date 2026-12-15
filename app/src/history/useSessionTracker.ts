import { useCallback, useEffect, useRef } from 'react';
import type { EmbedItem } from '../components/embed/types';
import type { ScrollSessionRecord } from './types';
import { somethingPlaying, watchPlayers } from './playerState';

/*
 * Measures a scroll session as the person scrolls it, and sends it to History
 * (search-loop A-043: PUT {history}/sessions/{id}, under the scroll session's
 * own id, so History can open it again).
 *
 * What is measured: which item is in focus, when it first came into focus, and
 * for how many seconds in all. An item passed in under a second is not counted
 * as seen. Of the pointer, the wheel and the keys only the time of the last one
 * is held, in this page's memory: never what was pressed or where, and it is
 * not sent or stored.
 *
 * A session ends when it goes still (search-loop A-060): five minutes with
 * nothing done and nothing known to be playing. It ends where it went still,
 * so those minutes are not counted, but for half a minute of them: something
 * scrolled to and watched with no hands is not nothing. Only a player that reports its state
 * (YouTube's) can say it is playing; under any other, five minutes untouched is
 * taken as still. Scrolling on afterwards is a new session, kept as
 * `<scroll id>_p2` and so on.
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
/** With nothing done and nothing playing for this long, the session has ended (ms). */
export const IDLE_AFTER_MS = 5 * 60 * 1000;
/**
 * Of the still time before such an end, how much counts for the item on screen (seconds): something scrolled to
 * and watched with no hands is not nothing, and nobody can say how long it was watched.
 */
export const STILL_COUNTS_S = 30;

type Seen = { item: EmbedItem; seenAt: string; seconds: number };
type Run = { id: string; run: string; startedAt: string; seen: Map<string, Seen>; order: string[]; now: { id: string; since: number } | null; closed: boolean; sent: string; frozen: boolean;
  /** When something was last done or seen playing, and what the item in focus had counted by then. */
  activeAt: number; counted: number;
  /** Ended for going still, and which session of this scroll it was (1: the first). */
  idled: boolean; part: number };

/** An item of a measured session, as it is sent: the card, when it was first seen, and for how long. */
export type MeasuredItem = EmbedItem & { seenAt: string; seconds: number };

/** The record of what has been measured so far (items seen for long enough, in the order first seen). */
export function measuredRecord(run: Pick<Run, 'id' | 'startedAt' | 'seen' | 'order'> & { run?: string; part?: number }): ScrollSessionRecord | null {
  const items: MeasuredItem[] = run.order
    .map((id) => run.seen.get(id)!)
    .filter((s) => s.seconds >= SEEN_AFTER_S)
    .map((s) => ({ ...s.item, seenAt: s.seenAt, seconds: Math.round(s.seconds) }));
  if (items.length === 0) return null;
  // The duration is the time watched, not the time since the start: time away is not part of it.
  const minutes = items.reduce((sum, i) => sum + i.seconds, 0) / 60;
  return {
    id: run.part && run.part > 1 ? `${run.id}_p${run.part}` : run.id,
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
  const inFocus = useRef<EmbedItem | null>(null);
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
      // Ended on the backend (its gap passed, or it went still before this page was loaded): its items stay as they
      // were. What is watched from here is the scroll's next session.
      if (e instanceof Error && /ended|409/i.test(e.message)) {
        run.closed = true;
        run.idled = run.part < 99;
      }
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

  /** Something was done, or something is playing: the session is not still, and what has counted so far stands. */
  const mark = (run: Run, nowMs: number) => {
    settle(run, nowMs, true);
    run.activeAt = nowMs;
    run.counted = run.now ? (run.seen.get(run.now.id)?.seconds ?? 0) : 0;
  };

  /** A scroll's first session, or its next after one ended for going still. */
  const begin = (id: string, nowMs: number, part: number): Run => {
    const run: Run = { id, run: Math.random().toString(36).slice(2, 12), startedAt: new Date(nowMs).toISOString(), seen: new Map(), order: [], now: null, closed: false, sent: '', frozen: away(), activeAt: nowMs, counted: 0, idled: false, part };
    runs.current.set(id, run);
    return run;
  };

  const look = (run: Run, item: EmbedItem, nowMs: number) => {
    if (!run.seen.has(item.id)) {
      run.seen.set(item.id, { item, seenAt: new Date(nowMs).toISOString(), seconds: 0 });
      run.order.push(item.id);
    }
    run.now = { id: item.id, since: nowMs };
    run.counted = run.seen.get(item.id)!.seconds;
  };

  // Still for five minutes: the session ends where it went still, and the minutes since are taken back (A-060).
  const endIfStill = useCallback((run: Run, nowMs: number) => {
    if (run.closed || nowMs - run.activeAt < IDLE_AFTER_MS) return;
    if (somethingPlaying()) return mark(run, nowMs);
    const seen = run.now ? run.seen.get(run.now.id) : undefined;
    settle(run, nowMs, false);
    const tail = seen ? Math.min(Math.max(0, seen.seconds - run.counted), STILL_COUNTS_S) : 0;
    if (seen) seen.seconds = run.counted + tail;
    run.closed = true;
    run.idled = true;
    const record = measuredRecord(run);
    if (record && saveRef.current) {
      saveRef.current({ ...record, ended: true, endedAt: new Date(run.activeAt + tail * 1000).toISOString() }).catch(() => {
        // not heard: the backend ends it after its own gap, with what it was last sent
      });
    }
  }, []);

  // Anything done in the page says the person is here. Only that it happened is noted, never what it was.
  useEffect(() => {
    const done = () => {
      const id = current.current;
      let run = id ? runs.current.get(id) : undefined;
      if (!id || !run) return;
      const nowMs = Date.now();
      if (run.idled) {
        if (!inFocus.current || away()) return;
        run = begin(id, nowMs, run.part + 1); // back after going still: a new session of the same scroll
        look(run, inFocus.current, nowMs);
        later();
        return;
      }
      if (!run.closed) {
        endIfStill(run, nowMs); // back after more than five minutes: the old session ends first
        if (run.idled) return done();
        mark(run, nowMs);
      }
    };
    // A click into an embedded player is seen only as the window losing focus to a frame.
    const intoPlayer = () => window.setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') done(); }, 0);
    const kinds = ['wheel', 'pointerdown', 'keydown', 'touchstart'] as const;
    for (const k of kinds) window.addEventListener(k, done, { capture: true, passive: true });
    window.addEventListener('blur', intoPlayer);
    const stop = watchPlayers();
    return () => {
      for (const k of kinds) window.removeEventListener(k, done, { capture: true });
      window.removeEventListener('blur', intoPlayer);
      stop();
    };
  }, [endIfStill, later]);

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
      if (!run.closed) {
        if (somethingPlaying()) mark(run, Date.now());
        else endIfStill(run, Date.now());
      }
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
      inFocus.current = item;
      const id = current.current;
      if (!id) return;
      const nowMs = Date.now();
      let run = runs.current.get(id);
      if (!run) {
        if (!item) return;
        run = begin(id, nowMs, 1);
      }
      if (!run.closed) endIfStill(run, nowMs); // moved on after more than five minutes: the old session ends first
      if (run.idled) {
        if (!item) return;
        run = begin(id, nowMs, run.part + 1);
      }
      if (run.closed) return;
      if (run.now?.id === item?.id) return;
      settle(run, nowMs, false);
      run.activeAt = nowMs;
      run.counted = 0;
      if (item) look(run, item, nowMs);
      later();
    },
    [later, endIfStill],
  );
}
