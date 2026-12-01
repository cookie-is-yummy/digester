import { useState, type ReactNode } from 'react';
import { FeedEndPrompt } from './FeedEndPrompt';
import type { useFeedSearch } from './useFeedSearch';

type FeedSearchState = ReturnType<typeof useFeedSearch>;

/**
 * The offer past the last result, for FeedViewer's `end`: suggestions from
 * outside the person's watches and saves, while the switch for them is off.
 * Yes turns the switch on (without searching again), tucks it away
 * (SelfFeedScreen's `tuckScope`) and adds what's found to the end of the
 * results; no springs back to the last one. Enter and Esc answer it while
 * the carousel is at rest on it.
 */
export function useOutsideOffer(feed: FeedSearchState, includeOutside: boolean, setIncludeOutside: (value: boolean) => void) {
  const [tuckScope, setTuckScope] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const extending = feed.current?.extending ?? false;

  const end =
    !includeOutside || extending
      ? ({ back, active }: { back: () => void; active: boolean }): ReactNode => (
          <FeedEndPrompt
            active={active}
            busy={extending ? { label: 'Looking beyond your watches and saves', startedAt } : null}
            onAccept={() => {
              const options = { ...(feed.current?.options ?? { includeOutside: false }), includeOutside: true };
              setStartedAt(Date.now());
              setIncludeOutside(true);
              setTuckScope(true);
              feed.extend(options);
            }}
            onDecline={back}
          />
        )
      : undefined;

  /** The switch was changed by hand: it stays in view. */
  const untuck = () => setTuckScope(false);

  return { end, tuckScope, untuck };
}
