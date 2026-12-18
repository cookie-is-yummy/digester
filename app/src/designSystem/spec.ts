/*
 * The design system as data: what each tier, step and piece is for. The page (components/designSystem) draws
 * each from here and reads its value from the live tokens (styles/tokens.css), so it always shows what the app
 * really has. inventory.json, beside this file, is what the CSS uses now (scripts/design-audit.mjs).
 */

export type Swatch = {
  token: string;
  name: string;
  use: string;
  /** The older token it points at, while pages move over, or the value it had. */
  was?: string;
  /** A status colour's soft tint (a badge's or a note's background) and the text colour that reads on it. */
  soft?: string;
  onSoft?: string;
};

/** Text, strongest to faintest. */
export const TEXT_TIERS: readonly Swatch[] = [
  { token: '--sd-text-strong', was: '--sd-strong', name: 'Strong', use: 'Headings, titles, the chosen item, a value that matters' },
  { token: '--sd-text', was: '--sd-ink', name: 'Body', use: 'Labels, menu items, body text' },
  { token: '--sd-text-secondary', was: '--sd-icon (#9a7466), a step darker', name: 'Secondary', use: 'Descriptions, meta, icons' },
  { token: '--sd-text-muted', was: '--sd-ink-muted (#b89d92), darker, in secondary’s brown', name: 'Muted', use: 'Placeholders, hints, section headings' },
  { token: '--sd-text-disabled', name: 'Disabled', use: 'What can’t be used yet' },
];

/** What something is doing: each always goes with words or an icon. */
export const STATUS: readonly Swatch[] = [
  { token: '--sd-info', name: 'Info', use: '“Current”, links to more', soft: '--sd-info-soft', onSoft: '--sd-info-text' },
  { token: '--sd-success', was: '--sd-flag-ok', name: 'Success', use: 'Connected, done', soft: '--sd-success-soft', onSoft: '--sd-success-text' },
  { token: '--sd-warning', was: '--sd-flag-inactive', name: 'Warning', use: 'Paused, on hold, needs you', soft: '--sd-warning-soft', onSoft: '--sd-warning-text' },
  { token: '--sd-danger', name: 'Danger', use: 'What can’t be undone, errors', soft: '--sd-danger-soft', onSoft: '--sd-danger-text' },
];

/** What things sit on. */
export const SURFACES: readonly Swatch[] = [
  { token: '--sd-bg', name: 'Page', use: 'The window and the sidebar' },
  { token: '--sd-surface', name: 'Surface', use: 'Cards, menus, dialogs, toasts' },
  { token: '--sd-chip', name: 'Fill', use: 'Buttons, fields, the sent prompt' },
  { token: '--sd-raised', name: 'Raised', use: 'The chosen segment, over a fill' },
  { token: '--sd-strong', name: 'Strong fill', use: 'The one primary button' },
  { token: '--sd-border', name: 'Border', use: 'Lines between and round things' },
  { token: '--sd-guide', name: 'Guide', use: 'Hairlines, faint dividers' },
];

/** One tint for each state, whatever is pointed at. */
export const STATES: readonly Swatch[] = [
  { token: '--sd-state-hover', name: 'Hover', use: 'Anything pointed at: a sidebar row, a menu item, a ghost button or dropdown' },
  { token: '--sd-state-selected', name: 'Selected', use: 'The row or tab you are on' },
  { token: '--sd-fill-hover', name: 'Filled, pointed at', use: 'A filled button or dropdown: its fill plus the same tint' },
  { token: '--sd-field-line', name: 'Typing', use: 'The line round a field being typed in' },
  { token: '--sd-focus', name: 'Keyboard focus', use: 'The ring round what the keyboard is on' },
];

/** The hovers the app has now, each drawn on the page colour, to compare with the one above. */
export const HOVERS_NOW: readonly { colour: string; name: string; where: string }[] = [
  { colour: 'var(--sd-hover)', name: 'Sidebar row', where: '--sd-hover: ink 5% (kept: it is the one hover)' },
  { colour: 'color-mix(in srgb, var(--sd-ink) 6%, transparent)', name: 'Menu item', where: '--sd-menu-hover was ink 6% (8% in dark); now the one hover' },
  { colour: 'var(--sd-chip-hover)', name: 'Small and ghost buttons', where: '--sd-chip-hover: ink 7% over the fill' },
  { colour: 'var(--sd-control)', name: 'A row’s small buttons', where: '--sd-control: ink 8%' },
];

export type TypeStep = {
  id: 'display' | 'title' | 'section' | 'heading' | 'reading' | 'body' | 'small' | 'caption';
  name: string;
  token: string;
  /** The design px it sets; a size the CSS uses now goes to the nearest step of its own family. */
  size: number;
  family: 'Inter' | 'Figtree' | 'Petrona';
  use: string;
  sample: string;
};

export const TYPE_STEPS: readonly TypeStep[] = [
  { id: 'display', name: 'Display', token: '--sd-type-display', size: 23, family: 'Petrona', use: 'A page’s title', sample: 'Rules and scheduled tasks' },
  { id: 'title', name: 'Title', token: '--sd-type-title', size: 18.5, family: 'Figtree', use: 'A big name: a plugin’s on its page', sample: 'YouTube' },
  { id: 'section', name: 'Section', token: '--sd-type-section', size: 12.75, family: 'Figtree', use: 'A dialog’s or a Settings section’s title', sample: 'Privacy and data' },
  { id: 'heading', name: 'Heading', token: '--sd-type-heading', size: 11, family: 'Inter', use: 'A group’s or a card’s title', sample: 'Your data' },
  {
    id: 'reading',
    name: 'Reading',
    token: '--sd-type-reading',
    size: 14.49,
    family: 'Petrona',
    use: 'An answer, a digest: text to read',
    sample: 'You saved three watercolour lessons last week, two of them on skin tones.',
  },
  { id: 'body', name: 'Body', token: '--sd-type-body', size: 10.8, family: 'Inter', use: 'Rows, fields, menu items', sample: 'Delete history by date' },
  {
    id: 'small',
    name: 'Small',
    token: '--sd-type-small',
    size: 10,
    family: 'Inter',
    use: 'Descriptions, meta; buttons at medium weight',
    sample: 'What you kept between two days.',
  },
  { id: 'caption', name: 'Caption', token: '--sd-type-caption', size: 9.2, family: 'Inter', use: 'Badges, counts, “Soon”', sample: '772 items' },
];

export const WEIGHTS = [
  { token: '--sd-weight-regular', name: 'Regular', value: 400, folds: ['450'] },
  { token: '--sd-weight-medium', name: 'Medium', value: 500, folds: [] },
  { token: '--sd-weight-strong', name: 'Strong', value: 550, folds: ['560'], note: 'titles in the display faces only' },
  { token: '--sd-weight-bold', name: 'Bold', value: 600, folds: [] },
] as const;

export const CONTROL_SIZES = [
  { token: '--sd-control-sm', name: 'Small', use: 'Inside a row or a card' },
  { token: '--sd-control-md', name: 'Medium', use: 'The default: Settings rows, toolbars' },
  { token: '--sd-control-lg', name: 'Large', use: 'Fields, and a dialog’s main buttons' },
] as const;

export const RADII = [
  { token: '--sd-radius-sm', name: 'Small', use: 'Badges, chips' },
  { token: '--sd-radius-md', name: 'Medium', use: 'Buttons, fields, menu items' },
  { token: '--sd-radius-lg', name: 'Large', use: 'Menus, popovers, toasts' },
  { token: '--sd-radius-xl', name: 'Extra large', use: 'Dialogs, cards' },
] as const;

/** The space steps: the ones the app's pages already use, as they show. `from` is where each is drawn now. */
export const SPACE = [
  { token: '--sd-space-1', px: 2, from: 'A label to its description (Settings)' },
  { token: '--sd-space-2', px: 4, from: 'A heading to what it heads (Plugins’ sections)' },
  { token: '--sd-space-3', px: 6, from: 'Between buttons in a row; an icon to its word' },
  { token: '--sd-space-4', px: 8.5, from: 'A Settings row’s padding, above and below' },
  { token: '--sd-space-5', px: 13, from: 'A card’s padding at the side (Rules’ cards)' },
  { token: '--sd-space-6', px: 17, from: 'A page’s title to its toolbar (Rules); a row’s two columns (Settings)' },
  { token: '--sd-space-7', px: 22, from: 'Between groups (Settings); between rows of cards (Rules)' },
  { token: '--sd-space-8', px: 29, from: 'Between a page’s sections (Plugins)' },
  { token: '--sd-space-9', px: 40, from: 'A page’s top (Rules, Plugins)' },
] as const;

/** The same steps, named by what they space. */
export const LAYOUT = [
  { token: '--sd-page-width', use: 'A page’s column, padding included: Rules and Plugins' },
  { token: '--sd-page-pad-top', use: 'Above a page’s title' },
  { token: '--sd-page-pad-top-sub', use: 'Above a page’s back button, or under its own top bar' },
  { token: '--sd-page-pad-x', use: 'A page’s sides (less in a narrow window)' },
  { token: '--sd-gap-title', use: 'A page’s title block to its toolbar or first content' },
  { token: '--sd-gap-section', use: 'Between a page’s sections' },
  { token: '--sd-gap-group', use: 'Between groups in a section; between rows of cards' },
  { token: '--sd-gap-cards', use: 'Between cards side by side' },
  { token: '--sd-pad-row', use: 'A row’s padding, above and below' },
  { token: '--sd-pad-card', use: 'Inside a card' },
  { token: '--sd-pad-panel', use: 'Inside a panel with a form in it' },
  { token: '--sd-gap-label', use: 'A label to its description' },
] as const;

export const BUTTON_KINDS = [
  { id: 'primary', name: 'Primary', use: 'The one main thing in a place: “Save”, “Set it up”' },
  { id: 'secondary', name: 'Secondary', use: 'The default: “Open”, “Export”, “Cancel”' },
  { id: 'ghost', name: 'Ghost', use: 'Quiet actions in toolbars and lists' },
  { id: 'danger', name: 'Danger', use: 'What can’t be undone: “Delete”' },
] as const;

/**
 * Pieces the app draws now, shown live on the page beside the proposed ones, so the two can be compared in the
 * app. Each is a class the CSS already has, on the element it is used on, with where it is.
 */
export type InUse = { className: string; element: 'button' | 'select' | 'input' | 'date'; label: string; where: string };

export const BUTTONS_IN_USE: readonly InUse[] = [
  { className: 'sd-rule-btn sd-rule-btn--strong', element: 'button', label: 'New task', where: 'Rules, answers, dialogs (28 files)' },
  { className: 'sd-rule-btn', element: 'button', label: 'Open', where: 'Rules, answers, dialogs (28 files)' },
  { className: 'sd-rule-btn sd-rule-btn--plain', element: 'button', label: 'Cancel', where: 'Rules, answers, dialogs' },
  { className: 'sd-rule-btn sd-rule-btn--danger', element: 'button', label: 'Delete', where: 'Rules, Settings' },
  { className: 'sd-keys__button', element: 'button', label: 'Save', where: 'Settings › Developer › Model keys' },
  { className: 'sd-feed-end__button', element: 'button', label: 'Search the web', where: 'A scroll session’s end' },
  { className: 'sd-board-agent__button', element: 'button', label: 'Accept', where: 'A board’s helper' },
  { className: 'sd-rule-run__button', element: 'button', label: 'Run now', where: 'A rule’s page' },
];

export const DROPDOWNS_IN_USE: readonly InUse[] = [
  { className: 'sd-settings__select', element: 'select', label: 'Choose…', where: 'Settings (the browser’s own list)' },
  { className: 'sd-option-trigger', element: 'button', label: 'Project', where: 'Under the prompt box' },
  { className: 'sd-picker', element: 'button', label: 'Last 12 months', where: 'Tracker' },
  { className: 'sd-rule-select', element: 'button', label: 'Every day', where: 'The task editor' },
  { className: 'sd-board-find__select', element: 'button', label: 'Everything', where: 'Find on a board' },
];

export const FIELDS_IN_USE: readonly InUse[] = [
  { className: 'sd-field__input', element: 'input', label: 'A project’s name', where: 'Project dialogs, Delete by date' },
  { className: 'sd-field__input sd-settings__input', element: 'input', label: 'Your full name', where: 'Settings › Account' },
  { className: 'sd-keys__input', element: 'input', label: 'Paste a key', where: 'Settings › Developer › Model keys' },
  { className: '', element: 'date', label: '', where: 'The task editor’s “Last day it runs” (no class)' },
];
