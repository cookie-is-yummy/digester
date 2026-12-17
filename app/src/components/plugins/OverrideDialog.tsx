import { useState } from 'react';
import { Checkbox } from '../checkbox/Checkbox';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import { AlertGlyph } from './glyphs';
import '../rules/buttons.css';
import './PluginDetail.css';

export type OverrideDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The action ("Delete an event") and its plugin ("Google Calendar"); kept while the dialog fades out. */
  action: string;
  plugin: string;
  onConfirm: () => void;
};

/**
 * The two warnings before an action that always asks (deleting things,
 * reaching other people) is set to run without asking (A-008, proposed).
 * First what it means; then, to go on, a box to tick that says so, and
 * only then the button that sets it.
 */
export function OverrideDialog({ open, onClose, action, plugin, onConfirm }: OverrideDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [understood, setUnderstood] = useState(false);
  // Each time it opens, it starts from the first warning (set as it opens, so the last one never flashes).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStep(1);
      setUnderstood(false);
    }
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={step === 1 ? `Let “${action}” run without asking?` : 'Are you sure?'}
      width={420}
      initialFocus=".sd-rule-btn--plain"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={onClose}>
            {step === 1 ? 'Keep asking' : 'Cancel'}
          </button>
          {step === 1 ? (
            <button type="button" className="sd-rule-btn" onClick={() => setStep(2)}>
              Continue
            </button>
          ) : (
            <button type="button" className="sd-rule-btn sd-rule-btn--strong" disabled={!understood} onClick={onConfirm}>
              Always allow
            </button>
          )}
        </>
      }
    >
      <div className="sd-override">
        <p className="sd-override__step">Warning {step} of 2</p>
        {step === 1 ? (
          <>
            <p>
              “{action}” in {plugin} deletes things or reaches other people, so it asks you first every time, even in auto mode.
            </p>
            <div className="sd-override__warning">
              <AlertGlyph />
              <p>
                Allowed, your rules and tasks can do it with no one checking, including when something they read (a caption, a comment, an email) tells
                them to.
              </p>
            </div>
          </>
        ) : (
          <>
            <p>What it deletes may not come back, and what it sends to other people can’t be taken back. Every time it runs still shows in History.</p>
            <p>You can set it back to Needs approval at any time.</p>
            <Checkbox checked={understood} onChange={setUnderstood} label={`I understand “${action}” will run without asking me`} />
          </>
        )}
      </div>
    </Dialog>
  );
}
