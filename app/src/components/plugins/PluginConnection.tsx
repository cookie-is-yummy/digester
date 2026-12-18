import { useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, MenuItem } from '../menu/Menu';
import type { ExportGuide } from '../../plugins/exportGuides';
import { ExportGuideCard } from './ExportGuideCard';
import { AlertGlyph, ChevronDownGlyph, MoreDotsGlyph, SmallTickGlyph, StepGlyph } from './glyphs';
import { HistoryOffDialog } from './HistoryOffDialog';
import { ImportCard } from './ImportCard';
import { PluginLogo } from './PluginLogo';
import type { ConnectionStepData, ImportCardData, PluginCardData, PluginConnectionData } from './types';
import './PluginDetail.css';

export type PluginConnectionProps = {
  plugin: PluginCardData;
  connection: PluginConnectionData;
  /** Connecting or signing out: its buttons wait. */
  busy?: boolean;
  /** Sign in, or again. */
  onConnect: () => void;
  onDisconnect: () => void;
  /** Send a new export: the files the person picked (one export, or the parts of one). */
  onImport: (files: File[]) => void;
  /** It comes in by a file the person sends: its export step opens the file picker, and its import shows here. */
  byExport?: boolean;
  /** Has an account to sign in to (A-013 F22): Connect, Reconnect and Disconnect. Not for a source with only a file. */
  signIn?: boolean;
  /** A source from a file: whether its history is used. Its own switch, apart from the plugin's (A-013 F21). */
  history?: { enabled: boolean };
  onSetHistory?: (enabled: boolean) => void;
  /** How to get the file, under the steps. */
  guide?: ExportGuide;
  /**
   * Its imports, newest first: a file being sent, one under way, the ones brought in. They take the place of the
   * server's own "import" step; once there is one, "Add another import" sends the next.
   */
  importCards?: ImportCardData[];
  /** "Refresh" on an import that is still moving. */
  onRefreshImports?: () => Promise<void>;
  /** "Pick up" on the import's card. */
  onResume?: () => void;
  resuming?: boolean;
  /** The OK the import's card asks for (A-013 F20). */
  onAllow?: () => void;
  allowing?: boolean;
};

/** What a file picker offers for an export: the archives and JSON the platforms send. */
const EXPORT_TYPES = '.zip,.tgz,.gz,.json,application/zip,application/json,application/gzip';

const OPEN = { height: 'auto', opacity: 1 };
const SHUT = { height: 0, opacity: 0 };
const EASE = { duration: 0.22, ease: [0.3, 0, 0.2, 1] } as const;

function Step({
  step,
  busy,
  sending,
  onAction,
}: {
  step: ConnectionStepData;
  busy: boolean;
  sending: boolean;
  onAction: (kind: NonNullable<ConnectionStepData['action']>['kind']) => void;
}) {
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
              <span key={c} className="sd-plugin-chip">
                {c}
              </span>
            ))}
          </span>
        )}
      </span>
      {step.action && (
        <button
          type="button"
          className={`sd-btn${strong ? ' sd-btn--primary' : ''}`}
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
 *
 * A source from a file has its history's own switch in the "…": turning it
 * off sets aside what its exports brought in, so it asks first (YouTube's
 * and Instagram's are most of what the app knows). Disabling the plugin is apart from that: it only stops
 * it reaching the account.
 */
export function PluginConnection({
  plugin,
  connection,
  busy = false,
  onConnect,
  onDisconnect,
  onImport,
  byExport = false,
  signIn = true,
  history,
  onSetHistory,
  guide,
  importCards = [],
  onRefreshImports,
  onResume,
  resuming,
  onAllow,
  allowing,
}: PluginConnectionProps) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const detailsId = useId();
  const linked = connection.status !== 'not_connected';
  const pick = () => picker.current?.click();
  const act = (kind: NonNullable<ConnectionStepData['action']>['kind']) => (kind === 'import' ? pick() : kind === 'disconnect' ? onDisconnect() : onConnect());
  const imported = importCards.length > 0;
  // Something brought in already (a card, or the server's own step saying so): the next file is "another import".
  // A step that sends a file is the import's own step, whatever the source calls it (export, takeout).
  const sends = (s: ConnectionStepData) => s.action?.kind === 'import';
  const another = byExport && (imported || connection.steps.some((s) => sends(s) && s.status === 'done'));
  // Its cards say what each import did; without them, a done step keeps its words and "Add another import" sends the next.
  const steps = (imported ? connection.steps.filter((s) => !sends(s)) : connection.steps).map((s) =>
    another && sends(s) && s.status === 'done' ? { ...s, action: undefined } : s,
  );
  const sending = importCards[0]?.id === 'sending' && importCards[0].status === 'working';
  // Another file waits until the one coming in is in (as the send step did).
  const busyImport = importCards.some((c) => c.status === 'working');
  const added = plugin.state !== 'available';
  const off = history?.enabled === false;
  const switchable = Boolean(history && onSetHistory && added);
  return (
    <div className="sd-plugin-connection">
      <div className="sd-plugin-conn" data-open={open || undefined}>
        <div className="sd-plugin-conn__head">
          <PluginLogo logo={plugin.logo} size={18} />
          <span className="sd-plugin-conn__name">{plugin.name}</span>
          <span className="sd-plugin-conn__status" data-status={off ? 'attention' : connection.status}>
            {off ? <AlertGlyph /> : connection.status === 'connected' ? <SmallTickGlyph /> : connection.status === 'attention' ? <AlertGlyph /> : null}
            {!added ? 'Add it to connect' : off ? 'History off' : connection.label}
          </span>
          {off && switchable && (
            <button type="button" className="sd-btn sd-btn--primary" onClick={() => onSetHistory?.(true)} disabled={busy}>
              Turn it back on
            </button>
          )}
          {connection.status === 'not_connected' && added && signIn && (
            <button type="button" className="sd-btn sd-btn--primary" onClick={onConnect} disabled={busy}>
              {busy ? 'Connecting…' : 'Connect'}
            </button>
          )}
          {((linked && signIn) || switchable) && (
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
              <Menu open={menu} onClose={() => setMenu(false)} anchorRef={more} placement="bottom-end" offset={6} width={168} aria-label={`Connection options for ${plugin.name}`}>
                {linked && signIn && <MenuItem label="Reconnect" onSelect={onConnect} />}
                {linked && signIn && <MenuItem label="Disconnect" onSelect={onDisconnect} />}
                {switchable &&
                  (off ? (
                    <MenuItem label="Turn the history back on" onSelect={() => onSetHistory?.(true)} />
                  ) : (
                    <MenuItem label="Turn off this history" onSelect={() => setAsking(true)} />
                  ))}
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
        {off ? (
          <p className="sd-plugin-conn__note">What your exports brought in isn’t used until you turn the history back on. Nothing is deleted.</p>
        ) : (
          connection.note && !(byExport && imported) && <p className="sd-plugin-conn__note">{connection.note}</p>
        )}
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
      {(steps.length > 0 || imported || guide) && added && (
        <ul className="sd-plugin-steps">
          {steps.map((s) => (
            <Step key={s.id} step={s} busy={busy} sending={sending} onAction={act} />
          ))}
          {/* Open until something has been brought in. */}
          {guide && <ExportGuideCard guide={guide} open={connection.status === 'not_connected' && !imported} />}
          {importCards.map((card, i) => (
            <ImportCard
              key={card.id ?? i}
              card={card}
              onResume={onResume}
              // "Send it again" on a file that wasn't sent or an export that wasn't brought in; "Add another import" for the next.
              onSend={pick}
              busy={resuming}
              onAllow={onAllow}
              allowing={allowing}
              onRefresh={onRefreshImports}
            />
          ))}
        </ul>
      )}
      {another && added && (
        <div className="sd-plugin-connection__more">
          <button type="button" className="sd-btn" onClick={pick} disabled={busyImport}>
            Add another import
          </button>
        </div>
      )}
      <input
        ref={picker}
        type="file"
        accept={EXPORT_TYPES}
        multiple
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) onImport(files);
        }}
      />
      {history && (
        <HistoryOffDialog
          open={asking}
          onClose={() => setAsking(false)}
          name={plugin.name}
          onTurnOff={() => {
            setAsking(false);
            onSetHistory?.(false);
          }}
        />
      )}
    </div>
  );
}
