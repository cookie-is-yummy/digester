import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDownGlyph, RefreshGlyph, StepGlyph } from './glyphs';
import type { ImportCardData, ImportStageData } from './types';
import './ImportCard.css';

export type ImportCardProps = {
  card: ImportCardData;
  /** "Pick up": runs what a stop cut off. */
  onResume?: () => void;
  /** "Send it again" / "Choose a file": opens the file picker. */
  onSend?: () => void;
  /** Picking up: its button waits. */
  busy?: boolean;
  /** Gives the OK the card asks for (`card.ask`), and runs the stages that waited on it. */
  onAllow?: () => void;
  allowing?: boolean;
  /** While it moves (`card.refreshable`): reads where it is now, rather than at the next look. */
  onRefresh?: () => Promise<void>;
};

const OPEN = { height: 'auto', opacity: 1 };
const SHUT = { height: 0, opacity: 0 };
const EASE = { duration: 0.22, ease: [0.3, 0, 0.2, 1] } as const;

const SAID: Record<ImportStageData['status'], string> = {
  pending: 'Not yet: ',
  running: 'Under way: ',
  done: 'Done: ',
  failed: 'Stopped: ',
  skipped: 'Skipped: ',
  interrupted: 'Cut off: ',
};

function Stage({ stage }: { stage: ImportStageData }) {
  return (
    <li className="sd-import-stage" data-status={stage.status}>
      <span className="sd-import-stage__dot" aria-hidden="true" />
      <span className="sd-import-stage__label">
        <span className="sd-visually-hidden">{SAID[stage.status]}</span>
        {stage.label}
      </span>
      {stage.meta && <span className="sd-import-stage__meta">{stage.meta}</span>}
      {stage.progress !== undefined && <Bar className="sd-import-stage__bar" progress={stage.progress} />}
    </li>
  );
}

/** The stage to show while a job moves: the one under way, else the next to run, else the last. */
function currentStage(stages: ImportStageData[]): number {
  const running = stages.findIndex((s) => s.status === 'running');
  if (running >= 0) return running;
  const next = stages.findIndex((s) => s.status === 'pending');
  return next >= 0 ? next : stages.length - 1;
}

function Bar({ progress, className }: { progress: number; className: string }) {
  return (
    <span className={className} aria-hidden="true">
      <span style={{ transform: `scaleX(${progress})` }} />
    </span>
  );
}

/**
 * An import on its plugin's page, as one of the connection's cards: what's
 * happening (sending the file, bringing it in, in, stopped, not brought in).
 * While it moves, one line says which step it's on ("4/9", the step, its
 * count) over that step's bar; "Show all steps" opens the whole list, each
 * with its count, its time or why it didn't run, and folds it again. A
 * finished job's steps stay folded behind "Show the steps".
 */
export function ImportCard({ card, onResume, onSend, busy = false, onAllow, allowing = false, onRefresh }: ImportCardProps) {
  const [open, setOpen] = useState(false);
  // Turns once per press (a single small move); the button waits until the list is read.
  const [turns, setTurns] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    if (!onRefresh || refreshing) return;
    setTurns((n) => n + 1);
    setRefreshing(true);
    void onRefresh().finally(() => setRefreshing(false));
  };
  const listId = useId();
  const shown = card.stages.length > 0 && open;
  const moving = card.status === 'working' && !card.folded && card.stages.length > 0;
  const at = moving ? currentStage(card.stages) : -1;
  const now = at >= 0 ? card.stages[at] : undefined;
  const action =
    card.action === 'resume'
      ? onResume && { label: busy ? 'Picking up…' : 'Pick up', run: onResume }
      : card.action === 'send'
        ? onSend && { label: 'Send it again', run: onSend }
        : undefined;
  return (
    <li className="sd-plugin-step sd-import" data-status={card.status === 'working' ? 'pending' : card.status} data-working={card.status === 'working' || undefined}>
      <span className="sd-plugin-step__mark">
        <StepGlyph status={card.status === 'working' ? 'pending' : card.status} />
      </span>
      <span className="sd-plugin-step__body">
        <span className="sd-plugin-step__title" role="status">
          {card.title}
        </span>
        {card.text && <span className="sd-plugin-step__text">{card.text}</span>}
        {card.ask && onAllow && (
          <span className="sd-import__ask">
            <span>{card.ask.text}</span>
            <button type="button" className="sd-btn" disabled={allowing} onClick={onAllow}>
              {allowing ? 'Allowing…' : card.ask.label}
            </button>
          </span>
        )}
        {card.progress !== undefined && (
          <span className="sd-import__bar" role="progressbar" aria-label="Sent" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(card.progress * 100)}>
            <span style={{ transform: `scaleX(${card.progress})` }} />
          </span>
        )}
        {now && !open && (
          <span className="sd-import-now" data-status={now.status}>
            <span className="sd-import-now__row">
              <span className="sd-import-now__count" aria-label={`Step ${at + 1} of ${card.stages.length}:`}>
                {at + 1}/{card.stages.length}
              </span>
              <span className="sd-import-now__label">{now.label}</span>
              {now.meta && <span className="sd-import-now__meta">{now.meta}</span>}
            </span>
            {now.progress !== undefined && <Bar className="sd-import-now__bar" progress={now.progress} />}
          </span>
        )}
        {card.stages.length > 0 && (
          <button type="button" className="sd-import__toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((o) => !o)} data-open={open || undefined}>
            {open ? 'Hide the steps' : moving ? 'Show all steps' : 'Show the steps'}
            <ChevronDownGlyph size={9} />
          </button>
        )}
        <AnimatePresence initial={false}>
          {shown && (
            <motion.span key="stages" className="sd-import__clip" initial={SHUT} animate={OPEN} exit={SHUT} transition={EASE}>
              <ol id={listId} className="sd-import__stages" aria-label="Steps">
                {card.stages.map((s) => (
                  <Stage key={s.id} stage={s} />
                ))}
              </ol>
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {action && (
        <button type="button" className={`sd-btn${card.action === 'resume' ? ' sd-btn--primary' : ''}`} disabled={busy} onClick={action.run}>
          {action.label}
        </button>
      )}
      {!action && card.refreshable && onRefresh && (
        <button type="button" className="sd-btn sd-btn--ghost sd-btn--sm sd-import__refresh" aria-busy={refreshing || undefined} onClick={refresh}>
          <span className="sd-import__refresh-icon" style={{ rotate: `${turns * 360}deg` }}>
            <RefreshGlyph />
          </span>
          Refresh
        </button>
      )}
    </li>
  );
}
