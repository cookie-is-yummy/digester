/*
 * Preview of the session history on its own: the screen (the wheel of past
 * scroll sessions, the digest of the one in focus, and the media carousel of
 * what was watched in it) in a window-sized frame, and each session's pile as plain cards and
 * as thumbnails. Sessions are stand-ins (src/mock/scrollSessions.ts).
 */
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/figtree';
import '@fontsource-variable/petrona';
import '@fontsource/pt-mono';
import './styles/tokens.css';
import './history-preview.css';
import { SessionStack } from './components/history/SessionStack';
import { SessionHistoryScreen } from './components/history/SessionHistoryScreen';
import type { WheelPictures } from './components/history/SessionWheel';
import { sessionDay, sessionTime } from './components/history/sessionDates';
import { createLocalHistoryStore, type LocalHistoryStore } from './history/stores';
import { useScrollHistory } from './history/useScrollHistory';
import { mockHistory } from './mock/scrollSessions';

const PICTURE_MODES: { mode: WheelPictures; label: string }[] = [
  { mode: 'focused', label: 'Thumbnails in focus' },
  { mode: 'never', label: 'Plain cards only' },
  { mode: 'always', label: 'Thumbnails everywhere' },
];

/** Sessions per page here: small, so turning the wheel down loads older ones. */
const PAGE_SIZE = 4;
/** How long the stand-in processor takes to write a new session's digest. */
const DIGEST_AFTER_MS = 3000;

/** A store in memory with the stand-in sessions, answering at once or slowly. */
function makeStore(now: Date, slow: boolean): LocalHistoryStore {
  return createLocalHistoryStore({ seed: mockHistory(now), delayMs: slow ? 700 : 0 });
}

function Preview() {
  const [now] = useState(() => new Date());
  const [slow, setSlow] = useState(false);
  const [store, setStore] = useState(() => makeStore(now, false));
  const history = useScrollHistory(store, { pageSize: PAGE_SIZE });
  const { sessions } = history;
  const [pictures, setPictures] = useState<WheelPictures>('focused');
  const [index, setIndex] = useState(0);
  const [log, setLog] = useState('Click the session in focus to reopen it, or a linked chat, cited words or a chip in the digest.');
  const labels = useMemo(() => sessions.map((s) => `${sessionDay(s.startedAt, now)}, ${sessionTime(s.startedAt)}`), [sessions, now]);
  const templates = useMemo(() => mockHistory(now), [now]);

  const setSpeed = (next: boolean) => {
    setSlow(next);
    setStore(makeStore(now, next));
    setIndex(0);
    setLog(next ? 'A slow store: each answer takes 0.7s, so the loading states show.' : 'Answers at once.');
  };

  const addNewest = () => {
    const k = sessions.length % templates.sessions.length;
    const template = templates.sessions[k];
    const id = `added-${Date.now()}`;
    const items = template.items.map((item, n) => ({ ...item, id: `${id}-${n}` }));
    // Just ended: measured in the app, and no digest yet. The stand-in processor writes one a little later.
    void store.saveSession({ id, startedAt: new Date().toISOString(), duration: { minutes: 3 }, items });
    const digest = templates.digests[k];
    window.setTimeout(() => {
      void store.saveDigest({ ...digest, sessionId: id, createdAt: new Date().toISOString() });
    }, DIGEST_AFTER_MS);
    setLog(`Recorded a session just now, at the top. Its digest is written ${DIGEST_AFTER_MS / 1000}s later. The wheel stays on the session it was on.`);
  };

  const current = sessions[index];

  return (
    <main className="hp">
      <div className="hp__bar">
        <span className="hp__group" role="group" aria-label="Pictures">
          {PICTURE_MODES.map(({ mode, label }) => (
            <button key={mode} type="button" className="hp__button" aria-pressed={pictures === mode} onClick={() => setPictures(mode)}>
              {label}
            </button>
          ))}
        </span>
        <button type="button" className="hp__button" onClick={addNewest}>
          Record a session now
        </button>
        <button type="button" className="hp__button" onClick={() => void store.removeSession(sessions[0].id)} disabled={sessions.length < 2}>
          Remove the newest
        </button>
        <button type="button" className="hp__button" aria-pressed={slow} onClick={() => setSpeed(!slow)}>
          Slow store
        </button>
        <span className="hp__note">Scroll, drag or use the arrow keys on the wheel, or on the carousel at the right.</span>
      </div>
      <p className="hp__status">
        Resting on <strong>{current ? labels[index] : 'nothing'}</strong>
        {current && ` · ${current.items.length} ${current.items.length === 1 ? 'item' : 'items'}`} · {sessions.length} loaded
        {history.hasMore ? (history.loadingMore ? ', loading older…' : ', more to load') : ', all loaded'} · {log}
      </p>

      <div className="hp__window">
        <SessionHistoryScreen
          sessions={sessions}
          loading={history.status === 'loading'}
          empty={history.status === 'failed' ? `Couldn’t load the history: ${history.error}` : undefined}
          digestOf={(session) => history.digestOf(session.id)}
          onFocusSession={(session) => history.requestDigest(session.id)}
          onRetryDigest={(session) => history.requestDigest(session.id, { force: true })}
          onNearEnd={history.loadMore}
          index={index}
          onIndexChange={setIndex}
          onReopen={(session) => setLog(`Reopen the scroll session of ${labels[sessions.indexOf(session)]} (${session.items.length} items).`)}
          onOpenItem={(item) => setLog(`Open ${item.url}`)}
          onOpenChat={(chat) => setLog(`Open the chat “${chat.title}”`)}
          pictures={pictures}
          now={now}
        />
      </div>

      <section className="hp__section">
        <h2 className="hp__heading">Session piles: plain cards and thumbnails</h2>
        <p className="hp__note">
          One card per item for small sessions, fewer than items for large ones (at most 15): wide for videos and articles, tall for short videos, near square for posts and audio.
        </p>
        <div className="hp__piles">
          {sessions.map((session, i) => (
            <div key={session.id} className="hp__pile">
              <span className="hp__pile-name">
                {labels[i]} · {session.items.length} {session.items.length === 1 ? 'item' : 'items'}
              </span>
              <div className="hp__pile-box">
                <SessionStack session={session} />
              </div>
              <div className="hp__pile-box">
                <SessionStack session={session} pictures />
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
