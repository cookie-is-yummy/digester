import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDownGlyph } from '../menu/glyphs';
import { StatusLine } from './StatusLine';
import type { ResponseStatus } from './types';
import './ThinkingSteps.css';

/** The line over the whole answer ("Thinking", then "Finished"), as the chat protocol names it (docs/12-app-backend.md › Chat). */
const RUN_ID = 'run';

/** Steps about the backend's drafts of the answer (writing one, checking it): not shown, as they say nothing about the question. */
const ABOUT_DRAFTS = /\bdraft/i;

/** The line over the whole answer. */
export const isRunLine = (s: ResponseStatus) => s.id === RUN_ID;

/** The steps worth showing: not the run's own line, and nothing about drafts. */
export function shownSteps(statuses: readonly ResponseStatus[]): ResponseStatus[] {
  return statuses.filter((s) => !isRunLine(s) && !ABOUT_DRAFTS.test(s.label));
}

/**
 * How an answer was reached: its "Thinking" line with the steps under it
 * while it runs. Once finished, the steps fold away under "Finished 6s";
 * clicking that line shows them again, or hides them.
 */
export function ThinkingSteps({ statuses, className = '' }: { statuses: readonly ResponseStatus[]; className?: string }) {
  const run = statuses.find(isRunLine) ?? statuses[statuses.length - 1];
  const steps = shownSteps(statuses).filter((s) => s !== run);
  const finished = run.done;
  /** The person's own choice; until then, open while it runs and folded once it's finished. */
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = steps.length > 0 && (chosen ?? !finished);

  return (
    <div className={`sd-thinking ${className}`} data-open={open || undefined}>
      {finished && steps.length > 0 ? (
        <button type="button" className="sd-thinking__toggle" aria-expanded={open} onClick={() => setChosen(!open)} title={open ? 'Hide the steps' : 'Show the steps'}>
          <StatusLine status={run} />
          <span className="sd-thinking__chevron" aria-hidden="true">
            <ChevronDownGlyph />
          </span>
        </button>
      ) : (
        <StatusLine status={run} />
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="steps"
            className="sd-thinking__steps"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {steps.map((s) => (
              <StatusLine key={s.id} status={s} className="sd-thinking__step" />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
