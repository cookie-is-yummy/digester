import type { ReactNode } from 'react';
import { HintButton } from '../tooltip/HintButton';
import { ExternalGlyph, InfoGlyph, VerifiedGlyph } from './glyphs';
import type { PluginFactsData } from './types';
import './PluginDetail.css';

export type PluginFactsProps = {
  facts: PluginFactsData;
  /** A category's page. */
  onOpenCategory: (id: string) => void;
};

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sd-plugin-fact">
      <dt className="sd-plugin-fact__label">{label}</dt>
      <dd className="sd-plugin-fact__value">{children}</dd>
    </div>
  );
}

const VERIFIED_HINT = 'Reviewed by us: what it reads, what it can change, and that it keeps to the platform’s terms';
const COMMUNITY_HINT = 'Made by others and not yet reviewed by us';

/**
 * The side column of a plugin's page: who made it (and whether we've
 * reviewed it), what it can reach, how it's signed in to, its categories
 * (each opens its page), when it was listed and links for more. Facts the
 * plugin doesn't have are left out.
 */
export function PluginFacts({ facts, onOpenCategory }: PluginFactsProps) {
  return (
    <dl className="sd-plugin-facts">
      {facts.developer && (
        <Fact label="Developer">
          <span className="sd-plugin-fact__developer">
            {facts.developer}
            <span className="sd-plugin-trust" data-verified={facts.verified || undefined}>
              {facts.verified && <VerifiedGlyph />}
              {facts.verified ? 'Verified' : 'Community'}
            </span>
            <HintButton className="sd-plugin-fact__info" label={facts.verified ? VERIFIED_HINT : COMMUNITY_HINT} placement="above">
              <InfoGlyph />
            </HintButton>
          </span>
        </Fact>
      )}
      {facts.access.length > 0 && (
        <Fact label="Safety and access">
          {facts.access.map((line) => (
            <span key={line} className="sd-plugin-fact__line">{line}</span>
          ))}
        </Fact>
      )}
      <Fact label="Authorization">{facts.authorization}</Fact>
      {facts.categories.length > 0 && (
        <Fact label="Category">
          <span className="sd-plugin-fact__chips">
            {facts.categories.map((c) => (
              <button key={c.id} type="button" className="sd-plugin-chip sd-plugin-chip--button" onClick={() => onOpenCategory(c.id)}>
                {c.label}
              </button>
            ))}
          </span>
        </Fact>
      )}
      {facts.listed && <Fact label="Listed">{facts.listed}</Fact>}
      {facts.links.length > 0 && (
        <Fact label="More info">
          {facts.links.map((l) => (
            <a key={l.url} className="sd-plugin-fact__link" href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label}
              <ExternalGlyph />
            </a>
          ))}
        </Fact>
      )}
    </dl>
  );
}
