import { ensureOk } from '../http';
/*
 * The board's prompt goes first to a router: a small model that reads it
 * and fills a short form saying which larger agent should take it (A-010,
 * "Prompt"). The form is checked here before anything runs (AGENTS.md rule
 * 6: the LLM fills forms; code acts):
 *
 *   search  find media (in the person's history, or outside it): results go to the carousel
 *   ask     a question about the board, answered by following its ties
 *   change  a change to the board, shown as a proposal to accept or dismiss
 *
 * As a request to the backend:
 *
 *   POST { "prompt": "…", "context": { "board": "Night shoot", "elements": 24, "selected": 2 },
 *          "options": { "model": "haiku-5.5" } }
 *   200  { "agent": "search", "query": "neon reflections at night" }
 *        { "agent": "ask", "question": "…" }
 *        { "agent": "change", "request": "…" }
 *
 * What the router sees of the board is only its name and how many things
 * are on it and selected: the agent it hands to reads the board itself.
 */

export type BoardRoute = { agent: 'search'; query: string } | { agent: 'ask'; question: string } | { agent: 'change'; request: string };

export type BoardAgentKind = BoardRoute['agent'];

export type RouterContext = {
  board: string;
  elements: number;
  selected: number;
};
export type RouterOptions = { model?: string; effort?: string };

export type BoardRouter = (prompt: string, context: RouterContext, options?: RouterOptions) => Promise<BoardRoute>;

const MAX = 500;

/** The router's answer, checked: one of the three agents, with a non-empty text for it. Throws on anything else. */
export function toRoute(input: unknown): BoardRoute {
  if (!input || typeof input !== 'object') throw new Error('The router answered with no form.');
  const o = input as Record<string, unknown>;
  const text = (key: string): string => {
    const v = o[key];
    if (typeof v !== 'string' || !v.trim()) throw new Error(`The router's form has no ${key}.`);
    return v.trim().slice(0, MAX);
  };
  if (o.agent === 'search') return { agent: 'search', query: text('query') };
  if (o.agent === 'ask') return { agent: 'ask', question: text('question') };
  if (o.agent === 'change') return { agent: 'change', request: text('request') };
  throw new Error('The router picked no agent we have.');
}

export function createHttpRouter({ url, headers }: { url: string; headers?: Record<string, string> }): BoardRouter {
  return async (prompt, context, options) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ prompt, context, options }),
    });
    await ensureOk(res);
    return toRoute(await res.json());
  };
}

const CHANGE = /^(please\s+)?((help me|can you|could you|would you|let'?s|i want to|i'd like to)\s+(please\s+)?)?(add|put|make|group|tie|link|connect|arrange|tidy|move|label|create|organi[sz]e|sort|remove|delete|collect|draw|frame|place|lay out|line up|turn)\b/i;
const ASK = /^(what|why|how|which|who|where|when|is|are|does|do|did|can|could|should|would|summari[sz]e|explain|describe|compare|tell me)\b/i;
const SEARCH_LEAD = /^(please\s+)?(find( me)?|search( for)?|show me|look for|get me|more like|anything like|something like)\s+/i;

/**
 * Stands in for the router: a few rules on the prompt's first words. A
 * change starts with a verb that acts on the board ("group these", "tie the
 * reels to the note"), or asks for one ("help me tie these together"); a question ends with "?" or starts as one; anything
 * else is something to find ("neon at night", "find more like this").
 */
export function routeByRules(prompt: string): BoardRoute {
  const p = prompt.trim().slice(0, MAX);
  if (CHANGE.test(p)) return { agent: 'change', request: p };
  if (p.endsWith('?') || ASK.test(p)) return { agent: 'ask', question: p };
  return { agent: 'search', query: p.replace(SEARCH_LEAD, '').trim() || p };
}

export function createMockRouter({ ms = 450 }: { ms?: number } = {}): BoardRouter {
  return (prompt) => new Promise((resolve) => window.setTimeout(() => resolve(toRoute(routeByRules(prompt))), ms));
}
