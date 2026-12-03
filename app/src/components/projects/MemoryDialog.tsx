import type { ReactNode } from 'react';
import { Dialog } from '../dialog/Dialog';
import { Switch } from '../switch/Switch';
import { DialogCloseGlyph } from '../rules/glyphs';
import './ProjectDialogs.css';

export type MemoryDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The project's lines of the personal context, under its sections (ContextLinesView, scoped to the project). */
  children: ReactNode;
  useAccountMemory: boolean;
  onAccountMemory: (on: boolean) => void;
  /** Opens the Context page. */
  onViewAccountMemory: () => void;
  /** How many lines are the project's own; past `linesRead`, a note says chats read only that many. */
  lineCount?: number;
  /** How many of them a chat reads now (the backend's limit, docs/12 W-B6). */
  linesRead?: number;
};

/**
 * "Memory": what this project's chats know that other chats don't (A-009 ›
 * Project memory): the personal context's lines about the project, under
 * the same fixed sections, edited the same way. Under them, whether its
 * chats also read (and add to) the person's general context. Past the
 * lines a chat reads, a quiet note says so (A-013 F15).
 */
export function MemoryDialog({ open, onClose, children, useAccountMemory, onAccountMemory, onViewAccountMemory, lineCount = 0, linesRead = 30 }: MemoryDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Memory" width={720} closeIcon={<DialogCloseGlyph />} className="sd-memory-dialog">
      <p className="sd-dialog__text sd-memory__intro">
        What this project’s chats know about you that other chats don’t. Chats add to it as you work here; you can change anything.
      </p>
      <div className="sd-memory__lines">{children}</div>
      {lineCount > linesRead && (
        <p className="sd-memory__over">
          Chats read the first {linesRead} of these {lineCount} lines. Fewer lines work better: combine the ones that say the same thing.
        </p>
      )}
      <div className="sd-memory__account">
        <div className="sd-memory__account-text">
          <span id="sd-memory-account-label" className="sd-memory__account-title">
            Use account memory
          </span>
          <span className="sd-memory__account-hint">
            This project’s chats also read your general context, and can add to it.{' '}
            <button type="button" className="sd-project-dialog__link" onClick={onViewAccountMemory}>
              View your context
            </button>
          </span>
        </div>
        <Switch className="sd-memory__switch" checked={useAccountMemory} onChange={onAccountMemory} labelledBy="sd-memory-account-label" />
      </div>
    </Dialog>
  );
}
