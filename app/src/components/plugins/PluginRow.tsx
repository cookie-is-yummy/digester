import { useRef, useState } from 'react';
import { Menu, MenuItem } from '../menu/Menu';
import { MoreDotsGlyph } from './glyphs';
import { PluginMeta, VerifiedBadge } from './PluginBadge';
import { PluginLogo } from './PluginLogo';
import type { PluginCardData } from './types';
import './plugins.css';

export type PluginRowProps = {
  plugin: PluginCardData;
  /** Turn it on (true) or off. */
  onSetEnabled: (enabled: boolean) => void;
  /** Uninstall it; not offered for one included with the app. */
  onUninstall: () => void;
  /** Opens its own page: the whole row is the button, "…" sits above it. */
  onOpen?: () => void;
};

/**
 * An installed plugin, as a row: its logo, its name (and the verified
 * badge), what it is and who made it ("Included" for ours), and a "…" for
 * turning it off or uninstalling it. One that's off is faded. Pointed at,
 * it fills; clicked, it opens the plugin's page.
 */
export function PluginRow({ plugin, onSetEnabled, onUninstall, onOpen }: PluginRowProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const off = plugin.state === 'disabled';
  const chips = [...(plugin.included ? ['Included'] : []), ...(off ? ['Disabled'] : [])];
  // Nothing to offer for one that can be neither turned off nor uninstalled: no "…".
  const menu = plugin.canTurnOff || !plugin.included;
  return (
    <li className="sd-plugin-row" data-off={off || undefined} data-open={open || undefined} data-openable={onOpen ? '' : undefined}>
      {onOpen && <button type="button" className="sd-plugin__open" aria-label={`Open ${plugin.name}`} onClick={onOpen} />}
      <PluginLogo logo={plugin.logo} />
      <span className="sd-plugin-row__body">
        <span className="sd-plugin__name">
          <span className="sd-plugin__name-text">{plugin.name}</span>
          {plugin.verified && <VerifiedBadge />}
        </span>
        <PluginMeta chips={chips} parts={plugin.included ? [plugin.typeLabel] : [plugin.typeLabel, plugin.publisher]} />
      </span>
      {menu && (
        <button
          ref={button}
          type="button"
          className="sd-plugin-row__more"
          aria-label={`More for ${plugin.name}`}
          aria-haspopup="menu"
          aria-expanded={open}
          data-open={open || undefined}
          onClick={() => setOpen((o) => !o)}
        >
          <MoreDotsGlyph />
        </button>
      )}
      {menu && (
        <Menu open={open} onClose={() => setOpen(false)} anchorRef={button} placement="bottom-end" offset={6} width={132} aria-label={`${plugin.name} options`}>
          {plugin.canTurnOff && <MenuItem label={off ? 'Enable' : 'Disable'} onSelect={() => onSetEnabled(off)} />}
          {!plugin.included && <MenuItem label="Uninstall" danger onSelect={onUninstall} />}
        </Menu>
      )}
    </li>
  );
}
