import { KeysForm } from '../../desktop/KeysForm';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import { Switch } from '../switch/Switch';
import { Dropdown } from '../dropdown/Dropdown';
import { modKey } from '../sidebar/SidebarButton';
import {
  AccountGlyph,
  AgentGlyph,
  AppearanceGlyph,
  AppsGlyph,
  BillingGlyph,
  DataGlyph,
  DemoGlyph,
  DeveloperGlyph,
  FindGlyph,
  KeyboardGlyph,
  NotificationsGlyph,
  PlaybackGlyph,
  UsageGlyph,
} from '../account/glyphs';
import { ACCOUNT, ALL_SECTIONS, SETTINGS_SECTIONS, findSettings, type SettingsAction, type SettingsRow, type SettingsSectionId } from '../../settings/sections';
import { SHORTCUTS } from '../../settings/shortcuts';
import { useStoredSetting } from '../../settings/useStoredSetting';
import { useStoredText } from '../../settings/useStoredText';
import { revealTheme } from '../../settings/themeReveal';
import { thisDevice } from '../../settings/thisDevice';
import { PluginsIcon } from '../icons/PluginsIcon';
import './SettingsDialog.css';

const ICONS: Record<SettingsSectionId, () => ReactNode> = {
  account: AccountGlyph,
  billing: BillingGlyph,
  usage: UsageGlyph,
  appearance: AppearanceGlyph,
  playback: PlaybackGlyph,
  notifications: NotificationsGlyph,
  privacy: DataGlyph,
  agent: AgentGlyph,
  plugins: () => <PluginsIcon />, // the sidebar's own
  shortcuts: KeyboardGlyph,
  apps: AppsGlyph,
  demo: DemoGlyph,
  developer: DeveloperGlyph,
};

export type SettingsDialogProps = {
  open: boolean;
  onClose: () => void;
  /** The section shown. */
  section: SettingsSectionId;
  onSection: (id: SettingsSectionId) => void;
  /** A button that leaves Settings for a page of the app (Plugins, the personal context). */
  onAction: (action: SettingsAction) => void;
  /** The accounts Settings › Demo offers. */
  accounts?: AccountChoice;
  /** What a `value` row shows in place of its stand-in words, by row id (figures read from the backend). */
  values?: Readonly<Record<string, string>>;
  /** Rows this backend can't serve yet, by id: shown as "Soon". */
  waiting?: ReadonlySet<string>;
};

/** The person's own account and the demo accounts, which one this page shows, and what switching does. */
export type AccountChoice = {
  /** Each demo: its id, name and a line about it. */
  demos: readonly { id: string; label: string; blurb: string }[];
  /** The demo this page shows, or null for the person's own account. */
  current: string | null;
  /** Load the page as that account (null: the person's own). */
  onSwitch: (id: string | null) => void;
  /** Start the current demo again from its data. */
  onReset: (id: string) => void;
  /** The app reads from a backend, so a demo shows what the backend has for it. */
  backend: boolean;
};

/**
 * Settings: the sections down the left under a search, the chosen one on
 * the right. Typing in the search lists every setting that matches, by
 * section, each one usable where it's found. Everything shown is drawn from
 * settings/sections.ts.
 */
export function SettingsDialog({ open, onClose, section, onSection, onAction, accounts, values, waiting }: SettingsDialogProps) {
  const [query, setQuery] = useState('');
  const pane = useRef<HTMLDivElement>(null);
  const found = useMemo(() => findSettings(query), [query]);
  const searching = query.trim().length > 0;
  const shown = ALL_SECTIONS.find((s) => s.id === section) ?? ALL_SECTIONS[0];

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);
  useEffect(() => {
    pane.current?.scrollTo({ top: 0 });
  }, [section, searching]);

  const go = (id: SettingsSectionId) => {
    setQuery('');
    onSection(id);
  };

  return (
    <Dialog open={open} onClose={onClose} title="Settings" width={960} className="sd-settings" closeIcon={<DialogCloseGlyph />} initialFocus=".sd-settings__find input">
      <div className="sd-settings__layout">
        <nav className="sd-settings__nav" aria-label="Settings">
          <label className="sd-settings__find">
            <span className="sd-settings__find-icon" aria-hidden="true">
              <FindGlyph size={12} />
            </span>
            <input
              className="sd-input"
              type="search"
              placeholder="Search"
              aria-label="Search settings"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.preventDefault();
                  setQuery('');
                }
              }}
            />
          </label>
          {SETTINGS_SECTIONS.map((group, i) => (
            <div key={i} className="sd-settings__nav-group">
              {group.map((s) => {
                const Icon = ICONS[s.id];
                const current = !searching && s.id === shown.id;
                return (
                  <motion.button
                    key={s.id}
                    type="button"
                    initial="rest"
                    animate="rest"
                    whileHover="hover"
                    whileFocus="hover"
                    className="sd-settings__nav-item sd-type--body"
                    aria-current={current ? 'page' : undefined}
                    data-dim={(searching && !found.some((f) => f.section.id === s.id)) || undefined}
                    onClick={() => go(s.id)}
                  >
                    <span className="sd-settings__nav-icon">
                      <Icon />
                    </span>
                    {s.label}
                  </motion.button>
                );
              })}
            </div>
          ))}
        </nav>
        <div ref={pane} className="sd-settings__pane sd-scroll">
          {searching ? (
            found.length ? (
              found.map(({ section: s, rows }) => (
                <section key={s.id} className="sd-settings__group">
                  <button type="button" className="sd-settings__found-in sd-type--small" onClick={() => go(s.id)}>
                    {s.label}
                  </button>
                  {rows.map((row) => (
                    <Row
                      key={row.id}
                      row={row.kind === 'value' && values?.[row.id] ? { ...row, value: values[row.id] } : waiting?.has(row.id) ? { ...row, soon: true } : row}
                      onAction={onAction}
                      accounts={accounts}
                    />
                  ))}
                </section>
              ))
            ) : (
              <p className="sd-settings__empty sd-type--body">No setting matches “{query.trim()}”.</p>
            )
          ) : (
            <>
              <h3 className="sd-settings__title sd-type--section">{shown.label}</h3>
              {shown.intro && <p className="sd-settings__intro sd-type--small">{shown.intro}</p>}
              {shown.groups.map((g) => (
                <section key={g.id} className="sd-settings__group" aria-label={g.title}>
                  {g.title && (
                    <div className="sd-settings__group-head">
                      <h4 className="sd-settings__group-title sd-type--heading">{g.title}</h4>
                      {g.rows
                        .filter((row) => row.kind === 'button' && row.inHeading)
                        .map((row) => (
                          <HeadingButton key={row.id} row={waiting?.has(row.id) ? { ...row, soon: true } : row} onAction={onAction} />
                        ))}
                    </div>
                  )}
                  {g.rows
                    .filter((row) => !(g.title && row.kind === 'button' && row.inHeading))
                    .map((row) => (
                      <Row
                        key={row.id}
                        row={row.kind === 'value' && values?.[row.id] ? { ...row, value: values[row.id] } : waiting?.has(row.id) ? { ...row, soon: true } : row}
                        onAction={onAction}
                        accounts={accounts}
                      />
                    ))}
                </section>
              ))}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

/** A group's one action, beside its title ("Log out of all devices" by "Where you're logged in"). */
function HeadingButton({ row, onAction }: { row: SettingsRow; onAction: (action: SettingsAction) => void }) {
  if (row.kind !== 'button') return null;
  return (
    <button
      type="button"
      className={`sd-btn sd-btn--sm${row.danger ? ' sd-btn--danger' : ''}`}
      disabled={row.soon}
      title={row.soon ? 'Soon' : undefined}
      onClick={() => row.action && onAction(row.action)}
    >
      {row.button}
    </button>
  );
}

function Soon() {
  return <span className="sd-settings__soon sd-badge">Soon</span>;
}

/** One setting: its words on the left, what sets it on the right (or under, for a list). */
function Row({ row, onAction, accounts }: { row: SettingsRow; onAction: (action: SettingsAction) => void; accounts?: AccountChoice }) {
  const labelId = useId();
  const wide = row.kind === 'custom' && row.render !== 'photo';
  return (
    <div className="sd-settings__row" data-kind={row.kind} data-wide={wide || undefined} data-soon={row.soon || undefined}>
      <div className="sd-settings__words">
        <span id={labelId} className="sd-settings__label sd-type--body">
          {row.label}
          {row.soon && <Soon />}
        </span>
        {row.description && <span className="sd-settings__description sd-type--small">{row.description}</span>}
      </div>
      <div className="sd-settings__control">
        <Control row={row} labelId={labelId} onAction={onAction} accounts={accounts} />
      </div>
    </div>
  );
}

function Control({ row, labelId, onAction, accounts }: { row: SettingsRow; labelId: string; onAction: (action: SettingsAction) => void; accounts?: AccountChoice }) {
  switch (row.kind) {
    case 'switch':
      return row.setting && !row.soon ? (
        <StoredSwitch name={row.setting} labelId={labelId} />
      ) : (
        <Switch size="md" checked={false} onChange={() => {}} labelledBy={labelId} disabled />
      );
    case 'text':
      return <StoredText row={row} labelId={labelId} />;
    case 'select':
      return <StoredChoice row={row} labelId={labelId} />;
    case 'button':
      return (
        <button
          type="button"
          className={`sd-btn${row.danger ? ' sd-btn--danger' : ''}`}
          disabled={row.soon}
          aria-describedby={labelId}
          onClick={() => row.action && onAction(row.action)}
        >
          {row.button}
        </button>
      );
    case 'value':
      return <span className="sd-settings__value sd-type--body">{row.value}</span>;
    case 'custom':
      return row.render === 'photo' ? (
        <Photo />
      ) : row.render === 'devices' ? (
        <Devices />
      ) : row.render === 'accounts' ? (
        <Accounts choice={accounts} labelId={labelId} />
      ) : row.render === 'keys' ? (
        <KeysForm labelId={labelId} />
      ) : (
        <Shortcuts />
      );
  }
}

function StoredSwitch({ name, labelId }: { name: NonNullable<Extract<SettingsRow, { kind: 'switch' }>['setting']>; labelId: string }) {
  const [on, setOn] = useStoredSetting(name);
  return <Switch size="md" checked={on} onChange={setOn} labelledBy={labelId} />;
}

function StoredText({ row, labelId }: { row: Extract<SettingsRow, { kind: 'text' }>; labelId: string }) {
  const [value, setValue] = useStoredText(row.setting);
  return (
    <input
      className="sd-input sd-settings__input"
      aria-labelledby={labelId}
      placeholder={row.placeholder}
      maxLength={row.maxLength}
      autoComplete="off"
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  );
}

function StoredChoice({ row, labelId }: { row: Extract<SettingsRow, { kind: 'select' }>; labelId: string }) {
  const [value, setValue] = useStoredText(row.setting);
  if (row.look === 'segments') {
    return (
      <div className="sd-settings__segments" role="radiogroup" aria-labelledby={labelId}>
        {row.options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            disabled={o.soon}
            title={o.soon ? 'Soon' : undefined}
            className="sd-settings__segment"
            onClick={(e) => {
              if (row.setting !== 'theme' || o.value === value) return setValue(o.value);
              // A new theme spreads out in a circle from the choice.
              const r = e.currentTarget.getBoundingClientRect();
              revealTheme(o.value, setValue, r.left + r.width / 2, r.top + r.height / 2);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }
  // The design system's one dropdown (F60). A "Choose…" option is what it shows before a choice, not a choice.
  return (
    <Dropdown
      label={row.label}
      value={value}
      options={row.options.filter((o) => o.value !== '').map((o) => ({ value: o.value, label: o.label, disabled: o.soon }))}
      onChange={setValue}
      disabled={row.options.filter((o) => o.value !== '' && !o.soon).length < 2}
    />
  );
}

function Photo() {
  const [fullName] = useStoredText('fullName');
  return (
    <span className="sd-settings__avatar" aria-hidden="true">
      {(fullName.trim() || ACCOUNT.name).charAt(0).toUpperCase()}
    </span>
  );
}

/** The devices the account is signed in on: this one, until the backend lists them all (C-B15). */
function Devices() {
  const [device] = useState(thisDevice);
  return (
    <div className="sd-settings__table sd-type--body" role="table" aria-label="Where you’re logged in">
      <div className="sd-settings__tr sd-settings__tr--head sd-type--small" role="row">
        <span role="columnheader">Device</span>
        <span role="columnheader">Location</span>
        <span role="columnheader">Signed in</span>
        <span role="columnheader">Last active</span>
      </div>
      <div className="sd-settings__tr" role="row">
        <span role="cell">
          {device.name} <span className="sd-settings__current sd-badge sd-badge--info">Current</span>
        </span>
        <span role="cell">{device.place}</span>
        <span role="cell">{device.since}</span>
        <span role="cell">Now</span>
      </div>
    </div>
  );
}

/**
 * The person's own account and each demo, one to choose; choosing one loads the page as it. Under them, starting
 * the current demo again, and what a demo does with a backend.
 */
function Accounts({ choice, labelId }: { choice?: AccountChoice; labelId: string }) {
  if (!choice) return null;
  const rows = [{ id: null, label: 'Your account', blurb: 'Your own history, chats and boards.' }, ...choice.demos];
  const shown = choice.demos.find((d) => d.id === choice.current);
  return (
    <div className="sd-settings__accounts">
      <div className="sd-settings__account-list" role="radiogroup" aria-labelledby={labelId}>
        {rows.map((a) => {
          const on = a.id === choice.current;
          return (
            <button
              key={a.id ?? 'you'}
              type="button"
              role="radio"
              aria-checked={on}
              data-account={a.id ?? 'you'}
              className="sd-settings__account"
              onClick={() => !on && choice.onSwitch(a.id)}
            >
              <span className="sd-settings__account-mark" aria-hidden="true">
                {a.label.charAt(0)}
              </span>
              <span className="sd-settings__words">
                <span className="sd-settings__label sd-type--body">
                  {a.label}
                  {on && <span className="sd-settings__current sd-badge sd-badge--info">Current</span>}
                </span>
                <span className="sd-settings__description sd-type--small">{a.blurb}</span>
              </span>
            </button>
          );
        })}
      </div>
      {shown && (
        <div className="sd-settings__row" data-kind="button">
          <div className="sd-settings__words">
            <span className="sd-settings__label sd-type--body">Start this demo again</span>
            <span className="sd-settings__description sd-type--small">What you’ve changed in “{shown.label}” on this device goes, and it starts again from its data.</span>
          </div>
          <div className="sd-settings__control">
            <button type="button" className="sd-btn" onClick={() => choice.onReset(shown.id)}>
              Reset
            </button>
          </div>
        </div>
      )}
      <p className="sd-settings__note sd-type--small">
        {choice.backend
          ? 'This app reads from a backend, so a demo shows what the backend has for it. Load a demo into the backend first, and start the backend as it (README › Demo accounts).'
          : 'Switching loads the page again as that account. What you change in a demo stays on this device.'}
      </p>
    </div>
  );
}

function Shortcuts() {
  const mod = modKey();
  return (
    <div className="sd-settings__shortcuts">
      {SHORTCUTS.map((g) => (
        <section key={g.id} aria-label={g.title}>
          <h4 className="sd-settings__group-title sd-type--heading">{g.title}</h4>
          {g.shortcuts.map((s) => (
            <div key={s.label} className="sd-settings__shortcut">
              <span className="sd-settings__words">
                <span className="sd-settings__label sd-type--body">{s.label}</span>
                {s.note && <span className="sd-settings__description sd-type--small">{s.note}</span>}
              </span>
              <span className="sd-settings__keys">
                {s.keys.map((k, i) => (
                  <kbd key={i}>{k === 'Mod' ? mod : k}</kbd>
                ))}
              </span>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
