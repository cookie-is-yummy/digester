import { BOARD_TOOLS } from '../components/boards/tools';

/*
 * Every keyboard shortcut the app answers, for Settings › Keyboard shortcuts.
 * "Mod" is ⌘ on a Mac and Ctrl elsewhere. A board's tool keys are read from
 * its toolbar's list (boards/tools.tsx), so the two can't drift apart.
 */

export type Shortcut = { label: string; keys: readonly string[]; note?: string };
export type ShortcutGroup = { id: string; title: string; shortcuts: readonly Shortcut[] };

const toolKeys: Shortcut[] = BOARD_TOOLS.flatMap((g) => g.variants)
  .filter((v) => v.key && v.ready !== false)
  .map((v) => ({ label: v.label, keys: v.key.split('+') }));

export const SHORTCUTS: readonly ShortcutGroup[] = [
  {
    id: 'general',
    title: 'Everywhere',
    shortcuts: [
      { label: 'Search', keys: ['Mod', 'K'] },
      { label: 'New chat', keys: ['Mod', 'N'], note: 'In the desktop app; a browser keeps it for a new window' },
      { label: 'Settings', keys: ['Mod', ','] },
      { label: 'Keyboard shortcuts', keys: ['Mod', '/'] },
      { label: 'Close a dialog or menu', keys: ['Esc'] },
    ],
  },
  {
    id: 'boards',
    title: 'On a board',
    shortcuts: [
      { label: 'Ask about the board, or change it', keys: ['/'] },
      ...toolKeys,
      { label: 'Move around', keys: ['Space'], note: 'Hold, and drag' },
      { label: 'Undo', keys: ['Mod', 'Z'] },
      { label: 'Redo', keys: ['Mod', 'Shift', 'Z'] },
      { label: 'Select everything', keys: ['Mod', 'A'] },
      { label: 'Duplicate', keys: ['Mod', 'D'] },
      { label: 'Group', keys: ['Mod', 'G'] },
      { label: 'Ungroup', keys: ['Mod', 'Shift', 'G'] },
      { label: 'Bring forward, send backward', keys: ['Mod', ']', '['] },
      { label: 'Zoom in, out', keys: ['Mod', '+', '−'] },
      { label: 'Zoom to 100%', keys: ['Mod', '0'] },
      { label: 'Find on the board', keys: ['Mod', 'F'] },
    ],
  },
];
