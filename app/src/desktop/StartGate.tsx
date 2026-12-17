import { useEffect, useState, type ReactNode } from 'react';
import { DESKTOP, STATUS_URL, desktopFaults } from './mode';

/*
 * The desktop build's first screen: the app is drawn once the backend the shell started says it is ready, so no
 * store asks a server that is still reading its libraries. The browser's builds draw the app at once.
 */
type State = { kind: 'waiting' } | { kind: 'ready' } | { kind: 'failed'; why: string };

const EVERY_MS = 400;
const GIVE_UP_MS = 60_000;

/** What the build lacks. With anything here the app is never drawn: its stores would hold stand-in records. */
const FAULTS = desktopFaults();

export function StartGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(DESKTOP ? { kind: 'waiting' } : { kind: 'ready' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const url = STATUS_URL;
    if (!DESKTOP || !url || FAULTS.length) return;
    let over = false;
    let timer: number | undefined;
    const started = Date.now();
    const ask = async () => {
      let why = 'It did not answer.';
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok && ((await res.json()) as { ready?: boolean }).ready) {
          if (!over) setState({ kind: 'ready' });
          return;
        }
        if (res.status === 401 || res.status === 403) why = 'It refused this window.';
        else if (res.ok) why = 'It is still reading your library.';
      } catch {
        // not listening yet
      }
      if (over) return;
      if (Date.now() - started > GIVE_UP_MS) setState({ kind: 'failed', why });
      else timer = window.setTimeout(ask, EVERY_MS);
    };
    setState({ kind: 'waiting' });
    void ask();
    return () => {
      over = true;
      window.clearTimeout(timer);
    };
  }, [attempt]);

  if (FAULTS.length)
    return (
      <main className="sd-start" role="alert" data-start="incomplete">
        <p>This build of the app is not complete, so it was not started.</p>
        <ul>
          {FAULTS.map((fault) => (
            <li key={fault}>{fault}</li>
          ))}
        </ul>
      </main>
    );
  if (state.kind === 'ready') return <>{children}</>;
  return (
    <main className="sd-start" role="status" aria-live="polite" data-start={state.kind}>
      {state.kind === 'waiting' ? (
        <p>Starting…</p>
      ) : (
        <>
          <p>The app could not start. {state.why}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </>
      )}
    </main>
  );
}
