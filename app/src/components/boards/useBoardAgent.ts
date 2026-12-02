import { useCallback, useRef, useState } from 'react';
import type { BoardRoute, BoardRouter, RouterContext, RouterOptions } from '../../boards/router';
import type { EmbedItem } from '../embed/types';
import type { FeedSearchRunner } from '../selffeed/useFeedSearch';

/*
 * What the board's prompt is doing: the router reads it, then the agent it
 * picked takes it. Search fills the results (the carousel, or the strip);
 * asking about the board and changing it come with the agent's reading of
 * boards, so for now they say so.
 */

export type BoardAgents = {
  router: BoardRouter;
  search: FeedSearchRunner;
};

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
  | {
      status: 'later';
      prompt: string;
      route: Exclude<BoardRoute, { agent: 'search' }>;
    }
  | { status: 'failed'; prompt: string; error: string };

export type BoardPromptOptions = RouterOptions & { includeOutside?: boolean };

export function useBoardAgent(agents: BoardAgents | undefined) {
  const [state, setState] = useState<BoardAgentState>({ status: 'idle' });
  // Each prompt has a number; an answer to an older one is dropped.
  const run = useRef(0);

  const submit = useCallback(
    async (prompt: string, context: RouterContext, options: BoardPromptOptions = {}) => {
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
          setState({ status: 'later', prompt, route });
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
