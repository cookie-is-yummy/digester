import type { RuleCardData, RuleFlag, TemplateCardData } from '../components/rules/types';
import { describeTrigger, isTimed } from './describe';
import type { RuleRecord, RuleStatus, RuleTemplate } from './types';

/*
 * Kept rules and templates as the Rules page's cards show them.
 */

const STATUS: Record<RuleStatus, string> = { active: 'Active', paused: 'Inactive', draft: 'Draft' };

/**
 * New entries come first (blue), whether or not it's running now: they are
 * still there to read. Otherwise orange if it isn't running (paused, or a
 * draft not confirmed yet), and nothing if it is.
 */
export function ruleFlag(rule: RuleRecord): RuleFlag {
  if (rule.unseen > 0) return 'new';
  if (rule.status !== 'active') return 'inactive';
  return null;
}

/** Running ones first, then drafts, then paused ones; each in the order they were made. */
const RANK: Record<RuleStatus, number> = { active: 0, draft: 1, paused: 2 };

export function byStatusThenMade(a: RuleRecord, b: RuleRecord): number {
  return RANK[a.status] - RANK[b.status] || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

/** `projectName` names a project by its id (unknown ones aren't shown). */
export function toRuleCard(rule: RuleRecord, projectName: (id: string) => string | undefined): RuleCardData {
  return {
    id: rule.id,
    title: rule.title,
    text: rule.text,
    status: STATUS[rule.status],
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
