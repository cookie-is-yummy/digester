import { useState, type FormEvent } from 'react';
import { Dialog } from '../dialog/Dialog';
import { DiscardDialog } from '../dialog/DiscardDialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import { INSTRUCTIONS_READ, INSTRUCTIONS_TYPED } from '../../workspace/changes';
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

/** The count shows from here on: near the end of what can be written. */
const COUNT_FROM = 0.9;
const n = (value: number) => value.toLocaleString('en-US');

/**
 * "Set project instructions" (Image 1): one big box for what every chat in
 * the project should know or do. "Save instructions" waits for a change;
 * closed with one in it, it asks first whether to discard it. Instructions
 * are meant to be short: the box takes INSTRUCTIONS_TYPED characters, counts
 * them once they near it, and says so if chats read less than that for now.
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
  const length = draft.length;
  const counting = length >= INSTRUCTIONS_TYPED * COUNT_FROM;
  const cut = length > INSTRUCTIONS_READ;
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
            , and are sent with each chat to the AI that answers it.
          </p>
          <textarea
            id="sd-project-instructions-text"
            className="sd-field__input sd-project-instructions__text"
            aria-label="Project instructions"
            placeholder="Break down large tasks and ask clarifying questions when needed."
            maxLength={Math.max(INSTRUCTIONS_TYPED, instructions.length)}
            aria-describedby={counting || cut ? 'sd-project-instructions-note' : undefined}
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
          <p id="sd-project-instructions-note" className="sd-project-instructions__note" aria-live="polite">
            <span>{cut ? `Chats read the first ${n(INSTRUCTIONS_READ)} characters for now.` : ''}</span>
            {counting && (
              <span className="sd-project-instructions__count" data-full={length >= INSTRUCTIONS_TYPED || undefined}>
                {n(length)} / {n(INSTRUCTIONS_TYPED)}
              </span>
            )}
          </p>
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
