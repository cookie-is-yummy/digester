import { PLATFORM_NAMES, type PlatformId } from '../components/embed/platforms';
import { nameOf, type BoardReading, type ReadItem } from './reading';

/*
 * The agent that answers questions about a board (A-010, "Prompt": ask). It
 * gets the question and the board's reading (reading.ts), and answers with a
 * short text and the things it's about, by their refs, so the board can
 * point at them. The answer is checked here before it's shown: cites that
 * aren't in the reading are dropped (AGENTS.md rule 6).
 *
 * As a request to the backend:
 *
 *   POST { "question": "…", "reading": { … }, "options": { "model": "…" } }
 *   200  { "text": "…", "cites": ["e3", "e7"] }
 */

export type BoardAnswer = {
  /** Plain text: paragraphs split by blank lines, lines starting "- " as a list. */
  text: string;
  /** What it's about (refs). */
  cites: string[];
};

export type AgentOptions = { model?: string; effort?: string };
export type BoardAsker = (question: string, reading: BoardReading, options?: AgentOptions) => Promise<BoardAnswer>;

const MAX_TEXT = 4000;
const MAX_CITES = 24;

export function toAnswer(input: unknown, reading: BoardReading): BoardAnswer {
  if (!input || typeof input !== 'object') throw new Error('The agent answered with nothing.');
  const o = input as Record<string, unknown>;
  if (typeof o.text !== 'string' || !o.text.trim()) throw new Error('The agent’s answer has no text.');
  const known = new Set(reading.items.map((i) => i.ref));
  const cites = (Array.isArray(o.cites) ? o.cites : []).filter((c): c is string => typeof c === 'string' && known.has(c));
  return { text: o.text.trim().slice(0, MAX_TEXT), cites: [...new Set(cites)].slice(0, MAX_CITES) };
}

export function createHttpAsker({ url, headers }: { url: string; headers?: Record<string, string> }): BoardAsker {
  return async (question, reading, options) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ question, reading, options }) });
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
    return toAnswer(await res.json(), reading);
  };
}

// ——— A stand-in, until the agent is built: answers from the reading with a few rules ———

const STOP = new Set(
  'a an and are as at be by for from has have how i in is it its me my of on or our so that the their them these they this those to was we what when where which who why will with you your vs'.split(
    ' ',
  ),
);
const words = (s: string) =>
  s
    .toLowerCase()
    .match(/[\p{L}\p{N}']+/gu)
    ?.filter((w) => w.length > 2 && !STOP.has(w)) ?? [];

const sourceName = (s: string) => (s === 'web' ? 'web pages' : (PLATFORM_NAMES[s as PlatformId] ?? s));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const quote = (item: ReadItem) => `“${nameOf(item)}”`;
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** Words that come up in more than one of these things. */
function sharedWords(items: readonly ReadItem[]): string[] {
  const counts = new Map<string, number>();
  for (const i of items) for (const w of new Set(words([i.title, i.text, i.name, i.label, i.excerpt].filter(Boolean).join(' ')))) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([w]) => w);
}

function tieLines(reading: BoardReading, refs: ReadonlySet<string>): string[] {
  const by = new Map(reading.items.map((i) => [i.ref, i]));
  return reading.ties
    .filter((t) => refs.has(t.from) && refs.has(t.to))
    .slice(0, 6)
    .map((t) => `- ${quote(by.get(t.from)!)} ${t.arrow === 'end' ? '→' : t.arrow === 'start' ? '←' : '—'} ${quote(by.get(t.to)!)}${t.label ? `: ${t.label}` : ''}`);
}

function sources(items: readonly ReadItem[]): string {
  const counts = new Map<string, number>();
  for (const i of items) if (i.kind === 'media' && i.source) counts.set(i.source, (counts.get(i.source) ?? 0) + 1);
  return list([...counts].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${n} from ${sourceName(s)}`));
}

/** About the things it was asked from (the selection): what they are, how they're tied, what they share. */
function aboutFocus(reading: BoardReading): BoardAnswer {
  const focus = new Set(reading.focus);
  const items = reading.items.filter((i) => focus.has(i.ref));
  const media = items.filter((i) => i.kind === 'media');
  const parts = [
    `You picked ${plural(items.length, 'thing')}${media.length ? `, ${media.length === items.length ? 'all media' : `${media.length} of them media`} (${sources(media)})` : ''}.`,
  ];
  const ties = tieLines(reading, focus);
  if (ties.length) parts.push(`You’ve tied them like this:\n${ties.join('\n')}`);
  else {
    // Tied elsewhere: what each is tied to beyond the selection.
    const out = reading.ties.filter((t) => focus.has(t.from) !== focus.has(t.to));
    if (out.length) parts.push(`They aren’t tied to each other, but ${plural(out.length, 'tie')} lead${out.length === 1 ? 's' : ''} from them to the rest of the board.`);
    else parts.push('They aren’t tied to each other or to anything else yet.');
  }
  const labels = reading.ties.filter((t) => focus.has(t.from) || focus.has(t.to)).flatMap((t) => (t.label ? [t.label] : []));
  if (labels.length) parts.push(`The ties’ labels say: ${list([...new Set(labels)].map((l) => `“${l}”`))}.`);
  const shared = sharedWords(items);
  if (shared.length) parts.push(`What their words have in common: ${list(shared)}.`);
  return { text: parts.join('\n\n'), cites: [...focus] };
}

/** About the board as a whole: what's on it, its frames, and its biggest tied groups. */
function aboutBoard(reading: BoardReading): BoardAnswer {
  const by = new Map(reading.items.map((i) => [i.ref, i]));
  const count = (k: ReadItem['kind']) => reading.items.filter((i) => i.kind === k).length;
  const media = reading.items.filter((i) => i.kind === 'media');
  const kinds = [
    media.length ? `${plural(media.length, 'piece')} of media (${sources(media)})` : '',
    count('text') ? plural(count('text'), 'note') : '',
    count('shape') ? plural(count('shape'), 'shape') : '',
    count('collection') ? plural(count('collection'), 'collection') : '',
  ].filter(Boolean);
  const parts = [`“${reading.board}” has ${list(kinds) || 'nothing on it yet'}${reading.more ? `, and ${reading.more} more I didn’t read` : ''}.`];
  const frames = reading.items.filter((i) => i.kind === 'frame');
  if (frames.length) parts.push(`It’s framed into ${list(frames.map((f) => `${quote(f)} (${plural(f.holds ?? 0, 'thing')})`))}.`);
  const cites: string[] = [];
  if (reading.groups.length) {
    const [g] = reading.groups;
    cites.push(...g);
    const ties = tieLines(reading, new Set(g));
    parts.push(`The biggest set of tied things has ${g.length}, around ${quote(by.get(g[0])!)}:\n${ties.join('\n')}`);
    if (reading.groups.length > 1) parts.push(`There ${reading.groups.length - 1 === 1 ? 'is 1 other tied set' : `are ${reading.groups.length - 1} other tied sets`}.`);
  } else parts.push('Nothing on it is tied together yet.');
  const shared = sharedWords(reading.items);
  if (shared.length) parts.push(`Words that come up more than once: ${list(shared)}.`);
  return { text: parts.join('\n\n'), cites };
}

/** The things whose words match the question's, best first. */
function matching(reading: BoardReading, question: string): ReadItem[] {
  const q = new Set(words(question).filter((w) => !['board', 'tied', 'ties', 'together', 'about', 'things', 'thing'].includes(w)));
  if (!q.size) return [];
  return reading.items
    .map((i) => ({ i, n: words([i.title, i.text, i.name, i.label, i.excerpt, i.source].filter(Boolean).join(' ')).filter((w) => q.has(w)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.i);
}

/** Answers from the reading with a few rules: about the selection, about things the question names, or about the board. */
export function answerByRules(question: string, reading: BoardReading): BoardAnswer {
  if (!reading.items.length) return { text: 'There’s nothing on this board yet to answer from.', cites: [] };
  if (/\bhow many\b/i.test(question)) {
    const named = matching(reading, question);
    if (named.length) return { text: `${plural(named.length, 'thing')} on the board match: ${list(named.slice(0, 6).map(quote))}.`, cites: named.map((i) => i.ref) };
  }
  if (reading.focus.length) return aboutFocus(reading);
  const named = matching(reading, question);
  if (named.length && !/\b(board|summari[sz]e|overview|everything)\b/i.test(question)) {
    const refs = new Set(named.slice(0, 8).map((i) => i.ref));
    const ties = tieLines(reading, new Set(reading.ties.filter((t) => refs.has(t.from) || refs.has(t.to)).flatMap((t) => [t.from, t.to])));
    return {
      text: [
        `These look like what you mean: ${list(named.slice(0, 5).map(quote))}.`,
        ties.length ? `Here’s how they’re tied:\n${ties.join('\n')}` : 'None of them are tied to anything yet.',
      ].join('\n\n'),
      cites: [...refs],
    };
  }
  return aboutBoard(reading);
}

export function createMockAsker({ ms = 900 }: { ms?: number } = {}): BoardAsker {
  return (question, reading) => new Promise((resolve) => window.setTimeout(() => resolve(toAnswer(answerByRules(question, reading), reading)), ms));
}
