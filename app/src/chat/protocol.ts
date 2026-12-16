/*
 * How the app talks to whatever answers a chat. The app sends a ChatRequest
 * and reads back a stream of ResponseEvents, which build up the response
 * block by block (paragraphs and status lines). A ChatTransport does the
 * sending: a local mock, or the backend's `POST /app/chat` (transports.ts;
 * docs/12-app-backend.md › Chat).
 *
 * Draft: the backend's chat endpoint is not in docs/03-data-contract.md yet.
 * When it is defined there, these shapes follow it.
 */

/** The longest message the backend takes (8,000 characters); a longer one is refused in words (413). */
export const CHAT_PROMPT_MAX = 8000;
import type { CitationData, MediaPreview, ResponseBlock, ResponseFeedback, ResponseParagraph } from '../components/chat/types';

export type ChatRequest = {
  /** Null for a new chat: the backend answers with a `chat` event naming it. */
  chatId: string | null;
  prompt: string;
  /**
   * No `history`: the backend keeps each chat's own thread (search-loop
   * A-028) and never read the earlier turns, which only counted against the
   * body's size (A-037).
   */
  options: ChatOptions;
};

/** The choices under the prompt box. */
export type ChatOptions = {
  projectId: string | null;
  model: string;
  effort?: string;
  permission: string;
};

/**
 * What an answer changed in the person's context (A-013 F3): a line added,
 * changed or taken out, or a change suggested to one of their own lines
 * (which waits for them on the Context page). `lineId` names the line, so
 * an added one can be undone.
 */
export type ContextNote = { action: 'added' | 'changed' | 'removed' | 'suggested'; text: string; lineId?: string };

/**
 * A rule the chat set up, waiting for the person's YES before it runs
 * (A-013 F2): its title and the same preview the Rules page shows.
 */
export type RuleConfirm = { id: string; title: string; preview: string };

/**
 * A task the answer offers without being asked (search-loop A-058, Proposed):
 * the question, in the backend's own words, and the draft that "Set it up"
 * opens in the task editor. Nothing exists until the person saves it there.
 */
export type TaskOffer = {
  kind: 'remind' | 'repeat';
  label: string;
  /** The person's own words the offer is about. */
  about: string;
  draft: { title: string; text: string; when: { type: 'once'; at: string } | { type: 'schedule'; cron: string }; until?: string };
};

/**
 * "Allow web search?" under an answer (search-loop A-062, Proposed): the
 * question and what would leave the computer, both in the backend's own
 * words. Nothing is allowed until the person presses the button.
 */
export type WebOffer = { label: string; detail: string };

export type ResponseEvent =
  /** The chat's id (and a title, for a new chat). */
  | { type: 'chat'; chatId: string; title?: string }
  /** This answer's id, so feedback on it can name it. */
  | { type: 'response'; id: string }
  /**
   * A status line. The first event with an id adds the line; later ones with
   * the same id update it in place (new label, done, how long it took).
   */
  | { type: 'status'; id: string; label: string; done?: boolean; seconds?: number; /** The integration it used. */ integration?: string }
  /** A link shown as a card, on its own between paragraphs. */
  | { type: 'media'; id: string; media: MediaPreview }
  /** More text for the current paragraph. Any length: a token, a word, a sentence. */
  | { type: 'text'; text: string }
  /** Start a new paragraph. */
  | { type: 'paragraph' }
  /** Citation chips after the text so far. */
  | { type: 'cite'; citations: CitationData[] }
  /**
   * What the answer changed in the person's context. Drawn under the answer,
   * whatever comes after it in the stream (docs/12-app-backend.md › C-B6).
   */
  | { type: 'context'; changes: ContextNote[] }
  /** A rule set up in this answer, waiting for a YES: a card under the answer (C-B6). */
  | { type: 'rule.confirm'; rule: RuleConfirm }
  /** A task the answer offers: a card under the answer whose "Set it up" opens the editor (A-058). */
  | { type: 'task.offer'; offer: TaskOffer }
  /** The question could use web search, which isn't allowed yet: a card under the answer with the button (A-062). */
  | { type: 'web.offer'; offer: WebOffer }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** Sends a request and yields the response as it arrives. Stops when `signal` aborts. */
export type ChatTransport = (request: ChatRequest, signal: AbortSignal) => AsyncIterable<ResponseEvent>;

/**
 * The person rated an answer from its footer (good or bad), or took the
 * rating back (null). Names the answer by the id its `response` event gave;
 * the prompt and answer text go along for an answer that never got one.
 */
export type FeedbackRequest = {
  chatId: string | null;
  responseId: string | null;
  rating: ResponseFeedback | null;
  prompt: string;
  response: string;
};

/** Sends feedback on an answer. Rejects if it didn't go through. */
export type FeedbackTransport = (request: FeedbackRequest) => Promise<void>;

const elapsed = (startedAt: number | undefined, now: number) => (startedAt ? (now - startedAt) / 1000 : undefined);

/** The response so far, with one more event applied. Returns a new array. */
export function applyResponseEvent(blocks: ResponseBlock[], event: ResponseEvent, now = Date.now()): ResponseBlock[] {
  if (event.type === 'status') {
    const at = blocks.findIndex((b) => b.type === 'status' && b.id === event.id);
    if (at === -1) {
      return [...blocks, {
        type: 'status', id: event.id, label: event.label, done: !!event.done,
        seconds: event.seconds, startedAt: now, integration: event.integration,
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
      integration: event.integration ?? old.integration,
      seconds: event.seconds ?? (done && !old.done ? elapsed(old.startedAt, now) : old.seconds),
    };
    return next;
  }
  if (event.type === 'media') return [...blocks, { type: 'media', id: event.id, media: event.media }];
  if (event.type === 'paragraph') return [...blocks, { type: 'paragraph', inlines: [] }];
  if (event.type !== 'text' && event.type !== 'cite') return blocks; // the rest aren't blocks (a turn's notes, its rule card)

  // Text and chips go into the last paragraph, or a new one after a status line or card.
  const lastBlock = blocks[blocks.length - 1];
  const inParagraph = lastBlock && lastBlock.type !== 'status' && lastBlock.type !== 'media';
  const next = inParagraph ? [...blocks] : [...blocks, { type: 'paragraph' as const, inlines: [] }];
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

/** A response as plain text: for copying, and for a rating's record. */
export function responseText(blocks: readonly ResponseBlock[]): string {
  return blocks
    .flatMap((b) => {
      if (b.type === 'status') return [];
      if (b.type === 'media') return [`${b.media.title} (${b.media.url})`];
      return [b.inlines.map((i) => (i.type === 'text' ? i.text : '')).join('').trim()];
    })
    .filter(Boolean)
    .join('\n\n');
}
