import {
  DEFAULT_ACCESS, DEFAULT_NOTIFY,
  type AllowedAction, type RuleAccess, type RuleEvent, type RuleKind, type RuleNotify, type RuleOrigin, type RulePermission,
  type RuleRecord, type RuleRun, type RuleRunStatus, type RunRequest, type RunsPage, type RuleSource, type RuleStatus, type RuleTemplate, type RuleTrigger, type RulesEvent,
} from './types';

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
const PERMISSIONS: readonly RulePermission[] = ['manual', 'auto'];
const RUN_STATUSES: readonly RuleRunStatus[] = ['running', 'waiting', 'succeeded', 'failed', 'unconfirmed'];

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

function toAllowed(v: unknown): AllowedAction | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const integration = str(v.integration);
  const action = str(v.action);
  return id && integration && action ? { id, integration, action } : null;
}

function toAccess(v: unknown): RuleAccess {
  const o = isObj(v) ? v : {};
  return {
    history: bool(o.history, DEFAULT_ACCESS.history),
    outside: bool(o.outside, DEFAULT_ACCESS.outside),
    shared: bool(o.shared, DEFAULT_ACCESS.shared),
  };
}

function toNotify(v: unknown): RuleNotify {
  const o = isObj(v) ? v : {};
  return { on: bool(o.on, DEFAULT_NOTIFY.on), push: bool(o.push, DEFAULT_NOTIFY.push), email: bool(o.email, DEFAULT_NOTIFY.email) };
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.trim() !== ''))] : []);

export function toTrigger(v: unknown): RuleTrigger | null {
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
  const model = str(v.model);
  const preview = isObj(v.preview) && typeof v.preview.text === 'string' && v.preview.text.trim() ? { text: v.preview.text, seen: v.preview.seen === true } : undefined;
  return {
    id,
    kind,
    title,
    text: typeof v.text === 'string' ? v.text : '',
    when,
    status,
    ...(statusNote ? { statusNote } : {}),
    ...(preview && status === 'on_hold' ? { preview } : {}),
    source: oneOf(SOURCES, v.source) ?? (chatId ? 'chat' : 'self'),
    ...(chatId ? { chatId } : {}),
    projectId: str(v.projectId),
    unseen: typeof v.unseen === 'number' && v.unseen > 0 ? Math.floor(v.unseen) : 0,
    createdBy: oneOf(ORIGINS, v.createdBy) ?? 'user',
    ...(templateId ? { templateId } : {}),
    ...(lastRunAt ? { lastRunAt } : {}),
    ...(nextRunAt ? { nextRunAt } : {}),
    // Asking first is the safe default for a record that doesn't say.
    permission: oneOf(PERMISSIONS, v.permission) ?? 'manual',
    ...(model ? { model } : {}),
    allowed: toList(v.allowed, 'allowed', toAllowed),
    connectors: strings(v.connectors),
    access: toAccess(v.access),
    notify: toNotify(v.notify),
    createdAt,
    updatedAt: time(v.updatedAt) ?? createdAt,
  };
}

function toRequest(v: unknown): RunRequest | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const integration = str(v.integration);
  const action = str(v.action);
  const detail = str(v.detail);
  return id && integration && action && detail ? { id, integration, action, detail } : null;
}

/** A page of runs from `{ "runs": [...], "next": "..." }` (or a bare array: one page). */
export function toRunsPage(v: unknown): RunsPage {
  const next = isObj(v) ? str(v.next) : null;
  return { runs: toList(v, 'runs', toRuleRun), ...(next ? { next } : {}) };
}

export function toRuleRun(v: unknown): RuleRun | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const ruleId = str(v.ruleId);
  const firedAt = time(v.firedAt);
  const status = oneOf(RUN_STATUSES, v.status);
  if (!id || !ruleId || !firedAt || !status) return null;
  const summary = str(v.summary);
  const error = str(v.error);
  const request = toRequest(v.request);
  // A run can't wait without saying what for.
  if (status === 'waiting' && !request) return null;
  return {
    id,
    ruleId,
    firedAt,
    status,
    seen: bool(v.seen, true),
    ...(summary ? { summary } : {}),
    ...(error ? { error } : {}),
    ...(request && status === 'waiting' ? { request } : {}),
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
  if (v.type === 'resync') return { type: 'resync' };
  if (v.type === 'run') {
    const run = toRuleRun(v.run);
    return run ? { type: 'run', run } : null;
  }
  return null;
}
