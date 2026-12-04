import { PluginCard } from './PluginCard';
import { PluginList } from './PluginList';
import { PluginSection } from './PluginSection';
import type { PluginCardData } from './types';

export type PluginShelfProps = {
  /** "Most used", "Trending", "New". */
  title: string;
  /** All of the section's plugins, in order; the first `limit` are shown. */
  plugins: PluginCardData[];
  /** How many show here: two rows of two by default, as in the design's three. */
  limit?: number;
  /** Opens the section's own page; offered only when some are left out. */
  onShowAll: () => void;
  onInstall: (id: string) => void;
  /** Opens a plugin's own page. */
  onOpen?: (id: string) => void;
};

/**
 * A dynamic category on the Plugins page: its name, its first few plugins as
 * cards, two to a row, and "Show all →" when there are more. A section with
 * none shows nothing.
 */
export function PluginShelf({ title, plugins, limit = 6, onShowAll, onInstall, onOpen }: PluginShelfProps) {
  if (plugins.length === 0) return null;
  return (
    <PluginSection title={title} onShowAll={plugins.length > limit ? onShowAll : undefined}>
      <PluginList label={title} columns={2}>
        {plugins.slice(0, limit).map((p) => (
          <PluginCard key={p.id} plugin={p} onInstall={() => onInstall(p.id)} onOpen={onOpen && (() => onOpen(p.id))} />
        ))}
      </PluginList>
    </PluginSection>
  );
}
