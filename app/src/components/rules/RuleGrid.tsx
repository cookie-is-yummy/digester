import type { ReactNode } from 'react';
import { RuleCard } from './RuleCard';
import { TemplateCard } from './TemplateCard';
import type { RuleCardData, TemplateCardData } from './types';
import './RuleGrid.css';

/** Cards two to a row, as in rules.svg; one to a row when the page is narrow. */
export function CardGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul className="sd-rule-grid" aria-label={label}>
      {children}
    </ul>
  );
}

export type RuleGridProps = {
  rules: readonly RuleCardData[];
  onOpen?: (id: string) => void;
  /** Shown instead when there are none. */
  empty?: ReactNode;
};

/** The person's rules and tasks ("Yours"). */
export function RuleGrid({ rules, onOpen, empty = 'No rules or scheduled tasks yet. Start one from a template, or ask for one in a chat.' }: RuleGridProps) {
  if (rules.length === 0) return <p className="sd-rules__note">{empty}</p>;
  return (
    <CardGrid label="Your rules and scheduled tasks">
      {rules.map((rule) => (
        <li key={rule.id} className="sd-rule-grid__cell">
          <RuleCard rule={rule} onOpen={onOpen} />
        </li>
      ))}
    </CardGrid>
  );
}

export type TemplateGridProps = {
  templates: readonly TemplateCardData[];
  onUse?: (id: string) => void;
  empty?: ReactNode;
};

/** Ready-made rules and tasks to start from ("Templates"). */
export function TemplateGrid({ templates, onUse, empty = 'No templates to show.' }: TemplateGridProps) {
  if (templates.length === 0) return <p className="sd-rules__note">{empty}</p>;
  return (
    <CardGrid label="Templates">
      {templates.map((template) => (
        <li key={template.id} className="sd-rule-grid__cell">
          <TemplateCard template={template} onUse={onUse} />
        </li>
      ))}
    </CardGrid>
  );
}
