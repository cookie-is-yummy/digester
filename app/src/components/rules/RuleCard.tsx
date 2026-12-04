import type { RuleCardData, RuleFlag } from './types';
import './RuleCard.css';

export type RuleCardProps = {
  rule: RuleCardData;
  onOpen?: (id: string) => void;
};

/** What a flag says, for its tooltip and screen readers. */
export function flagLabel(flag: RuleFlag, rule: RuleCardData): string {
  if (flag === 'new') return rule.unseen === 1 ? '1 new entry' : `${rule.unseen} new entries`;
  if (flag === 'inactive') return `${rule.status}, not running`;
  return rule.status;
}

/**
 * One rule or scheduled task, as in rules.svg: its title with its flags at
 * the right (orange: paused or on hold; the text's colour: turned off;
 * blue, rightmost: new entries; both when both are so), two lines of its
 * prompt, and under them whether it's running, when it runs, and its project.
 */
export function RuleCard({ rule, onOpen }: RuleCardProps) {
  const labels = rule.flags.map((f) => flagLabel(f, rule));
  return (
    <button type="button" className="sd-rule-card" onClick={() => onOpen?.(rule.id)}>
      <span className="sd-rule-card__head">
        <span className="sd-rule-card__title">{rule.title}</span>
        {rule.flags.length > 0 && (
          <span className="sd-rule-card__flags" title={labels.join(' · ')} aria-hidden="true">
            {rule.flags.map((f) => (
              <span key={f} className="sd-rule-card__flag" data-flag={f} />
            ))}
          </span>
        )}
        {labels.length > 0 && <span className="sd-visually-hidden">, {labels.join(', ')}</span>}
      </span>
      <span className="sd-rule-card__text">{rule.text}</span>
      <span className="sd-rule-card__meta">
        <span className="sd-rule-card__when">
          <span title={rule.statusNote}>{rule.status}</span>
          {rule.statusNote && <span className="sd-visually-hidden"> ({rule.statusNote})</span>}
          <span className="sd-rule-card__dot" aria-hidden="true">·</span>
          <span className="sd-visually-hidden">, </span>
          <span className="sd-rule-card__schedule">{rule.when}</span>
        </span>
        {rule.project && (
          <span className="sd-rule-card__project">
            <span className="sd-visually-hidden">, in </span>
            {rule.project}
          </span>
        )}
      </span>
    </button>
  );
}
