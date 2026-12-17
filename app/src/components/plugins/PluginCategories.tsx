import { CategoryGrid } from './CategoryGrid';
import { PluginSection } from './PluginSection';
import type { CategoryGroupData, CategoryItemData } from './types';

export type PluginCategoriesProps = {
  /** The ones shown on the page, in order. */
  categories: CategoryItemData[];
  /** Opens the catalog of every category; offered when it holds more than these. */
  onShowAll?: () => void;
  onOpen: (id: string) => void;
};

/** The static categories on the Plugins page: "Categories", "Show all →" and the grid. */
export function PluginCategories({ categories, onShowAll, onOpen }: PluginCategoriesProps) {
  if (categories.length === 0) return null;
  return (
    <PluginSection title="Categories" onShowAll={onShowAll}>
      <CategoryGrid label="Categories" categories={categories} onOpen={onOpen} />
    </PluginSection>
  );
}

/** The catalog of categories (its own page): each group under its heading. Empty groups are left out. */
export function CategoryCatalog({ groups, onOpen }: { groups: CategoryGroupData[]; onOpen: (id: string) => void }) {
  return (
    <>
      {groups
        .filter((g) => g.categories.length > 0)
        .map((g) => (
          <PluginSection key={g.id} title={g.title}>
            <CategoryGrid label={g.title} categories={g.categories} onOpen={onOpen} />
          </PluginSection>
        ))}
    </>
  );
}
