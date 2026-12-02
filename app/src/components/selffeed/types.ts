import type { EmbedItem } from '../embed/types';

/**
 * Where a self-feed search is: under way (counting up from when it started),
 * done, with how many results it found and how long it took, or failed.
 */
export type FeedSearchStatus =
  | {
      state: 'searching';
      /** When the search started (ms since epoch), to count the seconds. */
      startedAt: number;
      /** What it's doing, e.g. "Searching your saves". Defaults to "Searching". */
      label?: string;
    }
  | {
      state: 'done';
      /** How many it found in all. */
      results: number;
      seconds: number;
      /** The results to show, in order (may be fewer than `results`). */
      items?: readonly EmbedItem[];
    }
  | {
      /** It didn't finish: the bar says so, and the query can be sent again. */
      state: 'failed';
      seconds: number;
    };

/** What a search looks through, besides the query. */
export type FeedSearchOptions = {
  /** Also look beyond what the person has watched and saved. */
  includeOutside: boolean;
  /** The model that runs the session (the prompt box's model picker), and how hard it thinks. Absent: the backend's default. */
  model?: string;
  effort?: string;
};

/** One search: the query as sent, what it looks through, and where it is. */
export type FeedSearch = {
  /** Tells searches apart: the same while one search goes from searching to done. */
  id?: number;
  query: string;
  options: FeedSearchOptions;
  status: FeedSearchStatus;
  /** Looking for more to add to what a done search found (useFeedSearch's extend), with `options`. */
  extending?: boolean;
};
