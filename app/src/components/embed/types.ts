/** Something the self-feed found, shown as a media embed card. */
export type EmbedItem = {
  id: string;
  /** Where it lives: a video, reel, post, song, episode or article. Its site and player are read from it (platforms.ts). */
  url: string;
  /** The card's title: the video's, the post's opening words, the headline. */
  title: string;
  /** The poster while a player loads, or an article's picture. */
  image?: string;
  /** An article's opening lines (articles have no player). */
  excerpt?: string;
  /** Who published an article, e.g. "CG Channel"; defaults to its domain. */
  source?: string;
  /** Shown beside the source on an article, e.g. "Jul 15, 2025". */
  date?: string;
  /** A Bluesky post's at:// address, when known, so the card needn't look the handle up. */
  atUri?: string;
  /** Labels on its thumbnail in the carousel: a video's length ("1:13"), */
  duration?: string;
  /** a short video's views ("1.1M"), */
  views?: string;
  /** and how much of it the person has watched (0 to 1), as YouTube's red bar. */
  progress?: number;
};

/** How the person rated a suggestion. */
export type EmbedFeedback = 'good' | 'bad';
