import { parseCron } from '../rules/schedule';
import type { RunOutcome } from '../rules/stores';
import { DEFAULT_ACCESS, DEFAULT_NOTIFY, type RuleRecord, type RuleRun, type RuleTemplate, type RuleTrigger, type RunRequest } from '../rules/types';

/*
 * Stand-in rules, scheduled tasks and templates for the playground, as in
 * rules.svg: what a device starts with before anything is kept
 * (createLocalRulesStore's seed), plus one of each status and a finished
 * one-off. Made up; no real person's data. Projects and chats are the
 * workspace seed's (mock/workspace.ts).
 */

export const DAY = 86_400_000;
export const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

/** The next time at `hour`:00 on one of `days` (0 is Sunday; any day without them), from now. */
export function nextAt(hour: number, days?: number[]): string {
  const now = new Date();
  for (let k = 0; k <= 7; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, hour);
    if (d > now && (!days || days.includes(d.getDay()))) return d.toISOString();
  }
  return now.toISOString();
}

export type RuleSeed = Omit<
  RuleRecord,
  'createdAt' | 'updatedAt' | 'createdBy' | 'source' | 'permission' | 'allowed' | 'connectors' | 'access' | 'notify'
> &
  Partial<Pick<RuleRecord, 'createdBy' | 'source' | 'permission' | 'connectors'>> & {
    access?: Partial<RuleRecord['access']>;
    notify?: Partial<RuleRecord['notify']>;
    age: number;
    /** Actions it may take without asking, as "integration action". */
    allow?: string[];
  };

export const rule = ({ age, createdBy = 'user', source = 'self', permission = 'manual', allow = [], connectors, access, notify, ...rest }: RuleSeed): RuleRecord => {
  const allowed = allow.map((pair, k) => {
    const [integration, action] = pair.split(' ');
    return { id: `${rest.id}_allow${k}`, integration, action };
  });
  return {
    ...rest,
    source,
    createdBy,
    permission,
    ...(rest.kind === 'task' ? { model: rest.model ?? 'sonnet-5.5' } : {}),
    allowed,
    // The integrations it uses: those it may act through, unless given.
    connectors: connectors ?? [...new Set(allowed.map((a) => a.integration))],
    access: { ...DEFAULT_ACCESS, ...access },
    notify: { ...DEFAULT_NOTIFY, ...notify },
    createdAt: daysAgo(age),
    updatedAt: daysAgo(Math.max(0, age - 3)),
  };
};

const RULES: RuleRecord[] = [
  rule({
    id: 'rul_inspiration',
    kind: 'task',
    title: 'Weekly dose of inspiration',
    text: 'You are my weekly source of inspiration. Every Sunday, read what I saved and watched this week and find three things to take into my current art projects, with a line on why each one fits.',
    when: { type: 'schedule', cron: '0 10 * * 0' },
    status: 'active',
    projectId: 'art',
    unseen: 2,
    nextRunAt: nextAt(10, [0]),
    permission: 'auto',
    model: 'opus-5.5',
    allow: ['boards board.add', 'email email.send'],
    access: { outside: true },
    notify: { on: true },
    age: 40,
  }),
  rule({
    id: 'rul_themes',
    kind: 'task',
    title: 'Theme and focus updates',
    text: 'You are my theme updater. Take the latest session information and organise it into categories, noting which themes are growing, which are fading and where my focus seems to be drifting.',
    when: { type: 'schedule', cron: '0 8,20 * * *' },
    status: 'active',
    projectId: 'life',
    unseen: 1,
    nextRunAt: nextAt(new Date().getHours() < 20 ? 20 : 8),
    permission: 'auto',
    allow: ['context context.add'],
    age: 39,
    createdBy: 'default',
  }),
  rule({
    id: 'rul_bursts',
    kind: 'task',
    title: 'Random bursts',
    text: 'You are my history librarian. Find something I watched in the past that might be relevant to me now, and bring it back with a sentence on why it came up.',
    when: { type: 'random', perWeek: 10 },
    status: 'active',
    projectId: 'art',
    unseen: 3,
    nextRunAt: new Date(Date.now() + 5 * 3_600_000).toISOString(),
    allow: ['boards board.add'],
    access: { shared: true },
    age: 30,
  }),
  rule({
    id: 'rul_email',
    kind: 'task',
    title: 'Email context manager',
    text: 'You are my inbox manager. Every time an email is received, look for useful context in what I have saved and watched and add it to my personal context. Never reply or forward anything.',
    when: { type: 'input_event', event: 'email.received' },
    status: 'active',
    projectId: 'life',
    unseen: 5,
    permission: 'auto',
    allow: ['context context.add'],
    connectors: ['email', 'context'],
    age: 28,
    createdBy: 'default',
  }),
  rule({
    id: 'rul_calendar',
    kind: 'task',
    title: 'Calendar context manager',
    text: 'You are my calendar manager. Every time an event is created or changed, find saved items that relate to it and add them to my personal context before the event starts.',
    when: { type: 'input_event', event: 'calendar.changed' },
    status: 'active',
    projectId: 'life',
    unseen: 1,
    allow: ['google_calendar calendar.read_events', 'context context.add'],
    age: 28,
  }),
  rule({
    id: 'rul_deadlines',
    kind: 'rule',
    title: 'Opportunity deadlines',
    text: 'Put the opportunities I save (applications, open calls, competitions) on my calendar, three days before each deadline.',
    when: { type: 'deadline', offset: '-P3D' },
    status: 'active',
    source: 'chat',
    chatId: 'r1',
    projectId: 'work',
    unseen: 0,
    allow: ['google_calendar calendar.create_event'],
    notify: { on: true, email: true },
    age: 20,
  }),
  rule({
    id: 'rul_reading',
    kind: 'rule',
    title: 'Friday reading list',
    text: 'Every Friday evening, email me the five articles I saved this week that I haven’t opened yet.',
    when: { type: 'schedule', cron: '0 17 * * 5' },
    status: 'on_hold',
    statusNote: 'Waiting for you to confirm its first email',
    projectId: 'life',
    unseen: 0,
    connectors: ['email'],
    age: 2,
    createdBy: 'template',
  }),
  rule({
    id: 'rul_ads',
    kind: 'task',
    title: 'Advertisement suggestions',
    text: 'You are my source of inspiration for a commercial advertisement project. Find relevant media in what I have saved and in outside results, and file the strongest five to the project’s board.',
    when: { type: 'schedule', cron: '0 9 * * *' },
    status: 'paused',
    source: 'chat',
    chatId: 'c1',
    projectId: 'work',
    unseen: 1,
    allow: ['boards board.add'],
    access: { outside: true },
    age: 18,
  }),
  rule({
    id: 'rul_trends',
    kind: 'task',
    title: 'Social media competition',
    text: 'You are my Instagram analyser. Find the most recent trends in my niche from what I have watched, and sum up what the leading posts have in common.',
    when: { type: 'schedule', cron: '0 10 * * 6' },
    status: 'turned_off',
    statusNote: 'It reached this month’s credit cap',
    source: 'chat',
    chatId: 'r6',
    projectId: 'work',
    unseen: 1,
    permission: 'auto',
    model: 'opus-5.5',
    allow: ['documents document.append'],
    access: { outside: true },
    age: 15,
  }),
  rule({
    id: 'rul_gifts',
    kind: 'rule',
    title: 'Gift ideas for the holidays',
    text: 'Email me five gift ideas from the products I’ve saved, once, before the holidays.',
    when: { type: 'once', at: new Date(new Date(Date.now() - 3 * DAY).setHours(9, 0, 0, 0)).toISOString() },
    status: 'completed',
    statusNote: 'Sent by email',
    projectId: 'life',
    unseen: 0,
    allow: ['email email.send'],
    age: 9,
  }),
];

/*
 * Each rule's past runs: at the times its trigger would have fired, newest
 * first, the newest `unseen` of them not opened yet. What they did is made
 * up, a line each, cycling through the rule's lines below.
 */

const SUMMARIES: Record<string, string[]> = {
  rul_inspiration: ['Found 3 things for Art', 'Found 3 things for Art, one from outside your feed', 'Found 2 things for Art'],
  rul_themes: ['Ceramics is growing; street photography is fading', 'No change in your themes', 'Your focus is drifting toward film cameras', 'Updated 4 themes'],
  rul_bursts: ['Brought back a glazing video from March', 'Brought back a post a friend sent in June', 'Brought back a studio tour from last year'],
  rul_email: ['Added context for 2 emails', 'Added context for 1 email', 'Nothing to add for 3 emails'],
  rul_calendar: ['Added 3 saved items to “Studio visit”', 'Added 1 saved item to “Portfolio review”'],
  rul_deadlines: ['Put the residency open call on your calendar', 'Put 2 deadlines on your calendar'],
  rul_ads: ['Filed 5 posts to the campaign board', 'Filed 4 posts to the campaign board'],
  rul_trends: ['Summed up 6 trends in ceramics content', 'Summed up 4 trends in ceramics content'],
  rul_gifts: ['Sent 5 gift ideas by email'],
};

/** Runs that failed, by rule: how many runs back, and why. */
const FAILURES: Record<string, { at: number; error: string }[]> = {
  rul_trends: [{ at: 0, error: 'Stopped: this month’s credit cap was reached.' }],
  rul_email: [{ at: 4, error: 'Couldn’t reach your inbox. It’s connected again now.' }],
};

/** Up to `count` times before `before` that `when` would have fired, newest first. */
function pastTimes(when: RuleTrigger, before: Date, count: number, seed: number): Date[] {
  const out: Date[] = [];
  const at = (d: Date) => out.length < count && d < before && out.push(d);
  switch (when.type) {
    case 'once':
      at(new Date(when.at));
      break;
    case 'schedule': {
      const p = parseCron(when.cron);
      for (let k = 0; p && k < 120 && out.length < count; k++) {
        const day = new Date(before.getFullYear(), before.getMonth(), before.getDate() - k);
        if (p.days && !p.days.includes(day.getDay())) continue;
        if (p.date !== null && day.getDate() !== p.date) continue;
        [...p.hours].reverse().forEach((h) => at(new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, p.minute)));
      }
      break;
    }
    default: {
      // Random times and events: irregular gaps, the same on every load.
      const hours = when.type === 'random' ? (7 * 24) / when.perWeek : when.type === 'deadline' ? 24 * 9 : 14;
      let t = before.getTime();
      for (let k = 0; k < count; k++) {
        const jitter = 0.45 + (((seed * 31 + k * 17) % 11) / 10);
        t -= hours * jitter * 3_600_000;
        at(new Date(Math.round(t / 60_000) * 60_000));
      }
    }
  }
  return out;
}

/**
 * What runs of a rule that asks first (manual) stop to ask, until the
 * person allows it always. The calendar task's newest run is waiting.
 */
const REQUESTS: Record<string, Omit<RunRequest, 'id'>> = {
  rul_calendar: { integration: 'google_calendar', action: 'calendar.create_event', detail: 'Add “Bring the portfolio” to Friday’s studio visit' },
  rul_bursts: { integration: 'email', action: 'email.send', detail: 'Email you a glazing video you watched in March' },
};
const WAITING: Record<string, number> = { rul_calendar: 0 };

/** How many runs each rule shows (more than a page, for the email task). */
const RUN_COUNT: Record<string, number> = { rul_inspiration: 6, rul_themes: 12, rul_bursts: 9, rul_email: 26, rul_calendar: 7, rul_deadlines: 4, rul_ads: 5, rul_trends: 3, rul_gifts: 1 };

/** What a set of stand-in rules runs on: each rule's lines, its failures and what it stops to ask. */
export type RuleBookPlan = {
  rules: RuleRecord[];
  /** A line per run, cycled through, by rule id. */
  summaries: Record<string, string[]>;
  /** Runs that failed: how many runs back, and why. */
  failures?: Record<string, { at: number; error: string }[]>;
  /** What a rule that asks first stops to ask, until the person allows it always. */
  requests?: Record<string, Omit<RunRequest, 'id'>>;
  /** Which run back is waiting on its request, by rule id. */
  waiting?: Record<string, number>;
  /** How many runs each rule shows. */
  runCount: Record<string, number>;
};

/** The rules with when each last ran, their past runs, and what "Run now" comes back with on this device. */
export function buildRuleBook({ rules, summaries, failures = {}, requests = {}, waiting = {}, runCount }: RuleBookPlan): {
  seed: RuleRecord[];
  runs: RuleRun[];
  outcome: (r: RuleRecord) => RunOutcome;
} {
  const runs = rules.flatMap((r, i) => {
    const lines = summaries[r.id] ?? [];
    // A rule that's stopped ran last before it stopped.
    const before = r.status === 'active' ? new Date() : new Date(Date.now() - (r.status === 'completed' ? 0 : 4) * DAY);
    return pastTimes(r.when, before, runCount[r.id] ?? 0, i).map((firedAt, k): RuleRun => {
      const failure = failures[r.id]?.find((f) => f.at === k);
      const request = waiting[r.id] === k ? requests[r.id] : undefined;
      return {
        id: `${r.id}_run${k}`,
        ruleId: r.id,
        firedAt: firedAt.toISOString(),
        seen: k >= r.unseen,
        ...(failure ? { status: 'failed', error: failure.error }
          : request ? { status: 'waiting', request: { id: `${r.id}_req${k}`, ...request } }
          : { status: 'succeeded', ...(lines.length ? { summary: lines[k % lines.length] } : {}) }),
      };
    });
  });
  const seed = rules.map((r) => {
    const last = runs.find((run) => run.ruleId === r.id);
    return last && !r.lastRunAt ? { ...r, lastRunAt: last.firedAt } : r;
  });
  /*
   * What "Run now" comes back with: the rule's usual line, or, for one that asks first and isn't allowed what it
   * wants, its question.
   */
  const outcome = (r: RuleRecord): RunOutcome => {
    const ask = requests[r.id];
    if (ask && r.permission === 'manual' && !r.allowed.some((a) => a.integration === ask.integration && a.action === ask.action)) {
      return { status: 'waiting', request: ask };
    }
    const lines = summaries[r.id];
    return { status: 'succeeded', ...(lines ? { summary: lines[Math.floor(Math.random() * lines.length)] } : {}) };
  };
  return { seed, runs, outcome };
}

const BOOK = buildRuleBook({ rules: RULES, summaries: SUMMARIES, failures: FAILURES, requests: REQUESTS, waiting: WAITING, runCount: RUN_COUNT });
export const RULE_RUNS: RuleRun[] = BOOK.runs;
/** The seed, each rule with when it last ran. */
export const RULES_SEED: RuleRecord[] = BOOK.seed;
/** What "Run now" comes back with in the playground. */
export const mockRunOutcome = BOOK.outcome;

export const RULE_TEMPLATES: RuleTemplate[] = [
  {
    id: 'tpl_inspiration',
    kind: 'task',
    title: 'Weekly inspiration',
    description: 'Picks three things from the week’s saves to take into one of your projects, with why each one fits.',
    text: 'You are my weekly source of inspiration. Every week, read what I saved and watched and find three things to take into my current projects, with a line on why each one fits.',
    when: { type: 'schedule', cron: '0 10 * * 0' },
    icon: 'sparkle',
  },
  {
    id: 'tpl_themes',
    kind: 'task',
    title: 'Theme and focus updates',
    description: 'Sorts your latest sessions into themes and notes where your attention is drifting.',
    text: 'You are my theme updater. Take the latest session information and organise it into categories, noting which themes are growing, which are fading and where my focus seems to be drifting.',
    when: { type: 'schedule', cron: '0 8 * * *' },
    icon: 'target',
  },
  {
    id: 'tpl_resurface',
    kind: 'task',
    title: 'Random resurfacing',
    description: 'Brings back something you watched a while ago that fits what you’re working on now.',
    text: 'You are my history librarian. Find something I watched in the past that might be relevant to me now, and bring it back with a sentence on why it came up.',
    when: { type: 'random', perWeek: 5 },
    icon: 'shuffle',
  },
  {
    id: 'tpl_session',
    kind: 'task',
    title: 'Session digests',
    description: 'Writes a short digest of each scroll session and links it to the chats it touched on.',
    text: 'You are my session reviewer. After each scroll session, write a short digest of what I watched and link it to any chats it relates to.',
    when: { type: 'input_event', event: 'session.ended' },
    icon: 'digest',
  },
  {
    id: 'tpl_email',
    kind: 'task',
    title: 'Email context',
    description: 'Adds what you’ve saved that relates to new emails to your personal context. Never replies.',
    text: 'You are my inbox manager. Every time an email is received, look for useful context in what I have saved and watched and add it to my personal context. Never reply or forward anything.',
    when: { type: 'input_event', event: 'email.received' },
    icon: 'mail',
  },
  {
    id: 'tpl_calendar',
    kind: 'task',
    title: 'Calendar context',
    description: 'Gathers saved items that relate to your upcoming events, ready before they start.',
    text: 'You are my calendar manager. Every time an event is created or changed, find saved items that relate to it and add them to my personal context before the event starts.',
    when: { type: 'input_event', event: 'calendar.changed' },
    icon: 'calendar',
  },
  {
    id: 'tpl_deadlines',
    kind: 'rule',
    title: 'Deadline reminders',
    description: 'Puts the opportunities you save, like applications and open calls, on your calendar.',
    text: 'Put the opportunities I save (applications, open calls, competitions) on my calendar, three days before each deadline.',
    when: { type: 'deadline', offset: '-P3D' },
    icon: 'bell',
  },
  {
    id: 'tpl_trends',
    kind: 'task',
    title: 'Trend watch',
    description: 'Sums up what’s rising in the topics you follow, from your own feed and from outside it.',
    text: 'You are my trend watcher. Every Monday, sum up what is rising in the topics I follow, from what I watched and from outside results, and say which trends fit my projects.',
    when: { type: 'schedule', cron: '0 9 * * 1' },
    icon: 'trend',
  },
];
