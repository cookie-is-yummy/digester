import type { ResponseParagraph } from '../components/chat/types';
import type { ChatRequest, ChatTransport, ResponseEvent } from './protocol';

/* ---------- HTTP backend ---------- */

export type HttpTransportOptions = {
  /** POST endpoint that answers a ChatRequest with a stream of ResponseEvents. */
  url: string;
  headers?: Record<string, string>;
};

/**
 * Posts the request as JSON and reads the answer as it streams. The backend
 * may send either Server-Sent Events (`Content-Type: text/event-stream`, one
 * event as JSON per `data:` line) or newline-delimited JSON (one event per
 * line). A stream that ends without `done` counts as done.
 */
export function createHttpTransport({ url, headers }: HttpTransportOptions): ChatTransport {
  return async function* send(request, signal) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/x-ndjson', ...headers },
      body: JSON.stringify(request),
      signal,
    });
    if (!res.ok || !res.body) {
      yield { type: 'error', message: `The server answered ${res.status}.` };
      return;
    }
    const sse = (res.headers.get('Content-Type') ?? '').includes('text/event-stream');
    for await (const line of readLines(res.body, signal)) {
      const json = sse ? (line.startsWith('data:') ? line.slice(5).trim() : '') : line.trim();
      if (!json) continue;
      if (json === '[DONE]') return;
      yield JSON.parse(json) as ResponseEvent;
    }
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
  /** The answer to give, from the request. */
  answer: (request: ChatRequest) => ResponseParagraph[];
  /** Pause before the first word, as if thinking. */
  thinkMs?: number;
  /** Pause between pieces. Text comes in 2-9 character pieces, like model tokens. */
  pieceMs?: number;
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const id = window.setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      window.clearTimeout(id);
      resolve();
    }, { once: true });
  });

/** Answers every request with a fixed response, streamed in token-sized pieces. */
export function createMockTransport({ answer, thinkMs = 700, pieceMs = 45 }: MockTransportOptions): ChatTransport {
  let chats = 0;
  return async function* send(request, signal) {
    if (!request.chatId) yield { type: 'chat', chatId: `mock-${++chats}` };
    await sleep(thinkMs, signal);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [p, para] of answer(request).entries()) {
      if (p > 0) yield { type: 'paragraph' };
      for (const inline of para.inlines) {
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
    yield { type: 'done' };
  };
}
