import { useEffect, useState } from 'react';
import { SHELL, type KeyName, type KeysStatus } from './shell';
import './KeysForm.css';

/*
 * Settings › Developer › Keys (search-loop A-063; the founder, 17 Dec: a form in the developer settings for now).
 * A key typed here goes to the shell, which seals it with the system's keychain and hands it to the app's own
 * server. It is never sent over /app, never kept by the page, and never shown again: only "Set".
 */
const KEYS: { name: KeyName; label: string; what: string }[] = [
  { name: 'anthropic', label: 'Anthropic', what: 'Answers in chat, and reading what you import.' },
  { name: 'openai', label: 'OpenAI', what: 'Search over your library (embeddings).' },
  { name: 'gemini', label: 'Gemini', what: 'Watching videos you chose to have watched.' },
  { name: 'youtube', label: 'YouTube Data API', what: 'Titles and details of YouTube videos.' },
];

export function KeysForm({ labelId }: { labelId: string }) {
  const [status, setStatus] = useState<KeysStatus | null>(null);
  const [typed, setTyped] = useState<Partial<Record<KeyName, string>>>({});
  const [busy, setBusy] = useState<KeyName | null>(null);
  const [fault, setFault] = useState<string | null>(null);

  useEffect(() => {
    void SHELL?.keys.status().then(setStatus);
  }, []);

  if (!SHELL) return <p className="sd-keys__note sd-keys__note--alone sd-type--small">Keys are set in the desktop app.</p>;

  const run = async (name: KeyName, act: () => Promise<KeysStatus | null>) => {
    setBusy(name);
    setFault(null);
    try {
      const next = await act();
      if (next) setStatus(next);
      setTyped((t) => ({ ...t, [name]: '' }));
    } catch (e) {
      setFault(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'That did not work.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="sd-keys" role="group" aria-labelledby={labelId}>
      {KEYS.map(({ name, label, what }) => {
        const isSet = status?.set[name] ?? false;
        const value = typed[name] ?? '';
        return (
          <form
            key={name}
            className="sd-keys__row"
            data-key={name}
            data-set={isSet || undefined}
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim()) void run(name, () => SHELL!.keys.set(name, value.trim()));
            }}
          >
            <label className="sd-keys__words" htmlFor={`sd-key-${name}`}>
              <span className="sd-keys__label sd-type--body">
                {label}
                <span className={`sd-keys__state sd-badge${isSet ? ' sd-badge--success' : ''}`}>{isSet ? 'Set' : 'Not set'}</span>
              </span>
              <span className="sd-keys__what sd-type--small">{what}</span>
            </label>
            <input
              id={`sd-key-${name}`}
              className="sd-keys__input sd-input"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={isSet ? 'Replace the key' : 'Paste a key'}
              value={value}
              disabled={busy !== null}
              onChange={(e) => setTyped((t) => ({ ...t, [name]: e.target.value }))}
            />
            <button type="submit" className="sd-keys__button sd-btn" disabled={busy !== null || !value.trim()}>
              {busy === name ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="sd-keys__button sd-btn sd-btn--ghost" disabled={busy !== null || !isSet} onClick={() => void run(name, () => SHELL!.keys.clear(name))}>
              Remove
            </button>
          </form>
        );
      })}
      {fault && (
        <p className="sd-keys__note sd-keys__note--fault sd-type--small" role="alert">
          {fault}
        </p>
      )}
      <p className="sd-keys__note sd-type--small">
        {status?.kept === 'run'
          ? 'This computer has no keychain the app can use, so keys last until you quit.'
          : 'Keys are sealed with this computer’s keychain. Saving one starts the app’s server again; an answer being written stops.'}
      </p>
    </div>
  );
}
