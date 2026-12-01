import type { ReactNode } from 'react';
import { ArrowLeftGlyph } from './glyphs';
import './PluginsPage.css';

export type PluginsPageProps = {
  /** On a page of its own: what the back button returns to ("Plugins"). */
  back?: { label: string; onBack: () => void };
  title: string;
  /** Under the heading: the search, type toggles, filter and Add. */
  toolbar?: ReactNode;
  children: ReactNode;
};

/**
 * The Plugins page's frame, for the page itself and the pages it opens (a
 * section's "Show all", a category, the catalog of categories): the back
 * button, the heading, the toolbar and what's listed, in a column that
 * scrolls. Each page fades in as it opens.
 */
export function PluginsPage({ back, title, toolbar, children }: PluginsPageProps) {
  return (
    <div className="sd-plugins">
      <div className="sd-plugins__column">
        {back && (
          <button type="button" className="sd-plugins__back" onClick={back.onBack}>
            <ArrowLeftGlyph />
            {back.label}
          </button>
        )}
        <h1 className="sd-plugins__heading" data-sub={back ? '' : undefined}>{title}</h1>
        {toolbar && <div className="sd-plugins__toolbar">{toolbar}</div>}
        <div className="sd-plugins__body">{children}</div>
      </div>
    </div>
  );
}
