import { SiteLogo } from './SiteLogo';
import { siteFor } from './sites';
import type { CitationSource } from './types';
import './SourcesList.css';

export type SourceGroupData = {
  id: string;
  /** The prompt the answer was for; shown when there's more than one answer. */
  title?: string;
  sources: CitationSource[];
};

export type SourcesListProps = {
  groups: SourceGroupData[];
  /** Shown when nothing has been cited. */
  empty?: string;
};

/** Where a link points, without the scheme or "www.": "instagram.com/reel/…". */
function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = `${u.pathname}${u.search}`.replace(/\/$/, '');
    return `${u.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}

function PersonGlyph() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="5.5" r="2.75" />
      <path d="M2.75 14c.6-2.75 2.75-4.25 5.25-4.25s4.65 1.5 5.25 4.25" />
    </svg>
  );
}

function SourceRow({ source }: { source: CitationSource }) {
  if (source.kind === 'personal') {
    return (
      <div className="sd-source">
        <span className="sd-source__logo" aria-hidden="true">
          <PersonGlyph />
        </span>
        <span className="sd-source__text">
          <span className="sd-source__title">{source.title ?? 'What the app knows about you'}</span>
          <span className="sd-source__where">personal context</span>
        </span>
      </div>
    );
  }
  const site = siteFor(source.url);
  return (
    <a className="sd-source" href={source.url} target="_blank" rel="noopener noreferrer">
      <span className="sd-source__logo" aria-hidden="true">
        <SiteLogo src={source.icon ?? site?.icon ?? ''} fallbackSize={10} />
      </span>
      <span className="sd-source__text">
        <span className="sd-source__title">{source.title ?? site?.domain ?? source.url}</span>
        <span className="sd-source__where">{shortUrl(source.url)}</span>
      </span>
    </a>
  );
}

const count = (n: number) => `${n} source${n === 1 ? '' : 's'}`;

/**
 * Everything the answers cite, each source once: its logo, its title and
 * where it lives. Links open in a new tab. With several answers, each gets
 * its own list under its prompt.
 */
export function SourcesList({ groups, empty = 'Nothing cited yet.' }: SourcesListProps) {
  const shown = groups.filter((g) => g.sources.length > 0);
  const titled = shown.length > 1;
  return (
    <div className="sd-sources">
      <div className="sd-sources__scroller sd-scroll">
        <div className="sd-sources__column">
          {shown.length === 0 && <p className="sd-sources__empty">{empty}</p>}
          {shown.map((group) => (
            <section key={group.id} className="sd-sources__group" aria-label={titled ? group.title : count(group.sources.length)}>
              <h2 className="sd-sources__heading">
                {titled && <span className="sd-sources__prompt">{group.title}</span>}
                <span className="sd-sources__count">{count(group.sources.length)}</span>
              </h2>
              <ul className="sd-sources__list">
                {group.sources.map((source, i) => (
                  <li key={source.kind === 'link' ? source.url : `personal-${i}`}>
                    <SourceRow source={source} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
