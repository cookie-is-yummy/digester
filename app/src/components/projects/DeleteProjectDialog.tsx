import { useState } from 'react';
import { Checkbox } from '../checkbox/Checkbox';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';
import './ProjectPage.css';

export type DeleteProjectDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The project's name; kept while the dialog fades out. */
  name: string;
  /** How many chats and scroll sessions are in it: they move to Recents. */
  sessions: number;
  /** How many rules and tasks are filed under it: they keep running, outside any project. */
  rules: number;
  /** How many lines of the personal context are about it (its memory). */
  memory?: number;
  /** Delete it; `keepMemory`: its memory becomes general lines, rather than going with it. */
  onDelete: (keepMemory: boolean) => void;
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Asks before deleting a project: what's in it is kept, outside it; its
 * description and instructions go. Its memory goes too, unless the person
 * keeps it as general lines of their context (A-009 › Project memory).
 */
export function DeleteProjectDialog({ open, onClose, name, sessions, rules, memory = 0, onDelete }: DeleteProjectDialogProps) {
  const [keep, setKeep] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setKeep(false);
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Delete “${name}”?`}
      width={400}
      initialFocus="[data-cancel]"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn" data-cancel onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--danger" onClick={() => onDelete(memory > 0 && keep)}>
            Delete
          </button>
        </>
      }
    >
      <p className="sd-project-delete">
        Its description and instructions are deleted.
        {sessions > 0 && ` Its ${count(sessions, 'chat or scroll session', 'chats and scroll sessions')} move to Recents.`}
        {rules > 0 && ` Its ${count(rules, 'rule or task keeps', 'rules and tasks keep')} running, outside any project.`}
        {memory > 0 && ' Its memory is deleted too, unless you keep it.'}
      </p>
      {memory > 0 && (
        <Checkbox
          className="sd-project-delete__keep"
          checked={keep}
          onChange={setKeep}
          label={`Keep its memory (${count(memory, 'line', 'lines')}) in your context, for every chat`}
        />
      )}
    </Dialog>
  );
}
