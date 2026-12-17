import { CategoryGlyph } from './glyphs';
import type { CategoryItemData } from './types';
import './PluginsPage.css';

export type CategoryGridProps = {
  /** Its accessible name ("Categories", "Media"). */
  label: string;
  categories: CategoryItemData[];
  onOpen: (id: string) => void;
};

/** Static categories, four to a row (two, then one, as it narrows): each its icon and name, opening its own page. */
export function CategoryGrid({ label, categories, onOpen }: CategoryGridProps) {
  return (
    <div className="sd-plugin-categories-wrap">
      <ul className="sd-plugin-categories" aria-label={label}>
        {categories.map((c) => (
          <li key={c.id}>
            <button type="button" className="sd-plugin-category" onClick={() => onOpen(c.id)}>
              <span className="sd-plugin-category__icon"><CategoryGlyph icon={c.icon} /></span>
              <span className="sd-plugin-category__label">{c.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
