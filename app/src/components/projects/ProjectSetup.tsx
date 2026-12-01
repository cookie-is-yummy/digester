import { useState, type FormEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { HintButton } from '../tooltip/HintButton';
import { AddFilesButton, FileDropzone, PickedFileList, type PickedFile } from './ContextFiles';
import { InfoGlyph, LockGlyph, PlusGlyph } from './glyphs';
import '../rules/buttons.css';
import './fields.css';
import './ProjectSetup.css';

/**
 * A screen of setting up a project from a template: the serif heading with
 * "Step 1 of 2" at its right, then the step. Each step fades in as it comes.
 */
function SetupFrame({ title, step, steps, children }: { title: string; step: number; steps: number; children: ReactNode }) {
  return (
    <div className="sd-setup sd-scroll">
      <motion.div
        className="sd-setup__column"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.3, 0, 0.2, 1] }}
      >
        <header className="sd-setup__head">
          <h1 className="sd-setup__title">{title}</h1>
          <span className="sd-setup__step">
            Step {step} of {steps}
          </span>
        </header>
        {children}
      </motion.div>
    </div>
  );
}

export type ProjectSetupNameProps = {
  /** "Create a trip project". */
  title: string;
  /** The template's question: "Where are you going?". */
  question: string;
  /** What the ⓘ beside it says. */
  hint: string;
  placeholder?: string;
  step?: number;
  steps?: number;
  onCancel: () => void;
  /** Called with the answer, which names the project. */
  onCreate: (name: string) => void;
};

/** Step 1 (Image 2): the template's question, whose answer names the project. "Create project" waits for one. */
export function ProjectSetupName({
  title, question, hint, placeholder = 'Name your project', step = 1, steps = 2, onCancel, onCreate,
}: ProjectSetupNameProps) {
  const [name, setName] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = name.replace(/\s+/g, ' ').trim();
    if (next) onCreate(next);
  };
  return (
    <SetupFrame title={title} step={step} steps={steps}>
      <form className="sd-setup__form" onSubmit={submit}>
        <div className="sd-field">
          <span className="sd-field__label">
            <label htmlFor="sd-setup-name">{question}</label>
            <HintButton label={hint} className="sd-field__hint" placement="above">
              <InfoGlyph />
            </HintButton>
          </span>
          <input
            id="sd-setup-name"
            className="sd-field__input"
            placeholder={placeholder}
            maxLength={200}
            autoComplete="off"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="sd-setup__actions">
          <button type="button" className="sd-rule-btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="sd-rule-btn sd-rule-btn--strong" disabled={!name.trim()}>
            Create project
          </button>
        </div>
      </form>
    </SetupFrame>
  );
}

export type ProjectSetupMaterialsProps = {
  title?: string;
  step?: number;
  steps?: number;
  /** Said under Memory while there's none yet. */
  memoryNote?: string;
  onViewMemory: () => void;
  /** Called with the files picked (maybe none). */
  onContinue: (files: PickedFile[]) => void;
};

/**
 * Step 2 (Image 3): what the project starts with. Memory, which only you
 * see and which fills in as you use the project; and context, files dropped
 * or picked, with your personal context always attached.
 */
export function ProjectSetupMaterials({
  title = 'Add reference materials',
  step = 2,
  steps = 2,
  memoryNote = 'Project memory will show here after a few sessions.',
  onViewMemory,
  onContinue,
}: ProjectSetupMaterialsProps) {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const add = (added: PickedFile[]) => setFiles((fs) => [...fs, ...added]);
  return (
    <SetupFrame title={title} step={step} steps={steps}>
      <div className="sd-setup__card">
        <section className="sd-setup__section" aria-labelledby="sd-setup-memory">
          <div className="sd-setup__section-head">
            <h2 id="sd-setup-memory" className="sd-setup__section-title">Memory</h2>
            <span className="sd-setup__private">
              <LockGlyph />
              Only you
            </span>
            <button type="button" className="sd-rule-btn sd-setup__section-end" onClick={onViewMemory}>
              View memory
            </button>
          </div>
          <p className="sd-setup__note">{memoryNote}</p>
        </section>
        <section className="sd-setup__section" aria-labelledby="sd-setup-context">
          <div className="sd-setup__section-head">
            <h2 id="sd-setup-context" className="sd-setup__section-title">Context</h2>
            <AddFilesButton className="sd-setup__add sd-setup__section-end" label="Add files" onAdd={add}>
              <PlusGlyph />
            </AddFilesButton>
          </div>
          <p className="sd-setup__note">Your personal context is always attached.</p>
          <FileDropzone text="Add PDFs, documents, or other text to reference in this project." onAdd={add} />
          <PickedFileList files={files} onRemove={(id) => setFiles((fs) => fs.filter((f) => f.id !== id))} />
        </section>
      </div>
      <div className="sd-setup__actions">
        <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={() => onContinue(files)}>
          Continue
        </button>
      </div>
    </SetupFrame>
  );
}
