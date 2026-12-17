import { useState } from 'react';
import { rem } from '../../styles/scale';

/** Globe, shown when a site's logo can't be loaded. */
export function GlobeGlyph({ size }: { size: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" />
      <path d="M1.5 8h13M8 1.5c-3.6 3.6-3.6 9.4 0 13M8 1.5c3.6 3.6 3.6 9.4 0 13" />
    </svg>
  );
}

/** A site's logo, or the globe if it doesn't load (blocked, missing, offline). */
export function SiteLogo({ src, fallbackSize }: { src: string; fallbackSize: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return <GlobeGlyph size={fallbackSize} />;
  return <img src={src} alt="" onError={() => setFailed(src)} />;
}
