import { useCallback, useEffect, useRef, useState } from 'react';
import type { EmbedItem } from '../embed/types';
import type { FeedSearch, FeedSearchOptions } from './types';

/**
 * Runs one search for a query; resolves with how many results it found, and
 * the ones to show. Given `shown`, it's looking for more to add to those:
 * it need only find what isn't among them.
 */
export type FeedSearchRunner = (
  query: string,
  options: FeedSearchOptions,
  shown?: readonly EmbedItem[],
) => Promise<{ results: number; items?: readonly EmbedItem[] }>;

const DEFAULT_OPTIONS: FeedSearchOptions = { includeOutside: false };

/**
 * The self-feed's current search. `search(query, options)` starts one (a
 * newer search replaces one still under way), and the status goes from
 * searching to done, with the count, the seconds it took and the results
 * to show, or to failed. `extend(options)` adds more to a done search.
 * `reset()` goes back to no search.
 */
export function useFeedSearch(run: FeedSearchRunner) {
  const [current, setCurrent] = useState<FeedSearch | null>(null);
  const latest = useRef(0);
  const currentRef = useRef(current);
  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  const search = useCallback(
    (query: string, options: FeedSearchOptions = DEFAULT_OPTIONS) => {
      const id = ++latest.current;
      const startedAt = Date.now();
      const seconds = () => (Date.now() - startedAt) / 1000;
      setCurrent({ id, query, options, status: { state: 'searching', startedAt } });
      run(query, options).then(
        ({ results, items }) => {
          if (id !== latest.current) return; // a newer search took over
          setCurrent({ id, query, options, status: { state: 'done', results, seconds: seconds(), items } });
        },
        () => {
          if (id !== latest.current) return;
          setCurrent({ id, query, options, status: { state: 'failed', seconds: seconds() } });
        },
      );
    },
    [run],
  );

  /**
   * Looks for more with other options (e.g. beyond the person's own saves)
   * and adds what's new to the end of what the done search found, without
   * starting it over: `extending` is true meanwhile. A new search drops it.
   */
  const extend = useCallback(
    (options: FeedSearchOptions) => {
      const base = currentRef.current;
      if (!base || base.status.state !== 'done' || base.extending) return;
      const id = base.id;
      const shown = base.status.items ?? [];
      setCurrent((prev) => (prev && prev.id === id ? { ...prev, options, extending: true } : prev));
      const finish = (more: readonly EmbedItem[], results?: number) =>
        setCurrent((prev) => {
          if (!prev || prev.id !== id || prev.status.state !== 'done') return prev;
          const have = new Set((prev.status.items ?? []).map((item) => item.id));
          const fresh = more.filter((item) => !have.has(item.id));
          const items = [...(prev.status.items ?? []), ...fresh];
          return { ...prev, extending: false, status: { ...prev.status, items, results: Math.max(results ?? 0, prev.status.results + fresh.length) } };
        });
      run(base.query, options, shown).then(
        ({ results, items }) => finish(items ?? [], results),
        () => finish([]),
      );
    },
    [run],
  );

  const reset = useCallback(() => {
    latest.current++;
    setCurrent(null);
  }, []);

  return { current, search, extend, reset };
}
