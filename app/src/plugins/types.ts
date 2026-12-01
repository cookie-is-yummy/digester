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
};

export type PluginsEvent =
  | { type: 'plugin'; plugin: PluginRecord }
  | { type: 'resync' };

/** Where plugins are kept: this device (the stand-in ones), or the backend. */
export type PluginsStore = {
  listPlugins(): Promise<PluginRecord[]>;
  install(id: string): Promise<PluginRecord>;
  /** Turns an installed plugin on or off. */
  setEnabled(id: string, enabled: boolean): Promise<PluginRecord>;
  /** Removes it and what it was given (its sign-in); it is listed as available again. */
  uninstall(id: string): Promise<PluginRecord>;
  subscribe?(onEvent: (event: PluginsEvent) => void): () => void;
};
