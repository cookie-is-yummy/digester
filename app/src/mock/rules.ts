import type { RuleRecord, RuleTemplate } from '../rules/types';

/*
 * Stand-in rules, scheduled tasks and templates for the playground, as in
 * rules.svg: what a device starts with before anything is kept
 * (createLocalRulesStore's seed), plus one of each status and a finished
 * one-off. Made up; no real person's data. Projects and chats are the
 * workspace seed's (mock/workspace.ts).
 */

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

/** The next time at `hour`:00 on one of `days` (0 is Sunday; any day without them), from now. */
function nextAt(hour: number, days?: number[]): string {
  const now = new Date();
  for (let k = 0; k <= 7; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, hour);
    if (d > now && (!days || days.includes(d.getDay()))) return d.toISOString();
  }
  return now.toISOString();
}

type Seed = Omit<RuleRecord, 'createdAt' | 'updatedAt' | 'createdBy' | 'source'> & {
  age: number;
  createdBy?: RuleRecord['createdBy'];
  source?: RuleRecord['source'];
};

const rule = ({ age, createdBy = 'user', source = 'self', ...rest }: Seed): RuleRecord => ({
  ...rest,
  source,
  createdBy,
  createdAt: daysAgo(age),
  updatedAt: daysAgo(Math.max(0, age - 3)),
});

export const RULES_SEED: RuleRecord[] = [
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
    age: 40,
  }),
  rule({
    id: 'rul_themes',
    kind: 'task',
    title: 'Theme and focus updates',
    text: 'You are my theme updater. Take the latest session information and organise it into categories, noting which themes are growing, which are fading and where my focus seems to be drifting.',
    when: { type: 'schedule', cron: '0 8 * * *' },
    status: 'active',
    projectId: 'life',
    unseen: 1,
    nextRunAt: nextAt(8),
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
    unseen: 0,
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
    unseen: 0,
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
    lastRunAt: daysAgo(3),
    age: 9,
  }),
];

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
