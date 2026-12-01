import type { EmbedItem } from '../embed/types';

/*
 * The session history's records. An app-side draft, like the workspace
 * store's (workspace/types.ts): scroll sessions and their digests are on the
 * list of contract changes in docs/11-app-mvp.md and are not in
 * docs/03-data-contract.md yet; these shapes should follow the contract once
 * it's written.
 *
 * The digest is derived data (the agent's reading of the session, rebuilt
 * when the processor runs again); the chats are the person's own.
 */

/**
 * How long a session lasted. `estimated` when it wasn't timed but worked out
 * (from what was watched, say): it is then shown with a "~" ("~48m").
 */
export type SessionDuration = { minutes: number; estimated?: boolean };

/** What some words of a digest point to: a chat tied to the session, something watched in it, or what the app knows about the person. */
export type DigestRef =
  | { kind: 'chat'; chatId: string }
  | { kind: 'item'; itemId: string }
  | { kind: 'personal' };

/** A run of a digest paragraph. */
export type DigestInline =
  | { type: 'text'; text: string }
  /** Words that say where they came from: in the link colour, and clicking them opens it. */
  | { type: 'cite'; text: string; ref: DigestRef }
  /** A chip after a sentence: the site's logo and a short label (a creator's handle), or a chat's title. */
  | { type: 'chip'; label: string; ref: DigestRef };

export type DigestParagraph = { inlines: DigestInline[] };

/** A part of the digest under its own heading ("Summary", "Deep dive"). */
export type DigestSection = { id: string; heading: string; paragraphs: DigestParagraph[] };

/** A chat started during the session, or tied to it afterwards. */
export type LinkedChat = { id: string; title: string };

/** What the agent took from a session. */
export type SessionDigest = {
  /** What the session was about, as a heading ("Motion graphics and a Blender showreel"). */
  title: string;
  /** What it kept coming back to, shown as chips under the heading. */
  themes?: readonly string[];
  sections: readonly DigestSection[];
  chats?: readonly LinkedChat[];
};

/**
 * One scroll session, as the session history lists it: when it began, how
 * long it lasted, what was watched (in the order it was watched) and what
 * the agent took from it, once it has.
 */
export type ScrollSession = {
  id: string;
  startedAt: Date;
  duration?: SessionDuration;
  items: readonly EmbedItem[];
  digest?: SessionDigest;
};
