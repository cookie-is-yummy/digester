import { useState } from 'react';
import { MAX_NEVER_LENGTH } from '../../context/changes';
import { plainText } from '../../context/render';
import type { ContextLine } from '../../context/types';
import { Checkbox } from '../checkbox/Checkbox';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';
import '../projects/fields.css';
import { InlineMarkdown } from './InlineMarkdown';

export type DeleteLineDialogProps = {
  /** The line asked about; null when closed. */
  line: ContextLine | null;
  onClose: () => void;
  /** Delete it; with what chats must never write again, if "Don't bring this back" is ticked. */
  onDelete: (neverMention?: string) => void;
};

const plainLine = (md: string) => plainText(md).slice(0, MAX_NEVER_LENGTH);

/**
 * "Delete this line?", from a line's "…": the line, and "Don't bring this
 * back", which also adds it (as written, or shortened by the person) to
 * Never mention, so no chat writes it again. "Cancel" has the focus.
 */
export function DeleteLineDialog({ line, onClose, onDelete }: DeleteLineDialogProps) {
  const [shown, setShown] = useState<ContextLine | null>(line);
  const [never, setNever] = useState(false);
  const [text, setText] = useState('');
  if (line && line !== shown) {
    setShown(line);
    setNever(false);
    setText(plainLine(line.text));
  }
  const kept = line ?? shown;

  return (
    <Dialog
      open={!!line}
      onClose={onClose}
      title="Delete this line?"
      width={420}
      initialFocus="[data-cancel]"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn" data-cancel onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--danger" disabled={never && !text.trim()} onClick={() => onDelete(never ? text.trim() : undefined)}>
            Delete
          </button>
        </>
      }
    >
      <blockquote className="sd-ctx-quote">{kept ? <InlineMarkdown text={kept.text} /> : null}</blockquote>
      <p className="sd-dialog__text">Chats stop reading it. A chat may write it again if it comes up; to stop that, don’t bring it back.</p>
      <Checkbox className="sd-ctx-never-check" checked={never} onChange={setNever} label="Don’t bring this back" />
      {never && (
        <label className="sd-field sd-ctx-never-field">
          <span className="sd-field__label">Never mention</span>
          <input className="sd-field__input" value={text} maxLength={MAX_NEVER_LENGTH} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
    </Dialog>
  );
}
