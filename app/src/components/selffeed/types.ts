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
      results: number;
      seconds: number;
    }
  | {
      /** It didn't finish: the bar says so, and the query can be sent again. */
      state: 'failed';
      seconds: number;
    };

/** One search: the query as sent, and where it is. */
export type FeedSearch = {
  query: string;
  status: FeedSearchStatus;
};
