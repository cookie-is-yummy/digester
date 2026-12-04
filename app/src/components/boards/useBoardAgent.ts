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
  | { status: 'thinking'; prompt: string; agent: 'ask' | 'change'; read: number }
  /** `cites` are ids. */
  | { status: 'answer'; prompt: string; question: string; text: string; cites: string[] }
  /** The proposal's steps name things by id. */
  | { status: 'proposal'; prompt: string; request: string; form: ProposalForm }
  | { status: 'failed'; prompt: string; error: string };

export type BoardPromptOptions = RouterOptions & { includeOutside?: boolean };

export function useBoardAgent(agents: BoardAgents | undefined) {
  const [state, setState] = useState<BoardAgentState>({ status: 'idle' });
  // Each prompt has a number; an answer to an older one is dropped.
  const run = useRef(0);

  const submit = useCallback(
    async (prompt: string, { read, ...context }: BoardPromptContext, options: BoardPromptOptions = {}) => {
      if (!agents) return;
      const n = ++run.current;
      const live = () => n === run.current;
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
            setState({ status: 'proposal', prompt, request: route.request, form: withIds(form, key) });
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
