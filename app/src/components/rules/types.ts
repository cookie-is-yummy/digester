/*
 * What the Rules page's cards show. Made from the kept records by
 * rules/view.ts; the components don't know where rules are kept.
 */

/**
 * A dot at a card's top right: 'inactive' (orange) when it's paused or on
 * hold, 'off' (the text's colour) when the app turned it off, 'new' (blue)
 * when it has entries the person hasn't opened. A card shows its state's
 * flag and then 'new', so a stopped rule with new entries shows both.
 */
export type RuleFlag = 'new' | 'inactive' | 'off';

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
  /** Its flags, left to right: its state's (if it isn't running), then 'new'. */
  flags: RuleFlag[];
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
  /** 'waiting': it stopped to ask the person something (`request`). */
  status: 'running' | 'waiting' | 'succeeded' | 'failed' | 'unconfirmed';
  /** Not opened yet: a blue dot. */
  isNew: boolean;
  /** What it did, why it failed, or what it wants to do. */
  line?: string;
  request?: RunRequestData;
};

/** What a waiting run asks to do, named for the person. */
export type RunRequestData = {
  integration: string;
  /** Picks its glyph. */
  integrationId: string;
  action: string;
  /** "Add “Bring the portfolio” to Friday’s studio visit". */
  detail: string;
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
  /** The person can turn it on or off from here (not a one-off that's done, nor one waiting for its YES). */
  canToggle: boolean;
  /** "Run now" is offered: it has started and isn't done. */
  canRun: boolean;
  /** Waiting for its YES: what its first run would send, shown before it starts. */
  preview?: string;
  /** Under the title: "Next run: today at 12:55 PM", "Paused", "Turned off: it reached this month’s credit cap". */
  next: string;
  /** When it runs, in words. */
  repeats: string;
  project?: { id: string; name: string };
  permission: { id: string; name: string; description?: string };
  allowed: AllowedRowData[];
  connectors: ConnectorRowData[];
};
