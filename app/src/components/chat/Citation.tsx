import { useState } from 'react';
import { siteFor } from './sites';
import type { CitationData, CitationSource } from './types';
import './Citation.css';

export type CitationProps = {
  citation: CitationData;
  /**
   * Opens the sources (e.g. in the side panel). Without it, a chip for a link
   * opens the first link in a new tab, and a personal-context chip is plain text.
   */
  onOpen?: (sources: CitationSource[]) => void;
};

/** Globe, shown when a site's logo can't be loaded. */
function GlobeGlyph() {
  return (
    <svg width="7.37" height="7.37" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" />
      <path d="M1.5 8h13M8 1.5c-3.6 3.6-3.6 9.4 0 13M8 1.5c3.6 3.6 3.6 9.4 0 13" />
    </svg>
  );
}

function SiteLogo({ src }: { src: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return <GlobeGlyph />;
  return <img src={src} alt="" onError={() => setFailed(src)} />;
}

/**
 * A small chip after a sentence saying where it came from: the site's logo and
 * short name ("instagram"), with a muted count when more sources from that
 * site back it ("+5"), or "personal context" for what the app knows about the
 * person.
 */
export function Citation({ citation, onOpen }: CitationProps) {
  const [first, ...rest] = citation.sources;
  if (!first) return null;
  const site = first.kind === 'link' ? siteFor(first.url) : null;
  const name = first.kind === 'personal' ? 'personal context' : site?.name ?? 'source';
  const more = rest.length;
  const label = `Source: ${first.kind === 'personal' ? 'personal context' : site?.domain ?? name}${more ? `, and ${more} more` : ''}`;
  const title = first.title;

  const body = (
    <>
      {first.kind === 'link' && (
        <span className="sd-citation__logo" aria-hidden="true">
          <SiteLogo src={first.icon ?? site?.icon ?? ''} />
        </span>
      )}
      <span className="sd-citation__name">{name}</span>
      {more > 0 && <span className="sd-citation__more">+{more}</span>}
    </>
  );
  const className = `sd-citation${first.kind === 'personal' ? ' sd-citation--text' : ''}`;

  if (onOpen) {
    return (
      <button type="button" className={className} aria-label={label} title={title} onClick={() => onOpen(citation.sources)}>
        {body}
      </button>
    );
  }
  if (first.kind === 'link') {
    return (
      <a className={className} href={first.url} target="_blank" rel="noopener noreferrer" aria-label={label} title={title}>
        {body}
      </a>
    );
  }
  return (
    <span className={className} title={title}>
      {body}
    </span>
  );
}
