import type { RuleEvent, RuleKind, RuleOrigin, RuleRecord, RuleSource, RuleStatus, RuleTemplate, RuleTrigger, RulesEvent } from './types';

/*
 * Rules and templates as they come from a store, checked: whatever came back
 * (from the backend, or kept on this device by an older version of the app),
 * only well-formed records reach the page. A record that can't be read is
 * left out rather than shown half-made.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const time = (v: unknown): string | undefined => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : undefined);

const STATUSES: readonly RuleStatus[] = ['active', 'paused', 'on_hold', 'turned_off', 'completed'];
const SOURCES: readonly RuleSource[] = ['chat', 'self'];
const KINDS: readonly RuleKind[] = ['rule', 'task'];
const ORIGINS: readonly RuleOrigin[] = ['user', 'agent', 'default', 'template'];
const EVENTS: readonly RuleEvent[] = ['email.received', 'calendar.changed', 'item.saved', 'session.ended'];

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);

function toTrigger(v: unknown): RuleTrigger | null {
  if (!isObj(v)) return null;
  switch (v.type) {
    case 'once': {
      const at = time(v.at);
      return at ? { type: 'once', at } : null;
    }
    case 'schedule': {
      const cron = str(v.cron);
      if (!cron) return null;
      const timezone = str(v.timezone);
      return { type: 'schedule', cron, ...(timezone ? { timezone } : {}) };
    }
    case 'random':
      return typeof v.perWeek === 'number' && v.perWeek > 0 && v.perWeek <= 100 ? { type: 'random', perWeek: Math.round(v.perWeek) } : null;
    case 'input_event': {
      const event = oneOf(EVENTS, v.event);
      return event ? { type: 'input_event', event } : null;
    }
    case 'deadline': {
      const offset = str(v.offset);
      return offset ? { type: 'deadline', offset } : null;
    }
    default:
      return null;
  }
}

export function toRuleRecord(v: unknown): RuleRecord | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  const kind = oneOf(KINDS, v.kind);
  const when = toTrigger(v.when);
  // The contract's draft is a rule waiting for its preview to be confirmed: on hold, here.
  const status = v.status === 'draft' ? 'on_hold' : oneOf(STATUSES, v.status);
  const createdAt = time(v.createdAt);
  if (!id || !title || !kind || !when || !status || !createdAt) return null;
  const templateId = str(v.templateId);
  const chatId = str(v.chatId);
  const statusNote = str(v.statusNote);
  const lastRunAt = time(v.lastRunAt);
  const nextRunAt = time(v.nextRunAt);
  return {
    id,
    kind,
    title,
    text: typeof v.text === 'string' ? v.text : '',
    when,
    status,
    ...(statusNote ? { statusNote } : {}),
    source: oneOf(SOURCES, v.source) ?? (chatId ? 'chat' : 'self'),
    ...(chatId ? { chatId } : {}),
    projectId: str(v.projectId),
    unseen: typeof v.unseen === 'number' && v.unseen > 0 ? Math.floor(v.unseen) : 0,
    createdBy: oneOf(ORIGINS, v.createdBy) ?? 'user',
    ...(templateId ? { templateId } : {}),
    ...(lastRunAt ? { lastRunAt } : {}),
    ...(nextRunAt ? { nextRunAt } : {}),
    createdAt,
    updatedAt: time(v.updatedAt) ?? createdAt,
  };
}

export function toRuleTemplate(v: unknown): RuleTemplate | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  const kind = oneOf(KINDS, v.kind);
  const when = toTrigger(v.when);
  if (!id || !title || !kind || !when) return null;
  return {
    id,
    kind,
    title,
    description: typeof v.description === 'string' ? v.description : '',
    text: typeof v.text === 'string' ? v.text : '',
    when,
    icon: str(v.icon) ?? '',
  };
}

/** A list of records, each checked, from `{ "<key>": [...] }` or a bare array. */
export function toList<T>(v: unknown, key: string, read: (row: unknown) => T | null): T[] {
  const rows = Array.isArray(v) ? v : isObj(v) && Array.isArray(v[key]) ? (v[key] as unknown[]) : [];
  return rows.flatMap((row) => {
    const record = read(row);
    return record ? [record] : [];
  });
}

export function toRulesEvent(v: unknown): RulesEvent | null {
  if (!isObj(v)) return null;
  if (v.type === 'rule') {
    const rule = toRuleRecord(v.rule);
    return rule ? { type: 'rule', rule } : null;
  }
  if (v.type === 'rule.removed') {
    const id = str(v.id);
    return id ? { type: 'rule.removed', id } : null;
  }
  return null;
}
