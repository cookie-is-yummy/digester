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
  onDelete: () => void;
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Asks before deleting a project: what's in it is kept, outside it; its description and instructions go. */
export function DeleteProjectDialog({ open, onClose, name, sessions, rules, onDelete }: DeleteProjectDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Delete “${name}”?`}
      width={400}
      initialFocus=".sd-rule-btn--plain"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={onDelete}>
            Delete
          </button>
        </>
      }
    >
      <p className="sd-project-delete">
        Its description and instructions are deleted.
        {sessions > 0 && ` Its ${count(sessions, 'chat or scroll session', 'chats and scroll sessions')} move to Recents.`}
        {rules > 0 && ` Its ${count(rules, 'rule or task keeps', 'rules and tasks keep')} running, outside any project.`}
      </p>
    </Dialog>
  );
}
