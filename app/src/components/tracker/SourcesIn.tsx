import { PlatformMark } from '../embed/platformMarks';
import type { PlatformId } from '../embed/platforms';
import { fromKey } from '../../tracker/stats';
import type { TrackerSource } from '../../tracker/types';

/*
 * What the history is made of: each source handed over, with the days it
 * covers on hover, and any still being added ("TikTok · adding…"), whose
 * counts join the rest when they're in. Clicking one narrows the page to it.
 */

const short = (key: string) => fromKey(key).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

export function SourcesIn({
  sources,
  platformName,
  selected,
  onSelect,
}: {
  sources: readonly TrackerSource[];
  platformName: (id: string) => string;
  selected?: string;
  onSelect: (id: string | null) => void;
}) {
  if (!sources.length) return null;
  return (
    <div className="sd-sources-in">
      <span className="sd-sources-in__lead">From</span>
      <ul>
        {sources.map((s) => (
          <li key={s.platform}>
            {s.status === 'adding' ? (
              <span className="sd-source-in" data-adding="" title="Its export is being read: its days join the rest when they’re in.">
                <PlatformMark platform={s.platform as PlatformId} size={12} />
                {s.label ?? platformName(s.platform)}
                <em>adding…</em>
              </span>
            ) : (
              <button
                type="button"
                className="sd-source-in"
                aria-pressed={s.platform === selected}
                title={s.from && s.to ? `${short(s.from)} to ${short(s.to)}` : undefined}
                onClick={() => onSelect(s.platform === selected ? null : s.platform)}
              >
                <PlatformMark platform={s.platform as PlatformId} size={12} />
                {s.label ?? platformName(s.platform)}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
