import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type KeyboardEvent, type PointerEvent, type ReactNode,
} from 'react';
import { motion } from 'motion/react';
import { Popover, type PopoverCloseReason, type PopoverProps } from './Popover';
import { CheckGlyph, ChevronRightGlyph } from './glyphs';
import './Menu.css';
import { rem } from '../../styles/scale';

type MenuContextValue = {
  /** An item was chosen: close this menu and every menu it opened from. */
  select: () => void;
  /** Which flyout (Effort, More models…) is open, by id. */
  openSub: string | null;
  setOpenSub: (id: string | null) => void;
};

const MenuContext = createContext<MenuContextValue | null>(null);

function useMenu(): MenuContextValue {
  const ctx = useContext(MenuContext);
  if (!ctx) throw new Error('Menu items must be inside a <Menu>.');
  return ctx;
}

export type MenuProps = Omit<PopoverProps, 'onKeyDown'> & {
  /** Fixed width in design px; otherwise it fits its content. */
  width?: number;
};

/**
 * A dropdown menu: a white card under (or beside) its button. Pointing at an
 * item highlights it, the arrow keys move between items, Escape closes.
 * Menus nest: a <MenuSubmenu> opens another <Menu> to the side.
 */
export function Menu({ open, onClose, anchorRef, className, width, role = 'menu', children, ...rest }: MenuProps) {
  const parent = useContext(MenuContext);
  const [openSub, setOpenSub] = useState<string | null>(null);

  useEffect(() => {
    if (!open) setOpenSub(null);
  }, [open]);

  const select = useCallback(() => {
    if (parent) {
      parent.select();
      return;
    }
    onClose('select');
    anchorRef.current?.focus({ preventScroll: true });
  }, [parent, onClose, anchorRef]);

  const ctx = useMemo(() => ({ select, openSub, setOpenSub }), [select, openSub]);

  // In a flyout, the left arrow goes back to the item it opened from.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (parent && e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      onClose('escape');
      anchorRef.current?.focus({ preventScroll: true });
    }
  };

  return (
    <Popover
      {...rest}
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      role={role}
      className={`sd-menu${className ? ` ${className}` : ''}`}
      onKeyDown={onKeyDown}
    >
      <MenuContext.Provider value={ctx}>
        <div className="sd-menu__body" style={width ? { width: rem(width) } : undefined}>
          {children}
        </div>
      </MenuContext.Provider>
    </Popover>
  );
}

/**
 * Pointing at an item: close any other flyout and, if the keyboard had focus
 * on another item, move focus here so only one item is highlighted. Focus in
 * a text field (the project search) stays put, so typing keeps working.
 */
function usePointerFocus(subId: string | null) {
  const ctx = useMenu();
  return (e: PointerEvent<HTMLElement>) => {
    if (ctx.openSub !== subId) ctx.setOpenSub(subId);
    const active = document.activeElement;
    if (active !== e.currentTarget && active instanceof HTMLElement && active.matches('[data-menu-item]:not(input), [data-sd-popover]')) {
      e.currentTarget.focus({ preventScroll: true });
    }
  };
}

export type MenuOptionProps = {
  title: ReactNode;
  /** A second, muted line under the title. */
  description?: ReactNode;
  /** Shows a tick at the right: this is the current choice. */
  checked?: boolean;
  /** Shown before the title (e.g. a project's icon). Animated icons play on hover. */
  icon?: ReactNode;
  onSelect: () => void;
  /** 'menuitemcheckbox' for an on/off choice ("Include completed") rather than one of several. */
  role?: 'menuitemradio' | 'menuitemcheckbox';
  /** Choosing it leaves the menu open, for menus where several choices are made in a row (filters). */
  keepOpen?: boolean;
};

/** One choice in a menu, ticked when it's the current one. */
export function MenuOption({ title, description, checked = false, icon, onSelect, role = 'menuitemradio', keepOpen = false }: MenuOptionProps) {
  const menu = useMenu();
  const onPointerMove = usePointerFocus(null);
  return (
    <motion.button
      type="button"
      role={role}
      aria-checked={checked}
      data-menu-item=""
      className={`sd-menu__item${description ? ' sd-menu__item--two-line' : ''}`}
      initial="rest"
      animate="rest"
      whileHover="hover"
      whileFocus="hover"
      onPointerMove={onPointerMove}
      onClick={() => {
        onSelect();
        if (!keepOpen) menu.select();
      }}
    >
      {icon && <span className="sd-menu__icon">{icon}</span>}
      <span className="sd-menu__text">
        <span className="sd-menu__title">{title}</span>
        {description && <span className="sd-menu__description">{description}</span>}
      </span>
      <span className="sd-menu__check" aria-hidden="true">{checked && <CheckGlyph />}</span>
    </motion.button>
  );
}

export type MenuItemProps = {
  label: ReactNode;
  /** A second, muted line under the label. */
  description?: ReactNode;
  icon?: ReactNode;
  onSelect?: () => void;
  /** What can't be undone ("Delete", "Uninstall"): in red. */
  danger?: boolean;
  /** Its keyboard shortcut, muted at the right ("⌘,"). Display only: the app registers it. */
  shortcut?: string;
  /** A glyph at the right, after the shortcut (a link out of the app). */
  trailing?: ReactNode;
};

/** An action in a menu (e.g. "New project"). */
export function MenuItem({ label, description, icon, onSelect, danger = false, shortcut, trailing }: MenuItemProps) {
  const menu = useMenu();
  const onPointerMove = usePointerFocus(null);
  return (
    <motion.button
      type="button"
      role="menuitem"
      data-menu-item=""
      className={`sd-menu__item${description ? ' sd-menu__item--two-line' : ''}${danger ? ' sd-menu__item--danger' : ''}`}
      initial="rest"
      animate="rest"
      whileHover="hover"
      whileFocus="hover"
      onPointerMove={onPointerMove}
      onClick={() => {
        onSelect?.();
        menu.select();
      }}
    >
      {icon && <span className="sd-menu__icon">{icon}</span>}
      <span className="sd-menu__text">
        <span className="sd-menu__title">{label}</span>
        {description && <span className="sd-menu__description">{description}</span>}
      </span>
      {shortcut && (
        <kbd className="sd-menu__shortcut" aria-label={`Shortcut: ${shortcut}`}>
          {shortcut}
        </kbd>
      )}
      {trailing && <span className="sd-menu__chevron" aria-hidden="true">{trailing}</span>}
    </motion.button>
  );
}

export type MenuSubmenuProps = {
  /** Unique within its menu. */
  id: string;
  label: ReactNode;
  /** The current setting, shown muted before the chevron (e.g. "Medium"). */
  value?: ReactNode;
  width?: number;
  icon?: ReactNode;
  children: ReactNode;
};

/** A row with a chevron that opens another menu to the side, on hover, click or →. */
export function MenuSubmenu({ id, label, value, width, icon, children }: MenuSubmenuProps) {
  const menu = useMenu();
  const ref = useRef<HTMLButtonElement>(null);
  const open = menu.openSub === id;
  const onPointerMove = usePointerFocus(id);
  return (
    <>
      <motion.button
        ref={ref}
        type="button"
        role="menuitem"
        initial="rest"
        animate="rest"
        whileHover="hover"
        whileFocus="hover"
        aria-haspopup="menu"
        aria-expanded={open}
        data-menu-item=""
        data-open={open || undefined}
        className="sd-menu__item"
        onPointerMove={onPointerMove}
        onClick={() => menu.setOpenSub(open ? null : id)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            menu.setOpenSub(id);
          }
        }}
      >
        {icon && <span className="sd-menu__icon">{icon}</span>}
        <span className="sd-menu__text">
          <span className="sd-menu__title">{label}</span>
        </span>
        {value && <span className="sd-menu__value">{value}</span>}
        <span className="sd-menu__chevron" aria-hidden="true"><ChevronRightGlyph /></span>
      </motion.button>
      <Menu
        anchorRef={ref}
        open={open}
        onClose={(reason: PopoverCloseReason) => {
          if (reason !== 'select') menu.setOpenSub(null);
        }}
        placement="right-start"
        offset={3.4}
        alignOffset={6.07} /* menu padding + border */
        width={width}
        aria-label={typeof label === 'string' ? label : undefined}
        initialFocus='[aria-checked="true"]'
      >
        {children}
      </Menu>
    </>
  );
}

/** A small muted title over a group of items ("Pinned", "Permission mode"). */
export function MenuHeading({ children }: { children: ReactNode }) {
  return <div className="sd-menu__heading" role="presentation">{children}</div>;
}

export function MenuDivider() {
  return <div className="sd-menu__divider" role="separator" />;
}
