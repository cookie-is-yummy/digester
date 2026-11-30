/*
 * How the app talks to whatever answers a chat. The app sends a ChatRequest
 * and reads back a stream of ResponseEvents, which build up the response
 * paragraph by paragraph. A ChatTransport does the sending: a local mock
 * now, an HTTP backend later (see transports.ts).
 *
 * Draft: the backend's chat endpoint is not in docs/03-data-contract.md yet.
 * When it is defined there, these shapes follow it.
 */
import type { CitationData, ResponseParagraph } from '../components/chat/types';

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

/** The response so far, with one more event applied. Returns a new array. */
export function applyResponseEvent(paragraphs: ResponseParagraph[], event: ResponseEvent): ResponseParagraph[] {
  if (event.type === 'paragraph') return [...paragraphs, { inlines: [] }];
  if (event.type !== 'text' && event.type !== 'cite') return paragraphs;

  const next = paragraphs.length ? [...paragraphs] : [{ inlines: [] }];
  const last = next[next.length - 1];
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

/** A response as plain text, for the history sent with later turns. */
export function responseText(paragraphs: ResponseParagraph[]): string {
  return paragraphs
    .map((p) => p.inlines.map((i) => (i.type === 'text' ? i.text : '')).join('').trim())
    .filter(Boolean)
    .join('\n\n');
}
