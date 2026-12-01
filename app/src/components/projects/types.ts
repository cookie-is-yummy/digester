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

/** A row of the side column: what it is, its button ("Edit", "Add", "View") and, under it, what it holds. */
export type ProjectSideItemData = {
  id: string;
  label: string;
  icon: ProjectSideIcon;
  action: string;
  /** A line or two under the row: the instructions' start, what's attached. */
  summary?: string;
  /** Things under it that open on their own (the project's rules and tasks). */
  links?: readonly { id: string; label: string }[];
};
