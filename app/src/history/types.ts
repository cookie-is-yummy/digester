import type { EmbedItem } from '../components/embed/types';
import type { DigestSection, LinkedChat, SessionDuration } from '../components/history/types';

/*
 * The session history as it is kept and sent: plain JSON records, and the
 * stores that keep them. The components take the view of them in
 * components/history/types.ts; records.ts turns one into the other.
 *
 * Draft: scroll sessions are on the list of contract changes in
 * docs/11-app-mvp.md and are not in docs/03-data-contract.md yet. These
 * shapes are the app's side until they are, as the workspace's are
 * (workspace/types.ts); they should follow the contract once it's written.
 *
 * A session is the person's own (core data): it is recorded once and only
 * changed by what they do (linking a chat). Its digest is derived: the
 * processor writes it after the session ends and may write it again with a
 * newer version, so it is kept apart, fetched on its own, and says which
 * processor wrote it. Times are ISO 8601 strings.
 */

/** One scroll session. Items are in the order watched, each with an id of its own within the session. */
export type ScrollSessionRecord = {
  id: string;
  startedAt: string;
  /** How long it lasted; `estimated` when worked out from an export's timestamps rather than measured in the app (A-006). */
  duration?: SessionDuration | null;
  items: EmbedItem[];
  /** Chats started during it, or tied to it afterwards. */
  chats?: LinkedChat[];
  /** Which page load measured it (search-loop A-057): the backend adds the loads of one session together. Sent, never served. */
  run?: string;
  /** Where it comes from: worked out from an export (`imported`), or measured by the app (`app`). */
  source?: 'imported' | 'app';
  /** What was in it but isn't listed: private items and friends' posts, as counts only (rule 8). */
  notListed?: { private: number; friends: number };
  /** A session the app measures runs until its items haven't changed for a while (search-loop A-043, Proposed). */
  status?: 'running' | 'ended';
  endedAt?: string;
  /** Sent with the last record of a session the app ends itself for going still (search-loop A-060), with `endedAt`. Never served. */
  ended?: boolean;
};

/** What the agent took from one session. */
export type SessionDigestRecord = {
  sessionId: string;
  title: string;
  sections: DigestSection[];
  /** The processor version that wrote it (rule 10): a newer one writes a new digest beside it. */
  processorVersion?: string;
  createdAt?: string;
};

/** A page of sessions, newest first, and where the next (older) page starts; null at the oldest. */
export type HistoryPage = { sessions: ScrollSessionRecord[]; next: string | null };

/**
 * What a store hears of changes made elsewhere: a session recorded or changed, one ended or removed, a digest
 * written or not (with why), or that the list should be read again from the top (`resync`: the sessions were built
 * again from an import).
 */
export type HistoryEvent =
  | { type: 'session'; session: ScrollSessionRecord }
  | { type: 'session.ended'; id: string; endedAt: string }
  | { type: 'session.removed'; id: string }
  | { type: 'digest'; digest: SessionDigestRecord }
  | { type: 'digest.failed'; sessionId: string; error: string }
  | { type: 'resync' };

/** How many digests can still be asked for today (search-loop A-042, Proposed). */
export type DigestQuota = { limit: number; used: number; left: number };

/** Digests on request: whether the store writes them, today's quota, which are being written, which failed and why. */
export type DigestsState = { on: boolean; quota: DigestQuota | null; writing: string[]; failed: Record<string, string> };

/** What asking for a digest answers: the one kept already (free), or that it's being written (an event follows). */
export type DigestAsked = { status: 'kept'; digest: SessionDigestRecord } | { status: 'writing'; quota?: DigestQuota };

/** A page of sessions asked for by a cursor that no longer stands (the sessions were built again): start from the top. */
export class PageGoneError extends Error {
  constructor(message = 'That page of sessions is gone.') {
    super(message);
    this.name = 'PageGoneError';
  }
}

/**
 * Where the session history is kept: this device (stores.ts,
 * createLocalHistoryStore; the desktop app's database later), or the backend
 * (createHttpHistoryStore). useScrollHistory works with either.
 */
export type HistoryStore = {
  /** A page of sessions, newest first: the first page without a cursor, then from each page's `next`. */
  listSessions: (page?: { cursor?: string; limit?: number }) => Promise<HistoryPage>;
  /** A session's digest, or null while it isn't written yet. Rejects (with a reason to show) if it can't be fetched. */
  loadDigest: (sessionId: string) => Promise<SessionDigestRecord | null>;
  /** Records a session the app measured itself (a self-scroll), or the same one again, changed. */
  saveSession?: (session: ScrollSessionRecord) => Promise<void>;
  /** Changes made elsewhere (another tab, the processor writing a digest), if the store hears of them. */
  subscribe?: (onEvent: (event: HistoryEvent) => void) => () => void;
  /**
   * Asks for a session's digest to be written (only the person's own request starts one, under a daily quota).
   * Rejects with the store's words: the day's quota used, a session that can't have one. Missing where digests are
   * written by themselves.
   */
  writeDigest?: (sessionId: string) => Promise<DigestAsked>;
  /** Digests on request: today's quota, and which are being written or failed. */
  digests?: () => Promise<DigestsState>;
};
