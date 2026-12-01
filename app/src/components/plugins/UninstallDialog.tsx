import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import '../rules/buttons.css';

export type UninstallDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The plugin's name; kept while the dialog fades out. */
  name: string;
  /** Rules and tasks that use it, by name: they stop until it's added again. */
  usedBy?: string[];
  onUninstall: () => void;
};

/** Asks before uninstalling: it signs the plugin out, and rules that use it stop. */
export function UninstallDialog({ open, onClose, name, usedBy = [], onUninstall }: UninstallDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Uninstall ${name}?`}
      width={400}
      initialFocus=".sd-rule-btn--plain"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={onUninstall}>
            Uninstall
          </button>
        </>
      }
    >
      <p className="sd-plugin-uninstall">
        {name} is signed out and removed. What it brought in stays in your history.
        {usedBy.length > 0 && (
          <>
            {' '}
            {usedBy.length === 1 ? 'This rule uses it and stops' : 'These rules use it and stop'} until it’s added again:{' '}
            {usedBy.map((r, i) => (
              <span key={r}>
                {i > 0 && (i === usedBy.length - 1 ? ' and ' : ', ')}“{r}”
              </span>
            ))}
            .
          </>
        )}
        {usedBy.length === 0 && ' To keep it signed in but unused, disable it instead.'}
      </p>
    </Dialog>
  );
}
