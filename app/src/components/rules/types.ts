/*
 * What the Rules page's cards show. Made from the kept records by
 * rules/view.ts; the components don't know where rules are kept.
 */

/**
 * The dot at a card's top right: 'new' (blue) when it has entries the
 * person hasn't opened, 'inactive' (orange) when it isn't running (paused,
 * on hold, turned off) and has
 * nothing new, none when it's running and there's nothing new.
 */
export type RuleFlag = 'new' | 'inactive' | null;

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
