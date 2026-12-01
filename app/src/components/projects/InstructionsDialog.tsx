import { useState, type FormEvent } from 'react';
import { Dialog } from '../dialog/Dialog';
import { DiscardDialog } from '../dialog/DiscardDialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';
import './fields.css';
import './ProjectDialogs.css';

export type InstructionsDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The project's name, said in the words at the top. */
  projectName: string;
  /** Its instructions now; the box starts from them each time it opens. */
  instructions: string;
  onSave: (instructions: string) => void;
  /** "your personal context": what the instructions work alongside. */
  onOpenPersonal: () => void;
};

const FORM_ID = 'sd-project-instructions';

/**
 * "Set project instructions" (Image 1): one big box for what every chat in
 * the project should know or do. "Save instructions" waits for a change;
 * closed with one in it, it asks first whether to discard it.
 */
export function InstructionsDialog({ open, onClose, projectName, instructions, onSave, onOpenPersonal }: InstructionsDialogProps) {
  const [draft, setDraft] = useState(instructions);
  const [asking, setAsking] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(instructions);
      setAsking(false);
    }
  }

  const next = draft.trim();
  const dirty = next !== instructions.trim();
  const requestClose = () => (dirty ? setAsking(true) : onClose());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (dirty) onSave(next);
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        dismissable={!dirty}
        title="Set project instructions"
        width={680}
        initialFocus="#sd-project-instructions-text"
        closeIcon={<DialogCloseGlyph />}
        footer={
          <>
            <button type="button" className="sd-rule-btn" onClick={requestClose}>
              Cancel
            </button>
            <button type="submit" form={FORM_ID} className="sd-rule-btn sd-rule-btn--strong" disabled={!dirty}>
              Save instructions
            </button>
          </>
        }
      >
        <form id={FORM_ID} className="sd-project-instructions" onSubmit={submit}>
          <p className="sd-dialog__text sd-project-dialog__lead">
            Provide Scroll Digest with relevant instructions and information for sessions within {projectName}. These work alongside{' '}
            <button type="button" className="sd-project-dialog__link" onClick={onOpenPersonal}>
              your personal context
            </button>
            .
          </p>
          <textarea
            id="sd-project-instructions-text"
            className="sd-field__input sd-project-instructions__text"
            aria-label="Project instructions"
            placeholder="Break down large tasks and ask clarifying questions when needed."
            maxLength={20000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // ⌘/Ctrl-Enter saves, as in the prompt box.
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && dirty) {
                e.preventDefault();
                onSave(next);
              }
            }}
          />
        </form>
      </Dialog>
      <DiscardDialog
        open={open && asking}
        onKeep={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          onClose();
        }}
      />
    </>
  );
}
