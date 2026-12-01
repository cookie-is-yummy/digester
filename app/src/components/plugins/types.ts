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

/** A static category as the page shows it. */
export type CategoryItemData = {
  id: string;
  label: string;
  /** A name from CATEGORY_GLYPHS; an unknown one shows a tag. */
  icon: string;
};

/** A heading of the catalog of categories, with its categories. */
export type CategoryGroupData = {
  id: string;
  title: string;
  categories: CategoryItemData[];
};
