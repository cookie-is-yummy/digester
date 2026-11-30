import { Fragment, type ReactNode } from 'react';
import { Citation } from './Citation';
import { MediaCard } from './MediaCard';
import { StatusLine } from './StatusLine';
import type { CitationSource, ResponseBlock, ResponseInline } from './types';
import { useWordReveal } from './useWordReveal';
import './ResponseText.css';

export type ResponseTextProps = {
  /** Paragraphs, status lines and media cards, in order. */
  blocks: ResponseBlock[];
  /**
   * True while the response is still arriving. Words and status lines then
   * fade in one by one as they come; a word still being typed waits until it
   * is whole.
   */
  streaming?: boolean;
  /** Passed to every citation chip. */
  onCitationOpen?: (sources: CitationSource[]) => void;
};

/** A word with the space after it, a group of citation chips, or a whole block (status line, card). */
type Unit =
  | { kind: 'word'; text: string }
  | { kind: 'cite'; inline: Extract<ResponseInline, { type: 'cite' }> }
  | { kind: 'block' };

/** Each block as the units it reveals in, in reading order. */
function toUnits(blocks: ResponseBlock[]): Unit[][] {
  return blocks.map((b) =>
    b.type === 'status' || b.type === 'media'
      ? [{ kind: 'block' }]
      : b.inlines.flatMap((inline): Unit[] =>
          inline.type === 'cite'
            ? [{ kind: 'cite', inline }]
            : (inline.text.match(/\s+|\S+\s*/g) ?? []).map((text) => ({ kind: 'word' as const, text })),
        ),
  );
}

/**
 * The assistant's answer: status lines ("Thinking 3s") on lines of their own,
 * FS Brabo-style serif paragraphs (Petrona stands in) with citation chips
 * after the sentences they back, and links shown as cards. While it streams,
 * each word, status line and card fades in as it arrives.
 */
export function ResponseText({ blocks, streaming = false, onCitationOpen }: ResponseTextProps) {
  const units = toUnits(blocks);

  // While streaming, the last word may be cut mid-way ("recip"): hold it back.
  let total = units.reduce((n, p) => n + p.length, 0);
  const lastBlock = units[units.length - 1];
  const last = lastBlock?.[lastBlock.length - 1];
  if (streaming && last?.kind === 'word' && !/\s$/.test(last.text)) total -= 1;

  const { shown, animate } = useWordReveal(total, streaming);

  let index = 0;
  const rendered: ReactNode[] = [];
  for (let b = 0; b < units.length && index < shown; b++) {
    const block = blocks[b];
    const key = block.id ?? `b${b}`;
    if (block.type === 'status') {
      index++;
      rendered.push(<StatusLine key={key} status={block} className="sd-response__word sd-response__status" />);
      continue;
    }
    if (block.type === 'media') {
      index++;
      rendered.push(
        <div key={key} className="sd-response__word sd-response__media">
          <MediaCard media={block.media} />
        </div>,
      );
      continue;
    }
    const words: ReactNode[] = [];
    for (const unit of units[b]) {
      if (index >= shown) break;
      const k = index++;
      if (unit.kind === 'word') {
        words.push(<span key={k} className="sd-response__word">{unit.text}</span>);
      } else if (unit.kind === 'cite') {
        // A space first, so the line can break before the chips.
        words.push(
          <Fragment key={k}>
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
    rendered.push(<p key={key} className="sd-response__paragraph">{words}</p>);
  }

  return (
    <div className={`sd-response${animate ? ' sd-response--streamed' : ''}`} aria-busy={streaming || shown < total || undefined}>
      {rendered}
    </div>
  );
}
