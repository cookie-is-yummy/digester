import { useRef, useState, type ReactNode } from 'react';
import { Menu, MenuItem } from '../menu/Menu';
import { ArrowLeftGlyph, MoreDotsGlyph } from './glyphs';
import './PluginsPage.css';

export type PluginsPageMoreItem = { id: string; label: string; onSelect: () => void };

export type PluginsPageProps = {
  /** On a page of its own: what the back button returns to ("Plugins"). */
  back?: { label: string; onBack: () => void };
  title: string;
  /** "…" at the right of the heading, and what its menu offers. */
  more?: readonly PluginsPageMoreItem[];
  /** Under the heading: the search, type toggles, filter and Add. */
  toolbar?: ReactNode;
  /** In place of the heading (and its "…"): a plugin's own page has its logo, name and buttons. */
  header?: ReactNode;
  children: ReactNode;
};

/**
 * The Plugins page's frame, for the page itself and the pages it opens (a
 * section's "Show all", a category, the catalog of categories): the back
 * button, the serif heading with "…" at its right, the toolbar and what's
 * listed, in a column that scrolls. Each page fades in as it opens.
 */
export function PluginsPage({ back, title, more, toolbar, header, children }: PluginsPageProps) {
  const moreRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="sd-plugins">
      <div className="sd-plugins__column">
        {back && (
          <button type="button" className="sd-plugins__back" onClick={back.onBack}>
            <ArrowLeftGlyph />
            {back.label}
          </button>
        )}
        {header ?? (
          <div className="sd-plugins__head">
            <h1 className="sd-plugins__heading">{title}</h1>
            {more && more.length > 0 && (
              <>
                <button
                  ref={moreRef}
                  type="button"
                  className="sd-plugins__more"
                  aria-label={`More for ${title}`}
                  aria-haspopup="menu"
                  aria-expanded={open}
                  data-open={open || undefined}
                  onClick={() => setOpen((o) => !o)}
                >
                  <MoreDotsGlyph />
                </button>
                <Menu open={open} onClose={() => setOpen(false)} anchorRef={moreRef} placement="bottom-end" offset={6} width={150} aria-label={`More for ${title}`}>
                  {more.map((item) => (
                    <MenuItem key={item.id} label={item.label} onSelect={item.onSelect} />
                  ))}
                </Menu>
              </>
            )}
          </div>
        )}
        {toolbar && <div className="sd-plugins__toolbar">{toolbar}</div>}
        <div className="sd-plugins__body">{children}</div>
      </div>
    </div>
  );
}
