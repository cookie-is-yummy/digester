import type { SettingName } from './useStoredSetting';
import type { TextSettingName } from './useStoredText';

/*
 * What Settings holds, as data: its sections (the list down the left), each
 * section's groups, and each group's rows. The dialog draws every row from
 * its kind, and its search reads the same words, so a setting added here is
 * shown and found with nothing else to change.
 *
 * A row marked `soon` is shown as it will be, and can't be used yet: it
 * says so ("Soon"), and what it waits for is in its `waits` (a row of
 * docs/12-app-backend.md or of A-013), for whoever builds it.
 */

export type SettingsSectionId =
  | 'account'
  | 'billing'
  | 'usage'
  | 'appearance'
  | 'playback'
  | 'notifications'
  | 'privacy'
  | 'agent'
  | 'plugins'
  | 'shortcuts'
  | 'apps'
  | 'demo'
  | 'developer';

/** What a button in Settings asks the app to do. */
export type SettingsAction = 'open-plugins' | 'open-context' | 'delete-history' | 'open-design-system';

type Base = {
  id: string;
  label: string;
  /** A muted line under the label. */
  description?: string;
  /** More words the search finds it by. */
  keywords?: string;
  /** Shown, and can't be used yet. */
  soon?: boolean;
  /** What it waits for (a backend row, an A-013 decision), for whoever builds it. Not shown. */
  waits?: string;
};

export type SettingsRow = Base &
  (
    | { kind: 'switch'; setting?: SettingName }
    | { kind: 'text'; setting: TextSettingName; placeholder?: string; maxLength?: number }
    | { kind: 'select'; setting: TextSettingName; options: readonly { value: string; label: string; soon?: boolean }[]; look?: 'menu' | 'segments' }
    | {
        kind: 'button';
        button: string;
        action?: SettingsAction;
        danger?: boolean;
        /** Beside its group's title rather than a row of its own (the search still lists it as a row). */ inHeading?: boolean;
      }
    | { kind: 'value'; value: string }
    | { kind: 'custom'; render: 'photo' | 'devices' | 'shortcuts' | 'accounts' | 'keys' }
  );

export type SettingsGroup = { id: string; title?: string; rows: readonly SettingsRow[] };

export type SettingsSection = {
  id: SettingsSectionId;
  label: string;
  /** Under the section's title. */
  intro?: string;
  groups: readonly SettingsGroup[];
};

/** The account's own details until there's sign-in (search-loop plan step 7): stand-ins. */
export const ACCOUNT = { name: 'Derrick', plan: 'Max', email: 'you@example.com' } as const;

export const SETTINGS_SECTIONS: readonly (readonly SettingsSection[])[] = [
  [
    {
      id: 'account',
      label: 'Account',
      groups: [
        {
          id: 'profile',
          title: 'Profile',
          rows: [
            { id: 'photo', kind: 'custom', render: 'photo', label: 'Profile photo', description: 'PNG, JPEG or WebP, up to 10 MB.', soon: true, waits: 'sign-in' },
            { id: 'full-name', kind: 'text', setting: 'fullName', label: 'Full name', placeholder: ACCOUNT.name, maxLength: 80 },
            {
              id: 'call-name',
              kind: 'text',
              setting: 'callName',
              label: 'What should answers call you?',
              placeholder: 'Your first name, a nickname…',
              maxLength: 40,
              keywords: 'name nickname',
            },
            {
              id: 'work',
              kind: 'select',
              setting: 'work',
              label: 'What best describes your work?',
              keywords: 'job role',
              options: [
                { value: '', label: 'Choose…' },
                { value: 'student', label: 'Student' },
                { value: 'creator', label: 'Creator' },
                { value: 'researcher', label: 'Researcher' },
                { value: 'founder', label: 'Founder' },
                { value: 'professional', label: 'Working professional' },
                { value: 'other', label: 'Something else' },
              ],
            },
          ],
        },
        {
          id: 'sessions',
          title: 'Where you’re logged in',
          rows: [
            { id: 'devices', kind: 'custom', render: 'devices', label: 'Devices', keywords: 'sessions browsers logged in location signed', waits: 'sign-in, C-B15' },
            { id: 'log-out-all', kind: 'button', button: 'Log out of all devices', label: 'Log out everywhere', inHeading: true, soon: true, waits: 'sign-in, C-B15' },
          ],
        },
        {
          id: 'delete',
          rows: [
            {
              id: 'delete-account',
              kind: 'button',
              button: 'Delete account',
              danger: true,
              label: 'Delete your account',
              description: 'Your history, chats, boards and rules go with it.',
              soon: true,
              waits: 'sign-in',
            },
          ],
        },
      ],
    },
    {
      id: 'billing',
      label: 'Billing',
      groups: [
        {
          id: 'plan',
          rows: [
            { id: 'plan', kind: 'value', value: ACCOUNT.plan, label: 'Your plan', keywords: 'subscription' },
            {
              id: 'upgrade',
              kind: 'button',
              button: 'Upgrade',
              label: 'Upgrade plan',
              description: 'More searches and digests a day, and your own agent’s access.',
              soon: true,
              waits: 'billing',
            },
            { id: 'payment', kind: 'button', button: 'Add', label: 'Payment method', soon: true, waits: 'billing' },
            { id: 'invoices', kind: 'value', value: 'None yet', label: 'Invoices', keywords: 'receipts' },
          ],
        },
      ],
    },
    {
      id: 'usage',
      label: 'Usage',
      intro: 'What you’ve used today, against each day’s limit.',
      groups: [
        {
          id: 'today',
          rows: [
            { id: 'answers', kind: 'value', value: 'Not counted here yet', label: 'Answers and searches', waits: 'C-B12 (a usage endpoint)' },
            { id: 'digests', kind: 'value', value: 'Not counted here yet', label: 'Digests', description: 'Five a day.', waits: 'H-B1' },
            { id: 'board-helpers', kind: 'value', value: 'Not counted here yet', label: 'Questions and changes on boards', waits: 'A-048 caps' },
          ],
        },
      ],
    },
  ],
  [
    {
      id: 'appearance',
      label: 'Appearance',
      groups: [
        {
          id: 'look',
          rows: [
            {
              id: 'theme',
              kind: 'select',
              look: 'segments',
              setting: 'theme',
              label: 'Theme',
              keywords: 'colour color dark light mode',
              options: [
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'system', label: 'Match system' },
              ],
            },
            {
              id: 'language',
              kind: 'select',
              setting: 'language',
              label: 'Language',
              description: 'More languages are coming.',
              keywords: 'english translate',
              options: [{ value: 'en-US', label: 'English (United States)' }],
            },
          ],
        },
      ],
    },
    {
      id: 'playback',
      label: 'Feed and playback',
      groups: [
        {
          id: 'feed',
          rows: [
            {
              id: 'autoplay',
              kind: 'switch',
              setting: 'autoplay',
              label: 'Autoplay videos and audio',
              description: 'In your feed, each starts playing as it comes into view.',
              keywords: 'sound video play',
            },
          ],
        },
      ],
    },
    {
      id: 'notifications',
      label: 'Notifications',
      groups: [
        {
          id: 'tell-me',
          title: 'Tell me',
          rows: [
            { id: 'rule-sends', kind: 'switch', label: 'When a rule sends something', soon: true, waits: 'R-B1, R-B9' },
            { id: 'digest-ready', kind: 'switch', label: 'When a digest is written', soon: true, waits: 'H-B1' },
            { id: 'import-done', kind: 'switch', label: 'When an import is in', soon: true, waits: 'plugins events' },
          ],
        },
        {
          id: 'where',
          title: 'Where',
          rows: [{ id: 'by-email', kind: 'switch', label: 'By email as well', soon: true, waits: 'sign-in, R-B1' }],
        },
      ],
    },
    {
      id: 'privacy',
      label: 'Privacy and data',
      groups: [
        {
          id: 'kept',
          rows: [
            {
              id: 'dms',
              kind: 'value',
              value: 'Never read',
              label: 'Your messages',
              description: 'Only the posts shared in your DMs are kept, never what anyone wrote.',
              keywords: 'dm direct messages',
            },
            {
              id: 'private-items',
              kind: 'switch',
              label: 'List my private items',
              description: 'On History and the Tracker, as well as counting them.',
              soon: true,
              waits: 'H-B6 (A-013 F26, F31)',
            },
            {
              id: 'web',
              kind: 'switch',
              label: 'Look things up on the web',
              description: 'When your history doesn’t have the answer.',
              keywords: 'internet search outside',
              soon: true,
              waits: 'C-B10 (A-013 F4)',
            },
            { id: 'sources', kind: 'button', button: 'Open', action: 'open-plugins', label: 'Your sources and their history', keywords: 'instagram youtube export delete' },
            { id: 'context', kind: 'button', button: 'Open', action: 'open-context', label: 'What answers know about you', keywords: 'personal context memory' },
          ],
        },
        {
          id: 'yours',
          title: 'Your data',
          rows: [
            {
              id: 'export',
              kind: 'button',
              button: 'Export',
              label: 'Export everything',
              description: 'Your history, chats, boards and rules, as files.',
              soon: true,
              waits: 'an export route',
            },
            {
              id: 'delete-by-date',
              kind: 'button',
              button: 'Choose days',
              danger: true,
              action: 'delete-history',
              label: 'Delete history by date',
              description: 'What you kept between two days. It comes back only if you send an export that still holds it.',
              keywords: 'remove erase range',
              waits: 'search-loop A-054 (MVP_HISTORY_DELETE)',
            },
            { id: 'delete-all', kind: 'button', button: 'Delete', danger: true, label: 'Delete everything', soon: true, waits: 'a delete route' },
          ],
        },
      ],
    },
  ],
  [
    {
      id: 'agent',
      label: 'Your AI agent',
      intro: 'Let your own AI agent read your history and run your rules, through MCP.',
      groups: [
        {
          id: 'connect',
          rows: [
            { id: 'address', kind: 'value', value: 'Not set up yet', label: 'Its address', keywords: 'mcp server url', waits: 'the MCP server' },
            { id: 'connect', kind: 'button', button: 'Connect', label: 'Connect an agent', keywords: 'mcp', soon: true, waits: 'the MCP server' },
            { id: 'agent-rules', kind: 'switch', label: 'Let it make and run rules', description: 'It asks you first, as a chat does.', soon: true, waits: 'the MCP server' },
          ],
        },
      ],
    },
    {
      id: 'plugins',
      label: 'Plugins',
      groups: [
        {
          id: 'open',
          rows: [
            {
              id: 'plugins',
              kind: 'button',
              button: 'Open',
              action: 'open-plugins',
              label: 'Sources and integrations',
              description: 'Instagram and YouTube, and the apps your rules add to.',
              keywords: 'instagram youtube calendar email',
            },
          ],
        },
      ],
    },
    { id: 'shortcuts', label: 'Keyboard shortcuts', groups: [{ id: 'list', rows: [{ id: 'list', kind: 'custom', render: 'shortcuts', label: 'Shortcuts', keywords: 'keys' }] }] },
  ],
  [
    {
      id: 'apps',
      label: 'Apps and extensions',
      groups: [
        {
          id: 'get',
          rows: [
            { id: 'desktop', kind: 'button', button: 'Download', label: 'Desktop app', description: 'For Mac and Windows.', soon: true, waits: 'the desktop app' },
            { id: 'extension', kind: 'button', button: 'Add', label: 'Browser extension', description: 'Save what you find as you browse.', soon: true },
            { id: 'phone', kind: 'button', button: 'Get it', label: 'Phone app', soon: true },
          ],
        },
      ],
    },
    {
      id: 'demo',
      label: 'Demo',
      intro: 'Try the app as someone else. Each demo is a whole account, with its own history, chats, scroll sessions, boards, personal context and rules.',
      groups: [
        {
          id: 'accounts',
          rows: [
            {
              id: 'accounts',
              kind: 'custom',
              render: 'accounts',
              label: 'Accounts',
              keywords: 'demo example sample switch persona art student investor researcher economics streamer twitch',
            },
          ],
        },
      ],
    },
    {
      id: 'developer',
      label: 'Developer',
      groups: [
        {
          id: 'keys',
          title: 'Model keys',
          rows: [
            {
              id: 'keys',
              kind: 'custom',
              render: 'keys',
              label: 'Your own keys',
              description: 'For the desktop app while it is built: the app uses your keys, on this computer.',
              keywords: 'api key openai anthropic claude gemini youtube token secret desktop',
            },
          ],
        },
        {
          id: 'tools',
          title: 'While the app is built',
          rows: [
            {
              id: 'design-system',
              kind: 'button',
              button: 'Open',
              action: 'open-design-system',
              label: 'Design system',
              description: 'Every text colour, type step, button and field, beside what the app uses now.',
              keywords: 'tokens colours fonts type buttons dropdowns fields styles',
            },
            {
              id: 'show-costs',
              kind: 'switch',
              setting: 'showCosts',
              label: 'Show what things cost',
              description: 'Beside an import’s steps and an answer: for watching costs while the app is built.',
              keywords: 'debug price dollars',
            },
          ],
        },
      ],
    },
  ],
];

export const ALL_SECTIONS: readonly SettingsSection[] = SETTINGS_SECTIONS.flat();

const words = (s: string) => s.toLowerCase();

/** The rows whose words (or whose section's name) hold every word of `query`, by section. */
export function findSettings(query: string): { section: SettingsSection; rows: SettingsRow[] }[] {
  const terms = words(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return ALL_SECTIONS.map((section) => ({
    section,
    rows: section.groups
      .flatMap((g) => g.rows)
      .filter((row) => {
        const text = words([section.label, row.label, row.description, row.keywords, row.kind === 'value' ? row.value : ''].filter(Boolean).join(' '));
        return terms.every((t) => text.includes(t));
      }),
  })).filter((r) => r.rows.length > 0);
}
