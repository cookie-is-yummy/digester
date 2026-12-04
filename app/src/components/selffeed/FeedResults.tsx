import { MediaEmbedCard } from '../embed/MediaEmbedCard';
import type { EmbedFeedback, EmbedItem } from '../embed/types';
import './FeedResults.css';

export type FeedResultsProps = {
  items: readonly EmbedItem[];
  /** How the person rated each suggestion, by item id. */
  feedback?: Readonly<Record<string, EmbedFeedback | undefined>>;
  onFeedback?: (item: EmbedItem, feedback: EmbedFeedback | null) => void;
};

/** What a search found: a card for each, one under another; short videos and posts, being narrower, sit in the middle. */
export function FeedResults({ items, feedback = {}, onFeedback }: FeedResultsProps) {
  return (
    <ul className="sd-feed-results">
      {items.map((item) => (
        <li key={item.id} className="sd-feed-results__item">
          <MediaEmbedCard item={item} feedback={feedback[item.id] ?? null} onFeedback={(value) => onFeedback?.(item, value)} />
        </li>
      ))}
    </ul>
  );
}
