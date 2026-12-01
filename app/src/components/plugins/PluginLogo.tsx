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
export function PluginLogo({ logo, size = SIZE }: { logo: PluginLogoData; size?: number }) {
  const box = size === SIZE ? undefined : { width: chromeRem(size), height: chromeRem(size) };
  const [failed, setFailed] = useState(false);
  const id = logo.kind === 'url' ? logo.fallback : logo.id;
  if (logo.kind === 'url' && !failed) {
    return (
      <span className="sd-plugin-logo" style={box}>
        <img src={logo.url} alt="" width={chromeRem(size)} height={chromeRem(size)} draggable={false} onError={() => setFailed(true)} />
      </span>
    );
  }
  const mark = pluginMark(id, size);
  return mark ? (
    <span className="sd-plugin-logo" style={box}>{mark}</span>
  ) : (
    <span className="sd-plugin-logo sd-plugin-logo--tile" style={box}><PluginTileGlyph id={id} /></span>
  );
}
