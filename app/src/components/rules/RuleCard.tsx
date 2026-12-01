import type { RuleCardData } from './types';
import './RuleCard.css';

export type RuleCardProps = {
  rule: RuleCardData;
  onOpen?: (id: string) => void;
};

/** What the flag says, for its tooltip and screen readers. */
export function flagLabel(rule: RuleCardData): string | null {
  if (rule.flag === 'new') return rule.unseen === 1 ? '1 new entry' : `${rule.unseen} new entries`;
  if (rule.flag === 'inactive') return 'Not running';
  if (rule.flag === 'off') return 'Turned off';
  return null;
}

/**
 * One rule or scheduled task, as in rules.svg: its title with the flag at
 * the right (blue: new entries; orange: not running), two lines of its
 * prompt, and under them whether it's running, when it runs, and its project.
 */
export function RuleCard({ rule, onOpen }: RuleCardProps) {
  const flag = flagLabel(rule);
  return (
    <button type="button" className="sd-rule-card" onClick={() => onOpen?.(rule.id)}>
      <span className="sd-rule-card__head">
        <span className="sd-rule-card__title">{rule.title}</span>
        <span className="sd-rule-card__flag" data-flag={rule.flag ?? undefined} title={flag ?? undefined} aria-hidden="true" />
        {flag && <span className="sd-visually-hidden">, {flag}</span>}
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
