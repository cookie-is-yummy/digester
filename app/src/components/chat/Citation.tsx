import { useInAppLink } from '../browser/links';
import { SiteLogo } from './SiteLogo';
import { siteFor } from './sites';
import type { CitationData, CitationSource } from './types';
import './Citation.css';

export type CitationProps = {
  citation: CitationData;
  /**
   * Opens the sources some other way. Without it, a chip for a link opens its
   * first link in the in-app browser (a new tab if there is none), and a
   * personal-context chip is plain text.
   */
  onOpen?: (sources: CitationSource[]) => void;
};

/**
 * A small chip after a sentence saying where it came from: the site's logo and
 * short name ("instagram"), with a muted count when more sources from that
 * site back it ("+5"), or "personal context" for what the app knows about the
 * person ("Your words" when it is what they said, kept as they said it).
 */
export function Citation({ citation, onOpen }: CitationProps) {
  const [first, ...rest] = citation.sources;
  const linkProps = useInAppLink(first?.kind === 'link' ? first.url : '');
  if (!first) return null;
  const site = first.kind === 'link' ? siteFor(first.url) : null;
  const personal = first.kind === 'personal' ? (first.verbatim ? 'Your words' : 'personal context') : null;
  const name = personal ?? site?.name ?? 'source';
  const more = rest.length;
  // A personal chip names what it rests on (an item of theirs with no link, or a fact about them) in its label and on hover.
  const label = `Source: ${personal ? `${personal}${first.title ? `, ${first.title}` : ''}` : site?.domain ?? name}${more ? `, and ${more} more` : ''}`;
  const title = first.title;

  const body = (
    <>
      {first.kind === 'link' && (
        <span className="sd-citation__logo" aria-hidden="true">
          <SiteLogo src={first.icon ?? site?.icon ?? ''} fallbackSize={7.37} />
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
      <a className={className} {...linkProps} aria-label={label} title={title}>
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
