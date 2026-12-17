import { siteFor } from './sites';
import type { CitationSource, ResponseBlock } from './types';

/** One entry per distinct source: a link by its URL, personal context by its title. */
function sourceKey(source: CitationSource): string {
  return source.kind === 'link' ? `link:${source.url}` : `personal:${source.title ?? ''}`;
}

/** Every source an answer cites or shows as a card, each once, in the order they first appear. */
export function collectSources(blocks: readonly ResponseBlock[]): CitationSource[] {
  const seen = new Map<string, CitationSource>();
  for (const block of blocks) {
    if (block.type === 'status') continue;
    if (block.type === 'media') {
      const source: CitationSource = { kind: 'link', url: block.media.url, title: block.media.title };
      if (!seen.has(sourceKey(source))) seen.set(sourceKey(source), source);
      continue;
    }
    for (const inline of block.inlines) {
      if (inline.type !== 'cite') continue;
      for (const citation of inline.citations) {
        for (const source of citation.sources) {
          const key = sourceKey(source);
          if (!seen.has(key)) seen.set(key, source);
        }
      }
    }
  }
  return [...seen.values()];
}

/** Where a group of sources came from: one site, or the person's own context. */
export type SourceOrigin = { key: string; kind: 'site'; name: string; icon: string } | { key: 'personal'; kind: 'personal'; name: string };

/** The sites (and personal context) behind some sources, each once, in order. */
export function sourceOrigins(sources: readonly CitationSource[]): SourceOrigin[] {
  const origins = new Map<string, SourceOrigin>();
  for (const source of sources) {
    if (source.kind === 'personal') {
      origins.set('personal', { key: 'personal', kind: 'personal', name: 'personal context' });
      continue;
    }
    const site = siteFor(source.url);
    const key = site?.domain ?? source.url;
    if (!origins.has(key)) origins.set(key, { key, kind: 'site', name: site?.name ?? key, icon: source.icon ?? site?.icon ?? '' });
  }
  return [...origins.values()];
}
