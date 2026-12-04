import type { ReactNode, RefObject } from 'react';
import { Menu, MenuDivider, MenuHeading, MenuItem, MenuOption, MenuSubmenu } from '../menu/Menu';
import type { PopoverCloseReason } from '../menu/Popover';
import { modKey } from '../sidebar/SidebarButton';
import { useStoredText } from '../../settings/useStoredText';
import { AgentGlyph, AppsGlyph, DataGlyph, InfoGlyph, KeyboardGlyph, LanguageGlyph, LogOutGlyph, OutGlyph, SettingsGlyph, UpgradeGlyph, UsageGlyph } from './glyphs';
import './AccountMenu.css';

/** What the account menu asks the app to do. */
export type AccountChoice = 'settings' | 'shortcuts' | 'usage' | 'data' | 'upgrade' | 'agent' | 'apps' | 'about' | 'privacy-policy' | 'terms' | 'log-out';

type Item = { id: AccountChoice; label: string; icon: () => ReactNode; shortcut?: string };

/** The menu's groups, top to bottom, with a line between. Language and Learn more open to the side. */
const GROUPS: readonly (readonly (Item | 'language' | 'learn-more')[])[] = [
  [
    { id: 'settings', label: 'Settings', icon: SettingsGlyph, shortcut: ',' },
    { id: 'shortcuts', label: 'Keyboard shortcuts', icon: KeyboardGlyph, shortcut: '/' },
    { id: 'usage', label: 'Usage', icon: UsageGlyph },
    { id: 'data', label: 'Your data', icon: DataGlyph },
    'language',
    'learn-more',
  ],
  [
    { id: 'upgrade', label: 'Upgrade plan', icon: UpgradeGlyph },
    { id: 'agent', label: 'Connect your AI agent', icon: AgentGlyph },
    { id: 'apps', label: 'Get apps and extensions', icon: AppsGlyph },
  ],
  [{ id: 'log-out', label: 'Log out', icon: LogOutGlyph }],
];

const LEARN_MORE: readonly { id: AccountChoice; label: string }[] = [
  { id: 'about', label: 'About Scroll Digest' },
  { id: 'privacy-policy', label: 'Privacy policy' },
  { id: 'terms', label: 'Terms of service' },
];

const LANGUAGES = [{ value: 'en-US', label: 'English (United States)' }] as const;

export type AccountMenuProps = {
  open: boolean;
  onClose: (reason: PopoverCloseReason) => void;
  anchorRef: RefObject<HTMLElement | null>;
  /** Shown at the top, muted. */
  email: string;
  /** Its width in design px: the account row's. */
  width?: number;
  onChoose: (choice: AccountChoice) => void;
};

/**
 * The account menu, from the account row at the foot of the sidebar: the
 * account's email, then Settings and the rest, a line, the plan and apps, a
 * line, and Log out. It opens above the row, as wide as it.
 */
export function AccountMenu({ open, onClose, anchorRef, email, width = 220, onChoose }: AccountMenuProps) {
  const [language, setLanguage] = useStoredText('language');
  const mod = modKey();
  return (
    <Menu open={open} onClose={onClose} anchorRef={anchorRef} placement="bottom-start" offset={6} width={width} className="sd-account-menu" aria-label="Account">
      <MenuHeading>{email}</MenuHeading>
      {GROUPS.map((group, i) => (
        <div key={i} role="none">
          {i > 0 && <MenuDivider />}
          {group.map((item) =>
            item === 'language' ? (
              <MenuSubmenu key="language" id="language" label="Language" icon={<LanguageGlyph />} width={200}>
                {LANGUAGES.map((l) => (
                  <MenuOption key={l.value} title={l.label} checked={language === l.value} onSelect={() => setLanguage(l.value)} />
                ))}
                <p className="sd-menu__empty">More languages are coming.</p>
              </MenuSubmenu>
            ) : item === 'learn-more' ? (
              <MenuSubmenu key="learn-more" id="learn-more" label="Learn more" icon={<InfoGlyph />} width={190}>
                {LEARN_MORE.map((l) => (
                  <MenuItem key={l.id} label={l.label} trailing={<OutGlyph />} onSelect={() => onChoose(l.id)} />
                ))}
              </MenuSubmenu>
            ) : (
              <MenuItem
                key={item.id}
                label={item.label}
                icon={<item.icon />}
                shortcut={item.shortcut ? `${mod}${mod === '⌘' ? '' : '+'}${item.shortcut}` : undefined}
                onSelect={() => onChoose(item.id)}
              />
            ),
          )}
        </div>
      ))}
    </Menu>
  );
}
