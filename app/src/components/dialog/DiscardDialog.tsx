import { Dialog } from './Dialog';
import '../rules/buttons.css';
import './Dialog.css';

export type DiscardDialogProps = {
  open: boolean;
  /** "Keep editing", Escape, or a click outside: back to the dialog under it. */
  onKeep: () => void;
  /** "Discard": the changes go, and the dialog under it closes. */
  onDiscard: () => void;
  title?: string;
  text?: string;
};

/**
 * Asked over a dialog that's closing with changes in it (Image 5): in the
 * middle of the window, the dialog under it blurred. "Keep editing" has the
 * focus, so Enter keeps the changes; "Discard" is in red.
 */
export function DiscardDialog({
  open, onKeep, onDiscard, title = 'Discard unsaved changes?', text = 'Your changes haven’t been saved and will be lost.',
}: DiscardDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onKeep}
      title={title}
      width={400}
      centered
      blurBehind
      initialFocus=".sd-rule-btn--keep"
      footer={
        <>
          <button type="button" className="sd-rule-btn sd-rule-btn--keep" onClick={onKeep}>
            Keep editing
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--danger" onClick={onDiscard}>
            Discard
          </button>
        </>
      }
    >
      <p className="sd-dialog__text">{text}</p>
    </Dialog>
  );
}
