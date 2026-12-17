import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { AnimatePresence, Reorder, useDragControls, type Transition, type Variant, type Variants } from 'motion/react';
import { collapse, collapseTransition } from './SidebarCollapse';
import { SidebarProject, type SidebarProjectProps } from './SidebarProject';
import type { SidebarProjectData } from './types';
import './SidebarProjectList.css';

export type SidebarProjectListProps = Omit<SidebarProjectProps, 'project' | 'onRowPointerDown'> & {
  projects: SidebarProjectData[];
  /** Called once a project is dropped somewhere new (or moved with Alt+↑/↓), with every id in the new order. Omit and they can't be moved. */
  onReorder?: (ids: string[]) => void;
};

/** As SidebarCollapse: a project pinned or unpinned opens in or closes up. */
const appear: Variants = {
  open: { ...(collapse.open as Variant), transition: collapseTransition },
  closed: { ...(collapse.closed as Variant), transition: collapseTransition },
};
/** The others making room as one is dragged past them, and it settling where it's dropped. */
const settle: Transition = { layout: { type: 'tween', duration: 0.26, ease: [0.32, 0.72, 0, 1] } };

/**
 * The sidebar's projects, which can be put in the person's own order: a
 * project is dragged by its row (with its chats), the others slide out of
 * its way, and it settles where it's dropped. Alt+↑ and Alt+↓ move the
 * focused project from the keyboard. A click that ends a drag doesn't open
 * the project.
 */
export function SidebarProjectList({ projects, onReorder, ...rest }: SidebarProjectListProps) {
  const ids = projects.map((p) => p.id);
  const key = ids.join('\n');
  // While dragging, the order as it's being shown; otherwise the data's.
  const [order, setShownOrder] = useState(ids);
  // The latest order, for the drop (motion may reorder once more as it ends).
  const latest = useRef(order);
  const setOrder = (next: string[]) => {
    latest.current = next;
    setShownOrder(next);
  };
  const [dragging, setDragging] = useState<string | null>(null);
  useEffect(() => {
    if (dragging) return;
    latest.current = key ? key.split('\n') : [];
    setShownOrder(latest.current);
  }, [key, dragging]);

  const byId = new Map(projects.map((p) => [p.id, p]));
  const shown = order.filter((id) => byId.has(id));
  for (const id of ids) if (!shown.includes(id)) shown.push(id);

  const commit = (next: string[]) => {
    if (next.join('\n') !== key) onReorder?.(next);
  };

  const move = (id: string, by: number) => {
    const at = shown.indexOf(id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= shown.length) return;
    const next = [...shown];
    next.splice(at, 1);
    next.splice(to, 0, id);
    setOrder(next);
    commit(next);
  };

  return (
    <Reorder.Group as="div" axis="y" values={shown} onReorder={setOrder} className="sd-project-list">
      <AnimatePresence initial={false}>
        {shown.map((id) => (
          <Item
            key={id}
            project={byId.get(id)!}
            movable={!!onReorder}
            dragging={dragging === id}
            onDragStart={() => setDragging(id)}
            onDragEnd={() => {
              setDragging(null);
              commit(latest.current);
            }}
            onMove={(by) => move(id, by)}
            {...rest}
          />
        ))}
      </AnimatePresence>
    </Reorder.Group>
  );
}

function Item({
  project,
  movable,
  dragging,
  onDragStart,
  onDragEnd,
  onMove,
  ...rest
}: Omit<SidebarProjectProps, 'onRowPointerDown'> & {
  movable: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (by: number) => void;
}) {
  const controls = useDragControls();
  // A drag ends with a click on the row; that click isn't a choice.
  const dragged = useRef(false);

  const onRowPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!movable || e.button !== 0) return;
    // Its "…" button is only ever a button.
    if ((e.target as HTMLElement).closest('.sd-row__icon-button')) return;
    controls.start(e);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!movable || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    // Only from the project's own row, not its chats.
    if (!(e.target as HTMLElement).closest('.sd-project-item')) return;
    e.preventDefault();
    onMove(e.key === 'ArrowUp' ? -1 : 1);
  };

  return (
    <Reorder.Item
      as="div"
      value={project.id}
      className="sd-project-list__item"
      data-dragging={dragging || undefined}
      dragListener={false}
      dragControls={controls}
      layout="position"
      transition={settle}
      variants={appear}
      initial="closed"
      animate="open"
      exit="closed"
      onDragStart={() => {
        dragged.current = true;
        onDragStart();
      }}
      onDragEnd={() => {
        onDragEnd();
        setTimeout(() => (dragged.current = false), 0);
      }}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        e.stopPropagation();
        e.preventDefault();
      }}
      onKeyDown={onKeyDown}
    >
      <SidebarProject project={project} onRowPointerDown={onRowPointerDown} {...rest} />
    </Reorder.Item>
  );
}
