import { StatusLine } from '../chat/StatusLine';
import './FeedEndPrompt.css';

export type FeedEndPromptProps = {
  /** The question, in the status line's style. */
  question?: string;
  acceptLabel?: string;
  declineLabel?: string;
  /** Said yes: now looking (the line glints, counting the seconds, and the buttons go). */
  busy?: { label: string; startedAt: number } | null;
  onAccept: () => void;
  onDecline: () => void;
};

/**
 * What the self-feed asks past its last result: a line in the loading
 * status's style, held still, and a yes and a no. Saying yes turns it into
 * a status under way while the extra results are found.
 */
export function FeedEndPrompt({
  question = 'Want suggestions from outside your watches and saves?',
  acceptLabel = 'Yes, show me more',
  declineLabel = 'No thanks',
  busy = null,
  onAccept,
  onDecline,
}: FeedEndPromptProps) {
  return (
    <div className="sd-feed-end" role={busy ? 'status' : 'group'} aria-label={busy ? undefined : question}>
      <StatusLine
        className="sd-feed-end__line"
        status={busy ? { type: 'status', id: 'feed-end', label: busy.label, done: false, startedAt: busy.startedAt } : { type: 'status', id: 'feed-end', label: question, done: true }}
      />
      <div className="sd-feed-end__actions" data-gone={busy !== null || undefined} aria-hidden={busy !== null || undefined}>
        <button type="button" className="sd-feed-end__button sd-feed-end__button--yes" onClick={onAccept} disabled={busy !== null}>
          {acceptLabel}
        </button>
        <button type="button" className="sd-feed-end__button" onClick={onDecline} disabled={busy !== null}>
          {declineLabel}
        </button>
      </div>
    </div>
  );
}
