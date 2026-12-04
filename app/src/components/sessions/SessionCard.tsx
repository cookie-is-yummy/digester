import type { ReactNode } from 'react';
import './SessionCard.css';

export type SessionCardProps = {
  title: string;
  /** Shown muted at the right of the label, e.g. "Nov 24". */
  date?: string;
  /** Machine-readable date for the <time> element. */
  dateTime?: string;
  /** The picture: any element. It fills the card above the label. */
  media?: ReactNode;
  /** Extra words for screen readers, e.g. "Vision board". */
  description?: string;
  onOpen?: () => void;
};

/**
 * A card with a picture area and a white label underneath. The picture area
 * has the prompt box's shadow turned inward, so whatever sits in it looks set
 * into the card. Hovering deepens that shadow a little.
 */
export function SessionCard({ title, date, dateTime, media, description, onOpen }: SessionCardProps) {
  return (
    <button type="button" className="sd-session-card" onClick={onOpen}>
      <span className="sd-session-card__media" aria-hidden="true">{media}</span>
      <span className="sd-session-card__label">
        <span className="sd-session-card__title">{title}</span>
        {description && <span className="sd-visually-hidden">, {description},</span>}
        {date && (
          <time className="sd-session-card__date" dateTime={dateTime}>
            {date}
          </time>
        )}
      </span>
    </button>
  );
}
