import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Dropdown } from '../dropdown/Dropdown';
import { Switch } from '../switch/Switch';
import { Checkbox } from '../checkbox/Checkbox';
import { useStoredText } from '../../settings/useStoredText';
import { rem } from '../../styles/scale';
import { contrast, grade, hex } from '../../designSystem/contrast';
import {
  BUTTON_KINDS,
  BUTTONS_IN_USE,
  CONTROL_SIZES,
  DROPDOWNS_IN_USE,
  FIELDS_IN_USE,
  RADII,
  LAYOUT,
  SPACE,
  HOVERS_NOW,
  STATES,
  STATUS,
  SURFACES,
  TEXT_TIERS,
  TYPE_STEPS,
  WEIGHTS,
  type InUse,
  type Swatch,
  type TypeStep,
} from '../../designSystem/spec';
import inventory from '../../designSystem/inventory.json';
import { SamplePage } from './SamplePage';
import './DesignSystemPage.css';

export type DesignSystemPageProps = {
  /** Shows one of the app's own toasts. */
  onToast: (message: string, tone?: 'done' | 'info', action?: { label: string; onSelect: () => void }) => void;
};

const SECTIONS = [
  ['text', 'Text colours'],
  ['colours', 'Status and surfaces'],
  ['states', 'States'],
  ['type', 'Type'],
  ['buttons', 'Buttons'],
  ['dropdowns', 'Segments and dropdowns'],
  ['fields', 'Fields'],
  ['controls', 'Switches and badges'],
  ['feedback', 'Toasts, skeletons, empty states'],
  ['shape', 'Sizes, corners, space'],
  ['sample', 'Sample page'],
] as const;

/** Bumps when the theme changes, so values read from the live tokens are read again. */
function useThemeTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const watch = new MutationObserver(() => setTick((t) => t + 1));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => watch.disconnect();
  }, []);
  return tick;
}

/** A colour token's computed value, read from a probe painted with it. */
function useComputed(token: string, tick: number, prop: 'color' | 'backgroundColor' = 'color') {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [value, setValue] = useState('');
  useLayoutEffect(() => {
    if (ref.current) setValue(getComputedStyle(ref.current)[prop]);
  }, [token, tick, prop]);
  return [ref, value] as const;
}

/** The page and surface colours, as computed now. */
function useGrounds(tick: number) {
  const [page, pageValue] = useComputed('--sd-bg', tick, 'backgroundColor');
  const [surface, surfaceValue] = useComputed('--sd-surface', tick, 'backgroundColor');
  const probes = (
    <span hidden>
      <span ref={page} style={{ background: 'var(--sd-bg)' }} />
      <span ref={surface} style={{ background: 'var(--sd-surface)' }} />
    </span>
  );
  return { probes, page: pageValue, surface: surfaceValue };
}

function Ratio({ fg, bg, label }: { fg: string; bg: string; label: string }) {
  const r = fg && bg ? contrast(fg, bg) : null;
  if (r === null) return null;
  const g = grade(r);
  return (
    <span className="sd-ds-ratio" title={`Contrast on the ${label}: small text needs 4.5, large text and icons 3`}>
      {label} {r.toFixed(1)}
      <span className={`sd-badge ${g === 'AA' ? 'sd-badge--success' : g === 'Large only' ? 'sd-badge--warning' : 'sd-badge--danger'}`}>{g}</span>
    </span>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="sd-ds__section" id={`sd-ds-${id}`} aria-labelledby={`sd-ds-${id}-title`}>
      <h2 className="sd-ds__section-title sd-type--section" id={`sd-ds-${id}-title`}>
        {title}
      </h2>
      {intro && <p className="sd-ds__intro sd-type--small">{intro}</p>}
      {children}
    </section>
  );
}

/** A heading over what the app draws now, beside the proposal. */
function NowHeading({ children }: { children: ReactNode }) {
  return <h3 className="sd-ds__now sd-type--caption">{children}</h3>;
}

function TextTier({ tier, tick, page, surface }: { tier: Swatch; tick: number; page: string; surface: string }) {
  const [ref, value] = useComputed(tier.token, tick);
  return (
    <div className="sd-ds-tier" data-tier={tier.token}>
      <div className="sd-ds-tier__samples">
        <span ref={ref} className="sd-ds-tier__sample sd-type--body" style={{ color: `var(${tier.token})` }}>
          Delete history by date
        </span>
        <span className="sd-ds-tier__sample sd-ds-tier__sample--surface sd-type--body" style={{ color: `var(${tier.token})` }}>
          Delete history by date
        </span>
      </div>
      <div className="sd-ds-tier__meta">
        <span className="sd-ds__name sd-type--heading">{tier.name}</span>
        <code className="sd-ds__token">{tier.token}</code>
        {tier.was && <span className="sd-ds__was sd-type--caption">from {tier.was}</span>}
        <span className="sd-ds__use sd-type--small">{tier.use}</span>
        <span className="sd-ds__values sd-type--caption">
          <code>{hex(value)}</code>
          <Ratio fg={value} bg={page} label="page" />
          <Ratio fg={value} bg={surface} label="card" />
        </span>
      </div>
    </div>
  );
}

function Chip({ swatch, tick }: { swatch: Swatch; tick: number }) {
  const [ref, value] = useComputed(swatch.token, tick, 'backgroundColor');
  return (
    <div className="sd-ds-chip">
      <span ref={ref} className="sd-ds-chip__colour" style={{ background: `var(${swatch.token})` }} />
      <span className="sd-ds__name sd-type--body">{swatch.name}</span>
      <code className="sd-ds__token">{swatch.token}</code>
      <span className="sd-ds__use sd-type--caption">
        {swatch.use} · {hex(value)}
      </span>
      {swatch.soft && swatch.onSoft && <Soft soft={swatch.soft} onSoft={swatch.onSoft} name={swatch.name} tick={tick} />}
    </div>
  );
}

/** A status colour's soft tint, with its text on it and that text's contrast. */
function Soft({ soft, onSoft, name, tick }: { soft: string; onSoft: string; name: string; tick: number }) {
  const [bgRef, bg] = useComputed(soft, tick, 'backgroundColor');
  const [fgRef, fg] = useComputed(onSoft, tick);
  return (
    <span className="sd-ds-soft" data-soft={soft}>
      <span ref={bgRef} className="sd-ds-soft__tint" style={{ background: `var(${soft})` }}>
        <span ref={fgRef} className="sd-type--small" style={{ color: `var(${onSoft})`, fontWeight: 500 }}>
          {name} on its tint
        </span>
      </span>
      <code className="sd-ds__token">
        {soft} · {onSoft}
      </code>
      <span className="sd-ds__values sd-type--caption">
        <Ratio fg={fg} bg={bg} label="text" />
      </span>
    </span>
  );
}

/** The one hover, on each thing that takes it, and the selected tint; then the hovers the app has now. */
function States({ tick }: { tick: number }) {
  return (
    <>
      <div className="sd-ds-chips">
        {STATES.map((s) => (
          <Chip key={s.token} swatch={s} tick={tick} />
        ))}
      </div>
      <NowHeading>Point at each: they share one hover</NowHeading>
      <div className="sd-ds-states">
        <div className="sd-ds-states__list">
          <button type="button" className="sd-ds-state-row">
            A sidebar row
          </button>
          <button type="button" className="sd-ds-state-row" aria-current="true">
            The row you are on
          </button>
        </div>
        <div className="sd-ds-states__menu sd-menu">
          <div className="sd-menu__body">
            <button type="button" className="sd-menu__item">
              <span className="sd-menu__text">
                <span className="sd-menu__title">A menu item</span>
              </span>
            </button>
            <button type="button" className="sd-menu__item">
              <span className="sd-menu__text">
                <span className="sd-menu__title">Another</span>
              </span>
            </button>
          </div>
        </div>
        <div className="sd-ds-states__buttons">
          <button type="button" className="sd-btn sd-btn--ghost">
            Ghost button
          </button>
          <button type="button" className="sd-btn sd-btn--ghost sd-btn--sm">
            Small ghost
          </button>
          <button type="button" className="sd-btn sd-btn--ghost" aria-pressed="true">
            Pressed
          </button>
          <button type="button" className="sd-btn">
            Filled
          </button>
        </div>
      </div>
      <NowHeading>The hovers the app has now, on the page colour</NowHeading>
      <div className="sd-ds-chips">
        {HOVERS_NOW.map((h) => (
          <div key={h.name} className="sd-ds-chip">
            <span className="sd-ds-chip__colour sd-ds-chip__colour--on-page">
              <span style={{ background: h.colour }} />
            </span>
            <span className="sd-ds__name sd-type--body">{h.name}</span>
            <span className="sd-ds__use sd-type--caption">{h.where}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Which step a size the CSS uses now goes to: the nearest, by size. Very small and very large ones were drawn for one place. */
function stepFor(size: number): TypeStep['id'] | 'own' {
  if (size < 8 || size > 24) return 'own';
  if (Math.abs(size - 14.49) < 0.1) return 'reading';
  let best: TypeStep = TYPE_STEPS[0];
  for (const s of TYPE_STEPS) if (s.id !== 'reading' && Math.abs(s.size - size) < Math.abs(best.size - size)) best = s;
  return best.id;
}

type Found = (typeof inventory.fontSizes)[number];

function FoundSize({ found }: { found: Found }) {
  const size = Number(found.value);
  return (
    <details className="sd-ds-found">
      <summary className="sd-ds-found__summary">
        <span className="sd-ds-found__sample" style={{ fontSize: rem(size) }}>
          Aa
        </span>
        <span className="sd-type--caption">
          {found.value}px <span className="sd-ds-found__count">×{found.count}</span>
        </span>
      </summary>
      <ul className="sd-ds-found__uses sd-type--caption">
        {found.uses.map((u, i) => (
          <li key={i}>
            <code>{u.selector}</code> {u.file.replace('src/', '')}
          </li>
        ))}
      </ul>
    </details>
  );
}

function TypeSteps({ tick }: { tick: number }) {
  const numeric = inventory.fontSizes.filter((f) => !Number.isNaN(Number(f.value)));
  const other = inventory.fontSizes.filter((f) => Number.isNaN(Number(f.value)));
  return (
    <>
      <div className="sd-ds-type">
        {TYPE_STEPS.map((step) => (
          <TypeRow key={step.id} step={step} tick={tick} found={numeric.filter((f) => stepFor(Number(f.value)) === step.id)} />
        ))}
      </div>
      <NowHeading>Drawn for one place, kept as they are</NowHeading>
      <div className="sd-ds-found-row">
        {numeric
          .filter((f) => stepFor(Number(f.value)) === 'own')
          .map((f) => (
            <FoundSize key={f.value} found={f} />
          ))}
      </div>
      {other.length > 0 && <p className="sd-ds__intro sd-type--small">Set from a token or relative: {other.map((f) => `${f.value} ×${f.count}`).join(', ')}.</p>}
      <NowHeading>Weights</NowHeading>
      <div className="sd-ds-weights">
        {WEIGHTS.map((w) => {
          const now = inventory.weights.filter((x) => x.value === String(w.value) || (w.folds as readonly string[]).includes(x.value));
          return (
            <div key={w.token} className="sd-ds-weight">
              <span className="sd-type--heading" style={{ fontWeight: `var(${w.token})` }}>
                {w.name} {w.value}
              </span>
              <code className="sd-ds__token">{w.token}</code>
              <span className="sd-ds__use sd-type--caption">
                {'note' in w ? `${w.note}. ` : ''}Now {now.map((x) => `${x.value} ×${x.count}`).join(', ') || 'none'}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function TypeRow({ step, tick, found }: { step: TypeStep; tick: number; found: Found[] }) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const [shown, setShown] = useState('');
  useLayoutEffect(() => {
    if (ref.current) setShown(getComputedStyle(ref.current).fontSize);
  }, [tick]);
  const uses = found.reduce((n, f) => n + f.count, 0);
  return (
    <div className="sd-ds-type__row" data-step={step.id}>
      <div className="sd-ds-type__meta">
        <span className="sd-ds__name sd-type--heading">{step.name}</span>
        <code className="sd-ds__token">{step.token}</code>
        <span className="sd-ds__use sd-type--caption">
          {step.family} {step.size}px (shows at {shown ? `${Math.round(parseFloat(shown) * 10) / 10}px` : '…'}) · {step.use}
        </span>
      </div>
      <p ref={ref} className={`sd-ds-type__sample sd-type--${step.id}`}>
        {step.sample}
      </p>
      <div className="sd-ds-type__found">
        <span className="sd-ds__use sd-type--caption">{found.length ? `Folds in ${found.length} sizes the app uses now (${uses} rules):` : 'Nothing in the app now'}</span>
        <div className="sd-ds-found-row">
          {found.map((f) => (
            <FoundSize key={f.value} found={f} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** A piece the app draws now, on the element it is used on, with its own class. */
function Specimen({ item }: { item: InUse }) {
  const control =
    item.element === 'select' ? (
      <select className={item.className} defaultValue="">
        <option value="">{item.label}</option>
        <option value="a">Another choice</option>
      </select>
    ) : item.element === 'input' ? (
      <input className={item.className} placeholder={item.label} />
    ) : item.element === 'date' ? (
      <input type="date" className={item.className || undefined} />
    ) : (
      <button type="button" className={item.className}>
        {item.label}
      </button>
    );
  return (
    <div className="sd-ds-specimen">
      <div className="sd-ds-specimen__control">{control}</div>
      <code className="sd-ds__token">{item.className ? `.${item.className.split(' ').pop()}` : 'no class'}</code>
      <span className="sd-ds__use sd-type--caption">{item.where}</span>
    </div>
  );
}

const PlusGlyph = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" aria-hidden="true">
    <path d="M6 2v8M2 6h8" />
  </svg>
);

const BoardGlyph = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinejoin="round" aria-hidden="true">
    <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
    <path d="M6 5.5h4M6 8h4M6 10.5h2" strokeLinecap="round" />
  </svg>
);

function Buttons() {
  return (
    <>
      <div className="sd-ds-grid sd-ds-grid--buttons" role="table" aria-label="Buttons by kind and size">
        <span />
        {CONTROL_SIZES.map((s) => (
          <span key={s.token} className="sd-ds__use sd-type--caption" role="columnheader">
            {s.name}
          </span>
        ))}
        <span className="sd-ds__use sd-type--caption" role="columnheader">
          Icon
        </span>
        <span className="sd-ds__use sd-type--caption" role="columnheader">
          Disabled
        </span>
        {BUTTON_KINDS.map((k) => {
          const kind = k.id === 'secondary' ? '' : ` sd-btn--${k.id}`;
          return (
            <div key={k.id} className="sd-ds-grid__row" role="row">
              <span className="sd-ds-grid__label" role="rowheader">
                <span className="sd-ds__name sd-type--body">{k.name}</span>
                <span className="sd-ds__use sd-type--caption">{k.use}</span>
              </span>
              <span role="cell">
                <button type="button" className={`sd-btn sd-btn--sm${kind}`}>
                  Open
                </button>
              </span>
              <span role="cell">
                <button type="button" className={`sd-btn${kind}`}>
                  {k.id === 'danger' ? 'Delete' : 'Open'}
                </button>
              </span>
              <span role="cell">
                <button type="button" className={`sd-btn sd-btn--lg${kind}`}>
                  <PlusGlyph />
                  New board
                </button>
              </span>
              <span role="cell">
                <button type="button" className={`sd-btn sd-btn--icon${kind}`} aria-label="Add">
                  <PlusGlyph />
                </button>
              </span>
              <span role="cell">
                <button type="button" className={`sd-btn${kind}`} disabled>
                  Open
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <NowHeading>In the app now: {inventory.buttons.length} button classes</NowHeading>
      <div className="sd-ds-specimens">
        {BUTTONS_IN_USE.map((b) => (
          <Specimen key={b.className} item={b} />
        ))}
      </div>
    </>
  );
}

const RANGES = [
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last month' },
  { value: 'year', label: 'Last 12 months', description: 'Every day since this time last year' },
] as const;

const KINDS = ['All', 'Social media', 'Integrations'] as const;

function Dropdowns() {
  const [range, setRange] = useState<(typeof RANGES)[number]['value']>('year');
  const [quiet, setQuiet] = useState<(typeof RANGES)[number]['value']>('month');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('All');
  return (
    <>
      <div className="sd-ds-row">
        <div className="sd-segmented" role="radiogroup" aria-label="Segments">
          {KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={k === kind} className="sd-segmented__option" onClick={() => setKind(k)}>
              {k}
            </button>
          ))}
        </div>
      </div>
      <div className="sd-ds-row">
        <Dropdown label="Range" value={range} options={RANGES} onChange={setRange} />
        <Dropdown label="Range" value={quiet} options={RANGES} onChange={setQuiet} variant="ghost" />
        <Dropdown label="Range" value="week" options={RANGES} onChange={() => {}} disabled />
        <button type="button" className="sd-btn">
          Beside a button
        </button>
      </div>
      <NowHeading>In the app now: {inventory.dropdowns.length} dropdown classes</NowHeading>
      <div className="sd-ds-specimens">
        {DROPDOWNS_IN_USE.map((d) => (
          <Specimen key={d.className} item={d} />
        ))}
      </div>
    </>
  );
}

function Fields() {
  return (
    <>
      <div className="sd-ds-fields">
        <label className="sd-ds-field">
          <span className="sd-type--body">Name</span>
          <input className="sd-input" placeholder="Weeknight cooking" />
        </label>
        <label className="sd-ds-field">
          <span className="sd-type--body">With a value</span>
          <input className="sd-input" defaultValue="Watercolour portraits" />
        </label>
        <label className="sd-ds-field">
          <span className="sd-type--body">Not right</span>
          <input className="sd-input" defaultValue="sk-…" aria-invalid="true" />
        </label>
        <label className="sd-ds-field">
          <span className="sd-type--body">Disabled</span>
          <input className="sd-input" defaultValue="Can’t change this" disabled />
        </label>
        <label className="sd-ds-field">
          <span className="sd-type--body">A day</span>
          <input className="sd-input" type="date" />
        </label>
        <label className="sd-ds-field sd-ds-field--wide">
          <span className="sd-type--body">Longer text</span>
          <textarea className="sd-input" placeholder="What answers in this project should keep in mind" />
        </label>
      </div>
      <NowHeading>In the app now</NowHeading>
      <div className="sd-ds-specimens">
        {FIELDS_IN_USE.map((f) => (
          <Specimen key={f.where} item={f} />
        ))}
      </div>
    </>
  );
}

function Controls() {
  const [on, setOn] = useState(true);
  const [checked, setChecked] = useState(true);
  return (
    <>
      <div className="sd-ds-row">
        <Switch size="md" checked={on} onChange={setOn} label="Show what things cost" />
        <Switch size="md" checked={false} onChange={() => {}} label="Disabled" disabled />
        <Checkbox checked={checked} onChange={setChecked} label="Include completed" />
      </div>
      <div className="sd-ds-row">
        <span className="sd-badge">Soon</span>
        <span className="sd-badge sd-badge--info">Current</span>
        <span className="sd-badge sd-badge--success">Connected</span>
        <span className="sd-badge sd-badge--warning">Needs you</span>
        <span className="sd-badge sd-badge--danger">Removed</span>
      </div>
      <NowHeading>In the app now</NowHeading>
      <div className="sd-ds-row">
        <Switch checked={on} onChange={setOn} label="The switch under the query bar" />
      </div>
      <div className="sd-ds-row">
        <span className="sd-settings__soon">Soon</span>
        <span className="sd-ds__use sd-type--caption">Settings’ own “Soon”, and each page has its own (Plugins’ “Included”, Rules’ flags, Settings’ “Current”).</span>
      </div>
    </>
  );
}

function Feedback({ onToast }: DesignSystemPageProps) {
  return (
    <>
      <div className="sd-ds-row">
        <button type="button" className="sd-btn" onClick={() => onToast('Board deleted', 'done', { label: 'Undo', onSelect: () => onToast('Board back', 'info') })}>
          A toast with Undo
        </button>
        <button type="button" className="sd-btn" onClick={() => onToast('8 files added to context')}>
          A done toast
        </button>
        <button type="button" className="sd-btn" onClick={() => onToast('The session came from an export, so there is no scroll session to reopen.', 'info')}>
          An info toast
        </button>
      </div>
      <NowHeading>Skeletons (styles/skeleton.css)</NowHeading>
      <div className="sd-ds-skeletons" aria-hidden="true">
        <div className="sd-ds-skeleton-card">
          <span className="sd-skeleton sd-ds-skeleton-card__media" />
          <span className="sd-skeleton sd-ds-skeleton-card__line" />
          <span className="sd-skeleton sd-ds-skeleton-card__line sd-ds-skeleton-card__line--short" />
        </div>
        <div className="sd-ds-skeleton-rows">
          {[80, 64, 72].map((w) => (
            <span key={w} className="sd-skeleton sd-ds-skeleton-rows__row" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
      <NowHeading>Empty state</NowHeading>
      <div className="sd-ds-empty-frame">
        <div className="sd-empty">
          <span className="sd-empty__icon">
            <BoardGlyph />
          </span>
          <p className="sd-empty__title">No boards yet</p>
          <p className="sd-empty__text">A board is somewhere to lay out what inspires you and tie it together.</p>
          <div className="sd-empty__actions">
            <button type="button" className="sd-btn sd-btn--primary">
              New board
            </button>
            <button type="button" className="sd-btn sd-btn--ghost">
              See an example
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function Shape() {
  return (
    <>
      <div className="sd-ds-row sd-ds-row--end">
        {CONTROL_SIZES.map((s) => (
          <div key={s.token} className="sd-ds-measure">
            <span className="sd-ds-measure__bar" style={{ height: `var(${s.token})` }} />
            <span className="sd-ds__name sd-type--caption">{s.name}</span>
            <code className="sd-ds__token">{s.token}</code>
            <span className="sd-ds__use sd-type--caption">{s.use}</span>
          </div>
        ))}
      </div>
      <div className="sd-ds-row">
        {RADII.map((r) => (
          <div key={r.token} className="sd-ds-measure">
            <span className="sd-ds-measure__corner" style={{ borderRadius: `var(${r.token})` }} />
            <span className="sd-ds__name sd-type--caption">{r.name}</span>
            <code className="sd-ds__token">{r.token}</code>
            <span className="sd-ds__use sd-type--caption">{r.use}</span>
          </div>
        ))}
      </div>
      <NowHeading>Space: the steps the app’s pages already use</NowHeading>
      <div className="sd-ds-space">
        {SPACE.map((t) => (
          <div key={t.token} className="sd-ds-space__step">
            <span className="sd-ds-space__bar" style={{ width: `var(${t.token})` }} />
            <code className="sd-ds__token">
              {t.token} · {t.px}px
            </code>
            <span className="sd-ds__use sd-type--small">{t.from}</span>
          </div>
        ))}
      </div>
      <NowHeading>The same steps, named by what they space</NowHeading>
      <div className="sd-ds-chips">
        {LAYOUT.map((l) => (
          <div key={l.token} className="sd-ds-chip">
            <code className="sd-ds__token">{l.token}</code>
            <span className="sd-ds__use sd-type--small">{l.use}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * The sticky jump nav's height, kept on the page as --sd-ds-jump, so a section jumped to lands with its hairline under
 * the nav's rather than a second line a gap below it. The nav wraps to two lines on a narrow window.
 */
function useJumpHeight() {
  const root = useRef<HTMLDivElement | null>(null);
  const nav = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const page = root.current;
    const bar = nav.current;
    if (!page || !bar) return;
    const set = () => page.style.setProperty('--sd-ds-jump', `${bar.getBoundingClientRect().height}px`);
    set();
    const observer = new ResizeObserver(set);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  return { root, nav };
}

/**
 * Settings › Developer › Design system: every tier, step and piece of the design system, drawn from the live
 * tokens, beside what the app's CSS uses now (designSystem/inventory.json), for going through in the app.
 */
export function DesignSystemPage({ onToast }: DesignSystemPageProps) {
  const tick = useThemeTick();
  const grounds = useGrounds(tick);
  const [theme, setTheme] = useStoredText('theme');
  const colours = inventory.textColours.slice(0, 12);
  const jumpHeight = useJumpHeight();
  return (
    <div className="sd-ds sd-scroll" ref={jumpHeight.root}>
      {grounds.probes}
      <div className="sd-ds__column">
        <header className="sd-ds__head">
          <h1 className="sd-type--display sd-ds__title">Design system</h1>
          <Dropdown
            label="Theme"
            value={theme === 'dark' || theme === 'system' ? theme : 'light'}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'Match system' },
            ]}
            onChange={setTheme}
          />
        </header>
        <p className="sd-ds__intro sd-type--body">
          What every page should be built from, drawn from the live tokens. Under each, what the app draws now: {inventory.cssFiles} CSS files set {inventory.fontSizes.length} font
          sizes, {inventory.weights.length} weights and {inventory.textColours.length} text colours.
          {inventory.unknownTokens.length ? ` ${inventory.unknownTokens.length} tokens are read but never defined.` : ' Every token read is defined.'}
        </p>
        <nav className="sd-ds__jump" aria-label="Sections" ref={jumpHeight.nav}>
          {SECTIONS.map(([id, label]) => (
            <a key={id} className="sd-btn sd-btn--sm sd-btn--ghost" href={`#sd-ds-${id}`}>
              {label}
            </a>
          ))}
        </nav>

        <Section id="text" title="Text colours" intro="Five tiers, strongest to faintest. The numbers are contrast on the page and on a card: small text needs 4.5.">
          {TEXT_TIERS.map((t) => (
            <TextTier key={t.token} tier={t} tick={tick} page={grounds.page} surface={grounds.surface} />
          ))}
          <NowHeading>The text colours the app sets most</NowHeading>
          <div className="sd-ds-found-row">
            {colours.map((c) => (
              <span key={c.value} className="sd-ds-colour-now sd-type--caption" title={c.uses.map((u) => u.selector).join('\n')}>
                <span style={{ color: c.value }}>Aa</span> <code>{c.value}</code> ×{c.count}
              </span>
            ))}
          </div>
        </Section>

        <Section
          id="colours"
          title="Status and surfaces"
          intro="A status colour always goes with words or an icon, never alone. Each has a soft tint, for a badge or a note, and a text colour that reads on it."
        >
          <div className="sd-ds-chips">
            {STATUS.map((s) => (
              <Chip key={s.token} swatch={s} tick={tick} />
            ))}
          </div>
          <div className="sd-ds-chips">
            {SURFACES.map((s) => (
              <Chip key={s.token} swatch={s} tick={tick} />
            ))}
          </div>
        </Section>

        <Section
          id="states"
          title="States"
          intro="One hover tint for everything you can point at (the sidebar’s), and one for what is selected. A tint, so it looks the same on the page, a card or a menu."
        >
          <States tick={tick} />
        </Section>

        <Section
          id="type"
          title="Type"
          intro={`Eight steps. Sizes are as they show: most pages are drawn at ${inventory.chromeScale}× (so Settings’ “12.2px” label shows at 10.4px), and are counted here at that scale. Open a size to see where it is set.`}
        >
          <TypeSteps tick={tick} />
        </Section>

        <Section id="buttons" title="Buttons" intro="Four kinds, three sizes. Pointing at one fades its colour; nothing moves. One primary button in a place at most.">
          <Buttons />
        </Section>

        <Section id="dropdowns" title="Segments and dropdowns" intro="Two to four short choices that stay in view: segments, the chosen one raised. More, or longer: one dropdown, a button with the choice and a chevron, opening the app’s own menu.">
          <Dropdowns />
        </Section>

        <Section id="fields" title="Fields" intro="One field: a soft fill that turns to the card colour with a line while you type.">
          <Fields />
        </Section>

        <Section
          id="controls"
          title="Switches and badges"
          intro="Switches and checkboxes are shared already; the switch gains a size a step up (size “md”), its words at the small step. A badge is a word on a status colour’s soft tint."
        >
          <Controls />
        </Section>

        <Section id="feedback" title="Toasts, skeletons, empty states" intro="Every message the app gives goes in a toast, never only into a log.">
          <Feedback onToast={onToast} />
        </Section>

        <Section id="shape" title="Sizes, corners, space">
          <Shape />
        </Section>
      </div>
      {/* Wider than the column above, so the sample has the room a real page has. */}
      <div className="sd-ds__column sd-ds__column--wide">
        <Section id="sample" title="Sample page" intro="The pieces above put together into one page of the app, a task’s page, to see how they sit beside each other.">
          <SamplePage onToast={onToast} />
        </Section>
      </div>
    </div>
  );
}
