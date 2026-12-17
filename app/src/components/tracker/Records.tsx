import type { Section, TrackerRecord } from '../../tracker/types';

/*
 * Records, as small cards: what it was, the record itself large, and when
 * or what. A record on one day opens that day. Estimated records say so
 * ("~", and why on hover). Wording stays descriptive: a record, not a verdict.
 */

export function Records({ records, onOpenDay }: { records: Section<TrackerRecord[]>; onOpenDay: (date: string) => void }) {
  if (records.status === 'pending')
    return (
      <div className="sd-records" aria-busy="true">
        <ul className="sd-records__grid" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="sd-record sd-record--ghost" />
          ))}
        </ul>
        <p className="sd-tracker__pending">{records.reason}</p>
      </div>
    );
  if (!records.data.length) return <p className="sd-tracker__empty">No records with these filters.</p>;
  return (
    <ul className="sd-records__grid">
      {records.data.map((r) => {
        const body = (
          <>
            <span className="sd-record__label">{r.label}</span>
            <span className="sd-record__value">
              {r.estimated && <span title="Estimated: sessions are worked out from the gaps between what you watched">~</span>}
              {r.value}
            </span>
            {r.detail && <span className="sd-record__detail">{r.detail}</span>}
          </>
        );
        return (
          <li key={r.id}>
            {r.date ? (
              <button
                type="button"
                className="sd-record"
                data-record={r.id}
                onClick={() => onOpenDay(r.date!)}
                aria-label={`${r.label}: ${r.value}${r.detail ? `, ${r.detail}` : ''}. Open that day`}
              >
                {body}
              </button>
            ) : (
              <div className="sd-record" data-record={r.id}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
