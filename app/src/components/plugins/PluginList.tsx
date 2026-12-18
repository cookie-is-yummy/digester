import type { ReactNode } from 'react';
import { ChevronRightGlyph, MoreDotsGlyph } from './glyphs';
import './plugins.css';

/** The last line of a shortened list: the names left out, and what opens the whole list. */
export type PluginListMore = {
  /** "X, Reddit, Bluesky and 8 more" (moreLine). */
  text: string;
  /** Its accessible name ("Show all your plugins"). */
  label: string;
  onOpen: () => void;
};

export type PluginListProps = {
  /** Its accessible name ("Your plugins"). */
  label: string;
  /** Rows (PluginRow) or cards (PluginCard). */
  children: ReactNode;
  /** Two columns where there's room (cards), or one (rows). */
  columns?: 1 | 2;
  /** A last row naming what's left out, which opens the whole list. */
  more?: PluginListMore;
};

/**
 * Plugins one under another, or two to a row, each with a hairline under its
 * text, except the ones at the bottom: nothing is under them (plugins.css).
 */
export function PluginList({ label, children, columns = 1, more }: PluginListProps) {
  return (
    <div className="sd-plugin-list-wrap">
      <ul className="sd-plugin-list" data-columns={columns} aria-label={label}>
        {children}
        {more && (
          <li className="sd-plugin-row sd-plugin-more" data-openable="">
            <button type="button" className="sd-plugin__open" aria-label={`${more.label}: ${more.text}`} onClick={more.onOpen} />
            <span className="sd-plugin-more__tile" aria-hidden="true">
              <MoreDotsGlyph />
            </span>
            <span className="sd-plugin-more__text">{more.text}</span>
            <span className="sd-plugin-more__chevron" aria-hidden="true">
              <ChevronRightGlyph />
            </span>
          </li>
        )}
      </ul>
    </div>
  );
}

/**
 * How many rows a shortened list shows: all of them when they fit in `max`
 * lines, else one line fewer, so the last line can name the rest.
 */
export function shownRows(count: number, max: number): number {
  return count <= max ? count : max - 1;
}

/** "Gmail, Google Calendar, Google Drive and 7 more", from the names left out. */
export function moreLine(names: string[], shown = 3): string {
  if (names.length === 0) return '';
  if (names.length <= shown) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, shown).join(', ')} and ${names.length - shown} more`;
}
