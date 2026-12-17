import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';

export type HistoryOffDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The source's name; kept while the dialog fades out. */
  name: string;
  onTurnOff: () => void;
};

/**
 * Asks before a source's history is set aside (A-013 F21): what its exports
 * brought in stops being used, though nothing is deleted. Not the same as
 * disabling the plugin, which only stops it reaching the account.
 */
export function HistoryOffDialog({ open, onClose, name, onTurnOff }: HistoryOffDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Turn off your ${name} history?`}
      width={400}
      initialFocus="[data-cancel]"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn" data-cancel onClick={onClose}>
            Keep it on
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--danger" onClick={onTurnOff}>
            Turn it off
          </button>
        </>
      }
    >
      <p className="sd-plugin-uninstall">
        Answers, digests, themes and rules stop using what came in from your {name} export until you turn it back on. Nothing is deleted. Most of what this app knows about you
        comes from here, so it’s best left on.
      </p>
    </Dialog>
  );
}
