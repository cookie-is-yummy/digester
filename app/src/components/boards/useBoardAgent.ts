import { useCallback, useRef, useState } from 'react';
import type { BoardAsker } from '../../boards/answers';
import { withIds, type BoardChanger, type ProposalForm } from '../../boards/proposals';
import type { BoardReading, ReadKey } from '../../boards/reading';
import type { BoardRouter, RouterContext, RouterOptions } from '../../boards/router';
import type { EmbedItem } from '../embed/types';
import type { FeedSearchRunner } from '../selffeed/useFeedSearch';

/*
 * What the board's prompt is doing: the router reads it, then the agent it
 * picked takes it. Search fills the results (the carousel, or the strip).
 * Asking and changing read the board first (reading.ts): an answer comes
 * back with the things it's about; a change comes back as a proposal (its
 * refs turned into ids here) that the board shows until it's accepted or
 * dismissed.
 */

export type BoardAgents = {
  router: BoardRouter;
  search: FeedSearchRunner;
  ask: BoardAsker;
  change: BoardChanger;
};

/** What the board tells the router, and how to read it when an agent needs to. */
export type BoardPromptContext = RouterContext & { read: () => { reading: BoardReading; key: ReadKey } };

export type BoardAgentState =
  | { status: 'idle' }
  | { status: 'routing'; prompt: string }
  | { status: 'searching'; prompt: string; query: string }
  | {
      status: 'results';
      prompt: string;
      query: string;
      total: number;
      items: readonly EmbedItem[];
    }
  | { status: 'thinking'; prompt: string; agent: 'ask' | 'change'; read: number; adjusting?: boolean }
  /** `cites` are ids. */
  | { status: 'answer'; prompt: string; question: string; text: string; cites: string[] }
  /**
   * The proposal's steps name things by id. `asked` is what's needed to adjust it before it's accepted
   * (search-loop A-056): the proposal as it was sent (by refs), and the reading those refs are of.
   * `note`: why the last try to adjust it didn't work.
   */
  | { status: 'proposal'; prompt: string; request: string; form: ProposalForm; asked: { form: ProposalForm; reading: BoardReading; key: ReadKey }; note?: string }
  | { status: 'failed'; prompt: string; error: string };

export type BoardPromptOptions = RouterOptions & { includeOutside?: boolean };

export function useBoardAgent(agents: BoardAgents | undefined) {
  const [state, setState] = useState<BoardAgentState>({ status: 'idle' });
  // Each prompt has a number; an answer to an older one is dropped.
  const run = useRef(0);

  const stateRef = useRef(state);
  stateRef.current = state;

  const submit = useCallback(
    async (prompt: string, { read, ...context }: BoardPromptContext, options: BoardPromptOptions = {}) => {
      if (!agents) return;
      const n = ++run.current;
      const live = () => n === run.current;
      // A proposal is on the board: what's typed adjusts it. No router; the board as it was read then.
      const pending = stateRef.current.status === 'proposal' ? stateRef.current : null;
      if (pending) {
        const { reading, key } = pending.asked;
        setState({ status: 'thinking', prompt, agent: 'change', read: reading.items.length, adjusting: true });
        try {
          const form = await agents.change(prompt, reading, { model: options.model, effort: options.effort }, pending.asked.form);
          if (live()) setState({ status: 'proposal', prompt, request: prompt, form: withIds(form, key), asked: { form, reading, key } });
        } catch (err) {
          // The proposal they were looking at comes back, with why it wasn't adjusted.
          if (live()) setState({ ...pending, note: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      setState({ status: 'routing', prompt });
      try {
        const route = await agents.router(prompt, context, {
          model: options.model,
          effort: options.effort,
        });
        if (!live()) return;
        if (route.agent !== 'search') {
          // The board as it is now, from what's selected.
          const { reading, key } = read();
          setState({ status: 'thinking', prompt, agent: route.agent, read: reading.items.length });
          const opts = { model: options.model, effort: options.effort };
          if (route.agent === 'ask') {
            const answer = await agents.ask(route.question, reading, opts);
            if (!live()) return;
            setState({ status: 'answer', prompt, question: route.question, text: answer.text, cites: answer.cites.map((r) => key.idOf.get(r)!).filter(Boolean) });
          } else {
            const form = await agents.change(route.request, reading, opts);
            if (!live()) return;
            setState({ status: 'proposal', prompt, request: route.request, form: withIds(form, key), asked: { form, reading, key } });
          }
          return;
        }
        setState({ status: 'searching', prompt, query: route.query });
        const found = await agents.search(route.query, {
          includeOutside: options.includeOutside ?? false,
          model: options.model,
          effort: options.effort,
        });
        if (!live()) return;
        setState({
          status: 'results',
          prompt,
          query: route.query,
          total: found.results,
          items: found.items ?? [],
        });
      } catch (err) {
        if (live())
          setState({
            status: 'failed',
            prompt,
            error: err instanceof Error ? err.message : String(err),
          });
      }
    },
    [agents],
  );

  const dismiss = useCallback(() => {
    run.current++;
    setState({ status: 'idle' });
  }, []);

  return { state, submit, dismiss };
}

export type BoardAgent = ReturnType<typeof useBoardAgent>;
