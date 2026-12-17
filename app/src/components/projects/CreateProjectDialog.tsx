import { useState, type FormEvent } from 'react';
import { Dialog } from '../dialog/Dialog';
import { DiscardDialog } from '../dialog/DiscardDialog';
import { AddFilesButton, PickedFileList, type PickedFile } from './ContextFiles';
import { PlusGlyph } from './glyphs';
import '../rules/buttons.css';
import './fields.css';

export type NewProjectDraft = { name: string; description: string; files: PickedFile[] };

export type CreateProjectDialogProps = {
  open: boolean;
  onClose: () => void;
  onCreate: (draft: NewProjectDraft) => void;
};

const FORM_ID = 'sd-create-project';

/**
 * "Create a project" (Image 4): what it's for (its name), what you're trying
 * to achieve (its description) and, optionally, files for its context.
 * "Create project" waits for a name. Closed with anything typed or picked
 * (Cancel, Escape, a click outside), it asks first whether to discard it
 * (Image 5), over itself.
 */
export function CreateProjectDialog({ open, onClose, onCreate }: CreateProjectDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [asking, setAsking] = useState(false);
  // Opened again, it starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName('');
      setDescription('');
      setFiles([]);
      setAsking(false);
    }
  }

  const dirty = name.trim() !== '' || description.trim() !== '' || files.length > 0;
  const requestClose = () => (dirty ? setAsking(true) : onClose());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate({ name: name.replace(/\s+/g, ' ').trim(), description: description.trim(), files });
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title="Create a project"
        width={520}
        initialFocus="#sd-create-project-name"
        footer={
          <>
            <button type="button" className="sd-rule-btn" onClick={requestClose}>
              Cancel
            </button>
            <button type="submit" form={FORM_ID} className="sd-rule-btn sd-rule-btn--strong" disabled={!name.trim()}>
              Create project
            </button>
          </>
        }
      >
        <form id={FORM_ID} className="sd-create-project" onSubmit={submit}>
          <label className="sd-field">
            <span className="sd-field__label">What are you working on?</span>
            <input
              id="sd-create-project-name"
              className="sd-field__input"
              placeholder="Name your project"
              maxLength={200}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="sd-field">
            <span className="sd-field__label">What are you trying to achieve?</span>
            <textarea
              className="sd-field__input"
              placeholder="Describe your project, goals, subject, etc."
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="sd-field" role="group" aria-labelledby="sd-create-project-context">
            <span id="sd-create-project-context" className="sd-field__label">
              Context <span className="sd-field__optional">optional</span>
            </span>
            <PickedFileList files={files} onRemove={(id) => setFiles((fs) => fs.filter((f) => f.id !== id))} />
            <AddFilesButton className="sd-rule-btn sd-field__add" onAdd={(added) => setFiles((fs) => [...fs, ...added])}>
              <PlusGlyph />
              Add context
            </AddFilesButton>
          </div>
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
