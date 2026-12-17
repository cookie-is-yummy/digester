import { useState, type FormEvent } from 'react';
import { Dialog } from '../dialog/Dialog';
import { DiscardDialog } from '../dialog/DiscardDialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';
import './fields.css';

export type EditProjectDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Its name and description now; the fields start from them each time it opens. */
  name: string;
  description: string;
  /** Called with what changed (only what did). */
  onSave: (changes: { name?: string; description?: string }) => void;
};

const FORM_ID = 'sd-edit-project';
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * "Edit details" (Image 5): a project's name and description. "Save" waits
 * for a name. Closed with changes in it, it asks first whether to discard
 * them, as "Create a project" does.
 */
export function EditProjectDialog({ open, onClose, name, description, onSave }: EditProjectDialogProps) {
  const [draftName, setDraftName] = useState(name);
  const [draftDescription, setDraftDescription] = useState(description);
  const [asking, setAsking] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraftName(name);
      setDraftDescription(description);
      setAsking(false);
    }
  }

  const nextName = tidy(draftName);
  const nextDescription = draftDescription.trim();
  const dirty = nextName !== name || nextDescription !== description;
  const requestClose = () => (dirty ? setAsking(true) : onClose());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!nextName) return;
    onSave({
      ...(nextName !== name ? { name: nextName } : {}),
      ...(nextDescription !== description ? { description: nextDescription } : {}),
    });
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title="Edit details"
        width={520}
        initialFocus="#sd-edit-project-name"
        closeIcon={<DialogCloseGlyph />}
        footer={
          <>
            <button type="button" className="sd-rule-btn" onClick={requestClose}>
              Cancel
            </button>
            <button type="submit" form={FORM_ID} className="sd-rule-btn sd-rule-btn--strong" disabled={!nextName}>
              Save
            </button>
          </>
        }
      >
        <form id={FORM_ID} onSubmit={submit}>
          <label className="sd-field">
            <span className="sd-field__label">Name</span>
            <input
              id="sd-edit-project-name"
              className="sd-field__input"
              placeholder="Name your project"
              maxLength={200}
              autoComplete="off"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
            />
          </label>
          <label className="sd-field">
            <span className="sd-field__label">Description</span>
            <textarea
              className="sd-field__input sd-field__input--tall"
              placeholder="Describe your project, goals, subject, etc."
              maxLength={500}
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
            />
          </label>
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
