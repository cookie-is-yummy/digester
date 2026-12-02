import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResponseBlock, ResponseFeedback } from '../components/chat/types';
import { applyResponseEvent, responseText, settleStatuses, type ChatOptions, type ChatTransport, type FeedbackTransport } from './protocol';

export type ChatTurn = {
  id: string;
  prompt: string;
  /** The answer so far: paragraphs and status lines. */
  blocks: ResponseBlock[];
  /** waiting: sent, nothing back yet. streaming: words arriving. */
  status: 'waiting' | 'streaming' | 'done' | 'stopped' | 'error';
  error?: string;
  /** The answer's id from the backend, which feedback names it by. */
  responseId?: string;
  /** How the person rated the answer, if they did. */
  feedback?: ResponseFeedback | null;
  /** When the prompt was sent (ISO 8601). */
  sentAt?: string;
};

export type Chat = {
  chatId: string | null;
  title: string | null;
  turns: ChatTurn[];
  /** True while a response is on its way. */
  busy: boolean;
  send: (prompt: string, options: ChatOptions) => void;
  /** Stops the response that is arriving. */
  stop: () => void;
  /** Forgets this chat (e.g. "New"). */
  reset: () => void;
  /**
   * Shows a chat: its id (one the app made, for a new chat) and the turns
   * kept for it (chat/messages.ts). What's sent next goes to that chat.
   */
  open: (chatId: string | null, turns?: ChatTurn[]) => void;
  /**
   * Rates an answer (or takes the rating back). Shown at once and sent
   * through `feedback`; put back as it was if sending fails.
   */
  rate: (turnId: string, feedback: ResponseFeedback | null) => void;
};

export type UseChatOptions = {
  /** Where ratings go. Without it they are only kept with the turn. */
  feedback?: FeedbackTransport;
};

/** Unique across reloads, since turns are kept (chat/messages.ts). */
const newTurnId = () =>
  `turn_${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`}`;

/** One chat: the turns so far, and sending a new prompt through `transport`. */
export function useChat(transport: ChatTransport, { feedback: sendFeedback }: UseChatOptions = {}): Chat {
  const [chatId, setChatId] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  // Read inside send() without making it change on every word.
  const stateRef = useRef({ chatId, turns });
  stateRef.current = { chatId, turns };

  const update = (id: string, change: (turn: ChatTurn) => ChatTurn) =>
    setTurns((all) => all.map((t) => (t.id === id ? change(t) : t)));

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const send = useCallback(
    (prompt: string, options: ChatOptions) => {
      stop(); // a new prompt replaces an answer still arriving
      const controller = new AbortController();
      abortRef.current = controller;
      const id = newTurnId();
      const { chatId: currentId, turns: earlier } = stateRef.current;
      const history = earlier.flatMap((t) => [
        { role: 'user' as const, text: t.prompt },
        { role: 'assistant' as const, text: responseText(t.blocks) },
      ]);
      setTurns((all) => [...all, { id, prompt, blocks: [], status: 'waiting', sentAt: new Date().toISOString() }]);

      void (async () => {
        try {
          for await (const event of transport({ chatId: currentId, prompt, history, options }, controller.signal)) {
            if (controller.signal.aborted) break;
            if (event.type === 'chat') {
              setChatId(event.chatId);
              if (event.title) setTitle(event.title);
            } else if (event.type === 'response') {
              update(id, (t) => ({ ...t, responseId: event.id }));
            } else if (event.type === 'done') {
              break;
            } else if (event.type === 'error') {
              update(id, (t) => ({ ...t, status: 'error', error: event.message, blocks: settleStatuses(t.blocks) }));
              return;
            } else {
              update(id, (t) => ({ ...t, status: 'streaming', blocks: applyResponseEvent(t.blocks, event) }));
            }
          }
          update(id, (t) => ({ ...t, status: controller.signal.aborted ? 'stopped' : 'done', blocks: settleStatuses(t.blocks) }));
        } catch (err) {
          if (controller.signal.aborted) update(id, (t) => ({ ...t, status: 'stopped', blocks: settleStatuses(t.blocks) }));
          else update(id, (t) => ({ ...t, status: 'error', error: err instanceof Error ? err.message : String(err), blocks: settleStatuses(t.blocks) }));
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
        }
      })();
    },
    [transport, stop],
  );

  const open = useCallback(
    (id: string | null, kept: ChatTurn[] = []) => {
      stop();
      // So a prompt sent straight after (a new chat in a project) goes to this chat.
      stateRef.current = { chatId: id, turns: kept };
      setChatId(id);
      setTitle(null);
      setTurns(kept);
    },
    [stop],
  );
  const reset = useCallback(() => open(null), [open]);

  const rate = useCallback(
    (turnId: string, feedback: ResponseFeedback | null) => {
      const turn = stateRef.current.turns.find((t) => t.id === turnId);
      if (!turn) return;
      const before = turn.feedback ?? null;
      setTurns((all) => all.map((t) => (t.id === turnId ? { ...t, feedback } : t)));
      sendFeedback?.({
        chatId: stateRef.current.chatId,
        responseId: turn.responseId ?? null,
        rating: feedback,
        prompt: turn.prompt,
        response: responseText(turn.blocks),
      }).catch(() => {
        // Didn't go through: show the rating as it was, unless it has changed since.
        setTurns((all) => all.map((t) => (t.id === turnId && t.feedback === feedback ? { ...t, feedback: before } : t)));
      });
    },
    [sendFeedback],
  );

  useEffect(() => stop, [stop]); // stop streaming when the chat goes away

  const last = turns[turns.length - 1];
  const busy = last?.status === 'waiting' || last?.status === 'streaming';
  return { chatId, title, turns, busy, send, stop, reset, open, rate };
}
