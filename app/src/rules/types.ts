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
 *
 * Permissions, allowed actions, connectors, access and notifications are the
 * app's for now: A-004 asks for each task's confirmed scope, and the Plugins
 * page will say which integrations there are.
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

/**
 * How much it may do without asking (A-004). 'manual': it asks before any
 * action not in `allowed`. 'auto': a separate check approves actions that
 * can be undone; deleting things and sending to other people still ask, and
 * every approved action is logged.
 */
export type RulePermission = 'manual' | 'auto';

/** An action it may take without asking, allowed once by the person ("Always allowed"). */
export type AllowedAction = {
  id: string;
  /** The integration it goes through (an id from the integrations list, until the Plugins page has them). */
  integration: string;
  /** The registered action (docs/06-rules-and-actions.md): "calendar.create_event". */
  action: string;
};

/** What of the person's media it may read. */
export type RuleAccess = {
  /** What they watched and saved. */
  history: boolean;
  /** Results from outside their history (A-003). */
  outside: boolean;
  /** Posts friends sent them: the shared posts only, never the messages. */
  shared: boolean;
};

/** Whether, and how, the person hears that it has run. */
export type RuleNotify = {
  on: boolean;
  push: boolean;
  email: boolean;
};

export const DEFAULT_ACCESS: RuleAccess = { history: true, outside: false, shared: false };
export const DEFAULT_NOTIFY: RuleNotify = { on: false, push: true, email: false };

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
  /**
   * A rule on hold for its YES: what its first run would send, shown before
   * it starts (A-036 on search-loop). Starting it says it was shown
   * (`previewSeen`). A rule waiting from a chat had its preview there.
   */
  preview?: { text: string; seen: boolean };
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
  permission: RulePermission;
  /** The model a task runs on (a processor rule has none). */
  model?: string;
  allowed: AllowedAction[];
  /** The integrations it may use (ids, as `allowed`). */
  connectors: string[];
  access: RuleAccess;
  notify: RuleNotify;
  createdAt: string;
  updatedAt: string;
};

/** What the person can change about a rule from its page. */
export type RuleChange = Partial<
  Pick<RuleRecord, 'title' | 'text' | 'when' | 'status' | 'permission' | 'model' | 'allowed' | 'connectors' | 'access' | 'notify' | 'projectId'>
> & {
  /** Sent with the start of a rule on hold: its preview was shown to the person. */
  previewSeen?: boolean;
};

/**
 * What the person sets when they make a rule or task themselves ("New
 * scheduled task"): the rest (status, origin, runs) is the store's. The id
 * is made by the app, so it shows at once and can be sent again safely.
 */
export type NewRule = Pick<RuleRecord, 'id' | 'kind' | 'title' | 'text' | 'when' | 'permission' | 'access' | 'notify' | 'projectId'> & {
  model?: string;
  /** A task's last day, as 2026-12-31 (search-loop A-058): it's completed after it. */
  until?: string;
  /** The template it was started from. */
  templateId?: string;
};

/** 'waiting': it stopped to ask the person before an action (its `request`). */
/** `unconfirmed`: its send may or may not have gone out, and is never tried again (search-loop, review of 15 Dec). */
export type RuleRunStatus = 'running' | 'waiting' | 'succeeded' | 'failed' | 'unconfirmed';

/** An action a run wants to take that isn't allowed without asking: it waits for the person's answer. */
export type RunRequest = {
  id: string;
  /** As in AllowedAction. */
  integration: string;
  action: string;
  /** What it would do, in a line: "Add “Bring the portfolio” to Friday’s studio visit". */
  detail: string;
};

/** The person's answer: this once, from now on (it joins `allowed`), or no (the run goes on without it). */
export type RequestAnswer = 'allow_once' | 'always' | 'deny';

/**
 * One time it ran: the contract's `rule_runs` row, as the rule's page lists
 * it. What it made (its entries) is opened from here, later.
 */
export type RuleRun = {
  id: string;
  ruleId: string;
  firedAt: string;
  status: RuleRunStatus;
  /** The person has opened it. A rule's `unseen` counts the runs they haven't. */
  seen: boolean;
  /** What it did, in a line: "Added 3 items to Art". */
  summary?: string;
  /** Why it failed. */
  error?: string;
  /** What it's waiting for the person to answer. */
  request?: RunRequest;
};

/** A page of runs, newest first; `next` asks for the page after it. */
export type RunsPage = { runs: RuleRun[]; next?: string };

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

/**
 * Something a rule can act through (an inbox, a calendar, a board) and the
 * actions it offers, as the rule's page names them. Placeholders until the
 * Plugins page says which there are.
 */
export type IntegrationInfo = {
  id: string;
  name: string;
  /** What it lets a rule do, in a line, for the Connectors tab. */
  description?: string;
  actions: readonly { id: string; label: string }[];
};

/** Heard from the store: a rule made or changed elsewhere, or removed. */
export type RulesEvent =
  | { type: 'rule'; rule: RuleRecord }
  | { type: 'rule.removed'; id: string }
  /** A run started, finished, asked something or was opened. */
  | { type: 'run'; run: RuleRun }
  /** The store may have missed events (its connection dropped and came back): load again. */
  | { type: 'resync' };

/** Where rules are kept: this device, or the backend (rules/stores.ts). */
export type RulesStore = {
  listRules: () => Promise<RuleRecord[]>;
  listTemplates: () => Promise<RuleTemplate[]>;
  /** The person opened its entries: none are new now. */
  markSeen: (id: string) => Promise<void>;
  /** Its runs, newest first, a page at a time (`cursor`: a page's `next`). */
  listRuns: (ruleId: string, page?: { cursor?: string; limit?: number }) => Promise<RunsPage>;
  /** The person opened one run. */
  markRunSeen: (ruleId: string, runId: string) => Promise<void>;
  /** Makes one the person set up themselves; answers with the rule as kept. */
  createRule: (rule: NewRule) => Promise<RuleRecord>;
  /** Changes it; answers with the rule as kept. */
  updateRule: (id: string, change: RuleChange) => Promise<RuleRecord>;
  /** Runs it now, outside its schedule; answers with the run as it starts. */
  runNow: (id: string) => Promise<RuleRun>;
  /** Answers what a waiting run asked (its request's id); answers with the run as it goes on. */
  answerRequest: (ruleId: string, runId: string, requestId: string, answer: RequestAnswer) => Promise<RuleRun>;
  /** Takes an action off its "Always allowed": it asks first again. Answers with the rule as kept. */
  removeAllowed: (ruleId: string, allowedId: string) => Promise<RuleRecord>;
  /** Rules changed elsewhere (another device, a run that wrote new entries). Returns a function that stops listening. */
  subscribe?: (onEvent: (event: RulesEvent) => void) => () => void;
};
