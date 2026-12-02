import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BoardsIcon } from '../icons';
import { ScrollModeGlyph, SideGlyph } from './glyphs';
import type { ProjectSessionData, ProjectSideItemData } from './types';
import './ProjectPage.css';

export type ProjectPageProps = {
  /** The bar across the top: "Projects / Learning ⌄", with search and the pin. */
  top: ReactNode;
  /** Tells projects apart, so switching to another starts its fields afresh. */
  projectId: string;
  name: string;
  description: string;
  /** Called with a changed, non-empty name when the heading is left (or Enter). */
  onRename: (name: string) => void;
  /** Called with the changed description ('' to take it away). */
  onDescribe: (description: string) => void;
  /** Put the cursor in the heading, with the name selected (a project just made, or "Rename"). */
  focusName?: boolean;
  /** The prompt box and its options. */
  composer: ReactNode;
  sessions: readonly ProjectSessionData[];
  onOpenSession: (id: string) => void;
  /** Said under "Recents" when there's nothing to list. */
  empty: ReactNode;
  side: readonly ProjectSideItemData[];
  /** A row clicked anywhere but its button. `anchor` is its button, for a menu to open from. */
  onSideOpen: (id: string, anchor: HTMLButtonElement) => void;
  /** A row's own button ("Edit", "Add", "View"). */
  onSideAction: (id: string, anchor: HTMLButtonElement) => void;
};

/** The heading or description, edited where it stands: Enter (or leaving it) keeps the change, Escape puts it back. */
function useInlineField(value: string, onCommit: (next: string) => void, allowEmpty: boolean) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    const next = draft.replace(/\s+/g, ' ').trim();
    if (next === value || (!next && !allowEmpty)) setDraft(value);
    else onCommit(next);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      setDraft(value);
      // Leave with the value put back, so nothing is kept.
      requestAnimationFrame(() => (e.target as HTMLElement).blur());
    }
  };
  return { value: draft, onChange: (e: { target: { value: string } }) => setDraft(e.target.value), onBlur: commit, onKeyDown };
}

/**
 * A project's own page, as in the design: its name in the serif and a line
 * about it (both edited where they stand), the prompt box for a new chat or
 * scroll session in it, and its Recents; at the right, what every chat in
 * it starts with: instructions, context, memory, and its rules and tasks.
 * A side row opens wherever it's clicked; its button can do something else
 * (Context's "Add" opens the ways to add, while the row opens the files).
 */
export function ProjectPage({
  top, projectId, name, description, onRename, onDescribe, focusName = false, composer, sessions, onOpenSession, empty, side, onSideOpen, onSideAction,
}: ProjectPageProps) {
  const nameField = useInlineField(name, onRename, false);
  const descriptionField = useInlineField(description, onDescribe, true);
  const nameRef = useRef<HTMLInputElement>(null);
  const actionRefs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!focusName) return;
    nameRef.current?.focus();
    nameRef.current?.select();
  }, [focusName, projectId]);

  return (
    <div className="sd-project-page">
      {top}
      <div className="sd-project-page__scroll sd-scroll">
        <div className="sd-project-page__column">
          <header className="sd-project-page__head">
            <h1 className="sd-project-page__heading">
              <input
                ref={nameRef}
                className="sd-project-page__name"
                aria-label="Project name"
                maxLength={200}
                spellCheck={false}
                {...nameField}
              />
            </h1>
            <textarea
              className="sd-project-page__description"
              aria-label="Description"
              placeholder="Add a description"
              rows={1}
              maxLength={500}
              {...descriptionField}
            />
          </header>
          <div className="sd-project-page__grid">
            <div className="sd-project-page__main">
              <div className="sd-project-page__composer">{composer}</div>
              <section className="sd-project-page__recents" aria-labelledby={`${projectId}-recents`}>
                <h2 id={`${projectId}-recents`} className="sd-project-page__subheading">Recents</h2>
                {sessions.length === 0 ? (
                  <p className="sd-project-page__empty">{empty}</p>
                ) : (
                  <ul className="sd-project-sessions">
                    {sessions.map((s) => (
                      <li key={s.id}>
                        <button type="button" className="sd-project-session" onClick={() => onOpenSession(s.id)}>
                          <span className="sd-project-session__title">{s.title}</span>
                          {s.kind === 'scroll' && (
                            <span className="sd-project-session__kind">
                              <ScrollModeGlyph />
                              Scroll session
                            </span>
                          )}
                          {s.kind === 'board' && (
                            <span className="sd-project-session__kind">
                              <BoardsIcon size={12} />
                              Board
                            </span>
                          )}
                          <time className="sd-project-session__date" dateTime={s.dateTime}>
                            {s.date}
                          </time>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
            <aside className="sd-project-side" aria-label="What chats in this project start with">
              <ul className="sd-project-side__list">
                {side.map((item) => (
                  <li key={item.id} className="sd-project-side__item">
                    <div className="sd-project-side__row">
                      <button
                        type="button"
                        className="sd-project-side__open"
                        aria-label={item.meta ? `${item.label}, ${item.meta}` : item.label}
                        onClick={() => {
                          const anchor = actionRefs.current.get(item.id);
                          if (anchor) onSideOpen(item.id, anchor);
                        }}
                      />
                      <span className="sd-project-side__icon">
                        <SideGlyph icon={item.icon} />
                      </span>
                      <span className="sd-project-side__label">{item.label}</span>
                      {item.meta && <span className="sd-project-side__meta">{item.meta}</span>}
                      <button
                        ref={(el) => {
                          if (el) actionRefs.current.set(item.id, el);
                          else actionRefs.current.delete(item.id);
                        }}
                        type="button"
                        className="sd-project-side__action"
                        aria-label={`${item.action} ${item.label.toLowerCase()}`}
                        aria-haspopup={item.expanded !== undefined ? 'menu' : undefined}
                        aria-expanded={item.expanded}
                        onClick={(e) => onSideAction(item.id, e.currentTarget)}
                      >
                        {item.action}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
