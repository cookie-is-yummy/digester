/*
 * The person's rules and scheduled tasks, as the app keeps them: the records
 * the Rules page is drawn from, and the templates it offers.
 *
 * Draft: agent tasks are on the list of contract changes in
 * docs/11-app-mvp.md (A-004) and are not in docs/03-data-contract.md yet.
 * Processor rules are (`rules`, RuleSpec in docs/06-rules-and-actions.md);
 * these records carry what the page shows of either kind, with the trigger
 * in RuleSpec's `when` shape (plus `random`, which A-004 adds). The status
 * goes beyond the contract's RuleStatus (draft, active, paused): see
 * RuleStatus below. They should follow the contract once it's written.
 *
 * Rules are the person's own (core data): changed only by what they do.
 * Times are ISO 8601 strings, so a record is plain JSON, the same in local
 * storage and on the wire.
 */

/**
 * Whether it runs. The contract's RuleStatus has draft, active and paused;
 * the app's adds:
 * - 'on_hold': waiting for the person before it can run (a first preview to
 *   confirm, which is the contract's draft; a connection to sign in to again).
 * - 'turned_off': stopped by the app, not the person (it reached its credit
 *   cap, or failed too many times in a row).
 * - 'completed': a one-off that has run.
 * `statusNote` says why, for the last three.
 */
export type RuleStatus = 'active' | 'paused' | 'on_hold' | 'turned_off' | 'completed';

/** Where it was set up: in a chat (`chatId`), or by the person on the Rules page (a default helper counts as theirs). */
export type RuleSource = 'chat' | 'self';

/**
 * The two kinds of rule (A-004): a processor rule (a RuleSpec: when
 * something happens, get content, do something with it) or an agent task (a
 * prompt run on a schedule or an event, with registered actions only).
 */
export type RuleKind = 'rule' | 'task';

/** Something that happens that a rule can run on. */
export type RuleEvent =
  /** An email arrives in a connected inbox. */
  | 'email.received'
  /** An event in a connected calendar is made, moved or removed. */
  | 'calendar.changed'
  /** Something is shared or saved to the app. */
  | 'item.saved'
  /** A scroll session ends. */
  | 'session.ended';

/** When it runs: RuleSpec's `when`, and `random`. */
export type RuleTrigger =
  /** Once, at this time. */
  | { type: 'once'; at: string }
  /** Cron, in the person's time zone unless one is given. */
  | { type: 'schedule'; cron: string; timezone?: string }
  /** At random times, about this many a week. */
  | { type: 'random'; perWeek: number }
  | { type: 'input_event'; event: RuleEvent }
  /** Before a date the processor found on a saved item (an application deadline), by an ISO 8601 duration: "-P3D". */
  | { type: 'deadline'; offset: string };

/** Who made it. */
export type RuleOrigin = 'user' | 'agent' | 'default' | 'template';

export type RuleRecord = {
  id: string;
  kind: RuleKind;
  title: string;
  /** A task's prompt; a rule's request in the person's words (`original_text`). */
  text: string;
  when: RuleTrigger;
  status: RuleStatus;
  /** Why it's on hold, turned off or done: "Waiting for you to confirm its first email". */
  statusNote?: string;
  source: RuleSource;
  /** The chat it was set up in. */
  chatId?: string;
  /** The project its output is filed under, or null. */
  projectId: string | null;
  /** How many of its outputs (entries) the person hasn't opened yet. */
  unseen: number;
  createdBy: RuleOrigin;
  /** The template it was made from. */
  templateId?: string;
  lastRunAt?: string;
  /** When it runs next, if it runs at set times and is active. */
  nextRunAt?: string;
  createdAt: string;
  updatedAt: string;
};

/** The glyph a template is shown with (components/rules/glyphs.tsx); an unknown one is shown with a plain one. */
export type TemplateIcon =
  | 'sparkle'
  | 'target'
  | 'shuffle'
  | 'mail'
  | 'calendar'
  | 'digest'
  | 'bell'
  | 'trend';

/** A ready-made rule or task to start from. */
export type RuleTemplate = {
  id: string;
  kind: RuleKind;
  title: string;
  /** What it does, for the person. */
  description: string;
  /** What a rule or task made from it starts with. */
  text: string;
  when: RuleTrigger;
  icon: TemplateIcon | string;
};

/** Heard from the store: a rule made or changed elsewhere, or removed. */
export type RulesEvent =
  | { type: 'rule'; rule: RuleRecord }
  | { type: 'rule.removed'; id: string };

/** Where rules are kept: this device, or the backend (rules/stores.ts). */
export type RulesStore = {
  listRules: () => Promise<RuleRecord[]>;
  listTemplates: () => Promise<RuleTemplate[]>;
  /** The person opened its entries: none are new now. */
  markSeen: (id: string) => Promise<void>;
  /** Rules changed elsewhere (another device, a run that wrote new entries). Returns a function that stops listening. */
  subscribe?: (onEvent: (event: RulesEvent) => void) => () => void;
};
