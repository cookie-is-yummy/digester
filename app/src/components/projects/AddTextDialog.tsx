import { useState, type FormEvent } from 'react';
import { Dialog } from '../dialog/Dialog';
import { DiscardDialog } from '../dialog/DiscardDialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';
import './fields.css';
import './ProjectDialogs.css';

export type AddTextDialogProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (title: string, text: string) => void;
};

const FORM_ID = 'sd-add-text';

/**
 * "Add text content": a title and the text, pasted or typed, kept in the
 * project's context like a file. "Add content" waits for both.
 */
export function AddTextDialog({ open, onClose, onAdd }: AddTextDialogProps) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTitle('');
      setText('');
      setAsking(false);
    }
  }

  const ready = title.trim() !== '' && text.trim() !== '';
  const dirty = title.trim() !== '' || text.trim() !== '';
  const requestClose = () => (dirty ? setAsking(true) : onClose());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) onAdd(title.replace(/\s+/g, ' ').trim(), text);
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        dismissable={!dirty}
        title="Add text content"
        width={600}
        initialFocus="#sd-add-text-title"
        closeIcon={<DialogCloseGlyph />}
        footer={
          <>
            <button type="button" className="sd-rule-btn" onClick={requestClose}>
              Cancel
            </button>
            <button type="submit" form={FORM_ID} className="sd-rule-btn sd-rule-btn--strong" disabled={!ready}>
              Add content
            </button>
          </>
        }
      >
        <form id={FORM_ID} onSubmit={submit}>
          <label className="sd-field">
            <span className="sd-field__label">Title</span>
            <input
              id="sd-add-text-title"
              className="sd-field__input"
              placeholder="Name your content"
              maxLength={200}
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="sd-field">
            <span className="sd-field__label">Content</span>
            <textarea
              className="sd-field__input sd-project-instructions__text"
              placeholder="Type or paste in content…"
              value={text}
              onChange={(e) => setText(e.target.value)}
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
