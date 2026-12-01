import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, type AnimationPlaybackControls } from 'motion/react';
import { scaled } from '../../styles/scale';
import { HomeScreen, HOME_MOVE } from '../home/HomeScreen';
import { Switch } from '../switch/Switch';
import { FeedLoadingStatus } from './FeedLoadingStatus';
import { FeedQuery } from './FeedQuery';
import type { FeedSearch, FeedSearchOptions } from './types';
import './SelfFeedScreen.css';

export type SelfFeedScreenProps = {
  /** The search on screen, or null for the start screen. */
  search: FeedSearch | null;
  /** Logo and heading over the prompt box (start screen). */
  hero: ReactNode;
  /** The prompt box and its options (start screen); its send searches. */
  composer: ReactNode;
  /** Under the prompt box on the start screen: recent scroll sessions. */
  below?: ReactNode;
  /** Sends a query again from the bar (edited), with the current options. */
  onSearch: (query: string, options: FeedSearchOptions) => void;
  /** The switch under the bar. Changing it searches again. */
  includeOutside: boolean;
  onIncludeOutsideChange: (includeOutside: boolean) => void;
  /**
   * Tucks the switch away (faded out) until the pointer comes over where it
   * is, or the keyboard reaches it: e.g. once it was turned on from the
   * results, to leave them the page.
   */
  tuckScope?: boolean;
  /**
   * More settings beside the switch, on the same row (e.g. autoplay). They
   * stay in view when the switch tucks away.
   */
  options?: ReactNode;
  /** What the search found, under the bar. */
  results?: ReactNode;
  /**
   * How the results sit: in the bar's column, scrolling under it
   * ('column'), or filling the whole page edge to edge, under the head,
   * for a view that scrolls itself, such as FeedViewer ('fill'). It should
   * keep its content clear of the head: `--sd-feed-head-height` is the
   * head's height.
   */
  resultsLayout?: 'column' | 'fill';
  /** What to say, in turn, while a search is under way (FeedLoadingStatus has defaults). */
  loadingMessages?: readonly string[];
  /**
   * A prompt box for asking about what was found. Once a search is done it
   * waits below the bottom edge, leaving the page to the results, and rises
   * while the pointer is near the bottom or it has the keyboard.
   */
  askComposer?: ReactNode;
  /** How long "Found N results" stays once a search is done, in ms, before the results come in. */
  summaryHold?: number;
};

const FADE = { duration: 0.22, ease: 'easeOut' } as const;
/** The switch fading away once tucked: slowly, after a moment, so it's seen going. */
const SCOPE_FADE = { duration: 0.6, delay: 0.4, ease: 'easeOut' } as const;
/** The pointer this close to the bottom edge (design px) brings the ask box up. */
const ASK_REVEAL_ZONE = 56;
/** Once up, it stays while the pointer is over it or this close above it. */
const ASK_KEEP_MARGIN = 28;
/** As a streamed word arrives (--sd-word-in). */
const WORD_IN = { duration: 0.42, ease: [0.2, 0.6, 0.3, 1] as const };

/** Where the first line of a text box's text sits: the middle of its first line, from the top of `box`. */
function firstLineMiddle(text: HTMLElement, box: DOMRect): number {
  const style = getComputedStyle(text);
  const lineHeight = parseFloat(style.lineHeight) || text.clientHeight;
  const top = text.getBoundingClientRect().top + parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
  return top + (text instanceof HTMLInputElement ? (text.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / 2 : lineHeight / 2) - box.top;
}

/**
 * The self-feed, opened from Search. It starts as the ask screen does (logo,
 * heading, prompt box, recent scroll sessions under it). Sending a search
 * turns the prompt box into the query bar: it rises to the top of the page
 * and shrinks to the bar's height (its width and left edge are already the
 * same), its text riding along, while the rest of the start screen fades
 * away. It keeps the prompt box's white on the way and greys once it lands,
 * as a search under way does; then the switch under it fades in.
 *
 * While the search runs, a status in the middle of the empty page says what
 * it's doing ("Browsing your library"), the messages swapping through a blur.
 * Once it's done, the status swaps to what it found and how long it took
 * ("Found 1,307 results 6s"), holds a moment and blurs away; then the
 * results come in. A second prompt box, for asking about them, waits below
 * the bottom edge and rises when the pointer comes near the bottom (or the
 * keyboard reaches it), so the results have the whole page. Going back to
 * the start screen fades.
 */
export function SelfFeedScreen({
  search,
  hero,
  composer,
  below,
  onSearch,
  includeOutside,
  onIncludeOutsideChange,
  results,
  resultsLayout = 'column',
  loadingMessages,
  askComposer,
  summaryHold = 1400,
  tuckScope = false,
  options,
}: SelfFeedScreenProps) {
  const searched = search !== null;
  const startRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const moves = useRef<AnimationPlaybackControls[]>([]);
  const wasSearched = useRef(searched);
  const [arriving, setArriving] = useState(false);
  // Tucked until the pointer finds it; tucking again (a new reason to) hides it again.
  const [scopeFound, setScopeFound] = useState(false);
  const [lastTuck, setLastTuck] = useState(tuckScope);
  if (tuckScope !== lastTuck) {
    setLastTuck(tuckScope);
    if (tuckScope) setScopeFound(false);
  }
  const scopeTucked = tuckScope && !scopeFound;

  // The prompt box becoming the bar. Measured before the first paint of the
  // bar, so the bar is drawn where the prompt box was and moves from there.
  useLayoutEffect(() => {
    const was = wasSearched.current;
    wasSearched.current = searched;
    if (was || !searched) return;
    const prompt = startRef.current?.querySelector<HTMLElement>('.sd-prompt');
    const bar = barRef.current?.querySelector<HTMLElement>('.sd-feed-query');
    if (!prompt || !bar || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const from = prompt.getBoundingClientRect();
    const to = bar.getBoundingClientRect();
    const promptText = prompt.querySelector<HTMLElement>('textarea');
    const barText = bar.querySelector<HTMLElement>('input');
    const textShift = promptText && barText ? firstLineMiddle(promptText, from) - firstLineMiddle(barText, to) : 0;

    prompt.style.visibility = 'hidden'; // the bar takes its place from here
    setArriving(true);
    const box = animate(
      bar,
      { x: [from.left - to.left, 0], y: [from.top - to.top, 0], width: [from.width, to.width], height: [from.height, to.height] },
      HOME_MOVE,
    );
    const text = barText ? animate(barText, { y: [textShift, 0] }, HOME_MOVE) : null;
    moves.current = text ? [box, text] : [box];
    box.then(() => {
      // Back to the stylesheet's sizes, so the bar follows the window and the UI scale.
      bar.style.width = '';
      bar.style.height = '';
      setArriving(false);
    });
  }, [searched]);

  useEffect(() => () => moves.current.forEach((m) => m.stop()), []);

  const status = search?.status;
  const searchKey = search ? (search.id ?? `${search.query}`) : null;
  const done = status?.state === 'done';

  // Once done, the status says what was found for a moment; then it goes and
  // the results and the ask box come in.
  const [revealed, setRevealed] = useState<number | string | null>(null);
  useEffect(() => {
    if (!done || searchKey === null) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // In: 0.36s wait and 0.7s blur (FeedLoadingStatus), then the hold.
    const id = window.setTimeout(() => setRevealed(searchKey), reduce ? 0 : 1060 + summaryHold);
    return () => window.clearTimeout(id);
  }, [done, searchKey, summaryHold]);
  const shown = done && revealed === searchKey;
  const loading = !arriving && (status?.state === 'searching' || (done && !shown));
  const summary = status?.state === 'done' ? { results: status.results, seconds: status.seconds } : null;

  // Filling the page, the results run under the head; they keep clear of it by its height.
  const headRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const head = headRef.current;
    if (!head) return;
    const set = () => head.parentElement?.style.setProperty('--sd-feed-head-height', `${head.offsetHeight}px`);
    set();
    const observer = new ResizeObserver(set);
    observer.observe(head);
    return () => observer.disconnect();
  }, [searched]);

  // The ask box: up while the pointer is near the bottom, or while it has the keyboard.
  const askRef = useRef<HTMLDivElement>(null);
  const [askNear, setAskNear] = useState(false);
  const [askFocused, setAskFocused] = useState(false);
  const askUp = askNear || askFocused;
  const onFeedPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!askComposer || !shown) return;
    const bottom = e.currentTarget.getBoundingClientRect().bottom;
    const keep = askUp ? (askRef.current?.offsetHeight ?? 0) + scaled(ASK_KEEP_MARGIN) : scaled(ASK_REVEAL_ZONE);
    setAskNear(e.clientY > bottom - keep);
  };
  const onAskBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAskFocused(false);
  };

  return (
    <div className="sd-feed-screen">
      <AnimatePresence initial={false}>
        {!searched && (
          <motion.div
            key="start"
            ref={startRef}
            className="sd-feed-screen__start"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: FADE }}
            exit={{ opacity: 0, transition: FADE }}
          >
            <HomeScreen mode="ask" hero={hero} composer={composer} below={below} />
          </motion.div>
        )}
      </AnimatePresence>

      {search && (
        <div
          className="sd-feed"
          data-asking={(askComposer && shown && resultsLayout === 'column') || undefined}
          onPointerMove={onFeedPointerMove}
          onPointerLeave={() => setAskNear(false)}
          onPointerOut={(e) => {
            // Into a site's player, whose frame keeps the pointer's moves to itself.
            if (e.relatedTarget === null || e.relatedTarget instanceof HTMLIFrameElement) setAskNear(false);
          }}
        >
          <AnimatePresence>
            {results && shown && resultsLayout === 'fill' && (
              <motion.div
                key={searchKey}
                className="sd-feed__fill"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { ...HOME_MOVE, delay: 0.2 } }}
                exit={{ opacity: 0, transition: FADE }}
              >
                {results}
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={headRef} className="sd-feed__top">
            <div className="sd-feed__column sd-feed__head">
              <div ref={barRef} className="sd-feed__bar">
                <FeedQuery query={search.query} status={search.status} arriving={arriving} onSubmit={(query) => onSearch(query, { includeOutside })} />
              </div>
              <div className="sd-feed__options">
                <motion.div
                  className="sd-feed__scope"
                  data-tucked={scopeTucked || undefined}
                  initial={{ opacity: 0 }}
                  animate={scopeTucked ? { opacity: 0, transition: SCOPE_FADE } : { opacity: 1, transition: { ...FADE, delay: scopeFound ? 0 : HOME_MOVE.duration * 0.7 } }}
                  onPointerEnter={() => setScopeFound(true)}
                  onFocus={() => setScopeFound(true)}
                >
                  <Switch checked={includeOutside} onChange={onIncludeOutsideChange} label="Include results outside of my watches and saves" />
                </motion.div>
                {options && (
                  <motion.div className="sd-feed__more-options" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { ...FADE, delay: HOME_MOVE.duration * 0.7 } }}>
                    {options}
                  </motion.div>
                )}
              </div>
            </div>
          </div>

          <div className="sd-feed__body" data-fill={resultsLayout === 'fill' || undefined}>
            <AnimatePresence>
              {results && shown && resultsLayout === 'column' && (
                <motion.div
                  key={searchKey}
                  className="sd-feed__column sd-feed__results"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: { ...HOME_MOVE, delay: 0.2 } }}
                  exit={{ opacity: 0, transition: FADE }}
                >
                  {results}
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>
              {loading && (
                <motion.div
                  key={searchKey} /* a new search starts from the first message */
                  className="sd-feed__loading"
                  initial={{ opacity: 0, filter: 'blur(3px)' }}
                  animate={{ opacity: 1, filter: 'blur(0px)', transition: WORD_IN }}
                  exit={{ opacity: 0, filter: 'blur(3px)', transition: WORD_IN }}
                >
                  <FeedLoadingStatus messages={loadingMessages} summary={summary} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <AnimatePresence>
            {askComposer && shown && (
              <motion.div
                key="ask"
                ref={askRef}
                className="sd-feed__composer"
                data-up={askUp || undefined}
                initial={{ opacity: 0, y: '100%' }}
                animate={askUp ? { opacity: 1, y: 0, transition: HOME_MOVE } : { opacity: 0, y: '100%', transition: { duration: 0.32, ease: [0.4, 0, 0.6, 1] } }}
                exit={{ opacity: 0, y: '100%', transition: { duration: 0.24, ease: 'easeIn' } }}
                onFocus={() => setAskFocused(true)}
                onBlur={onAskBlur}
              >
                {askComposer}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
