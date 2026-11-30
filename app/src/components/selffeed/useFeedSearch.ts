import { useCallback, useRef, useState } from 'react';
import type { FeedSearch, FeedSearchOptions } from './types';

/** Runs one search for a query; resolves with how many results it found. */
export type FeedSearchRunner = (query: string, options: FeedSearchOptions) => Promise<{ results: number }>;

const DEFAULT_OPTIONS: FeedSearchOptions = { includeOutside: false };

/**
 * The self-feed's current search. `search(query, options)` starts one (a
 * newer search replaces one still under way), and the status goes from
 * searching to done, with the count and the seconds it took, or to failed.
 * `reset()` goes back to no search.
 */
export function useFeedSearch(run: FeedSearchRunner) {
  const [current, setCurrent] = useState<FeedSearch | null>(null);
  const latest = useRef(0);

  const search = useCallback(
    (query: string, options: FeedSearchOptions = DEFAULT_OPTIONS) => {
      const id = ++latest.current;
      const startedAt = Date.now();
      const seconds = () => (Date.now() - startedAt) / 1000;
      setCurrent({ id, query, options, status: { state: 'searching', startedAt } });
      run(query, options).then(
        ({ results }) => {
          if (id !== latest.current) return; // a newer search took over
          setCurrent({ id, query, options, status: { state: 'done', results, seconds: seconds() } });
        },
        () => {
          if (id !== latest.current) return;
          setCurrent({ id, query, options, status: { state: 'failed', seconds: seconds() } });
        },
      );
    },
    [run],
  );

  const reset = useCallback(() => {
    latest.current++;
    setCurrent(null);
  }, []);

  return { current, search, reset };
}
