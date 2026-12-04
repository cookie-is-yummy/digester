import { useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';
import '../projects/fields.css';

export type RenameDialogProps = {
  open: boolean;
  onClose: () => void;
  /** "Rename chat". */
  title: string;
  /** The name now: the field starts from it each time it opens, all selected. */
  value: string;
  /** Called with the new name, tidied, when it's changed. */
  onSave: (name: string) => void;
};

const FORM_ID = 'sd-rename';
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

/** A name to change (a chat's, a scroll session's): one field; "Save" waits for a name, Enter saves. */
export function RenameDialog({ open, onClose, title, value, onSave }: RenameDialogProps) {
  const [draft, setDraft] = useState(value);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(value);
  }
  const next = tidy(draft);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!next) return;
    if (next !== value) onSave(next);
    else onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width={420}
      initialFocus="#sd-rename-field"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form={FORM_ID} className="sd-rule-btn sd-rule-btn--strong" disabled={!next}>
            Save
          </button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit}>
        <label className="sd-field">
          <span className="sd-field__label">Name</span>
          <input
            id="sd-rename-field"
            className="sd-field__input"
            maxLength={200}
            autoComplete="off"
            value={draft}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
      </form>
    </Dialog>
  );
}
