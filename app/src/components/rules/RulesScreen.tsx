import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import './RulesScreen.css';

export type RulesTab = { id: string; label: string };

export type RulesScreenProps = {
  heading?: string;
  tabs: readonly RulesTab[];
  /** The tab shown. */
  value: string;
  onChange: (id: string) => void;
  /** At the right of the tabs: the search, filter and sort buttons and "New task". */
  actions?: ReactNode;
  /** What the tab shows. */
  children: ReactNode;
};

/**
 * A page's tabs ("Yours", "Templates"; "Your projects", "Archived"): the
 * chosen one filled with the chip colour, the rest plain until pointed at.
 * The arrow keys, Home and End move between them, choosing as they go.
 * `id` names the tab list, so its tabs and panel can point at each other.
 */
export function PageTabs({ id, label, tabs, value, onChange }: { id: string; label: string; tabs: readonly RulesTab[]; value: string; onChange: (id: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = tabs.findIndex((t) => t.id === value);
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : step ? (k + step + tabs.length) % tabs.length : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[to]?.focus();
  };
  return (
    <div ref={list} className="sd-rules__tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${id}-tab-${tab.id}`}
          aria-selected={tab.id === value}
          aria-controls={`${id}-panel`}
          tabIndex={tab.id === value ? 0 : -1}
          className="sd-rules__tab"
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/**
 * What the chosen tab shows. When the tab changes the new one fades in where
 * the old one was, with nothing in between: no fade out first (it left a
 * blank beat, and a frame of the old tab at full strength), and no fade on
 * the page's first showing.
 */
export function PagePanel({ id, value, className, children }: { id: string; value: string; className?: string; children: ReactNode }) {
  const [shown, setShown] = useState({ value, changed: false });
  if (shown.value !== value) setShown({ value, changed: true });
  return (
    <div
      key={value}
      id={`${id}-panel`}
      role="tabpanel"
      aria-labelledby={`${id}-tab-${value}`}
      className={['sd-page-panel', className].filter(Boolean).join(' ')}
      data-enter={shown.changed || undefined}
    >
      {children}
    </div>
  );
}

/**
 * The Rules page, as in rules.svg: its heading, the tabs ("Yours",
 * "Templates") with the actions at the right, and what the tab shows,
 * faded in when the tab changes. The page scrolls as a whole.
 */
export function RulesScreen({ heading = 'Rules and scheduled tasks', tabs, value, onChange, actions, children }: RulesScreenProps) {
  return (
    <div className="sd-rules sd-scroll">
      <div className="sd-rules__column">
        <h1 className="sd-rules__heading">{heading}</h1>
        <div className="sd-rules__bar">
          <PageTabs id="sd-rules" label={heading} tabs={tabs} value={value} onChange={onChange} />
          {actions && <div className="sd-rules__actions">{actions}</div>}
        </div>
        <PagePanel id="sd-rules" value={value} className="sd-rules__panel">
          {children}
        </PagePanel>
      </div>
    </div>
  );
}
