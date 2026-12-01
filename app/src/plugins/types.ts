/*
 * Plugins: what the app reads from (social media: the platforms whose
 * history it takes in) and what it acts through (integrations: calendar,
 * email, notes). A draft: plugins are not in the data contract yet
 * (README, "Plugins").
 */

/** Social media is read from; an integration is acted through (and may be read for context). */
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
};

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
};
