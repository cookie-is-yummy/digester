/*
 * How the app talks to whatever answers a chat. The app sends a ChatRequest
 * and reads back a stream of ResponseEvents, which build up the response
 * block by block (paragraphs and status lines). A ChatTransport does the
 * sending: a local mock now, an HTTP backend later (see transports.ts).
 *
 * Draft: the backend's chat endpoint is not in docs/03-data-contract.md yet.
 * When it is defined there, these shapes follow it.
 */
import type { CitationData, ResponseBlock, ResponseParagraph } from '../components/chat/types';

export type ChatRequest = {
  /** Null for a new chat: the backend answers with a `chat` event naming it. */
  chatId: string | null;
  prompt: string;
  /** Earlier turns, oldest first, as plain text. */
  history: { role: 'user' | 'assistant'; text: string }[];
  options: ChatOptions;
};

/** The choices under the prompt box. */
export type ChatOptions = {
  projectId: string | null;
  model: string;
  effort?: string;
  permission: string;
};

export type ResponseEvent =
  /** The chat's id (and a title, for a new chat). */
  | { type: 'chat'; chatId: string; title?: string }
  /**
   * A status line. The first event with an id adds the line; later ones with
   * the same id update it in place (new label, done, how long it took).
   */
  | { type: 'status'; id: string; label: string; done?: boolean; seconds?: number }
  /** More text for the current paragraph. Any length: a token, a word, a sentence. */
  | { type: 'text'; text: string }
  /** Start a new paragraph. */
  | { type: 'paragraph' }
  /** Citation chips after the text so far. */
  | { type: 'cite'; citations: CitationData[] }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** Sends a request and yields the response as it arrives. Stops when `signal` aborts. */
export type ChatTransport = (request: ChatRequest, signal: AbortSignal) => AsyncIterable<ResponseEvent>;

const elapsed = (startedAt: number | undefined, now: number) => (startedAt ? (now - startedAt) / 1000 : undefined);

/** The response so far, with one more event applied. Returns a new array. */
export function applyResponseEvent(blocks: ResponseBlock[], event: ResponseEvent, now = Date.now()): ResponseBlock[] {
  if (event.type === 'status') {
    const at = blocks.findIndex((b) => b.type === 'status' && b.id === event.id);
    if (at === -1) {
      return [...blocks, {
        type: 'status', id: event.id, label: event.label, done: !!event.done,
        seconds: event.seconds, startedAt: now,
      }];
    }
    const old = blocks[at];
    if (old.type !== 'status') return blocks;
    const done = event.done ?? old.done;
    const next = [...blocks];
    next[at] = {
      ...old,
      label: event.label,
      done,
      seconds: event.seconds ?? (done && !old.done ? elapsed(old.startedAt, now) : old.seconds),
    };
    return next;
  }
  if (event.type === 'paragraph') return [...blocks, { type: 'paragraph', inlines: [] }];
  if (event.type !== 'text' && event.type !== 'cite') return blocks;

  // Text and chips go into the last paragraph, or a new one after a status line.
  const lastBlock = blocks[blocks.length - 1];
  const next = lastBlock && lastBlock.type !== 'status' ? [...blocks] : [...blocks, { type: 'paragraph' as const, inlines: [] }];
  const last = next[next.length - 1] as ResponseParagraph;
  const inlines = [...last.inlines];
  const tail = inlines[inlines.length - 1];
  if (event.type === 'text') {
    if (tail?.type === 'text') inlines[inlines.length - 1] = { type: 'text', text: tail.text + event.text };
    else inlines.push({ type: 'text', text: event.text });
  } else {
    inlines.push({ type: 'cite', citations: event.citations });
  }
  next[next.length - 1] = { ...last, inlines };
  return next;
}

/** Marks every status line still under way as done (the answer ended or stopped). */
export function settleStatuses(blocks: ResponseBlock[], now = Date.now()): ResponseBlock[] {
  return blocks.map((b) => (b.type === 'status' && !b.done ? { ...b, done: true, seconds: b.seconds ?? elapsed(b.startedAt, now) } : b));
}

/** A response as plain text, for the history sent with later turns. */
export function responseText(blocks: ResponseBlock[]): string {
  return blocks
    .flatMap((b) => (b.type === 'status' ? [] : [b.inlines.map((i) => (i.type === 'text' ? i.text : '')).join('').trim()]))
    .filter(Boolean)
    .join('\n\n');
}
