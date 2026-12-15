import { useEffect, useId, useState, type ReactNode } from 'react';
import type { RuleAccess, RuleNotify, RuleTrigger } from '../../rules/types';
import { ModelPicker, PermissionPicker, type ModelChoice, type PermissionModeChoice } from '../ask/pickers';
import { Checkbox } from '../checkbox/Checkbox';
import { Dialog } from '../dialog/Dialog';
import { DiscardDialog } from '../dialog/DiscardDialog';
import { ChevronDownGlyph } from '../menu/glyphs';
import { Switch } from '../switch/Switch';
import { ArrowOutGlyph, DialogCloseGlyph, InfoGlyph, IntegrationGlyph } from './glyphs';
import type { RuleEditSection } from './RuleDetail';
import { SelectField } from './SelectField';
import { TriggerField, type TriggerOffer } from './TriggerField';
import { HintButton } from '../tooltip/HintButton';
import type { ConnectorRowData } from './types';
import './buttons.css';
import './RuleEditor.css';

/** What the editor changes. */
export type RuleDraft = {
  title: string;
  text: string;
  when: RuleTrigger;
  permission: string;
  model?: string;
  access: RuleAccess;
  notify: RuleNotify;
  /** The project its output is filed under, or null. */
  projectId: string | null;
  /** A task's last day, as 2026-12-31 (search-loop A-058). Shown only for a draft that carries one. */
  until?: string | null;
};

export type RuleEditorProps = {
  open: boolean;
  onClose: () => void;
  /** Changing one that's kept ("Edit scheduled task", "Save changes"), or making one ("New scheduled task", "Create"). */
  mode?: 'edit' | 'create';
  /** "Scheduled task" or "Rule": "Edit scheduled task". */
  kindLabel: string;
  /** The rule as it is (or a new one's starting point); the editor starts from it each time it opens. */
  initial: RuleDraft;
  /** Making one: "Set up in a chat instead", under the title. */
  onSetUpInChat?: () => void;
  /** Where it opens: the field that gets focus. */
  focus?: RuleEditSection;
  permissions: readonly PermissionModeChoice[];
  /** A task's models; a processor rule has none, so no picker. */
  models?: ModelChoice[];
  moreModels?: ModelChoice[];
  /** Said under the instructions while auto is chosen. */
  autoNote?: ReactNode;
  /** The longest name and instructions it keeps (the backend's: 120 and 2,000 characters). A count shows near them, and Create waits while either is over (A-013 F38). */
  limits?: { title: number; text: number };
  /** The triggers on offer, when not all are (TriggerField). */
  triggers?: TriggerOffer;
  connectors: readonly ConnectorRowData[];
  /** The projects it can be filed under. */
  projects: readonly { id: string; name: string }[];
  onOpenProject: (id: string) => void;
  onSave: (draft: RuleDraft) => void;
};

/** The project menu's "No project". */
const NO_PROJECT = '';

type Tab = 'general' | 'connectors' | 'notifications';
const TABS: { id: Tab; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'notifications', label: 'Notifications' },
];

/** A setting in the advanced tabs: what it is at the left, its control at the right. */
function Setting({ label, description, children }: { label: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="sd-rule-setting">
      <div className="sd-rule-setting__text">
        <span className="sd-rule-setting__label">{label}</span>
        {description && <span className="sd-rule-setting__description">{description}</span>}
      </div>
      <div className="sd-rule-setting__control">{children}</div>
    </div>
  );
}

/** A switch with its name for screen readers only: the setting's label says it. */
const Toggle = ({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <Switch className="sd-rule-setting__switch" checked={checked} onChange={onChange} disabled={disabled} label={<span className="sd-visually-hidden">{label}</span>} />
);

const same = (a: RuleDraft, b: RuleDraft) => JSON.stringify(a) === JSON.stringify(b);

/** Only the fields the person changed, so a save doesn't undo what changed elsewhere meanwhile. */
export function draftChanges(before: RuleDraft, after: RuleDraft): Partial<RuleDraft> {
  const out: Partial<RuleDraft> = {};
  for (const key of Object.keys(after) as (keyof RuleDraft)[]) {
    if (JSON.stringify(after[key]) !== JSON.stringify(before[key])) Object.assign(out, { [key]: after[key] });
  }
  return out;
}

/** What the empty fields suggest, by kind. */
const PLACEHOLDERS = {
  task: { name: 'Daily briefing', text: 'Give instructions for how you want this task to go' },
  rule: { name: 'Recipes to my cooking board', text: 'Say what should happen, and to what, in your own words' },
};


/** The backend's limits on a rule's name and instructions. */
export const RULE_LIMITS = { title: 120, text: 2000 } as const;

/** "96 / 120" once a field nears its limit; over it, how many too many. */
function Count({ id, length, limit }: { id: string; length: number; limit: number }) {
  if (length < limit * 0.8) return <span id={id} hidden />;
  const over = length - limit;
  return (
    <p id={id} className="sd-rule-count" data-over={over > 0 || undefined} aria-live="polite">
      {length.toLocaleString()} / {limit.toLocaleString()}
      {over > 0 && `: ${over.toLocaleString()} too many`}
    </p>
  );
}

/**
 * "Edit scheduled task", or "New scheduled task" to make one: its name; its
 * instructions, with how much it may do without asking and (a task's) model
 * under them; when it runs; and, folded away, Advanced settings: what of the
 * person's media it may read (General), the connections it uses
 * (Connectors) and how they hear of it (Notifications). "Save changes" waits
 * for a change, "Create" for a name and instructions. Closed with changes in
 * it, it asks first whether to discard them.
 */
export function RuleEditor({
  open, onClose, mode = 'edit', kindLabel, initial, onSetUpInChat, focus, permissions, models, moreModels, autoNote, limits = RULE_LIMITS, triggers, connectors, projects, onOpenProject, onSave,
}: RuleEditorProps) {
  const [draft, setDraft] = useState(initial);
  const [advanced, setAdvanced] = useState(false);
  const [tab, setTab] = useState<Tab>('general');
  const [asking, setAsking] = useState(false);
  const ids = useId();

  // Each time it opens, from the rule as it is now.
  useEffect(() => {
    if (!open) return;
    setDraft(initial);
    setAdvanced(false);
    setTab('general');
    setAsking(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on opening
  }, [open]);

  const set = (change: Partial<RuleDraft>) => setDraft((d) => ({ ...d, ...change }));
  const noun = kindLabel === 'Scheduled task' ? 'task' : 'rule';
  const creating = mode === 'create';
  const changed = !same(draft, initial);
  const valid = draft.title.trim() !== '' && draft.text.trim() !== '' && draft.title.length <= limits.title && draft.text.length <= limits.text;
  const ready = valid && (creating || changed);
  const requestClose = () => (changed ? setAsking(true) : onClose());

  const save = () => {
    if (!ready) return;
    onSave({ ...draft, title: draft.title.trim(), text: draft.text.trim() });
  };

  const initialFocus =
    focus === 'instructions' ? '[data-field="instructions"]'
    : focus === 'repeats' ? '[data-field="repeats"]'
    : focus === 'permissions' ? '[data-field="permissions"] button'
    : '[data-field="name"]';

  return (
    <>
    <Dialog
      open={open}
      onClose={requestClose}
      title={`${creating ? 'New' : 'Edit'} ${kindLabel.toLowerCase()}`}
      initialFocus={initialFocus}
      dismissable={!changed}
      width={560}
      closeIcon={<DialogCloseGlyph />}
      footer={
        <>
          <button type="button" className={`sd-rule-btn${creating ? '' : ' sd-rule-btn--plain'}`} onClick={requestClose}>
            Cancel
          </button>
          <button type="button" className="sd-rule-btn sd-rule-btn--strong" disabled={!ready} onClick={save}>
            {creating ? 'Create' : 'Save changes'}
          </button>
        </>
      }
    >
      {creating && onSetUpInChat && (
        <button type="button" className="sd-rule-form__chat" onClick={onSetUpInChat}>
          Set up in a chat instead
        </button>
      )}
      <form
        className="sd-rule-form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="sd-rule-form__label" htmlFor={`${ids}-name`}>Name</label>
        <input
          id={`${ids}-name`}
          className="sd-rule-field"
          data-field="name"
          value={draft.title}
          placeholder={PLACEHOLDERS[noun].name}
          onChange={(e) => set({ title: e.target.value })}
          autoComplete="off"
          aria-describedby={`${ids}-name-count`}
        />
        <Count id={`${ids}-name-count`} length={draft.title.length} limit={limits.title} />

        <label className="sd-rule-form__label" htmlFor={`${ids}-text`}>Instructions</label>
        <div className="sd-rule-prompt">
          <textarea
            id={`${ids}-text`}
            className="sd-rule-prompt__text sd-scroll"
            data-field="instructions"
            value={draft.text}
            placeholder={PLACEHOLDERS[noun].text}
            rows={5}
            onChange={(e) => set({ text: e.target.value })}
            aria-describedby={`${ids}-text-count`}
          />
          <div className="sd-rule-prompt__bar">
            <span data-field="permissions">
              <PermissionPicker modes={[...permissions]} value={draft.permission} onChange={(permission) => set({ permission })} heading="Permissions" />
            </span>
            {models && draft.model !== undefined && (
              <ModelPicker models={models} moreModels={moreModels} value={draft.model} onChange={(model) => set({ model })} />
            )}
          </div>
        </div>
        <Count id={`${ids}-text-count`} length={draft.text.length} limit={limits.text} />
        {draft.permission === 'auto' && autoNote && (
          <p className="sd-rule-note">
            <span className="sd-rule-note__icon"><InfoGlyph /></span>
            <span>{autoNote}</span>
          </p>
        )}

        <span className="sd-rule-form__label" id={`${ids}-when`}>Runs</span>
        <div role="group" aria-labelledby={`${ids}-when`}>
          <TriggerField value={draft.when} onChange={(when) => set({ when })} noun={noun} offered={triggers} />
          {draft.until !== undefined && draft.when.type !== 'once' && (
            <label className="sd-rule-editor__until">
              <span>Last day it runs</span>
              <input type="date" value={draft.until ?? ''} onChange={(e) => set({ until: e.target.value || null })} />
            </label>
          )}
        </div>

        <button
          type="button"
          className="sd-rule-advanced"
          aria-expanded={advanced}
          aria-controls={`${ids}-advanced`}
          data-open={advanced || undefined}
          onClick={() => setAdvanced((a) => !a)}
        >
          Advanced settings
          <span className="sd-rule-advanced__chevron"><ChevronDownGlyph /></span>
        </button>
        {advanced && (
          <div id={`${ids}-advanced`} className="sd-rule-advanced__panel">
            <div className="sd-rule-tabs" role="tablist" aria-label="Advanced settings">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`${ids}-tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls={`${ids}-panel`}
                  tabIndex={tab === t.id ? 0 : -1}
                  className="sd-rule-tabs__tab"
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => {
                    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
                    if (!step) return;
                    e.preventDefault();
                    const next = TABS[(TABS.findIndex((x) => x.id === tab) + step + TABS.length) % TABS.length];
                    setTab(next.id);
                    document.getElementById(`${ids}-tab-${next.id}`)?.focus();
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div id={`${ids}-panel`} role="tabpanel" aria-labelledby={`${ids}-tab-${tab}`} className="sd-rule-tabs__panel">
              {tab === 'general' && (
                <>
                  <Setting label="Use what I’ve watched and saved" description="Your history from the platforms you’ve connected: what you watched, liked and saved.">
                    <Toggle label="Use what I’ve watched and saved" checked={draft.access.history} onChange={(history) => set({ access: { ...draft.access, history } })} />
                  </Setting>
                  <Setting label="Look outside my history" description="Related posts and videos you haven’t seen, found beyond your own feed.">
                    <Toggle label="Look outside my history" checked={draft.access.outside} onChange={(outside) => set({ access: { ...draft.access, outside } })} />
                  </Setting>
                  <Setting label="Include posts friends sent me" description="Only the posts shared with you. Your messages are never read.">
                    <Toggle label="Include posts friends sent me" checked={draft.access.shared} onChange={(shared) => set({ access: { ...draft.access, shared } })} />
                  </Setting>
                  <Setting label="Project" description={creating ? 'Where what it makes is filed.' : 'Where what it makes is filed. Choose another to move it.'}>
                    <span className="sd-rule-setting__pair">
                      <SelectField
                        label="Project"
                        value={draft.projectId ?? NO_PROJECT}
                        options={[{ id: NO_PROJECT, label: 'No project' }, ...projects.map((p) => ({ id: p.id, label: p.name }))]}
                        width={220}
                        onChange={(id) => set({ projectId: id === NO_PROJECT ? null : id })}
                      />
                      {draft.projectId && (
                        <HintButton label="Open the project" placement="above" className="sd-rule-setting__open" onClick={() => onOpenProject(draft.projectId!)}>
                          <ArrowOutGlyph />
                        </HintButton>
                      )}
                    </span>
                  </Setting>
                  <p className="sd-rule-form__hint">More permissions come with the Plugins page.</p>
                </>
              )}
              {tab === 'connectors' && (
                <>
                  <p className="sd-rule-form__intro">
                    It can use these connections. What it may do without asking is under Always allowed, as set by Permissions.
                  </p>
                  {connectors.length > 0 ? (
                    <ul className="sd-rule-connectors">
                      {connectors.map((c) => (
                        <li key={c.id} className="sd-rule-connectors__row">
                          <span className="sd-rule-connectors__icon"><IntegrationGlyph id={c.id} /></span>
                          <span className="sd-rule-connectors__text">
                            <span className="sd-rule-connectors__name">{c.name}</span>
                            {c.description && <span className="sd-rule-connectors__description">{c.description}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="sd-rule-form__hint">None yet.</p>
                  )}
                  <p className="sd-rule-form__hint">Connections are added and removed on the Plugins page, which comes later.</p>
                </>
              )}
              {tab === 'notifications' && (
                <>
                  <Setting label={`Notify me when this ${noun} finishes`} description="Only when it found or did something, not when there was nothing new.">
                    <Toggle label={`Notify me when this ${noun} finishes`} checked={draft.notify.on} onChange={(on) => set({ notify: { ...draft.notify, on } })} />
                  </Setting>
                  <div className="sd-rule-channels" role="group" aria-label="How">
                    <Checkbox label="Push notification" checked={draft.notify.push} disabled={!draft.notify.on} onChange={(push) => set({ notify: { ...draft.notify, push } })} />
                    <Checkbox label="Email" checked={draft.notify.email} disabled={!draft.notify.on} onChange={(email) => set({ notify: { ...draft.notify, email } })} />
                  </div>
                  <p className="sd-rule-form__hint">Other ways to hear from it come with the Plugins page.</p>
                </>
              )}
            </div>
          </div>
        )}
      </form>
    </Dialog>
    <DiscardDialog
      open={open && asking}
      title={creating ? `Discard this ${noun}?` : undefined}
      text={creating ? `It hasn’t been made yet, and what you’ve set will be lost.` : undefined}
      onKeep={() => setAsking(false)}
      onDiscard={() => {
        setAsking(false);
        onClose();
      }}
    />
    </>
  );
}
