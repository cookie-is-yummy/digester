import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './playground.css';
import { Sidebar } from './components/sidebar/Sidebar';
import { SidebarAccount } from './components/sidebar/SidebarAccount';
import { SidebarButton, modKey } from './components/sidebar/SidebarButton';
import { SidebarTopBar } from './components/sidebar/SidebarTopBar';
import { SidebarChatList } from './components/sidebar/SidebarChatList';
import { SidebarProject } from './components/sidebar/SidebarProject';
import { SidebarSection } from './components/sidebar/SidebarSection';
import { FilterGlyph } from './components/sidebar/icons';
import type { SidebarChatData, SidebarNavItemData, SidebarProjectData } from './components/sidebar/types';
import {
  BoardsIcon, HistoryIcon, NewIcon, PluginsIcon, ProjectsIcon, RulesIcon, SearchIcon, TrackerIcon,
} from './components/icons';

const NAV: SidebarNavItemData[] = [
  { id: 'new', label: 'New', icon: NewIcon, shortcutKey: 'N' },
  { id: 'search', label: 'Search', icon: SearchIcon, shortcutKey: 'K' },
  { id: 'projects', label: 'Projects', icon: ProjectsIcon, action: 'New project' },
  { id: 'boards', label: 'Boards', icon: BoardsIcon, action: 'New board' },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'tracker', label: 'Tracker', icon: TrackerIcon },
  { id: 'rules', label: 'Rules', icon: RulesIcon, action: 'New rule' },
  { id: 'plugins', label: 'Plugins', icon: PluginsIcon },
];

// Sample data for the playground only, as in the design. Adding a project or
// a chat is a new entry here.
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const PROJECTS: SidebarProjectData[] = [
  {
    id: 'life',
    name: 'Life + Productivity',
    expanded: false,
    chats: [{ id: 'c0', title: 'Morning routine ideas', updatedAt: daysAgo(1) }],
  },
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

// Recent chats, as in the design. Flags put a rule or board icon on the row.
const RECENTS: SidebarChatData[] = [
  { id: 'r1', title: 'Opportunities on LinkedIn', updatedAt: daysAgo(0), flags: ['rule'] },
  { id: 'r2', title: 'Videos to prepare for Linear Algebra midterm', updatedAt: daysAgo(1), flags: ['board'] },
  { id: 'r3', title: 'Easy Blender tutorials', updatedAt: daysAgo(3), flags: ['board'] },
  { id: 'r4', title: 'Physics problems', updatedAt: daysAgo(5) },
  { id: 'r5', title: 'Plugins for Digestr', updatedAt: daysAgo(8) },
  { id: 'r6', title: 'Identifying the best trends', updatedAt: daysAgo(12), flags: ['rule', 'board'] },
];

/** Component playground. Not the app shell; just somewhere to see the parts. */
function Playground() {
  // One selection and one open menu for the whole sidebar.
  const [active, setActive] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [log, setLog] = useState('Hover a row to see it respond. Click to select it.');
  const mod = modKey();

  // Playground stand-in for the app's shortcuts. Browsers keep ⌘N/Ctrl+N for
  // a new window, so only ⌘K works here; the desktop app can take both.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const item = NAV.find((n) => n.shortcutKey?.toLowerCase() === e.key.toLowerCase());
      if (!item) return;
      e.preventDefault();
      setActive(item.id);
      setLog(`${mod} ${item.shortcutKey} → ${item.label}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mod]);

  return (
    <div className="pg">
      <Sidebar
        top={
          <SidebarTopBar
            onToggleSidebar={() => setLog('Hide sidebar (comes with the app shell).')}
            onBack={() => setLog('Back')}
            canGoBack
            canGoForward={false}
          />
        }
        footer={
          <SidebarAccount
            name="Derrick"
            plan="Max"
            open={menuFor === 'account'}
            onOpen={() => {
              setMenuFor(menuFor === 'account' ? null : 'account');
              setLog('Account settings (the menu itself comes later).');
            }}
          />
        }
      >
        <nav className="pg__nav" aria-label="Main">
          {NAV.map((item) => (
            <SidebarButton
              key={item.id}
              icon={item.icon}
              label={item.label}
              active={active === item.id}
              onSelect={() => setActive(item.id)}
              shortcut={item.shortcutKey ? [mod, item.shortcutKey] : undefined}
              action={
                item.action
                  ? { label: item.action, onClick: () => setLog(`"${item.action}" clicked.`) }
                  : undefined
              }
            />
          ))}
        </nav>

        <SidebarSection title="Pinned">
          {PROJECTS.map((project) => (
            <SidebarProject
              key={project.id}
              project={project}
              activeId={active}
              onSelect={setActive}
              menuOpenId={menuFor}
              onMore={(id) => {
                setMenuFor(menuFor === id ? null : id);
                setLog(`Menu for ${id} (the menu itself comes later).`);
              }}
              onViewAll={(id) => setLog(`View all in ${id}`)}
            />
          ))}
        </SidebarSection>

        <SidebarSection
          title="Recents"
          action={{
            label: 'Filter chats',
            icon: <FilterGlyph />,
            open: menuFor === 'recents-filter',
            onClick: () => {
              setMenuFor(menuFor === 'recents-filter' ? null : 'recents-filter');
              setLog('Filter for Recents (the menu itself comes later).');
            },
          }}
        >
          <SidebarChatList
            aria-label="Recent chats"
            chats={RECENTS}
            activeId={active}
            onSelect={setActive}
            menuOpenId={menuFor}
            onMore={(id) => {
              setMenuFor(menuFor === id ? null : id);
              setLog(`Menu for ${id} (the menu itself comes later).`);
            }}
            onViewAll={() => setLog('View all chats')}
          />
        </SidebarSection>
      </Sidebar>
      <main className="pg__main">
        <h1>Sidebar parts</h1>
        <p>{log}</p>
        <p className="pg__hint">
          Selected: <strong>{active ?? 'none'}</strong>. Projects and chats show “…” on hover, which
          toggles a stand-in menu state. Projects, Boards and Rules have a “+”; New and Search show
          their shortcuts. Recents has a filter on hover; chats with a rule or board show its icon.
          Projects and chats come from the data in <code>main.tsx</code>.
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
