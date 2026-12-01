import type { ReactNode } from 'react';
import { PagePanel, PageTabs, type RulesTab } from '../rules/RulesScreen';
import { TemplateArt } from './glyphs';
import type { ProjectTemplateData } from './types';
import './ProjectsScreen.css';

export type ProjectsScreenProps = {
  heading?: string;
  /** At the right of the heading (or of the tabs): search, sort and "New project". */
  actions?: ReactNode;
  /** "Your projects" and "Archived", under the heading, with the actions at their right (Image 3). */
  tabs?: { list: readonly RulesTab[]; value: string; onChange: (id: string) => void };
  /** Ways to start a project, over the grid, with a line above them. */
  templates?: { intro: string; list: readonly ProjectTemplateData[]; onUse: (id: string) => void };
  /** The grid of projects, or a note. */
  children: ReactNode;
};

/**
 * The Projects page, as in the design: the serif heading; the tabs ("Your
 * projects", "Archived") with search, sort and "New project" at their
 * right; a row of templates to start from; then the projects, two to a
 * row. Changing tab fades the list across. The page scrolls as a whole.
 */
export function ProjectsScreen({ heading = 'Projects', actions, tabs, templates, children }: ProjectsScreenProps) {
  const content = (
    <>
      {templates && templates.list.length > 0 && (
        <section className="sd-projects__templates" aria-label="Start from a template">
          <p className="sd-projects__intro">{templates.intro}</p>
          <ul className="sd-projects__template-list">
            {templates.list.map((t) => (
              <li key={t.id}>
                <button type="button" className="sd-project-template" onClick={() => templates.onUse(t.id)}>
                  <span className="sd-project-template__text">
                    <span className="sd-project-template__title">{t.title}</span>
                    <span className="sd-project-template__description">{t.description}</span>
                  </span>
                  <span className="sd-project-template__art">
                    <TemplateArt art={t.art} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="sd-projects__body">{children}</div>
    </>
  );
  return (
    <div className="sd-projects sd-scroll">
      <div className="sd-projects__column">
        {tabs ? (
          <>
            <h1 className="sd-projects__heading">{heading}</h1>
            <div className="sd-rules__bar">
              <PageTabs id="sd-projects" label={heading} tabs={tabs.list} value={tabs.value} onChange={tabs.onChange} />
              {actions && <div className="sd-projects__actions">{actions}</div>}
            </div>
            <PagePanel id="sd-projects" value={tabs.value}>
              {content}
            </PagePanel>
          </>
        ) : (
          <>
            <div className="sd-projects__head">
              <h1 className="sd-projects__heading">{heading}</h1>
              {actions && <div className="sd-projects__actions">{actions}</div>}
            </div>
            {content}
          </>
        )}
      </div>
    </div>
  );
}

/** The projects, two to a row (one on a narrow window). */
export function ProjectGrid({ label = 'Projects', children }: { label?: string; children: ReactNode }) {
  return (
    <ul className="sd-project-grid" aria-label={label}>
      {children}
    </ul>
  );
}
