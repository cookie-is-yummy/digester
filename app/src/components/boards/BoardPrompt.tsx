import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { StatusLine } from '../chat/StatusLine';
import { DialogCloseGlyph } from '../rules/glyphs';
import type { BoardAgentState } from './useBoardAgent';
import './BoardPrompt.css';

/*
 * The board's prompt, at the bottom: one box (with the chat's model and
 * Auto pickers) that the router hands to the right agent. It shows when the
 * pointer nears the bottom, on "/", while it's in use, or while the top bar
 * is kept shown. Above it, a line on what the prompt is doing.
 */

export type BoardPromptProps = {
  shown: boolean;
  composer: ReactNode;
  state: BoardAgentState;
  onDismiss: () => void;
  dock: RefObject<HTMLDivElement | null>;
  /** What an agent said back (an answer, a proposal), over the prompt. */
  panel?: ReactNode;
};

export function BoardPrompt({ shown, composer, state, onDismiss, dock, panel }: BoardPromptProps) {
  // How tall the prompt is, for what sits above it (the results strip).
  useLayoutEffect(() => {
    const el = dock.current;
    if (!el?.parentElement) return;
    const set = () => el.parentElement?.style.setProperty('--sd-board-dock', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [dock]);

  const busy = state.status === 'routing' || state.status === 'searching' || state.status === 'thinking';
  // When this step of the prompt started, for the status line's count.
  const [since, setSince] = useState(() => Date.now());
  useEffect(() => setSince(Date.now()), [state.status]);

  const note =
    state.status === 'routing' ? (
      <StatusLine
        status={{
          type: 'status',
          id: 'route',
          label: 'Reading the prompt',
          done: false,
          startedAt: since,
        }}
      />
    ) : state.status === 'searching' ? (
      <StatusLine
        status={{
          type: 'status',
          id: 'search',
          label: `Searching for “${state.query}”`,
          done: false,
          startedAt: since,
        }}
      />
    ) : state.status === 'thinking' ? (
      <StatusLine
        status={{
          type: 'status',
          id: state.agent,
          label: state.agent === 'ask' ? `Reading ${state.read === 1 ? '1 thing' : `${state.read} things`} on the board` : state.adjusting ? 'Adjusting the proposal' : `Working out changes to ${state.read === 1 ? '1 thing' : `${state.read} things`}`,
          done: false,
          startedAt: since,
        }}
      />
    ) : state.status === 'failed' ? (
      <span className="sd-board-prompt__text" role="alert">
        That didn’t work: {state.error}
      </span>
    ) : null;

  return (
    <div ref={dock} className="sd-board-prompt" data-shown={shown || busy || !!panel || undefined} data-board-control onPointerDown={(e) => e.stopPropagation()}>
      <AnimatePresence initial={false}>
        {panel && (
          <motion.div
            key={state.status}
            className="sd-board-prompt__panel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {panel}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {note && (
          <motion.div
            key={state.status}
            className="sd-board-prompt__note"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            {note}
            {!busy && (
              <button type="button" className="sd-board-prompt__dismiss" aria-label="Dismiss" title="Dismiss" onClick={onDismiss}>
                <DialogCloseGlyph />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <div
        className="sd-board-prompt__box"
        onKeyDown={(e) => {
          if (e.key === 'Escape') (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        {composer}
      </div>
    </div>
  );
}
