import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ProjectsIcon } from '../icons';
import { Menu, MenuDivider, MenuItem } from '../menu/Menu';
import { MoreDotsGlyph } from '../plugins/glyphs';
import { HintButton } from '../tooltip/HintButton';
import { PinGlyph } from './glyphs';
import type { ProjectCardData } from './types';
import './ProjectCard.css';

export type ProjectCardProps = {
  project: ProjectCardData;
  onOpen: () => void;
  onPin: (pinned: boolean) => void;
  /** "Edit details": its name and description. */
  onEdit: () => void;
  /** "Archive" (true) or "Unarchive" (false). */
  onArchive: (archived: boolean) => void;
  onDelete: () => void;
};

/**
 * A project in the Projects page's grid, as in the design: a soft tile with
 * the project icon, its name and when it was last worked on. A pinned one
 * shows a dark pin at the right. Pointed at, the card fills a shade deeper,
 * the icon's lids lift, and "…" shows beside the pin, which
 * turns it on or off; an unpinned one shows the pin's outline there.
 * Pinning moves it to the front of the grid: it glides there, and the pin
 * fills in as a fade. "…" (Image 4): Pin or Unpin and Edit details, then
 * Archive and Delete (in red). An archived one has no pin, and "Unarchive".
 */
export function ProjectCard({ project, onOpen, onPin, onEdit, onArchive, onDelete }: ProjectCardProps) {
  const [menu, setMenu] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  return (
    <motion.li
      className="sd-project-card"
      data-pinned={(project.pinned && !project.archived) || undefined}
      data-open={menu || undefined}
      initial="rest"
      animate="rest"
      whileHover="hover"
      // Pinned or unpinned, it glides to its new place in the grid rather than jumping there.
      layout="position"
      transition={{ layout: { duration: 0.34, ease: [0.3, 0, 0.2, 1] } }}
    >
      <button type="button" className="sd-project-card__open" aria-label={`Open ${project.name}`} onClick={onOpen} />
      <span className="sd-project-card__tile" aria-hidden="true">
        <ProjectsIcon size={15.5} />
      </span>
      <span className="sd-project-card__text">
        <span className="sd-project-card__name">
          <span className="sd-project-card__label">{project.name}</span>
          {project.badge && <span className="sd-project-card__badge">{project.badge}</span>}
        </span>
        <time className="sd-project-card__date" dateTime={project.dateTime}>
          {project.date}
        </time>
      </span>
      <span className="sd-project-card__end">
        <button
          ref={more}
          type="button"
          className="sd-project-card__more"
          aria-label={`More for ${project.name}`}
          aria-haspopup="menu"
          aria-expanded={menu}
          data-open={menu || undefined}
          onClick={() => setMenu((m) => !m)}
        >
          <MoreDotsGlyph />
        </button>
        <Menu open={menu} onClose={() => setMenu(false)} anchorRef={more} placement="bottom-end" offset={6} width={150} aria-label={`${project.name} options`}>
          {!project.archived && <MenuItem label={project.pinned ? 'Unpin' : 'Pin'} onSelect={() => onPin(!project.pinned)} />}
          <MenuItem label="Edit details" onSelect={onEdit} />
          <MenuDivider />
          <MenuItem label={project.archived ? 'Unarchive' : 'Archive'} onSelect={() => onArchive(!project.archived)} />
          <MenuItem label="Delete" danger onSelect={onDelete} />
        </Menu>
        {!project.archived && (
          <HintButton
            label={project.pinned ? 'Unpin' : 'Pin'}
            className="sd-project-card__pin"
            aria-pressed={project.pinned}
            onClick={() => onPin(!project.pinned)}
          >
            <PinGlyph filled={project.pinned} />
          </HintButton>
        )}
      </span>
    </motion.li>
  );
}
