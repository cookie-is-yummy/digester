import type { ReactNode } from 'react';
import './plugins.css';

export type PluginListProps = {
  /** Its accessible name ("Your plugins"). */
  label: string;
  /** Rows (PluginRow) or cards (PluginCard). */
  children: ReactNode;
  /** Two columns where there's room (cards), or one (rows). */
  columns?: 1 | 2;
  /** A muted line under it: what's left out ("Gmail, Notion and 3 more"). */
  more?: ReactNode;
};

/** Plugins one under another, or two to a row, each with a hairline under its text. */
export function PluginList({ label, children, columns = 1, more }: PluginListProps) {
  return (
    <div className="sd-plugin-list-wrap">
      <ul className="sd-plugin-list" data-columns={columns} aria-label={label}>
        {children}
      </ul>
      {more && <p className="sd-plugin-list__more">{more}</p>}
    </div>
  );
}

/** "Gmail, Google Calendar, Google Drive and 7 more", from the names left out. */
export function moreLine(names: string[], shown = 3): string {
  if (names.length === 0) return '';
  if (names.length <= shown) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, shown).join(', ')} and ${names.length - shown} more`;
}
