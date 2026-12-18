import type { ConnectionStep, PluginAboutBlock, PluginActionGroup, PluginConnection, PluginDetail, PluginRecord } from '../plugins/types';

/*
 * Stand-in pages for the stand-in plugins (mock/plugins.ts): more about
 * each, how it's connected, and an integration's actions. Social media
 * comes in as the intake doc has it (docs/04-intake.md): exports the person
 * hands us, shares to our account, read-only sign-ins. The actions are the
 * registry's where it has them (docs/06-rules-and-actions.md); the rest are
 * stand-ins. Written in the second person, with no one's name or account.
 */

type Page = {
  tagline: string;
  about: PluginAboutBlock[];
  access: string[];
  authorization: PluginDetail['authorization'];
  listedAt?: string;
  links?: PluginDetail['links'];
  actionGroups?: PluginActionGroup[];
  details: PluginConnection['details'];
  /** The cards once connected, and before. */
  connected: ConnectionStep[];
  notConnected: ConnectionStep[];
  /** How it starts out, installed: connected, or needing the person (a sign-in that expired, or one not made yet). */
  start?: { status?: PluginConnection['status']; note?: string; steps: ConnectionStep[] };
};

const GOOGLE_LINKS = [
  { label: 'Google account permissions', url: 'https://myaccount.google.com/permissions' },
  { label: 'Google privacy policy', url: 'https://policies.google.com/privacy' },
];

/** A platform whose history comes from a file the person downloads from it. */
function exported(name: string, what: string, where: string, last?: string): Pick<Page, 'about' | 'access' | 'authorization' | 'details' | 'connected' | 'notConnected'> {
  return {
    about: [
      { type: 'text', text: `Bring in ${what} from ${name}, so your digests, themes and rules know what you’ve been paying attention to.` },
      {
        type: 'list',
        items: [
          { lead: 'Your file', text: `${where} We read it once, keep what you saved and liked, and leave the rest.` },
          { lead: 'Again later', text: 'Send a newer file whenever you like: only what’s new comes in, never twice.' },
        ],
      },
    ],
    access: [`Reads only the file you send. Nothing is read from your ${name} account.`, 'Messages in the file are never read.'],
    authorization: 'export',
    details: [
      { label: 'Brings in', value: what[0].toUpperCase() + what.slice(1) },
      { label: 'Sign-in', value: 'None: you send the file' },
    ],
    connected: [
      {
        id: 'export',
        status: 'done',
        title: 'Your file is in',
        text: last ? `Brought in on ${last}. Send a newer one to catch up on what you saved since.` : 'Send a newer one to catch up on what you saved since.',
        action: { kind: 'import', label: 'Send a newer file' },
      },
    ],
    notConnected: [{ id: 'export', status: 'pending', title: `Send your ${name} file`, text: where, action: { kind: 'import', label: 'Send the file' } }],
  };
}

const PAGES: Record<string, Page> = {
  instagram: {
    tagline: 'Your saves, likes and the posts you share',
    about: [
      { type: 'text', text: 'Bring in what you save and like on Instagram, so your digests, themes and rules know what you’ve been paying attention to.' },
      {
        type: 'list',
        items: [
          { lead: 'Your account', text: 'Connect it and new saves and likes come in by themselves.' },
          { lead: 'Your export', text: 'Saved posts, collections, likes and comments from before you connected, from the file Instagram lets you download.' },
          { lead: 'Shares', text: 'Send a post or reel to our account in a DM and it comes in within a minute, with anything you typed with it.' },
          { lead: 'Friends', text: 'Posts friends send you count toward what you were sent, and reports show them as counts only.' },
        ],
      },
    ],
    access: [
      'Reads your saves and likes once connected, the export you send, and the posts you share with our account.',
      'Read only: never posts, likes or follows for you.',
      'Never reads your messages: only the posts in them.',
    ],
    authorization: 'export',
    listedAt: '2026-09-01T00:00:00Z',
    links: [{ label: 'Download your information', url: 'https://accountscenter.instagram.com/info_and_permissions/' }],
    details: [
      { label: 'Brings in', value: 'Saved posts, collections, likes, comments and shared posts' },
      { label: 'Sign-in', value: 'Optional, read only: or send the export, and share posts to our account' },
    ],
    connected: [
      {
        id: 'account',
        status: 'done',
        title: 'Your Instagram account is connected',
        text: 'New saves and likes come in by themselves, about once a day.',
        chips: ['Read only'],
        action: { kind: 'disconnect', label: 'Disconnect' },
      },
      {
        id: 'export',
        status: 'done',
        title: 'Your export is in',
        text: 'Brought in on Nov 20: everything you saved and liked before then.',
        chips: ['JSON', 'All time'],
        action: { kind: 'import', label: 'Send a newer export' },
      },
      {
        id: 'shares',
        status: 'done',
        title: 'Shares are linked',
        text: 'Posts and reels you send our account in a DM come in as you share them.',
        action: { kind: 'disconnect', label: 'Unlink' },
      },
    ],
    notConnected: [
      {
        id: 'account',
        status: 'pending',
        title: 'Connect your Instagram account',
        text: 'New saves and likes come in by themselves, so you only send an export for what came before.',
        action: { kind: 'connect', label: 'Connect' },
      },
      {
        id: 'export',
        status: 'pending',
        title: 'Send your export',
        text: 'In Instagram: Accounts Center › Your information and permissions › Download your information. Choose JSON and All time.',
        action: { kind: 'import', label: 'Send the export' },
      },
      {
        id: 'shares',
        status: 'pending',
        title: 'Link shares',
        text: 'Send any post to our account in a DM, then follow the link we send back.',
        action: { kind: 'connect', label: 'Link' },
      },
    ],
    // Installed with its export in and shares linked; the direct connection not made yet.
    start: {
      status: 'connected',
      steps: [
        {
          id: 'account',
          status: 'pending',
          title: 'Connect your Instagram account',
          text: 'New saves and likes come in by themselves, so you only send an export for what came before.',
          action: { kind: 'connect', label: 'Connect' },
        },
        {
          id: 'export',
          status: 'done',
          title: 'Your export is in',
          text: 'Brought in on Nov 20: everything you saved and liked before then.',
          chips: ['JSON', 'All time'],
          action: { kind: 'import', label: 'Send a newer export' },
        },
        {
          id: 'shares',
          status: 'done',
          title: 'Shares are linked',
          text: 'Posts and reels you send our account in a DM come in as you share them.',
          action: { kind: 'disconnect', label: 'Unlink' },
        },
      ],
    },
  },
  youtube: {
    tagline: 'Your watch history, likes and the videos you add',
    about: [
      { type: 'text', text: 'Bring in what you watch on YouTube, and the videos you mean to come back to.' },
      {
        type: 'list',
        items: [
          { lead: 'Your account', text: 'Signed in, your likes, playlists and subscriptions come in by themselves.' },
          { lead: 'Takeout', text: 'Your watch history, which YouTube only gives out in the file Google Takeout makes for you.' },
          { lead: 'Your playlist', text: 'Add a video to the “Scroll Digest” playlist we make for you and it comes in as you add it.' },
        ],
      },
    ],
    access: [
      'Reads your likes, playlists and subscriptions, and the Takeout file you send, with read-only access.',
      'Never changes anything on your account.',
      'Can send data to googleapis.com',
    ],
    authorization: 'sign_in',
    listedAt: '2026-09-01T00:00:00Z',
    links: [{ label: 'Google Takeout', url: 'https://takeout.google.com/' }, ...GOOGLE_LINKS],
    details: [
      { label: 'Brings in', value: 'Likes, playlists and subscriptions once signed in; watch history from Takeout' },
      { label: 'Signs in with', value: 'Your Google account, read only' },
    ],
    connected: [
      {
        id: 'account',
        status: 'done',
        title: 'Google account connected',
        text: 'Likes, playlists, subscriptions and your playlist come in by themselves.',
        chips: ['Read only'],
        action: { kind: 'disconnect', label: 'Disconnect' },
      },
      { id: 'takeout', status: 'done', title: 'Your Takeout is in', text: 'Brought in on Nov 21.', action: { kind: 'import', label: 'Send a newer one' } },
    ],
    notConnected: [
      {
        id: 'account',
        status: 'pending',
        title: 'Sign in with Google',
        text: 'Read only: your likes, playlists and subscriptions come in by themselves, and we make a playlist for what you mean to come back to.',
        action: { kind: 'connect', label: 'Connect' },
      },
      {
        id: 'takeout',
        status: 'pending',
        title: 'Send your Takeout',
        text: 'Choose YouTube and YouTube Music, with history as JSON.',
        action: { kind: 'import', label: 'Send the file' },
      },
    ],
    start: {
      note: 'Sign-in expired on Nov 27: new likes and videos on your playlist aren’t coming in.',
      steps: [
        {
          id: 'account',
          status: 'warning',
          title: 'Sign-in expired',
          text: 'Google stopped answering on Nov 27. Sign in again to keep your likes and playlist coming in.',
          action: { kind: 'reconnect', label: 'Reconnect' },
        },
        { id: 'takeout', status: 'done', title: 'Your Takeout is in', text: 'Brought in on Nov 21.', action: { kind: 'import', label: 'Send a newer one' } },
      ],
    },
  },
  tiktok: {
    tagline: 'Your watch history and favourites',
    listedAt: '2026-10-14T00:00:00Z',
    ...exported('TikTok', 'your watch history and favourites', 'In TikTok: Settings › Account › Download your data. Choose JSON.'),
  },
  x: {
    tagline: 'Your bookmarks and likes',
    listedAt: '2026-10-14T00:00:00Z',
    ...exported('X', 'your bookmarks and likes', 'In X: Settings › Your account › Download an archive of your data.'),
  },
  pinterest: {
    tagline: 'Your boards and pins',
    listedAt: '2026-10-20T00:00:00Z',
    ...exported('Pinterest', 'your boards and pins', 'In Pinterest: Settings › Privacy and data › Request your data.'),
  },
  reddit: {
    tagline: 'Posts and comments you saved',
    listedAt: '2026-10-20T00:00:00Z',
    ...exported('Reddit', 'the posts and comments you saved', 'In Reddit: Settings › Privacy › Request your data.'),
  },
  bluesky: {
    tagline: 'Your likes and bookmarks, through the open API',
    about: [{ type: 'text', text: 'Bring in what you like and bookmark on Bluesky, through its open API. Made by open-source contributors; not yet reviewed by us.' }],
    access: ['Reads your likes and bookmarks.', 'Can send data to bsky.social'],
    authorization: 'sign_in',
    listedAt: '2026-11-18T00:00:00Z',
    details: [
      { label: 'Brings in', value: 'Likes and bookmarks' },
      { label: 'Signs in with', value: 'Your Bluesky account, read only' },
    ],
    connected: [{ id: 'account', status: 'done', title: 'Bluesky account connected', chips: ['Read only'], action: { kind: 'disconnect', label: 'Disconnect' } }],
    notConnected: [{ id: 'account', status: 'pending', title: 'Sign in with Bluesky', action: { kind: 'connect', label: 'Connect' } }],
  },

  google_calendar: {
    tagline: 'Reads your events and adds the ones you confirm',
    about: [
      {
        type: 'text',
        text: 'Connect Google Calendar so your digests know what’s coming up, and so rules can put things on your calendar: a deadline from an opportunity you saved, a slot on Sunday to try a recipe.',
      },
      {
        type: 'list',
        items: [
          { lead: 'Context', text: 'Your next few weeks help rank what matters now.' },
          { lead: 'Events', text: 'Rules add all-day deadlines and timed blocks, after you confirm a preview.' },
          { lead: 'Kept in step', text: 'Delete an event we made and what it came from is dismissed too.' },
        ],
      },
    ],
    access: ['Can send data to googleapis.com', 'Only changes events it made.'],
    authorization: 'sign_in',
    listedAt: '2026-09-01T00:00:00Z',
    links: GOOGLE_LINKS,
    actionGroups: [
      {
        id: 'read',
        title: 'Read',
        actions: [
          { id: 'calendar.read_events', label: 'Read events', description: 'Lists your events in a date range, with their times and titles, for context.', permission: 'allow' },
          { id: 'calendar.find_free_time', label: 'Find free time', description: 'Finds open slots in your days, for timed blocks.', permission: 'allow' },
        ],
      },
      {
        id: 'write',
        title: 'Create and change',
        actions: [
          { id: 'calendar.create_event', label: 'Create an event', description: 'Adds an all-day deadline or a timed block to your calendar.', permission: 'ask' },
          { id: 'calendar.update_event', label: 'Move an event it made', description: 'Changes the time of an event it created. Never one you made.', permission: 'ask' },
        ],
      },
      {
        id: 'delete',
        title: 'Delete',
        actions: [
          {
            id: 'calendar.delete_event',
            label: 'Delete an event it made',
            description: 'Removes an event it created, as when you undo a run.',
            permission: 'ask',
            alwaysAsks: true,
          },
        ],
      },
    ],
    details: [{ label: 'Signs in with', value: 'Your Google account' }],
    connected: [],
    notConnected: [],
  },
  email: {
    tagline: 'Sends you digests and reminders',
    about: [
      { type: 'text', text: 'Digests, reminders and lists arrive by email, from us, to the address on your account. It never writes to anyone else.' },
      {
        type: 'list',
        items: [
          { lead: 'One click', text: 'Each email has “Done” and “Not interested” links that update the item everywhere.' },
          { lead: 'Cited', text: 'Everything it sends links back to what you saved.' },
        ],
      },
    ],
    access: ['Sends only to the address on your account.'],
    authorization: 'none',
    listedAt: '2026-09-01T00:00:00Z',
    actionGroups: [
      {
        id: 'send',
        title: 'Send',
        actions: [{ id: 'email.send', label: 'Send me an email', description: 'Emails you a digest, reminder or list. Only ever to your own address.', permission: 'allow' }],
      },
    ],
    details: [
      { label: 'Sends to', value: 'The address on your account' },
      { label: 'Sign-in', value: 'None needed' },
    ],
    connected: [],
    notConnected: [],
  },
  notion: {
    tagline: 'Files what you save into a page or database',
    about: [{ type: 'text', text: 'Rules can file what you save into Notion: a reading list in a database, a page of recipes, notes on a topic you keep coming back to.' }],
    access: ['Can send data to api.notion.com', 'Only sees the pages you share with it in Notion.'],
    authorization: 'sign_in',
    listedAt: '2026-10-02T00:00:00Z',
    links: [{ label: 'Notion help', url: 'https://www.notion.com/help' }],
    actionGroups: [
      { id: 'read', title: 'Read', actions: [{ id: 'notion.search', label: 'Search pages', description: 'Finds pages you’ve shared with it, by title.', permission: 'allow' }] },
      {
        id: 'write',
        title: 'Create and change',
        actions: [
          { id: 'notion.append_page', label: 'Add to a page', description: 'Adds blocks to the end of a page you chose.', permission: 'ask' },
          { id: 'notion.add_row', label: 'Add a row to a database', description: 'Adds an entry to a database you chose, with its properties filled in.', permission: 'ask' },
        ],
      },
      {
        id: 'delete',
        title: 'Delete',
        actions: [{ id: 'notion.archive_page', label: 'Archive a page it made', description: 'Moves a page it created to the trash.', permission: 'blocked', alwaysAsks: true }],
      },
    ],
    details: [
      { label: 'Signs in with', value: 'Your Notion workspace' },
      { label: 'Sees', value: 'Only the pages you share with it' },
    ],
    connected: [],
    notConnected: [],
  },
  gmail: {
    tagline: 'Reads mail for context, and drafts replies',
    about: [{ type: 'text', text: 'Connect Gmail so your digests know about a trip next week or a dinner that was cancelled, and so rules can draft a reply for you to send.' }],
    access: ['Can send data to gmail.googleapis.com', 'Never sends mail: drafts wait for you.'],
    authorization: 'sign_in',
    listedAt: '2026-11-03T00:00:00Z',
    links: GOOGLE_LINKS,
    actionGroups: [
      {
        id: 'read',
        title: 'Read',
        actions: [
          { id: 'gmail.search_threads', label: 'Search your mail', description: 'Finds threads by words, sender or date.', permission: 'allow' },
          { id: 'gmail.read_thread', label: 'Read a thread', description: 'Reads a whole thread, for context.', permission: 'allow' },
        ],
      },
      {
        id: 'write',
        title: 'Create and change',
        actions: [{ id: 'gmail.create_draft', label: 'Draft a reply', description: 'Writes a draft in Gmail for you to send. It never sends it.', permission: 'ask' }],
      },
      {
        id: 'delete',
        title: 'Delete',
        actions: [{ id: 'gmail.delete_draft', label: 'Delete a draft it wrote', description: 'Removes a draft it made.', permission: 'ask', alwaysAsks: true }],
      },
    ],
    details: [{ label: 'Signs in with', value: 'Your Google account' }],
    connected: [],
    notConnected: [],
  },
  google_drive: {
    tagline: 'Writes digests and lists into your documents',
    about: [{ type: 'text', text: 'Rules can write a digest, a reading list or what you learned this month into a document in your Drive.' }],
    access: ['Can send data to googleapis.com', 'Only opens files it made or you chose.'],
    authorization: 'sign_in',
    listedAt: '2026-11-20T00:00:00Z',
    links: GOOGLE_LINKS,
    actionGroups: [
      {
        id: 'read',
        title: 'Read',
        actions: [{ id: 'drive.read_document', label: 'Read a document', description: 'Reads a document you chose, for context.', permission: 'allow' }],
      },
      {
        id: 'write',
        title: 'Create and change',
        actions: [
          { id: 'drive.create_document', label: 'Create a document', description: 'Makes a new document in a folder it keeps.', permission: 'ask' },
          { id: 'document.append', label: 'Add to a document', description: 'Adds a section to the end of a document.', permission: 'ask' },
        ],
      },
      {
        id: 'share',
        title: 'Share',
        actions: [{ id: 'drive.share', label: 'Share a document', description: 'Gives someone else access to a document it made.', permission: 'blocked', alwaysAsks: true }],
      },
    ],
    details: [{ label: 'Signs in with', value: 'Your Google account' }],
    connected: [],
    notConnected: [],
  },
  todoist: {
    tagline: 'Turns opportunities into tasks with a due date',
    about: [{ type: 'text', text: 'An application deadline or an event you saved becomes a task, due when it matters. Made by open-source contributors; not yet reviewed by us.' }],
    access: ['Can send data to api.todoist.com'],
    authorization: 'sign_in',
    listedAt: '2026-11-25T00:00:00Z',
    actionGroups: [
      {
        id: 'read',
        title: 'Read',
        actions: [{ id: 'todoist.list_tasks', label: 'List tasks', description: 'Lists your open tasks, to avoid adding one twice.', permission: 'allow' }],
      },
      {
        id: 'write',
        title: 'Create and change',
        actions: [
          { id: 'todoist.create_task', label: 'Add a task', description: 'Adds a task with a due date and a link to what it came from.', permission: 'ask' },
          { id: 'todoist.complete_task', label: 'Complete a task', description: 'Ticks off a task it added, when you mark the item done here.', permission: 'ask' },
        ],
      },
      {
        id: 'delete',
        title: 'Delete',
        actions: [{ id: 'todoist.delete_task', label: 'Delete a task it added', description: 'Removes a task it added.', permission: 'ask', alwaysAsks: true }],
      },
    ],
    details: [{ label: 'Signs in with', value: 'Your Todoist account' }],
    connected: [],
    notConnected: [],
  },
  obsidian: {
    tagline: 'Writes notes into your vault, on this device',
    about: [{ type: 'text', text: 'Notes about what you saved land in a folder of your vault, as Markdown. Made by open-source contributors; not yet reviewed by us.' }],
    access: ['Writes only to the folder you choose, on this device.'],
    authorization: 'none',
    listedAt: '2026-11-25T00:00:00Z',
    actionGroups: [
      { id: 'read', title: 'Read', actions: [{ id: 'obsidian.search', label: 'Search your vault', description: 'Finds notes in the folder you chose.', permission: 'allow' }] },
      {
        id: 'write',
        title: 'Create and change',
        actions: [{ id: 'obsidian.write_note', label: 'Write a note', description: 'Adds a Markdown note to the folder you chose.', permission: 'ask' }],
      },
    ],
    details: [{ label: 'Writes to', value: 'A folder you choose' }],
    connected: [],
    notConnected: [],
  },
};

/** A plugin with no page here: what the record says. */
const fallback = (p: PluginRecord): Page => ({
  tagline: p.description,
  about: [{ type: 'text', text: p.description }],
  access: [],
  authorization: 'sign_in',
  details: [],
  connected: [],
  notConnected: [],
});

/** The connection for `plugin`, connected or not. */
export function pluginConnection(plugin: PluginRecord, status: 'connected' | 'not_connected'): PluginConnection {
  const page = PAGES[plugin.id] ?? fallback(plugin);
  return { status, details: page.details, steps: structuredClone(status === 'connected' ? page.connected : page.notConnected) };
}

/** `plugin`'s page, connected as its state says (YouTube's sign-in has expired). */
export function pluginDetail(plugin: PluginRecord): PluginDetail {
  const page = PAGES[plugin.id] ?? fallback(plugin);
  const connection: PluginConnection =
    plugin.state === 'available'
      ? pluginConnection(plugin, 'not_connected')
      : page.start
        ? { status: page.start.status ?? 'attention', ...(page.start.note ? { note: page.start.note } : {}), details: page.details, steps: structuredClone(page.start.steps) }
        : pluginConnection(plugin, 'connected');
  return {
    id: plugin.id,
    tagline: page.tagline,
    about: page.about,
    access: page.access,
    authorization: page.authorization,
    ...(page.listedAt ? { listedAt: page.listedAt } : {}),
    links: page.links ?? [],
    connection,
    // A source with a file to send has its history's own switch, apart from the plugin's.
    ...([...page.connected, ...page.notConnected].some((s) => s.action?.kind === 'import') ? { history: { enabled: true } } : {}),
    actionGroups: structuredClone(page.actionGroups ?? []),
  };
}
