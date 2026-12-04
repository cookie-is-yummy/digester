import { SidebarLabel } from './SidebarLabel';
import './row.css';
import './SidebarEmpty.css';

/** A muted row where a section has nothing in it yet ("No pinned projects"). Not a button: there's nothing to open. */
export function SidebarEmpty({ children }: { children: string }) {
  return (
    <div className="sd-row sd-sidebar-empty">
      <span className="sd-row__main">
        <SidebarLabel>{children}</SidebarLabel>
      </span>
    </div>
  );
}
