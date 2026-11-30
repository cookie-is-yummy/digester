import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { StatusLine } from '../chat/StatusLine';
import './FeedLoadingStatus.css';

/** What the self-feed says while a search is under way, in turn. */
export const FEED_LOADING_MESSAGES = ['Processing your request', 'Browsing your library', 'Searching for good fits'] as const;

export type FeedLoadingStatusProps = {
  messages?: readonly string[];
  /** How long each message stays, in ms. */
  every?: number;
};

/** A message leaves into a slight blur as the next comes out of one, as streamed words arrive. */
const SWAP = {
  initial: { opacity: 0, filter: 'blur(3px)' },
  animate: { opacity: 1, filter: 'blur(0px)' },
  exit: { opacity: 0, filter: 'blur(3px)' },
  transition: { duration: 0.42, ease: [0.2, 0.6, 0.3, 1] as const },
};

/**
 * A status line for a search under way, in the chat's status style (a gloss
 * sweeps over it): "Processing your request", then "Browsing your library",
 * then "Searching for good fits", and round again, each swapping for the next
 * through a blur. Mount it afresh for each search to start from the first.
 */
export function FeedLoadingStatus({ messages = FEED_LOADING_MESSAGES, every = 2600 }: FeedLoadingStatusProps) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (messages.length < 2) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % messages.length), every);
    return () => window.clearInterval(id);
  }, [messages.length, every]);

  const label = messages[index % messages.length] ?? '';
  return (
    <div className="sd-feed-loading" role="status">
      <AnimatePresence initial={false}>
        <motion.div key={`${index}-${label}`} className="sd-feed-loading__line" {...SWAP}>
          <StatusLine status={{ type: 'status', id: 'feed-loading', label, done: false }} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
