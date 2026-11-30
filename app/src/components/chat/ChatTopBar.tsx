import { useRef, type ComponentType, type KeyboardEvent, type ReactNode } from 'react';
import './ChatTopBar.css';

export type ChatTabData = {
  id: string;
  label: string;
  icon: ComponentType;
};

export type ChatTopBarProps = {
  tabs: ChatTabData[];
  value: string;
  onChange: (id: string) => void;
  'aria-label'?: string;
  /** At the bar's right end (the browser panel's button). */
  end?: ReactNode;
};

/** Ids that tie each tab to its panel (see ChatPanels). */
export const chatTabId = (id: string) => `sd-chat-tab-${id}`;
export const chatPanelId = (id: string) => `sd-chat-panel-${id}`;

/**
 * The chat's top bar, as in chat1.svg: tabs under the conversation's left
 * edge (Answer, Sources), the chosen one in ink with a line under it, the
 * rest in the icon colour. Arrow keys move between tabs.
 */
export function ChatTopBar({ tabs, value, onChange, 'aria-label': label = 'Chat views', end }: ChatTopBarProps) {
  const listRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    // From the focused tab, which may not be the chosen one.
    const focused = tabs.findIndex((t) => chatTabId(t.id) === (e.target as HTMLElement).id);
    const index = focused >= 0 ? focused : tabs.findIndex((t) => t.id === value);
    let next: number | undefined;
    if (step) next = (index + step + tabs.length) % tabs.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = tabs.length - 1;
    if (next === undefined) return;
    e.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    onChange(tab.id);
    listRef.current?.querySelector<HTMLElement>(`#${chatTabId(tab.id)}`)?.focus();
  };

  return (
    <header className="sd-chat-top">
      <div ref={listRef} className="sd-chat-top__tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map(({ id, label: tabLabel, icon: Icon }) => {
          const selected = id === value;
          return (
            <button
              key={id}
              id={chatTabId(id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={chatPanelId(id)}
              tabIndex={selected ? 0 : -1}
              className={`sd-chat-tab${selected ? ' sd-chat-tab--active' : ''}`}
              onClick={() => onChange(id)}
            >
              <span className="sd-chat-tab__icon">
                <Icon />
              </span>
              <span className="sd-chat-tab__label">{tabLabel}</span>
            </button>
          );
        })}
      </div>
      {end && <div className="sd-chat-top__end">{end}</div>}
    </header>
  );
}
