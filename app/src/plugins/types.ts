/*
 * Plugins: what the app reads from (social media: the platforms whose
 * history it takes in) and what it acts through (integrations: calendar,
 * email, notes). A draft: plugins are not in the data contract yet
 * (README, "Plugins").
 */

/** Social media is read from; an integration is acted through (and may be read for context). */
import type { ImportJob } from '../imports/types';

export type PluginKind = 'social' | 'integration';

/** Not installed; installed and on; installed but turned off (kept connected, not used). */
export type PluginState = 'available' | 'installed' | 'disabled';

export type PluginRecord = {
  id: string;
  name: string;
  kind: PluginKind;
  /** One line: what it does for the person. */
  description: string;
  /** Who made it: "Scroll Digest", "Notion Labs". */
  publisher: string;
  /** Reviewed by us: what it reads, what it can change, and that it keeps to the platform's terms. */
  verified: boolean;
  /** Comes with the app: it can be turned off but not uninstalled. */
  included: boolean;
  state: PluginState;
  /** Its logo, if the backend sends one; otherwise the app's own mark for its id, or a plug. */
  iconUrl?: string;
  installedAt?: string;
  /** The static categories it's listed under, by id. */
  categories: string[];
  /**
   * How it's signed in to, if the list says (its page always does). One that
   * comes in by a file the person sends can't be signed in to or out of, and
   * the backend's can't be turned off (docs/12-app-backend.md › 4).
   */
  authorization?: PluginAuthorization;
};

export type PluginAuthorization = 'sign_in' | 'export' | 'none';

/**
 * A dynamic category ("Most used", "Trending", "New"): plugins the backend
 * picks and orders, most fitting first. The page shows the first few and
 * the rest on its own page.
 */
export type PluginSection = {
  id: string;
  title: string;
  pluginIds: string[];
};

/** A static category ("Calendar & events"): an icon by name, and the group it's listed in on the catalog. */
export type PluginCategory = {
  id: string;
  label: string;
  icon: string;
  group: string;
};

/** A heading on the catalog of categories ("Media", "Tools", "Topics"). */
export type PluginCategoryGroup = {
  id: string;
  title: string;
};

/**
 * What the page is built from besides the plugins themselves: its dynamic
 * sections, and the static categories with the groups they're listed in.
 * `featured` lists the categories shown on the page itself, in order (the
 * rest under "Show all").
 */
export type PluginCatalog = {
  sections: PluginSection[];
  groups: PluginCategoryGroup[];
  categories: PluginCategory[];
  featured: string[];
};

export type PluginsEvent =
  | { type: 'plugin'; plugin: PluginRecord }
  /** A connection changed elsewhere: a sign-in finished in another window, or expired. */
  | { type: 'connection'; id: string; connection: PluginConnection }
  /** An import's job moved: a stage began, counted, ended (imports/types.ts). */
  | { type: 'import'; import: ImportJob }
  | { type: 'resync' };

/** Where plugins are kept: this device (the stand-in ones), or the backend. */
export type PluginsStore = {
  listPlugins(): Promise<PluginRecord[]>;
  /** The sections and categories (it changes rarely: loaded once with the plugins). */
  getCatalog(): Promise<PluginCatalog>;
  install(id: string): Promise<PluginRecord>;
  /** Turns an installed plugin on or off. */
  setEnabled(id: string, enabled: boolean): Promise<PluginRecord>;
  /** Removes it and what it was given (its sign-in); it is listed as available again. */
  uninstall(id: string): Promise<PluginRecord>;
  subscribe?(onEvent: (event: PluginsEvent) => void): () => void;
} & PluginDetailStore;

/*
 * ── A plugin's own page ────────────────────────────────────────────────────
 *
 * What the page shows beyond the record: more about it, how it's connected
 * and, for an integration, the actions it can take and when each may run
 * without asking. Loaded when the page opens.
 */

/** When an action may run: without asking, after the person approves it, or never. */
export type ActionPermission = 'allow' | 'ask' | 'blocked';

/** One thing an integration can do: an action from the registry (docs/06-rules-and-actions.md). */
export type PluginAction = {
  /** The registered action: "calendar.create_event". */
  id: string;
  /** "Create an event". */
  label: string;
  description: string;
  permission: ActionPermission;
  /**
   * Deleting things and sending to other people: in auto mode it still asks
   * (A-004). It is set to "Always allow" only when the person has confirmed
   * that override, twice (A-008, proposed): a permission of 'allow' on it
   * means they did.
   */
  alwaysAsks?: boolean;
};

/** A heading the actions are listed under; each integration has its own ("Read", "Create and change"). */
export type PluginActionGroup = {
  id: string;
  title: string;
  actions: PluginAction[];
};

/** A paragraph, or a list of points (each with an optional bold lead: "Chats — …"). */
export type PluginAboutBlock =
  | { type: 'text'; text: string }
  | { type: 'list'; items: { lead?: string; text: string }[] };

/** What a connection step offers: sign in (again), sign out, send a new export. */
export type ConnectionActionKind = 'connect' | 'reconnect' | 'disconnect' | 'import';

/**
 * One part of being connected, as a card: the account signed in, the
 * export last brought in. Done, needing the person (a sign-in that
 * expired), or not done yet.
 */
export type ConnectionStep = {
  id: string;
  status: 'done' | 'warning' | 'pending';
  title: string;
  text?: string;
  /** Small chips under the text ("Read only"). */
  chips?: string[];
  action?: { kind: ConnectionActionKind; label: string };
};

/**
 * How it's connected. `attention`: it was, but needs the person (a sign-in
 * that expired); `details` are label and value pairs shown when the card is
 * opened ("Signs in with": "Your Google account").
 */
export type PluginConnection = {
  status: 'connected' | 'attention' | 'not_connected';
  /** A line saying what's wrong, when it needs attention. */
  note?: string;
  details: { label: string; value: string }[];
  steps: ConnectionStep[];
};

export type PluginDetail = {
  id: string;
  /** A short line after the maker: "Reads your events and adds the ones you confirm". */
  tagline: string;
  about: PluginAboutBlock[];
  /** What it reads and where it sends data: the "Safety and access" lines. */
  access: string[];
  /** How it's signed in to. */
  authorization: PluginAuthorization;
  listedAt?: string;
  /** "Developer website", "Privacy policy": http(s) only. */
  links: { label: string; url: string }[];
  connection: PluginConnection;
  /**
   * A source that comes in by export: whether what its exports brought in is
   * used. Off, it's kept but left out of answers, digests, themes and rules
   * until turned on again. Apart from the plugin's own on and off, which is
   * its access to the account (signing in, acting on it) (A-013 F21).
   */
  history?: { enabled: boolean };
  /** An integration's actions; a source's own (YouTube's unsubscribe) once it signs in. Social media from a file has none. */
  actionGroups: PluginActionGroup[];
};

/** Starting a sign-in may need the person to go to the platform's page. */
export type ConnectResult = { connection: PluginConnection; signInUrl?: string };

/** The parts of the store a plugin's page uses. */
export type PluginDetailStore = {
  getPlugin(id: string): Promise<PluginDetail>;
  connect(id: string): Promise<ConnectResult>;
  disconnect(id: string): Promise<PluginConnection>;
  /** Uses what a source's exports brought in, or leaves it out until turned on again (A-013 F21). Answers with the page. */
  setHistory(id: string, enabled: boolean): Promise<PluginDetail>;
  /**
   * Sets actions' permissions, by action id; answers with every group as
   * kept. "Always allow" on an action that always asks is refused unless
   * its id is in `confirmed`: the person went through both warnings.
   */
  setPermissions(id: string, changes: Record<string, ActionPermission>, confirmed?: readonly string[]): Promise<PluginActionGroup[]>;
};
