/** What the plugin cards and rows take (plugins/view.ts makes them from records). */

/** A logo from the backend, or the app's own for an id (marks.tsx). */
export type PluginLogoData = { kind: 'url'; url: string; fallback: string } | { kind: 'id'; id: string };

export type PluginCardData = {
  id: string;
  name: string;
  logo: PluginLogoData;
  /** "Social media", "Integration". */
  typeLabel: string;
  /** "By Scroll Digest"; empty if not known. */
  publisher: string;
  description: string;
  verified: boolean;
  /** Comes with the app: it can be turned off, not uninstalled. */
  included: boolean;
  state: 'available' | 'installed' | 'disabled';
};

/** A static category as the page shows it. */
export type CategoryItemData = {
  id: string;
  label: string;
  /** A name from CATEGORY_GLYPHS; an unknown one shows a tag. */
  icon: string;
};

/** A heading of the catalog of categories, with its categories. */
export type CategoryGroupData = {
  id: string;
  title: string;
  categories: CategoryItemData[];
};

/* ── A plugin's own page (plugins/view.ts: toPluginPage) ───────────────── */

export type ActionPermissionId = 'allow' | 'ask' | 'blocked';

/** "Always allow", "Needs approval", "Restricted", with what each means. */
export type PermissionChoiceData = { id: ActionPermissionId; label: string; description: string };

export type PluginActionData = {
  id: string;
  label: string;
  description: string;
  permission: ActionPermissionId;
  /** Deletes things or reaches other people: asks first unless the person overrides it, after two warnings. */
  alwaysAsks: boolean;
};

export type PluginActionGroupData = {
  id: string;
  title: string;
  actions: PluginActionData[];
  /** What every action in it is set to, or null when they differ. */
  permission: ActionPermissionId | null;
};

export type AboutBlockData = { type: 'text'; text: string } | { type: 'list'; items: { lead?: string; text: string }[] };

export type ConnectionStepData = {
  id: string;
  status: 'done' | 'warning' | 'pending';
  title: string;
  text?: string;
  chips?: string[];
  action?: { kind: 'connect' | 'reconnect' | 'disconnect' | 'import'; label: string };
};

/** One stage of an import as its card lists it. */
export type ImportStageData = {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'failed' | 'skipped' | 'interrupted';
  /** At the right: "3 of 6", "12 s", "Skipped: no consent to Anthropic". */
  meta?: string;
  /** How far a counted stage is, 0 to 1, while it runs. */
  progress?: number;
};

/**
 * An import on its plugin's page (imports/view.ts): the file being sent, or
 * the job and its stages. `action`: "Pick up" what a stop cut off, or send
 * the file again.
 */
export type ImportCardData = {
  /** Which import it is (its job's id), when there are several. */
  id?: string;
  status: 'working' | 'done' | 'warning';
  title: string;
  text?: string;
  /** The file being sent, 0 to 1. */
  progress?: number;
  stages: ImportStageData[];
  action?: 'resume' | 'send';
  /** The stages start folded (a finished job): "Show the steps" opens them. */
  folded?: boolean;
  /** Stages that didn't run for want of the person's OK (A-013 F20): why, and the button that gives it. */
  ask?: { text: string; label: string };
  /** Still moving: a button reads the list again now, rather than at the next look. */
  refreshable?: boolean;
};

export type PluginConnectionData = {
  status: 'connected' | 'attention' | 'not_connected';
  /** "Connected", "Needs attention", "Not connected". */
  label: string;
  note?: string;
  /** Shown when its card is opened: label and value pairs. */
  details: { label: string; value: string }[];
  steps: ConnectionStepData[];
};

/** The side column: who made it, what it can reach, how it's signed in to, where it's listed. */
export type PluginFactsData = {
  developer: string;
  verified: boolean;
  access: string[];
  /** "Sign-in required", "You send a file", "None needed". */
  authorization: string;
  categories: CategoryItemData[];
  /** "March 2026". */
  listed?: string;
  links: { label: string; url: string }[];
};

export type PluginPageData = {
  card: PluginCardData;
  tagline: string;
  about: AboutBlockData[];
  facts: PluginFactsData;
  connection: PluginConnectionData;
  /** Comes in by a file the person sends: its export step sends one, and its imports show under it. */
  byExport: boolean;
  /** Has an account to sign in to: an integration, or a source with actions of its own (A-013 F22). Else no Connect, Reconnect or Disconnect. */
  signIn: boolean;
  /** A source from a file: whether what its exports brought in is used (A-013 F21). */
  history?: { enabled: boolean };
  /** An integration's actions; none for social media, which has no Permissions tab. */
  actionGroups: PluginActionGroupData[];
};
