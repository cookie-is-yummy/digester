import { useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, MenuItem } from '../menu/Menu';
import { AlertGlyph, ChevronDownGlyph, MoreDotsGlyph, SmallTickGlyph, StepGlyph } from './glyphs';
import { ImportCard } from './ImportCard';
import { PluginLogo } from './PluginLogo';
import type { ConnectionStepData, ImportCardData, PluginCardData, PluginConnectionData } from './types';
import '../rules/buttons.css';
import './PluginDetail.css';

export type PluginConnectionProps = {
  plugin: PluginCardData;
  connection: PluginConnectionData;
  /** Connecting or signing out: its buttons wait. */
  busy?: boolean;
  /** Sign in, or again. */
  onConnect: () => void;
  onDisconnect: () => void;
  /** Send a new export: the file the person picked. */
  onImport: (file: File) => void;
  /** It comes in by a file the person sends: no Connect, Reconnect or Disconnect. */
  byExport?: boolean;
  /** The import of its file: being sent, under way, or the last one. It takes the place of the server's own "import" step. */
  importCard?: ImportCardData | null;
  /** "Pick up" on the import's card. */
  onResume?: () => void;
  resuming?: boolean;
};

/** What a file picker offers for an export: the archives and JSON the platforms send. */
const EXPORT_TYPES = '.zip,.tgz,.gz,.json,application/zip,application/json,application/gzip';

const OPEN = { height: 'auto', opacity: 1 };
const SHUT = { height: 0, opacity: 0 };
const EASE = { duration: 0.22, ease: [0.3, 0, 0.2, 1] } as const;

function Step({ step, busy, sending, onAction }: { step: ConnectionStepData; busy: boolean; sending: boolean; onAction: (kind: NonNullable<ConnectionStepData['action']>['kind']) => void }) {
  const strong = step.action && (step.action.kind === 'connect' || step.action.kind === 'reconnect');
  return (
    <li className="sd-plugin-step" data-status={step.status}>
      <span className="sd-plugin-step__mark">
        <StepGlyph status={step.status} />
        <span className="sd-visually-hidden">{step.status === 'done' ? 'Done: ' : step.status === 'warning' ? 'Needs you: ' : 'Not yet: '}</span>
      </span>
      <span className="sd-plugin-step__body">
        <span className="sd-plugin-step__title">{step.title}</span>
        {step.text && <span className="sd-plugin-step__text">{step.text}</span>}
        {step.chips && (
          <span className="sd-plugin-step__chips">
            {step.chips.map((c) => (
              <span key={c} className="sd-plugin-chip">{c}</span>
            ))}
          </span>
        )}
      </span>
      {step.action && (
        <button
          type="button"
          className={`sd-rule-btn${strong ? ' sd-rule-btn--strong' : ''}`}
          disabled={step.action.kind === 'import' ? sending : busy}
          onClick={() => onAction(step.action!.kind)}
        >
          {step.action.label}
        </button>
      )}
    </li>
  );
}

/**
 * How a plugin is connected: a card with its name and whether it's
 * connected ("✓ Connected", "Needs attention", or a "Connect" button), a
 * "…" to reconnect or sign out, and a chevron that opens what it signs in
 * with and can do; then a card for each step (the account signed in, the
 * export brought in), each with its own button.
 */
export function PluginConnection({ plugin, connection, busy = false, onConnect, onDisconnect, onImport, byExport = false, importCard, onResume, resuming }: PluginConnectionProps) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const detailsId = useId();
  const linked = connection.status !== 'not_connected';
  const pick = () => picker.current?.click();
  const act = (kind: NonNullable<ConnectionStepData['action']>['kind']) =>
    kind === 'import' ? pick() : kind === 'disconnect' ? onDisconnect() : onConnect();
  const steps = importCard ? connection.steps.filter((s) => s.id !== 'import') : connection.steps;
  const sending = importCard?.status === 'working';
  return (
    <div className="sd-plugin-connection">
      <div className="sd-plugin-conn" data-open={open || undefined}>
        <div className="sd-plugin-conn__head">
          <PluginLogo logo={plugin.logo} size={18} />
          <span className="sd-plugin-conn__name">{plugin.name}</span>
          <span className="sd-plugin-conn__status" data-status={connection.status}>
            {connection.status === 'connected' ? <SmallTickGlyph /> : connection.status === 'attention' ? <AlertGlyph /> : null}
            {plugin.state === 'available' ? 'Add it to connect' : connection.label}
          </span>
          {connection.status === 'not_connected' && plugin.state !== 'available' && !byExport && (
            <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={onConnect} disabled={busy}>
              {busy ? 'Connecting…' : 'Connect'}
            </button>
          )}
          {linked && !byExport && (
            <>
              <button
                ref={more}
                type="button"
                className="sd-plugin-conn__icon"
                aria-label={`Connection options for ${plugin.name}`}
                aria-haspopup="menu"
                aria-expanded={menu}
                data-open={menu || undefined}
                onClick={() => setMenu((m) => !m)}
              >
                <MoreDotsGlyph />
              </button>
              <Menu open={menu} onClose={() => setMenu(false)} anchorRef={more} placement="bottom-end" offset={6} width={140} aria-label={`Connection options for ${plugin.name}`}>
                <MenuItem label="Reconnect" onSelect={onConnect} />
                <MenuItem label="Disconnect" onSelect={onDisconnect} />
              </Menu>
            </>
          )}
          {connection.details.length > 0 && (
            <button
              type="button"
              className="sd-plugin-conn__icon sd-plugin-conn__toggle"
              aria-label={open ? 'Hide details' : 'Show details'}
              aria-expanded={open}
              aria-controls={detailsId}
              onClick={() => setOpen((o) => !o)}
            >
              <ChevronDownGlyph />
            </button>
          )}
        </div>
        {/* A source's note is about its last import, which its card says itself. */}
        {connection.note && !(byExport && importCard) && <p className="sd-plugin-conn__note">{connection.note}</p>}
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="details" id={detailsId} className="sd-plugin-conn__clip" initial={SHUT} animate={OPEN} exit={SHUT} transition={EASE}>
              <dl className="sd-plugin-conn__details">
                {connection.details.map((d) => (
                  <div key={d.label} className="sd-plugin-conn__detail">
                    <dt>{d.label}</dt>
                    <dd>{d.value}</dd>
                  </div>
                ))}
              </dl>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {(steps.length > 0 || importCard) && plugin.state !== 'available' && (
        <ul className="sd-plugin-steps">
          {steps.map((s) => (
            <Step key={s.id} step={s} busy={busy} sending={sending} onAction={act} />
          ))}
          {importCard && <ImportCard card={importCard} onResume={onResume} onSend={pick} busy={resuming} />}
        </ul>
      )}
      <input
        ref={picker}
        type="file"
        accept={EXPORT_TYPES}
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onImport(file);
        }}
      />
    </div>
  );
}
