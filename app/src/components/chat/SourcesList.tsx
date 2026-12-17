import { useInAppLink } from '../browser/links';
import { PersonGlyph } from './glyphs';
import { SiteLogo } from './SiteLogo';
import { shortUrl, siteFor } from './sites';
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
  return <LinkRow source={source} />;
}

/** A link's row: opens in the in-app browser. */
function LinkRow({ source }: { source: Extract<CitationSource, { kind: 'link' }> }) {
  const site = siteFor(source.url);
  const linkProps = useInAppLink(source.url);
  return (
    <a className="sd-source" {...linkProps}>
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
 * where it lives. Links open in the in-app browser. With several answers, each gets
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
