/*
 * The personal context (A-009): what every chat knows about the person,
 * under fixed sections, kept line by line. The AI's lines and the person's
 * are kept apart; the person's are never changed by the AI. Code renders it
 * as one Markdown document for agents (render.ts).
 *
 * These are the app's side of the contract entries in
 * docs/03-data-contract.md (› Personal context). Times are ISO 8601
 * strings, so a snapshot is plain JSON, the same on this device and on the
 * wire.
 */

/** The fixed sections, in order (sections.ts says what each is for). */
export type ContextSectionKey = 'about' | 'working_toward' | 'right_now' | 'interests' | 'preferences' | 'user_input';
/** The sections made of lines: every one but User input, which is the person's own Markdown. */
export type LineSectionKey = Exclude<ContextSectionKey, 'user_input'>;

/** Where a fact about the person comes from (03 › Provenance). */
export type Provenance = 'stated' | 'inferred' | 'agent';

/**
 * Why a line says what it says. `verbatim`: the line is the person's own
 * words from there (the backend keeps a line someone said in a chat that
 * way, and counts it as theirs: search-loop A-031). Kept as it came.
 */
export type ContextEvidence = (
  | { kind: 'item'; id: string }
  | { kind: 'chat'; id: string; turnId?: string }
  | { kind: 'session'; id: string }
  | { kind: 'feedback'; id: string }
  | { kind: 'integration'; integration: string; ref: string }
) & { verbatim?: boolean };

type LineBase = {
  id: string;
  section: LineSectionKey;
  /** One statement, as inline Markdown (bold, italics, code, links); at most MAX_LINE_LENGTH characters. */
  text: string;
  /** Sort key within its section (a fractional index). */
  position: string;
  /** The project it's about; null for a general line (A-009 › Project memory). */
  projectId: string | null;
  goalId?: string | null;
  themeId?: string | null;
  /** For a Right now line: after this, it isn't rendered. */
  expiresAt?: string | null;
  evidence: ContextEvidence[];
  /** Raised by each change; a proposal names the version it was based on. */
  version: number;
  createdAt: string;
  updatedAt: string;
};

/** A line the AI wrote (`ctx_`): kept, never regenerated, and changed only by validated proposals. */
export type AiLine = LineBase & {
  author: 'ai';
  provenance: Provenance;
  /** 0–1, for an inferred line. */
  confidence?: number;
  writtenBy: 'chat' | 'task' | 'mcp';
  promptVersion?: string;
  aiRunId?: string;
};

/** A line the person wrote, edited or confirmed (`ctu_`): never changed by the AI. */
export type UserLine = LineBase & {
  author: 'person';
  provenance: 'stated';
  /** The AI line it took the place of, when the person edited or confirmed one. */
  replaces?: string | null;
};

export type ContextLine = AiLine | UserLine;

/** The User input section: the person's own Markdown, whole. */
export type UserInput = { markdown: string; version: number; updatedAt: string | null };

/** Something that must never appear in what the AI writes into the context. */
export type NeverMentionEntry = { id: string; text: string; createdAt: string };

/** A change the AI wanted to make to one of the person's lines: the person accepts or dismisses it. */
export type ContextSuggestion = {
  id: string;
  lineId: string;
  op: 'update' | 'remove';
  /** The new text, for an update. */
  text?: string;
  evidence: ContextEvidence[];
  by: 'chat' | 'task' | 'mcp';
  at: string;
};

/** How long the change history and the daily backups of the context are kept (the person's choice). */
export type ContextSettings = {
  history: {
    on: boolean;
    /** Days to keep changes; null until deleted. */
    keepDays: number | null;
    /** The most changes kept; null for no limit. */
    maxEntries: number | null;
  };
  backups: {
    /** Days to keep daily backups; 0 for none. */
    keepDays: number;
  };
};

export type ContextSnapshot = {
  lines: ContextLine[];
  userInput: UserInput;
  neverMention: NeverMentionEntry[];
  suggestions: ContextSuggestion[];
  settings: ContextSettings;
  /** When the person last looked at the context page: what's newer shows as updates. */
  seenAt: string | null;
};

/** Who made a change. */
export type ContextActor = 'person' | 'chat' | 'task' | 'mcp';

/** One change in the history (A-009 › History). */
export type ContextHistoryEntry = {
  id: string;
  op: 'add' | 'update' | 'remove' | 'move' | 'input' | 'never.add' | 'never.remove';
  lineId?: string;
  section?: ContextSectionKey;
  before?: string;
  after?: string;
  by: ContextActor;
  at: string;
};

/** A backup of the context: daily, or taken just before a restore (`label`). */
export type ContextBackup = { id: string; at: string; lines: number; label?: string };

/** What the person can do (each kept or refused whole, in a ContextChange). Ids and positions are made by the app. */
export type ContextChangeBody =
  /** A new line of theirs. */
  | { type: 'line.add'; line: { id: string; section: LineSectionKey; text: string; position: string; projectId: string | null } }
  /** New text: an AI line becomes theirs (`newId`), keeping its evidence; one of theirs just changes. */
  | { type: 'line.edit'; id: string; text: string; newId: string }
  /** An inferred line, confirmed as true: it becomes theirs, unchanged. */
  | { type: 'line.confirm'; id: string; newId: string }
  /** A new place in its section (or another section). */
  | { type: 'line.move'; id: string; position: string; section?: LineSectionKey }
  /** About a project, or general (null). */
  | { type: 'line.project'; id: string; projectId: string | null }
  | { type: 'line.remove'; id: string }
  /** A removed line put back exactly as it was (undo). */
  | { type: 'line.restore'; line: ContextLine }
  | { type: 'input.set'; markdown: string }
  | { type: 'never.add'; entry: { id: string; text: string } }
  | { type: 'never.remove'; id: string }
  /** The AI's suggestion for one of their lines, taken: the line changes (or goes) as suggested. */
  | { type: 'suggestion.accept'; id: string }
  | { type: 'suggestion.dismiss'; id: string }
  | { type: 'settings.set'; settings: ContextSettings }
  /** Erases the change history kept so far (offered when history is turned off). */
  | { type: 'history.clear' }
  /** They looked at the page: updates since now count from here. */
  | { type: 'seen' };

/** Changes made together (an editor's save): all kept, or none. `changeId` makes sending it twice harmless. */
export type ContextChange = { changeId: string; at: string; changes: ContextChangeBody[] };

/** What the AI sends (A-009 › How lines change). Validated in code before anything is kept (propose.ts). */
export type ContextProposal =
  | {
      op: 'add';
      section: LineSectionKey;
      text: string;
      provenance: Provenance;
      confidence?: number;
      evidence: ContextEvidence[];
      expiresAt?: string | null;
      projectId?: string | null;
      goalId?: string | null;
      themeId?: string | null;
    }
  | { op: 'update'; lineId: string; baseVersion: number; text: string; evidence: ContextEvidence[] }
  | { op: 'remove'; lineId: string; baseVersion: number };

export type ContextStore = {
  load: () => Promise<ContextSnapshot>;
  /** Keeps a change; answers with the snapshot after it, or nothing. Throws with the reason if refused. */
  apply: (change: ContextChange) => Promise<ContextSnapshot | undefined>;
  /** The snapshot again when it changes elsewhere (a chat wrote a line); returns how to stop. */
  subscribe?: (onChange: (snapshot: ContextSnapshot) => void) => () => void;
  /** The change history, newest first. */
  history: (options?: { limit?: number; before?: string }) => Promise<{ entries: ContextHistoryEntry[]; next?: string }>;
  backups: () => Promise<ContextBackup[]>;
  /** Puts a backup back, as changes (so it shows in the history); answers with the snapshot after it. */
  restore: (backupId: string) => Promise<ContextSnapshot>;
};
