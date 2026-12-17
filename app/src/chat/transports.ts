import { ensureOk, serverReason } from '../http';
import type { ResponseBlock } from '../components/chat/types';
import type { ChatRequest, ChatTransport, FeedbackTransport, ResponseEvent } from './protocol';

/* ---------- HTTP backend ---------- */

export type HttpTransportOptions = {
  /** POST endpoint that answers a ChatRequest with a stream of ResponseEvents. */
  url: string;
  headers?: Record<string, string>;
};

/**
 * The reason an AbortController is given when the person pressed Stop. Only then is the backend told to stop: a
 * stream dropped for any other reason (the chat was left, the page closed) leaves the answer to finish there.
 */
export const STOPPED_BY_PERSON = 'stopped-by-person';

/**
 * Posts the request as JSON and reads the answer as it streams. The backend
 * may send either Server-Sent Events (`Content-Type: text/event-stream`, one
 * event as JSON per `data:` line) or newline-delimited JSON (one event per
 * line). A stream that ends without `done` counts as done.
 */
export function createHttpTransport({ url, headers }: HttpTransportOptions): ChatTransport {
  return async function* send(request, signal) {
    // Stopping also tells the backend (POST <url>/{chatId}/cancel), so the turn ends there too instead of running
    // on, unseen and paid for. A new chat's id is only known once the stream names it (the `chat` event).
    let chatId = request.chatId;
    const tellServer = () => {
      if (!chatId || signal.reason !== STOPPED_BY_PERSON) return; // leaving a chat lets the answer finish there
      void fetch(`${url}/${encodeURIComponent(chatId)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: '{}',
      }).catch(() => undefined);
    };
    signal.addEventListener('abort', tellServer, { once: true });
    try {
      yield* stream();
    } finally {
      signal.removeEventListener('abort', tellServer);
    }

    async function* stream(): AsyncGenerator<ResponseEvent> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/x-ndjson', ...headers },
      body: JSON.stringify(request),
      signal,
    });
    if (!res.ok || !res.body) {
      // Refused before the stream began (400, 403, 413, 415, 503): the server's own words.
      yield { type: 'error', message: res.ok ? 'The server sent no answer.' : await serverReason(res) };
      return;
    }
    const sse = (res.headers.get('Content-Type') ?? '').includes('text/event-stream');
    for await (const line of readLines(res.body, signal)) {
      const json = sse ? (line.startsWith('data:') ? line.slice(5).trim() : '') : line.trim();
      if (!json) continue;
      if (json === '[DONE]') return;
      const event = JSON.parse(json) as ResponseEvent;
      if (event.type === 'chat') chatId = event.chatId;
      yield event;
    }
    }
  };
}

/** Posts feedback on an answer as JSON (a FeedbackRequest). Any 2xx counts as received. */
export function createHttpFeedback({ url, headers }: HttpTransportOptions): FeedbackTransport {
  return async (request) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(request),
    });
    await ensureOk(res);
  };
}

/** Lines of a byte stream, split as they arrive. */
async function* readLines(body: ReadableStream<Uint8Array>, signal: AbortSignal): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      yield* lines;
    }
    if (buffer) yield buffer;
  } finally {
    reader.releaseLock();
  }
}

/* ---------- Local mock ---------- */

export type MockTransportOptions = {
  /**
   * The answer to give, from the request. A status block in it plays as a
   * step: shown under way for its `seconds`, then done.
   */
  answer: (request: ChatRequest) => ResponseBlock[];
  /** A status line over the whole answer: `label` while it runs, `doneLabel` after. */
  run?: { label: string; doneLabel: string };
  /** Steps under it before the answer, as the backend sends them (`s1`, `s2`…), each closed when the next starts; or the steps for a request. */
  steps?: readonly { label: string; seconds: number }[] | ((request: ChatRequest) => readonly { label: string; seconds: number }[]);
  /** Pause before the first word, as if thinking. */
  thinkMs?: number;
  /** Pause between pieces. Text comes in 2-9 character pieces, like model tokens. */
  pieceMs?: number;
  /** Events after the answer: a context note, a rule card (C-B6). */
  extras?: (request: ChatRequest) => ResponseEvent[];
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const id = window.setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      window.clearTimeout(id);
      resolve();
    }, { once: true });
  });

/** Takes feedback and does nothing with it, after a short pause, as a server would. */
export function createMockFeedback({ delayMs = 250 }: { delayMs?: number } = {}): FeedbackTransport {
  return (request) =>
    new Promise((resolve) => {
      console.info('Feedback (mock):', request);
      window.setTimeout(resolve, delayMs);
    });
}

/** Answers every request with a fixed response, streamed in token-sized pieces. */
export function createMockTransport({
  answer, extras, run = { label: 'Thinking', doneLabel: 'Finished' }, steps = [], thinkMs = 1800, pieceMs = 45,
}: MockTransportOptions): ChatTransport {
  let chats = 0;
  let responses = 0;
  return async function* send(request, signal) {
    if (!request.chatId) yield { type: 'chat', chatId: `mock-${++chats}` };
    yield { type: 'response', id: `mock-response-${++responses}` };
    yield { type: 'status', id: 'run', label: run.label };
    for (const [i, step] of (typeof steps === 'function' ? steps(request) : steps).entries()) {
      if (signal.aborted) return;
      yield { type: 'status', id: `s${i + 1}`, label: step.label };
      await sleep(step.seconds * 1000, signal);
      yield { type: 'status', id: `s${i + 1}`, label: step.label, done: true };
    }
    await sleep(thinkMs, signal);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let previous: ResponseBlock['type'] | null = null;
    for (const block of answer(request)) {
      if (signal.aborted) return;
      if (block.type === 'status') {
        yield { type: 'status', id: block.id, label: block.label, integration: block.integration };
        await sleep((block.seconds ?? 1) * 1000, signal);
        yield { type: 'status', id: block.id, label: block.label, done: true };
        previous = 'status';
        continue;
      }
      if (block.type === 'media') {
        await sleep(pieceMs * 4, signal);
        yield { type: 'media', id: block.id, media: block.media };
        previous = 'media';
        continue;
      }
      if (previous === 'paragraph') yield { type: 'paragraph' };
      previous = 'paragraph';
      for (const inline of block.inlines) {
        if (signal.aborted) return;
        if (inline.type === 'cite') {
          yield { type: 'cite', citations: inline.citations };
          continue;
        }
        for (let at = 0; at < inline.text.length; ) {
          const end = Math.min(inline.text.length, at + 2 + Math.floor(rand() * 8));
          yield { type: 'text', text: inline.text.slice(at, end) };
          at = end;
          await sleep(pieceMs, signal);
          if (signal.aborted) return;
        }
      }
    }
    yield { type: 'status', id: 'run', label: run.doneLabel, done: true };
    // What it changed in the context and a rule it set up come after the answer, as the backend sends them (C-B6).
    for (const event of extras?.(request) ?? []) yield event;
    yield { type: 'done' };
  };
}

/**
 * Holds each request until `ready` resolves (at most `waitMs`), then sends it
 * through `transport`. The app uses it so a new chat's record, with its
 * project, reaches the workspace before its first message reaches the chat
 * (docs/12-app-backend.md › Workspace): the backend reads the chat's project
 * from that record.
 */
export function afterReady(transport: ChatTransport, ready: () => Promise<unknown>, waitMs = 3000): ChatTransport {
  return async function* (request, signal) {
    let timer = 0;
    await Promise.race([ready().catch(() => undefined), new Promise<void>((done) => (timer = window.setTimeout(done, waitMs)))]);
    window.clearTimeout(timer);
    if (signal.aborted) return;
    yield* transport(request, signal);
  };
}
