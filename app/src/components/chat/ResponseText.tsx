import { Fragment, type ReactNode } from 'react';
import { Citation } from './Citation';
import { MediaCard } from './MediaCard';
import { StatusLine } from './StatusLine';
import { isRunLine, shownSteps, ThinkingSteps } from './ThinkingSteps';
import type { CitationSource, ResponseBlock, ResponseInline, ResponseStatus } from './types';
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
  /**
   * How a streamed answer appears: a word at a time, as it's written
   * ('word'), or a paragraph or card at a time ('block'), for an answer the
   * backend checks whole before sending it (A-013 F7).
   */
  reveal?: Reveal;
};

export type Reveal = 'word' | 'block';

/** Between one paragraph (or card) and the next, revealing by block. */
const BLOCK_STEP_MS = 260;

/** A word with the space after it, a group of citation chips, or a whole block (status line, card, or a paragraph revealed whole). */
type Unit =
  | { kind: 'word'; text: string }
  | { kind: 'cite'; inline: Extract<ResponseInline, { type: 'cite' }> }
  | { kind: 'block' };

/** Each block as the units it reveals in, in reading order. */
function toUnits(blocks: ResponseBlock[], reveal: Reveal): Unit[][] {
  return blocks.map((b) =>
    b.type === 'status' || b.type === 'media' || reveal === 'block'
      ? [{ kind: 'block' }]
      : b.inlines.flatMap((inline): Unit[] =>
          inline.type === 'cite'
            ? [{ kind: 'cite', inline }]
            : (inline.text.match(/\s+|\S+\s*/g) ?? []).map((text) => ({ kind: 'word' as const, text })),
        ),
  );
}

/**
 * The assistant's answer: status lines ("Thinking 3s") on lines of their own
 * (the run's line and its steps folding once it's finished: ThinkingSteps),
 * FS Brabo-style serif paragraphs (Petrona stands in) with citation chips
 * after the sentences they back, and links shown as cards. While it streams,
 * each word, status line and card fades in as it arrives.
 */
export function ResponseText({ blocks, streaming = false, onCitationOpen, reveal = 'word' }: ResponseTextProps) {
  const units = toUnits(blocks, reveal);

  let total = units.reduce((n, p) => n + p.length, 0);
  const lastBlock = units[units.length - 1];
  const last = lastBlock?.[lastBlock.length - 1];
  // While streaming, the last word may be cut mid-way ("recip"): hold it back.
  if (streaming && last?.kind === 'word' && !/\s$/.test(last.text)) total -= 1;
  // By block, a paragraph still being written waits until the next block (or the end) shows it's whole.
  const tail = blocks[blocks.length - 1];
  if (streaming && reveal === 'block' && tail && tail.type !== 'status' && tail.type !== 'media') total -= 1;

  const { shown, animate } = useWordReveal(total, streaming, reveal === 'block' ? { stepMs: BLOCK_STEP_MS, catchUp: Infinity } : undefined);

  let index = 0;
  const rendered: ReactNode[] = [];
  // Status lines one after another go together: the run's line with its steps folds once finished (ThinkingSteps).
  let group: ResponseStatus[] | null = null;
  const groups: { at: number; statuses: ResponseStatus[] }[] = [];
  for (let b = 0; b < units.length && index < shown; b++) {
    const block = blocks[b];
    const key = block.id ?? `b${b}`;
    if (block.type !== 'status') group = null;
    if (block.type === 'status') {
      index++;
      if (!group) {
        group = [];
        groups.push({ at: rendered.length, statuses: group });
        rendered.push(null);
      }
      group.push(block);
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
    if (reveal === 'block') {
      index++;
      rendered.push(
        <p key={key} className="sd-response__paragraph sd-response__word">
          {block.inlines.map((inline, i) =>
            inline.type === 'cite' ? (
              <Fragment key={i}>
                {' '}
                <span className="sd-response__cites">
                  {inline.citations.map((c, j) => (
                    <Citation key={c.id ?? j} citation={c} onOpen={onCitationOpen} />
                  ))}
                </span>
              </Fragment>
            ) : (
              <Fragment key={i}>{inline.text}</Fragment>
            ),
          )}
        </p>,
      );
      continue;
    }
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

  for (const { at, statuses } of groups) {
    rendered[at] = statuses.some(isRunLine) ? (
      <ThinkingSteps key={`thinking-${at}`} statuses={statuses} className="sd-response__word sd-response__status" />
    ) : (
      <Fragment key={`statuses-${at}`}>
        {shownSteps(statuses).map((s) => (
          <StatusLine key={s.id} status={s} className="sd-response__word sd-response__status" />
        ))}
      </Fragment>
    );
  }

  return (
    <div className={`sd-response${animate ? ' sd-response--streamed' : ''}`} aria-busy={streaming || shown < total || undefined}>
      {rendered}
    </div>
  );
}
