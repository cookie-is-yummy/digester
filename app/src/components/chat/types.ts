/** Where a statement in a response came from. */
export type CitationSource =
  /** A web page, post or video. The chip shows its site's name and logo. */
  | { kind: 'link'; url: string; title?: string; /** Overrides the site's logo. */ icon?: string }
  /**
   * Something the app knows about the person (their saves, habits, level).
   * `verbatim`: it is their own words, kept as they said them: the chip reads "Your words" (A-013 F17).
   */
  | { kind: 'personal'; title?: string; verbatim?: boolean };

/**
 * One chip. Several sources from the same site share a chip: the first names
 * it and the rest are counted ("instagram +5").
 */
export type CitationData = { id?: string; sources: CitationSource[] };

/** A run of a paragraph: plain text, or the citation chips that follow a sentence. */
export type ResponseInline =
  | { type: 'text'; text: string }
  | { type: 'cite'; citations: CitationData[] };

export type ResponseParagraph = { type?: 'paragraph'; id?: string; inlines: ResponseInline[] };

/**
 * A line saying what the assistant is doing or did ("Thinking 3s",
 * "Removing event from calendar 2s"). While it's under way it glosses over
 * and counts the seconds; once done it shows how long it took.
 */
export type ResponseStatus = {
  type: 'status';
  id: string;
  label: string;
  done: boolean;
  /** How long it took, once done. */
  seconds?: number;
  /** When the app first saw it (ms since epoch), to count while under way. */
  startedAt?: number;
  /** The integration this step used (see integrations.ts), e.g. "google-calendar". */
  integration?: string;
};

/**
 * A link the answer shows as a card rather than a chip.
 * article: words beside a picture (NYT Cooking in chat2.svg).
 * video: a landscape player with its title and creator under it (YouTube).
 * reel: a portrait player, likewise (Instagram).
 */
export type MediaPreview = {
  url: string;
  kind: 'article' | 'video' | 'reel';
  title: string;
  /** The article's lead picture, or the video's thumbnail. */
  image?: string;
  /** Who made it. */
  creator?: { name: string; avatar?: string };
  /** Shown under the byline, e.g. "Updated April 9, 2025". */
  date?: string;
  /** Names the link button, e.g. "NYT Cooking". Defaults to the site's name. */
  siteName?: string;
  /** A find from outside the person's own history (the self-feed's or a chat's "include results from outside"). */
  outside?: boolean;
  /**
   * The player to pop out when the card is clicked. Worked out from the URL
   * for YouTube and Instagram (embeds.ts) when it isn't given.
   */
  embedUrl?: string;
};

export type ResponseMedia = { type: 'media'; id: string; media: MediaPreview };

/** A response is a run of paragraphs, status lines and media cards, in order. */
export type ResponseBlock = ResponseParagraph | ResponseStatus | ResponseMedia;

/** How the person rated an answer. */
export type ResponseFeedback = 'good' | 'bad';

/**
 * The backend's older way of marking a find from outside the history: the
 * sentence in `siteName` (docs/12-app-backend.md › Chat). Read as `outside`,
 * so the link button still names the site.
 */
export const OUTSIDE_SITE_NAME = 'Not from your history';

/** Whether a card is a find from outside the person's history, by either marking. */
export const isOutsideFind = (media: MediaPreview): boolean => media.outside === true || media.siteName === OUTSIDE_SITE_NAME;
