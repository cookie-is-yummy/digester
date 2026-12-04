import { useCallback, useRef, useState } from 'react';
import type { EmbedFeedback, EmbedItem } from '../embed/types';

/** What goes to the backend when someone rates a suggestion (or takes a rating back: `feedback: null`). */
export type SuggestionFeedbackEvent = {
  itemId: string;
  url: string;
  /** The search it came up in, if any. */
  query?: string;
  feedback: EmbedFeedback | null;
  /** When, as an ISO date. */
  at: string;
};

/** Sends one rating; rejects if it didn't go through. */
export type SuggestionFeedbackSender = (event: SuggestionFeedbackEvent) => Promise<void>;

/**
 * Ratings for the self-feed's suggestions. A rating shows at once and is
 * sent with `send`; if sending fails it goes back to what it was. Ratings
 * sent in quick succession for the same item go in order, and only the last
 * one's failure rolls back. `seed` shows ratings given before (as a backend
 * kept them), leaving any given here since.
 */
export function useSuggestionFeedback(send?: SuggestionFeedbackSender) {
  const [ratings, setRatings] = useState<Record<string, EmbedFeedback | undefined>>({});
  const confirmed = useRef<Record<string, EmbedFeedback | undefined>>({});
  const latest = useRef<Record<string, number>>({});

  const rate = useCallback(
    (item: EmbedItem, feedback: EmbedFeedback | null, query?: string) => {
      setRatings((r) => ({ ...r, [item.id]: feedback ?? undefined }));
      if (!send) {
        confirmed.current[item.id] = feedback ?? undefined;
        return;
      }
      const n = (latest.current[item.id] ?? 0) + 1;
      latest.current[item.id] = n;
      send({ itemId: item.id, url: item.url, query, feedback, at: new Date().toISOString() }).then(
        () => {
          confirmed.current[item.id] = feedback ?? undefined;
        },
        () => {
          if (latest.current[item.id] !== n) return; // a newer rating is on its way
          setRatings((r) => ({ ...r, [item.id]: confirmed.current[item.id] }));
        },
      );
    },
    [send],
  );

  const seed = useCallback((kept: Readonly<Record<string, EmbedFeedback>>) => {
    const fresh = Object.entries(kept).filter(([id]) => !(id in confirmed.current) && !(id in latest.current));
    if (!fresh.length) return;
    for (const [id, value] of fresh) confirmed.current[id] = value;
    setRatings((r) => {
      const next = { ...r };
      for (const [id, value] of fresh) if (!(id in r)) next[id] = value;
      return next;
    });
  }, []);

  return { ratings, rate, seed };
}
