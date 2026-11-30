import type { CitationSource, ResponseBlock } from './types';

/** One entry per distinct source: a link by its URL, personal context by its title. */
function sourceKey(source: CitationSource): string {
  return source.kind === 'link' ? `link:${source.url}` : `personal:${source.title ?? ''}`;
}

/** Every source an answer cites, each once, in the order they first appear. */
export function collectSources(blocks: readonly ResponseBlock[]): CitationSource[] {
  const seen = new Map<string, CitationSource>();
  for (const block of blocks) {
    if (block.type === 'status') continue;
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
