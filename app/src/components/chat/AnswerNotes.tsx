import { useState } from 'react';
import type { ContextNote, RuleConfirm, TaskOffer, WebOffer } from '../../chat/protocol';
import { PersonGlyph } from './glyphs';
import '../rules/buttons.css';
import './AnswerNotes.css';

export type AnswerNotesProps = {
  /** What the answer changed in the person's context (A-013 F3). */
  notes?: readonly ContextNote[];
  /** A rule it set up that waits for a YES (A-013 F2). */
  confirm?: RuleConfirm;
  /** A task the answer offers (search-loop A-058). */
  offer?: TaskOffer;
  /** "Set it up": opens the task editor with the offer's draft. Nothing is made until it's saved there. */
  onSetUpOffer?: (offer: TaskOffer) => void;
  /** The answer offers to allow web search (search-loop A-062). */
  webOffer?: WebOffer;
  /** Web search is already allowed: the card says so and has no button. */
  webAllowed?: boolean;
  /** "Allow web search": their yes, then the question is asked again. Rejects if the yes didn't go through. */
  onAllowWeb?: () => Promise<void>;
  /** A note was clicked: show the line on the Context page. */
  onOpenContext?: (note: ContextNote) => void;
  /** Takes back a line the answer added. Resolves once it's gone; rejects if it couldn't be. */
  onUndo?: (note: ContextNote) => Promise<void>;
  /** "Start": the rule runs from now on. Rejects if that didn't go through. */
  onStartRule?: (rule: RuleConfirm) => Promise<void>;
  /** "Not now": it stays waiting on the Rules page. */
  onLaterRule?: (rule: RuleConfirm) => void;
};

const SAID: Record<ContextNote['action'], string> = {
  added: 'Added to your context',
  changed: 'Changed in your context',
  removed: 'Taken out of your context',
  suggested: 'Suggested a change to your context',
};

/** One note: "Added to your context: …", which opens the line; Undo shows on hover for an added line. */
function Note({ note, onOpen, onUndo }: { note: ContextNote; onOpen?: () => void; onUndo?: () => Promise<void> }) {
  const [undone, setUndone] = useState<'no' | 'busy' | 'yes'>('no');
  if (undone === 'yes') {
    return (
      <p className="sd-answer-note">
        <PersonGlyph size={10} />
        <span className="sd-answer-note__text">Taken back: {note.text}</span>
      </p>
    );
  }
  return (
    <p className="sd-answer-note">
      <PersonGlyph size={10} />
      <button type="button" className="sd-answer-note__text" onClick={onOpen} disabled={!onOpen}>
        {SAID[note.action]}: {note.text}
      </button>
      {onUndo && note.action === 'added' && note.lineId && (
        <button
          type="button"
          className="sd-answer-note__undo"
          disabled={undone === 'busy'}
          onClick={() => {
            setUndone('busy');
            onUndo().then(
              () => setUndone('yes'),
              () => setUndone('no'),
            );
          }}
        >
          Undo
        </button>
      )}
    </p>
  );
}

/** The rule waiting for a YES: its title and preview, "Start" and "Not now". */
function RuleCard({ rule, onStart, onLater }: { rule: RuleConfirm; onStart?: () => Promise<void>; onLater?: () => void }) {
  const [state, setState] = useState<'asking' | 'starting' | 'started' | 'later' | 'failed'>('asking');
  const settled = state === 'started' || state === 'later';
  return (
    <div className="sd-answer-rule" role="group" aria-label={`Start “${rule.title}”?`} data-settled={settled || undefined}>
      <div className="sd-answer-rule__body">
        <span className="sd-answer-rule__title">{rule.title}</span>
        <span className="sd-answer-rule__preview">{rule.preview}</span>
        {state === 'failed' && (
          <span className="sd-answer-rule__said" role="alert">
            It couldn’t be started. Try again, or start it from the Rules page.
          </span>
        )}
        {settled && (
          <span className="sd-answer-rule__said" role="status">
            {state === 'started' ? 'Started. It’s on the Rules page.' : 'It waits on the Rules page until you start it.'}
          </span>
        )}
      </div>
      {!settled && (
        <div className="sd-answer-rule__actions">
          <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={() => (setState('later'), onLater?.())} disabled={state === 'starting'}>
            Not now
          </button>
          <button
            type="button"
            className="sd-rule-btn sd-rule-btn--strong"
            disabled={state === 'starting' || !onStart}
            onClick={() => {
              if (!onStart) return;
              setState('starting');
              onStart().then(
                () => setState('started'),
                () => setState('failed'),
              );
            }}
          >
            Start
          </button>
        </div>
      )}
    </div>
  );
}

/** A task the answer offers: the question, "Not now" and "Set it up" (which opens the editor; saving there is the yes). */
function OfferCard({ offer, onSetUp }: { offer: TaskOffer; onSetUp?: () => void }) {
  const [state, setState] = useState<'asking' | 'opened' | 'later'>('asking');
  return (
    <div className="sd-answer-rule sd-answer-offer" role="group" aria-label={offer.label} data-settled={state !== 'asking' || undefined}>
      <div className="sd-answer-rule__body">
        <span className="sd-answer-rule__title">{offer.label}</span>
        <span className="sd-answer-rule__preview">Nothing is set up until you save it. A task only reads your history.</span>
        {state === 'later' && (
          <span className="sd-answer-rule__said" role="status">
            Left as it is.
          </span>
        )}
      </div>
      {state !== 'later' && (
        <div className="sd-answer-rule__actions">
          {state === 'asking' && (
            <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={() => setState('later')}>
              Not now
            </button>
          )}
          <button type="button" className="sd-rule-btn sd-rule-btn--strong" disabled={!onSetUp} onClick={() => (setState('opened'), onSetUp?.())}>
            Set it up
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * "Allow web search?": what would leave the computer, in the backend's words, then "Not now" and the button.
 * Nothing is allowed before the press; after it the question is asked again, once.
 */
function WebCard({ offer, allowed, onAllow }: { offer: WebOffer; allowed?: boolean; onAllow?: () => Promise<void> }) {
  const [state, setState] = useState<'asking' | 'allowing' | 'allowed' | 'later' | 'failed'>('asking');
  const on = state === 'allowed' || (allowed && state !== 'allowing');
  const said = on ? (state === 'allowed' ? 'Web search is on. Asking again.' : 'Web search is on.') : state === 'later' ? 'Left off.' : state === 'failed' ? 'That didn’t go through. Try again.' : null;
  return (
    <div className="sd-answer-rule sd-answer-web" role="group" aria-label={offer.label} data-settled={on || state === 'later' || undefined}>
      <div className="sd-answer-rule__body">
        <span className="sd-answer-rule__title">{offer.label}</span>
        {!on && state !== 'later' && <span className="sd-answer-rule__preview">{offer.detail}</span>}
        {said && (
          <span className="sd-answer-rule__said" role="status">
            {said}
          </span>
        )}
      </div>
      {!on && state !== 'later' && (
        <div className="sd-answer-rule__actions">
          <button type="button" className="sd-rule-btn sd-rule-btn--plain" disabled={state === 'allowing'} onClick={() => setState('later')}>
            Not now
          </button>
          <button
            type="button"
            className="sd-rule-btn sd-rule-btn--strong"
            disabled={!onAllow || state === 'allowing'}
            onClick={() => {
              if (!onAllow) return;
              setState('allowing');
              onAllow().then(
                () => setState('allowed'),
                () => setState('failed'),
              );
            }}
          >
            Allow web search
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Under a finished answer, before its footer: what it changed in the
 * person's context, one muted line each, and a card for a rule it set up
 * that waits for their YES. Always after the answer's own words and status
 * lines, whatever order the stream sent them in.
 */
export function AnswerNotes({ notes = [], confirm, offer, onSetUpOffer, webOffer, webAllowed, onAllowWeb, onOpenContext, onUndo, onStartRule, onLaterRule }: AnswerNotesProps) {
  if (!notes.length && !confirm && !offer && !webOffer) return null;
  return (
    <div className="sd-answer-notes">
      {confirm && <RuleCard rule={confirm} onStart={onStartRule && (() => onStartRule(confirm))} onLater={onLaterRule && (() => onLaterRule(confirm))} />}
      {offer && !confirm && <OfferCard offer={offer} onSetUp={onSetUpOffer && (() => onSetUpOffer(offer))} />}
      {webOffer && !confirm && <WebCard offer={webOffer} allowed={webAllowed} onAllow={onAllowWeb} />}
      {notes.map((note, i) => (
        <Note key={`${note.lineId ?? ''}${i}`} note={note} onOpen={onOpenContext && (() => onOpenContext(note))} onUndo={onUndo && (() => onUndo(note))} />
      ))}
    </div>
  );
}
