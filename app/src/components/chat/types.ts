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

export type ResponseParagraph = { id?: string; inlines: ResponseInline[] };
