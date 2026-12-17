import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResponseBlock, ResponseFeedback } from '../components/chat/types';
import { applyResponseEvent, responseText, settleStatuses, type ChatOptions, type ChatTransport, type ContextNote, type FeedbackTransport, type RuleConfirm, type TaskOffer, type WebOffer } from './protocol';
import { STOPPED_BY_PERSON } from './transports';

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
  /** What the answer changed in the person's context: a note under it (A-013 F3). */
  notes?: ContextNote[];
  /** A rule set up in the answer, waiting for a YES: a card under it (A-013 F2). */
  confirm?: RuleConfirm;
  /** A task the answer offered (A-058). */
  offer?: TaskOffer;
  /** The answer offered to allow web search (A-062). */
  webOffer?: WebOffer;
  /**
   * Still being answered on the server, as its record of the chat says (a
   * chat reopened while its answer is on the way): drawn from its step lines,
   * never kept by the app, and replaced once the server keeps the answer.
   */
  onServer?: true;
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
  /**
   * Puts the chat's kept turns in place of the settled ones shown (the
   * server's record read again), leaving any answer still arriving here as it
   * is. For the chat that's open only.
   */
  refresh: (chatId: string, kept: ChatTurn[]) => void;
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

  /** Drops the stream. Only `byPerson` (the Stop button) also asks the backend to stop writing the answer. */
  const halt = useCallback((byPerson = false) => {
    abortRef.current?.abort(byPerson ? STOPPED_BY_PERSON : undefined);
    abortRef.current = null;
  }, []);
  const stop = useCallback(() => halt(true), [halt]);

  const send = useCallback(
    (prompt: string, options: ChatOptions) => {
      halt(); // a new prompt replaces an answer still arriving
      const controller = new AbortController();
      abortRef.current = controller;
      const id = newTurnId();
      const { chatId: currentId } = stateRef.current;
      setTurns((all) => [...all, { id, prompt, blocks: [], status: 'waiting', sentAt: new Date().toISOString() }]);

      void (async () => {
        try {
          for await (const event of transport({ chatId: currentId, prompt, options }, controller.signal)) {
            if (controller.signal.aborted) break;
            if (event.type === 'chat') {
              setChatId(event.chatId);
              if (event.title) setTitle(event.title);
            } else if (event.type === 'response') {
              update(id, (t) => ({ ...t, responseId: event.id }));
            } else if (event.type === 'context') {
              // From the wire: only well-formed notes are drawn.
              const changes = (Array.isArray(event.changes) ? event.changes : []).filter(
                (c) => c && typeof c.text === 'string' && c.text.trim() && ['added', 'changed', 'removed', 'suggested'].includes(c.action),
              );
              if (changes.length) update(id, (t) => ({ ...t, notes: [...(t.notes ?? []), ...changes] }));
            } else if (event.type === 'rule.confirm') {
              const r = event.rule as Partial<RuleConfirm> | undefined;
              if (r && typeof r.id === 'string' && typeof r.title === 'string') update(id, (t) => ({ ...t, confirm: { id: r.id!, title: r.title!, preview: typeof r.preview === 'string' ? r.preview : '' } }));
            } else if (event.type === 'task.offer') {
              // From the wire: only a whole offer is drawn.
              const o = event.offer as Partial<TaskOffer> | undefined;
              const d = o?.draft;
              const when = d?.when as { type?: string; at?: unknown; cron?: unknown } | undefined;
              if (
                o && d && (o.kind === 'remind' || o.kind === 'repeat') && typeof o.label === 'string' && o.label.trim() &&
                typeof d.title === 'string' && typeof d.text === 'string' &&
                ((when?.type === 'once' && typeof when.at === 'string') || (when?.type === 'schedule' && typeof when.cron === 'string'))
              ) update(id, (t) => ({ ...t, offer: o as TaskOffer }));
            } else if (event.type === 'web.offer') {
              // From the wire: only a card with both of its lines is drawn.
              const o = event.offer as Partial<WebOffer> | undefined;
              if (o && typeof o.label === 'string' && o.label.trim() && typeof o.detail === 'string' && o.detail.trim()) update(id, (t) => ({ ...t, webOffer: { label: o.label!, detail: o.detail! } }));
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
    [transport, halt],
  );

  const open = useCallback(
    (id: string | null, kept: ChatTurn[] = []) => {
      halt();
      // So a prompt sent straight after (a new chat in a project) goes to this chat.
      stateRef.current = { chatId: id, turns: kept };
      setChatId(id);
      setTitle(null);
      setTurns(kept);
    },
    [halt],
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

  const refresh = useCallback((id: string, kept: ChatTurn[]) => {
    if (stateRef.current.chatId !== id) return;
    setTurns((all) => {
      const live = all.filter((t) => !t.onServer && (t.status === 'waiting' || t.status === 'streaming'));
      // A live turn is its own record: the server's copy of it (kept or still running) isn't drawn twice.
      const next = [...kept.filter((k) => !live.some((t) => t.id === k.id || (k.onServer && t.prompt === k.prompt))), ...live];
      stateRef.current = { chatId: id, turns: next };
      return next;
    });
  }, []);

  useEffect(() => () => halt(), [halt]); // stop streaming when the chat goes away

  const last = turns[turns.length - 1];
  // A turn the server is still answering doesn't hold the box: a new prompt waits behind it there.
  const busy = !last?.onServer && (last?.status === 'waiting' || last?.status === 'streaming');
  return { chatId, title, turns, busy, send, stop, reset, open, rate, refresh };
}
