/*
 * Whether an embedded player on the page is playing (search-loop A-060), for
 * the session clock: a session with a video playing has not gone still.
 *
 * A page cannot see inside another site's player. YouTube's player says its
 * state to the page that holds it, when asked, through its documented embed
 * messages (the IFrame Player API's own: the page says it is listening, the
 * player answers with its state and again on each change). No other player
 * here says anything, so for those the page never knows.
 *
 * Only the state is read: playing or not. Nothing about what is playing.
 */

const YOUTUBE = /^https:\/\/www\.youtube(-nocookie)?\.com$/;
/** YouTube's states that mean the picture is moving or about to: playing (1), buffering (3). */
const MOVING = new Set([1, 3]);

const state = new WeakMap<object, number>();

function players(doc: Document): HTMLIFrameElement[] {
  return [...doc.querySelectorAll<HTMLIFrameElement>('iframe[src*="enablejsapi=1"]')];
}

/** Whether a player that reports its state is playing now. False also when no player on the page reports. */
export function somethingPlaying(doc: Document = document): boolean {
  return players(doc).some((f) => f.contentWindow !== null && MOVING.has(state.get(f.contentWindow) ?? -1));
}

/** Starts listening to the players on the page, and asks each new one to report. Returns how to stop. */
export function watchPlayers(doc: Document = document): () => void {
  const win = doc.defaultView;
  if (!win) return () => {};
  const onMessage = (e: MessageEvent) => {
    if (!YOUTUBE.test(e.origin) || !e.source || typeof e.data !== 'string') return;
    let data: unknown;
    try {
      data = JSON.parse(e.data);
    } catch {
      return;
    }
    const info = (data as { info?: { playerState?: unknown } } | null)?.info;
    if (info && typeof info.playerState === 'number') state.set(e.source, info.playerState);
  };
  // A player answers only once it has loaded, and the feed loads another video into the same frame as it moves.
  // So each is asked again and again: a player that is already listening answers with its state, which is the point.
  const ask = () => {
    for (const f of players(doc)) {
      const w = f.contentWindow;
      if (!w) continue;
      let origin: string;
      try {
        origin = new URL(f.src).origin;
      } catch {
        continue;
      }
      if (YOUTUBE.test(origin)) w.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), origin);
    }
  };
  win.addEventListener('message', onMessage);
  const every = win.setInterval(ask, 2000);
  return () => {
    win.removeEventListener('message', onMessage);
    win.clearInterval(every);
  };
}
