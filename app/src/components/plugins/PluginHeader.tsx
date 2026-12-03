import { useRef, useState } from 'react';
import { Menu, MenuItem } from '../menu/Menu';
import { AddGlyph, MoreDotsGlyph, SmallTickGlyph } from './glyphs';
import { VerifiedBadge } from './PluginBadge';
import { PluginLogo } from './PluginLogo';
import type { PluginCardData } from './types';
import '../rules/buttons.css';
import './PluginDetail.css';

export type PluginHeaderProps = {
  plugin: PluginCardData;
  /** After the maker: what it does, in a few words. */
  tagline: string;
  onAdd: () => void;
  /** Turn it on (true) or off. */
  onSetEnabled: (enabled: boolean) => void;
  /** Not offered for one included with the app. */
  onUninstall: () => void;
};

/**
 * The top of a plugin's own page: its logo on a tile, its name in the
 * serif (with the badge), who made it and what it does; at the right
 * "✓ Added" (or "Disabled", or a dark "Add" for one not yet added) and
 * "…" for turning it off or uninstalling it.
 */
export function PluginHeader({ plugin, tagline, onAdd, onSetEnabled, onUninstall }: PluginHeaderProps) {
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const added = plugin.state !== 'available';
  const off = plugin.state === 'disabled';
  const line = [plugin.publisher, tagline].filter(Boolean);
  return (
    <header className="sd-plugin-head">
      <span className="sd-plugin-head__logo" data-off={off || undefined}>
        <PluginLogo logo={plugin.logo} size={27} />
      </span>
      <div className="sd-plugin-head__text">
        <h1 className="sd-plugin-head__name">
          <span>{plugin.name}</span>
          {plugin.verified && <VerifiedBadge />}
        </h1>
        {/* The dot keeps to the maker's name, so a wrapped line never starts with it. */}
        <p className="sd-plugin-head__line">{line.join('\u00a0· ')}</p>
      </div>
      <div className="sd-plugin-head__end">
        {!added ? (
          <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={onAdd}>
            <AddGlyph />
            Add
          </button>
        ) : (
          <span className="sd-plugin-head__state" data-off={off || undefined}>
            {!off && <SmallTickGlyph />}
            {off ? 'Disabled' : 'Added'}
          </span>
        )}
        {added && (plugin.canTurnOff || !plugin.included) && (
          <>
            <button
              ref={more}
              type="button"
              className="sd-plugins__more"
              aria-label={`More for ${plugin.name}`}
              aria-haspopup="menu"
              aria-expanded={open}
              data-open={open || undefined}
              onClick={() => setOpen((o) => !o)}
            >
              <MoreDotsGlyph />
            </button>
            <Menu open={open} onClose={() => setOpen(false)} anchorRef={more} placement="bottom-end" offset={6} width={132} aria-label={`${plugin.name} options`}>
              {plugin.canTurnOff && <MenuItem label={off ? 'Enable' : 'Disable'} onSelect={() => onSetEnabled(off)} />}
              {!plugin.included && <MenuItem label="Uninstall" danger onSelect={onUninstall} />}
            </Menu>
          </>
        )}
      </div>
    </header>
  );
}
