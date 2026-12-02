import { useEffect, useState } from 'react';
import type { ContextBackup, ContextSettings, ContextStore } from '../../context/types';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import { SelectField } from '../rules/SelectField';
import { Switch } from '../switch/Switch';
import { whenLabel } from './ContextPanels';
import '../rules/buttons.css';
import '../rules/RuleEditor.css';

/*
 * The context page's two dialogs: what agents read ("View as agents see
 * it"), and how long its history and backups are kept (Settings).
 */

/** The context as a chat reads it: the rendered Markdown, with a way to copy it. */
export function AgentViewDialog({ open, onClose, markdown, scopeNote }: { open: boolean; onClose: () => void; markdown: string; scopeNote: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="As agents see it"
      width={640}
      closeIcon={<DialogCloseGlyph />}
      footer={
        <button
          type="button"
          className="sd-rule-btn"
          onClick={() => {
            void navigator.clipboard?.writeText(markdown).then(() => setCopied(true));
          }}
        >
          {copied ? 'Copied' : 'Copy Markdown'}
        </button>
      }
    >
      <p className="sd-dialog__text">{scopeNote}</p>
      <pre className="sd-ctx-rendered" tabIndex={0} aria-label="Your context, as Markdown">
        {markdown}
      </pre>
    </Dialog>
  );
}

const HISTORY_DAYS = [
  { id: '30', label: '30 days' },
  { id: '182', label: '6 months' },
  { id: '365', label: 'A year' },
  { id: 'forever', label: 'Until deleted' },
];
const HISTORY_MAX = [
  { id: '200', label: '200 changes' },
  { id: '1000', label: '1,000 changes' },
  { id: '5000', label: '5,000 changes' },
  { id: 'none', label: 'No limit' },
];
const BACKUP_DAYS = [
  { id: '0', label: 'Off' },
  { id: '7', label: '7 days' },
  { id: '30', label: '30 days' },
  { id: '90', label: '90 days' },
  { id: '365', label: 'A year' },
];

/**
 * Settings: whether changes are kept (and for how long, and how many), how
 * long the daily backups are kept, and the backups there are, each of
 * which can be put back (what's there now is backed up first). Turning
 * history off asks whether to erase what's kept so far.
 */
export function ContextSettingsDialog({
  open,
  onClose,
  settings,
  onChange,
  store,
  onRestore,
}: {
  open: boolean;
  onClose: () => void;
  settings: ContextSettings;
  /** New settings; `eraseHistory` when history is turned off and what's kept is to go too. */
  onChange: (settings: ContextSettings, eraseHistory?: boolean) => void;
  store: ContextStore;
  onRestore: (backup: ContextBackup) => void;
}) {
  const [backups, setBackups] = useState<ContextBackup[] | null>(null);
  const [askingOff, setAskingOff] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    store.backups().then(
      (list) => live && setBackups(list),
      () => live && setBackups([]),
    );
    return () => {
      live = false;
    };
  }, [open, store, settings.backups.keepDays]);

  const h = settings.history;
  const setHistory = (next: Partial<ContextSettings['history']>, erase = false) => onChange({ ...settings, history: { ...h, ...next } }, erase);
  const turnOff = (erase: boolean) => {
    setHistory({ on: false }, erase);
    setAskingOff(false);
  };

  return (
    <>
    <Dialog open={open} onClose={onClose} title="Context settings" width={500} closeIcon={<DialogCloseGlyph />}>
      <div className="sd-ctx-settings">
        <div className="sd-ctx-setting">
          <div className="sd-ctx-setting__text">
            <span id="sd-ctx-history-label" className="sd-ctx-setting__title">
              Keep a history of changes
            </span>
            <span className="sd-ctx-setting__hint">What you and your chats changed, and when. Removed lines can be put back from it.</span>
          </div>
          <Switch checked={h.on} onChange={(on) => (on ? setHistory({ on }) : setAskingOff(true))} labelledBy="sd-ctx-history-label" />
        </div>
        {h.on && (
          <>
            <div className="sd-ctx-setting sd-ctx-setting--sub">
              <span className="sd-ctx-setting__title">Keep changes for</span>
              <SelectField label="Keep changes for" value={h.keepDays === null ? 'forever' : String(h.keepDays)} options={HISTORY_DAYS} width={160} onChange={(id) => setHistory({ keepDays: id === 'forever' ? null : Number(id) })} placeholder={`${h.keepDays} days`} />
            </div>
            <div className="sd-ctx-setting sd-ctx-setting--sub">
              <span className="sd-ctx-setting__title">Keep at most</span>
              <SelectField label="Keep at most" value={h.maxEntries === null ? 'none' : String(h.maxEntries)} options={HISTORY_MAX} width={160} onChange={(id) => setHistory({ maxEntries: id === 'none' ? null : Number(id) })} placeholder={`${h.maxEntries} changes`} />
            </div>
          </>
        )}
        <div className="sd-ctx-setting sd-ctx-setting--group">
          <div className="sd-ctx-setting__text">
            <span className="sd-ctx-setting__title">Daily backups</span>
            <span className="sd-ctx-setting__hint">A copy of your context each day it changes, kept this long.</span>
          </div>
          <SelectField
            label="Keep daily backups"
            value={String(settings.backups.keepDays)}
            options={BACKUP_DAYS}
            width={140}
            onChange={(id) => onChange({ ...settings, backups: { keepDays: Number(id) } })}
            placeholder={`${settings.backups.keepDays} days`}
          />
        </div>
        {backups && backups.length > 0 && (
          <ul className="sd-ctx-list sd-ctx-backups" aria-label="Backups">
            {backups.map((b) => (
              <li key={b.id} className="sd-ctx-list__row">
                <span className="sd-ctx-list__text">{b.label ?? whenLabel(b.at)}</span>
                <span className="sd-ctx-list__meta">
                  {b.label ? `${whenLabel(b.at)} · ` : ''}
                  {b.lines === 1 ? '1 line' : `${b.lines} lines`}
                </span>
                <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={() => onRestore(b)}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
    <Dialog
      open={askingOff}
      onClose={() => setAskingOff(false)}
      title="Turn off history?"
      width={420}
      blurBehind
      initialFocus="[data-cancel]"
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className="sd-rule-btn" data-cancel onClick={() => setAskingOff(false)}>
            Cancel
          </button>
          <button type="button" className="sd-rule-btn" onClick={() => turnOff(false)}>
            Keep what’s there
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--danger" onClick={() => turnOff(true)}>
            Erase it
          </button>
        </>
      }
    >
      <p className="sd-dialog__text">New changes won’t be kept. The history kept so far can stay, and be deleted when its time is up, or be erased now. Erasing can’t be undone.</p>
    </Dialog>
    </>
  );
}
