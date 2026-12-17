import type { CSSProperties, ReactNode } from 'react';
import { rem } from '../../styles/scale';
import './BoardPage.css';

/*
 * A board and its side panel: only the in-app browser, with tabs (A-010,
 * "Side panel"). The panel slides in from the right and the board narrows
 * to make room. Closed, it stays mounted (hidden), so its tabs keep their
 * pages.
 */

export type BoardPageProps = {
  board: ReactNode;
  aside: ReactNode;
  asideOpen: boolean;
  asideWidth: number;
  asideResizing?: boolean;
  asideHandle?: ReactNode;
};

export function BoardPage({ board, aside, asideOpen, asideWidth, asideResizing = false, asideHandle }: BoardPageProps) {
  return (
    <div
      className="sd-board-page"
      data-resizing={asideResizing || undefined}
      style={
        {
          '--sd-aside-width': rem(asideWidth),
          '--sd-aside-inset': asideOpen ? 'var(--sd-aside-width)' : '0px',
        } as CSSProperties
      }
    >
      <div className="sd-board-page__board">{board}</div>
      <div className="sd-board-page__aside" inert={!asideOpen}>
        <div className="sd-board-page__aside-inner">{aside}</div>
      </div>
      {asideOpen && asideHandle && <div className="sd-board-page__edge">{asideHandle}</div>}
    </div>
  );
}
