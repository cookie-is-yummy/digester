import type { ReactNode } from 'react';
import { chatPanelId, chatTabId } from './ChatTopBar';
import './ChatPanels.css';

export type ChatPanelData = { id: string; content: ReactNode };

export type ChatPanelsProps = {
  /** The chosen tab's id. */
  value: string;
  panels: ChatPanelData[];
};

/**
 * The views under the chat's top bar, one per tab. All stay mounted and lie
 * on top of each other, so each keeps its scroll position; switching fades
 * one out and the other in.
 */
export function ChatPanels({ value, panels }: ChatPanelsProps) {
  return (
    <div className="sd-panels">
      {panels.map(({ id, content }) => {
        const active = id === value;
        return (
          <div
            key={id}
            id={chatPanelId(id)}
            role="tabpanel"
            aria-labelledby={chatTabId(id)}
            className={`sd-panel${active ? ' sd-panel--active' : ''}`}
            inert={!active}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}
