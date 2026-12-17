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
      /** The backend's words when it found nothing, e.g. "No more good matches were found." */
      message?: string;
    }
  | {
      /** It didn't finish: the bar says so, and the query can be sent again. */
      state: 'failed';
      seconds: number;
      /** Why, in the server's words when it gave some (e.g. "That session holds no more searches."). */
      message?: string;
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
  /** The scroll session it belongs to (its workspace record's id), and its id there, when the backend keeps sessions. */
  sessionId?: string;
  searchId?: string;
  /** The backend has a further page of it; `paging` while fetching that page. */
  more?: boolean;
  paging?: boolean;
  /** Shown again as it was left (a session gone back into), not just found: its results come in at once. */
  reopened?: boolean;
};
