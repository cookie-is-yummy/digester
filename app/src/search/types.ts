/*
 * What the search (⌘K) finds: the person's own chats, scroll sessions,
 * projects and rules, the app's pages, and things to start. Each is a
 * SearchEntry, made from the records they come from (entries.ts); the
 * search itself (match.ts) only ever sees entries, so a new kind of thing
 * is a new kind of entry, not a change to the search.
 */

export type SearchKind = 'chat' | 'scroll' | 'board' | 'project' | 'rule' | 'context' | 'page' | 'action';

export type SearchEntry = {
  /** Unique among entries of its kind (a chat's id, a page's id…). */
  id: string;
  kind: SearchKind;
  /** What's matched first, and shown. */
  title: string;
  /** Shown after the title, muted: the project a chat is in ("· Work"). */
  context?: string;
  /**
   * More of its text, matched after the title: a project's description, a
   * rule's prompt, a chat's kept turns. A match here shows a little of it
   * beside the title. Only the person's own words and the assistant's
   * answers are ever here: never anyone else's messages.
   */
  body?: string;
  /** When it last changed (ISO 8601): newer first among equal matches, and how long ago. */
  updatedAt?: string;
  /** Beside it at the right, when nothing's being searched for: "On hold", "2 new". */
  note?: string;
  /** Which kinds' tabs it shows under (an action: "New chat" under Chats). Default: its own kind. */
  tabs?: SearchKind[];
};

/** Where a match is in some text: [start, end). */
export type MatchRange = { start: number; end: number };

/** An entry found by what's typed, with where it matched. */
export type SearchHit = {
  entry: SearchEntry;
  /** In the title. */
  titleMatch?: MatchRange;
  /** A little of its body around the match, when the title didn't match. */
  snippet?: { text: string; match: MatchRange };
};
