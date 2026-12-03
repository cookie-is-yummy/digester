import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { StatusLine } from '../chat/StatusLine';
import './FeedLoadingStatus.css';

/** What the self-feed says while a search is under way, in turn. */
export const FEED_LOADING_MESSAGES = ['Processing your request', 'Browsing your library', 'Searching for good fits'] as const;

export type FeedLoadingStatusProps = {
  messages?: readonly string[];
  /**
   * Once the search is done: what it found and how long it took ("Found 1,307
   * results 6s"), which takes over from the messages. `more`: there are
   * further pages to come ("Found 24+ results").
   */
  summary?: { results: number; seconds: number; more?: boolean } | null;
  /** How long each message stays, in ms. */
  every?: number;
};

/** "1 result", "1,307 results", "24+ results". */
export function plural(n: number, more = false): string {
  return `${n.toLocaleString('en-US')}${more ? '+' : ''} result${n === 1 && !more ? '' : 's'}`;
}

/*
 * A message blurs away as the next comes out of a blur, as streamed words
 * arrive, but slower, and in turn: the old one fades evenly over 0.6s and
 * the new one starts only once the old is more than half gone (0.36s in),
 * then takes 0.7s to settle.
 */
const OUT = { duration: 0.6, ease: [0.45, 0, 0.55, 1] as const };
const IN = { duration: 0.7, delay: 0.36, ease: [0.2, 0.6, 0.3, 1] as const };
const SWAP = {
  initial: { opacity: 0, filter: 'blur(4px)' },
  animate: { opacity: 1, filter: 'blur(0px)', transition: IN },
  exit: { opacity: 0, filter: 'blur(4px)', transition: OUT },
};

/**
 * A status line for a search under way, in the chat's status style (a gloss
 * sweeps over it): "Processing your request", then "Browsing your library",
 * then "Searching for good fits", and round again, each swapping for the next
 * through a blur. Mount it afresh for each search to start from the first.
 * Given a `summary`, it swaps the same way to what the search found and how
 * long it took ("Found 1,307 results 6s").
 */
export function FeedLoadingStatus({ messages = FEED_LOADING_MESSAGES, every = 2800, summary = null }: FeedLoadingStatusProps) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (messages.length < 2 || summary) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % messages.length), every);
    return () => window.clearInterval(id);
  }, [messages.length, every, summary === null]);

  const label = messages[index % messages.length] ?? '';
  const line = summary
    ? { key: 'summary', status: { type: 'status' as const, id: 'feed-loading', label: `Found ${plural(summary.results, summary.more)}`, done: true, seconds: summary.seconds } }
    : { key: `${index}-${label}`, status: { type: 'status' as const, id: 'feed-loading', label, done: false } };
  return (
    <div className="sd-feed-loading" role="status">
      <AnimatePresence initial={false}>
        <motion.div key={line.key} className="sd-feed-loading__line" {...SWAP}>
          <StatusLine status={line.status} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
