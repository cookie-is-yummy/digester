import { Fragment, type ReactNode } from 'react';
import type { BoardElementKind } from '../../boards/types';
import { PlatformMark } from '../embed/platformMarks';
import type { PlatformId } from '../embed/platforms';
import { DialogCloseGlyph } from '../rules/glyphs';
import './BoardAgentPanel.css';

/*
 * What an agent said back about the board, over the prompt: an answer, with
 * the things it's about as chips (hover one to ring it on the board, click
 * to go to it); or a proposal, with its steps and Accept / Dismiss, while
 * the board shows it marked.
 */

/** A thing an answer is about, as its chip shows it. */
export type CiteChip = { id: string; name: string; kind: BoardElementKind; source?: string };

/** An agent's plain text: paragraphs split by blank lines; lines starting "- " as a list. Shown as text, never as markup. */
function AgentText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n');
        const items = lines.filter((l) => /^\s*[-•]\s+/.test(l));
        const lead = lines.filter((l) => !/^\s*[-•]\s+/.test(l));
        return (
          <Fragment key={i}>
            {lead.length > 0 && <p>{lead.join(' ')}</p>}
            {items.length > 0 && (
              <ul>
                {items.map((l, j) => (
                  <li key={j}>{l.replace(/^\s*[-•]\s+/, '')}</li>
                ))}
              </ul>
            )}
          </Fragment>
        );
      })}
    </>
  );
}

function Card({
  kicker,
  title,
  onClose,
  children,
  footer,
  kind,
}: {
  kicker: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  kind: 'answer' | 'proposal';
}) {
  return (
    <section className="sd-board-agent" data-kind={kind} aria-label={kicker}>
      <header className="sd-board-agent__head">
        <span className="sd-board-agent__kicker">{kicker}</span>
        <span className="sd-board-agent__title" title={title}>
          {title}
        </span>
        <button type="button" className="sd-board-prompt__dismiss" aria-label="Close" title="Close (Esc)" onClick={onClose}>
          <DialogCloseGlyph />
        </button>
      </header>
      <div className="sd-board-agent__body sd-scroll">{children}</div>
      {footer}
    </section>
  );
}

export function BoardAnswerCard({
  question,
  text,
  cites,
  onHover,
  onShow,
  onClose,
}: {
  question: string;
  text: string;
  cites: readonly CiteChip[];
  onHover: (id: string | null) => void;
  onShow: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Card kind="answer" kicker="Answer" title={question} onClose={onClose}>
      <div className="sd-board-agent__text">
        <AgentText text={text} />
      </div>
      {cites.length > 0 && (
        <ul className="sd-board-agent__cites" aria-label="What it’s about">
          {cites.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="sd-board-agent__cite"
                title={`${c.name}\nClick to go to it`}
                onPointerEnter={() => onHover(c.id)}
                onPointerLeave={() => onHover(null)}
                onFocus={() => onHover(c.id)}
                onBlur={() => onHover(null)}
                onClick={() => onShow(c.id)}
              >
                {c.kind === 'media' && c.source && c.source !== 'web' ? <PlatformMark platform={c.source as PlatformId} size={12} /> : <KindDot kind={c.kind} />}
                <span>{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function BoardProposalCard({
  summary,
  steps,
  note,
  onAccept,
  onDismiss,
  onAdjust,
}: {
  summary: string;
  steps: readonly { text: string; ok: boolean }[];
  /** Why the last try to adjust it didn't work. */
  note?: string;
  onAccept: () => void;
  onDismiss: () => void;
  /** Puts the caret in the prompt: what's typed there next adjusts this proposal (search-loop A-056). */
  onAdjust?: () => void;
}) {
  const can = steps.some((s) => s.ok);
  return (
    <Card
      kind="proposal"
      kicker="Proposed"
      title={summary}
      onClose={onDismiss}
      footer={
        <footer className="sd-board-agent__foot">
          <span className="sd-board-agent__hint">
            {note
              ? `It wasn’t adjusted: ${note}`
              : can
                ? 'Shown on the board, dashed. Nothing changes until you accept. To adjust it, say how below.'
                : 'None of these can be made on the board as it is now.'}
          </span>
          {onAdjust && (
            <button type="button" className="sd-board-agent__button" onClick={onAdjust} title="Say what to change about this proposal">
              Add a follow-up
            </button>
          )}
          <button type="button" className="sd-board-agent__button" onClick={onDismiss} title="Dismiss (Esc)">
            Dismiss
          </button>
          <button type="button" className="sd-board-agent__button" data-primary disabled={!can} onClick={onAccept} title="Accept (Enter)">
            Accept
          </button>
        </footer>
      }
    >
      <ol className="sd-board-agent__steps">
        {steps.map((s, i) => (
          <li key={i} data-skipped={!s.ok || undefined}>
            {s.text}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function KindDot({ kind }: { kind: BoardElementKind }) {
  return <span className="sd-board-agent__dot" data-kind={kind} aria-hidden="true" />;
}
