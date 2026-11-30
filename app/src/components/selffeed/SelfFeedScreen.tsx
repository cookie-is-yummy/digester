import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HomeScreen } from '../home/HomeScreen';
import { Switch } from '../switch/Switch';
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
  /** What the search found, under the bar. */
  results?: ReactNode;
};

const FADE = { duration: 0.22, ease: 'easeOut' } as const;

/**
 * The self-feed, opened from Search. It starts as the ask screen does (logo,
 * heading, prompt box, recent scroll sessions under it). Once a search is
 * sent, the query sits in a bar at the top, as in selffeed.svg, with the
 * "Include results outside of my watches and saves" switch under it and the
 * results below.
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
}: SelfFeedScreenProps) {
  return (
    <div className="sd-feed-screen">
      <AnimatePresence mode="popLayout" initial={false}>
        {search ? (
          <motion.div key="feed" className="sd-feed" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FADE }} exit={{ opacity: 0, transition: FADE }}>
            <div className="sd-feed__column">
              <div className="sd-feed__head">
                <FeedQuery query={search.query} status={search.status} onSubmit={(query) => onSearch(query, { includeOutside })} />
                <Switch
                  className="sd-feed__scope"
                  checked={includeOutside}
                  onChange={onIncludeOutsideChange}
                  label="Include results outside of my watches and saves"
                />
              </div>
              {results && <div className="sd-feed__results">{results}</div>}
            </div>
          </motion.div>
        ) : (
          <motion.div key="start" className="sd-feed-screen__start" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: FADE }} exit={{ opacity: 0, transition: FADE }}>
            <HomeScreen mode="ask" hero={hero} composer={composer} below={below} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
