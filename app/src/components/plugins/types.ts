/** What the plugin cards and rows take (plugins/view.ts makes them from records). */

/** A logo from the backend, or the app's own for an id (marks.tsx). */
export type PluginLogoData = { kind: 'url'; url: string; fallback: string } | { kind: 'id'; id: string };

export type PluginCardData = {
  id: string;
  name: string;
  logo: PluginLogoData;
  /** "Social media", "Integration". */
  typeLabel: string;
  /** "By Scroll Digest"; empty if not known. */
  publisher: string;
  description: string;
  verified: boolean;
  /** Comes with the app: it can be turned off, not uninstalled. */
  included: boolean;
  state: 'available' | 'installed' | 'disabled';
};
