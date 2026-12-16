import type { DeleteCount, DeleteDone } from './components/history/DeleteByDateDialog';
import { createHttpAsker, createMockAsker } from './boards/answers';
import { createHttpChanger, createMockChanger } from './boards/proposals';
import { createHttpRouter, createMockRouter } from './boards/router';
import { createServerBoardStore } from './boards/server';
import { createLocalBoardStore } from './boards/stores';
import { createLocalChatMessagesStore, createHttpChatMessagesStore } from './chat/messages';
import { createHttpWebConsent } from './settings/webConsent';
import { createHttpContextStore, createLocalContextStore } from './context/stores';
import { createHttpFeedback, createHttpTransport, createMockFeedback, createMockTransport } from './chat/transports';
import type { Reveal } from './components/chat/ResponseText';
import type { ChatRequest, ResponseEvent } from './chat/protocol';
import { createHttpHistoryStore, createLocalHistoryStore } from './history/stores';
import { createMockFeedSearch } from './mock/feedSearch';
import { BOARD_SEED } from './mock/boards';
import { CHAT_TURNS_SEED } from './mock/chatTurns';
import { CONTEXT_SEED } from './mock/context';
import { pluginConnection, pluginDetail } from './mock/pluginDetails';
import { PLUGIN_CATALOG, PLUGINS_SEED } from './mock/plugins';
import { RECIPE_ANSWER, RECIPE_STEPS } from './mock/recipeAnswer';
import { RULE_RUNS, RULE_TEMPLATES, RULES_SEED, mockRunOutcome } from './mock/rules';
import { mockHistory } from './mock/scrollSessions';
import { WORKSPACE_SEED } from './mock/workspace';
import { createHttpImportsStore, createLocalImportsStore } from './imports/stores';
import { createHttpPluginsStore, createLocalPluginsStore } from './plugins/stores';
import { createHttpRulesStore, createLocalRulesStore } from './rules/stores';
import { createHttpSearch } from './search/remote';
import { createHttpTrackerStore, createLocalTrackerStore } from './tracker/stores';
import { makeConsumption, TOPIC_NAME } from './mock/consumption';
import { PLATFORM_NAMES } from './components/embed/platforms';
import { createHttpFeedSearch, createHttpFeedSessionLoader } from './selffeed/search';
import { createHttpContextFileStore, createLocalContextFileStore } from './workspace/files';
import { createHttpWorkspaceStore, createLocalWorkspaceStore } from './workspace/stores';
import type { TriggerOffer } from './components/rules/TriggerField';
import { activeDemo, demoKey } from './demo/accounts';
import { FEED_RESULTS, OUTSIDE_RESULTS } from './mock/feedResults';
import { DESKTOP, requireDesktopStores } from './desktop/mode';

/*
 * Where everything the app reads and keeps comes from: one store per kind of
 * thing, each from the backend when its URL is set (in .env.local, say) and
 * otherwise kept on this device, starting from the design's stand-ins. The
 * app only ever sees the stores' shared shapes, so moving one to the backend
 * (or to the desktop app's own database) changes nothing else. The endpoints
 * each URL answers are in the README, under "Backend".
 *
 * Projects and everything in them go together: with VITE_WORKSPACE_URL set,
 * the projects and chats, their context files and their chats' turns are
 * all kept there unless VITE_CONTEXT_FILES_URL or VITE_MESSAGES_URL say
 * otherwise. Rules and tasks (a project's among them) have their own URL.
 */

const env = import.meta.env;
const url = (value: string | undefined) => (value ? value : undefined);

/*
 * A demo account (Settings › Demo; demo/accounts.ts): every store on this device starts from its data, kept under
 * its own keys. With the backend, the backend's records are used, as for the person's own account: load the demo
 * into it first (`npm run demo:export`, `npm run demo:seed`; README › Demo accounts).
 */
// The desktop build has no demo accounts and no stand-ins: it stops here if a store's address is missing (desktop/mode.ts).
requireDesktopStores();
export const DEMO = DESKTOP ? null : activeDemo();
/** Where a store on this device keeps its data: the playground's key, or the demo's own. */
const kept = (name: string) => (DEMO ? demoKey(DEMO.id, name) : `sd.playground.${name}`);
const SEEDS = DEMO
  ? {
      workspace: DEMO.workspace,
      boards: DEMO.boards,
      context: DEMO.context,
      messages: DEMO.messages,
      history: () => DEMO.history,
      plugins: DEMO.plugins,
      feed: DEMO.library,
      outside: DEMO.outside,
    }
  : {
      workspace: WORKSPACE_SEED,
      boards: BOARD_SEED,
      context: CONTEXT_SEED,
      messages: CHAT_TURNS_SEED,
      history: () => mockHistory(),
      plugins: PLUGINS_SEED,
      feed: FEED_RESULTS,
      outside: OUTSIDE_RESULTS,
    };

// Projects and chats (workspace/stores.ts). The sidebar, the project picker and the Projects pages are drawn from them.
const WORKSPACE_URL = url(env.VITE_WORKSPACE_URL);
export const WORKSPACE = WORKSPACE_URL
  ? createHttpWorkspaceStore({ url: WORKSPACE_URL, live: env.VITE_WORKSPACE_LIVE === '1' })
  : createLocalWorkspaceStore({ key: kept('workspace.v5'), seed: SEEDS.workspace });

// What's on each board (boards/stores.ts, A-010); its name and project are in the workspace, under the same id. On this device; with VITE_BOARDS_URL also saved whole to the server at regular points (boards/server.ts, search-loop A-040).
const BOARDS_URL = url(env.VITE_BOARDS_URL);
export const BOARDS = BOARDS_URL
  ? createServerBoardStore({ url: BOARDS_URL, local: createLocalBoardStore({ key: 'sd.boards.server.v1' }) })
  : createLocalBoardStore({ key: kept('boards.v1'), seed: SEEDS.boards });

// Files added to a project's context, kept whole (workspace/files.ts): IndexedDB on this device.
const CONTEXT_FILES_URL = url(env.VITE_CONTEXT_FILES_URL) ?? WORKSPACE_URL;
export const CONTEXT_FILES = CONTEXT_FILES_URL ? createHttpContextFileStore({ url: CONTEXT_FILES_URL }) : createLocalContextFileStore();

// The personal context (context/stores.ts, A-009): every chat reads it, and a project's memory is its lines tagged with that project. With VITE_CONTEXT_LIVE=1 if the backend sends events.
const CONTEXT_URL = url(env.VITE_CONTEXT_URL);
export const CONTEXT = CONTEXT_URL
  ? createHttpContextStore({ url: CONTEXT_URL, live: env.VITE_CONTEXT_LIVE === '1' })
  : createLocalContextStore({ key: kept('context.v1'), seed: SEEDS.context });

// Each chat's turns, so a chat opens again as it was (chat/messages.ts).
const MESSAGES_URL = url(env.VITE_MESSAGES_URL) ?? WORKSPACE_URL;
export const MESSAGES = MESSAGES_URL ? createHttpChatMessagesStore({ url: MESSAGES_URL }) : createLocalChatMessagesStore({ key: kept('messages.v1'), seed: SEEDS.messages });

// The session history (history/stores.ts), with VITE_HISTORY_LIVE=1 if the backend sends events; else this tab's memory, with stand-in sessions dated from now.
const HISTORY_URL = url(env.VITE_HISTORY_URL);
export const HISTORY = HISTORY_URL ? createHttpHistoryStore({ url: HISTORY_URL, live: env.VITE_HISTORY_LIVE === '1' }) : createLocalHistoryStore({ seed: SEEDS.history() });

// Rules and scheduled tasks (rules/stores.ts), with VITE_RULES_LIVE=1 if the backend sends events.
const RULES_URL = url(env.VITE_RULES_URL);
export const RULES = RULES_URL
  ? createHttpRulesStore({ url: RULES_URL, live: env.VITE_RULES_LIVE === '1' })
  : DEMO
    ? createLocalRulesStore({ key: kept('rules.v1'), seed: DEMO.rules.seed, runs: DEMO.rules.runs, templates: RULE_TEMPLATES, outcome: DEMO.rules.outcome })
    : createLocalRulesStore({ key: kept('rules.v1'), seed: RULES_SEED, runs: RULE_RUNS, templates: RULE_TEMPLATES, outcome: mockRunOutcome });
/** Scheduled tasks can be made: on the backend when it runs them (search-loop A-045, `MVP_TASKS=1`), said with VITE_RULES_TASKS=1. */
export const RULES_TASKS = !RULES_URL || env.VITE_RULES_TASKS === '1';
/**
 * The triggers a rule can have: on the backend, set times, random times and a
 * save (A-037's Rules rows; plan B8 serves the rest). Undefined: all of them.
 */
export const RULES_TRIGGERS: TriggerOffer | undefined = RULES_URL ? { kinds: ['schedule', 'random', 'input_event', 'once'], events: ['item.saved'] } : undefined;
/**
 * The rules are this device's stand-in: "Run now" ends at once, and a rule
 * waiting for its YES is changed where it is. On the backend a run answers
 * once it's over, and a waiting rule can't be changed (409): a new one,
 * with its words, replaces it (A-013 F37).
 */
export const RULES_STAND_IN = !RULES_URL;

// The search (⌘K) looking in the records' text (search/remote.ts); else it looks on this device, loading chats' turns as it opens.
const SEARCH_URL = url(env.VITE_SEARCH_URL);
export const SEARCH = SEARCH_URL ? createHttpSearch({ url: SEARCH_URL }) : null;

// Plugins (plugins/stores.ts), with VITE_PLUGINS_LIVE=1 if the backend sends events; else this tab's memory.
const PLUGINS_URL = url(env.VITE_PLUGINS_URL);
export const PLUGINS = PLUGINS_URL
  ? createHttpPluginsStore({ url: PLUGINS_URL, live: env.VITE_PLUGINS_LIVE === '1' })
  : createLocalPluginsStore({ seed: SEEDS.plugins, catalog: PLUGIN_CATALOG, details: pluginDetail, connection: pluginConnection });
// Exports sent from a source plugin's page, and their import jobs (imports/stores.ts), at the plugins' address; a job's
// moves come on the plugins' events when they're live, else the list is read again while it works. Else played through
// on this device.
// With VITE_IMPORTS_CONSENT=1 once the backend can be asked to allow what skipped stages need (A-013 F20, P-B8).
export const IMPORTS = PLUGINS_URL ? createHttpImportsStore({ url: PLUGINS_URL, events: PLUGINS.subscribe, consent: env.VITE_IMPORTS_CONSENT === '1' }) : createLocalImportsStore();

// The tracker's counts (tracker/stores.ts, A-012): the query API's history_stats, history_day and history_trends; else counted on this device over a made-up history, with topics and records filling in a moment after the page first opens, and TikTok's export arriving a few seconds after the rest.
const TRACKER_URL = url(env.VITE_TRACKER_URL);
export const trackerPlatformName = (id: string) => (id === 'web' ? 'The web' : ((PLATFORM_NAMES as Record<string, string>)[id] ?? id));
/** The tracker's entertainment notice: only on the device's stand-in until the backend sends it (A-013 F30). */
export const TRACKER_NOTICE = !TRACKER_URL;
export const TRACKER = TRACKER_URL
  ? // At /app/tracker on the backend (search-loop A-046); read again as an import moves, when the plugins' stream is live.
    createHttpTrackerStore({ url: TRACKER_URL, events: PLUGINS_URL && env.VITE_PLUGINS_LIVE === '1' ? PLUGINS.subscribe : undefined })
  : createLocalTrackerStore({
      events: makeConsumption(DEMO ? { topics: DEMO.topics } : {}),
      platformName: trackerPlatformName,
      topicName: (id) => (DEMO ? DEMO.topics.find((t) => t.id === id)?.name : TOPIC_NAME[id]) ?? id,
      readyIn: 2500,
      arrivals: { tiktok: 7000 },
      delayMs: 120,
    });

// Self-feed searches (selffeed/search.ts), answering with a list of links; else a mock that finds the stand-in results.
const FEED_SEARCH_URL = url(env.VITE_FEED_SEARCH_URL);
export const FEED_SEARCH = FEED_SEARCH_URL
  ? createHttpFeedSearch({ url: FEED_SEARCH_URL, enrich: true })
  : createMockFeedSearch({ items: SEEDS.feed, outside: SEEDS.outside, rank: !!DEMO });
// What the backend kept of a scroll session (its searches, their pages and thumbs), read from the same address; on this device, nothing.
export const FEED_SESSIONS = FEED_SEARCH_URL ? createHttpFeedSessionLoader({ url: FEED_SEARCH_URL, enrich: true }) : undefined;

// The board's prompt (boards/router.ts): a router that says which agent takes it; else a few rules on its first words.
// Searches from a board go where self-feed searches go; the mock answers sooner there.
// Questions (boards/answers.ts) and changes (boards/proposals.ts) go with the board's reading; else stand-ins that follow a few rules.
const BOARD_ROUTER_URL = url(env.VITE_BOARD_ROUTER_URL);
const BOARD_ASK_URL = url(env.VITE_BOARD_ASK_URL);
const BOARD_CHANGE_URL = url(env.VITE_BOARD_CHANGE_URL);
export const BOARD_AGENTS = {
  router: BOARD_ROUTER_URL ? createHttpRouter({ url: BOARD_ROUTER_URL }) : createMockRouter(),
  search: FEED_SEARCH_URL ? FEED_SEARCH : createMockFeedSearch({ minMs: 1400, maxMs: 2400, items: SEEDS.feed, outside: SEEDS.outside, rank: !!DEMO }),
  ask: BOARD_ASK_URL ? createHttpAsker({ url: BOARD_ASK_URL }) : createMockAsker(),
  change: BOARD_CHANGE_URL ? createHttpChanger({ url: BOARD_CHANGE_URL }) : createMockChanger(),
};

// Where chats are answered: a backend that streams ResponseEvents (chat/protocol.ts); else a mock that answers every prompt with the design's recipe answer.
const CHAT_URL = url(env.VITE_CHAT_URL);
/**
 * How an answer appears (A-013 F7): the backend checks an answer whole before it sends it, so it arrives at
 * once and is shown a paragraph or card at a time. The mock streams, a word at a time; so will the backend once
 * it can check while it streams (docs/12-app-backend.md › C-B8).
 */
export const REVEAL: Reveal = CHAT_URL ? 'block' : 'word';

/**
 * Whether an answer can be stopped while it's written (A-013 F1). The mock stops at once. The backend can't
 * yet (docs/12-app-backend.md › C-B1, a cancel route): leaving its stream would only hide an answer it goes on
 * writing, so the stop button waits for VITE_CHAT_CANCEL=1.
 */
export const CAN_STOP = !CHAT_URL || env.VITE_CHAT_CANCEL === '1';

/**
 * The mock's notes after an answer (A-013 F2, F3): a line it added to the context, and, for a prompt that asks
 * for something regular ("every Friday", "remind me"), a rule waiting for a YES. The ids are the mock context's
 * and the mock rules', so Undo and Start work on this device.
 */
function mockAnswerExtras(request: ChatRequest): ResponseEvent[] {
  const remember = DEMO ? demoAnswer(request).remember : { text: 'Quick weeknight recipes, especially pasta', lineId: 'ctx_int3' };
  const events: ResponseEvent[] = remember ? [{ type: 'context', changes: [{ action: 'added', ...remember }] }] : [];
  if (/\b(every|each|remind|weekly|daily)\b/i.test(request.prompt)) {
    const offer = DEMO
      ? DEMO.offer
      : { id: 'rul_reading', title: 'Friday reading list', preview: 'Every Friday at 5 PM, an email with the five articles you saved this week and haven’t opened.' };
    if (offer) events.push({ type: 'rule.confirm', rule: { id: 'ruleId' in offer ? offer.ruleId : offer.id, title: offer.title, preview: offer.preview } });
  }
  return events;
}

/** A demo's answer to a prompt: the first whose words it matches, else its first without any. */
function demoAnswer(request: ChatRequest) {
  const answers = DEMO?.answers ?? [];
  return answers.find((a) => a.match?.test(request.prompt)) ?? answers.find((a) => !a.match) ?? answers[0];
}

export const TRANSPORT = CHAT_URL
  ? createHttpTransport({ url: CHAT_URL })
  : DEMO
    ? createMockTransport({ answer: (r) => demoAnswer(r).blocks, extras: mockAnswerExtras, steps: (r) => demoAnswer(r).steps })
    : createMockTransport({ answer: () => RECIPE_ANSWER, extras: mockAnswerExtras, steps: RECIPE_STEPS });

// Ratings of answers; else a mock that logs them.
const FEEDBACK_URL = url(env.VITE_FEEDBACK_URL);
export const FEEDBACK = FEEDBACK_URL ? createHttpFeedback({ url: FEEDBACK_URL }) : createMockFeedback();

// Ratings of self-feed suggestions (selffeed/feedback.ts). The mock logs to the page, so it's made there.
export const SUGGESTION_FEEDBACK_URL = url(env.VITE_SUGGESTION_FEEDBACK_URL);

/** Whether the app reads from a backend at all (Settings › Demo says what a demo does then). */
/**
 * Deleting what was kept between two days (search-loop A-054): the count, then the delete. Offered only with
 * VITE_HISTORY_DELETE=1, as the backend serves it only with MVP_HISTORY_DELETE=1.
 */
const post = async <T,>(at: string, body: unknown): Promise<T> => {
  const res = await fetch(at, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    const said = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(said?.error ?? `The server said ${res.status}.`);
  }
  return (await res.json()) as T;
};
export const HISTORY_DELETE =
  HISTORY_URL && env.VITE_HISTORY_DELETE === '1'
    ? {
        count: (from: string, to: string) => post<DeleteCount>(`${HISTORY_URL}/delete-count`, { from, to }),
        run: (shown: DeleteCount) => post<DeleteDone>(`${HISTORY_URL}/delete`, { from: shown.from, to: shown.to, count: { items: shown.items, rows: shown.rows } }),
      }
    : undefined;

/** A scroll session is measured as it's scrolled and sent to History (search-loop A-043; `MVP_SESSIONS_LIVE=1` there). */
export const SESSIONS_TRACK = Boolean(HISTORY_URL) && env.VITE_SESSIONS_TRACK === '1';

/** What today's answers and searches cost against the day's cap (search-loop `GET /app/usage`); undefined with no backend. */
const USAGE_URL = url(env.VITE_USAGE_URL);
export type UsageToday = { usd: number; capUsd: number; reached: boolean };
export const USAGE_TODAY: (() => Promise<UsageToday>) | undefined = USAGE_URL
  ? async () => {
      const res = await fetch(USAGE_URL);
      if (!res.ok) throw new Error(`usage: ${res.status}`);
      return ((await res.json()) as { today: UsageToday }).today;
    }
  : undefined;

/** "Allow web search" under an answer (search-loop A-062; `MVP_WEB_OFFER=1` there); undefined with no backend. */
const SETTINGS_URL = url(env.VITE_SETTINGS_URL);
export const WEB_CONSENT = SETTINGS_URL ? createHttpWebConsent({ url: SETTINGS_URL }) : undefined;

export const ON_BACKEND = Boolean(CHAT_URL || WORKSPACE_URL || FEED_SEARCH_URL || CONTEXT_URL);
