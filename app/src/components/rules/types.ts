/*
 * What the Rules page's cards show. Made from the kept records by
 * rules/view.ts; the components don't know where rules are kept.
 */

/**
 * The dot at a card's top right: 'new' (blue) when it has entries the
 * person hasn't opened; otherwise 'inactive' (orange) when it's paused or on
 * hold, 'off' (the text's colour) when the app turned it off, and none when
 * it's running (or done).
 */
export type RuleFlag = 'new' | 'inactive' | 'off' | null;

export type RuleCardData = {
  id: string;
  title: string;
  /** The task's prompt, or the rule's request: two lines of it show. */
  text: string;
  /** "Active", "Paused", "On hold", "Turned off", "Completed". */
  status: string;
  /** Why it's on hold, turned off or done, shown on hover. */
  statusNote?: string;
  /** When it runs, in words: "Every Sunday at 10:00 AM". */
  when: string;
  /** The project its output is filed under. */
  project?: string;
  flag: RuleFlag;
  /** How many entries are new, for the flag's label. */
  unseen: number;
};

export type TemplateCardData = {
  id: string;
  title: string;
  description: string;
  when: string;
  /** Runs at set times (a clock) rather than when something happens (a bolt). */
  timed: boolean;
  /** Which glyph its tile shows (glyphs.tsx: TEMPLATE_GLYPHS). */
  icon: string;
};

/** A run in the rule page's history. */
export type RunRowData = {
  id: string;
  /** "Yesterday at 8:55 PM". */
  when: string;
  /** In full, for its tooltip: "Nov 29, 2026, 8:55 PM". */
  at: string;
  status: 'running' | 'succeeded' | 'failed';
  /** Not opened yet: a blue dot. */
  isNew: boolean;
  /** What it did, or why it failed. */
  line?: string;
};

/** An action the rule may take without asking, with whose it is. */
export type AllowedRowData = {
  id: string;
  integration: string;
  /** Picks its glyph (glyphs.tsx: INTEGRATION_GLYPHS). */
  integrationId: string;
  action: string;
};

export type ConnectorRowData = {
  id: string;
  name: string;
  description?: string;
};

/** A rule's page, as rules/view.ts makes it from the record. */
export type RuleDetailData = {
  id: string;
  title: string;
  /** "Scheduled task" or "Rule", for the editor's heading. */
  kindLabel: string;
  text: string;
  /** "Active", "Paused"… */
  status: string;
  /** The switch beside it is on. */
  active: boolean;
  /** The person can turn it on or off from here (not a one-off that's done). */
  canToggle: boolean;
  /** Under the title: "Next run: today at 12:55 PM", "Paused", "Turned off: it reached this month’s credit cap". */
  next: string;
  /** When it runs, in words. */
  repeats: string;
  project?: { id: string; name: string };
  permission: { id: string; name: string; description?: string };
  allowed: AllowedRowData[];
  connectors: ConnectorRowData[];
};
