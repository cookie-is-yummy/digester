import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Dialog } from '../dialog/Dialog';
import { Menu } from '../menu/Menu';
import { DialogCloseGlyph } from '../rules/glyphs';
import { MoreGlyph } from '../sidebar/icons';
import { ReturnGlyph } from './glyphs';
import { Highlighted } from './Highlighted';
import type { MatchRange } from '../../search/types';
import './SearchDialog.css';

export type SearchRowData = {
  /** Unique in the list: kind and id ("chat:k2"). */
  key: string;
  icon: ReactNode;
  title: string;
  /** Where what's typed is in the title, shown stronger. */
  titleMatch?: MatchRange;
  /** After the title, muted: its project ("· Work"). */
  context?: string;
  /** A little of its text, in quotes, when that's where it matched. */
  snippet?: { text: string; match: MatchRange };
  /** At the right while it isn't pointed at: "Today", "On hold", "2 new". */
  meta?: string;
  /** A small label after the title ("Beta"). */
  badge?: string;
  /** Whether it has a "…" menu (what its "…" in the sidebar or on its page offers). */
  hasMenu?: boolean;
};

/** Rows under a heading; a group without a title is listed without one (the matches for what's typed). */
export type SearchGroupData = { id: string; title?: string; rows: SearchRowData[] };

export type SearchTabData = { id: string; label: string };

export type SearchDialogProps = {
  open: boolean;
  onClose: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  /** All, then a tab per kind of thing ("Chats", "Projects"…). */
  tabs: readonly SearchTabData[];
  tab: string;
  onTabChange: (id: string) => void;
  groups: readonly SearchGroupData[];
  /** A row chosen: clicked, or Enter on it. */
  onChoose: (key: string) => void;
  /** A row's "…" menu: MenuItems, as its own "…" elsewhere would show them. */
  renderMenu?: (key: string) => ReactNode;
  /** Tab: start a chat with what's typed. */
  onCompose?: () => void;
  /** Under the field when nothing matches. */
  empty?: string;
};

/**
 * The search (⌘K), over the page: a field, the kinds of thing to look in
 * (All, Chats, …; the chosen one on a chip that slides), and what's found,
 * by heading. Before anything's typed it suggests: what needs attention,
 * what's active, recent things, and things to start. What's typed shows
 * stronger where it matched.
 *
 * One row at a time is highlighted, by pointing or the arrow keys: it shows
 * its "…" (its menu) and ↵ in place of its date. Enter opens it, ⌥Enter its
 * menu, ← and → change the kind (at either end of the text), Tab starts a
 * chat with what's typed, Escape closes. The list keeps its height as
 * results change, so the box doesn't jump while typing.
 */
export function SearchDialog({
  open, onClose, query, onQueryChange, tabs, tab, onTabChange, groups, onChoose, renderMenu, onCompose, empty = 'Nothing matches that.',
}: SearchDialogProps) {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const chip = `sd-finder-chip-${useId()}`;
  const rows = groups.flatMap((g) => g.rows);
  const [highlight, setHighlight] = useState(0);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  // Moved by the keys: bring it into view (pointing at one needs no scroll).
  const byKeys = useRef(false);

  // What's typed or the tab changed: back to the first row.
  const listKey = `${tab}\n${query}`;
  const [seenList, setSeenList] = useState(listKey);
  if (listKey !== seenList) {
    setSeenList(listKey);
    setHighlight(0);
  }
  const at = Math.min(highlight, Math.max(0, rows.length - 1));
  const current = rows[at];

  useEffect(() => {
    if (!byKeys.current || !current) return;
    byKeys.current = false;
    list.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(current.key)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  useEffect(() => {
    if (!open) setMenuKey(null);
  }, [open]);

  const openMenu = (key: string) => {
    const button = buttons.current.get(key);
    if (!button || !renderMenu) return;
    anchor.current = button;
    setMenuKey(key);
  };
  const stillOpen = useRef(open);
  stillOpen.current = open;
  const closeMenu = () => {
    setMenuKey(null);
    // After the menu gives focus back to its button: the field keeps the keys (unless what was chosen closed the search).
    requestAnimationFrame(() => {
      if (stillOpen.current) input.current?.focus({ preventScroll: true });
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const field = e.currentTarget;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      byKeys.current = true;
      setHighlight((at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length);
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!current) return;
      if (e.altKey) {
        if (current.hasMenu) openMenu(current.key);
      } else onChoose(current.key);
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey && field.selectionStart === field.selectionEnd) {
      const left = e.key === 'ArrowLeft';
      if (left ? field.selectionStart !== 0 : field.selectionEnd !== field.value.length) return;
      const k = tabs.findIndex((t) => t.id === tab);
      const next = tabs[k + (left ? -1 : 1)];
      if (!next) return;
      e.preventDefault();
      onTabChange(next.id);
    } else if (e.key === 'Tab' && !e.shiftKey && onCompose) {
      e.preventDefault();
      e.stopPropagation();
      onCompose();
    }
  };

  const head = (
    <input
      ref={input}
      className="sd-finder__field"
      type="text"
      placeholder="Search"
      aria-label="Search"
      role="combobox"
      aria-expanded="true"
      aria-controls={listId}
      aria-activedescendant={current ? `${listId}-${current.key}` : undefined}
      autoComplete="off"
      spellCheck={false}
      value={query}
      onChange={(e) => onQueryChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  );

  const hint = (label: string, ...keys: ReactNode[]) => (
    <span className="sd-finder__hint">
      {label}
      {keys.map((k, i) => (
        <kbd key={i} className="sd-finder__key">
          {k}
        </kbd>
      ))}
    </span>
  );

  let index = -1;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Search"
      head={head}
      placement="top"
      width={600}
      className="sd-finder"
      initialFocus=".sd-finder__field"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          {hint('Close', 'Esc')}
          {hint('Change type', '←', '→')}
          {renderMenu && hint('Actions', '⌥', <ReturnGlyph key="r" />)}
          <span className="sd-finder__foot-gap" />
          {onCompose && hint('Compose', 'Tab')}
        </>
      }
    >
      <div className="sd-finder__tabs" role="tablist" aria-label="What to search">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            tabIndex={-1}
            aria-selected={t.id === tab}
            className="sd-finder__tab"
            onClick={() => {
              onTabChange(t.id);
              input.current?.focus({ preventScroll: true });
            }}
          >
            {t.id === tab && <motion.span layoutId={chip} className="sd-finder__tab-chip" transition={{ type: 'tween', duration: 0.28, ease: [0.32, 0.72, 0, 1] }} aria-hidden="true" />}
            <span className="sd-finder__tab-label">{t.label}</span>
          </button>
        ))}
      </div>
      <div ref={list} id={listId} className="sd-finder__list sd-scroll" role="listbox" aria-label="Results" data-searching={query.trim() ? true : undefined}>
        {rows.length === 0 && <p className="sd-finder__empty">{empty}</p>}
        {groups.map((g) => (
          <Fragment key={g.id}>
            {g.title && g.rows.length > 0 && (
              <div className="sd-finder__heading" role="presentation">
                {g.title}
              </div>
            )}
            {g.rows.map((row) => {
              index += 1;
              const i = index;
              const on = i === at;
              return (
                <div
                  key={row.key}
                  id={`${listId}-${row.key}`}
                  data-key={row.key}
                  role="option"
                  aria-selected={on}
                  className="sd-finder__row"
                  data-highlighted={on || undefined}
                  data-menu-open={menuKey === row.key || undefined}
                  onPointerMove={() => {
                    if (!menuKey && i !== at) setHighlight(i);
                  }}
                  onMouseDown={(e) => e.preventDefault() /* the field keeps focus */}
                  onClick={() => onChoose(row.key)}
                >
                  <span className="sd-finder__icon">{row.icon}</span>
                  <span className="sd-finder__text">
                    <span className="sd-finder__title">
                      <Highlighted text={row.title} match={row.titleMatch} />
                    </span>
                    {row.context && <span className="sd-finder__context"> · {row.context}</span>}
                    {row.badge && <span className="sd-finder__badge">{row.badge}</span>}
                    {row.snippet && (
                      <span className="sd-finder__snippet">
                        “<Highlighted text={row.snippet.text} match={row.snippet.match} />”
                      </span>
                    )}
                  </span>
                  <span className="sd-finder__end">
                    {row.meta && <span className="sd-finder__meta">{row.meta}</span>}
                    <span className="sd-finder__actions">
                      {row.hasMenu && renderMenu && (
                        <button
                          ref={(el) => {
                            if (el) buttons.current.set(row.key, el);
                            else buttons.current.delete(row.key);
                          }}
                          type="button"
                          tabIndex={-1}
                          className="sd-finder__more"
                          aria-label={`More for ${row.title}`}
                          aria-haspopup="menu"
                          aria-expanded={menuKey === row.key}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (menuKey === row.key) closeMenu();
                            else openMenu(row.key);
                          }}
                        >
                          <MoreGlyph />
                        </button>
                      )}
                      <span className="sd-finder__return" aria-hidden="true">
                        <ReturnGlyph />
                      </span>
                    </span>
                  </span>
                </div>
              );
            })}
          </Fragment>
        ))}
      </div>
      {renderMenu && (
        <Menu
          open={menuKey !== null}
          onClose={closeMenu}
          anchorRef={anchor}
          placement="bottom-end"
          offset={6}
          width={180}
          aria-label="Options"
        >
          {menuKey && renderMenu(menuKey)}
        </Menu>
      )}
    </Dialog>
  );
}
