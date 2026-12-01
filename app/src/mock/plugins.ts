import type { PluginRecord } from '../plugins/types';

/*
 * Stand-in plugins until the backend lists the real ones: the platforms the
 * app takes history from (docs/04-intake.md: exports the person hands us,
 * then official APIs) and the integrations rules act through (calendar
 * first, email later: docs/11-app-mvp.md). Descriptions say where the data
 * comes from. Publishers other than us are placeholders.
 */

const US = 'Scroll Digest';

const plugin = (p: Omit<PluginRecord, 'verified' | 'included' | 'publisher'> & Partial<Pick<PluginRecord, 'verified' | 'included' | 'publisher'>>): PluginRecord => ({
  publisher: US,
  verified: true,
  included: false,
  ...p,
});

export const PLUGINS_SEED: PluginRecord[] = [
  // Social media.
  plugin({ id: 'instagram', name: 'Instagram', kind: 'social', state: 'installed', installedAt: '2026-11-20T10:00:00Z', description: 'Your saved posts and reels, from the export you download, and posts friends send you.' }),
  plugin({ id: 'youtube', name: 'YouTube', kind: 'social', state: 'installed', installedAt: '2026-11-21T10:00:00Z', description: 'Your watch history and likes, from Google Takeout or your Google account.' }),
  plugin({ id: 'tiktok', name: 'TikTok', kind: 'social', state: 'available', description: 'Your watch history and favourites, from the data file TikTok lets you download.' }),
  plugin({ id: 'x', name: 'X', kind: 'social', state: 'available', description: 'Your bookmarks and likes, from your X archive.' }),
  plugin({ id: 'pinterest', name: 'Pinterest', kind: 'social', state: 'available', description: 'Your boards and pins, from Pinterest’s data export.' }),
  plugin({ id: 'reddit', name: 'Reddit', kind: 'social', state: 'available', description: 'Posts and comments you saved, from your Reddit data request.' }),
  plugin({ id: 'bluesky', name: 'Bluesky', kind: 'social', state: 'available', publisher: 'Open-source contributors', verified: false, description: 'Your likes and bookmarks, through Bluesky’s open API.' }),
  // Integrations.
  plugin({ id: 'google_calendar', name: 'Google Calendar', kind: 'integration', state: 'installed', included: true, description: 'Reads your events for what matters now, and adds the ones you confirm.' }),
  plugin({ id: 'email', name: 'Email', kind: 'integration', state: 'installed', included: true, description: 'Sends you digests and reminders. Never to anyone else.' }),
  plugin({ id: 'notion', name: 'Notion', kind: 'integration', state: 'disabled', installedAt: '2026-11-24T10:00:00Z', description: 'Files what you save into a Notion page or database.' }),
  plugin({ id: 'gmail', name: 'Gmail', kind: 'integration', state: 'available', description: 'Reads mail for context, like a trip next week or a cancelled dinner.' }),
  plugin({ id: 'google_drive', name: 'Google Drive', kind: 'integration', state: 'available', description: 'Writes digests and lists into documents in your Drive.' }),
  plugin({ id: 'todoist', name: 'Todoist', kind: 'integration', state: 'available', publisher: 'Open-source contributors', verified: false, description: 'Turns saved opportunities into tasks with a due date.' }),
  plugin({ id: 'obsidian', name: 'Obsidian', kind: 'integration', state: 'available', publisher: 'Open-source contributors', verified: false, description: 'Writes notes about what you saved into your vault, on this device.' }),
];
