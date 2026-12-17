import { StatusLine } from '../chat/StatusLine';
import '../../styles/skeleton.css';
import './FeedLoading.css';

export type FeedLoadingProps = {
  /** What it's doing, e.g. "Finding more"; the line glints and counts the seconds from `startedAt`. */
  label: string;
  startedAt: number;
  /** An offer under it, e.g. to look on the web too; it goes once taken. */
  offer?: { label: string; onAccept: () => void } | null;
};

/**
 * Where the next result will be, while it's found: a card in the shape of a
 * video's, its picture and footer skeletons that glint, and the status in
 * the middle of the picture. What's found comes in in its place.
 */
export function FeedLoading({ label, startedAt, offer = null }: FeedLoadingProps) {
  return (
    <article className="sd-embed sd-feed-next" data-shape="landscape" aria-busy="true" aria-label={label}>
      <div className="sd-feed-next__media sd-skeleton">
        <StatusLine className="sd-feed-next__status" status={{ type: 'status', id: 'feed-next', label, done: false, startedAt }} />
      </div>
      <div className="sd-feed-next__foot">
        <span className="sd-feed-next__mark sd-skeleton" />
        <span className="sd-feed-next__title sd-skeleton" />
        {offer && (
          <button type="button" className="sd-feed-next__offer" onClick={offer.onAccept}>
            {offer.label}
          </button>
        )}
      </div>
    </article>
  );
}
