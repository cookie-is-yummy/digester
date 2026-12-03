import type { ReactNode } from 'react';
import { SessionCard } from './SessionCard';
import { SESSION_FLAGS, primaryFlag } from './sessionFlags';
import type { SessionCardData } from './types';
import './RecentSessions.css';

export type RecentSessionsProps = {
  sessions: SessionCardData[];
  title?: string;
  onOpen?: (id: string) => void;
  onViewAll?: () => void;
  /** A card's picture of its own (a board's preview), in place of its flag's illustration. */
  mediaFor?: (session: SessionCardData) => ReactNode;
};

const SHORT_DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const SHORT_DATE_YEAR = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** "Nov 24", with the year only when it isn't this year. */
function formatDate(d: Date): string {
  return (d.getFullYear() === new Date().getFullYear() ? SHORT_DATE : SHORT_DATE_YEAR).format(d);
}

/**
 * "Recent sessions" on the ask screen: a heading with "View all", then a card
 * per session. Each session's flag picks its illustration, unless `mediaFor`
 * gives it a picture of its own.
 */
export function RecentSessions({ sessions, title = 'Recent sessions', onOpen, onViewAll, mediaFor }: RecentSessionsProps) {
  return (
    <section className="sd-recent-sessions" aria-label={title}>
      <div className="sd-recent-sessions__header">
        <h2 className="sd-recent-sessions__title">{title}</h2>
        {onViewAll && (
          <button type="button" className="sd-recent-sessions__view-all" onClick={onViewAll}>
            View all
          </button>
        )}
      </div>
      <div className="sd-recent-sessions__grid">
        {sessions.map((s) => {
          const flag = primaryFlag(s.flags);
          const Illustration = flag ? SESSION_FLAGS[flag].illustration : null;
          return (
            <SessionCard
              key={s.id}
              title={s.title}
              date={formatDate(s.updatedAt)}
              dateTime={s.updatedAt.toISOString()}
              media={mediaFor?.(s) ?? (Illustration ? <Illustration /> : null)}
              description={flag ? SESSION_FLAGS[flag].label : undefined}
              onOpen={onOpen ? () => onOpen(s.id) : undefined}
            />
          );
        })}
      </div>
    </section>
  );
}
