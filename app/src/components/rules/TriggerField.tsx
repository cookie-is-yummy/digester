import { DAY_NAMES, EVENT_NAMES, describeCron, ordinal } from '../../rules/describe';
import { DEFAULT_SCHEDULE, cronOf, parseCron, scheduleOf, scheduleTrigger, type Frequency, type Schedule } from '../../rules/schedule';
import type { RuleEvent, RuleTrigger } from '../../rules/types';
import { SelectField } from './SelectField';

/*
 * When a rule runs, as the editor sets it: the kind of trigger, then what
 * that kind needs (a frequency and a time; how often; which event; how long
 * before a deadline; a date). A schedule the editor can't show is kept as it
 * is until the person picks a frequency.
 */

const KINDS: { id: RuleTrigger['type']; label: string; description: string }[] = [
  { id: 'schedule', label: 'Schedule', description: 'At set times' },
  { id: 'random', label: 'Random times', description: 'A number of times a week, whenever' },
  { id: 'input_event', label: 'When something happens', description: 'An email, a calendar change, a save' },
  { id: 'deadline', label: 'Before a deadline', description: 'Deadlines found in what you save' },
  { id: 'once', label: 'Once', description: 'At one time, then it’s done' },
];

const FREQUENCIES: { id: Frequency; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekdays', label: 'Weekdays' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

const PER_WEEK = [1, 2, 3, 5, 7, 10, 14];
const DAYS_BEFORE = [0, 1, 2, 3, 5, 7, 14];

const pad = (n: number) => String(n).padStart(2, '0');

/** A local "YYYY-MM-DDTHH:MM" for a datetime field, and back. */
const localInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Tomorrow at 9:00 AM. */
function tomorrowMorning(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 9).toISOString();
}

/** What a rule switched to another kind of trigger starts with. */
export function startTrigger(type: RuleTrigger['type']): RuleTrigger {
  switch (type) {
    case 'schedule':
      return scheduleTrigger(cronOf(DEFAULT_SCHEDULE));
    case 'random':
      return { type, perWeek: 5 };
    case 'input_event':
      return { type, event: 'item.saved' };
    case 'deadline':
      return { type, offset: '-P3D' };
    case 'once':
      return { type, at: tomorrowMorning() };
  }
}

const daysOf = (offset: string) => {
  const m = /^-P(\d+)([DW])$/.exec(offset);
  return m ? +m[1] * (m[2] === 'W' ? 7 : 1) : 3;
};

export type TriggerFieldProps = {
  value: RuleTrigger;
  onChange: (when: RuleTrigger) => void;
  /** "task" or "rule", for the custom schedule's note. */
  noun: string;
  /** The triggers on offer, when not all are (the backend serves only some). The one it has is always shown. */
  offered?: TriggerOffer;
};

/** Which kinds of trigger, and which events, the editor offers. */
export type TriggerOffer = { kinds?: readonly RuleTrigger['type'][]; events?: readonly RuleEvent[] };

export function TriggerField({ value, onChange, noun, offered }: TriggerFieldProps) {
  const kinds = offered?.kinds ? KINDS.filter((k) => k.id === value.type || offered.kinds!.includes(k.id)) : KINDS;
  const events = (Object.keys(EVENT_NAMES) as RuleEvent[]).filter((e) => !offered?.events || offered.events.includes(e) || (value.type === 'input_event' && value.event === e));
  const custom = value.type === 'schedule' ? describeCron(value.cron) : null;
  const schedule = value.type === 'schedule' ? scheduleOf(value.cron) : null;
  // A custom schedule replaced by a frequency keeps its (first) time.
  const parts = value.type === 'schedule' && !schedule ? parseCron(value.cron) : null;
  const base = schedule ?? (parts ? { ...DEFAULT_SCHEDULE, hour: parts.hours[0], minute: parts.minute } : DEFAULT_SCHEDULE);
  const setSchedule = (change: Partial<Schedule>) => onChange(scheduleTrigger(cronOf({ ...base, ...change })));

  return (
    <div className="sd-rule-trigger">
      <div className="sd-rule-trigger__row">
        <SelectField
          field="repeats"
          label="Runs"
          value={value.type}
          options={kinds}
          width={240}
          onChange={(id) => id !== value.type && onChange(startTrigger(id as RuleTrigger['type']))}
        />
        {value.type === 'schedule' && (
          <>
            <SelectField
              label="Frequency"
              value={schedule?.frequency ?? 'custom'}
              placeholder="Custom"
              options={FREQUENCIES}
              width={150}
              onChange={(id) => setSchedule({ frequency: id as Frequency })}
            />
            {schedule?.frequency === 'weekly' && (
              <SelectField
                label="Day"
                value={String(schedule.day)}
                options={DAY_NAMES.map((d, k) => ({ id: String(k), label: d }))}
                width={150}
                onChange={(id) => setSchedule({ day: +id })}
              />
            )}
            {schedule?.frequency === 'monthly' && (
              <SelectField
                label="Date"
                value={String(schedule.date)}
                options={Array.from({ length: 28 }, (_, k) => ({ id: String(k + 1), label: `On the ${ordinal(k + 1)}` }))}
                width={150}
                onChange={(id) => setSchedule({ date: +id })}
              />
            )}
            {schedule && (
              <input
                className="sd-rule-field sd-rule-field--time"
                type="time"
                aria-label="Time"
                value={`${pad(schedule.hour)}:${pad(schedule.minute)}`}
                onChange={(e) => {
                  const [h, m] = e.target.value.split(':').map(Number);
                  if (Number.isFinite(h) && Number.isFinite(m)) setSchedule({ hour: h, minute: m });
                }}
              />
            )}
          </>
        )}
        {value.type === 'random' && (
          <SelectField
            label="How often"
            value={String(value.perWeek)}
            options={[...new Set([...PER_WEEK, value.perWeek])].sort((a, b) => a - b).map((n) => ({ id: String(n), label: `${n} ${n === 1 ? 'time' : 'times'} a week` }))}
            width={170}
            onChange={(id) => onChange({ type: 'random', perWeek: +id })}
          />
        )}
        {value.type === 'input_event' && (
          <SelectField
            label="Event"
            value={value.event}
            options={events.map((e) => ({ id: e, label: EVENT_NAMES[e] }))}
            width={220}
            onChange={(id) => onChange({ type: 'input_event', event: id as RuleEvent })}
          />
        )}
        {value.type === 'deadline' && (
          <SelectField
            label="How long before"
            value={String(daysOf(value.offset))}
            options={[...new Set([...DAYS_BEFORE, daysOf(value.offset)])].sort((a, b) => a - b).map((n) => ({ id: String(n), label: n === 0 ? 'On the day' : `${n} ${n === 1 ? 'day' : 'days'} before` }))}
            width={160}
            onChange={(id) => onChange({ type: 'deadline', offset: `-P${id}D` })}
          />
        )}
        {value.type === 'once' && (
          <input
            className="sd-rule-field sd-rule-field--when"
            type="datetime-local"
            aria-label="When"
            value={localInput(value.at)}
            onChange={(e) => {
              const d = new Date(e.target.value);
              if (!Number.isNaN(d.getTime())) onChange({ type: 'once', at: d.toISOString() });
            }}
          />
        )}
      </div>
      {value.type === 'schedule' && !schedule && (
        <p className="sd-rule-form__hint">
          This {noun} has a custom schedule{custom ? ` (${custom.charAt(0).toLowerCase()}${custom.slice(1)})` : ''} that can’t be edited here. Choosing a frequency will replace it.
        </p>
      )}
    </div>
  );
}
