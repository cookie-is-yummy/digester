import type { EmbedItem } from '../embed/types';

/*
 * What the session history shows, as the components take it. Where it's
 * kept and how it travels (JSON records, stores, the backend's API) is in
 * src/history/; these are its view.
 *
 * A session and the chats linked to it are the person's own (core data, in
 * the docs' terms). Its digest is derived: written by the agent after the
 * session, rebuilt when the processor runs again, so it is kept and loaded
 * on its own.
 */

/**
 * How long a session lasted. `estimated` when it wasn't timed but worked out
 * (from an export's timestamps, say): it is then shown with a "~" ("~48m"),
 * and `basis` says from what, on hover ("From your Instagram export").
 */
export type SessionDuration = { minutes: number; estimated?: boolean; basis?: string };

/** A chat started during the session, or tied to it afterwards. */
export type LinkedChat = { id: string; title: string };

/**
 * One scroll session, as the session history lists it: when it began, how
 * long it lasted, what was watched (in the order it was watched) and the
 * chats linked to it.
 */
export type ScrollSession = {
  id: string;
  startedAt: Date;
  duration?: SessionDuration;
  items: readonly EmbedItem[];
  chats?: readonly LinkedChat[];
  /** Worked out from an export (`imported`), or measured by the app (`app`). */
  source?: 'imported' | 'app';
  /** In it but not listed, as counts only: private items, friends' posts. */
  notListed?: { private: number; friends: number };
  /** Still going: its items are still changing. */
  running?: boolean;
};

/** What some words of a digest point to: a chat linked to the session, something watched in it, or what the app knows about the person. */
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

export type DigestParagraph = { inlines: readonly DigestInline[] };

/** A part of the digest under its own heading ("Summary", "Deep Dive"). */
export type DigestSection = { id: string; heading: string; paragraphs: readonly DigestParagraph[] };

/** What the agent took from a session. */
export type SessionDigest = {
  /** What the session was about, as a heading ("Blender short films and stylised animation"). */
  title: string;
  sections: readonly DigestSection[];
};

/**
 * Where a session's digest is: being fetched ('loading'), not written yet
 * ('pending': not asked for, or the session is still being read; `error`
 * when the last try to write one didn't), being written ('writing'),
 * couldn't be fetched ('failed', with why), or here ('ready').
 */
export type DigestView =
  | { status: 'loading' }
  | { status: 'pending'; error?: string }
  | { status: 'writing' }
  | { status: 'failed'; error: string }
  | { status: 'ready'; digest: SessionDigest };

/** Writing a digest on request: what the person may still ask for today. */
export type DigestAsk = {
  /** Writes it. Undefined where this session can't have one (one the app measured, for now). */
  onWrite?: () => void;
  /** Left today, and the day's number; unknown until the store says. */
  left?: number;
  limit?: number;
};
