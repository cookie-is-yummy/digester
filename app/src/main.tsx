import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { StartGate } from './desktop/StartGate';
import { DESKTOP } from './desktop/mode';
import '@fontsource-variable/inter';
import '@fontsource-variable/figtree';
import './styles/tokens.css';
import './styles/system.css';
import '@fontsource-variable/petrona';
import '@fontsource/pt-mono';
import './playground.css';
import { AskHero } from './components/ask/AskHero';
import { ChatPanels } from './components/chat/ChatPanels';
import { ChatThread } from './components/chat/ChatThread';
import { ChatTopBar, type ChatTabData } from './components/chat/ChatTopBar';
import { collectSources } from './components/chat/sources';
import { SourcesList } from './components/chat/SourcesList';
import { AnswerIcon, SourcesIcon } from './components/chat/tabIcons';
import { HomeScreen, HOME_MOVE } from './components/home/HomeScreen';
import { BrowserPanel } from './components/browser/BrowserPanel';
import { BrowserToggle } from './components/browser/BrowserToggle';
import { LinkOpenerProvider } from './components/browser/links';
import { useInAppBrowser } from './components/browser/useInAppBrowser';
import { useChat } from './chat/useChat';
import { CHAT_PROMPT_MAX } from './chat/protocol';
import { FEED_QUERY_MAX } from './selffeed/search';
import { PromptBox } from './components/ask/PromptBox';
import { SearchGlyph } from './components/ask/glyphs';
import { FeedViewer } from './components/selffeed/FeedViewer';
import { useFeedFlow } from './components/selffeed/useFeedFlow';
import { SelfFeedScreen } from './components/selffeed/SelfFeedScreen';
import { SessionHistoryScreen } from './components/history/SessionHistoryScreen';
import { TrackerScreen } from './components/tracker/TrackerScreen';
import { useScrollHistory } from './history/useScrollHistory';
import { RulesScreen } from './components/rules/RulesScreen';
import { RulesActions } from './components/rules/RulesActions';
import { RuleGrid, TemplateGrid } from './components/rules/RuleGrid';
import { FilterToolGlyph, SortToolGlyph } from './components/rules/glyphs';
import { RuleDetail, type RuleEditSection } from './components/rules/RuleDetail';
import { RuleTopBar } from './components/rules/RuleTopBar';
import { RuleEditor, draftChanges, type RuleDraft } from './components/rules/RuleEditor';
import { RunRequestDialog } from './components/rules/RunRequestDialog';
import { newRuleId } from './rules/stores';
import { useRuleRuns, useRules } from './rules/useRules';
import { toRuleCard, toRuleDetail, toRunRow, toTemplateCard } from './rules/view';
import { describeTrigger } from './rules/describe';
import { DEFAULT_RULES_QUERY, isFiltered, queryRules, queryTemplates, type RulesQuery } from './rules/query';
import { DEFAULT_ACCESS, DEFAULT_NOTIFY, type RuleKind, type RulePermission, type RuleRecord, type RuleTemplate } from './rules/types';
import { INTEGRATIONS } from './mock/integrations';
import { PluginCard } from './components/plugins/PluginCard';
import { PluginList, moreLine, shownRows } from './components/plugins/PluginList';
import { PluginsToolbar } from './components/plugins/PluginsToolbar';
import { GlobeGlyph, LinkGlyph, UploadGlyph } from './components/plugins/glyphs';
import { DEFAULT_PLUGINS_QUERY, isPluginsQueryActive, queryCategories, queryPlugins, type PluginTrust, type PluginsQuery } from './plugins/query';
import type { PluginRecord } from './plugins/types';
import { PluginRow } from './components/plugins/PluginRow';
import { PluginsPage } from './components/plugins/PluginsPage';
import { PluginSection } from './components/plugins/PluginSection';
import { PluginShelf } from './components/plugins/PluginShelf';
import { CategoryCatalog, PluginCategories } from './components/plugins/PluginCategories';
import { UninstallDialog } from './components/plugins/UninstallDialog';
import { OverrideDialog } from './components/plugins/OverrideDialog';
import { usePlugins } from './plugins/usePlugins';
import {
  PERMISSION_CHOICES,
  availablePlugins,
  categoryGroups,
  categoryPlugins,
  featuredCategories,
  installedPlugins,
  relatedPlugins,
  sectionPlugins,
  toPluginCard,
  toPluginPage,
} from './plugins/view';
import { PluginDetail } from './components/plugins/PluginDetail';
import { PluginHeader } from './components/plugins/PluginHeader';
import { usePluginDetail } from './plugins/usePluginDetail';
import { useImports } from './imports/useImports';
import { toImportCards } from './imports/view';
import { EXPORT_GUIDES } from './plugins/exportGuides';
import type { FeedProgressHandle } from './components/selffeed/FeedProgress';
import { Switch } from './components/switch/Switch';
import { useStoredSetting } from './settings/useStoredSetting';
import { useStoredText } from './settings/useStoredText';
import { applyStoredTheme, useTheme } from './settings/useTheme';
import { ACCOUNT, type SettingsSectionId } from './settings/sections';
import { DEMO_ACCOUNTS, OWN_ACCOUNT, resetDemo, switchAccount } from './demo/accounts';
import { AccountMenu, type AccountChoice } from './components/account/AccountMenu';
import { SettingsDialog } from './components/settings/SettingsDialog';
import { useSuggestionFeedback } from './components/selffeed/useSuggestionFeedback';
import { createHttpSuggestionFeedback, createMockSuggestionFeedback } from './selffeed/feedback';
import { useFeedSearch } from './components/selffeed/useFeedSearch';
import { BlurSwap } from './components/swap/BlurSwap';
import { Reveal } from './components/swap/Reveal';
import { BoardCanvas } from './components/boards/BoardCanvas';
import { BoardPage } from './components/boards/BoardPage';
import { enrichItem } from './selffeed/enrich';
import { BoardCard, BoardPicture } from './components/boards/BoardCard';
import { useBoard } from './boards/useBoard';
import { useBoardDocs } from './boards/useBoardDocs';
import { DEFAULT_BOARDS_QUERY, queryBoards, type BoardsQuery } from './boards/query';
import {
  BOARD_AGENTS,
  BOARDS,
  CONTEXT,
  CONTEXT_FILES,
  DEMO,
  ON_BACKEND,
  FEED_SEARCH,
  FEED_SESSIONS,
  FEEDBACK,
  HISTORY,
  CAN_STOP,
  IMPORTS,
  MESSAGES,
  PLUGINS,
  REVEAL,
  RULES,
  RULES_STAND_IN,
  RULES_TASKS,
  RULES_TRIGGERS,
  SEARCH,
  SESSIONS_TRACK,
  USAGE_TODAY,
  HISTORY_DELETE,
  SUGGESTION_FEEDBACK_URL,
  TRACKER,
  TRACKER_NOTICE,
  TRANSPORT,
  WEB_CONSENT,
  WORKSPACE,
  trackerPlatformName,
} from './backend';
import { useKeptChat } from './chat/useKeptChat';
import { RecentSessions } from './components/sessions/RecentSessions';
import type { SessionCardData } from './components/sessions/types';
import { PromptOptions } from './components/ask/PromptOptions';
import { ModelPicker, PermissionPicker, ProjectPicker, type EffortChoice, type ModelChoice, type PermissionModeChoice } from './components/ask/pickers';
import { Sidebar } from './components/sidebar/Sidebar';
import { SidebarAccount } from './components/sidebar/SidebarAccount';
import { SidebarButton, modKey } from './components/sidebar/SidebarButton';
import { SidebarFrame } from './components/sidebar/SidebarFrame';
import { SidebarTopBar, SidebarTopBarSpace } from './components/sidebar/SidebarTopBar';
import { SidebarChatList } from './components/sidebar/SidebarChatList';
import { SidebarEmpty } from './components/sidebar/SidebarEmpty';
import { SidebarProjectList } from './components/sidebar/SidebarProjectList';
import { SidebarSection } from './components/sidebar/SidebarSection';
import { FilterGlyph } from './components/sidebar/icons';
import type { SidebarNavItemData } from './components/sidebar/types';
import { sidebarData, type SidebarDataOptions } from './workspace/sidebar';
import { useWorkspace } from './workspace/useWorkspace';
import { afterReady } from './chat/transports';
import { DEFAULT_PROJECTS_QUERY, lastActivity, queryProjects, relativeDay, searchSessions, sessionsIn, titleFrom, type ProjectsQuery } from './workspace/projects';
import type { ChatRecord, ProjectRecord, WorkspaceSnapshot } from './workspace/types';
import type { BoardDoc } from './boards/types';
import { ProjectGrid, ProjectsScreen } from './components/projects/ProjectsScreen';
import { ProjectCard } from './components/projects/ProjectCard';
import { ProjectPage } from './components/projects/ProjectPage';
import { ModeToggle } from './components/projects/ModeToggle';
import { ResizeHandle } from './components/resize/ResizeHandle';
import { SearchDialog, type SearchGroupData, type SearchRowData } from './components/search/SearchDialog';
import { RenameDialog } from './components/dialog/RenameDialog';
import { DeleteByDateDialog } from './components/history/DeleteByDateDialog';
import { useSessionTracker } from './history/useSessionTracker';
import { DeleteSessionDialog } from './components/sessions/DeleteSessionDialog';
import { Menu, MenuDivider, MenuItem, MenuOption, MenuSubmenu } from './components/menu/Menu';
import { contextLineEntries, projectEntries, ruleEntries, sessionEntries, suggestions as searchSuggestions } from './search/entries';
import { sinceLabel } from './search/match';
import { useSearchHits } from './search/useSearchHits';
import type { SearchEntry, SearchKind } from './search/types';
import { useChatTexts } from './search/useChatTexts';
import { usePanelWidth } from './components/resize/usePanelWidth';
import { DeleteProjectDialog } from './components/projects/DeleteProjectDialog';
import { CreateProjectDialog } from './components/projects/CreateProjectDialog';
import { EditProjectDialog } from './components/projects/EditProjectDialog';
import { ToastStack, useToasts } from './components/toast/Toast';
import { DesignSystemPage } from './components/designSystem/DesignSystemPage';
import { ProjectSetupMaterials, ProjectSetupName } from './components/projects/ProjectSetup';
import { InstructionsDialog } from './components/projects/InstructionsDialog';
import { ContextAddMenu } from './components/projects/ContextAddMenu';
import { AddTextDialog } from './components/projects/AddTextDialog';
import { ContextDialog } from './components/projects/ContextDialog';
import { MemoryDialog } from './components/projects/MemoryDialog';
import { ContextPage, type ContextPageProject } from './components/context/ContextPage';
import { ContextLinesView } from './components/context/ContextLinesView';
import { useContextDoc } from './context/useContextDoc';
import { updatesSince } from './context/render';
import type { ContextEvidence } from './context/types';
import { ScheduledDialog } from './components/projects/ScheduledDialog';
import { CONTEXT_CAPACITY, contextEntries, contextItemsFrom, contextOf, fileCount, filesLabel, textItem, totalSize, withInside } from './workspace/context';
import { rulesCountLabel, scheduledItem } from './rules/view';
import { ChatModeGlyph, PinGlyph, ScrollModeGlyph } from './components/projects/glyphs';
import type { ProjectSideItemData } from './components/projects/types';
import { ExpandingSearch } from './components/rules/ExpandingSearch';
import { HintButton } from './components/tooltip/HintButton';
import { PROJECT_TEMPLATES } from './mock/projectTemplates';
import { BoardsIcon, ContextIcon, FeedIcon, HistoryIcon, NewIcon, PluginsIcon, ProjectsIcon, RulesIcon, SearchIcon, TrackerIcon } from './components/icons';

/** What the Plugins page shows: itself, a section's or a category's page, the catalog of categories, or a plugin's own page. */
type PluginView =
  | { kind: 'home' }
  | { kind: 'yours' }
  | { kind: 'section'; id: string }
  | { kind: 'category'; id: string }
  | { kind: 'categories' }
  | { kind: 'plugin'; id: string };
// The Plugins page's type toggles, filter, "Add ⌄" and "…" (plugins/query.ts).
const PLUGIN_KINDS = [
  { id: 'all', label: 'All' },
  { id: 'social', label: 'Social media' },
  { id: 'integration', label: 'Integrations' },
];
const PLUGIN_TRUST = [
  { id: 'verified', label: 'Verified' },
  { id: 'community', label: 'Community' },
];
/** Lines "Your plugins" takes on the page: all of them when they fit, else one fewer and a last line naming the rest, which opens "Your plugins". */
const YOUR_PLUGINS_LINES = 5;
/** Over a plugin's Permissions tab: what the three permissions mean (A-004's auto mode). */
const PERMISSIONS_INTRO =
  'Choose when your rules and tasks may use each action, once you add this plugin to them. In auto mode, a separate check may approve an action set to “Needs approval”, but never one that deletes things or reaches other people: those ask you, unless you set them to “Always allow” yourself. Restricted actions never run.';

// The Projects page's sort menu (workspace/projects.ts).
/** The Projects page's tabs (Image 3). */
const PROJECT_TABS = [
  { id: 'yours', label: 'Your projects' },
  { id: 'archived', label: 'Archived' },
];

const BOARD_SORTS = [
  { id: 'edited', label: 'Last edited' },
  { id: 'created', label: 'Date created' },
  { id: 'name', label: 'Name' },
];

const PROJECT_SORTS = [
  { id: 'updated', label: 'Last updated' },
  { id: 'created', label: 'Date created' },
  { id: 'name', label: 'Name' },
];
// What a project's prompt box starts: a chat, or a scroll session (a self-feed search) filed under it.
const SESSION_MODES = [
  { id: 'chat', label: 'Chat', icon: <ChatModeGlyph /> },
  { id: 'scroll', label: 'Scroll session', icon: <ScrollModeGlyph /> },
];

const NAV: SidebarNavItemData[] = [
  { id: 'new', label: 'New', icon: NewIcon, shortcutKey: 'N' },
  { id: 'search', label: 'Search', icon: SearchIcon, shortcutKey: 'K' },
  { id: 'projects', label: 'Projects', icon: ProjectsIcon, action: 'Create project' },
  { id: 'context', label: 'Context', icon: ContextIcon },
  { id: 'boards', label: 'Boards', icon: BoardsIcon, action: 'New board' },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'tracker', label: 'Tracker', icon: TrackerIcon },
  { id: 'rules', label: 'Rules', icon: RulesIcon, action: 'Create task' },
  { id: 'plugins', label: 'Plugins', icon: PluginsIcon },
];

// The search (⌘K): its kinds, as tabs; the app's pages, found by name (under All only); and things to start.
const SEARCH_TABS: { id: SearchKind | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'chat', label: 'Chats' },
  { id: 'scroll', label: 'Scroll sessions' },
  { id: 'board', label: 'Boards' },
  { id: 'project', label: 'Projects' },
  { id: 'rule', label: 'Rules' },
];
const SEARCH_PAGES: SearchEntry[] = NAV.filter((n) => n.id !== 'new' && n.id !== 'search').map((n) => ({ id: n.id, kind: 'page', title: n.label, tabs: [] }));
const SEARCH_ACTIONS: SearchEntry[] = [
  { id: 'new-chat', kind: 'action', title: 'New chat', tabs: ['chat'] },
  { id: 'new-scroll', kind: 'action', title: 'New scroll session', tabs: ['scroll'] },
  { id: 'new-board', kind: 'action', title: 'New board', tabs: ['board'] },
  { id: 'new-project', kind: 'action', title: 'New project', tabs: ['project'] },
  { id: 'new-task', kind: 'action', title: 'New scheduled task', tabs: ['rule'] },
];
/** Under All, before anything's typed: always a way to start a session. */
const SESSION_ACTIONS = SEARCH_ACTIONS.filter((a) => a.id === 'new-chat' || a.id === 'new-scroll');
/** What has a "…" menu (its sidebar row's, or its card's). */
const HAS_MENU = new Set<SearchKind>(['chat', 'scroll', 'board', 'project', 'rule']);

// How much a rule may do without asking (A-004), as its page and editor name it.
const RULE_PERMISSIONS: PermissionModeChoice[] = [
  { id: 'manual', name: 'Manual', description: 'Asks before anything that isn’t always allowed.' },
  { id: 'auto', name: 'Auto', description: 'Runs without asking.' },
];
const AUTO_NOTE =
  'In auto mode, a separate check looks at each action before it runs and lets through the ones that can be undone, like adding to a board or your calendar. Deleting things and sending to other people still ask you first, and every action it takes shows in History.';
// What the Rules page's filter and sort menus offer (rules/query.ts).
const RULES_KINDS = [
  { id: 'all', label: 'All' },
  { id: 'rule', label: 'Rules' },
  { id: 'task', label: 'Scheduled tasks' },
];
const RULES_SOURCES = [
  { id: 'all', label: 'All' },
  { id: 'chat', label: 'Chat' },
  { id: 'self', label: 'Self' },
];
const RULES_STATUSES = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'paused', label: 'Paused' },
  { id: 'on_hold', label: 'On hold' },
  { id: 'turned_off', label: 'Turned off' },
];
const RULES_SORTS = [
  { id: 'next', label: 'Next run' },
  { id: 'name', label: 'Name' },
];
const RULES_TABS = [
  { id: 'yours', label: 'Yours' },
  { id: 'templates', label: 'Templates' },
];
// As in the design: Recents lists chats not under a pinned project (those in unpinned ones too, so every chat can be reached), and the first project starts folded.
const SIDEBAR_OPTIONS: SidebarDataOptions = { recents: 'unpinned', collapsed: new Set(['life']) };

// The three the backend runs (brainwire.PICK_MODELS). Opus stops at Medium: the backend lowers a higher pick too.
const MODELS: ModelChoice[] = [
  { id: 'opus-5.5', name: 'Opus', description: 'For complex work. Effort up to Medium' },
  { id: 'sonnet-5.5', name: 'Sonnet', description: 'For everyday questions' },
  { id: 'haiku-5.5', name: 'Haiku', description: 'Fastest for quick answers' },
];
const MORE_MODELS: ModelChoice[] = [];
const MAX_EFFORT: Record<string, string> = { 'opus-5.5': 'medium' };
const EFFORTS: EffortChoice[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'max', label: 'Max' },
];
/** The efforts a model offers, and the effort to use when the one chosen is above its top. */
const effortsFor = (model: string): EffortChoice[] => {
  const top = MAX_EFFORT[model];
  return top ? EFFORTS.slice(0, EFFORTS.findIndex((e) => e.id === top) + 1) : EFFORTS;
};
const effortWithin = (model: string, effort: string): string => (effortsFor(model).some((e) => e.id === effort) ? effort : (MAX_EFFORT[model] ?? effort));
const PERMISSION_MODES: PermissionModeChoice[] = [
  // What the backend does with them (docs/12-app-backend.md › Chat): Manual holds a rule the chat sets up until you say yes.
  { id: 'manual', name: 'Manual', description: 'Asks before starting a rule this chat sets up.' },
  { id: 'auto', name: 'Auto', description: 'Starts the rules this chat sets up without asking.' },
];

// The chat's views, under its top bar.
const CHAT_TABS: ChatTabData[] = [
  { id: 'answer', label: 'Answer', icon: AnswerIcon },
  { id: 'sources', label: 'Sources', icon: SourcesIcon },
];

// The self-feed's start screen lists the latest scroll sessions instead, from the workspace.
const SCROLL_SESSION_CARDS = 2;
const scrollSessionsOf = (chats: readonly ChatRecord[] | undefined): SessionCardData[] =>
  (chats ?? [])
    .filter((c) => c.kind === 'scroll')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, SCROLL_SESSION_CARDS)
    .map((c) => ({ id: c.id, title: c.title, updatedAt: new Date(c.updatedAt), flags: ['scroll'] }));
/** The New page's cards: the latest edited boards, as the Boards page orders them (A-013 F39); each shows its own preview (F44). */
const recentBoardsOf = (snapshot: WorkspaceSnapshot | null, docs: ReadonlyMap<string, BoardDoc>): SessionCardData[] =>
  queryBoards(snapshot, docs, DEFAULT_BOARDS_QUERY)
    .slice(0, SCROLL_SESSION_CARDS)
    .map(({ board, editedAt }) => ({ id: board.id, title: board.title, updatedAt: new Date(editedAt), flags: ['board'] }));

/** Settings rows that wait when the backend has no delete by date (search-loop A-054). */
const NO_DELETE_BY_DATE: ReadonlySet<string> = new Set(['delete-by-date']);

/** Component playground. Not the app shell; just somewhere to see the parts. */
function Playground() {
  // One selection and one open menu for the whole sidebar.
  const [active, setActive] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [log, setLog] = useState('Hover a row to see it respond. Click to select it.');
  // The backend's defaults (docs/12-app-backend.md › Chat): no project yet, Sonnet 5.5 at medium effort, Manual.
  const [project, setProject] = useState<string | null>(null);
  const [model, setModel] = useState('sonnet-5.5');
  const [chosenEffort, setEffort] = useState('medium');
  const effort = effortWithin(model, chosenEffort);
  const [permission, setPermission] = useState('manual');
  const mod = modKey();
  // A chat's first message waits for its record (and project) to reach the workspace (docs/12 › Workspace).
  const workspaceSettled = useRef<() => Promise<unknown>>(() => Promise.resolve());
  const [transport] = useState(() => afterReady(TRANSPORT, () => workspaceSettled.current()));
  const chat = useChat(transport, { feedback: FEEDBACK });
  // Whether web search is allowed (A-062): read once, so a kept "Allow web search" card shows as settled.
  const [webAllowed, setWebAllowed] = useState(false);
  useEffect(() => {
    WEB_CONSENT?.allowed().then(setWebAllowed, () => undefined);
  }, []);
  // Its turns are kept as they finish, and a chat opened again shows them (chat/messages.ts).
  const kept = useKeptChat(chat, MESSAGES);
  // A kept chat being opened counts as a chat already, so the empty New page doesn't flash up before its turns.
  const mode = chat.turns.length > 0 || kept.loading ? 'chat' : 'ask';
  // What the New page's prompt box starts: a chat, or a scroll session.
  const [newMode, setNewMode] = useState<'chat' | 'scroll'>('chat');
  const [tab, setTab] = useState('answer');
  const browser = useInAppBrowser();
  // The side panels' widths, as dragged at their edges (kept on this device).
  const sidebarWidth = usePanelWidth({ key: 'sd.sidebar.width', initial: 236, min: 200, max: 400 });
  const browserWidth = usePanelWidth({ key: 'sd.browser.width', initial: 334.4, min: 280, max: 720 });
  // Boards have a browser of their own, with tabs, kept open across boards.
  const boardBrowser = useInAppBrowser();
  const boardBrowserWidth = usePanelWidth({ key: 'sd.board-browser.width', initial: 420, min: 300, max: 820 });
  // A scroll session's searches are kept by a backend that keeps them, and read back when it's opened again (docs/12 › Self-scroll).
  const feed = useFeedSearch(FEED_SEARCH, { load: FEED_SESSIONS });
  const history = useScrollHistory(HISTORY);
  const rules = useRules(RULES);
  const [rulesTab, setRulesTab] = useState('yours');
  const [rulesQuery, setRulesQuery] = useState<RulesQuery>(DEFAULT_RULES_QUERY);
  const setQuery = (change: Partial<RulesQuery>) => setRulesQuery((q) => ({ ...q, ...change }));
  // A rule's own page, and its editor (kept open apart from where it opens at, so it can fade out).
  const [openRuleId, setOpenRuleId] = useState<string | null>(null);
  // When a run ends, the rule's count of new runs has changed: load the rules again.
  const ruleRuns = useRuleRuns(RULES, openRuleId, { onSettled: rules.refresh });
  // The waiting run whose question is open, kept while its dialog fades out.
  const [askRunId, setAskRunId] = useState<string | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  // Notes at the bottom right: "Project deleted", "“Learning” created".
  const toasts = useToasts();
  const plugins = usePlugins(PLUGINS);
  // Exports sent from a source's page and their jobs; a job that finishes changes the source's page and the list.
  const imports = useImports(IMPORTS);
  const [resuming, setResuming] = useState(false);
  const [allowing, setAllowing] = useState(false);
  const [showCosts] = useStoredSetting('showCosts');
  // The plugin being uninstalled, kept while its dialog fades out.
  const [uninstallId, setUninstallId] = useState<string | null>(null);
  const [uninstallOpen, setUninstallOpen] = useState(false);
  // The action that always asks being set to run without asking, kept while its warnings fade out.
  const [overrideId, setOverrideId] = useState<string | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  // Plugins added from the cards while on the page stay among them, with a tick.
  const [justAdded, setJustAdded] = useState<ReadonlySet<string>>(new Set());
  const installPlugin = (id: string) => {
    plugins.install(id);
    setJustAdded((ids) => new Set(ids).add(id));
    toasts.show(`${plugins.plugins.find((p) => p.id === id)?.name ?? 'Plugin'} added`);
    setLog(`Added ${plugins.plugins.find((p) => p.id === id)?.name} (here a stand-in: nothing is signed in to).`);
  };
  // The page and the pages it opens, newest last: "←" goes back one.
  const [pluginViews, setPluginViews] = useState<PluginView[]>([{ kind: 'home' }]);
  const pluginView = pluginViews[pluginViews.length - 1];
  // The search, toggles and filter, fresh on each page.
  const [pluginQuery, setPluginQuery] = useState<PluginsQuery>(DEFAULT_PLUGINS_QUERY);
  const openPluginView = (view: PluginView) => {
    setPluginViews((views) => [...views, view]);
    setPluginQuery(DEFAULT_PLUGINS_QUERY);
  };
  const pluginViewName = (view: PluginView | undefined) =>
    !view || view.kind === 'home'
      ? 'Plugins'
      : view.kind === 'yours'
        ? 'Your plugins'
        : view.kind === 'categories'
          ? 'Categories'
          : view.kind === 'plugin'
            ? (plugins.plugins.find((x) => x.id === view.id)?.name ?? 'Plugins')
            : view.kind === 'section'
              ? (plugins.catalog.sections.find((x) => x.id === view.id)?.title ?? 'Plugins')
              : (plugins.catalog.categories.find((x) => x.id === view.id)?.label ?? 'Plugins');
  const pluginBack = {
    label: pluginViewName(pluginViews[pluginViews.length - 2]),
    onBack: () => {
      setPluginViews((views) => (views.length > 1 ? views.slice(0, -1) : views));
      setPluginQuery(DEFAULT_PLUGINS_QUERY);
    },
  };
  const matchPlugins = (list: PluginRecord[]) => queryPlugins(list, pluginQuery, plugins.catalog.categories);
  const clearPluginQuery = () => setPluginQuery(DEFAULT_PLUGINS_QUERY);
  const pluginToolbar = (opts: { plugins?: boolean; placeholder?: string } = {}) => (
    <PluginsToolbar
      search={{
        value: pluginQuery.search,
        onChange: (search) => setPluginQuery((q) => ({ ...q, search })),
        placeholder: opts.placeholder ?? 'Search',
      }}
      kinds={
        opts.plugins === false
          ? undefined
          : { options: PLUGIN_KINDS, value: pluginQuery.kind, onChange: (kind) => setPluginQuery((q) => ({ ...q, kind: kind as PluginsQuery['kind'] })) }
      }
      filters={
        opts.plugins === false
          ? undefined
          : {
              label: 'Filter plugins',
              options: PLUGIN_TRUST,
              value: pluginQuery.trust,
              onChange: (id, on) =>
                setPluginQuery((q) => {
                  const trust = new Set(q.trust);
                  if (on) trust.add(id as PluginTrust);
                  else trust.delete(id as PluginTrust);
                  return { ...q, trust };
                }),
            }
      }
      add={{
        groups: [
          [
            { id: 'upload', label: 'Upload plugin', icon: <UploadGlyph />, onSelect: () => setLog('Upload a plugin (comes later).') },
            { id: 'custom', label: 'Add custom connector', icon: <LinkGlyph />, onSelect: () => setLog('Add a custom connector (comes later).') },
          ],
          [{ id: 'marketplace', label: 'Add marketplace', icon: <GlobeGlyph />, onSelect: () => setLog('Add a marketplace (comes later).') }],
        ],
      }}
    />
  );
  const pluginsMore = [
    { id: 'submissions', label: 'Submissions', onSelect: () => setLog('Your submitted plugins (comes later).') },
    { id: 'directory', label: 'Public directory', onSelect: () => setLog('The public directory of plugins (comes later).') },
  ];
  const nothingMatches = (
    <p className="sd-plugins__note">
      Nothing matches.{' '}
      <button type="button" className="sd-plugins__clear" onClick={clearPluginQuery}>
        Clear the search and filters
      </button>
    </p>
  );
  const openPlugin = (id: string) => openPluginView({ kind: 'plugin', id });
  const setPluginEnabled = (p: PluginRecord, on: boolean) => {
    plugins.setEnabled(p.id, on);
    setLog(on ? `Enabled ${p.name}.` : `Disabled ${p.name}: it stays signed in, and rules that use it skip it.`);
  };
  const pluginCard = (p: PluginRecord) => <PluginCard key={p.id} plugin={toPluginCard(p)} onInstall={() => installPlugin(p.id)} onOpen={() => openPlugin(p.id)} />;
  // The plugin whose page is open, loaded again as it's added, turned off or uninstalled.
  const openedPlugin = pluginView.kind === 'plugin' ? plugins.plugins.find((p) => p.id === pluginView.id) : undefined;
  const pluginPage = usePluginDetail(PLUGINS, pluginView.kind === 'plugin' ? pluginView.id : null, `${openedPlugin?.state}:${imports.settled}`);
  useEffect(() => {
    if (pluginPage.error) toasts.show(`Couldn’t do that: ${pluginPage.error}`);
  }, [pluginPage.error]);
  useEffect(() => {
    if (imports.settled) plugins.refresh();
  }, [imports.settled]);
  const pluginRow = (p: PluginRecord) => (
    <PluginRow
      key={p.id}
      plugin={toPluginCard(p)}
      onOpen={() => openPlugin(p.id)}
      onSetEnabled={(on) => setPluginEnabled(p, on)}
      onUninstall={() => {
        setUninstallId(p.id);
        setUninstallOpen(true);
      }}
    />
  );
  const pluginViewTitle = pluginViewName(pluginView);
  const pluginViewList =
    pluginView.kind === 'section'
      ? sectionPlugins(plugins.catalog.sections.find((x) => x.id === pluginView.id) ?? { id: '', title: '', pluginIds: [] }, plugins.plugins)
      : pluginView.kind === 'category'
        ? categoryPlugins(pluginView.id, plugins.plugins)
        : [];
  const pluginsShown = matchPlugins(pluginViewList);
  const uninstalling = plugins.plugins.find((p) => p.id === uninstallId);
  const pluginUsers = (id: string) => rules.rules.filter((r) => r.connectors.includes(id) || r.allowed.some((a) => a.integration === id)).map((r) => r.title);
  useEffect(() => {
    // The server's own words (a source that can't be turned off says why).
    if (plugins.error) toasts.show(`Couldn’t change that plugin: ${plugins.error}`);
  }, [plugins.error]);
  const [editAt, setEditAt] = useState<RuleEditSection | undefined>();
  const [feedOutside, setFeedOutside] = useState(false);
  // The session's searches as one list to scroll, with the loading and prompts at their ends.
  const feedFlow = useFeedFlow(feed, feedOutside, setFeedOutside);
  const [autoplay, setAutoplay] = useStoredSetting('autoplay');
  // The line over the query bar, filled as the results are scrolled through.
  const feedProgress = useRef<FeedProgressHandle>(null);
  // The next page of a kept session's search is asked for by scrolling on past the last result (useFeedFlow).
  const onFeedProgress = useCallback((fraction: number) => feedProgress.current?.set(fraction), []);
  const [suggestionSender] = useState(() =>
    SUGGESTION_FEEDBACK_URL
      ? createHttpSuggestionFeedback({ url: SUGGESTION_FEEDBACK_URL })
      : createMockSuggestionFeedback({ onSend: (e) => setLog(e.feedback ? `Sent: ${e.feedback} for ${e.itemId}.` : `Sent: rating of ${e.itemId} taken back.`) }),
  );
  const suggestions = useSuggestionFeedback(suggestionSender);
  // Thumbs the backend kept on a session's cards show as given.
  const { seed: seedRatings } = suggestions;
  useEffect(() => seedRatings(feed.feedback), [feed.feedback, seedRatings]);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const workspace = useWorkspace(WORKSPACE);
  workspaceSettled.current = workspace.settled;
  const context = useContextDoc(CONTEXT);
  const contextUpdates = updatesSince(context.snapshot);
  const contextProjects = useMemo<ContextPageProject[]>(
    () => (workspace.snapshot?.projects ?? []).filter((p) => !p.archivedAt).map((p) => ({ id: p.id, name: p.name, parentId: p.parentId, useAccountMemory: p.useAccountMemory })),
    [workspace.snapshot],
  );
  const side = useMemo(() => sidebarData(workspace.snapshot, SIDEBAR_OPTIONS), [workspace.snapshot]);
  const ruleCards = useMemo(() => {
    const names = new Map((workspace.snapshot?.projects ?? []).map((p) => [p.id, p.name]));
    const name = (id: string) => names.get(id);
    return queryRules(rules.rules, rulesQuery, name).map((r) => toRuleCard(r, name));
  }, [rules.rules, rulesQuery, workspace.snapshot]);
  const templateCards = useMemo(() => queryTemplates(rules.templates, rulesQuery.search).map(toTemplateCard), [rules.templates, rulesQuery.search]);
  const openRule = rules.rules.find((r) => r.id === openRuleId);
  const ruleDetail = useMemo(() => {
    if (!openRule) return null;
    const names = new Map((workspace.snapshot?.projects ?? []).map((p) => [p.id, p.name]));
    return toRuleDetail(openRule, { projectName: (id) => names.get(id), integrations: INTEGRATIONS, permissions: RULE_PERMISSIONS });
  }, [openRule, workspace.snapshot]);
  const runRows = useMemo(() => ruleRuns.runs.map((r) => toRunRow(r, INTEGRATIONS)), [ruleRuns.runs]);
  const askRow = runRows.find((r) => r.id === askRunId);
  const ruleDraft: RuleDraft | null = openRule
    ? {
        title: openRule.title,
        text: openRule.text,
        when: openRule.when,
        permission: openRule.permission,
        model: openRule.model,
        access: openRule.access,
        notify: openRule.notify,
        projectId: openRule.projectId,
      }
    : null;
  // Leaving the Rules page leaves the rule open on it no longer.
  useEffect(() => {
    if (active !== 'plugins') {
      setPluginViews([{ kind: 'home' }]);
      setPluginQuery(DEFAULT_PLUGINS_QUERY);
    }
    if (active !== 'rules') {
      setOpenRuleId(null);
      setEditorOpen(false);
      setAskOpen(false);
    }
  }, [active]);
  // The Projects page's tab, search and sort, fresh each time it's opened; a project's page, its Recents search, and what its prompt box starts.
  const [projectsQuery, setProjectsQuery] = useState<ProjectsQuery>(DEFAULT_PROJECTS_QUERY);
  useEffect(() => {
    if (active !== 'projects') setProjectsQuery(DEFAULT_PROJECTS_QUERY);
  }, [active]);
  // "Archived" is a tab only while something is archived; the last one unarchived, back to "Your projects".
  const hasArchived = workspace.snapshot?.projects.some((p) => p.archivedAt !== null) ?? false;
  useEffect(() => {
    if (!hasArchived) setProjectsQuery((q) => (q.archived ? { ...q, archived: false } : q));
  }, [hasArchived]);
  const [projectSearch, setProjectSearch] = useState('');
  const [projectMode, setProjectMode] = useState<'chat' | 'scroll'>('chat');
  // A project whose name to put the cursor in when its page opens (just made, or "Rename").
  const [nameFocusFor, setNameFocusFor] = useState<string | null>(null);
  // The project being deleted, kept while its dialog fades out.
  const [deleteProjectId, setDeleteProjectId] = useState<string | null>(null);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  // "New project": its dialog. A template: its setup screens, in place of the Projects page.
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  // The project whose details are being edited, kept while its dialog fades out.
  const [editProjectId, setEditProjectId] = useState<string | null>(null);
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [setup, setSetup] = useState<{ templateId: string; step: 1 | 2; projectId?: string } | null>(null);
  const openProject = workspace.snapshot?.projects.find((p) => p.id === active);
  const activeSession = workspace.snapshot?.chats.find((c) => c.id === active);
  // A scroll session is measured while it's on screen: what was in focus and for how long, sent to History (A-043).
  // Only while the feed on screen is that session's own: on a switch the old feed is still there for a moment.
  const tracked = SESSIONS_TRACK && activeSession?.kind === 'scroll' && feed.current?.sessionId === activeSession.id ? activeSession.id : null;
  const trackFocus = useSessionTracker(tracked, HISTORY.saveSession);
  // The feed says which item is in focus only once it has been moved; the one it opens on is in focus from the start.
  const feedKey = feedFlow.key;
  const feedStart = feedFlow.viewer.items.find((item) => item.id === feedFlow.viewer.startAt) ?? feedFlow.viewer.items[0];
  const feedStartRef = useRef(feedStart);
  feedStartRef.current = feedStart;
  const hasFeed = feedFlow.viewer.items.length > 0;
  useEffect(() => {
    if (hasFeed && feedStartRef.current) trackFocus(feedStartRef.current);
  }, [feedKey, hasFeed, trackFocus, tracked]);
  useEffect(() => {
    setProjectSearch('');
    setNameFocusFor((id) => (id === active ? id : null));
    if (active !== 'projects') setSetup(null);
  }, [active]);
  const showProject = (id: string, focusName = false) => {
    setActive(id);
    if (focusName) setNameFocusFor(id);
  };
  const newProject = () => setCreateProjectOpen(true);
  // A project's dialogs, from its side column: instructions, context, memory, rules and tasks.
  // The project is kept while one fades out.
  const [panel, setPanel] = useState<'instructions' | 'context' | 'memory' | 'rules' | null>(null);
  const [panelProjectId, setPanelProjectId] = useState<string | null>(null);
  const panelProject = workspace.snapshot?.projects.find((p) => p.id === panelProjectId);
  const openPanel = (projectId: string, which: NonNullable<typeof panel>) => {
    setPanelProjectId(projectId);
    setPanel(which);
  };
  // The ways to add context, from a side row's "Add" or the Context dialog's; what's added goes in `contextFolder`.
  const contextAnchor = useRef<HTMLElement | null>(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [contextFolder, setContextFolder] = useState<string | null>(null);
  const [addTextOpen, setAddTextOpen] = useState(false);
  const openContextMenu = (projectId: string, anchor: HTMLElement, folderId: string | null) => {
    const again = contextMenuOpen && contextAnchor.current === anchor;
    setPanelProjectId(projectId);
    contextAnchor.current = anchor;
    setContextFolder(folderId);
    setContextMenuOpen(!again);
  };
  /** Files picked on this device, into a project's context (a folder picked whole keeps its folders). */
  const addFilesTo = async (projectId: string, files: readonly File[], folderId: string | null = null) => {
    if (files.length === 0) return;
    const { items, files: whole } = await contextItemsFrom(files, folderId);
    workspace.addContext(projectId, items);
    const n = fileCount(items);
    toasts.show(n === 1 ? `“${files[0].name}” added to context` : `${filesLabel(n)} added to context`);
    setLog(`Added ${filesLabel(n)} to the project’s context.`);
    // The files themselves, for chats to read (workspace/files.ts): on this device, or the backend.
    // Sent once the add has landed, and only for the items it kept (a refused add keeps no file).
    const held = new Set(((await workspace.settled())?.context ?? []).map((c) => c.id));
    Promise.all([...whole].filter(([id]) => held.has(id)).map(([id, file]) => CONTEXT_FILES.put(id, file))).catch((e: unknown) => {
      const why = e instanceof Error ? e.message : String(e);
      setLog(`Couldn’t keep the files themselves: ${why}`);
      toasts.show(`Couldn’t keep a file: ${why}`);
    });
  };
  /** Forgets the files kept for context items that were taken out. */
  const forgetFiles = (ids: string[]) => {
    if (ids.length) CONTEXT_FILES.remove(ids).catch(() => setLog('Couldn’t forget the removed files; they’ll be cleared later.'));
  };
  // Making a rule or task ("New scheduled task"): its kind and what it starts from, kept while its dialog fades out.
  /** The rule being made; `replaces`: the one waiting for its YES that it takes the place of (A-013 F37). */
  const [newRule, setNewRule] = useState<{ kind: RuleKind; draft: RuleDraft; templateId?: string; replaces?: string } | null>(null);
  const [newRuleOpen, setNewRuleOpen] = useState(false);
  /**
   * Opens "New scheduled task" (or "New rule"): empty, filed under a project
   * if it's made from one, or filled in from a template. A task starts daily
   * at this time, a rule on something saved; both ask before acting.
   */
  const startRule = (asked: RuleKind, { projectId = null, template, like }: { projectId?: string | null; template?: RuleTemplate; like?: RuleRecord } = {}) => {
    // Every "new task" makes a rule while tasks can't be made (on the backend: A-013 F33).
    const kind: RuleKind = RULES_TASKS ? asked : 'rule';
    const now = new Date();
    const from = like ?? template;
    setNewRule({
      kind,
      ...(template ? { templateId: template.id } : {}),
      ...(like ? { replaces: like.id } : {}),
      draft: {
        title: from?.title ?? '',
        text: from?.text ?? '',
        when: from?.when ?? (kind === 'task' ? { type: 'schedule', cron: `${now.getMinutes()} ${now.getHours()} * * *` } : { type: 'input_event', event: 'item.saved' }),
        permission: 'manual',
        ...(kind === 'task' ? { model } : {}),
        access: DEFAULT_ACCESS,
        notify: DEFAULT_NOTIFY,
        projectId: like?.projectId ?? projectId,
      },
    });
    setNewRuleOpen(true);
  };
  /** A task for this project, from its side column or its "Rules and tasks". */
  const newProjectTask = (p: ProjectRecord) => startRule('task', { projectId: p.id });
  const archiveProject = (p: ProjectRecord, archived: boolean) => {
    workspace.archiveProject(p.id, archived);
    toasts.show(archived ? 'Project archived' : 'Project unarchived');
    setLog(archived ? `Archived “${p.name}”: it’s under “Archived” now, and out of the sidebar.` : `“${p.name}” is back under “Your projects”.`);
  };
  const pinProject = (p: ProjectRecord, pinned: boolean) => {
    workspace.pinProject(p.id, pinned);
    setLog(pinned ? `Pinned “${p.name}”: it shows in the sidebar.` : `Unpinned “${p.name}”.`);
  };
  /** What a scroll session's search sends besides the query: where to look, and the model that runs it. */
  const scrollOptions = (includeOutside = feedOutside) => ({ includeOutside, model, effort });
  /** A new scroll session: saved as a chat of kind 'scroll' (in a project, or not), opened, and its search started. */
  const startScroll = (text: string, projectId: string | null) => {
    const id = workspace.createChat(titleFrom(text), projectId, 'scroll');
    setActive(id);
    feed.search(text, scrollOptions(), id);
    return id;
  };
  /**
   * "Scroll through these" under a chat's answer (A-013 F8): a new scroll session in the chat's project,
   * seeded by the backend with the cards of the one answer the button is under (fromResponseId), shown under that
   * answer's question. An answer the backend gave no id is not known to it: then the chat's answers together.
   */
  const scrollFromChat = (prompt: string, responseId?: string) => {
    const chatId = chat.chatId;
    const from = chatId ? workspace.snapshot?.chats.find((c) => c.id === chatId) : undefined;
    if (!chatId || !from) return;
    const id = workspace.createChat(titleFrom(prompt), from.projectId, 'scroll');
    setActive(id);
    feed.search(prompt, scrollOptions(false), id, chatId, responseId);
    setLog(responseId ? `Started a scroll session from that answer’s cards, in “${from.title}”.` : `Started a scroll session from “${from.title}”: its answers’ cards.`);
  };
  // Boards (A-010): the Boards page lists them; one opens on its canvas. Its name and project are in the workspace, what's on it in BOARDS.
  const [boardsQuery, setBoardsQuery] = useState<BoardsQuery>(DEFAULT_BOARDS_QUERY);
  // Read on the Boards page and on the New page, whose cards are the latest boards.
  const { docs: boardDocs, reload: reloadBoards } = useBoardDocs(BOARDS, active === 'boards' || ((active === null || active === 'new') && mode === 'ask'));
  const openBoard = useBoard(BOARDS, activeSession?.kind === 'board' ? activeSession.id : null);
  // A save of the open board to the server that failed (VITE_BOARDS_URL), in the server's words; said once, as it happens.
  const boardSaveError = openBoard.saveError;
  useEffect(() => {
    if (boardSaveError) toasts.show(`This board isn’t saved to the server: ${boardSaveError}`, 'info');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once a failure
  }, [boardSaveError]);
  const newBoard = (projectId: string | null) => {
    const id = workspace.createChat('Untitled board', projectId, 'board');
    setActive(id);
    setLog('A new board. Pick a tool on the left, or paste a link.');
    return id;
  };
  const duplicateBoard = (id: string) => {
    const b = workspace.snapshot?.chats.find((c) => c.id === id);
    if (!b) return;
    const copy = workspace.createChat(`${b.title} (copy)`, b.projectId, 'board');
    void BOARDS.copy?.(id, copy).then(reloadBoards);
    toasts.show('Board duplicated');
  };
  /** A prompt sent from a project's page: a new chat, or a new scroll session, filed under it (and in the sidebar, if it's pinned). */
  const startInProject = (p: ProjectRecord, text: string) => {
    if (projectMode === 'scroll') {
      startScroll(text, p.id);
      setLog(`Started a scroll session in “${p.name}”: “${text}”.`);
      return;
    }
    const id = workspace.createChat(titleFrom(text), p.id);
    chat.open(id); // a new chat starts empty, with the browser closed
    browser.setOpen(false);
    setProject(p.id); // its follow-ups stay in the project
    setActive(id);
    chat.send(text, { projectId: p.id, model, effort, permission });
    setTab('answer');
    setLog(`Started a chat in “${p.name}”: “${text}”.`);
  };
  const openSession = (id: string) => {
    const s = workspace.snapshot?.chats.find((c) => c.id === id);
    if (!s) return;
    setActive(id);
    if (s.kind === 'board') {
      setLog(`Opened the board “${s.title}”.`);
      return;
    }
    if (s.kind === 'scroll') {
      // As the backend kept it; with nothing kept (or no backend), its search runs again.
      void feed.open(id).then((had) => {
        if (had) setLog(`Opened the scroll session “${s.title}” as it was left.`);
        else {
          feed.search(s.title, scrollOptions(), id);
          setLog(`Opened the scroll session “${s.title}” (its search runs again).`);
        }
      });
      return;
    }
    browser.setOpen(false);
    setProject(s.projectId); // follow-ups stay in its project
    setTab('answer');
    void kept.openChat(id);
    setLog(`Opened “${s.title}”, with its turns as they were kept.`);
  };
  /** Where a context line came from, as its "Why it's here" menu names it. */
  const describeEvidence = (e: ContextEvidence): string => {
    if (e.kind === 'chat' || e.kind === 'session') {
      const s = workspace.snapshot?.chats.find((c) => c.id === e.id);
      const what = e.kind === 'chat' ? 'Chat' : 'Scroll session';
      // The person's own words, kept as they said them (A-013 F17).
      if (e.verbatim) return s ? `Your words, in: ${s.title}` : 'Your words, in a deleted chat';
      return s ? `${what}: ${s.title}` : `${what} (deleted)`;
    }
    if (e.kind === 'item') return 'A saved post';
    if (e.kind === 'feedback') return 'Your feedback';
    return `From ${e.integration}`;
  };
  const openEvidence = (e: ContextEvidence) => {
    if ((e.kind === 'chat' || e.kind === 'session') && workspace.snapshot?.chats.some((c) => c.id === e.id)) openSession(e.id);
    else setLog(`Opened where the line came from (${e.kind}); its page comes later.`);
  };
  /** A sidebar row: a chat or scroll session opens, a project shows. */
  const selectInSidebar = (id: string) => {
    if (workspace.snapshot?.chats.some((c) => c.id === id)) openSession(id);
    else setActive(id);
  };
  /** A sidebar page (New, Projects, Rules…) as its nav row opens it; Search opens the search over what's showing. */
  const goTo = (id: string) => {
    if (id === 'search') {
      openSearch();
      return;
    }
    setActive(id);
    if (id === 'rules') setOpenRuleId(null); // back to the list
    if (id === 'projects') {
      setProjectsQuery(DEFAULT_PROJECTS_QUERY);
      setSetup(null); // back to the list
    }
    if (id === 'plugins') {
      setPluginViews([{ kind: 'home' }]);
      setPluginQuery(DEFAULT_PLUGINS_QUERY);
    }
    if (id === 'new') {
      chat.reset(); // back to the ask screen
      setProject(null); // a new chat isn't in the project of the one before
      setTab('answer');
    }
  };
  const goToRef = useRef(goTo);
  goToRef.current = goTo;

  // The account menu (from the sidebar's account row) and Settings.
  const accountAnchor = useRef<HTMLButtonElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Settings › Usage on the backend: today's spend on answers and searches against the day's cap, read as Settings opens.
  const [usageValues, setUsageValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!settingsOpen || !USAGE_TODAY) return;
    let live = true;
    const money = (n: number) => `$${n.toFixed(2)}`;
    USAGE_TODAY().then(
      (t) => live && setUsageValues({ answers: `${money(t.usd)} of ${money(t.capUsd)} today${t.reached ? ' (the day’s limit is reached)' : ''}` }),
      () => live && setUsageValues({ answers: 'Could not be read just now' }),
    );
    return () => {
      live = false;
    };
  }, [settingsOpen]);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('account');
  const [fullName] = useStoredText('fullName');
  useTheme();
  const openSettings = (section: SettingsSectionId) => {
    setMenuFor(null);
    setSettingsSection(section);
    setSettingsOpen(true);
  };
  const chooseInAccount = (choice: AccountChoice) => {
    const sections: Partial<Record<AccountChoice, SettingsSectionId>> = {
      settings: 'account',
      shortcuts: 'shortcuts',
      usage: 'usage',
      data: 'privacy',
      upgrade: 'billing',
      agent: 'agent',
      apps: 'apps',
    };
    const section = sections[choice];
    if (section) openSettings(section);
    else if (choice === 'log-out') toasts.show('Signing in comes with accounts, so there’s nothing to log out of yet.');
    else toasts.show('That page isn’t written yet.');
  };
  const openSettingsRef = useRef(openSettings);
  openSettingsRef.current = openSettings;
  // ⌘, opens Settings and ⌘/ its keyboard shortcuts, from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      if (e.key === ',' || e.key === '/') {
        e.preventDefault();
        openSettingsRef.current(e.key === ',' ? 'account' : 'shortcuts');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  /** A new chat (not in a project) that starts with `text`, as the New page's prompt box starts one. */
  const startChat = (text: string) => {
    const id = workspace.createChat(titleFrom(text), null);
    chat.open(id);
    browser.setOpen(false);
    setProject(null);
    setActive(id);
    chat.send(text, { projectId: null, model, effort, permission });
    setTab('answer');
  };
  /** A chat or scroll session moved into a project, or out of one. */
  const moveSession = (id: string, projectId: string | null) => {
    workspace.moveChat(id, projectId);
    const name = projectId ? workspace.snapshot?.projects.find((p) => p.id === projectId)?.name : null;
    toasts.show(name ? `Moved to “${name}”` : 'Moved out of its project');
  };

  // The search (⌘K): a dialog over whatever's showing.
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTab, setSearchTab] = useState<SearchKind | 'all'>('all');
  function openSearch() {
    setSearchQuery('');
    setSearchTab('all');
    setSearchOpen(true);
  }
  // A chat's or scroll session's name being changed, or it being deleted (kept while the dialog fades out).
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteSessionId, setDeleteSessionId] = useState<string | null>(null);
  const [deleteSessionOpen, setDeleteSessionOpen] = useState(false);
  const renaming = workspace.snapshot?.chats.find((c) => c.id === renameId);
  const deletingSession = workspace.snapshot?.chats.find((c) => c.id === deleteSessionId);

  // What the search looks in: chats' kept turns are loaded each time it opens.
  const chatIds = useMemo(() => (workspace.snapshot?.chats ?? []).filter((c) => !c.kind).map((c) => c.id), [workspace.snapshot]);
  // With a backend search, it looks in their text itself (search/remote.ts).
  const chatTexts = useChatTexts(MESSAGES, chatIds, searchOpen && !SEARCH);
  const searchEntries = useMemo(() => {
    const names = new Map((workspace.snapshot?.projects ?? []).map((p) => [p.id, p.name]));
    return [
      ...sessionEntries(workspace.snapshot, chatTexts),
      ...projectEntries(workspace.snapshot),
      ...ruleEntries(rules.rules, (id) => names.get(id)),
      ...contextLineEntries(context.snapshot, (id) => names.get(id)),
    ];
  }, [workspace.snapshot, chatTexts, rules.rules, context.snapshot]);
  const searchFound = useMemo(() => [...searchEntries, ...SEARCH_PAGES, ...SEARCH_ACTIONS], [searchEntries]);
  const searchHits = useSearchHits({ entries: searchFound, query: searchQuery, tab: searchTab, remote: SEARCH });
  const searchIcon = (e: SearchEntry): ReactNode => {
    if (e.kind === 'page') {
      const Icon = NAV.find((n) => n.id === e.id)?.icon ?? SearchIcon;
      return <Icon />;
    }
    if (e.kind === 'action')
      return e.id === 'new-scroll' ? (
        <FeedIcon />
      ) : e.id === 'new-board' ? (
        <BoardsIcon />
      ) : e.id === 'new-project' ? (
        <ProjectsIcon />
      ) : e.id === 'new-task' ? (
        <RulesIcon />
      ) : (
        <NewIcon />
      );
    return e.kind === 'chat' ? (
      <ChatModeGlyph />
    ) : e.kind === 'scroll' ? (
      <FeedIcon />
    ) : e.kind === 'board' ? (
      <BoardsIcon />
    ) : e.kind === 'project' ? (
      <ProjectsIcon />
    ) : e.kind === 'context' ? (
      <ContextIcon />
    ) : (
      <RulesIcon />
    );
  };
  const searchRow = (e: SearchEntry, extra: Partial<SearchRowData> = {}): SearchRowData => ({
    key: `${e.kind}:${e.id}`,
    icon: searchIcon(e),
    title: e.title,
    ...(e.context ? { context: e.context } : {}),
    hasMenu: HAS_MENU.has(e.kind),
    ...extra,
  });
  const searchGroups = useMemo((): SearchGroupData[] => {
    const q = searchQuery.trim();
    if (!q) {
      return searchSuggestions(searchEntries, {
        tab: searchTab,
        active: [
          ...(activeSession ? [{ kind: (activeSession.kind ?? 'chat') as SearchKind, id: activeSession.id, note: chat.busy ? 'Answering' : 'Open' }] : []),
          ...(openProject ? [{ kind: 'project' as const, id: openProject.id, note: 'Open' }] : []),
          ...(openRuleId ? [{ kind: 'rule' as const, id: openRuleId, note: 'Open' }] : []),
        ],
        actions: searchTab === 'all' ? SESSION_ACTIONS : SEARCH_ACTIONS,
        // Under one kind's tab, more of it: most of what's there, newest first.
        recents: searchTab === 'all' ? 5 : 20,
      }).map((g) => ({
        id: g.id,
        title: g.title,
        rows: g.entries.map((e) => {
          const meta = e.note ?? sinceLabel(e.updatedAt);
          return searchRow(e, meta ? { meta } : {});
        }),
      }));
    }
    const hits = searchHits.map((h) =>
      searchRow(h.entry, {
        ...(h.titleMatch ? { titleMatch: h.titleMatch } : {}),
        ...(h.snippet ? { snippet: h.snippet } : {}),
        ...(sinceLabel(h.entry.updatedAt) ? { meta: sinceLabel(h.entry.updatedAt) } : {}),
      }),
    );
    // Always a way to start a session with what's typed.
    const starts: SearchRowData[] = [
      ...(searchTab === 'all' || searchTab === 'chat' ? [{ key: 'compose:chat', icon: <NewIcon />, title: `New chat: “${q}”` }] : []),
      ...(searchTab === 'all' || searchTab === 'scroll' ? [{ key: 'compose:scroll', icon: <FeedIcon />, title: `New scroll session: “${q}”` }] : []),
    ];
    return [
      { id: 'found', rows: hits },
      { id: 'start', title: 'Actions', rows: starts },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, searchTab, searchEntries, searchHits, activeSession, openProject, openRuleId, chat.busy]);
  /** A row chosen in the search: it opens, as it would from anywhere else. */
  const chooseInSearch = (key: string) => {
    const at = key.indexOf(':');
    const kind = key.slice(0, at);
    const id = key.slice(at + 1);
    const q = searchQuery.trim();
    setSearchOpen(false);
    if (kind === 'chat' || kind === 'scroll' || kind === 'board') openSession(id);
    else if (kind === 'project') showProject(id);
    else if (kind === 'rule') {
      setActive('rules');
      setOpenRuleId(id);
    } else if (kind === 'page' || kind === 'context') goTo(kind === 'context' ? 'context' : id);
    else if (kind === 'compose') {
      if (id === 'scroll') startScroll(q, null);
      else startChat(q);
      setLog(`Started a ${id === 'scroll' ? 'scroll session' : 'chat'} from the search: “${q}”.`);
    } else if (id === 'new-chat' || id === 'new-scroll') {
      goTo('new');
      setNewMode(id === 'new-scroll' ? 'scroll' : 'chat');
    } else if (id === 'new-project') newProject();
    else if (id === 'new-board') newBoard(null);
    else if (id === 'new-task') startRule('task');
  };
  /** Tab in the search: what's typed starts a chat; with nothing typed, the New page. */
  const composeFromSearch = () => {
    const q = searchQuery.trim();
    setSearchOpen(false);
    if (q) startChat(q);
    else goTo('new');
  };

  /**
   * A thing's "…" menu, the same wherever its "…" is: its sidebar row, or its
   * row in the search. `leave` runs first for what opens something else (a
   * page, a dialog), so the search can close.
   */
  const itemMenu = (kind: SearchKind, id: string, leave: () => void = () => {}): ReactNode => {
    const snapshot = workspace.snapshot;
    if (kind === 'chat' || kind === 'scroll' || kind === 'board') {
      const c = snapshot?.chats.find((x) => x.id === id);
      if (!c) return null;
      const projects = (snapshot?.projects ?? []).filter((p) => p.archivedAt === null);
      return (
        <>
          <MenuItem
            label="Open"
            onSelect={() => {
              leave();
              openSession(id);
            }}
          />
          <MenuItem
            label="Rename…"
            onSelect={() => {
              leave();
              setRenameId(id);
              setRenameOpen(true);
            }}
          />
          <MenuSubmenu id="move" label="Move to project" width={200}>
            {projects.map((p) => (
              <MenuOption key={p.id} title={p.name} checked={c.projectId === p.id} onSelect={() => moveSession(id, p.id)} />
            ))}
            {projects.length > 0 && <MenuDivider />}
            <MenuOption title="No project" checked={c.projectId === null} onSelect={() => moveSession(id, null)} />
          </MenuSubmenu>
          <MenuDivider />
          <MenuItem
            label="Delete…"
            danger
            onSelect={() => {
              leave();
              setDeleteSessionId(id);
              setDeleteSessionOpen(true);
            }}
          />
        </>
      );
    }
    if (kind === 'project') {
      const p = snapshot?.projects.find((x) => x.id === id);
      if (!p) return null;
      const archived = p.archivedAt !== null;
      return (
        <>
          <MenuItem
            label="Open"
            onSelect={() => {
              leave();
              showProject(id);
            }}
          />
          {!archived && <MenuItem label={p.pinned ? 'Unpin' : 'Pin'} onSelect={() => pinProject(p, !p.pinned)} />}
          <MenuItem
            label="Edit details…"
            onSelect={() => {
              leave();
              setEditProjectId(id);
              setEditProjectOpen(true);
            }}
          />
          <MenuDivider />
          <MenuItem label={archived ? 'Unarchive' : 'Archive'} onSelect={() => archiveProject(p, !archived)} />
          <MenuItem
            label="Delete…"
            danger
            onSelect={() => {
              leave();
              setDeleteProjectId(id);
              setDeleteProjectOpen(true);
            }}
          />
        </>
      );
    }
    if (kind === 'rule') {
      const rule = rules.rules.find((x) => x.id === id);
      if (!rule) return null;
      const open = () => {
        leave();
        setActive('rules');
        setOpenRuleId(id);
      };
      return (
        <>
          <MenuItem label="Open" onSelect={open} />
          <MenuItem
            label="Edit…"
            onSelect={() => {
              open();
              setEditAt(undefined);
              setEditorOpen(true);
            }}
          />
          {(rule.status === 'active' || rule.status === 'paused') && (
            <MenuItem
              label={rule.status === 'active' ? 'Pause' : 'Resume'}
              onSelect={() => {
                rules.updateRule(id, { status: rule.status === 'active' ? 'paused' : 'active' });
                toasts.show(rule.status === 'active' ? 'Paused' : 'Resumed');
              }}
            />
          )}
        </>
      );
    }
    return null;
  };
  // A sidebar row's "…": its menu, under the button.
  const sidebarMenuAnchor = useRef<HTMLElement | null>(null);
  const [sidebarMenu, setSidebarMenu] = useState<{ kind: SearchKind; id: string } | null>(null);
  const openSidebarMenu = (id: string, button: HTMLButtonElement) => {
    if (menuFor === id) {
      setMenuFor(null);
      setSidebarMenu(null);
      return;
    }
    const c = workspace.snapshot?.chats.find((x) => x.id === id);
    sidebarMenuAnchor.current = button;
    setMenuFor(id); // keeps the row's "…" showing while its menu is open
    setSidebarMenu({ kind: c ? (c.kind ?? 'chat') : 'project', id });
  };
  const closeSidebarMenu = () => {
    setMenuFor(null);
    setSidebarMenu(null);
  };

  const projectRules = (id: string) => rules.rules.filter((r) => r.projectId === id);
  const projectSide = (p: ProjectRecord): ProjectSideItemData[] => {
    const files = fileCount(contextOf(workspace.snapshot, p.id));
    const count = rulesCountLabel(projectRules(p.id));
    return [
      { id: 'instructions', label: 'Instructions', icon: 'instructions', action: p.instructions ? 'Edit' : 'Add' },
      {
        id: 'context',
        label: 'Context',
        icon: 'context',
        action: 'Add',
        expanded: contextMenuOpen && panel !== 'context' && panelProjectId === p.id,
        ...(files ? { meta: filesLabel(files) } : {}),
      },
      { id: 'memory', label: 'Memory', icon: 'memory', action: 'View' },
      { id: 'rules', label: 'Rules and tasks', icon: 'rules', action: 'Add', ...(count ? { meta: count } : {}) },
    ];
  };
  /** A side row clicked: its dialog; Context's ways to add while it's empty; a new task while there are none. */
  const openSide = (p: ProjectRecord, id: string, anchor: HTMLElement) => {
    if (id === 'context') {
      if (contextOf(workspace.snapshot, p.id).length) openPanel(p.id, 'context');
      else openContextMenu(p.id, anchor, null);
    } else if (id === 'rules') {
      if (projectRules(p.id).length) openPanel(p.id, 'rules');
      else newProjectTask(p);
    } else if (id === 'instructions' || id === 'memory') openPanel(p.id, id);
  };
  /** A side row's own button: "Add" to context opens its ways to add; "Add" to rules, a new task. */
  const sideAction = (p: ProjectRecord, id: string, anchor: HTMLElement) => {
    if (id === 'context') openContextMenu(p.id, anchor, null);
    else if (id === 'rules') newProjectTask(p);
    else openSide(p, id, anchor);
  };
  const deletingProject = workspace.snapshot?.projects.find((p) => p.id === deleteProjectId);
  const editingProject = workspace.snapshot?.projects.find((p) => p.id === editProjectId);
  useEffect(() => {
    if (!workspace.error) return;
    setLog(`Couldn’t save that: ${workspace.error}`);
    toasts.show(`Couldn’t save that: ${workspace.error}`); // the server's own words (over a cap, say); the change is taken back
  }, [workspace.error]);
  useEffect(() => {
    if (!kept.error) return;
    setLog(`Couldn’t keep or load the chat’s turns: ${kept.error}`);
    toasts.show(`Couldn’t keep this chat: ${kept.error}`); // the server's own words (a chat over its cap, say)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kept.error]);
  const sourceGroups = useMemo(() => chat.turns.map((t) => ({ id: t.id, title: t.prompt, sources: collectSources(t.blocks) })), [chat.turns]);

  // Playground stand-in for the app's shortcuts. Browsers keep ⌘N/Ctrl+N for
  // a new window, so only ⌘K works here; the desktop app can take both.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const item = NAV.find((n) => n.shortcutKey?.toLowerCase() === e.key.toLowerCase());
      if (!item) return;
      e.preventDefault();
      goToRef.current(item.id);
      setLog(`${mod} ${item.shortcutKey} → ${item.label}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mod]);

  // The prompt box with its options, on the ask screen and the self-feed's start screen.
  const composerFor = (box: {
    placeholder?: string;
    onSubmit: (text: string) => void;
    submitIcon?: ReactNode;
    submitLabel?: string;
    /** The Chat · Scroll session toggle, in the prompt box beside "+". */
    toggle?: ReactNode;
    /** A scroll session: the model and permission pickers fold away (a search doesn't read them yet: A-013 F11, docs/12 S-B2). */
    scroll?: boolean;
    /** While an answer is written here: the send button stops it (A-013 F1). */
    onStop?: () => void;
  }) => (
    <>
      <PromptBox
        placeholder={box.placeholder}
        onSubmit={box.onSubmit}
        submitIcon={box.submitIcon}
        submitLabel={box.submitLabel}
        tools={box.toggle}
        maxLength={box.submitLabel === 'Search' ? FEED_QUERY_MAX : CHAT_PROMPT_MAX}
        onStop={box.onStop}
        onAdd={() => setLog('Add files, plugins, and more (the menu comes later).')}
        onDictate={() => setLog('Dictation')}
        onVoiceMode={() => setLog('Voice mode')}
      />
      <PromptOptions
        start={
          <ProjectPicker
            groups={side.projectGroups}
            value={project}
            onChange={setProject}
            onNewProject={newProject}
            onAddFolder={() => setLog('Add folder')}
            onFilter={() => setLog('Filter projects (the menu comes later).')}
          />
        }
        end={
          <>
            <Reveal show={!box.scroll}>
              <ModelPicker models={MODELS} moreModels={MORE_MODELS} value={model} onChange={setModel} efforts={effortsFor(model)} effort={effort} onEffortChange={setEffort} />
              <PermissionPicker modes={PERMISSION_MODES} value={permission} onChange={setPermission} />
            </Reveal>
          </>
        }
      />
    </>
  );

  return (
    <SidebarFrame
      className="pg"
      collapsed={sidebarHidden}
      width={sidebarWidth.width}
      resizing={sidebarWidth.resizing}
      handle={<ResizeHandle panel={sidebarWidth} grow="right" label="Resize the sidebar" />}
      corner={
        <SidebarTopBar
          sidebarOpen={!sidebarHidden}
          onToggleSidebar={() => setSidebarHidden((hidden) => !hidden)}
          onBack={() => {
            if (openRuleId) setOpenRuleId(null);
            else if (active === 'plugins' && pluginViews.length > 1) pluginBack.onBack();
            else setLog('Back');
          }}
          canGoBack
          canGoForward={false}
        />
      }
      sidebar={
        <Sidebar
          top={<SidebarTopBarSpace />}
          footer={
            <SidebarAccount
              name={DEMO ? DEMO.label : fullName.trim() || (DESKTOP ? 'You' : ACCOUNT.name)}
              plan={DEMO ? 'Demo' : DESKTOP ? 'This computer' : ACCOUNT.plan}
              open={menuFor === 'account'}
              onOpen={(button) => {
                accountAnchor.current = button;
                setMenuFor(menuFor === 'account' ? null : 'account');
              }}
            />
          }
        >
          <nav className="pg__nav" aria-label="Main">
            {NAV.map((item) => (
              <SidebarButton
                key={item.id}
                icon={item.icon}
                label={item.label}
                active={active === item.id}
                updated={item.id === 'context' && active !== 'context' && contextUpdates > 0}
                onSelect={() => goTo(item.id)}
                shortcut={item.shortcutKey ? [mod, item.shortcutKey] : undefined}
                action={
                  item.action
                    ? {
                        label: item.action,
                        onClick:
                          item.id === 'projects'
                            ? newProject
                            : item.id === 'rules'
                              ? () => startRule('task')
                              : item.id === 'boards'
                                ? () => newBoard(null)
                                : () => setLog(`"${item.action}" clicked.`),
                      }
                    : undefined
                }
              />
            ))}
          </nav>

          <SidebarSection title="Pinned">
            {/* Dragged into the person's order; a project pinned or unpinned opens in or closes up. */}
            {workspace.snapshot && side.pinned.length === 0 && <SidebarEmpty>No pinned projects</SidebarEmpty>}
            <SidebarProjectList
              projects={side.pinned}
              onReorder={(ids) => {
                workspace.reorderProjects(ids);
                setLog('Moved a pinned project.');
              }}
              activeId={active}
              onSelect={selectInSidebar}
              menuOpenId={menuFor}
              onMore={openSidebarMenu}
              onViewAll={(id) => showProject(id)}
            />
          </SidebarSection>

          <SidebarSection
            title="Recents"
            action={{
              label: 'Filter chats',
              icon: <FilterGlyph />,
              open: menuFor === 'recents-filter',
              onClick: () => {
                setMenuFor(menuFor === 'recents-filter' ? null : 'recents-filter');
                setLog('Filter for Recents (the menu itself comes later).');
              },
            }}
          >
            {workspace.snapshot && side.recents.length === 0 && <SidebarEmpty>No chats yet</SidebarEmpty>}
            <SidebarChatList
              aria-label="Recent chats"
              chats={side.recents}
              activeId={active}
              onSelect={selectInSidebar}
              menuOpenId={menuFor}
              onMore={openSidebarMenu}
              onViewAll={side.recentsMore ? () => setLog('View all chats') : undefined}
            />
          </SidebarSection>
        </Sidebar>
      }
    >
      <main className="pg__main">
        {/* Links in answers open in the in-app browser at the right. */}
        <LinkOpenerProvider value={browser.navigate}>
          {active === 'rules' && openRule && ruleDetail ? (
            <>
              <RuleDetail
                top={
                  <RuleTopBar
                    parent="Rules"
                    onBack={() => setOpenRuleId(null)}
                    title={ruleDetail.title}
                    currentId={ruleDetail.id}
                    siblings={queryRules(rules.rules, { ...DEFAULT_RULES_QUERY, includeCompleted: true }, () => undefined)}
                    onSwitch={setOpenRuleId}
                  />
                }
                rule={ruleDetail}
                runs={runRows}
                runsLoading={ruleRuns.status === 'loading'}
                hasMore={ruleRuns.hasMore}
                loadingMore={ruleRuns.loadingMore}
                onLoadMore={ruleRuns.loadMore}
                error={ruleRuns.error ?? rules.error}
                running={ruleRuns.running}
                onRunNow={() => {
                  ruleRuns.runNow();
                  setLog(RULES_STAND_IN ? `Ran “${ruleDetail.title}” now (here a stand-in run, which ends in a couple of seconds).` : `Running “${ruleDetail.title}” now.`);
                }}
                onChangeWaiting={RULES_STAND_IN ? undefined : () => startRule('rule', { like: openRule })}
                onStart={() => {
                  // Starting it says its preview was shown (A-036 on search-loop).
                  void rules.updateRule(openRule.id, { status: 'active', previewSeen: true }).then((ok) => ok && toasts.show(`“${ruleDetail.title}” started`));
                  setLog(`Started “${ruleDetail.title}” after its preview.`);
                }}
                onToggle={(on) => {
                  rules.updateRule(openRule.id, { status: on ? 'active' : 'paused' });
                  setLog(on ? `Turned “${ruleDetail.title}” on.` : `Paused “${ruleDetail.title}”.`);
                }}
                onEdit={(section) => {
                  setEditAt(section);
                  setEditorOpen(true);
                }}
                onOpenProject={(id) => showProject(id)}
                onOpenRun={(id) => {
                  const row = runRows.find((r) => r.id === id);
                  if (row?.status === 'waiting') {
                    setAskRunId(id);
                    setAskOpen(true);
                    return;
                  }
                  ruleRuns.markSeen(id);
                  setLog(`Open the run of ${row?.at} (what it made opens here later); marked as seen.`);
                }}
                onRemoveAllowed={(id) => {
                  const removed = ruleDetail.allowed.find((a) => a.id === id);
                  rules.removeAllowed(openRule.id, id);
                  setLog(`It will ask before “${removed?.action}” in ${removed?.integration} again.`);
                }}
              />
              <RunRequestDialog
                open={askOpen && askRow?.status === 'waiting'}
                onClose={() => setAskOpen(false)}
                request={askRow?.request ?? null}
                rule={ruleDetail.title}
                when={askRow?.when}
                onAnswer={(answer) => {
                  if (!askRunId) return;
                  ruleRuns.answer(askRunId, answer);
                  setAskOpen(false);
                  const words = { allow_once: 'Allowed it once', always: 'Always allowed it', deny: 'Didn’t allow it' }[answer];
                  setLog(`${words}: ${askRow?.request?.action} in ${askRow?.request?.integration}.`);
                }}
              />
              {ruleDraft && (
                <RuleEditor
                  open={editorOpen}
                  onClose={() => setEditorOpen(false)}
                  kindLabel={ruleDetail.kindLabel}
                  initial={ruleDraft}
                  focus={editAt}
                  permissions={RULE_PERMISSIONS}
                  models={openRule.kind === 'task' ? MODELS : undefined}
                  moreModels={MORE_MODELS}
                  autoNote={AUTO_NOTE}
                  triggers={RULES_TRIGGERS}
                  connectors={ruleDetail.connectors}
                  projects={workspace.snapshot?.projects ?? []}
                  onOpenProject={(id) => {
                    setEditorOpen(false);
                    showProject(id);
                  }}
                  onSave={(draft) => {
                    const { permission, ...rest } = draftChanges(ruleDraft, draft);
                    rules.updateRule(openRule.id, { ...rest, ...(permission ? { permission: permission as RulePermission } : {}) });
                    setEditorOpen(false);
                    setLog(`Saved the changes to “${draft.title}”.`);
                  }}
                />
              )}
            </>
          ) : active === 'rules' ? (
            <RulesScreen
              // Templates only when there are some (none on the backend yet: A-013 F36).
              tabs={rules.templates.length > 0 ? RULES_TABS : RULES_TABS.filter((t) => t.id !== 'templates')}
              value={rulesTab}
              onChange={setRulesTab}
              actions={
                <RulesActions
                  search={{
                    label: rulesTab === 'yours' ? 'Search rules and tasks' : 'Search templates',
                    value: rulesQuery.search,
                    onChange: (search) => setQuery({ search }),
                  }}
                  // Filter and sort are for your own; on Templates they fold away (A-013 F74).
                  menus={[
                          {
                            id: 'filter',
                            hidden: rulesTab !== 'yours',
                            label: 'Filter rules and tasks',
                            icon: <FilterToolGlyph />,
                            active: isFiltered(rulesQuery),
                            keepOpen: true,
                            groups: [
                              { id: 'kind', title: 'Type', value: rulesQuery.kind, onChange: (kind) => setQuery({ kind: kind as RulesQuery['kind'] }), options: RULES_KINDS },
                              {
                                id: 'source',
                                title: 'Source',
                                value: rulesQuery.source,
                                onChange: (source) => setQuery({ source: source as RulesQuery['source'] }),
                                options: RULES_SOURCES,
                              },
                              {
                                id: 'status',
                                title: 'Status',
                                value: rulesQuery.status,
                                onChange: (status) => setQuery({ status: status as RulesQuery['status'] }),
                                options: RULES_STATUSES,
                              },
                            ],
                          },
                          {
                            id: 'sort',
                            hidden: rulesTab !== 'yours',
                            label: 'Sort rules and tasks',
                            icon: <SortToolGlyph />,
                            width: 170,
                            groups: [{ id: 'sort', value: rulesQuery.sort, onChange: (sort) => setQuery({ sort: sort as RulesQuery['sort'] }), options: RULES_SORTS }],
                            toggles: [
                              { id: 'completed', label: 'Include completed', checked: rulesQuery.includeCompleted, onChange: (includeCompleted) => setQuery({ includeCompleted }) },
                            ],
                          },
                        ]}
                  // Without tasks (on the backend, A-013 F33) the button makes a rule; templates are offered when there are some.
                  newLabel={RULES_TASKS ? 'New task' : 'New rule'}
                  newChoices={[
                    ...(RULES_TASKS
                      ? [{ id: 'task', label: 'Scheduled task', description: 'A prompt that runs on a schedule or when something happens', onSelect: () => startRule('task') }]
                      : []),
                    { id: 'rule', label: 'Rule', description: 'When something happens, send or file what matches', onSelect: () => startRule('rule') },
                    ...(rules.templates.length > 0 ? [{ id: 'template', label: 'From a template', onSelect: () => setRulesTab('templates') }] : []),
                  ]}
                  onNew={!RULES_TASKS && rules.templates.length === 0 ? () => startRule('rule') : undefined}
                />
              }
            >
              {rules.status === 'failed' ? (
                <p className="sd-rules__note" role="alert">
                  Couldn’t load your rules: {rules.error}
                </p>
              ) : rules.status === 'loading' ? null : rulesTab === 'yours' ? (
                <RuleGrid
                  rules={ruleCards}
                  empty={
                    rules.rules.length > 0 ? (
                      <>
                        Nothing matches.{' '}
                        <button type="button" className="sd-rules__clear" onClick={() => setRulesQuery((q) => ({ ...DEFAULT_RULES_QUERY, sort: q.sort }))}>
                          Clear the search and filters
                        </button>
                      </>
                    ) : undefined
                  }
                  onOpen={(id) => setOpenRuleId(id)}
                />
              ) : (
                <TemplateGrid
                  templates={templateCards}
                  empty={rulesQuery.search ? 'No templates match.' : undefined}
                  onUse={(id) => {
                    const template = rules.templates.find((t) => t.id === id);
                    if (template) startRule(template.kind, { template });
                  }}
                />
              )}
            </RulesScreen>
          ) : active === 'plugins' ? (
            <>
              {pluginView.kind === 'home' ? (
                (() => {
                  const yours = matchPlugins(installedPlugins(plugins.plugins));
                  const toAdd = matchPlugins(availablePlugins(plugins.plugins, justAdded));
                  const shelves = plugins.catalog.sections.map((section) => ({ section, list: matchPlugins(sectionPlugins(section, plugins.plugins)) }));
                  const featured = queryCategories(featuredCategories(plugins.catalog), pluginQuery.search);
                  const searching = isPluginsQueryActive(pluginQuery);
                  const empty =
                    yours.length === 0 &&
                    toAdd.length === 0 &&
                    shelves.every((x) => x.list.length === 0) &&
                    (pluginQuery.kind !== 'all' || pluginQuery.trust.size > 0 || featured.length === 0);
                  return (
                    <PluginsPage title="Plugins" more={pluginsMore} toolbar={pluginToolbar()}>
                      {plugins.status === 'failed' ? (
                        <p className="sd-plugins__note" role="alert">
                          Couldn’t load the plugins: {plugins.error}
                        </p>
                      ) : (
                        plugins.status === 'ready' &&
                        (empty ? (
                          nothingMatches
                        ) : (
                          <>
                            {yours.length > 0 &&
                              (() => {
                                const shown = shownRows(yours.length, YOUR_PLUGINS_LINES);
                                const openYours = () => openPluginView({ kind: 'yours' });
                                return (
                                  <PluginSection title="Your plugins" onShowAll={shown < yours.length ? openYours : undefined}>
                                    <PluginList
                                      label="Your plugins"
                                      more={
                                        shown < yours.length
                                          ? { text: moreLine(yours.slice(shown).map((p) => p.name)), label: 'Show all your plugins', onOpen: openYours }
                                          : undefined
                                      }
                                    >
                                      {yours.slice(0, shown).map(pluginRow)}
                                    </PluginList>
                                  </PluginSection>
                                );
                              })()}
                            {toAdd.length > 0 && (
                              <PluginSection title="Add plugins">
                                <PluginList label="Plugins to add" columns={2}>
                                  {toAdd.map(pluginCard)}
                                </PluginList>
                              </PluginSection>
                            )}
                            {/* Stashed until there are enough plugins for them; shown here only in the playground. */}
                            <p className="pg-stash">Stashed for later: the dynamic and static categories, for when there are enough plugins.</p>
                            {shelves.map(({ section, list }) => (
                              <PluginShelf
                                key={section.id}
                                title={section.title}
                                plugins={list.map(toPluginCard)}
                                onShowAll={() => openPluginView({ kind: 'section', id: section.id })}
                                onInstall={installPlugin}
                                onOpen={openPlugin}
                              />
                            ))}
                            {!(searching && (pluginQuery.kind !== 'all' || pluginQuery.trust.size > 0)) && (
                              <PluginCategories
                                categories={featured}
                                onShowAll={plugins.catalog.categories.length > plugins.catalog.featured.length ? () => openPluginView({ kind: 'categories' }) : undefined}
                                onOpen={(id) => openPluginView({ kind: 'category', id })}
                              />
                            )}
                          </>
                        ))
                      )}
                    </PluginsPage>
                  );
                })()
              ) : pluginView.kind === 'categories' ? (
                (() => {
                  const groups = categoryGroups(plugins.catalog).map((g) => ({ ...g, categories: queryCategories(g.categories, pluginQuery.search) }));
                  return (
                    <PluginsPage key="categories" title="Categories" back={pluginBack} toolbar={pluginToolbar({ plugins: false, placeholder: 'Search categories' })}>
                      {groups.every((g) => g.categories.length === 0) ? (
                        nothingMatches
                      ) : (
                        <CategoryCatalog groups={groups} onOpen={(id) => openPluginView({ kind: 'category', id })} />
                      )}
                    </PluginsPage>
                  );
                })()
              ) : pluginView.kind === 'yours' ? (
                (() => {
                  const yours = matchPlugins(installedPlugins(plugins.plugins));
                  return (
                    <PluginsPage key="yours" title="Your plugins" back={pluginBack} toolbar={pluginToolbar()}>
                      {yours.length === 0 ? (
                        nothingMatches
                      ) : (
                        <div className="sd-plugin-section">
                          <PluginList label="Your plugins">{yours.map(pluginRow)}</PluginList>
                        </div>
                      )}
                    </PluginsPage>
                  );
                })()
              ) : pluginView.kind === 'plugin' ? (
                (() => {
                  const record = openedPlugin;
                  const detail = pluginPage.detail;
                  const page = record && detail?.id === record.id ? toPluginPage(record, detail, plugins.catalog) : null;
                  const related = record ? relatedPlugins(record, plugins.plugins) : [];
                  return (
                    <PluginsPage
                      key={`plugin:${pluginView.id}`}
                      title={record?.name ?? 'Plugin'}
                      back={pluginBack}
                      header={
                        page ? (
                          <PluginHeader
                            plugin={page.card}
                            tagline={page.tagline}
                            onAdd={() => installPlugin(page.card.id)}
                            onSetEnabled={(on) => record && setPluginEnabled(record, on)}
                            onUninstall={() => {
                              setUninstallId(page.card.id);
                              setUninstallOpen(true);
                            }}
                          />
                        ) : (
                          <span />
                        )
                      }
                    >
                      {!record ? (
                        <p className="sd-plugins__note">That plugin isn’t listed any more.</p>
                      ) : pluginPage.status === 'failed' && !page ? (
                        <p className="sd-plugins__note" role="alert">
                          Couldn’t load {record.name}: {pluginPage.error}{' '}
                          <button type="button" className="sd-plugins__clear" onClick={pluginPage.reload}>
                            Try again
                          </button>
                        </p>
                      ) : (
                        page && (
                          <PluginDetail
                            page={page}
                            onOpenCategory={(id) => openPluginView({ kind: 'category', id })}
                            connection={{
                              busy: pluginPage.busy,
                              onConnect: () => {
                                pluginPage.connect();
                                setLog(`Connecting ${record.name} (here a stand-in: nothing is signed in to).`);
                              },
                              onDisconnect: () => {
                                pluginPage.disconnect();
                                setLog(`Disconnected ${record.name}: it stays added; what it brought in stays in your history.`);
                              },
                              onImport: (files) => {
                                imports.send(record.id, files);
                                setLog(
                                  files.length === 1
                                    ? `Sending “${files[0].name}” to bring in your ${record.name} history.`
                                    : `Sending ${files.length} files, the parts of one export, to bring in your ${record.name} history.`,
                                );
                              },
                              importCards: page.byExport
                                ? toImportCards(imports.jobsFor(record.id), imports.sending[record.id], { costs: showCosts, canAllow: imports.canAllow })
                                : [],
                              onRefreshImports: imports.refresh,
                              ...(page.byExport && EXPORT_GUIDES[record.id] ? { guide: EXPORT_GUIDES[record.id] } : {}),
                              onSetHistory: (enabled) => {
                                pluginPage.setHistory(enabled);
                                setLog(
                                  enabled
                                    ? `Turned your ${record.name} history back on: answers and digests use it again.`
                                    : `Turned off your ${record.name} history: nothing is deleted, and nothing uses it until it’s back on.`,
                                );
                              },
                              allowing,
                              onAllow: () => {
                                setAllowing(true);
                                imports.allow('google').then(
                                  () => {
                                    setAllowing(false);
                                    setLog('Allowed sending video ids to YouTube: its steps run now.');
                                  },
                                  (e: unknown) => {
                                    setAllowing(false);
                                    toasts.show(e instanceof Error ? e.message : 'Couldn’t allow that.');
                                  },
                                );
                              },
                              resuming,
                              onResume: () => {
                                setResuming(true);
                                imports.resume().then(
                                  () => setResuming(false),
                                  (e: unknown) => {
                                    setResuming(false);
                                    toasts.show(e instanceof Error ? e.message : 'Couldn’t pick it up.');
                                  },
                                );
                              },
                            }}
                            permissions={{
                              choices: PERMISSION_CHOICES,
                              intro: PERMISSIONS_INTRO,
                              onSetAction: (id, permission) => pluginPage.setPermissions({ [id]: permission }),
                              onSetGroup: (groupId, permission) => {
                                const group = page.actionGroups.find((g) => g.id === groupId);
                                if (!group) return;
                                // "Always allow" for a heading leaves the actions that always ask as they are: each is overridden on its own.
                                pluginPage.setPermissions(
                                  Object.fromEntries(group.actions.filter((a) => !(permission === 'allow' && a.alwaysAsks)).map((a) => [a.id, permission])),
                                );
                              },
                              onOverride: (actionId) => {
                                setOverrideId(actionId);
                                setOverrideOpen(true);
                              },
                            }}
                            related={
                              related.length > 0 && (
                                <PluginSection title="Related plugins">
                                  <PluginList label="Related plugins" columns={2}>
                                    {related.map(pluginCard)}
                                  </PluginList>
                                </PluginSection>
                              )
                            }
                          />
                        )
                      )}
                    </PluginsPage>
                  );
                })()
              ) : (
                <PluginsPage key={`${pluginView.kind}:${pluginView.id}`} title={pluginViewTitle} back={pluginBack} toolbar={pluginToolbar()}>
                  {pluginViewList.length === 0 ? (
                    <p className="sd-plugins__note">Nothing here yet.</p>
                  ) : pluginsShown.length === 0 ? (
                    nothingMatches
                  ) : (
                    <div className="sd-plugin-section">
                      <PluginList label={pluginViewTitle} columns={2}>
                        {pluginsShown.map(pluginCard)}
                      </PluginList>
                    </div>
                  )}
                </PluginsPage>
              )}
              {pluginView.kind === 'plugin' &&
                (() => {
                  const action = pluginPage.detail?.actionGroups.flatMap((g) => g.actions).find((a) => a.id === overrideId);
                  return (
                    <OverrideDialog
                      open={overrideOpen && !!action}
                      onClose={() => setOverrideOpen(false)}
                      action={action?.label ?? ''}
                      plugin={openedPlugin?.name ?? ''}
                      onConfirm={() => {
                        if (action) {
                          pluginPage.setPermissions({ [action.id]: 'allow' }, [action.id]);
                          setLog(`“${action.label}” now runs without asking. Set it back to Needs approval to be asked again.`);
                        }
                        setOverrideOpen(false);
                      }}
                    />
                  );
                })()}
              <UninstallDialog
                open={uninstallOpen && !!uninstalling}
                onClose={() => setUninstallOpen(false)}
                name={uninstalling?.name ?? ''}
                usedBy={uninstallId ? pluginUsers(uninstallId) : []}
                onUninstall={() => {
                  if (uninstallId) plugins.uninstall(uninstallId);
                  setUninstallOpen(false);
                  setLog(`Uninstalled ${uninstalling?.name}.`);
                  toasts.show(`${uninstalling?.name ?? 'Plugin'} uninstalled`);
                }}
              />
            </>
          ) : active === 'projects' && setup ? (
            (() => {
              const t = PROJECT_TEMPLATES.find((x) => x.id === setup.templateId);
              if (!t) return null;
              return setup.step === 1 || !setup.projectId ? (
                <ProjectSetupName
                  key="name"
                  title={t.setupTitle}
                  question={t.question}
                  hint={t.questionHint}
                  onCancel={() => setSetup(null)}
                  onCreate={(name) => {
                    const projectId = workspace.createProject(name, { description: t.projectDescription, instructions: t.instructions, pinned: true });
                    setSetup({ ...setup, step: 2, projectId });
                    toasts.show(`“${name}” created`);
                    setLog(`Made “${name}” from “${t.title}”, with its instructions (kept in this browser, or sent to VITE_WORKSPACE_URL).`);
                  }}
                />
              ) : (
                <ProjectSetupMaterials
                  key="materials"
                  onViewMemory={() => openPanel(setup.projectId!, 'memory')}
                  onContinue={(files) => {
                    showProject(setup.projectId!);
                    if (files.length)
                      void addFilesTo(
                        setup.projectId!,
                        files.map((f) => f.file),
                      );
                    else setLog('Set up.');
                  }}
                />
              );
            })()
          ) : active === 'boards' ? (
            (() => {
              const projects = workspace.snapshot?.projects ?? [];
              const names = new Map(projects.map((p) => [p.id, p.name]));
              const list = queryBoards(workspace.snapshot, boardDocs, boardsQuery);
              const filters = [
                { id: 'all', label: 'All boards' },
                { id: 'none', label: 'Not in a project' },
                ...projects.filter((p) => p.archivedAt === null).map((p) => ({ id: p.id, label: p.name })),
              ];
              return (
                <ProjectsScreen
                  heading="Boards"
                  actions={
                    <RulesActions
                      search={{ label: 'Search boards', value: boardsQuery.search, onChange: (search) => setBoardsQuery((q) => ({ ...q, search })) }}
                      menus={[
                        {
                          id: 'filter',
                          label: 'Filter boards',
                          icon: <FilterToolGlyph />,
                          width: 200,
                          active: boardsQuery.project !== 'all',
                          groups: [
                            { id: 'project', title: 'Project', value: boardsQuery.project, onChange: (project) => setBoardsQuery((q) => ({ ...q, project })), options: filters },
                          ],
                        },
                        {
                          id: 'sort',
                          label: 'Sort boards',
                          icon: <SortToolGlyph />,
                          width: 160,
                          groups: [
                            { id: 'sort', value: boardsQuery.sort, onChange: (sort) => setBoardsQuery((q) => ({ ...q, sort: sort as BoardsQuery['sort'] })), options: BOARD_SORTS },
                          ],
                        },
                      ]}
                      newLabel="New board"
                      newChoices={[
                        {
                          id: 'empty',
                          label: 'Empty board',
                          description: 'Start with nothing on it.',
                          onSelect: () => newBoard(boardsQuery.project === 'all' || boardsQuery.project === 'none' ? null : boardsQuery.project),
                        },
                        {
                          id: 'scroll',
                          label: 'From a scroll session',
                          description: 'What you found, laid out to work with.',
                          onSelect: () => toasts.show('Boards from a scroll session come with the side browser.'),
                        },
                      ]}
                    />
                  }
                >
                  {!workspace.snapshot ? null : list.length === 0 ? (
                    <p className="sd-projects__note">
                      {boardsQuery.search || boardsQuery.project !== 'all' ? (
                        <>
                          Nothing matches.{' '}
                          <button type="button" className="sd-projects__clear" onClick={() => setBoardsQuery((q) => ({ ...q, search: '', project: 'all' }))}>
                            Show all boards
                          </button>
                        </>
                      ) : (
                        'No boards yet. A board is somewhere to lay out what inspires you and tie it together. Start one with “New board”.'
                      )}
                    </p>
                  ) : (
                    <ul className="sd-board-grid" aria-label="Boards">
                      {list.map(({ board: b, doc, editedAt }) => (
                        <BoardCard
                          key={b.id}
                          board={{ id: b.id, name: b.title, project: b.projectId ? names.get(b.projectId) : undefined, date: relativeDay(new Date(editedAt)), dateTime: editedAt }}
                          doc={doc}
                          onOpen={() => openSession(b.id)}
                          onRename={() => {
                            setRenameId(b.id);
                            setRenameOpen(true);
                          }}
                          onDuplicate={() => duplicateBoard(b.id)}
                          onDelete={() => {
                            setDeleteSessionId(b.id);
                            setDeleteSessionOpen(true);
                          }}
                        />
                      ))}
                    </ul>
                  )}
                </ProjectsScreen>
              );
            })()
          ) : active === 'projects' ? (
            (() => {
              const list = queryProjects(workspace.snapshot, projectsQuery);
              const chats = workspace.snapshot?.chats ?? [];
              return (
                <ProjectsScreen
                  actions={
                    <RulesActions
                      search={{ label: 'Search projects', value: projectsQuery.search, onChange: (search) => setProjectsQuery((q) => ({ ...q, search })) }}
                      menus={[
                        {
                          id: 'sort',
                          label: 'Sort projects',
                          icon: <SortToolGlyph />,
                          width: 160,
                          groups: [
                            {
                              id: 'sort',
                              value: projectsQuery.sort,
                              onChange: (sort) => setProjectsQuery((q) => ({ ...q, sort: sort as ProjectsQuery['sort'] })),
                              options: PROJECT_SORTS,
                            },
                          ],
                        },
                      ]}
                      newLabel="New project"
                      onNew={newProject}
                    />
                  }
                  tabs={
                    hasArchived
                      ? {
                          list: PROJECT_TABS,
                          value: projectsQuery.archived ? 'archived' : 'yours',
                          onChange: (tab) => setProjectsQuery((q) => ({ ...q, archived: tab === 'archived' })),
                        }
                      : undefined
                  }
                  templates={
                    projectsQuery.search || projectsQuery.archived
                      ? undefined
                      : {
                          intro: 'Set up a project for what you’re working toward',
                          list: PROJECT_TEMPLATES,
                          onUse: (id) => setSetup({ templateId: id, step: 1 }),
                        }
                  }
                >
                  {workspace.status === 'failed' && !workspace.snapshot ? (
                    <p className="sd-projects__note" role="alert">
                      Couldn’t load your projects: {workspace.error}
                    </p>
                  ) : !workspace.snapshot ? null : list.length === 0 ? (
                    <p className="sd-projects__note">
                      {projectsQuery.search ? (
                        <>
                          Nothing matches.{' '}
                          <button type="button" className="sd-projects__clear" onClick={() => setProjectsQuery((q) => ({ ...q, search: '' }))}>
                            Clear the search
                          </button>
                        </>
                      ) : projectsQuery.archived ? (
                        'Nothing archived. Archive a project from its “…” menu to put it away without deleting it.'
                      ) : (
                        'No projects yet. Start one with “New project”, or from a template above.'
                      )}
                    </p>
                  ) : (
                    <ProjectGrid>
                      {list.map((p) => {
                        const at = new Date(lastActivity(p, chats));
                        return (
                          <ProjectCard
                            key={p.id}
                            project={{ id: p.id, name: p.name, date: relativeDay(at), dateTime: at.toISOString(), pinned: p.pinned, archived: p.archivedAt !== null }}
                            onOpen={() => showProject(p.id)}
                            onPin={(pinned) => pinProject(p, pinned)}
                            onEdit={() => {
                              setEditProjectId(p.id);
                              setEditProjectOpen(true);
                            }}
                            onArchive={(archived) => archiveProject(p, archived)}
                            onDelete={() => {
                              setDeleteProjectId(p.id);
                              setDeleteProjectOpen(true);
                            }}
                          />
                        );
                      })}
                    </ProjectGrid>
                  )}
                </ProjectsScreen>
              );
            })()
          ) : openProject ? (
            (() => {
              const p = openProject;
              const sessions = searchSessions(sessionsIn(workspace.snapshot, p.id), projectSearch);
              return (
                <ProjectPage
                  projectId={p.id}
                  top={
                    <RuleTopBar
                      parent="Projects"
                      onBack={() => setActive('projects')}
                      title={p.name}
                      currentId={p.id}
                      siblings={queryProjects(workspace.snapshot, DEFAULT_PROJECTS_QUERY).map((x) => ({ id: x.id, title: x.name }))}
                      onSwitch={(id) => showProject(id)}
                      end={
                        <>
                          <ExpandingSearch label={`Search ${p.name}`} value={projectSearch} onChange={setProjectSearch} hintPlacement="below" />
                          <HintButton
                            label={p.pinned ? 'Unpin' : 'Pin'}
                            placement="below"
                            className="sd-rules-actions__tool sd-project-top__pin"
                            aria-pressed={p.pinned}
                            onClick={() => pinProject(p, !p.pinned)}
                          >
                            <PinGlyph filled={p.pinned} />
                          </HintButton>
                        </>
                      }
                    />
                  }
                  name={p.name}
                  description={p.description}
                  onRename={(name) => {
                    workspace.renameProject(p.id, name);
                    setLog(`Renamed to “${name}”.`);
                  }}
                  onDescribe={(description) => {
                    workspace.describeProject(p.id, description);
                    setLog(description ? 'Saved the description.' : 'Took the description away.');
                  }}
                  focusName={nameFocusFor === p.id}
                  composer={
                    <>
                      <PromptBox
                        placeholder={projectMode === 'scroll' ? `Search what you’ve watched and saved, for ${p.name}` : `New chat in ${p.name}`}
                        submitIcon={projectMode === 'scroll' ? <SearchGlyph /> : undefined}
                        submitLabel={projectMode === 'scroll' ? 'Search' : undefined}
                        onSubmit={(text) => startInProject(p, text)}
                        maxLength={projectMode === 'scroll' ? FEED_QUERY_MAX : CHAT_PROMPT_MAX}
                        onAdd={() => setLog('Add files, plugins, and more (the menu comes later).')}
                        onDictate={() => setLog('Dictation')}
                        onVoiceMode={() => setLog('Voice mode')}
                        tools={
                          <ModeToggle label="What the prompt box starts" choices={SESSION_MODES} value={projectMode} onChange={(m) => setProjectMode(m as 'chat' | 'scroll')} />
                        }
                      />
                      <PromptOptions
                        end={
                          <>
                            {/* A scroll session's search doesn't read the model yet (A-013 F11): both fold away for one. */}
                            <Reveal show={projectMode === 'chat'}>
                              <ModelPicker
                                models={MODELS}
                                moreModels={MORE_MODELS}
                                value={model}
                                onChange={setModel}
                                efforts={effortsFor(model)}
                                effort={effort}
                                onEffortChange={setEffort}
                              />
                              <PermissionPicker modes={PERMISSION_MODES} value={permission} onChange={setPermission} />
                            </Reveal>
                          </>
                        }
                      />
                    </>
                  }
                  sessions={sessions.map((s) => {
                    const at = new Date(s.updatedAt);
                    return { id: s.id, title: s.title, kind: s.kind ?? 'chat', date: relativeDay(at), dateTime: s.updatedAt };
                  })}
                  onOpenSession={openSession}
                  empty={projectSearch ? 'Nothing in it matches.' : 'Chats and scroll sessions you start here show up here.'}
                  side={projectSide(p)}
                  onSideOpen={(id, anchor) => openSide(p, id, anchor)}
                  onSideAction={(id, anchor) => sideAction(p, id, anchor)}
                />
              );
            })()
          ) : active === 'context' ? (
            <ContextPage
              doc={context}
              store={CONTEXT}
              projects={contextProjects}
              onRemoved={(message, undo) => toasts.show(message, 'done', { label: 'Undo', onSelect: undo })}
              onNotice={(message) => toasts.show(message)}
              describeEvidence={describeEvidence}
              onOpenEvidence={openEvidence}
            />
          ) : active === 'design-system' ? (
            <DesignSystemPage onToast={(message, tone, action) => toasts.show(message, tone, action)} />
          ) : active === 'tracker' ? (
            <TrackerScreen store={TRACKER} platformName={trackerPlatformName} onOpenRules={() => goTo('rules')} notice={TRACKER_NOTICE} />
          ) : active === 'history' ? (
            <SessionHistoryScreen
              sessions={history.sessions}
              loading={history.status === 'loading'}
              empty={history.status === 'failed' ? `Couldn’t load the history: ${history.error}` : undefined}
              digestOf={(session) => history.digestOf(session.id)}
              onFocusSession={(session) => history.requestDigest(session.id)}
              onRetryDigest={(session) => history.requestDigest(session.id, { force: true })}
              pendingFor={(session) => (session.source === 'imported' ? 'No digest is written for this session yet.' : undefined)}
              // Digests on request (search-loop A-042): an imported session's, under the day's quota; one the app measured waits (plan B4).
              askFor={(session) =>
                history.canWrite && session.source !== 'app'
                  ? {
                      onWrite: () => {
                        history.writeDigest(session.id);
                        setLog(`Writing the digest of the session of ${session.startedAt.toLocaleString()}.`);
                      },
                      ...(history.quota ? { left: history.quota.left, limit: history.quota.limit } : {}),
                    }
                  : undefined
              }
              onNearEnd={history.loadMore}
              // A session the app measured is a scroll session of the workspace, under the same id: it opens as it was left.
              // One worked out from an export never was one, so there is nothing to open again.
              onReopen={(session) => {
                // A scroll picked up again after it went still is kept as "<scroll id>_p2" and so on (search-loop A-060).
                const scroll = [session.id, session.id.replace(/_p\d{1,2}$/, '')].find((id) => workspace.snapshot?.chats.some((c) => c.id === id));
                if (scroll) openSession(scroll);
                else setLog(`The session of ${session.startedAt.toLocaleString()} came from an export, so it has no scroll session to reopen. Its items open from the list.`);
              }}
              onOpenItem={(item) => {
                window.open(item.url, '_blank', 'noopener,noreferrer');
                setLog(`Opened ${item.title}`);
              }}
              onOpenChat={(chat) => {
                if (workspace.snapshot?.chats.some((c) => c.id === chat.id)) openSession(chat.id);
                else setLog(`The chat “${chat.title}” is no longer kept.`);
              }}
            />
          ) : activeSession?.kind === 'board' ? (
            (() => {
              const b = activeSession;
              const parent = b.projectId ? workspace.snapshot?.projects.find((p) => p.id === b.projectId) : undefined;
              return openBoard.doc ? (
                <BoardPage
                  board={
                    <BoardCanvas
                      key={b.id}
                      board={openBoard}
                      title={b.title}
                      trail={[
                        { id: 'boards', name: 'Boards', onOpen: () => setActive('boards') },
                        ...(parent ? [{ id: parent.id, name: parent.name, onOpen: () => showProject(parent.id) }] : []),
                      ]}
                      onRename={(title) => {
                        workspace.renameChat(b.id, title);
                        toasts.show('Renamed');
                      }}
                      onOpenLink={(url) => {
                        boardBrowser.newTab(url);
                        setLog(`Opened ${url} in the board's browser`);
                      }}
                      end={<BrowserToggle open={boardBrowser.open} onToggle={boardBrowser.toggle} controls="sd-board-browser" />}
                      onNotice={(message) => toasts.show(message)}
                      agents={BOARD_AGENTS}
                      describeLink={async (url) => {
                        const found = await enrichItem({ id: url, url, title: '' }, true);
                        return { title: found.title || undefined, image: found.image, duration: found.duration };
                      }}
                      renderComposer={(submit) => (
                        <>
                          <PromptBox
                            placeholder="Find media, ask about the board, or ask for a change"
                            onSubmit={(text) => {
                              submit(text, { model, effort });
                              setLog(`Board prompt: “${text}”`);
                            }}
                            onAdd={() => setLog('Add files, plugins, and more (the menu comes later).')}
                            onDictate={() => setLog('Dictation')}
                            onVoiceMode={() => setLog('Voice mode')}
                          />
                          <PromptOptions
                            end={
                              <>
                                <ModelPicker
                                  models={MODELS}
                                  moreModels={MORE_MODELS}
                                  value={model}
                                  onChange={setModel}
                                  efforts={effortsFor(model)}
                                  effort={effort}
                                  onEffortChange={setEffort}
                                />
                                <PermissionPicker modes={PERMISSION_MODES} value={permission} onChange={setPermission} />
                              </>
                            }
                          />
                        </>
                      )}
                    />
                  }
                  aside={
                    <BrowserPanel
                      browser={boardBrowser}
                      id="sd-board-browser"
                      tabbed
                      empty="Pages open here. Type an address, or open a link from the board; drag a tab, or a link in the page, onto the board to add it."
                    />
                  }
                  asideOpen={boardBrowser.open}
                  asideWidth={boardBrowserWidth.width}
                  asideResizing={boardBrowserWidth.resizing}
                  asideHandle={<ResizeHandle panel={boardBrowserWidth} grow="left" label="Resize the browser" controls="sd-board-browser" />}
                />
              ) : openBoard.error ? (
                <p className="sd-projects__note" role="alert">
                  Couldn’t open the board: {openBoard.error}
                </p>
              ) : null;
            })()
          ) : activeSession?.kind === 'scroll' ? (
            <SelfFeedScreen
              search={feed.current}
              hero={<AskHero heading="Find it in what you've already seen." />}
              composer={composerFor({
                placeholder: 'Search what you’ve watched and saved',
                submitIcon: <SearchGlyph />,
                submitLabel: 'Search',
                scroll: true,
                onSubmit: (text) => {
                  feed.search(text, scrollOptions(), activeSession.id);
                  setLog(`Searched: “${text}”`);
                },
              })}
              below={
                <RecentSessions
                  title="Scroll sessions"
                  sessions={scrollSessionsOf(workspace.snapshot?.chats)}
                  onOpen={openSession}
                  onViewAll={() => setLog('View all scroll sessions')}
                />
              }
              onSearch={(query, options) => feed.search(query, options, activeSession.id)}
              includeOutside={feedOutside}
              progressRef={feedProgress}
              options={<Switch checked={autoplay} onChange={setAutoplay} label="Autoplay videos and audio" />}
              onIncludeOutsideChange={(value) => {
                setFeedOutside(value);
                if (feed.current) feed.search(feed.current.query, { ...feed.current.options, includeOutside: value }, activeSession.id);
              }}
              resultsLayout="fill"
              results={
                feedFlow.viewer.items.length > 0 ? (
                  <FeedViewer
                    key={feedFlow.key}
                    {...feedFlow.viewer}
                    onFocusChange={(item) => {
                      feedFlow.viewer.onFocusChange?.(item);
                      trackFocus(item);
                    }}
                    feedback={suggestions.ratings}
                    onFeedback={(item, value) => suggestions.rate(item, value, feed.current?.query)}
                    autoplay={autoplay}
                    onProgress={onFeedProgress}
                  />
                ) : undefined
              }
              askComposer={composerFor({
                placeholder: 'Ask a question about what’s going on',
                onSubmit: (text) => setLog(`Asked about the results: “${text}”`),
              })}
            />
          ) : (
            <HomeScreen
              mode={mode}
              hero={
                <AskHero
                  heading={
                    <BlurSwap as="span" swapKey={newMode}>
                      {newMode === 'scroll' ? 'Find it in what you’ve already seen.' : 'What you want, when you want it.'}
                    </BlurSwap>
                  }
                />
              }
              composer={composerFor({
                placeholder: mode === 'chat' ? 'Ask a follow up' : newMode === 'scroll' ? 'Search what you’ve watched and saved' : undefined,
                ...(mode === 'chat' &&
                  chat.busy &&
                  CAN_STOP && {
                    onStop: () => {
                      chat.stop();
                      setLog('Stopped the answer.');
                    },
                  }),
                ...(mode === 'ask' && {
                  toggle: <ModeToggle label="What the prompt box starts" choices={SESSION_MODES} value={newMode} onChange={(m) => setNewMode(m as 'chat' | 'scroll')} />,
                  ...(newMode === 'scroll' && { scroll: true, submitIcon: <SearchGlyph />, submitLabel: 'Search' }),
                }),
                onSubmit: (text) => {
                  if (mode === 'ask' && newMode === 'scroll') {
                    startScroll(text, project);
                    setLog(`Started a scroll session: “${text}”.`);
                    return;
                  }
                  if (mode === 'ask') {
                    // A new chat: kept with the person's chats (in the picked project, if any), and shown in the sidebar.
                    // (A chat opened with nothing kept in it yet takes the prompt itself.)
                    const id = chat.chatId ?? workspace.createChat(titleFrom(text), project);
                    if (id !== chat.chatId) chat.open(id);
                    setActive(id);
                    browser.setOpen(false); // a new chat starts with the browser closed
                  }
                  chat.send(text, { projectId: project, model, effort, permission });
                  setTab('answer'); // a new prompt shows its answer
                  setLog(`Sent: “${text}”`);
                },
              })}
              below={
                <BlurSwap swapKey={newMode}>
                  {newMode === 'scroll' ? (
                    <RecentSessions
                      title="Scroll sessions"
                      sessions={scrollSessionsOf(workspace.snapshot?.chats)}
                      onOpen={openSession}
                      onViewAll={() => setLog('View all scroll sessions')}
                    />
                  ) : (
                    <RecentSessions
                      title="Recent boards"
                      sessions={recentBoardsOf(workspace.snapshot, boardDocs)}
                      mediaFor={(s) => <BoardPicture doc={boardDocs.get(s.id)} />}
                      onOpen={openSession}
                      onViewAll={() => setActive('boards')}
                    />
                  )}
                </BlurSwap>
              }
              top={<ChatTopBar tabs={CHAT_TABS} value={tab} onChange={setTab} end={<BrowserToggle open={browser.open} onToggle={browser.toggle} controls="sd-browser" />} />}
              aside={<BrowserPanel browser={browser} id="sd-browser" />}
              asideOpen={browser.open}
              asideWidth={browserWidth.width}
              asideResizing={browserWidth.resizing}
              asideHandle={<ResizeHandle panel={browserWidth} grow="left" label="Resize the browser" controls="sd-browser" />}
              thread={
                <ChatPanels
                  value={tab}
                  panels={[
                    {
                      id: 'answer',
                      content: (
                        <ChatThread
                          turns={chat.turns}
                          firstEntranceDelay={HOME_MOVE.duration * 0.45} /* once the heading has faded */
                          onFeedback={(id, value) => {
                            chat.rate(id, value);
                            setLog(value ? `Rated the answer: ${value}.` : 'Took the rating back.');
                          }}
                          onSourcesOpen={() => setTab('sources')}
                          onMore={(id) => setLog(`More for answer ${id} (the menu comes later).`)}
                          reveal={REVEAL}
                          noteActions={{
                            onOpenContext: () => setActive('context'),
                            onUndo: async (note) => {
                              if (!note.lineId) throw new Error('No line to take back.');
                              context.change([{ type: 'line.remove', id: note.lineId }]);
                              setLog(`Took back “${note.text}” from your context.`);
                            },
                            onStartRule: async (rule) => {
                              if (!(await rules.updateRule(rule.id, { status: 'active' }))) throw new Error('Not started.');
                              setLog(`Started “${rule.title}”.`);
                            },
                            onLaterRule: (rule) => setLog(`“${rule.title}” waits on the Rules page.`),
                            // "Allow web search" on an answer's card (A-062): the press is the yes; then the same question is asked again.
                            webAllowed,
                            onAllowWeb: WEB_CONSENT
                              ? async (prompt) => {
                                  await WEB_CONSENT!.allow();
                                  setWebAllowed(true);
                                  setLog('Allowed web search.');
                                  if (prompt.trim())
                                    chat.send(prompt, { projectId: workspace.snapshot?.chats.find((c) => c.id === chat.chatId)?.projectId ?? null, model, effort, permission });
                                }
                              : undefined,
                            // A task the answer offered (A-058): the editor opens with its draft; saving there is the yes.
                            onSetUpOffer: RULES_TASKS
                              ? (offer) => {
                                  setNewRule({
                                    kind: 'task',
                                    draft: {
                                      title: offer.draft.title,
                                      text: offer.draft.text,
                                      when: offer.draft.when,
                                      permission: 'manual',
                                      model,
                                      access: DEFAULT_ACCESS,
                                      notify: DEFAULT_NOTIFY,
                                      projectId: null,
                                      until: offer.draft.until ?? null,
                                    },
                                  });
                                  setNewRuleOpen(true);
                                }
                              : undefined,
                          }}
                          onScroll={(turnId) => {
                            // The answer the button is under, and the question it answered (a turn of the server's own
                            // has no question: then the nearest one asked before it).
                            const at = chat.turns.findIndex((t) => t.id === turnId);
                            const turn = at >= 0 ? chat.turns[at] : undefined;
                            const asked = turn ? [...chat.turns.slice(0, at + 1)].reverse().find((t) => t.prompt.trim()) : undefined;
                            const last = [...chat.turns].reverse().find((t) => t.prompt.trim());
                            scrollFromChat((asked ?? last)?.prompt ?? 'This chat’s finds', turn?.responseId);
                          }}
                        />
                      ),
                    },
                    {
                      id: 'sources',
                      content: <SourcesList groups={sourceGroups} empty={chat.busy ? 'Sources show up here as the answer cites them.' : 'Nothing cited yet.'} />,
                    },
                  ]}
                />
              }
            />
          )}
          <CreateProjectDialog
            open={createProjectOpen}
            onClose={() => setCreateProjectOpen(false)}
            onCreate={({ name, description, files }) => {
              const id = workspace.createProject(name, { description, pinned: true });
              setCreateProjectOpen(false);
              showProject(id);
              toasts.show(`“${name}” created`);
              setLog(`Made “${name}” (kept in this browser, or sent to VITE_WORKSPACE_URL).`);
              if (files.length)
                void addFilesTo(
                  id,
                  files.map((f) => f.file),
                );
            }}
          />
          <DeleteProjectDialog
            open={deleteProjectOpen && !!deletingProject}
            onClose={() => setDeleteProjectOpen(false)}
            name={deletingProject?.name ?? ''}
            sessions={deletingProject ? sessionsIn(workspace.snapshot, deletingProject.id).length : 0}
            rules={deletingProject ? projectRules(deletingProject.id).length : 0}
            memory={deletingProject ? (context.snapshot?.lines ?? []).filter((l) => l.projectId === deletingProject.id).length : 0}
            onDelete={(keepMemory) => {
              if (deletingProject) {
                // Its memory: kept as general lines, or deleted with it.
                const memory = (context.snapshot?.lines ?? []).filter((l) => l.projectId === deletingProject.id);
                context.change(memory.map((l) => (keepMemory ? { type: 'line.project' as const, id: l.id, projectId: null } : { type: 'line.remove' as const, id: l.id })));
                // Its context goes with it, so the files kept for it do too.
                forgetFiles(
                  contextOf(workspace.snapshot, deletingProject.id)
                    .filter((c) => c.kind === 'file')
                    .map((c) => c.id),
                );
                workspace.deleteProject(deletingProject.id, 'keep');
                toasts.show('Project deleted');
                setLog(`Deleted “${deletingProject.name}”; what was in it moved to Recents.`);
              }
              setDeleteProjectOpen(false);
            }}
          />
          <EditProjectDialog
            open={editProjectOpen && !!editingProject}
            onClose={() => setEditProjectOpen(false)}
            name={editingProject?.name ?? ''}
            description={editingProject?.description ?? ''}
            onSave={({ name, description }) => {
              if (editingProject) {
                if (name !== undefined) workspace.renameProject(editingProject.id, name);
                if (description !== undefined) workspace.describeProject(editingProject.id, description);
                if (name !== undefined || description !== undefined) toasts.show('Details saved');
                setLog(name || description !== undefined ? `Saved “${name ?? editingProject.name}”’s details.` : 'Nothing changed.');
              }
              setEditProjectOpen(false);
            }}
          />
          <SearchDialog
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            query={searchQuery}
            onQueryChange={setSearchQuery}
            tabs={SEARCH_TABS}
            tab={searchTab}
            onTabChange={(t) => setSearchTab(t as SearchKind | 'all')}
            groups={searchGroups}
            onChoose={chooseInSearch}
            renderMenu={(key) => {
              const at = key.indexOf(':');
              return itemMenu(key.slice(0, at) as SearchKind, key.slice(at + 1), () => setSearchOpen(false));
            }}
            onCompose={composeFromSearch}
            empty={searchQuery.trim() ? `Nothing matches “${searchQuery.trim()}”.` : 'Nothing here yet.'}
          />
          <AccountMenu
            open={menuFor === 'account'}
            onClose={() => setMenuFor((m) => (m === 'account' ? null : m))}
            anchorRef={accountAnchor}
            email={ACCOUNT.email}
            width={sidebarWidth.width - 17.6}
            onChoose={chooseInAccount}
          />
          <SettingsDialog
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            section={settingsSection}
            onSection={setSettingsSection}
            onAction={(action) => {
              setSettingsOpen(false);
              if (action === 'delete-history') setDeleteOpen(true);
              else goTo(action === 'open-plugins' ? 'plugins' : action === 'open-design-system' ? 'design-system' : 'context');
            }}
            waiting={HISTORY_DELETE ? undefined : NO_DELETE_BY_DATE}
            accounts={{
              demos: DESKTOP ? [] : DEMO_ACCOUNTS.map(({ id, label, blurb }) => ({ id, label, blurb })),
              current: DEMO?.id ?? null,
              onSwitch: (id) => switchAccount(id ?? OWN_ACCOUNT),
              onReset: resetDemo,
              backend: ON_BACKEND,
            }}
            values={usageValues}
          />
          <Menu open={sidebarMenu !== null} onClose={closeSidebarMenu} anchorRef={sidebarMenuAnchor} placement="bottom-start" offset={4} width={180} aria-label="Options">
            {sidebarMenu && itemMenu(sidebarMenu.kind, sidebarMenu.id)}
          </Menu>
          {HISTORY_DELETE && (
            <DeleteByDateDialog
              open={deleteOpen}
              onClose={() => setDeleteOpen(false)}
              count={HISTORY_DELETE.count}
              run={HISTORY_DELETE.run}
              onDeleted={(done) => {
                setDeleteOpen(false);
                history.reload();
                toasts.show(done.deleted ? `Deleted ${done.items.toLocaleString()} ${done.items === 1 ? 'item' : 'items'} from your history` : 'Nothing was in those days');
                setLog(
                  `Deleted what was kept from ${done.from} to ${done.to}.${done.olderCopyKept ? ' An older copy of the library set up by hand is still on this computer.' : ''}`,
                );
              }}
            />
          )}
          <RenameDialog
            open={renameOpen && !!renaming}
            onClose={() => setRenameOpen(false)}
            title={renaming?.kind === 'scroll' ? 'Rename scroll session' : renaming?.kind === 'board' ? 'Rename board' : 'Rename chat'}
            value={renaming?.title ?? ''}
            onSave={(title) => {
              if (renaming) {
                workspace.renameChat(renaming.id, title);
                toasts.show('Renamed');
              }
              setRenameOpen(false);
            }}
          />
          <DeleteSessionDialog
            open={deleteSessionOpen && !!deletingSession}
            onClose={() => setDeleteSessionOpen(false)}
            title={deletingSession?.title ?? ''}
            kind={deletingSession?.kind ?? 'chat'}
            onDelete={() => {
              if (deletingSession) {
                const { id, kind } = deletingSession;
                workspace.deleteChat(id);
                if (kind === 'board')
                  void BOARDS.remove(id); // what's on it goes with it
                else void MESSAGES.remove([id]); // its kept turns go with it
                if (active === id) {
                  if (!kind) chat.reset();
                  setActive(kind === 'board' ? 'boards' : null);
                }
                if (kind === 'board') reloadBoards();
                toasts.show(kind === 'scroll' ? 'Scroll session deleted' : kind === 'board' ? 'Board deleted' : 'Chat deleted');
              }
              setDeleteSessionOpen(false);
            }}
          />
          <InstructionsDialog
            open={panel === 'instructions' && !!panelProject}
            onClose={() => setPanel(null)}
            projectName={panelProject?.name ?? ''}
            instructions={panelProject?.instructions ?? ''}
            onSave={(instructions) => {
              if (panelProject) {
                workspace.instructProject(panelProject.id, instructions);
                toasts.show(instructions ? 'Instructions saved' : 'Instructions removed');
                setLog(`Saved “${panelProject.name}”’s instructions: every chat in it starts with them.`);
              }
              setPanel(null);
            }}
            onOpenPersonal={() => setLog('Your personal context: what every chat is given (its page comes later).')}
          />
          <ContextDialog
            open={panel === 'context' && !!panelProject}
            onClose={() => {
              setPanel(null);
              setContextMenuOpen(false);
            }}
            entries={contextEntries(contextOf(workspace.snapshot, panelProjectId ?? ''))}
            filesLabel={filesLabel(fileCount(contextOf(workspace.snapshot, panelProjectId ?? '')))}
            used={totalSize(contextOf(workspace.snapshot, panelProjectId ?? '')) / CONTEXT_CAPACITY}
            adding={contextMenuOpen && panel === 'context'}
            onAdd={(anchor, folderId) => panelProjectId && openContextMenu(panelProjectId, anchor, folderId)}
            onRemove={(ids) => {
              if (!panelProjectId) return;
              const items = contextOf(workspace.snapshot, panelProjectId);
              const gone = new Set(withInside(items, ids));
              workspace.removeContext(panelProjectId, ids);
              forgetFiles(items.filter((c) => c.kind === 'file' && gone.has(c.id)).map((c) => c.id));
              toasts.show(ids.length === 1 ? 'Removed from context' : `${ids.length} items removed from context`);
              setLog(`Removed ${ids.length === 1 ? 'an item' : `${ids.length} items`} from the project’s context.`);
            }}
          />
          <ContextAddMenu
            open={contextMenuOpen}
            onClose={() => setContextMenuOpen(false)}
            anchorRef={contextAnchor}
            onFiles={(files) => panelProjectId && void addFilesTo(panelProjectId, files, contextFolder)}
            onAddText={() => setAddTextOpen(true)}
            onLinkFolder={() => setLog('Link local folder: a folder on this computer, kept in step. That comes with the desktop app.')}
          />
          <AddTextDialog
            open={addTextOpen}
            onClose={() => setAddTextOpen(false)}
            onAdd={(title, text) => {
              if (panelProjectId) {
                workspace.addContext(panelProjectId, [textItem(title, text, contextFolder)]);
                toasts.show(`“${title}” added to context`);
                setLog(`Added “${title}” to the project’s context.`);
              }
              setAddTextOpen(false);
            }}
          />
          <MemoryDialog
            open={panel === 'memory' && !!panelProject}
            onClose={() => setPanel(null)}
            useAccountMemory={panelProject?.useAccountMemory ?? true}
            lineCount={panelProjectId ? (context.snapshot?.lines.filter((l) => l.projectId === panelProjectId).length ?? 0) : 0}
            onAccountMemory={(on) => {
              if (!panelProject) return;
              workspace.setAccountMemory(panelProject.id, on);
              setLog(on ? `“${panelProject.name}” shares memory with your chats outside projects.` : `“${panelProject.name}” keeps its memory to itself.`);
            }}
            onViewAccountMemory={() => {
              setPanel(null);
              setActive('context');
            }}
          >
            {panelProjectId && (
              <ContextLinesView
                doc={context}
                scope={{ kind: 'project', id: panelProjectId }}
                seenAt={context.snapshot?.seenAt ?? null}
                projects={contextProjects}
                onRemoved={(message, undo) => toasts.show(message, 'done', { label: 'Undo', onSelect: undo })}
                describeEvidence={describeEvidence}
                onOpenEvidence={(e) => {
                  setPanel(null);
                  openEvidence(e);
                }}
              />
            )}
          </MemoryDialog>
          <ScheduledDialog
            open={panel === 'rules' && !!panelProject}
            onClose={() => setPanel(null)}
            items={panelProject ? projectRules(panelProject.id).map(scheduledItem) : []}
            onOpen={(ruleId) => {
              setPanel(null);
              setActive('rules');
              setOpenRuleId(ruleId);
            }}
            onAdd={() => {
              setPanel(null);
              if (panelProject) newProjectTask(panelProject);
            }}
          />
          {newRule && (
            <RuleEditor
              open={newRuleOpen}
              onClose={() => setNewRuleOpen(false)}
              mode="create"
              kindLabel={newRule.kind === 'task' ? 'Scheduled task' : 'Rule'}
              initial={newRule.draft}
              onSetUpInChat={() => {
                setNewRuleOpen(false);
                chat.reset();
                setTab('answer');
                setActive('new');
                setLog(`Describe the ${newRule.kind === 'task' ? 'task' : 'rule'} you want in a chat, and it’s set up from there (comes later).`);
              }}
              permissions={RULE_PERMISSIONS}
              models={newRule.kind === 'task' ? MODELS : undefined}
              moreModels={MORE_MODELS}
              autoNote={AUTO_NOTE}
              triggers={RULES_TRIGGERS}
              connectors={[]}
              projects={(workspace.snapshot?.projects ?? []).filter((p) => p.archivedAt === null)}
              onOpenProject={(id) => {
                setNewRuleOpen(false);
                showProject(id);
              }}
              onSave={(draft) => {
                const id = newRuleId();
                const { kind, replaces } = newRule;
                void rules
                  .createRule({
                    id,
                    kind,
                    title: draft.title,
                    text: draft.text,
                    when: draft.when,
                    permission: draft.permission as RulePermission,
                    ...(kind === 'task' && draft.model ? { model: draft.model } : {}),
                    ...(kind === 'task' && draft.until && draft.when.type !== 'once' ? { until: draft.until } : {}),
                    access: draft.access,
                    notify: draft.notify,
                    projectId: draft.projectId,
                    ...(newRule.templateId ? { templateId: newRule.templateId } : {}),
                  })
                  .then((made) => {
                    // Said once it's kept; a refusal says why, in the backend's words.
                    if ('error' in made) {
                      toasts.show(`Couldn’t make “${draft.title}”: ${made.error}`, 'info');
                      setLog(`The rule wasn’t made: ${made.error}`);
                      return;
                    }
                    const waits = made.rule.status === 'on_hold';
                    // Made in place of a waiting one: its page shows the new one.
                    if (replaces) setOpenRuleId(made.rule.id);
                    toasts.show(`“${made.rule.title}” created`, 'done', waits ? { label: 'See its preview', onSelect: () => setOpenRuleId(made.rule.id) } : undefined);
                    setLog(
                      kind === 'task'
                        ? `Made the task “${made.rule.title}”: it’s active (${describeTrigger(draft.when)}).`
                        : waits
                          ? `Made the rule “${made.rule.title}”: it starts once you’ve seen a preview of its first run.`
                          : `Made the rule “${made.rule.title}”.`,
                    );
                  });
                setNewRuleOpen(false);
              }}
            />
          )}
          <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
        </LinkOpenerProvider>
        <p className="pg__log" aria-live="polite">
          {log}
        </p>
      </main>
    </SidebarFrame>
  );
}

applyStoredTheme();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <StartGate>
        <Playground />
      </StartGate>
    </MotionConfig>
  </StrictMode>,
);
