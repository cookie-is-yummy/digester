import { HintButton } from '../tooltip/HintButton';
import { AddGlyph, AddedGlyph } from './glyphs';
import { PluginMeta, VerifiedBadge } from './PluginBadge';
import { PluginLogo } from './PluginLogo';
import type { PluginCardData } from './types';
import './plugins.css';

export type PluginCardProps = {
  plugin: PluginCardData;
  onInstall: () => void;
  /** Opens its own page: the whole card is the button, "+" sits above it. */
  onOpen?: () => void;
};

/**
 * A plugin to add: its logo, name and badge, what it does, what it is and
 * who made it. Pointed at (or reached from the keyboard), it fills and its
 * "+" fades in; once added, a tick stays in its place.
 */
export function PluginCard({ plugin, onInstall, onOpen }: PluginCardProps) {
  const added = plugin.state !== 'available';
  return (
    <li className="sd-plugin-card" data-added={added || undefined} data-openable={onOpen ? '' : undefined}>
      {onOpen && <button type="button" className="sd-plugin__open" aria-label={`Open ${plugin.name}`} onClick={onOpen} />}
      <PluginLogo logo={plugin.logo} />
      <span className="sd-plugin-card__body">
        <span className="sd-plugin__name">
          <span className="sd-plugin__name-text">{plugin.name}</span>
          {plugin.verified && <VerifiedBadge />}
        </span>
        <span className="sd-plugin-card__text">{plugin.description}</span>
        <PluginMeta parts={[plugin.typeLabel, plugin.publisher]} />
      </span>
      <HintButton
        className="sd-plugin-card__add"
        label={added ? `${plugin.name} is added` : `Add ${plugin.name}`}
        placement="above"
        aria-disabled={added || undefined}
        onClick={() => {
          if (!added) onInstall();
        }}
      >
        {added ? <AddedGlyph /> : <AddGlyph />}
      </HintButton>
    </li>
  );
}
