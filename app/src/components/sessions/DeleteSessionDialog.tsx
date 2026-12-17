import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';

export type DeleteSessionDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Its title; kept while the dialog fades out. */
  title: string;
  /** A scroll session (what was watched stays in History) or a chat (its messages go). */
  kind: 'chat' | 'scroll' | 'board';
  onDelete: () => void;
};

/** Asks before deleting a chat or a scroll session, saying what goes with it. "Cancel" has the focus. */
export function DeleteSessionDialog({ open, onClose, title, kind, onDelete }: DeleteSessionDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Delete “${title}”?`}
      width={400}
      initialFocus="[data-cancel]"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn" data-cancel onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--danger" onClick={onDelete}>
            Delete
          </button>
        </>
      }
    >
      <p className="sd-dialog__text">
        {kind === 'scroll'
          ? 'The scroll session is deleted. What you watched in it stays in History.'
          : kind === 'board'
            ? 'The board and everything on it are deleted. What you saved stays where it was. This can’t be undone.'
            : 'The chat and everything said in it are deleted. This can’t be undone.'}
      </p>
    </Dialog>
  );
}
