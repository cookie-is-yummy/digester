import { useEffect, useRef } from 'react';
import { StatusLine } from '../chat/StatusLine';
import './FeedEndPrompt.css';

export type FeedEndPromptProps = {
  /** The question, in the status line's style. */
  question?: string;
  acceptLabel?: string;
  declineLabel?: string;
  /** Said yes: now looking (the line glints, counting the seconds, and the buttons go). */
  busy?: { label: string; startedAt: number } | null;
  /**
   * In view and waiting for an answer: Enter says yes and Esc says no, unless
   * the person is typing somewhere or another control has the keyboard.
   */
  active?: boolean;
  /** Without it there's no yes: only the decline, e.g. to go back. */
  onAccept?: () => void;
  onDecline: () => void;
};

/** The keyboard is in a text field: its keys are the person's typing. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

/**
 * Whether a key pressed on `target` is free for the prompt: nothing has the
 * keyboard, or only the carousel's thumbnail does (Enter there would
 * otherwise open the last item).
 */
function isFree(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || target === document.body) return true;
  return !isTyping(target) && target.closest('.sd-carousel__card') !== null;
}

/**
 * What the self-feed asks past its last result: a line in the loading
 * status's style, held still, and a yes and a no as rounded buttons, each
 * with its key (Enter, Esc) on a small keycap. Saying yes turns it into a
 * status under way while the extra results are found.
 */
export function FeedEndPrompt({
  question = 'Want suggestions from outside your watches and saves?',
  acceptLabel = 'Yes, show me more',
  declineLabel = 'No thanks',
  busy = null,
  active = false,
  onAccept,
  onDecline,
}: FeedEndPromptProps) {
  const answers = useRef({ onAccept, onDecline });
  useEffect(() => {
    answers.current = { onAccept, onDecline };
  });

  const listening = active && busy === null;
  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !isFree(e.target)) return;
      if (e.key === 'Enter' && answers.current.onAccept) answers.current.onAccept();
      else if (e.key === 'Escape') answers.current.onDecline();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listening]);

  return (
    <div className="sd-feed-end" role={busy ? 'status' : 'group'} aria-label={busy ? undefined : question}>
      <StatusLine
        className="sd-feed-end__line"
        status={busy ? { type: 'status', id: 'feed-end', label: busy.label, done: false, startedAt: busy.startedAt } : { type: 'status', id: 'feed-end', label: question, done: true }}
      />
      <div className="sd-feed-end__actions" data-gone={busy !== null || undefined} aria-hidden={busy !== null || undefined}>
        <button type="button" className="sd-feed-end__button" onClick={onDecline} disabled={busy !== null} aria-keyshortcuts="Escape">
          {declineLabel}
          <kbd className="sd-feed-end__key">Esc</kbd>
        </button>
        {onAccept && (
          <button type="button" className="sd-feed-end__button sd-feed-end__button--yes" onClick={onAccept} disabled={busy !== null} aria-keyshortcuts="Enter">
            {acceptLabel}
            <kbd className="sd-feed-end__key" aria-label="Enter">
              ↵
            </kbd>
          </button>
        )}
      </div>
    </div>
  );
}
