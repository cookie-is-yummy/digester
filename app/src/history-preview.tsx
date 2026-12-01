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
import type { ScrollSession } from './components/history/types';
import { mockScrollSessions } from './mock/scrollSessions';

const PICTURE_MODES: { mode: WheelPictures; label: string }[] = [
  { mode: 'focused', label: 'Thumbnails in focus' },
  { mode: 'never', label: 'Plain cards only' },
  { mode: 'always', label: 'Thumbnails everywhere' },
];

function Preview() {
  const [now] = useState(() => new Date());
  const [sessions, setSessions] = useState<ScrollSession[]>(() => mockScrollSessions(now));
  const [pictures, setPictures] = useState<WheelPictures>('focused');
  const [index, setIndex] = useState(0);
  const [log, setLog] = useState('Click the session in focus to reopen it, or a linked chat, cited words or a chip in the digest.');
  const labels = useMemo(() => sessions.map((s) => `${sessionDay(s.startedAt, now)}, ${sessionTime(s.startedAt)}`), [sessions, now]);
  const all = useMemo(() => mockScrollSessions(now), [now]);

  const addNewest = () => {
    const template = all[sessions.length % all.length];
    const id = `added-${Date.now()}`;
    // Just ended: timed roughly, and no digest yet.
    setSessions([{ id, startedAt: new Date(), duration: { minutes: 3, estimated: true }, items: template.items.map((item, k) => ({ ...item, id: `${id}-${k}` })) }, ...sessions]);
    setLog('Added a session just now, at the top, with no digest yet. The wheel stays on the session it was on.');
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
          Add a session now
        </button>
        <button type="button" className="hp__button" onClick={() => setSessions(sessions.slice(1))} disabled={sessions.length < 2}>
          Remove the newest
        </button>
        <span className="hp__note">Scroll, drag or use the arrow keys on the wheel, or on the carousel at the right.</span>
      </div>
      <p className="hp__status">
        Resting on <strong>{current ? labels[index] : 'nothing'}</strong>
        {current && ` · ${current.items.length} ${current.items.length === 1 ? 'item' : 'items'}`} · {log}
      </p>

      <div className="hp__window">
        <SessionHistoryScreen
          sessions={sessions}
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
          One card per item, up to five of each kind: wide for videos and articles, tall for short videos, near square for posts and audio.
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
