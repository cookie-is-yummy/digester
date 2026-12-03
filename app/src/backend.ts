import { createHttpAsker, createMockAsker } from './boards/answers';
import { createHttpChanger, createMockChanger } from './boards/proposals';
import { createHttpRouter, createMockRouter } from './boards/router';
import { createLocalBoardStore } from './boards/stores';
import { createLocalChatMessagesStore, createHttpChatMessagesStore } from './chat/messages';
import { createHttpContextStore, createLocalContextStore } from './context/stores';
import { createHttpFeedback, createHttpTransport, createMockFeedback, createMockTransport } from './chat/transports';
import { createHttpHistoryStore, createLocalHistoryStore } from './history/stores';
import { createMockFeedSearch } from './mock/feedSearch';
import { BOARD_SEED } from './mock/boards';
import { CHAT_TURNS_SEED } from './mock/chatTurns';
import { CONTEXT_SEED } from './mock/context';
import { pluginConnection, pluginDetail } from './mock/pluginDetails';
import { PLUGIN_CATALOG, PLUGINS_SEED } from './mock/plugins';
import { RECIPE_ANSWER } from './mock/recipeAnswer';
import { RULE_RUNS, RULE_TEMPLATES, RULES_SEED, mockRunOutcome } from './mock/rules';
import { mockHistory } from './mock/scrollSessions';
import { WORKSPACE_SEED } from './mock/workspace';
import { createHttpPluginsStore, createLocalPluginsStore } from './plugins/stores';
import { createHttpRulesStore, createLocalRulesStore } from './rules/stores';
import { createHttpSearch } from './search/remote';
import { createHttpTrackerStore, createLocalTrackerStore } from './tracker/stores';
import { makeConsumption, TOPIC_NAME } from './mock/consumption';
import { PLATFORM_NAMES } from './components/embed/platforms';
import { createHttpFeedSearch, createHttpFeedSessionLoader } from './selffeed/search';
import { createHttpContextFileStore, createLocalContextFileStore } from './workspace/files';
import { createHttpWorkspaceStore, createLocalWorkspaceStore } from './workspace/stores';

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

// Projects and chats (workspace/stores.ts). The sidebar, the project picker and the Projects pages are drawn from them.
const WORKSPACE_URL = url(env.VITE_WORKSPACE_URL);
export const WORKSPACE = WORKSPACE_URL
  ? createHttpWorkspaceStore({ url: WORKSPACE_URL, live: env.VITE_WORKSPACE_LIVE === '1' })
  : createLocalWorkspaceStore({ key: 'sd.playground.workspace.v5', seed: WORKSPACE_SEED });

// What's on each board (boards/stores.ts, A-010): on this device for now; its name and project are in the workspace, under the same id.
export const BOARDS = createLocalBoardStore({ key: 'sd.playground.boards.v1', seed: BOARD_SEED });

// Files added to a project's context, kept whole (workspace/files.ts): IndexedDB on this device.
const CONTEXT_FILES_URL = url(env.VITE_CONTEXT_FILES_URL) ?? WORKSPACE_URL;
export const CONTEXT_FILES = CONTEXT_FILES_URL ? createHttpContextFileStore({ url: CONTEXT_FILES_URL }) : createLocalContextFileStore();

// The personal context (context/stores.ts, A-009): every chat reads it, and a project's memory is its lines tagged with that project. With VITE_CONTEXT_LIVE=1 if the backend sends events.
const CONTEXT_URL = url(env.VITE_CONTEXT_URL);
export const CONTEXT = CONTEXT_URL
  ? createHttpContextStore({ url: CONTEXT_URL, live: env.VITE_CONTEXT_LIVE === '1' })
  : createLocalContextStore({ key: 'sd.playground.context.v1', seed: CONTEXT_SEED });

// Each chat's turns, so a chat opens again as it was (chat/messages.ts).
const MESSAGES_URL = url(env.VITE_MESSAGES_URL) ?? WORKSPACE_URL;
export const MESSAGES = MESSAGES_URL
  ? createHttpChatMessagesStore({ url: MESSAGES_URL })
  : createLocalChatMessagesStore({ key: 'sd.playground.messages.v1', seed: CHAT_TURNS_SEED });

// The session history (history/stores.ts), with VITE_HISTORY_LIVE=1 if the backend sends events; else this tab's memory, with stand-in sessions dated from now.
const HISTORY_URL = url(env.VITE_HISTORY_URL);
export const HISTORY = HISTORY_URL ? createHttpHistoryStore({ url: HISTORY_URL, live: env.VITE_HISTORY_LIVE === '1' }) : createLocalHistoryStore({ seed: mockHistory() });

// Rules and scheduled tasks (rules/stores.ts), with VITE_RULES_LIVE=1 if the backend sends events.
const RULES_URL = url(env.VITE_RULES_URL);
export const RULES = RULES_URL
  ? createHttpRulesStore({ url: RULES_URL, live: env.VITE_RULES_LIVE === '1' })
  : createLocalRulesStore({ key: 'sd.playground.rules.v1', seed: RULES_SEED, runs: RULE_RUNS, templates: RULE_TEMPLATES, outcome: mockRunOutcome });

// The search (⌘K) looking in the records' text (search/remote.ts); else it looks on this device, loading chats' turns as it opens.
const SEARCH_URL = url(env.VITE_SEARCH_URL);
export const SEARCH = SEARCH_URL ? createHttpSearch({ url: SEARCH_URL }) : null;

// The tracker's counts (tracker/stores.ts, A-012): the query API's history_stats, history_day and history_trends; else counted on this device over a made-up history, with topics and records filling in a moment after the page first opens, and TikTok's export arriving a few seconds after the rest.
const TRACKER_URL = url(env.VITE_TRACKER_URL);
export const trackerPlatformName = (id: string) => (id === 'web' ? 'The web' : ((PLATFORM_NAMES as Record<string, string>)[id] ?? id));
export const TRACKER = TRACKER_URL
  ? createHttpTrackerStore({ url: TRACKER_URL })
  : createLocalTrackerStore({
      events: makeConsumption(),
      platformName: trackerPlatformName,
      topicName: (id) => TOPIC_NAME[id] ?? id,
      readyIn: 2500,
      arrivals: { tiktok: 7000 },
      delayMs: 120,
    });

// Plugins (plugins/stores.ts), with VITE_PLUGINS_LIVE=1 if the backend sends events; else this tab's memory.
const PLUGINS_URL = url(env.VITE_PLUGINS_URL);
export const PLUGINS = PLUGINS_URL
  ? createHttpPluginsStore({ url: PLUGINS_URL, live: env.VITE_PLUGINS_LIVE === '1' })
  : createLocalPluginsStore({ seed: PLUGINS_SEED, catalog: PLUGIN_CATALOG, details: pluginDetail, connection: pluginConnection });

// Self-feed searches (selffeed/search.ts), answering with a list of links; else a mock that finds the stand-in results.
const FEED_SEARCH_URL = url(env.VITE_FEED_SEARCH_URL);
export const FEED_SEARCH = FEED_SEARCH_URL ? createHttpFeedSearch({ url: FEED_SEARCH_URL, enrich: true }) : createMockFeedSearch();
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
  search: FEED_SEARCH_URL ? FEED_SEARCH : createMockFeedSearch({ minMs: 1400, maxMs: 2400 }),
  ask: BOARD_ASK_URL ? createHttpAsker({ url: BOARD_ASK_URL }) : createMockAsker(),
  change: BOARD_CHANGE_URL ? createHttpChanger({ url: BOARD_CHANGE_URL }) : createMockChanger(),
};

// Where chats are answered: a backend that streams ResponseEvents (chat/protocol.ts); else a mock that answers every prompt with the design's recipe answer.
const CHAT_URL = url(env.VITE_CHAT_URL);
export const TRANSPORT = CHAT_URL ? createHttpTransport({ url: CHAT_URL }) : createMockTransport({ answer: () => RECIPE_ANSWER });

// Ratings of answers; else a mock that logs them.
const FEEDBACK_URL = url(env.VITE_FEEDBACK_URL);
export const FEEDBACK = FEEDBACK_URL ? createHttpFeedback({ url: FEEDBACK_URL }) : createMockFeedback();

// Ratings of self-feed suggestions (selffeed/feedback.ts). The mock logs to the page, so it's made there.
export const SUGGESTION_FEEDBACK_URL = url(env.VITE_SUGGESTION_FEEDBACK_URL);
