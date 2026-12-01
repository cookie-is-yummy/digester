import { useId, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, MenuOption } from '../menu/Menu';
import { ActionPermissionGlyph, AlertGlyph, ChevronDownGlyph, ChevronRightGlyph } from './glyphs';
import type { ActionPermissionId, PermissionChoiceData, PluginActionData, PluginActionGroupData } from './types';
import './PluginDetail.css';

export type PluginPermissionsProps = {
  groups: readonly PluginActionGroupData[];
  /** "Always allow", "Needs approval", "Restricted". */
  choices: readonly PermissionChoiceData[];
  /** The line over the groups: what the permissions mean. */
  intro?: ReactNode;
  onSetAction: (actionId: string, permission: ActionPermissionId) => void;
  /** Sets every action in a group (one that always asks stays as it is on "Always allow"). */
  onSetGroup: (groupId: string, permission: ActionPermissionId) => void;
  /**
   * "Always allow" chosen for an action that always asks: warn first, and
   * set it only once the person confirms (A-008, proposed).
   */
  onOverride: (actionId: string) => void;
};

/** What "Always allow" says in the menu of an action that always asks. */
const OVERRIDE_HINT = 'Not advised: it deletes things or reaches other people. You’re asked to confirm.';

const OPEN = { height: 'auto', opacity: 1 };
const SHUT = { height: 0, opacity: 0 };
const EASE = { duration: 0.22, ease: [0.3, 0, 0.2, 1] } as const;

/** A permission's button (its glyph, its name, a chevron) and the menu of choices it opens. */
function PermissionSelect({
  value, choices, label, onChange, warn = false,
}: {
  /** null: a group whose actions differ ("Custom"). */
  value: ActionPermissionId | null;
  /** An override of an action that always asks: shown with a warning mark. */
  warn?: boolean;
  choices: readonly PermissionChoiceData[];
  /** What it sets, for screen readers: "Permission for Create an event". */
  label: string;
  onChange: (id: ActionPermissionId) => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const current = choices.find((c) => c.id === value);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="sd-permission-select"
        aria-label={`${label}: ${current?.label ?? 'Custom'}`}
        aria-haspopup="menu"
        aria-expanded={open}
        data-open={open || undefined}
        data-value={value ?? 'custom'}
        data-warn={warn || undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {value && <span className="sd-permission-select__icon">{warn ? <AlertGlyph /> : <ActionPermissionGlyph id={value} />}</span>}
        <span className="sd-permission-select__label">{current?.label ?? 'Custom'}</span>
        <span className="sd-permission-select__chevron"><ChevronDownGlyph size={10} /></span>
      </button>
      <Menu open={open} onClose={() => setOpen(false)} anchorRef={button} placement="bottom-end" offset={6} width={226} aria-label={label}>
        {choices.map((c) => (
          <MenuOption
            key={c.id}
            title={c.label}
            description={c.description}
            icon={<ActionPermissionGlyph id={c.id} />}
            checked={c.id === value}
            onSelect={() => onChange(c.id)}
          />
        ))}
      </Menu>
    </>
  );
}

function ActionRow({
  action, choices, onSet, onOverride,
}: {
  action: PluginActionData;
  choices: readonly PermissionChoiceData[];
  onSet: (p: ActionPermissionId) => void;
  onOverride: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const overridden = action.alwaysAsks && action.permission === 'allow';
  const offered = action.alwaysAsks ? choices.map((c) => (c.id === 'allow' ? { ...c, description: OVERRIDE_HINT } : c)) : choices;
  const choose = (p: ActionPermissionId) => (p === 'allow' && action.alwaysAsks && !overridden ? onOverride() : onSet(p));
  return (
    <li className="sd-plugin-action" data-open={open || undefined} data-overridden={overridden || undefined}>
      <div className="sd-plugin-action__row">
        <span className="sd-plugin-action__name">{action.label}</span>
        <span className="sd-plugin-action__text">{action.description}</span>
        <PermissionSelect value={action.permission} choices={offered} label={`Permission for ${action.label}`} onChange={choose} warn={overridden} />
        <button
          type="button"
          className="sd-plugin-action__toggle"
          aria-label={open ? `Less about ${action.label}` : `More about ${action.label}`}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronRightGlyph />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="more" id={id} className="sd-plugin-action__clip" initial={SHUT} animate={OPEN} exit={SHUT} transition={EASE}>
            <div className="sd-plugin-action__more">
              <p>{action.description}</p>
              {overridden ? (
                <p className="sd-plugin-action__note" data-warn>
                  You let it run without asking, though it deletes things or reaches other people. Set it back to Needs approval to be asked first again.
                </p>
              ) : (
                action.alwaysAsks && <p className="sd-plugin-action__note">It asks first, in auto mode too: it deletes things or reaches other people.</p>
              )}
              <code>{action.id}</code>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function Group({ group, choices, onSetAction, onSetGroup, onOverride }: { group: PluginActionGroupData } & Pick<PluginPermissionsProps, 'choices' | 'onSetAction' | 'onSetGroup' | 'onOverride'>) {
  const [shut, setShut] = useState(false);
  const id = useId();
  return (
    <section className="sd-plugin-group" data-shut={shut || undefined}>
      <div className="sd-plugin-group__head">
        <button type="button" className="sd-plugin-group__title" aria-expanded={!shut} aria-controls={id} onClick={() => setShut((s) => !s)}>
          {group.title}
          <span className="sd-plugin-group__chevron"><ChevronDownGlyph /></span>
        </button>
        <PermissionSelect value={group.permission} choices={choices} label={`Permission for every ${group.title.toLowerCase()} action`} onChange={(p) => onSetGroup(group.id, p)} />
      </div>
      <AnimatePresence initial={false}>
        {!shut && (
          <motion.div key="list" id={id} className="sd-plugin-group__clip" initial={SHUT} animate={OPEN} exit={SHUT} transition={EASE}>
            <ul className="sd-plugin-group__list" aria-label={group.title}>
              {group.actions.map((a) => (
                <ActionRow key={a.id} action={a} choices={choices} onSet={(p) => onSetAction(a.id, p)} onOverride={() => onOverride(a.id)} />
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/**
 * An integration's Permissions tab: what the permissions mean, then its
 * actions under its own headings ("Read", "Create and change"), each
 * heading folding away and setting all of its actions at once. Each
 * action has its permission (Always allow, Needs approval, Restricted)
 * and opens to say more. One that always asks is allowed outright only
 * through `onOverride`'s warnings, and then shows a warning mark.
 */
export function PluginPermissions({ groups, choices, intro, onSetAction, onSetGroup, onOverride }: PluginPermissionsProps) {
  return (
    <div className="sd-plugin-permissions">
      {intro && <p className="sd-plugin-permissions__intro">{intro}</p>}
      {groups.map((g) => (
        <Group key={g.id} group={g} choices={choices} onSetAction={onSetAction} onSetGroup={onSetGroup} onOverride={onOverride} />
      ))}
    </div>
  );
}
