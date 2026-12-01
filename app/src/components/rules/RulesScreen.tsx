import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
 * The Rules page, as in rules.svg: its heading, the tabs ("Yours",
 * "Templates") with the actions at the right, and what the tab shows,
 * faded across when the tab changes. The page scrolls as a whole.
 */
export function RulesScreen({ heading = 'Rules and scheduled tasks', tabs, value, onChange, actions, children }: RulesScreenProps) {
  const list = useRef<HTMLDivElement>(null);

  // The arrow keys move between the tabs (and choose them), as in any tab list.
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
    <div className="sd-rules sd-scroll">
      <div className="sd-rules__column">
        <h1 className="sd-rules__heading">{heading}</h1>
        <div className="sd-rules__bar">
          <div ref={list} className="sd-rules__tabs" role="tablist" aria-label={heading} onKeyDown={onKeyDown}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`sd-rules-tab-${tab.id}`}
                aria-selected={tab.id === value}
                aria-controls="sd-rules-panel"
                tabIndex={tab.id === value ? 0 : -1}
                className="sd-rules__tab"
                onClick={() => onChange(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {actions && <div className="sd-rules__actions">{actions}</div>}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={value}
            id="sd-rules-panel"
            role="tabpanel"
            aria-labelledby={`sd-rules-tab-${value}`}
            className="sd-rules__panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
