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
};

/**
 * "Memory": what this project's chats know that other chats don't (A-009 ›
 * Project memory): the personal context's lines about the project, under
 * the same fixed sections, edited the same way. Under them, whether its
 * chats also read (and add to) the person's general context.
 */
export function MemoryDialog({ open, onClose, children, useAccountMemory, onAccountMemory, onViewAccountMemory }: MemoryDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Memory" width={720} closeIcon={<DialogCloseGlyph />} className="sd-memory-dialog">
      <p className="sd-dialog__text sd-memory__intro">
        What this project’s chats know about you that other chats don’t. Chats add to it as you work here; you can change anything.
      </p>
      <div className="sd-memory__lines">{children}</div>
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
