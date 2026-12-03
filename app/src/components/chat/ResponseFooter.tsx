import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { responseText } from '../../chat/protocol';
import { FeedIcon } from '../icons/FeedIcon';
import { useRowEngagement } from '../sidebar/useRowEngagement';
import { HintButton } from '../tooltip/HintButton';
import { Tooltip } from '../tooltip/Tooltip';
import { CheckGlyph, CopyGlyph, MoreGlyph, PersonGlyph, ThumbGlyph } from './glyphs';
import { collectIntegrations } from './integrations';
import { SiteLogo } from './SiteLogo';
import { collectSources, sourceOrigins } from './sources';
import type { ResponseBlock, ResponseFeedback } from './types';
import './ResponseFooter.css';

export type ResponseFooterProps = {
  blocks: readonly ResponseBlock[];
  feedback?: ResponseFeedback | null;
  /** The person rated the answer, or took a rating back (null). */
  onFeedback?: (value: ResponseFeedback | null) => void;
  /** "N sources" was clicked: show them. */
  onSourcesOpen?: () => void;
  /** The "…" at the end of the row. A placeholder for now. */
  onMore?: () => void;
  /** "Scroll through these": a scroll session of the answer's cards (A-013 F8). Shown when the answer has cards. */
  onScroll?: () => void;
};

/** Logos shown in a summary before the rest are counted ("+2"). */
const MAX_LOGOS = 3;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Hovering or keyboard focus shows the prompt box's tooltip above the element. */
function useHint<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  return { ref, engaged, handlers: { ...rowHandlers, ...focusHandlers } };
}

/** A small round icon button with a tooltip, as in the prompt box. */
function ActionButton({ label, pressed, onClick, className, children }: { label: string; pressed?: boolean; onClick?: () => void; className?: string; children: ReactNode }) {
  return (
    <HintButton label={label} aria-pressed={pressed} className={`sd-answer-foot__action${className ? ` ${className}` : ''}`} onClick={onClick}>
      {children}
    </HintButton>
  );
}

/** Up to three logos on the chip colour, then how many more ("+2"). */
function LogoChip({ logos, more, small }: { logos: ReactNode[]; more: number; small?: boolean }) {
  return (
    <span className={`sd-answer-foot__chip${small ? ' sd-answer-foot__chip--small' : ''}`} aria-hidden="true">
      {logos}
      {more > 0 && <span className="sd-answer-foot__more">+{more}</span>}
    </span>
  );
}

/**
 * Under a finished answer, as in chat2.svg: copy, good and bad response,
 * "Scroll through these" when it has cards, then what it drew on: the sites it cites ("3 sources", which opens the
 * Sources tab) and the apps it used ("2 integrations"); "…" at the end.
 */
export function ResponseFooter({ blocks, feedback = null, onFeedback, onSourcesOpen, onMore, onScroll }: ResponseFooterProps) {
  const hasCards = blocks.some((b) => b.type === 'media');
  const sources = useMemo(() => collectSources(blocks), [blocks]);
  const origins = useMemo(() => sourceOrigins(sources), [sources]);
  const integrations = useMemo(() => collectIntegrations(blocks), [blocks]);
  const [copied, setCopied] = useState(false);
  const sourcesHint = useHint<HTMLButtonElement>();
  const integrationsHint = useHint<HTMLSpanElement>();

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);

  const copy = () => {
    void navigator.clipboard?.writeText(responseText(blocks)).then(() => setCopied(true), () => undefined);
  };
  const rate = (value: ResponseFeedback) => onFeedback?.(feedback === value ? null : value);

  const sourceLogos = origins.slice(0, MAX_LOGOS).map((o) => (
    <span key={o.key} className="sd-answer-foot__logo">
      {o.kind === 'personal' ? <PersonGlyph size={9.5} /> : <SiteLogo src={o.icon} fallbackSize={9.5} />}
    </span>
  ));
  const integrationLogos = integrations.slice(0, MAX_LOGOS).map((i) => (
    <span key={i.id} className="sd-answer-foot__logo">
      <SiteLogo src={i.icon} fallbackSize={8} />
    </span>
  ));
  const integrationNames = integrations.map((i) => i.name).join(', ');

  return (
    <div className="sd-answer-foot">
      <div className="sd-answer-foot__actions">
        <ActionButton label={copied ? 'Copied' : 'Copy'} onClick={copy}>
          <span className="sd-answer-foot__swap" data-copied={copied || undefined}>
            <CopyGlyph />
            <CheckGlyph />
          </span>
        </ActionButton>
        <ActionButton label="Good response" pressed={feedback === 'good'} onClick={() => rate('good')}>
          <ThumbGlyph />
        </ActionButton>
        <ActionButton label="Bad response" pressed={feedback === 'bad'} onClick={() => rate('bad')}>
          <ThumbGlyph down />
        </ActionButton>
        {onScroll && hasCards && (
          <ActionButton label="Scroll through these" onClick={onScroll}>
            <FeedIcon size={11.5} />
          </ActionButton>
        )}
      </div>

      {sources.length > 0 && (
        <>
          <button
            ref={sourcesHint.ref}
            type="button"
            className="sd-answer-foot__summary sd-answer-foot__summary--sources"
            data-engaged={sourcesHint.engaged || undefined}
            onClick={onSourcesOpen}
            {...sourcesHint.handlers}
          >
            <LogoChip logos={sourceLogos} more={origins.length - sourceLogos.length} />
            <span className="sd-answer-foot__label">{plural(sources.length, 'source')}</span>
          </button>
          <Tooltip anchorRef={sourcesHint.ref} engaged={sourcesHint.engaged} label="View sources" />
        </>
      )}

      {integrations.length > 0 && (
        <>
          <span
            ref={integrationsHint.ref}
            className="sd-answer-foot__summary"
            role="img"
            aria-label={`Used ${integrationNames}`}
            {...integrationsHint.handlers}
          >
            <LogoChip logos={integrationLogos} more={integrations.length - integrationLogos.length} small />
            <span className="sd-answer-foot__label">{plural(integrations.length, 'integration')}</span>
          </span>
          <Tooltip anchorRef={integrationsHint.ref} engaged={integrationsHint.engaged} label={integrationNames} />
        </>
      )}

      <ActionButton label="More" className="sd-answer-foot__more-button" onClick={onMore}>
        <MoreGlyph />
      </ActionButton>
    </div>
  );
}
