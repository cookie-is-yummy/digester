import type { EmbedItem } from '../components/embed/types';
import type {
  DigestInline,
  DigestParagraph,
  DigestRef,
  DigestSection,
  LinkedChat,
  ScrollSession,
  SessionDigest,
  SessionDuration,
} from '../components/history/types';
import type { DigestAsked, DigestQuota, DigestsState, HistoryEvent, HistoryPage, ScrollSessionRecord, SessionDigestRecord } from './types';

/*
 * Records from untrusted JSON (the backend, local storage), and records as
 * the components show them. Whatever doesn't fit is left out rather than
 * shown half-made: an item without a link, an inline of an unknown kind. A
 * digest's words are the agent's, written from third-party text: they are
 * only ever shown as text, never as markup.
 */

type Json = Record<string, unknown>;

const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const validTime = (v: unknown): string | undefined => {
  const s = str(v);
  return s !== undefined && !Number.isNaN(Date.parse(s)) ? s : undefined;
};
const webLink = (v: unknown): string | undefined => {
  const s = str(v);
  if (!s) return undefined;
  try {
    const { protocol } = new URL(s);
    return protocol === 'https:' || protocol === 'http:' ? s : undefined;
  } catch {
    return undefined;
  }
};

function toItem(v: unknown): EmbedItem | null {
  if (!isRecord(v)) return null;
  const id = str(v.id);
  const url = webLink(v.url);
  const title = str(v.title);
  if (!id || !url || title === undefined) return null;
  const item: EmbedItem = { id, url, title };
  const image = webLink(v.image);
  if (image) item.image = image;
  for (const key of ['excerpt', 'source', 'date', 'atUri', 'duration', 'views'] as const) {
    const value = str(v[key]);
    if (value !== undefined) item[key] = value;
  }
  if (typeof v.progress === 'number' && v.progress >= 0 && v.progress <= 1) item.progress = v.progress;
  return item;
}

function toDuration(v: unknown): SessionDuration | null {
  if (!isRecord(v) || typeof v.minutes !== 'number' || !Number.isFinite(v.minutes) || v.minutes < 0) return null;
  const duration: SessionDuration = { minutes: v.minutes, estimated: v.estimated === true };
  const basis = str(v.basis);
  if (basis) duration.basis = basis;
  return duration;
}

function toChat(v: unknown): LinkedChat | null {
  if (!isRecord(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  return id && title !== undefined ? { id, title } : null;
}

/** A session from untrusted JSON, or null if it isn't whole (no id or start). Items repeated by id keep the first. */
export function toSessionRecord(v: unknown): ScrollSessionRecord | null {
  if (!isRecord(v)) return null;
  const id = str(v.id);
  const startedAt = validTime(v.startedAt);
  if (!id || !startedAt) return null;
  const seen = new Set<string>();
  const items = list(v.items)
    .map(toItem)
    .filter((item): item is EmbedItem => item !== null && !seen.has(item.id) && Boolean(seen.add(item.id)));
  const record: ScrollSessionRecord = { id, startedAt, items };
  const duration = toDuration(v.duration);
  if (duration) record.duration = duration;
  const chats = list(v.chats)
    .map(toChat)
    .filter((c): c is LinkedChat => c !== null);
  if (chats.length) record.chats = chats;
  if (v.source === 'imported' || v.source === 'app') record.source = v.source;
  const notListed = isRecord(v.notListed) ? { private: count(v.notListed.private), friends: count(v.notListed.friends) } : null;
  if (notListed && notListed.private + notListed.friends > 0) record.notListed = notListed;
  if (v.status === 'running' || v.status === 'ended') record.status = v.status;
  const endedAt = validTime(v.endedAt);
  if (endedAt) record.endedAt = endedAt;
  return record;
}

/** A count from untrusted JSON: a whole number from 0, else 0. */
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function toQuota(v: unknown): DigestQuota | null {
  if (!isRecord(v) || typeof v.limit !== 'number') return null;
  return { limit: count(v.limit), used: count(v.used), left: count(v.left) };
}

/** Today's digests from untrusted JSON (`GET …/digests`). */
export function toDigestsState(v: unknown): DigestsState {
  if (!isRecord(v)) return { on: false, quota: null, writing: [], failed: {} };
  const failed: Record<string, string> = {};
  if (isRecord(v.failed)) for (const [id, why] of Object.entries(v.failed)) if (typeof why === 'string') failed[id] = why;
  return {
    on: v.on === true,
    quota: toQuota(v.quota),
    writing: list(v.writing).filter((id): id is string => typeof id === 'string'),
    failed,
  };
}

/** What asking for a digest answered, from untrusted JSON. */
export function toDigestAsked(v: unknown): DigestAsked {
  if (isRecord(v) && v.status === 'kept') {
    const digest = toDigestRecord(v.digest);
    if (digest) return { status: 'kept', digest };
  }
  const quota = isRecord(v) ? toQuota(v.quota) : null;
  return { status: 'writing', ...(quota ? { quota } : {}) };
}

function toRef(v: unknown): DigestRef | null {
  if (!isRecord(v)) return null;
  if (v.kind === 'personal') return { kind: 'personal' };
  const chatId = str(v.chatId);
  if (v.kind === 'chat' && chatId) return { kind: 'chat', chatId };
  const itemId = str(v.itemId);
  if (v.kind === 'item' && itemId) return { kind: 'item', itemId };
  return null;
}

function toInline(v: unknown): DigestInline | null {
  if (!isRecord(v)) return null;
  const text = str(v.text);
  if (v.type === 'text') return text !== undefined ? { type: 'text', text } : null;
  const ref = toRef(v.ref);
  if (v.type === 'cite') {
    if (text === undefined) return null;
    // A citation whose source is unknown still reads as words.
    return ref ? { type: 'cite', text, ref } : { type: 'text', text };
  }
  const label = str(v.label);
  if (v.type === 'chip' && label !== undefined && ref) return { type: 'chip', label, ref };
  return null;
}

function toSection(v: unknown, k: number): DigestSection | null {
  if (!isRecord(v)) return null;
  const heading = str(v.heading);
  if (heading === undefined) return null;
  const paragraphs = list(v.paragraphs).flatMap((p): DigestParagraph[] => {
    const inlines = isRecord(p)
      ? list(p.inlines)
          .map(toInline)
          .filter((i): i is DigestInline => i !== null)
      : [];
    return inlines.length ? [{ inlines }] : [];
  });
  return { id: str(v.id) ?? `section-${k}`, heading, paragraphs };
}

/** A digest from untrusted JSON, or null if it isn't whole (no session or title). */
export function toDigestRecord(v: unknown): SessionDigestRecord | null {
  if (!isRecord(v)) return null;
  const sessionId = str(v.sessionId);
  const title = str(v.title);
  if (!sessionId || title === undefined) return null;
  const sections = list(v.sections)
    .map(toSection)
    .filter((s): s is DigestSection => s !== null);
  const record: SessionDigestRecord = { sessionId, title, sections };
  const processorVersion = str(v.processorVersion);
  if (processorVersion) record.processorVersion = processorVersion;
  const createdAt = validTime(v.createdAt);
  if (createdAt) record.createdAt = createdAt;
  return record;
}

/** A page from untrusted JSON: the whole sessions in it, and its cursor. */
export function toHistoryPage(v: unknown): HistoryPage {
  const sessions = isRecord(v)
    ? list(v.sessions)
        .map(toSessionRecord)
        .filter((s): s is ScrollSessionRecord => s !== null)
    : [];
  const next = isRecord(v) ? str(v.next) : undefined;
  return { sessions, next: next || null };
}

/** An event from untrusted JSON, or null if it isn't one. */
export function toHistoryEvent(v: unknown): HistoryEvent | null {
  if (!isRecord(v)) return null;
  if (v.type === 'session') {
    const session = toSessionRecord(v.session);
    return session && { type: 'session', session };
  }
  if (v.type === 'session.removed') {
    const id = str(v.id);
    return id ? { type: 'session.removed', id } : null;
  }
  if (v.type === 'session.ended') {
    const id = str(v.id);
    const endedAt = validTime(v.endedAt);
    return id && endedAt ? { type: 'session.ended', id, endedAt } : null;
  }
  if (v.type === 'digest') {
    const digest = toDigestRecord(v.digest);
    return digest && { type: 'digest', digest };
  }
  if (v.type === 'digest.failed') {
    const sessionId = str(v.sessionId);
    return sessionId ? { type: 'digest.failed', sessionId, error: str(v.error) || 'The digest couldn’t be written.' } : null;
  }
  if (v.type === 'resync') return { type: 'resync' };
  return null;
}

/** A session as the components show it. */
export function toScrollSession(record: ScrollSessionRecord): ScrollSession {
  return {
    id: record.id,
    startedAt: new Date(record.startedAt),
    ...(record.duration ? { duration: record.duration } : {}),
    items: record.items,
    ...(record.chats?.length ? { chats: record.chats } : {}),
    ...(record.source ? { source: record.source } : {}),
    ...(record.notListed ? { notListed: record.notListed } : {}),
    ...(record.status === 'running' ? { running: true } : {}),
  };
}

/** A digest as the components show it. */
export function toSessionDigest(record: SessionDigestRecord): SessionDigest {
  return { title: record.title, sections: record.sections };
}

/** Newest first; the same start, by id, so the order is always the same. */
export function newestFirst(a: { startedAt: string; id: string }, b: { startedAt: string; id: string }): number {
  return Date.parse(b.startedAt) - Date.parse(a.startedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
