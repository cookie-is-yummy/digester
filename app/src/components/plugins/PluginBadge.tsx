import { VerifiedGlyph } from './glyphs';

/** After a verified plugin's name: we've reviewed what it reads, what it can change, and that it keeps to the platform's terms. */
export function VerifiedBadge() {
  return (
    <span className="sd-plugin-badge" role="img" aria-label="Verified" title="Verified: reviewed by us">
      <VerifiedGlyph />
    </span>
  );
}

/** The plugin's type and who made it, after any chips ("Included", "Disabled"). */
export function PluginMeta({ parts, chips = [] }: { parts: string[]; chips?: string[] }) {
  const shown = parts.filter(Boolean);
  return (
    <span className="sd-plugin-meta">
      {chips.map((c) => (
        <span key={c} className="sd-plugin-meta__chip">{c}</span>
      ))}
      {shown.map((p, i) => (
        <span key={p} className="sd-plugin-meta__part">
          {(i > 0 || chips.length > 0) && <span className="sd-plugin-meta__dot" aria-hidden="true">·</span>}
          {p}
        </span>
      ))}
    </span>
  );
}
