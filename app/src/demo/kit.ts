import type { StoredTurn } from '../chat/messages';
import type { CitationData, CitationSource, MediaPreview, ResponseBlock, ResponseInline } from '../components/chat/types';
import type { EmbedItem } from '../components/embed/types';
import type { DemoItem } from './types';

/*
 * What a demo account is written with: the playground's own builders (the
 * same shapes, so a demo is drawn exactly as the stand-ins are), and a few
 * for answers and chat turns. Dates count back from now: `age` and `daysAgo`
 * are days (fractions are hours).
 */

export { project, ctx, chat, scroll, board as boardChat, daysAgo } from '../mock/workspace';
export { board, media, text, shape, NOTE, type Draft } from '../mock/boards';
export { contextKit } from '../mock/context';
export { makeHistory, para as digestPara, cite as digestCite, chip as digestChip, chat as digestChat, PERSONAL, FROM_EXPORT, type HistoryPlan } from '../mock/scrollSessions';
export { rule, nextAt, buildRuleBook } from '../mock/rules';
export { plugin } from '../mock/plugins';
export { yt, ig, tt, web, news, vimeo, x, twitch, steady, rising, fading, type Topic } from '../mock/consumption';
export { DEFAULT_CONTEXT_SETTINGS } from '../context/changes';

const DAY = 86_400_000;
/** The moment `age` days ago, as ISO 8601. */
export const at = (age: number) => new Date(Date.now() - age * DAY).toISOString();

/** A link a sentence rests on. */
export const link = (url: string, title?: string): CitationSource => ({ kind: 'link', url, title });
/** Something known about the person; `verbatim` when it's their own words. */
export const personal = (title: string, verbatim?: boolean): CitationSource => ({ kind: 'personal', title, ...(verbatim ? { verbatim } : {}) });
/** A library item as a link, by its url and title. */
export const source = (item: Pick<EmbedItem, 'url' | 'title'>): CitationSource => link(item.url, item.title);

/** A paragraph: text, then chips, each chip a list of sources (one site's sources share a chip). */
export function para(text: string, ...chips: CitationSource[][]): ResponseBlock {
  const inlines: ResponseInline[] = [{ type: 'text', text }];
  if (chips.length) inlines.push({ type: 'cite', citations: chips.map((sources): CitationData => ({ sources })) });
  return { inlines };
}

/** A status line, done, that took `seconds`. */
export const step = (id: string, label: string, seconds: number, integration?: string): ResponseBlock => ({
  type: 'status',
  id,
  label,
  done: true,
  seconds,
  ...(integration ? { integration } : {}),
});

/** A link shown as a card: an article beside its picture, or a video or reel the card plays. */
export const card = (id: string, media: MediaPreview): ResponseBlock => ({ type: 'media', id, media });

/** A library item as a card. */
export function itemCard(id: string, item: DemoItem, more: Partial<MediaPreview> = {}): ResponseBlock {
  const kind: MediaPreview['kind'] = /instagram\.com\/reel|tiktok\.com|youtube\.com\/shorts/.test(item.url)
    ? 'reel'
    : /youtube\.com|vimeo\.com|twitch\.tv/.test(item.url)
      ? 'video'
      : 'article';
  return card(id, {
    url: item.url,
    kind,
    title: item.title,
    ...(item.image ? { image: item.image } : {}),
    ...(item.creator ? { creator: { name: item.creator } } : {}),
    ...(item.date ? { date: item.date } : {}),
    ...(item.source ? { siteName: item.source } : {}),
    ...more,
  });
}

/**
 * A finished turn of a chat, `age` days ago (each turn of a chat a few minutes after the last). Its steps come
 * first, folded under "Finished", as a live answer's are.
 */
export function turn(chatId: string, k: number, prompt: string, age: number, blocks: ResponseBlock[], steps: readonly [label: string, seconds: number][] = []): StoredTurn {
  const total = steps.reduce((s, [, n]) => s + n, 0) + 2.4;
  return {
    id: `turn_${chatId}_${k}`,
    prompt,
    status: 'done',
    at: new Date(Date.now() - age * DAY + k * 4 * 60_000).toISOString(),
    blocks: [
      { type: 'status', id: 'run', label: 'Finished', done: true, seconds: Math.round(total) },
      ...steps.map(([label, seconds], i): ResponseBlock => ({ type: 'status', id: `s${i + 1}`, label, done: true, seconds })),
      ...blocks,
    ],
  };
}

/** The library's items with these ids, in this order (for a board, an answer or a digest). */
export function pick(library: readonly DemoItem[], ids: readonly string[]): DemoItem[] {
  const byId = new Map(library.map((i) => [i.id, i]));
  return ids.map((id) => {
    const item = byId.get(id);
    if (!item) throw new Error(`No library item ${id}`);
    return item;
  });
}
