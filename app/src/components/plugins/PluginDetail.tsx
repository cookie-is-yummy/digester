import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { PluginConnection, type PluginConnectionProps } from './PluginConnection';
import { PluginFacts } from './PluginFacts';
import { PluginPermissions, type PluginPermissionsProps } from './PluginPermissions';
import type { AboutBlockData, PluginPageData } from './types';
import './PluginDetail.css';

export type PluginDetailTab = 'overview' | 'permissions';

export type PluginDetailProps = {
  page: PluginPageData;
  /** "Connection": what its card and steps do. */
  connection: Omit<PluginConnectionProps, 'plugin' | 'connection'>;
  /** The Permissions tab (an integration's actions). */
  permissions: Omit<PluginPermissionsProps, 'groups'>;
  onOpenCategory: (id: string) => void;
  /** Under a hairline: "Related plugins" (cards), if any. */
  related?: ReactNode;
  /** The tab it opens on. */
  initialTab?: PluginDetailTab;
};

function About({ blocks }: { blocks: readonly AboutBlockData[] }) {
  return (
    <div className="sd-plugin-about">
      {blocks.map((b, i) =>
        b.type === 'text' ? (
          <p key={i}>{b.text}</p>
        ) : (
          <ul key={i}>
            {b.items.map((item) => (
              <li key={item.text}>
                {item.lead && <strong>{item.lead}</strong>}
                {item.lead && ' — '}
                {item.text}
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

const TABS: { id: PluginDetailTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'permissions', label: 'Permissions' },
];

/**
 * A plugin's own page under its header: Overview (what it does, its
 * connection, the facts at the right, related plugins under a hairline)
 * and, for an integration with actions, Permissions. Social media has
 * only the overview, under a plain hairline.
 */
export function PluginDetail({ page, connection, permissions, onOpenCategory, related, initialTab = 'overview' }: PluginDetailProps) {
  const hasPermissions = page.actionGroups.length > 0;
  const [tab, setTab] = useState<PluginDetailTab>(hasPermissions ? initialTab : 'overview');
  const shown = hasPermissions ? tab : 'overview';
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    setTab(TABS[next].id);
    tabs.current[next]?.focus();
  };
  return (
    <div className="sd-plugin-detail">
      {hasPermissions ? (
        <div className="sd-plugin-tabs" role="tablist" aria-label={`${page.card.name}`}>
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`sd-plugin-tab-${t.id}`}
              aria-selected={shown === t.id}
              aria-controls={`sd-plugin-panel-${t.id}`}
              tabIndex={shown === t.id ? 0 : -1}
              className="sd-plugin-tabs__tab"
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : (
        <hr className="sd-plugin-detail__rule" />
      )}
      <div
        key={shown}
        className="sd-plugin-detail__panel"
        {...(hasPermissions ? { role: 'tabpanel', id: `sd-plugin-panel-${shown}`, 'aria-labelledby': `sd-plugin-tab-${shown}` } : {})}
      >
        {shown === 'overview' ? (
          <>
            <div className="sd-plugin-overview">
              <div className="sd-plugin-overview__main">
                <About blocks={page.about} />
                <section className="sd-plugin-overview__section" aria-labelledby="sd-plugin-connection">
                  <h2 id="sd-plugin-connection" className="sd-plugin-overview__title">Connection</h2>
                  <PluginConnection plugin={page.card} connection={page.connection} byExport={page.byExport} signIn={page.signIn} history={page.history} {...connection} />
                </section>
              </div>
              <aside className="sd-plugin-overview__side" aria-label={`About ${page.card.name}`}>
                <PluginFacts facts={page.facts} onOpenCategory={onOpenCategory} />
              </aside>
            </div>
            {related && <div className="sd-plugin-detail__related">{related}</div>}
          </>
        ) : (
          <PluginPermissions groups={page.actionGroups} {...permissions} />
        )}
      </div>
    </div>
  );
}
