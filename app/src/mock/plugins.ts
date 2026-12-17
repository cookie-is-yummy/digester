import type { PluginCatalog, PluginRecord } from '../plugins/types';

/*
 * Stand-in plugins until the backend lists the real ones: the platforms the
 * app takes history from (docs/04-intake.md: exports the person hands us,
 * then official APIs) and the integrations rules act through (calendar
 * first, email later: docs/11-app-mvp.md). Descriptions say where the data
 * comes from. Publishers other than us are placeholders.
 */

const US = 'Scroll Digest';

export const plugin = (p: Omit<PluginRecord, 'verified' | 'included' | 'publisher'> & Partial<Pick<PluginRecord, 'verified' | 'included' | 'publisher'>>): PluginRecord => ({
  publisher: US,
  verified: true,
  included: false,
  ...p,
});

export const PLUGINS_SEED: PluginRecord[] = [
  // Social media.
  plugin({ id: 'instagram', categories: ['short_video', 'photos', 'art'], name: 'Instagram', kind: 'social', state: 'installed', installedAt: '2026-11-20T10:00:00Z', description: 'Your saved posts and reels, from the export you download, and posts friends send you.' }),
  plugin({ id: 'youtube', categories: ['video', 'short_video', 'learning', 'music'], name: 'YouTube', kind: 'social', state: 'installed', installedAt: '2026-11-21T10:00:00Z', description: 'Your watch history and likes, from Google Takeout or your Google account.' }),
  plugin({ id: 'tiktok', categories: ['short_video', 'food'], name: 'TikTok', kind: 'social', state: 'available', description: 'Your watch history and favourites, from the data file TikTok lets you download.' }),
  plugin({ id: 'x', categories: ['communities', 'news', 'photos'], name: 'X', kind: 'social', state: 'available', description: 'Your bookmarks and likes, from your X archive.' }),
  plugin({ id: 'pinterest', categories: ['photos', 'art', 'boards', 'food'], name: 'Pinterest', kind: 'social', state: 'available', description: 'Your boards and pins, from Pinterest’s data export.' }),
  plugin({ id: 'reddit', categories: ['communities', 'news', 'tech'], name: 'Reddit', kind: 'social', state: 'available', description: 'Posts and comments you saved, from your Reddit data request.' }),
  plugin({ id: 'bluesky', categories: ['communities', 'news'], name: 'Bluesky', kind: 'social', state: 'available', publisher: 'Open-source contributors', verified: false, description: 'Your likes and bookmarks, through Bluesky’s open API.' }),
  // Integrations.
  plugin({ id: 'google_calendar', categories: ['calendar', 'work'], name: 'Google Calendar', kind: 'integration', state: 'installed', included: true, description: 'Reads your events for what matters now, and adds the ones you confirm.' }),
  plugin({ id: 'email', categories: ['email'], name: 'Email', kind: 'integration', state: 'installed', included: true, description: 'Sends you digests and reminders. Never to anyone else.' }),
  plugin({ id: 'notion', categories: ['notes', 'tasks', 'work'], name: 'Notion', kind: 'integration', state: 'disabled', installedAt: '2026-11-24T10:00:00Z', description: 'Files what you save into a Notion page or database.' }),
  plugin({ id: 'gmail', categories: ['email', 'work', 'travel'], name: 'Gmail', kind: 'integration', state: 'available', description: 'Reads mail for context, like a trip next week or a cancelled dinner.' }),
  plugin({ id: 'google_drive', categories: ['files', 'notes'], name: 'Google Drive', kind: 'integration', state: 'available', description: 'Writes digests and lists into documents in your Drive.' }),
  plugin({ id: 'todoist', categories: ['tasks', 'work'], name: 'Todoist', kind: 'integration', state: 'available', publisher: 'Open-source contributors', verified: false, description: 'Turns saved opportunities into tasks with a due date.' }),
  plugin({ id: 'obsidian', categories: ['notes', 'learning'], name: 'Obsidian', kind: 'integration', state: 'available', publisher: 'Open-source contributors', verified: false, description: 'Writes notes about what you saved into your vault, on this device.' }),
];

/*
 * The page's sections and categories. The backend picks and orders the
 * sections (by use, by how fast installs grow, by date); these are fixed.
 */
export const PLUGIN_CATALOG: PluginCatalog = {
  sections: [
    { id: 'most_used', title: 'Most used', pluginIds: ['instagram', 'youtube', 'google_calendar', 'gmail', 'tiktok', 'notion', 'pinterest', 'email'] },
    { id: 'trending', title: 'Trending', pluginIds: ['tiktok', 'bluesky', 'obsidian', 'pinterest', 'reddit', 'x', 'todoist'] },
    { id: 'new', title: 'New', pluginIds: ['bluesky', 'obsidian', 'todoist', 'google_drive'] },
  ],
  groups: [
    { id: 'media', title: 'Media' },
    { id: 'tools', title: 'Tools' },
    { id: 'topics', title: 'Topics' },
  ],
  categories: [
    { id: 'short_video', label: 'Short videos', icon: 'short-video', group: 'media' },
    { id: 'video', label: 'Videos', icon: 'video', group: 'media' },
    { id: 'photos', label: 'Photos & posts', icon: 'image', group: 'media' },
    { id: 'articles', label: 'Articles & newsletters', icon: 'article', group: 'media' },
    { id: 'podcasts', label: 'Podcasts & audio', icon: 'mic', group: 'media' },
    { id: 'communities', label: 'Forums & communities', icon: 'chat', group: 'media' },
    { id: 'calendar', label: 'Calendar & events', icon: 'calendar', group: 'tools' },
    { id: 'email', label: 'Email & messages', icon: 'mail', group: 'tools' },
    { id: 'notes', label: 'Notes & documents', icon: 'note', group: 'tools' },
    { id: 'tasks', label: 'Tasks & to-dos', icon: 'tasks', group: 'tools' },
    { id: 'files', label: 'Files & storage', icon: 'folder', group: 'tools' },
    { id: 'reading', label: 'Reading lists', icon: 'bookmark', group: 'tools' },
    { id: 'boards', label: 'Boards & moodboards', icon: 'boards', group: 'tools' },
    { id: 'art', label: 'Art & design', icon: 'palette', group: 'topics' },
    { id: 'music', label: 'Music', icon: 'music', group: 'topics' },
    { id: 'learning', label: 'Learning', icon: 'cap', group: 'topics' },
    { id: 'work', label: 'Work & careers', icon: 'briefcase', group: 'topics' },
    { id: 'food', label: 'Food & cooking', icon: 'cooking', group: 'topics' },
    { id: 'fitness', label: 'Health & fitness', icon: 'heart', group: 'topics' },
    { id: 'travel', label: 'Travel', icon: 'globe', group: 'topics' },
    { id: 'tech', label: 'Tech & code', icon: 'code', group: 'topics' },
    { id: 'news', label: 'News', icon: 'newspaper', group: 'topics' },
  ],
  featured: ['short_video', 'video', 'photos', 'communities', 'calendar', 'email', 'notes', 'tasks', 'art', 'learning', 'work', 'news'],
};
