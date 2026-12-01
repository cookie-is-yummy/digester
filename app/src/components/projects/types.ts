/*
 * What the Projects page and a project's own page show, as the components
 * take it. Where projects are kept is src/workspace/; main.tsx (later the
 * app) turns the records into these.
 */

/** A project in the Projects page's grid. */
export type ProjectCardData = {
  id: string;
  name: string;
  /** When it was last worked on, as shown: "just now", "5 days ago", "Nov 24". */
  date: string;
  /** The same, for the <time> element. */
  dateTime: string;
  pinned: boolean;
  /** On the "Archived" tab: no pin, and "Unarchive" in its menu. */
  archived?: boolean;
  /** A small label after the name ("Example project"). */
  badge?: string;
};

/** Which drawing a template card shows. */
export type ProjectTemplateArt = 'trip' | 'cooking' | 'learning';

/** A way to start a project, above the grid. */
export type ProjectTemplateData = {
  id: string;
  title: string;
  description: string;
  art: ProjectTemplateArt;
};

/** A chat or a scroll session in a project's Recents. */
export type ProjectSessionData = {
  id: string;
  title: string;
  kind: 'chat' | 'scroll';
  date: string;
  dateTime: string;
};

/** Which icon a row of the project's side column shows. */
export type ProjectSideIcon = 'instructions' | 'context' | 'memory' | 'rules';

/**
 * A row of the side column: what it is, a small count beside it ("17
 * files", "2 rules"), and its button ("Edit", "Add", "View"). Nothing goes
 * under a row.
 */
export type ProjectSideItemData = {
  id: string;
  label: string;
  icon: ProjectSideIcon;
  action: string;
  /** Smaller, lighter words beside the label: how many files, rules or tasks. */
  meta?: string;
  /** Its button opens a menu; whether that's open now. */
  expanded?: boolean;
};

/** A file, pasted text or folder in a project's context, as the Context dialog lists it. */
export type ContextEntryData = {
  id: string;
  /** The folder it's in; null at the top. */
  parentId: string | null;
  kind: 'file' | 'text' | 'folder';
  /** Without a file's extension: that's its tag. */
  name: string;
  /** "MD", "PDF", "Text"; '' for a folder. */
  tag: string;
  /** "10 kB". */
  size: string;
  /** "Oct 20"; for a folder, "9 items". */
  detail: string;
  /** Its text, when it's kept (pasted text, small text files): shown when it's opened. */
  text?: string;
};

/** Something the project's memory holds: a title, a line about it, all of it. */
export type MemoryNoteData = {
  id: string;
  title: string;
  summary: string;
  body: string;
  /** "Nov 7". */
  updated: string;
};

/** A rule or task in a project, as the "Rules and tasks" dialog lists it. */
export type ScheduledItemData = {
  id: string;
  title: string;
  /** "Weekdays at 2:16 PM", "When you save a reel". */
  when: string;
  /** Runs at set times (a clock), rather than on something happening (a bolt). */
  timed: boolean;
  /** "Active", "Paused". */
  status: string;
  /** Green while it runs, orange paused or on hold, muted otherwise. */
  tone: 'ok' | 'inactive' | 'muted';
};
