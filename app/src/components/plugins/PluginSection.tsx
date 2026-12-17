import { useId, type ReactNode } from 'react';
import { ArrowRightGlyph } from './glyphs';
import './PluginsPage.css';

export type PluginSectionProps = {
  title: string;
  /** "Show all →" at the right, opening the section's own page; left out when there's nothing more. */
  onShowAll?: () => void;
  children: ReactNode;
};

/** A block of the Plugins page: its name, "Show all →", and what's in it. */
export function PluginSection({ title, onShowAll, children }: PluginSectionProps) {
  const id = useId();
  return (
    <section className="sd-plugin-section" aria-labelledby={id}>
      <div className="sd-plugin-section__head">
        <h2 className="sd-plugin-section__title" id={id}>{title}</h2>
        {onShowAll && (
          <button type="button" className="sd-plugin-section__all" aria-label={`Show all: ${title}`} onClick={onShowAll}>
            Show all
            <ArrowRightGlyph />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}
