import { Dialog } from '../dialog/Dialog';
import { BoltGlyph, ClockGlyph, DialogCloseGlyph } from '../rules/glyphs';
import type { ScheduledItemData } from './types';
import '../rules/buttons.css';
import './ProjectDialogs.css';

export type ScheduledDialogProps = {
  open: boolean;
  onClose: () => void;
  items: readonly ScheduledItemData[];
  /** A row: its own page. */
  onOpen: (id: string) => void;
  /** "New": a rule or task for this project. */
  onAdd: () => void;
};

/**
 * "Rules and tasks" (Image 5): what runs for this project, a row each: a
 * clock (set times) or a bolt (something happening), its name, when it
 * runs, and whether it's running. A row opens its page.
 */
export function ScheduledDialog({ open, onClose, items, onOpen, onAdd }: ScheduledDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Rules and tasks"
      width={560}
      closeIcon={<DialogCloseGlyph />}
      actions={
        <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={onAdd}>
          New
        </button>
      }
    >
      <ul className="sd-scheduled__list">
        {items.map((r) => (
          <li key={r.id}>
            <button type="button" className="sd-scheduled__row" onClick={() => onOpen(r.id)}>
              <span className="sd-scheduled__icon">{r.timed ? <ClockGlyph /> : <BoltGlyph />}</span>
              <span className="sd-scheduled__title">{r.title}</span>
              <span className="sd-scheduled__when">{r.when}</span>
              <span className="sd-scheduled__status" data-tone={r.tone}>
                {r.status}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
