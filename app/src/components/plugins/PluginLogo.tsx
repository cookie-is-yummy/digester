import { useState } from 'react';
import { chromeRem } from '../../styles/scale';
import { PluginTileGlyph, pluginMark } from './marks';
import type { PluginLogoData } from './types';
import './PluginLogo.css';

/** Logos are drawn this many design px across. */
const SIZE = 23;

/**
 * A plugin's logo: the one the backend sent, else the app's own for its id,
 * else its glyph on a filled tile. A logo that fails to load falls back the
 * same way.
 */
export function PluginLogo({ logo }: { logo: PluginLogoData }) {
  const [failed, setFailed] = useState(false);
  const id = logo.kind === 'url' ? logo.fallback : logo.id;
  if (logo.kind === 'url' && !failed) {
    return (
      <span className="sd-plugin-logo">
        <img src={logo.url} alt="" width={chromeRem(SIZE)} height={chromeRem(SIZE)} draggable={false} onError={() => setFailed(true)} />
      </span>
    );
  }
  const mark = pluginMark(id, SIZE);
  return mark ? (
    <span className="sd-plugin-logo">{mark}</span>
  ) : (
    <span className="sd-plugin-logo sd-plugin-logo--tile"><PluginTileGlyph id={id} /></span>
  );
}
