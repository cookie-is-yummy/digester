import type { RuleCardData, RuleFlag, TemplateCardData } from '../components/rules/types';
import { describeTrigger, isTimed } from './describe';
import type { RuleRecord, RuleStatus, RuleTemplate } from './types';

/*
 * Kept rules and templates as the Rules page's cards show them.
 */

export const STATUS_LABEL: Record<RuleStatus, string> = {
  active: 'Active',
  paused: 'Paused',
  on_hold: 'On hold',
  turned_off: 'Turned off',
  completed: 'Completed',
};

/** Not running, and not because it's done: orange. */
const STOPPED: ReadonlySet<RuleStatus> = new Set(['paused', 'on_hold', 'turned_off']);

/**
 * New entries come first (blue), whether or not it's running now: they are
 * still there to read. Otherwise orange if it isn't running (paused, on hold
 * or turned off), and nothing if it is (or it's a one-off that's done).
 */
export function ruleFlag(rule: RuleRecord): RuleFlag {
  if (rule.unseen > 0) return 'new';
  if (STOPPED.has(rule.status)) return 'inactive';
  return null;
}

/** `projectName` names a project by its id (unknown ones aren't shown). */
export function toRuleCard(rule: RuleRecord, projectName: (id: string) => string | undefined): RuleCardData {
  return {
    id: rule.id,
    title: rule.title,
    text: rule.text,
    status: STATUS_LABEL[rule.status],
    statusNote: rule.statusNote,
    when: describeTrigger(rule.when),
    project: rule.projectId ? projectName(rule.projectId) : undefined,
    flag: ruleFlag(rule),
    unseen: rule.unseen,
  };
}

export function toTemplateCard(template: RuleTemplate): TemplateCardData {
  return {
    id: template.id,
    title: template.title,
    description: template.description,
    when: describeTrigger(template.when),
    timed: isTimed(template.when),
    icon: template.icon,
  };
}
