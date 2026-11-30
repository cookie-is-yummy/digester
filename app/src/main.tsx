import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LayoutGroup, MotionConfig } from 'motion/react';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './playground.css';
import { SidebarButton } from './components/sidebar/SidebarButton';
import {
  BoardsIcon, HistoryIcon, NewIcon, PluginsIcon, ProjectsIcon, RulesIcon, SearchIcon, TrackerIcon,
  type AnimatedIcon,
} from './components/icons';

const NAV: { id: string; label: string; icon: AnimatedIcon; action?: string }[] = [
  { id: 'new', label: 'New', icon: NewIcon },
  { id: 'search', label: 'Search', icon: SearchIcon },
  { id: 'projects', label: 'Projects', icon: ProjectsIcon },
  { id: 'boards', label: 'Boards', icon: BoardsIcon },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'tracker', label: 'Tracker', icon: TrackerIcon },
  { id: 'rules', label: 'Rules', icon: RulesIcon, action: 'New rule' },
  { id: 'plugins', label: 'Plugins', icon: PluginsIcon },
];

/** Component playground. Not the app shell; just somewhere to see the parts. */
function Playground() {
  const [active, setActive] = useState<string | null>(null);
  const [log, setLog] = useState('Hover a row to see its icon animate. Click to select it.');

  return (
    <div className="pg">
      <aside className="pg__sidebar">
        <LayoutGroup id="playground-sidebar">
          <nav className="pg__nav" aria-label="Main">
            {NAV.map((item) => (
              <SidebarButton
                key={item.id}
                icon={item.icon}
                label={item.label}
                active={active === item.id}
                onSelect={() => setActive(item.id)}
                action={
                  item.action
                    ? { label: item.action, onClick: () => setLog(`"${item.action}" clicked.`) }
                    : undefined
                }
              />
            ))}
          </nav>
        </LayoutGroup>
      </aside>
      <main className="pg__main">
        <h1>SidebarButton</h1>
        <p>{log}</p>
        <p className="pg__hint">
          Selected: <strong>{active ?? 'none'}</strong>. Rules shows the optional trailing “+”.
          Tab through the rows to check keyboard focus.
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
