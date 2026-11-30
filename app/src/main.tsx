import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './playground.css';
import { SidebarButton, modKey } from './components/sidebar/SidebarButton';
import { SidebarChatItem } from './components/sidebar/SidebarChatItem';
import { SidebarSubList } from './components/sidebar/SidebarSubList';
import {
  BoardsIcon, HistoryIcon, NewIcon, PluginsIcon, ProjectsIcon, RulesIcon, SearchIcon, TrackerIcon,
  type AnimatedIcon,
} from './components/icons';

type NavItem = { id: string; label: string; icon: AnimatedIcon; action?: string; key?: string };

const NAV: NavItem[] = [
  { id: 'new', label: 'New', icon: NewIcon, key: 'N' },
  { id: 'search', label: 'Search', icon: SearchIcon, key: 'K' },
  { id: 'projects', label: 'Projects', icon: ProjectsIcon, action: 'New project' },
  { id: 'boards', label: 'Boards', icon: BoardsIcon, action: 'New board' },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'tracker', label: 'Tracker', icon: TrackerIcon },
  { id: 'rules', label: 'Rules', icon: RulesIcon },
  { id: 'plugins', label: 'Plugins', icon: PluginsIcon },
];

// Sample data for the playground only.
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const PROJECTS = [
  {
    id: 'work',
    name: 'Work',
    chats: [
      { id: 'c1', title: 'Advertisement project inspiration', updatedAt: daysAgo(2) },
      { id: 'c2', title: 'Instagram trends search', updatedAt: daysAgo(9) },
    ],
  },
  {
    id: 'art',
    name: 'Art + Creativity',
    chats: [
      { id: 'c3', title: 'Learning projects', updatedAt: daysAgo(4) },
      { id: 'c4', title: 'Finding inspiration for art', updatedAt: daysAgo(41) },
    ],
  },
];

/** Component playground. Not the app shell; just somewhere to see the parts. */
function Playground() {
  // One selection for the whole sidebar: nav items and chats alike.
  const [active, setActive] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [log, setLog] = useState('Hover a row to see it respond. Click to select it.');
  const mod = modKey();

  // Playground stand-in for the app's shortcuts. Browsers keep ⌘N/Ctrl+N for
  // a new window, so only ⌘K works here; the desktop app can take both.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const item = NAV.find((n) => n.key?.toLowerCase() === e.key.toLowerCase());
      if (!item) return;
      e.preventDefault();
      setActive(item.id);
      setLog(`${mod} ${item.key} → ${item.label}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mod]);

  return (
    <div className="pg">
      <aside className="pg__sidebar" data-sd-sidebar>
        <nav className="pg__nav" aria-label="Main">
          {NAV.map((item) => (
            <SidebarButton
              key={item.id}
              icon={item.icon}
              label={item.label}
              active={active === item.id}
              onSelect={() => setActive(item.id)}
              shortcut={item.key ? [mod, item.key] : undefined}
              action={
                item.action
                  ? { label: item.action, onClick: () => setLog(`"${item.action}" clicked.`) }
                  : undefined
              }
            />
          ))}
        </nav>

        <div className="pg__section-label">Pinned</div>
        {PROJECTS.map((project) => (
          <div key={project.id}>
            {/* Stand-in for the project row, which is the next component. */}
            <SidebarButton
              icon={ProjectsIcon}
              label={project.name}
              active={active === project.id}
              onSelect={() => setActive(project.id)}
            />
            <SidebarSubList aria-label={`${project.name} chats`} onViewAll={() => setLog(`View all in ${project.name}`)}>
              {project.chats.map((chat) => (
                <SidebarChatItem
                  key={chat.id}
                  title={chat.title}
                  updatedAt={chat.updatedAt}
                  active={active === chat.id}
                  onSelect={() => setActive(chat.id)}
                  menuOpen={menuFor === chat.id}
                  onMore={() => {
                    setMenuFor(menuFor === chat.id ? null : chat.id);
                    setLog(`Menu for "${chat.title}" (the menu itself comes later).`);
                  }}
                />
              ))}
            </SidebarSubList>
          </div>
        ))}
      </aside>
      <main className="pg__main">
        <h1>Sidebar parts</h1>
        <p>{log}</p>
        <p className="pg__hint">
          Selected: <strong>{active ?? 'none'}</strong>. Hover a chat for its card; “…” toggles a
          stand-in menu state. Projects and Boards have a “+”; New and Search show their shortcuts.
        </p>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <Playground />
    </MotionConfig>
  </StrictMode>,
);
