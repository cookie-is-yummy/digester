/*
 * Imports: an export the person sends (a Takeout, an Instagram download),
 * brought in as one job of stages, each with its progress, its cost and its
 * time (search-loop A-038, `GET /app/imports`). A plugin whose history comes
 * from a file shows the last job that brought one of its files in.
 * A draft: imports are not in the data contract (docs/12-app-backend.md › 4).
 */

/**
 * Where a stage is. `interrupted`: the server stopped while it ran (or
 * before it began); "Pick up" runs what's left. `skipped`: it had nothing to
 * do or may not run, and its note says why in a few fixed words.
 */
export type ImportStageStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped' | 'interrupted';

export type ImportStage = {
  /** "upload", "read", "vectors", "switch", then the later ones ("video_info", "themes", …). */
  id: string;
  /** "Reading the export". */
  label: string;
  status: ImportStageStatus;
  /** Progress, where the stage counts what it does. */
  done?: number;
  total?: number;
  estimateUsd?: number;
  costUsd?: number;
  /** How long it took, or has taken so far. */
  seconds?: number;
  /** Why it was skipped or failed: a short fixed phrase ("no consent to Anthropic"). Never a title or a name. */
  note?: string;
};

/**
 * One import. `status` is the import's own: `running`, `done`, or why it
 * wasn't brought in (`refused`, `same`, `too_many`, `too_costly`,
 * `over_budget`, `failed`, `interrupted`, `deleted`). `working` stays true
 * after `done` while the later stages run.
 */
export type ImportJob = {
  id: string;
  at?: string;
  status: string;
  working: boolean;
  /** The plugins whose files it brought in, by id ("youtube", "instagram"). */
  sources: string[];
  stages: ImportStage[];
  costUsd?: number;
  /** New items, once done. */
  newItems?: number;
};

export type ImportsSnapshot = {
  /** Newest first. */
  imports: ImportJob[];
  /** Files received and waiting to be taken in. */
  waiting: number;
};

export type UploadOptions = {
  /** Bytes sent so far, as they go. */
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
  /** The plugin it was sent from. The backend reads the file to tell; the stand-in store goes by this. */
  source?: string;
  /**
   * More files of the same export follow (a Takeout in parts, sent together, A-013 F23). The backend waits for the
   * last part by itself (search-loop `INBOX_PARTS_MINUTES`); the stand-in store starts the job at the last one.
   */
  more?: boolean;
};

/** What an import may send out, once the person allows it (A-013 F20): `google`, video ids to YouTube's own API. */
export type ImportConsent = 'google';

/** Where imports are read and files sent: the backend, or a stand-in that plays a job through on this device. */
export type ImportsStore = {
  list(): Promise<ImportsSnapshot>;
  /** Sends the file; answers once it's received (the job starts a moment later). */
  upload(file: File, options?: UploadOptions): Promise<ImportsSnapshot>;
  /** Runs the stages a stop cut off, on the last import that finished. */
  resume(): Promise<ImportsSnapshot>;
  /**
   * Allows what the stages that were skipped for want of it need, and runs them on the last import
   * (docs/12-app-backend.md › 4, P-B8). Missing where the backend has no way to ask yet.
   */
  consent?(what: ImportConsent): Promise<ImportsSnapshot>;
  /**
   * A job as it moves, if the store hears of it; without it the hook reads the list again while one works.
   * `onResync`: the store may have missed some (its stream dropped and came back).
   */
  subscribe?(onImport: (job: ImportJob) => void, onResync?: () => void): () => void;
};
