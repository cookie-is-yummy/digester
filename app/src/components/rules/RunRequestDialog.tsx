import type { RequestAnswer } from '../../rules/types';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph, IntegrationGlyph } from './glyphs';
import type { RunRequestData } from './types';
import './buttons.css';
import './RunRequestDialog.css';

export type RunRequestDialogProps = {
  open: boolean;
  onClose: () => void;
  /** What it asks; kept while the dialog fades out. */
  request: RunRequestData | null;
  /** The rule's name. */
  rule: string;
  /** When the run began: "Today at 8:00 PM". */
  when?: string;
  onAnswer: (answer: RequestAnswer) => void;
};

/**
 * What a run that stopped to ask wants to do, and the person's answer: not
 * this time, this once, or from now on (it joins "Always allowed", where it
 * can be taken back). Closing it leaves the run waiting.
 */
export function RunRequestDialog({ open, onClose, request, rule, when, onAnswer }: RunRequestDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Allow this action?"
      width={440}
      initialFocus=".sd-rule-btn--strong"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={() => onAnswer('deny')}>
            Don’t allow
          </button>
          <button type="button" className="sd-rule-btn" onClick={() => onAnswer('allow_once')}>
            Allow once
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={() => onAnswer('always')}>
            Always allow
          </button>
        </>
      }
    >
      {request && (
        <div className="sd-run-request">
          <p className="sd-run-request__intro">
            “{rule}”{when ? `, run ${when.charAt(0).toLowerCase()}${when.slice(1)},` : ''} stopped to ask before it goes on.
          </p>
          <div className="sd-run-request__action">
            <span className="sd-run-request__icon"><IntegrationGlyph id={request.integrationId} /></span>
            <span className="sd-run-request__names">
              <span className="sd-run-request__integration">{request.integration}</span>
              <span className="sd-run-request__label">{request.action}</span>
            </span>
          </div>
          <p className="sd-run-request__detail">{request.detail}</p>
          <p className="sd-run-request__note">
            “Always allow” lets it do this without asking from now on; it’s listed under Always allowed, where you can take it back.
          </p>
        </div>
      )}
    </Dialog>
  );
}
