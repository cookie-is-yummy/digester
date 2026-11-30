import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ChatTurn } from '../../chat/useChat';
import { ResponseText } from './ResponseText';
import { SentPrompt } from './SentPrompt';
import type { CitationSource } from './types';
import './ChatThread.css';

export type ChatThreadProps = {
  turns: ChatTurn[];
  onCitationOpen?: (sources: CitationSource[]) => void;
  /** Delay before the first prompt's bubble rises in, so it follows the prompt box's move. */
  firstEntranceDelay?: number;
};

const EASE = [0.32, 0.72, 0, 1] as const;

/** Down arrow from chat1.svg (arrow-down-outline: 512 grid, 48 stroke, drawn 12.39px). */
function ArrowDownGlyph() {
  return (
    <svg width="12.39" height="12.39" viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
export function ChatThread({ turns, onCitationOpen, firstEntranceDelay = 0 }: ChatThreadProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  // Turns that were already there when the thread opened don't animate in.
  const [initialIds] = useState(() => new Set(turns.map((t) => t.id)));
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
                  <div className="sd-turn__response">
                    <ResponseText
                      paragraphs={turn.paragraphs}
                      streaming={turn.status === 'waiting' || turn.status === 'streaming'}
                      onCitationOpen={onCitationOpen}
                    />
                    {turn.status === 'error' && (
                      <p className="sd-turn__note" role="alert">Something went wrong{turn.error ? `: ${turn.error}` : '.'}</p>
                    )}
                  </div>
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
