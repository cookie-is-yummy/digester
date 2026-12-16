import type { RuleCardData, RuleDetailData, RuleFlag, RunRowData, TemplateCardData } from '../components/rules/types';
import type { ScheduledItemData } from '../components/projects/types';
import { describeNextEvent, describeTrigger, isTimed } from './describe';
import type { IntegrationInfo, RuleRecord, RuleRun, RuleStatus, RuleTemplate } from './types';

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
const STOPPED: ReadonlySet<RuleStatus> = new Set(['paused', 'on_hold']);

/**
 * Its state's flag, if it isn't running: orange if it's paused or on hold,
 * the text's colour if the app turned it off (none if it's running, or a
 * one-off that's done). Then blue if it has new entries, whatever its state:
 * they are still there to read.
 */
export function ruleFlags(rule: RuleRecord): RuleFlag[] {
  const flags: RuleFlag[] = [];
  if (rule.status === 'turned_off') flags.push('off');
  else if (STOPPED.has(rule.status)) flags.push('inactive');
  if (rule.unseen > 0) flags.push('new');
  return flags;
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
    flags: ruleFlags(rule),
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

/* ---------- A rule's page ---------- */

const DAY_MS = 86_400_000;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today at 8:55 PM", "Yesterday at…", "Tomorrow at…", "Nov 29 at…" (with the year if it isn't this one). */
export function dayAndTime(at: Date, now: Date = new Date()): string {
  const days = Math.round((dayStart(at) - dayStart(now)) / DAY_MS);
  const day =
    days === 0 ? 'Today'
    : days === -1 ? 'Yesterday'
    : days === 1 ? 'Tomorrow'
    : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(at.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  return `${day} at ${at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

const lowerFirst = (s: string) => (/^(Today|Yesterday|Tomorrow) /.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const sentence = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The line under a rule's title: when it runs next, or why it doesn't. */
export function nextLine(rule: RuleRecord, now: Date = new Date()): string {
  if (rule.status === 'completed') {
    const ran = rule.lastRunAt ? `Ran ${lowerFirst(dayAndTime(new Date(rule.lastRunAt), now))}` : 'Done';
    return rule.statusNote ? `${ran}. ${rule.statusNote}.` : ran;
  }
  if (rule.status !== 'active') return rule.statusNote ? `${STATUS_LABEL[rule.status]}: ${sentence(rule.statusNote)}` : STATUS_LABEL[rule.status];
  if (rule.nextRunAt) return `Next run: ${lowerFirst(dayAndTime(new Date(rule.nextRunAt), now))}`;
  const event = describeNextEvent(rule.when);
  return event ? `Next run: ${event}` : 'Not scheduled';
}

export type RuleDetailLookups = {
  projectName: (id: string) => string | undefined;
  integrations: readonly IntegrationInfo[];
  permissions: readonly { id: string; name: string; description?: string }[];
  now?: Date;
};

export function toRuleDetail(rule: RuleRecord, { projectName, integrations, permissions, now = new Date() }: RuleDetailLookups): RuleDetailData {
  const integration = (id: string) => integrations.find((i) => i.id === id);
  const project = rule.projectId ? projectName(rule.projectId) : undefined;
  const permission = permissions.find((p) => p.id === rule.permission) ?? { id: rule.permission, name: rule.permission };
  return {
    id: rule.id,
    title: rule.title,
    kindLabel: rule.kind === 'task' ? 'Scheduled task' : 'Rule',
    text: rule.text,
    status: STATUS_LABEL[rule.status],
    active: rule.status === 'active',
    // One waiting for its YES starts from its preview, once that's been shown.
    canToggle: rule.status !== 'completed' && !(rule.status === 'on_hold' && rule.preview),
    canRun: rule.status !== 'on_hold' && rule.status !== 'completed',
    ...(rule.status === 'on_hold' && rule.preview ? { preview: rule.preview.text } : {}),
    next: nextLine(rule, now),
    repeats: describeTrigger(rule.when, now),
    ...(project && rule.projectId ? { project: { id: rule.projectId, name: project } } : {}),
    permission,
    allowed: rule.allowed.map((a) => {
      const info = integration(a.integration);
      return {
        id: a.id,
        integration: info?.name ?? a.integration,
        integrationId: a.integration,
        action: info?.actions.find((x) => x.id === a.action)?.label ?? a.action,
      };
    }),
    connectors: rule.connectors.map((id) => {
      const info = integration(id);
      return { id, name: info?.name ?? id, ...(info?.description ? { description: info.description } : {}) };
    }),
  };
}

/** `integrations` names what a waiting run asks to use. */
export function toRunRow(run: RuleRun, integrations: readonly IntegrationInfo[], now: Date = new Date()): RunRowData {
  const at = new Date(run.firedAt);
  const info = run.request && integrations.find((i) => i.id === run.request?.integration);
  const request = run.request && {
    integration: info?.name ?? run.request.integration,
    integrationId: run.request.integration,
    action: info?.actions.find((a) => a.id === run.request?.action)?.label ?? run.request.action,
    detail: run.request.detail,
  };
  return {
    id: run.id,
    when: dayAndTime(at, now),
    at: at.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
    status: run.status,
    isNew: !run.seen && run.status !== 'running',
    ...(run.status === 'failed' ? { line: run.error ?? 'It failed.' }
      : run.status === 'unconfirmed' ? { line: run.error ?? 'Delivery unconfirmed.' }
      : request ? { line: request.detail, request }
      : run.summary ? { line: run.summary } : {}),
  };
}

/** A project's rule or task, as its "Rules and tasks" dialog lists it. */
export function scheduledItem(rule: RuleRecord): ScheduledItemData {
  return {
    id: rule.id,
    title: rule.title,
    when: describeTrigger(rule.when),
    timed: isTimed(rule.when),
    status: STATUS_LABEL[rule.status],
    tone: rule.status === 'active' ? 'ok' : STOPPED.has(rule.status) ? 'inactive' : 'muted',
  };
}

/** "2 rules", "1 task", "1 rule, 2 tasks": beside "Rules and tasks" on a project's page. */
export function rulesCountLabel(rules: readonly RuleRecord[]): string | undefined {
  const count = (kind: RuleRecord['kind'], word: string) => {
    const n = rules.filter((r) => r.kind === kind).length;
    return n ? `${n} ${word}${n === 1 ? '' : 's'}` : '';
  };
  return [count('rule', 'rule'), count('task', 'task')].filter(Boolean).join(', ') || undefined;
}
