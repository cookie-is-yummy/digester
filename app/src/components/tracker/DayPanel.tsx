import { motion } from 'motion/react';
import { PlatformMark } from '../embed/platformMarks';
import type { PlatformId } from '../embed/platforms';
import { MEDIA_KIND_NAMES } from '../../tracker/stats';
import { fromKey } from '../../tracker/stats';
import type { TrackerDay } from '../../tracker/types';
import { CloseGlyph } from '../rules/glyphs';

/*
 * One day, opened from the heatmap or a record: what was consumed, in
 * order, with its time, where from, what kind and what was done. Friends'
 * posts are a count at the end, never what they were (07-privacy-and-safety.md).
 */

const ACTION_WORDS = { watched: 'watched', saved: 'saved', shared: 'shared', liked: 'liked' } as const;

/** Private items and friends' posts, as counts: "2 private items and one post from friends are counted but not shown." */
function notShownLine(hidden: number, friends: number): string {
  const parts = [
    hidden > 0 ? (hidden === 1 ? 'One private item' : `${hidden} private items`) : '',
    friends > 0 ? (friends === 1 ? `${hidden > 0 ? 'one' : 'One'} post from friends` : `${friends} posts from friends`) : '',
  ].filter(Boolean);
  if (!parts.length) return '';
  return `${parts.join(' and ')} ${hidden + friends === 1 ? 'is' : 'are'} counted but not shown.`;
}

export function DayPanel({
  date,
  day,
  error,
  platformName,
  onClose,
}: {
  date: string;
  day: TrackerDay | null;
  error: string | null;
  platformName: (id: string) => string;
  onClose: () => void;
}) {
  const title = fromKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <motion.section
      className="sd-day"
      aria-label={title}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
    >
      <header className="sd-day__head">
        <h3 className="sd-day__title">{title}</h3>
        {day && <span className="sd-day__count">{day.total.toLocaleString()} in all</span>}
        <button type="button" className="sd-btn sd-btn--ghost sd-btn--icon sd-btn--sm sd-day__close" aria-label="Close this day" onClick={onClose}>
          <CloseGlyph />
        </button>
      </header>
      {error ? (
        <p className="sd-tracker__empty">{error}</p>
      ) : !day ? (
        <p className="sd-tracker__pending">Loading that day…</p>
      ) : !day.total ? (
        <p className="sd-tracker__empty">Nothing on this day with these filters.</p>
      ) : (
        <>
          <ol className="sd-day__list">
            {day.items.map((it) => (
              <li key={it.id} className="sd-day__item">
                <time className="sd-day__time" dateTime={it.at}>
                  {new Date(it.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: day.timeZone })}
                </time>
                <span className="sd-day__mark" title={platformName(it.platform)}>
                  <PlatformMark platform={it.platform as PlatformId} size={13} />
                </span>
                {it.url && /^https?:\/\//i.test(it.url) ? (
                  <a className="sd-day__name sd-day__name--link" href={it.url} target="_blank" rel="noopener noreferrer">
                    {it.title}
                  </a>
                ) : (
                  <span className="sd-day__name">{it.title}</span>
                )}
                <span className="sd-day__meta">
                  {MEDIA_KIND_NAMES[it.mediaKind][0]} · {ACTION_WORDS[it.action]}
                  {it.topic ? ` · ${it.topic}` : ''}
                </span>
              </li>
            ))}
          </ol>
          {(day.friends > 0 || day.private > 0 || day.total - day.friends - day.private > day.items.length) && (
            <p className="sd-day__foot">
              {day.total - day.friends - day.private > day.items.length && `The first ${day.items.length} are shown. `}
              {notShownLine(day.private, day.friends)}
            </p>
          )}
        </>
      )}
    </motion.section>
  );
}
