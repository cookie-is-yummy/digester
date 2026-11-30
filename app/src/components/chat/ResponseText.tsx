import { Fragment, type ReactNode } from 'react';
import { Citation } from './Citation';
import type { CitationSource, ResponseParagraph } from './types';
import { useWordReveal } from './useWordReveal';
import './ResponseText.css';

export type ResponseTextProps = {
  paragraphs: ResponseParagraph[];
  /**
   * True while the response is still arriving. Words then fade in one by one
   * as they come; a word still being typed waits until it is whole.
   */
  streaming?: boolean;
  /** Passed to every citation chip. */
  onCitationOpen?: (sources: CitationSource[]) => void;
};

/** A word with the space after it, or a group of citation chips. */
type Unit =
  | { kind: 'word'; text: string }
  | { kind: 'cite'; inline: Extract<ResponseParagraph['inlines'][number], { type: 'cite' }> };

/** Each paragraph as words and chip groups, in reading order. */
function toUnits(paragraphs: ResponseParagraph[]): Unit[][] {
  return paragraphs.map((p) =>
    p.inlines.flatMap((inline): Unit[] =>
      inline.type === 'cite'
        ? [{ kind: 'cite', inline }]
        : (inline.text.match(/\s+|\S+\s*/g) ?? []).map((text) => ({ kind: 'word' as const, text })),
    ),
  );
}

/**
 * The assistant's answer: FS Brabo-style serif text (Petrona stands in), with
 * citation chips after the sentences they back. While it streams, each word
 * fades in as it arrives.
 */
export function ResponseText({ paragraphs, streaming = false, onCitationOpen }: ResponseTextProps) {
  const units = toUnits(paragraphs);

  // While streaming, the last word may be cut mid-way ("recip"): hold it back.
  let total = units.reduce((n, p) => n + p.length, 0);
  const lastPara = units[units.length - 1];
  const last = lastPara?.[lastPara.length - 1];
  if (streaming && last?.kind === 'word' && !/\s$/.test(last.text)) total -= 1;

  const { shown, animate } = useWordReveal(total, streaming);

  let index = 0;
  const rendered: ReactNode[] = [];
  for (let p = 0; p < units.length && index < shown; p++) {
    const words: ReactNode[] = [];
    for (const unit of units[p]) {
      if (index >= shown) break;
      const key = index++;
      if (unit.kind === 'word') {
        words.push(<span key={key} className="sd-response__word">{unit.text}</span>);
      } else {
        // A space first, so the line can break before the chips.
        words.push(
          <Fragment key={key}>
            {' '}
            <span className="sd-response__word sd-response__cites">
              {unit.inline.citations.map((c, i) => (
                <Citation key={c.id ?? i} citation={c} onOpen={onCitationOpen} />
              ))}
            </span>
          </Fragment>,
        );
      }
    }
    rendered.push(<p key={paragraphs[p].id ?? p} className="sd-response__paragraph">{words}</p>);
  }

  return (
    <div className={`sd-response${animate ? ' sd-response--streamed' : ''}`} aria-busy={streaming || shown < total || undefined}>
      {rendered}
    </div>
  );
}
