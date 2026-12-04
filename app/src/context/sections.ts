import type { ContextSectionKey, LineSectionKey } from './types';

/*
 * The fixed sections (A-009), defined here and nowhere else: their order,
 * their headings, and what belongs in each. The person can't add, rename or
 * reorder them; adding one is a contract change.
 */

export type ContextSectionDef = {
  key: ContextSectionKey;
  heading: string;
  /** What belongs there, under the heading on the page (and for the AI writing to it). */
  hint: string;
  /** Shown in an empty section. */
  placeholder: string;
};

export const CONTEXT_SECTIONS: readonly ContextSectionDef[] = [
  { key: 'about', heading: 'About me', hint: 'Lasting facts: where you live, what you do or study, languages, who you live with.', placeholder: 'Where you live, what you do…' },
  { key: 'working_toward', heading: 'Working toward', hint: 'Goals and long-running projects.', placeholder: 'A goal, or something you’re building…' },
  { key: 'right_now', heading: 'Right now', hint: 'What matters for a while: a trip next week, exams this month.', placeholder: 'Something coming up…' },
  { key: 'interests', heading: 'Interests', hint: 'What you’re into, and how: pursuing it, practising it, someday, or just enjoying it.', placeholder: 'Something you’re into…' },
  { key: 'preferences', heading: 'Preferences', hint: 'How you like things: diet, budget, how long answers should be, the tools you use.', placeholder: 'How you like things…' },
  { key: 'user_input', heading: 'User input', hint: 'Anything else every chat should know, in your words. Only you write here.', placeholder: 'Write anything, in Markdown…' },
];

export const LINE_SECTIONS = CONTEXT_SECTIONS.filter((s): s is ContextSectionDef & { key: LineSectionKey } => s.key !== 'user_input');

export const sectionDef = (key: ContextSectionKey): ContextSectionDef => CONTEXT_SECTIONS.find((s) => s.key === key) ?? CONTEXT_SECTIONS[0];

export const isLineSection = (key: string): key is LineSectionKey => LINE_SECTIONS.some((s) => s.key === key);
