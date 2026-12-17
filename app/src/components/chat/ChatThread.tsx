import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ChatTurn } from '../../chat/useChat';
import { AnswerNotes, type AnswerNotesProps } from './AnswerNotes';
import { ResponseFooter } from './ResponseFooter';
import { ResponseText, type Reveal } from './ResponseText';
import { SentPrompt } from './SentPrompt';
import type { CitationSource, ResponseFeedback } from './types';
import './ChatThread.css';
import { rem } from '../../styles/scale';

export type ChatThreadProps = {
  turns: ChatTurn[];
  onCitationOpen?: (sources: CitationSource[]) => void;
  /** Delay before the first prompt's bubble rises in, so it follows the prompt box's move. */
  firstEntranceDelay?: number;
  /** An answer was rated from its footer. */
  onFeedback?: (turnId: string, feedback: ResponseFeedback | null) => void;
  /** "N sources" under an answer was clicked. */
  onSourcesOpen?: (turnId: string) => void;
  /** The "…" at the end of an answer's footer (a placeholder for its menu). */
  onMore?: (turnId: string) => void;
  /** "Scroll through these" under an answer with cards: a scroll session of them. */
  onScroll?: (turnId: string) => void;
  /** What a note or rule card under an answer does (AnswerNotes). */
  noteActions?: Pick<AnswerNotesProps, 'onOpenContext' | 'onUndo' | 'onStartRule' | 'onLaterRule' | 'onSetUpOffer' | 'webAllowed'> & {
    /** "Allow web search" on a turn's card: their yes, then that turn's question is asked again (A-062). */
    onAllowWeb?: (prompt: string) => Promise<void>;
  };
  /** How answers appear as they arrive: a word or a paragraph at a time (ResponseText). */
  reveal?: Reveal;
};

const EASE = [0.32, 0.72, 0, 1] as const;

/** Down arrow from chat1.svg (arrow-down-outline: 512 grid, 48 stroke, drawn 12.39px). */
function ArrowDownGlyph() {
  return (
    <svg width={rem(12.39)} height={rem(12.39)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M112,268L256,412L400,268" />
      <path d="M256,392L256,100" />
    </svg>
  );
}

/**
 * The conversation: each prompt in its bubble, then its answer. A new prompt
 * rises in and is scrolled to the top, so its answer has the room below it.
 * When there's more below than fits, a round button above the prompt box
 * scrolls to the end.
 */
export function ChatThread({ turns, onCitationOpen, firstEntranceDelay = 0, onFeedback, onSourcesOpen, onMore, onScroll, noteActions, reveal }: ChatThreadProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  // Turns already answered when the thread opened (an earlier chat) don't
  // animate in. The prompt that opened it is still under way, so it does.
  const [initialIds] = useState(
    () => new Set(turns.filter((t) => t.status !== 'waiting' && t.status !== 'streaming').map((t) => t.id)),
  );
  const lastId = turns[turns.length - 1]?.id;

  /** How far the end of the last answer is past the bottom of the view. */
  const overflow = useCallback(() => {
    const scroller = scrollerRef.current;
    const last = lastRef.current;
    if (!scroller || !last) return 0;
    const padBottom = parseFloat(getComputedStyle(scroller).paddingBottom);
    return last.getBoundingClientRect().bottom - (scroller.getBoundingClientRect().bottom - padBottom);
  }, []);

  const check = useCallback(() => setBelow(overflow() > 1), [overflow]);

  // The view's height, so the last turn can be at least that tall and a new
  // prompt can sit at the top. Watch the last answer grow, too.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const ro = new ResizeObserver(() => {
      scroller.style.setProperty('--sd-thread-view', `${scroller.clientHeight}px`);
      check();
    });
    ro.observe(scroller);
    if (lastRef.current) ro.observe(lastRef.current);
    return () => ro.disconnect();
  }, [check, lastId]);

  // A new prompt (not the first): bring it to the top.
  const seen = useRef(turns.length);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const turn = scroller?.querySelector<HTMLElement>(`[data-turn="${lastId}"]`);
    if (turns.length > seen.current && turns.length > 1 && scroller && turn) {
      const padTop = parseFloat(getComputedStyle(scroller).paddingTop);
      scroller.scrollTo({ top: turn.offsetTop - padTop, behavior: 'smooth' });
    }
    seen.current = turns.length;
  }, [turns.length, lastId]);

  const toEnd = () => {
    scrollerRef.current?.scrollBy({ top: overflow(), behavior: 'smooth' });
  };

  return (
    <div className="sd-thread">
      <div ref={scrollerRef} className="sd-thread__scroller sd-scroll" onScroll={check}>
        <div className="sd-thread__column" aria-label="Conversation">
          {turns.map((turn, i) => {
            const isLast = turn.id === lastId;
            const enter = !initialIds.has(turn.id);
            return (
              <article key={turn.id} data-turn={turn.id} className={`sd-turn${isLast ? ' sd-turn--last' : ''}`}>
                <div ref={isLast ? lastRef : undefined} className="sd-turn__content">
                  <motion.div
                    initial={enter ? { opacity: 0, y: 16 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: EASE, delay: i === 0 ? firstEntranceDelay : 0 }}
                  >
                    <SentPrompt text={turn.prompt} />
                  </motion.div>
                  {/* The answer opens once its bubble has risen in. */}
                  <motion.div
                    className="sd-turn__response"
                    initial={enter ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3, ease: 'easeOut', delay: (i === 0 ? firstEntranceDelay : 0) + 0.3 }}
                  >
                    <ResponseText
                      blocks={turn.blocks}
                      streaming={turn.status === 'waiting' || turn.status === 'streaming'}
                      onCitationOpen={onCitationOpen}
                      reveal={reveal}
                    />
                    {turn.status === 'error' && (
                      <p className="sd-turn__note" role="alert">Something went wrong{turn.error ? `: ${turn.error}` : '.'}</p>
                    )}
                    {/* Once the answer is in, what it drew on and what to do with it. */}
                    {turn.status === 'done' && (
                      <motion.div
                        initial={enter ? { opacity: 0 } : false}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.3, ease: 'easeOut', delay: 0.15 }}
                      >
                        <AnswerNotes notes={turn.notes} confirm={turn.confirm} offer={turn.offer} webOffer={turn.webOffer} {...noteActions} onAllowWeb={noteActions?.onAllowWeb && (() => noteActions.onAllowWeb!(turn.prompt))} />
                        <ResponseFooter
                          blocks={turn.blocks}
                          feedback={turn.feedback}
                          onFeedback={(value) => onFeedback?.(turn.id, value)}
                          onSourcesOpen={() => onSourcesOpen?.(turn.id)}
                          onMore={onMore && (() => onMore(turn.id))}
                          onScroll={onScroll && (() => onScroll(turn.id))}
                        />
                      </motion.div>
                    )}
                  </motion.div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <AnimatePresence>
        {below && (
          <motion.button
            type="button"
            className="sd-thread__to-end"
            aria-label="Scroll to the end"
            onClick={toEnd}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <ArrowDownGlyph />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
