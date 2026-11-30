import { Fragment, useRef, useState } from 'react';
import { Menu, MenuDivider, MenuHeading, MenuItem, MenuOption, MenuSubmenu } from '../menu/Menu';
import { ChevronDownGlyph, FolderPlusGlyph, MenuPlusGlyph } from '../menu/glyphs';
import { ProjectsIcon, SearchIcon } from '../icons';
import { FilterGlyph } from '../sidebar/icons';
import { OptionTrigger } from './PromptOptions';
import { PromptIconButton } from './PromptIconButton';
import './pickers.css';

/* ---------- Project ---------- */

export type ProjectChoice = { id: string; name: string };
/** A titled group in the project menu, e.g. "Pinned". */
export type ProjectGroup = { title: string; projects: ProjectChoice[] };

export type ProjectPickerProps = {
  /** The same projects as the sidebar, grouped as it groups them. */
  groups: ProjectGroup[];
  value: string | null;
  onChange: (id: string) => void;
  onNewProject?: () => void;
  onAddFolder?: () => void;
  onFilter?: () => void;
  /** Shown when no project is chosen. */
  placeholder?: string;
};

/** "Project ⌄": a searchable list of projects, plus "New project" and "Add folder". */
export function ProjectPicker({
  groups, value, onChange, onNewProject, onAddFolder, onFilter, placeholder = 'Project',
}: ProjectPickerProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = groups.flatMap((g) => g.projects).find((p) => p.id === value);
  const q = query.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, projects: g.projects.filter((p) => p.name.toLowerCase().includes(q)) }))
    .filter((g) => g.projects.length > 0);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <OptionTrigger
        ref={ref}
        open={open}
        onToggle={() => (open ? close() : setOpen(true))}
        label={selected ? `Project: ${selected.name}` : 'Choose a project'}
      >
        <span className="sd-option-trigger__label">{selected?.name ?? placeholder}</span>
        <span className="sd-option-trigger__chevron"><ChevronDownGlyph /></span>
      </OptionTrigger>
      <Menu
        anchorRef={ref}
        open={open}
        onClose={close}
        placement="bottom-start"
        role="dialog"
        aria-label="Choose a project"
        width={223}
        className="sd-project-menu"
        initialFocus=".sd-project-menu__input"
      >
        <div className="sd-project-menu__search">
          <span className="sd-project-menu__search-icon"><SearchIcon size={15.2} /></span>
          <input
            className="sd-project-menu__input"
            data-menu-item=""
            type="text"
            value={query}
            placeholder="Search projects"
            aria-label="Search projects"
            onChange={(e) => setQuery(e.target.value)}
          />
          {onFilter && (
            <PromptIconButton label="Filter projects" icon={<FilterGlyph />} onClick={onFilter} className="sd-project-menu__filter" />
          )}
        </div>
        <MenuDivider />
        <div className="sd-project-menu__list sd-scroll" role="menu" aria-label="Projects">
          {shown.map((g) => (
            <Fragment key={g.title}>
              <MenuHeading>{g.title}</MenuHeading>
              {g.projects.map((p) => (
                <MenuOption
                  key={p.id}
                  icon={<ProjectsIcon size={15.2} />}
                  title={p.name}
                  checked={p.id === value}
                  onSelect={() => onChange(p.id)}
                />
              ))}
            </Fragment>
          ))}
          {shown.length === 0 && <p className="sd-menu__empty">No projects match “{query.trim()}”</p>}
        </div>
        {(onNewProject || onAddFolder) && (
          <>
            <MenuDivider />
            <div role="menu" aria-label="Project actions">
              {onNewProject && <MenuItem icon={<MenuPlusGlyph />} label="New project" onSelect={onNewProject} />}
              {onAddFolder && <MenuItem icon={<FolderPlusGlyph />} label="Add folder" onSelect={onAddFolder} />}
            </div>
          </>
        )}
      </Menu>
    </>
  );
}

/* ---------- Model and effort ---------- */

export type ModelChoice = { id: string; name: string; description?: string };
export type EffortChoice = { id: string; label: string };

export type ModelPickerProps = {
  models: ModelChoice[];
  /** Listed under "More models". */
  moreModels?: ModelChoice[];
  value: string;
  onChange: (id: string) => void;
  /** Effort levels; leave out to hide "Effort". */
  efforts?: EffortChoice[];
  effort?: string;
  onEffortChange?: (id: string) => void;
};

/** "Haiku 5.5 Low": the model, with its effort muted after it. */
export function ModelPicker({ models, moreModels = [], value, onChange, efforts, effort, onEffortChange }: ModelPickerProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const model = [...models, ...moreModels].find((m) => m.id === value);
  const effortLabel = efforts?.find((e) => e.id === effort)?.label;

  return (
    <>
      <OptionTrigger
        ref={ref}
        open={open}
        onToggle={() => setOpen(!open)}
        label={`Model: ${model?.name ?? 'none'}${effortLabel ? `, ${effortLabel} effort` : ''}`}
        className="sd-model-trigger"
      >
        <span>{model?.name ?? 'Model'}</span>
        {effortLabel && <span className="sd-option-trigger__muted">{effortLabel}</span>}
      </OptionTrigger>
      <Menu
        anchorRef={ref}
        open={open}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        aria-label="Model"
        width={253}
        initialFocus='[aria-checked="true"]'
      >
        {models.map((m) => (
          <MenuOption key={m.id} title={m.name} description={m.description} checked={m.id === value} onSelect={() => onChange(m.id)} />
        ))}
        {efforts && efforts.length > 0 && (
          <>
            <MenuDivider />
            <MenuSubmenu id="effort" label="Effort" value={effortLabel} width={152}>
              {efforts.map((e) => (
                <MenuOption key={e.id} title={e.label} checked={e.id === effort} onSelect={() => onEffortChange?.(e.id)} />
              ))}
            </MenuSubmenu>
          </>
        )}
        {moreModels.length > 0 && (
          <>
            <MenuDivider />
            <MenuSubmenu id="more" label="More models" width={220}>
              {moreModels.map((m) => (
                <MenuOption key={m.id} title={m.name} description={m.description} checked={m.id === value} onSelect={() => onChange(m.id)} />
              ))}
            </MenuSubmenu>
          </>
        )}
      </Menu>
    </>
  );
}

/* ---------- Permission mode ---------- */

export type PermissionModeChoice = { id: string; name: string; description?: string };

export type PermissionPickerProps = {
  modes: PermissionModeChoice[];
  value: string;
  onChange: (id: string) => void;
  heading?: string;
};

/** "Auto": how much the agent may do without asking. */
export function PermissionPicker({ modes, value, onChange, heading = 'Permission mode' }: PermissionPickerProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const mode = modes.find((m) => m.id === value);

  return (
    <>
      <OptionTrigger ref={ref} open={open} onToggle={() => setOpen(!open)} label={`${heading}: ${mode?.name ?? 'none'}`}>
        <span>{mode?.name ?? heading}</span>
      </OptionTrigger>
      <Menu
        anchorRef={ref}
        open={open}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        aria-label={heading}
        width={245}
        initialFocus='[aria-checked="true"]'
      >
        <MenuHeading>{heading}</MenuHeading>
        {modes.map((m) => (
          <MenuOption key={m.id} title={m.name} description={m.description} checked={m.id === value} onSelect={() => onChange(m.id)} />
        ))}
      </Menu>
    </>
  );
}
