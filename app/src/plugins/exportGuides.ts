/*
 * How to get the file a source comes in by, step by step, so it arrives in
 * a form the backend reads (docs/04-intake.md: YouTube's history as JSON
 * from Takeout, Instagram's export as JSON for all time; messages are never
 * read, so they're left out). Shown on the source's page under its export
 * step. Kept here, by plugin id, until the backend sends a guide of its own
 * (docs/12-app-backend.md › 4, P-B10).
 */

export type ExportGuideStep = { lead: string; text: string };

export type ExportGuide = {
  /** Where the file is asked for: opened in a new tab. */
  link: { label: string; url: string };
  steps: ExportGuideStep[];
  /** A last line: how long it takes, what not to do with the file. */
  note: string;
};

export const EXPORT_GUIDES: Record<string, ExportGuide> = {
  youtube: {
    link: { label: 'Open Google Takeout', url: 'https://takeout.google.com/' },
    steps: [
      { lead: 'Pick only YouTube.', text: 'Click “Deselect all”, then tick “YouTube and YouTube Music”.' },
      { lead: 'Choose JSON.', text: 'Click “Multiple formats” and set History to JSON. It’s HTML unless you change it, and HTML can’t be read here.' },
      {
        lead: 'Leave out your own videos.',
        text: 'Click “All YouTube data included” and keep history, playlists and subscriptions. Untick videos: they make the file large and aren’t used.',
      },
      {
        lead: 'Ask for a .zip.',
        text: 'Choose “Send download link via email”, “Export once”, .zip and 2 GB. Without your own videos it’s almost always one small file.',
      },
    ],
    note: 'Google emails you when it’s ready, from minutes to a day later. Send the .zip here as it is, without opening it. If it comes in parts, send them all at once.',
  },
  instagram: {
    link: { label: 'Open Accounts Center', url: 'https://accountscenter.instagram.com/info_and_permissions/' },
    steps: [
      {
        lead: 'Ask for a download.',
        text: 'Open “Download your information”, choose “Download or transfer information”, your Instagram account, then “Some of your information”.',
      },
      {
        lead: 'Pick what’s read.',
        text: 'Tick saved items, likes, comments, followers and following, and ads information (what you watched lately). Leave messages out: they aren’t read.',
      },
      { lead: 'Choose JSON, all time.', text: 'Choose “Download to device”, set the date range to “All time” and the format to JSON. HTML can’t be read here.' },
    ],
    note: 'Instagram emails you when it’s ready, usually within a day. Download the .zip and send it here as it is, without opening it.',
  },
};
