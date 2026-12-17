import { DEFAULT_CONTEXT_SETTINGS } from '../context/changes';
import { positionAfter } from '../context/positions';
import type { AiLine, ContextEvidence, ContextLine, ContextSnapshot, LineSectionKey, UserLine } from '../context/types';

/*
 * A stand-in personal context for the playground: what a device starts with
 * (createLocalContextStore's seed). Its evidence points at the stand-in
 * chats in mock/workspace.ts. Made up; no real person's data.
 */

/**
 * The helpers a stand-in context is written with: lines by the AI and by the
 * person, each placed after the last in its section. A fresh kit per context,
 * so each starts its sections from the top (the demo accounts use their own).
 */
export function contextKit() {
  const at = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  /** The midnight (UTC) after the day `days` from now: a line kept until that day. */
  const throughDay = (days: number) => {
    const d = new Date(Date.now() + (days + 1) * 86_400_000);
    d.setUTCHours(0, 0, 0, 0);
    return d.toISOString();
  };

  const last = new Map<string, string | null>();
  const place = (section: LineSectionKey) => {
    const p = positionAfter(last.get(section) ?? null);
    last.set(section, p);
    return p;
  };

  const chat = (id: string): ContextEvidence => ({ kind: 'chat', id });

  const ai = (id: string, section: LineSectionKey, text: string, age: number, evidence: ContextEvidence[], more: Partial<AiLine> = {}): AiLine => ({
    id,
    author: 'ai',
    provenance: 'stated',
    writtenBy: 'chat',
    section,
    text,
    position: place(section),
    projectId: null,
    evidence,
    version: 1,
    promptVersion: 'context-writer@1',
    createdAt: at(age),
    updatedAt: at(age),
    ...more,
  });

  const mine = (id: string, section: LineSectionKey, text: string, age: number, more: Partial<UserLine> = {}): UserLine => ({
    id,
    author: 'person',
    provenance: 'stated',
    section,
    text,
    position: place(section),
    projectId: null,
    evidence: [],
    version: 1,
    createdAt: at(age),
    updatedAt: at(age),
    ...more,
  });

  const inferred = (confidence: number): Partial<AiLine> => ({ provenance: 'inferred', confidence });

  return { at, inDays, throughDay, chat, ai, mine, inferred };
}

const { at, inDays, throughDay, chat, ai, mine, inferred } = contextKit();

const lines: ContextLine[] = [
  ai('ctx_about1', 'about', 'Studying maths and physics at university', 20, [chat('r2'), chat('r4')]),
  mine('ctu_about2', 'about', 'Speaks English, and some Portuguese', 15),
  ai('ctx_work1', 'working_toward', 'Doing well in the **linear algebra** midterm', 6, [chat('r2')], inferred(0.8)),
  ai('ctx_work2', 'working_toward', 'Building a small portfolio of 3D scenes', 0.4, [chat('c4'), chat('r3')], inferred(0.6)),
  mine('ctu_work3', 'working_toward', 'Cook at home at least four nights a week', 10),
  ai('ctx_now1', 'right_now', 'Linear algebra midterm in two weeks', 1.5, [chat('r2')], { expiresAt: throughDay(14) }),
  ai('ctx_now2', 'right_now', 'A trip to Lisbon next month: looking for cafés and day trips', 0.2, [chat('t1'), { kind: 'integration', integration: 'google-calendar', ref: 'event:lisbon' }], { expiresAt: inDays(40) }),
  ai('ctx_int1', 'interests', 'Low-poly 3D modelling in Blender, practising', 4, [chat('r3'), chat('c3')], inferred(0.7)),
  ai('ctx_int2', 'interests', 'Physics explainers, mostly to enjoy', 5, [{ kind: 'session', id: 'l2' }], inferred(0.55)),
  ai('ctx_int3', 'interests', 'Quick weeknight recipes, especially pasta', 3, [{ kind: 'session', id: 'k1' }, chat('k2')]),
  ai('ctx_pref1', 'preferences', 'Short, practical answers, with a worked example first', 9, [chat('l1')], inferred(0.75)),
  mine('ctu_pref2', 'preferences', 'Vegetarian on weekdays', 12),
  ai('ctx_pref3', 'preferences', 'Plans go in Google Calendar', 8, [{ kind: 'integration', integration: 'google-calendar', ref: 'calendar:primary' }]),

  // Project memory: lines about one project, read by its chats (A-009).
  ai('ctx_learn1', 'about', 'Solid on vectors, dot products and derivatives; shaky on change of basis', 3, [chat('l1')], { projectId: 'learning' }),
  ai('ctx_learn2', 'working_toward', 'Next: change of basis, with a worked 2×2 example', 3, [chat('l1')], { projectId: 'learning' }),
  ai('ctx_learn3', 'preferences', 'Understands fastest from a picture, then the definition', 9, [chat('l1'), chat('l3')], { projectId: 'learning', ...inferred(0.7) }),
  mine('ctu_learn4', 'preferences', 'Ask me to explain it back in my own words', 8, { projectId: 'learning' }),
  ai('ctx_art1', 'working_toward', 'A low-poly room in Blender; lighting is next', 4, [chat('c3')], { projectId: 'art' }),
  ai('ctx_art2', 'interests', 'Saves more lighting tutorials than modelling ones', 4, [chat('c4')], { projectId: 'art', ...inferred(0.6) }),
  ai('ctx_life1', 'right_now', 'Trying a 20-minute morning walk; it’s stuck most weekdays', 2, [chat('c0')], { projectId: 'life' }),
];

export const CONTEXT_SEED: ContextSnapshot = {
  lines,
  userInput: {
    markdown: 'I’d rather get **one good option** than a list of ten.\n\nWhen I ask for recipes, assume a small kitchen and one pan.',
    version: 1,
    updatedAt: at(16),
  },
  neverMention: [{ id: 'nvm_1', text: 'my old job', createdAt: at(30) }],
  suggestions: [
    { id: 'sug_1', lineId: 'ctu_work3', op: 'update', text: 'Cook at home at least three nights a week', evidence: [chat('k2')], by: 'chat', at: at(0.3) },
  ],
  settings: DEFAULT_CONTEXT_SETTINGS,
  seenAt: at(1),
};
