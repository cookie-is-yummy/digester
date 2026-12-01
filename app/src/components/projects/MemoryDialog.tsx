import { useState } from 'react';
import { Dialog } from '../dialog/Dialog';
import { Switch } from '../switch/Switch';
import { DialogCloseGlyph } from '../rules/glyphs';
import { BackGlyph } from './glyphs';
import type { MemoryNoteData } from './types';
import './ProjectDialogs.css';

export type MemoryDialogProps = {
  open: boolean;
  onClose: () => void;
  /** What the project's chats have learned, newest first. Written by the agent, not here. */
  notes: readonly MemoryNoteData[];
  useAccountMemory: boolean;
  onAccountMemory: (on: boolean) => void;
  onViewAccountMemory: () => void;
};

/**
 * "Memory" (Image 4): what the project remembers, a row each (its title,
 * a line about it, when it last changed); a row opens to read it all.
 * Under them, whether it shares memory with chats outside projects.
 */
export function MemoryDialog({ open, onClose, notes, useAccountMemory, onAccountMemory, onViewAccountMemory }: MemoryDialogProps) {
  const [readingId, setReadingId] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setReadingId(null);
  }
  const reading = readingId ? notes.find((n) => n.id === readingId) ?? null : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={
        reading ? (
          <span className="sd-context__crumbs">
            <button type="button" className="sd-context__back" aria-label="Back to memory" onClick={() => setReadingId(null)}>
              <BackGlyph />
            </button>
            <span className="sd-context__crumb-here">{reading.title}</span>
          </span>
        ) : (
          'Memory'
        )
      }
      aria-label={reading ? reading.title : 'Memory'}
      width={680}
      closeIcon={<DialogCloseGlyph />}
    >
      {reading ? (
        <div className="sd-context__reader">
          <p className="sd-context__reader-meta">Updated {reading.updated}</p>
          <p className="sd-memory__body">{reading.body}</p>
        </div>
      ) : (
        <>
          {notes.length === 0 ? (
            <p className="sd-context__empty">Project memory will show here after a few sessions.</p>
          ) : (
            <ul className="sd-memory__list">
              {notes.map((n) => (
                <li key={n.id}>
                  <button type="button" className="sd-memory__row" onClick={() => setReadingId(n.id)}>
                    <span className="sd-memory__title">{n.title}</span>
                    <span className="sd-memory__summary">{n.summary}</span>
                    <span className="sd-memory__date">Updated {n.updated}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="sd-memory__account">
            <div className="sd-memory__account-text">
              <span id="sd-memory-account-label" className="sd-memory__account-title">
                Use account memory
              </span>
              <span className="sd-memory__account-hint">
                Allow Scroll Digest to share memory between this project and your chats outside of projects.{' '}
                <button type="button" className="sd-project-dialog__link" onClick={onViewAccountMemory}>
                  View account memory
                </button>
              </span>
            </div>
            <Switch className="sd-memory__switch" checked={useAccountMemory} onChange={onAccountMemory} labelledBy="sd-memory-account-label" />
          </div>
        </>
      )}
    </Dialog>
  );
}
