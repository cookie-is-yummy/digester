import { useRef, useState } from 'react';
import { Menu, MenuOption } from '../menu/Menu';
import { VariantMark } from './glyphs';
import { BOARD_TOOLS, type BoardToolGroup, type BoardToolId } from './tools';
import './BoardToolbar.css';

export type BoardToolbarProps = {
  tool: BoardToolId;
  onTool: (tool: BoardToolId) => void;
  /** Each group's last-used variant (what its button shows). */
  shown: Record<string, BoardToolId>;
  /** Said when a tool that isn't built yet is picked. */
  onNotReady: (label: string) => void;
};

/**
 * The board's tools, down the left edge as in board.svg: a white column,
 * the chosen tool on a soft chip. A tool with variants (shapes; select,
 * hand and points) shows the one last used, with a corner mark; holding
 * it, or clicking it again, opens its flyout.
 */
export function BoardToolbar({ tool, onTool, shown, onNotReady }: BoardToolbarProps) {
  return (
    <div className="sd-board-tools" role="toolbar" aria-label="Board tools" aria-orientation="vertical">
      {BOARD_TOOLS.map((g) => (
        <ToolButton key={g.id} group={g} tool={tool} shownId={shown[g.id] ?? g.variants[0].id} onTool={onTool} onNotReady={onNotReady} />
      ))}
    </div>
  );
}

function ToolButton({ group, tool, shownId, onTool, onNotReady }: { group: BoardToolGroup; tool: BoardToolId; shownId: BoardToolId; onTool: (t: BoardToolId) => void; onNotReady: (label: string) => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const hold = useRef<number | null>(null);
  const shown = group.variants.find((v) => v.id === shownId) ?? group.variants[0];
  const active = group.variants.some((v) => v.id === tool);
  const many = group.variants.length > 1;
  const pick = (id: BoardToolId) => {
    const v = group.variants.find((x) => x.id === id)!;
    if (v.ready === false) onNotReady(v.label);
    else onTool(id);
  };
  const keyHint = (k: string) => (k ? ` (${k.replace('Shift+', '⇧')})` : '');
  return (
    <>
      <button
        ref={button}
        type="button"
        className="sd-board-tool"
        data-tool-group={group.id}
        data-active={active || undefined}
        aria-pressed={active}
        aria-label={shown.label}
        aria-haspopup={many ? 'menu' : undefined}
        title={`${shown.label}${keyHint(shown.key)}${shown.ready === false ? ', coming soon' : ''}`}
        data-soon={shown.ready === false || undefined}
        onPointerDown={() => {
          if (!many) return;
          hold.current = window.setTimeout(() => setOpen(true), 320);
        }}
        onPointerUp={() => hold.current && clearTimeout(hold.current)}
        onPointerLeave={() => hold.current && clearTimeout(hold.current)}
        onClick={() => {
          if (open) return;
          if (many && active) setOpen(true);
          else pick(shown.id);
        }}
        onContextMenu={(e) => {
          if (!many) return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        {shown.icon}
        {many && <VariantMark />}
      </button>
      {many && (
        <Menu open={open} onClose={() => setOpen(false)} anchorRef={button} placement="right-start" offset={10} alignOffset={4} aria-label={`${shown.label} tools`}>
          {group.variants.map((v) => (
            <MenuOption
              key={v.id}
              icon={v.icon}
              title={
                <span className="sd-board-tool-option">
                  <span>{v.label}</span>
                  <span className="sd-board-tool-option__key">{v.ready === false ? 'Soon' : v.key.replace('Shift+', '⇧')}</span>
                </span>
              }
              checked={v.id === tool}
              onSelect={() => pick(v.id)}
            />
          ))}
        </Menu>
      )}
    </>
  );
}
