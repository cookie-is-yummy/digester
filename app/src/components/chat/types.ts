/** Where a statement in a response came from. */
export type CitationSource =
  /** A web page, post or video. The chip shows its site's name and logo. */
  | { kind: 'link'; url: string; title?: string; /** Overrides the site's logo. */ icon?: string }
  /** Something the app knows about the person (their saves, habits, level). */
  | { kind: 'personal'; title?: string };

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
};

/** A response is a run of paragraphs and status lines, in order. */
export type ResponseBlock = ResponseParagraph | ResponseStatus;
