import { useCallback, useRef, useState } from 'react';
import type { FeedSearch } from './types';

/** Runs one search for a query; resolves with how many results it found. */
export type FeedSearchRunner = (query: string) => Promise<{ results: number }>;

/**
 * The self-feed's current search. `search(text)` starts one (a newer search
 * replaces one still under way), and the status goes from searching to done
 * with the count and the seconds it took. `reset()` goes back to no search.
 */
export function useFeedSearch(run: FeedSearchRunner) {
  const [current, setCurrent] = useState<FeedSearch | null>(null);
  const latest = useRef(0);

  const search = useCallback(
    (query: string) => {
      const id = ++latest.current;
      const startedAt = Date.now();
      setCurrent({ query, status: { state: 'searching', startedAt } });
      run(query).then(
        ({ results }) => {
          if (id !== latest.current) return; // a newer search took over
          setCurrent({ query, status: { state: 'done', results, seconds: (Date.now() - startedAt) / 1000 } });
        },
        () => {
          if (id !== latest.current) return;
          setCurrent({ query, status: { state: 'failed', seconds: (Date.now() - startedAt) / 1000 } });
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
