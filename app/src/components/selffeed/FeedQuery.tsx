import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SearchGlyph } from '../ask/glyphs';
import { PromptIconButton } from '../ask/PromptIconButton';
import { StatusLine } from '../chat/StatusLine';
import type { ResponseStatus } from '../chat/types';
import { plural } from './FeedLoadingStatus';
import { PenIcon } from './glyphs';
import type { FeedSearchStatus } from './types';
import '../ask/PromptBox.css';
import './FeedQuery.css';

export type FeedQueryProps = {
  /** The query as sent. */
  query: string;
  status: FeedSearchStatus;
  /** A kept session's search has further pages: the count is what's shown so far ("24+ results"). */
  more?: boolean;
  /** Sends an edited query (trimmed, and different from the one shown). */
  onSubmit?: (query: string) => void;
  /**
   * On its way into place (out of the prompt box, see SelfFeedScreen): it
   * keeps the prompt box's look and holds the status back until it lands.
   */
  arriving?: boolean;
};

function statusLine(status: FeedSearchStatus, more = false): ResponseStatus {
  if (status.state === 'searching') {
    return { type: 'status', id: 'feed', label: status.label ?? 'Searching', done: false, startedAt: status.startedAt };
  }
  if (status.state === 'failed') {
    return { type: 'status', id: 'feed', label: 'Search failed', done: true, seconds: status.seconds };
  }
  const label = plural(status.results, more);
  return { type: 'status', id: 'feed', label, done: true, seconds: status.seconds };
}

/**
 * The self-feed's query, at the top of its results, as in selffeed.svg: the
 * prompt box's width, 53.35px tall, the query on the left and, on the right,
 * "1028 results 3s" beside a dark edit button.
 *
 * While the search is under way the bar is greyed and can't be edited; the
 * status ("Searching 2s") counts up where the edit button will be. Once it's
 * done the button fades in and the count slides left to sit beside it. Then
 * the query can be edited in place (the button puts the cursor in it): once
 * the text differs, the button becomes a search button, Enter sends it, and
 * Escape puts the query back.
 */
export function FeedQuery({ query, status, more = false, onSubmit, arriving = false }: FeedQueryProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(query);
  useEffect(() => setText(query), [query]); // a new query was sent

  const busy = status.state === 'searching';
  const draft = text.trim();
  const changed = !busy && draft.length > 0 && draft !== query;

  const edit = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.scrollLeft = el.scrollWidth;
  };
  const send = () => {
    if (!changed) return;
    onSubmit?.(draft);
    inputRef.current?.blur();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    } else if (e.key === 'Escape') {
      setText(query);
      inputRef.current?.blur();
    }
  };
  // Clicking the bar's padding puts the cursor in the text too.
  const focusInput = (e: MouseEvent<HTMLDivElement>) => {
    if (busy || e.target !== e.currentTarget) return;
    e.preventDefault();
    edit();
  };

  return (
    <div
      className="sd-feed-query"
      data-busy={busy || undefined}
      data-arriving={arriving || undefined}
      data-changed={changed || undefined}
      aria-busy={busy}
      onMouseDown={focusInput}
    >
      <input
        ref={inputRef}
        className="sd-feed-query__input"
        value={text}
        readOnly={busy}
        tabIndex={busy ? -1 : undefined}
        aria-label="Search"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="sd-feed-query__end">
        <StatusLine status={statusLine(status, more)} className="sd-feed-query__status" />
        <span className="sd-feed-query__button" inert={busy}>
          <PromptIconButton
            label={changed ? 'Search' : 'Edit'}
            icon={
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={changed ? 'send' : 'edit'}
                  className="sd-prompt__voice-icon"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                >
                  {changed ? <SearchGlyph /> : <PenIcon />}
                </motion.span>
              </AnimatePresence>
            }
            onClick={changed ? send : edit}
            variant="solid"
            className="sd-feed-query__edit"
          />
        </span>
      </div>
    </div>
  );
}
