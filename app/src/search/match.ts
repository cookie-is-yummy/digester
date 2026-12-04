import type { MatchRange, SearchEntry, SearchHit, SearchKind } from './types';

/*
 * Matching what's typed against entries (types.ts). Plain text, not case:
 * "hi" finds "Philosophy", "internships" and "Session history". Titles come
 * first: those that start with it, then those with a word that does, then
 * the rest; then entries whose body has it. Newer first within each.
 */

const fold = (text: string) => text.toLocaleLowerCase();

/** Where `query` first is in `text`, ignoring case; null if it isn't. */
export function findMatch(text: string, query: string): MatchRange | null {
  const q = fold(query.trim());
  if (!q) return null;
  const folded = fold(text);
  // Lowercasing that changes a string's length would put the range off; match as typed instead.
  const at = folded.length === text.length ? folded.indexOf(q) : text.indexOf(query.trim());
  return at < 0 ? null : { start: at, end: at + q.length };
}

/** 0: the title starts with it. 1: a word in it does. 2: it's somewhere in it. */
function titleScore(title: string, query: string, match: MatchRange): number {
  if (match.start === 0) return 0;
  const q = fold(query.trim());
  const wordStart = new RegExp(`(^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u');
  return wordStart.test(fold(title)) ? 1 : 2;
}

/**
 * A little of `text` around a match, on one line: about `width` characters,
 * with "…" where it's cut. The range is the match's, in the snippet.
 */
export function snippetAround(text: string, query: string, width = 40): { text: string; match: MatchRange } | null {
  const line = text.replace(/\s+/g, ' ').trim();
  const m = findMatch(line, query);
  if (!m) return null;
  const room = Math.max(0, width - (m.end - m.start));
  let start = Math.max(0, m.start - Math.floor(room / 4));
  const end = Math.min(line.length, start + width);
  start = Math.max(0, Math.min(start, end - width));
  // Start and end at word boundaries where they're cut.
  if (start > 0) {
    const space = line.indexOf(' ', start);
    if (space > 0 && space < m.start) start = space + 1;
  }
  let stop = end;
  if (end < line.length) {
    const space = line.lastIndexOf(' ', end);
    if (space > m.end) stop = space;
  }
  const lead = start > 0 ? '…' : '';
  return {
    text: `${lead}${line.slice(start, stop)}${stop < line.length ? '…' : ''}`,
    match: { start: m.start - start + lead.length, end: m.end - start + lead.length },
  };
}

/** Whether an entry shows under a tab ('all': every entry). */
export const inTab = (entry: SearchEntry, tab: SearchKind | 'all') => tab === 'all' || (entry.tabs ?? [entry.kind]).includes(tab);

/** The entries that match `query`, best first, under `tab`. Nothing for an empty query. */
export function search(entries: readonly SearchEntry[], query: string, tab: SearchKind | 'all' = 'all', limit = 60): SearchHit[] {
  if (!query.trim()) return [];
  const scored: { hit: SearchHit; score: number; at: string }[] = [];
  for (const entry of entries) {
    if (!inTab(entry, tab)) continue;
    const titleMatch = findMatch(entry.title, query);
    if (titleMatch) {
      scored.push({ hit: { entry, titleMatch }, score: titleScore(entry.title, query, titleMatch), at: entry.updatedAt ?? '' });
      continue;
    }
    const snippet = entry.body ? snippetAround(entry.body, query) : null;
    if (snippet) scored.push({ hit: { entry, snippet }, score: 3, at: entry.updatedAt ?? '' });
  }
  // Within a score, newest first; entries with no date (pages, actions) after those with one.
  scored.sort((a, b) => a.score - b.score || (!a.at === !b.at ? b.at.localeCompare(a.at) : a.at ? -1 : 1));
  return scored.slice(0, limit).map((s) => s.hit);
}

/** How long ago, as the search says it beside a found entry: "Today", "Past week", "Past month", "Past year", "Older". */
export function sinceLabel(iso: string | undefined, now: Date = new Date()): string | undefined {
  if (!iso) return undefined;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return undefined;
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(at)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Past week';
  if (days < 31) return 'Past month';
  if (days < 366) return 'Past year';
  return 'Older';
}
