import { useEffect, useState, type FormEvent } from 'react';
import { MAX_NEVER_LENGTH } from '../../context/changes';
import { sectionDef } from '../../context/sections';
import type { ContextHistoryEntry, ContextLine, ContextStore, ContextSuggestion, NeverMentionEntry } from '../../context/types';
import { InlineMarkdown } from './InlineMarkdown';
import '../rules/buttons.css';
import '../projects/fields.css';

/** "Today, 14:02", "Yesterday, 09:10", "3 Nov", "3 Nov 2025". */
export function whenLabel(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  const time = at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (days <= 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

const BY: Record<ContextSuggestion['by'], string> = { chat: 'A chat', task: 'A scheduled task', mcp: 'Your AI agent' };

/**
 * What chats wanted to change in the person's own lines (which only they
 * change): the line, what it would become, and Accept or Dismiss.
 */
export function ContextSuggestions({
  suggestions,
  lines,
  onAccept,
  onDismiss,
}: {
  suggestions: readonly ContextSuggestion[];
  lines: readonly ContextLine[];
  onAccept: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const shown = suggestions.flatMap((s) => {
    const line = lines.find((l) => l.id === s.lineId);
    return line ? [{ s, line }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <section className="sd-ctx-suggestions" aria-label="Suggested changes">
      {shown.map(({ s, line }) => (
        <div key={s.id} className="sd-ctx-suggestion">
          <p className="sd-ctx-suggestion__by">
            {BY[s.by]} suggests {s.op === 'remove' ? 'removing' : 'changing'} a line in {sectionDef(line.section).heading}
          </p>
          <p className="sd-ctx-suggestion__text">
            <span className={s.op === 'remove' ? 'sd-ctx-suggestion__old sd-ctx-suggestion__old--gone' : 'sd-ctx-suggestion__old'}>
              <InlineMarkdown text={line.text} />
            </span>
            {s.op === 'update' && s.text && (
              <>
                <span className="sd-ctx-suggestion__arrow" aria-label="becomes">
                  →
                </span>
                <span className="sd-ctx-suggestion__new">
                  <InlineMarkdown text={s.text} />
                </span>
              </>
            )}
          </p>
          <div className="sd-ctx-suggestion__actions">
            <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={() => onDismiss(s.id)}>
              Dismiss
            </button>
            <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={() => onAccept(s.id)}>
              {s.op === 'remove' ? 'Remove line' : 'Accept'}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

/**
 * Never mention: what no chat may write into the context. Each is checked
 * against what a chat proposes (code flags it, a small model decides);
 * adding one also takes away the AI's lines that mention it.
 */
export function NeverMentionPanel({ entries, onAdd, onRemove }: { entries: readonly NeverMentionEntry[]; onAdd: (text: string) => void; onRemove: (id: string) => void }) {
  const [text, setText] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    onAdd(t);
    setText('');
  };
  return (
    <div className="sd-ctx-never">
      <p className="sd-ctx-intro">Chats won’t write anything about these into your context. Lines chats already wrote about them are removed when you add one.</p>
      <form className="sd-ctx-never__add" onSubmit={submit}>
        <input
          className="sd-field__input"
          value={text}
          maxLength={MAX_NEVER_LENGTH}
          placeholder="A topic, a person, a place…"
          aria-label="Never mention"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="sd-rule-btn sd-rule-btn--strong" disabled={!text.trim()}>
          Add
        </button>
      </form>
      {entries.length === 0 ? (
        <p className="sd-rules__note">Nothing yet.</p>
      ) : (
        <ul className="sd-ctx-list">
          {entries.map((e) => (
            <li key={e.id} className="sd-ctx-list__row">
              <span className="sd-ctx-list__text">{e.text}</span>
              <span className="sd-ctx-list__meta">Added {whenLabel(e.createdAt)}</span>
              <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={() => onRemove(e.id)} aria-label={`Remove “${e.text}”`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const BY_ACTOR: Record<ContextHistoryEntry['by'], string> = { person: 'You', chat: 'A chat', task: 'A task', mcp: 'Your AI agent' };

function describe(e: ContextHistoryEntry): string {
  const where = e.section ? sectionDef(e.section).heading : '';
  switch (e.op) {
    case 'add':
      return `added to ${where}`;
    case 'update':
      return `changed a line in ${where}`;
    case 'remove':
      return `removed from ${where}`;
    case 'move':
      return `moved a line in ${where}`;
    case 'input':
      return 'edited User input';
    case 'never.add':
      return 'added to Never mention';
    case 'never.remove':
      return 'took one off Never mention';
  }
}

const PAGE = 40;

/**
 * History: each change to the context, newest first, who made it and
 * when, with what a line said before and after. A removed line can be put
 * back from here. Kept as long as Settings says (or not at all).
 */
export function ContextHistoryPanel({
  store,
  version,
  on,
  lineIds,
  onPutBack,
  onSettings,
}: {
  store: ContextStore;
  /** Reloads when this changes (the snapshot). */
  version: unknown;
  on: boolean;
  /** The lines there now: one that's back already can't be put back again. */
  lineIds: ReadonlySet<string>;
  onPutBack: (e: ContextHistoryEntry) => void;
  onSettings: () => void;
}) {
  const [entries, setEntries] = useState<ContextHistoryEntry[] | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    store.history({ limit: PAGE }).then(
      (page) => {
        if (!live) return;
        setEntries(page.entries);
        setNext(page.next);
        setFailed(null);
      },
      (e: unknown) => live && setFailed(e instanceof Error ? e.message : 'Something went wrong.'),
    );
    return () => {
      live = false;
    };
  }, [store, version]);

  const more = () => {
    if (!next) return;
    store.history({ limit: PAGE, before: next }).then((page) => {
      setEntries((list) => [...(list ?? []), ...page.entries]);
      setNext(page.next);
    });
  };

  return (
    <div className="sd-ctx-history">
      <p className="sd-ctx-intro">
        {on ? 'Every change to your context, by you or a chat.' : 'History is off: changes aren’t being kept.'}{' '}
        <button type="button" className="sd-rules__clear" onClick={onSettings}>
          {on ? 'Change how long it’s kept' : 'Turn it on'}
        </button>
      </p>
      {failed ? (
        <p className="sd-rules__note" role="alert">
          Couldn’t load the history: {failed}
        </p>
      ) : entries === null ? null : entries.length === 0 ? (
        <p className="sd-rules__note">No changes yet.</p>
      ) : (
        <ul className="sd-ctx-list">
          {entries.map((e) => (
            <li key={e.id} className="sd-ctx-list__row sd-ctx-list__row--history">
              <span className="sd-ctx-list__text">
                <span className="sd-ctx-history__what">
                  {BY_ACTOR[e.by]} {describe(e)}
                </span>
                {e.op === 'update' && e.before && e.after ? (
                  <span className="sd-ctx-history__line">
                    <s>
                      <InlineMarkdown text={e.before} />
                    </s>{' '}
                    → <InlineMarkdown text={e.after} />
                  </span>
                ) : e.op !== 'input' && e.op !== 'move' && (e.after ?? e.before) ? (
                  <span className={`sd-ctx-history__line${e.op === 'remove' || e.op === 'never.remove' ? ' sd-ctx-history__line--gone' : ''}`}>
                    {e.op.startsWith('never') ? e.after ?? e.before : <InlineMarkdown text={e.after ?? e.before ?? ''} />}
                  </span>
                ) : null}
              </span>
              <span className="sd-ctx-list__meta">{whenLabel(e.at)}</span>
              {e.op === 'remove' && e.before && e.section && e.section !== 'user_input' && !(e.lineId && lineIds.has(e.lineId)) ? (
                <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={() => onPutBack(e)}>
                  Put back
                </button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      )}
      {next && (
        <button type="button" className="sd-rule-btn sd-ctx-history__more" onClick={more}>
          Show older
        </button>
      )}
    </div>
  );
}
