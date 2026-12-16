import type { ReactNode } from 'react';
import { Switch } from '../switch/Switch';
import { HintButton } from '../tooltip/HintButton';
import { IntegrationGlyph, PermissionGlyph, PlayGlyph, ProjectGlyph, TickGlyph, TrashGlyph, WarningGlyph } from './glyphs';
import type { RuleDetailData, RunRowData } from './types';
import './buttons.css';
import './RuleDetail.css';

/** The parts of a rule the side column opens the editor at. */
export type RuleEditSection = 'instructions' | 'repeats' | 'permissions';

export type RuleDetailProps = {
  /** The top bar (RuleTopBar). */
  top: ReactNode;
  rule: RuleDetailData;
  /** Its runs, newest first. */
  runs: readonly RunRowData[];
  runsLoading?: boolean;
  /** There are older runs to show. */
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  /** Why the runs, or the last thing tried, failed. */
  error?: string | null;
  /** A run is going: "Run now" waits. */
  running?: boolean;
  onRunNow: () => void;
  /** Starts a rule waiting for its YES, once its preview was shown. */
  onStart?: () => void;
  /** "Change it" on the preview; else the editor opens at its instructions. */
  onChangeWaiting?: () => void;
  /** The switch: on (active) or off (paused). */
  onToggle: (active: boolean) => void;
  onEdit: (section: RuleEditSection) => void;
  onOpenProject: (id: string) => void;
  /** Opens a run: what it made, or, while it waits, what it asks. */
  onOpenRun: (id: string) => void;
  /** Takes an action off "Always allowed": it asks first again. */
  onRemoveAllowed: (id: string) => void;
};

/** Text with its web links as links; the rest as written. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} className="sd-rule-preview__link" href={part} target="_blank" rel="noreferrer noopener">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}

function RunRow({ run, onOpen }: { run: RunRowData; onOpen: (id: string) => void }) {
  return (
    <li className="sd-rule-run">
      <button type="button" className="sd-rule-run__button" onClick={() => onOpen(run.id)} title={run.at}>
        <span className="sd-rule-run__text">
          <span className="sd-rule-run__when">{run.when}</span>
          {run.line && <span className="sd-rule-run__line">{run.line}</span>}
        </span>
        {run.status === 'failed' ? (
          <span className="sd-rule-run__failed"><WarningGlyph />Failed</span>
        ) : run.status === 'unconfirmed' ? (
          <span className="sd-rule-run__waiting">Unconfirmed</span>
        ) : run.status === 'waiting' ? (
          <span className="sd-rule-run__waiting">Needs you</span>
        ) : run.status === 'running' ? (
          <span className="sd-rule-run__running">Running</span>
        ) : null}
        {run.isNew && (
          <>
            <span className="sd-rule-run__new" aria-hidden="true" />
            <span className="sd-visually-hidden">, new</span>
          </>
        )}
      </button>
    </li>
  );
}

/** A section of the side column; the editable ones open the editor at it. */
function Side({ title, extra, onEdit, children }: { title: ReactNode; extra?: ReactNode; onEdit?: () => void; children: ReactNode }) {
  const body = (
    <>
      <span className="sd-rule-side__title">{title}{extra}</span>
      {children}
    </>
  );
  return (
    <section className="sd-rule-side">
      {onEdit ? (
        <button type="button" className="sd-rule-side__block sd-rule-side__block--edit" onClick={onEdit}>
          {body}
        </button>
      ) : (
        <div className="sd-rule-side__block">{body}</div>
      )}
    </section>
  );
}

/**
 * A rule or scheduled task's own page: its name, "Run now" and its on/off
 * switch, when it runs next; the runs it has made at the left, and at the
 * right what it does (Instructions, Project, Repeats, Permissions) and the
 * actions it may take without asking. Instructions, Repeats and Permissions
 * open the editor; the project goes to its page.
 */
export function RuleDetail({
  top, rule, runs, runsLoading = false, hasMore = false, loadingMore = false, onLoadMore, error, running = false, onRunNow, onStart, onChangeWaiting, onToggle, onEdit, onOpenProject, onOpenRun, onRemoveAllowed,
}: RuleDetailProps) {
  return (
    <div className="sd-rule-page">
      {top}
      <div className="sd-rule-page__scroll sd-scroll">
        <article className="sd-rule-page__column">
          <header className="sd-rule-page__head">
            <div className="sd-rule-page__heading">
              <h1 className="sd-rule-page__title">{rule.title}</h1>
              <p className="sd-rule-page__next">{rule.next}</p>
            </div>
            <div className="sd-rule-page__controls">
              <button
                type="button"
                className="sd-rule-btn sd-rule-btn--strong"
                onClick={onRunNow}
                disabled={running || !rule.canRun}
                title={rule.canRun ? undefined : rule.preview ? 'It runs once you’ve started it.' : undefined}
              >
                <PlayGlyph />
                {running ? 'Running…' : 'Run now'}
              </button>
              <Switch
                className="sd-rule-page__switch"
                checked={rule.active}
                disabled={!rule.canToggle}
                onChange={onToggle}
                label={rule.status}
              />
            </div>
          </header>
          {error && <p className="sd-rule-page__error" role="alert">{error}</p>}
          {rule.preview && (
            <section className="sd-rule-preview" aria-labelledby="sd-rule-preview">
              <h2 id="sd-rule-preview" className="sd-rule-preview__title">Before it starts</h2>
              <p className="sd-rule-preview__lead">This is what it would send you now. It starts once you’ve seen it.</p>
              <p className="sd-rule-preview__text"><Linked text={rule.preview} /></p>
              <div className="sd-rule-preview__actions">
                <button type="button" className="sd-rule-btn sd-rule-btn--strong" onClick={onStart} disabled={!onStart}>Start it</button>
                <button type="button" className="sd-rule-btn" onClick={onChangeWaiting ?? (() => onEdit('instructions'))}>
                  Change it
                </button>
              </div>
            </section>
          )}
          <div className="sd-rule-page__body">
            <section className="sd-rule-history" aria-labelledby="sd-rule-history">
              <h2 id="sd-rule-history" className="sd-rule-history__title">History</h2>
              {runs.length > 0 ? (
                <ul className="sd-rule-history__list">
                  {runs.map((run) => (
                    <RunRow key={run.id} run={run} onOpen={onOpenRun} />
                  ))}
                </ul>
              ) : runsLoading ? null : (
                <p className="sd-rule-history__empty">It hasn’t run yet. Each run shows here, with what it did.</p>
              )}
              {hasMore && (
                <button type="button" className="sd-rule-history__more" onClick={onLoadMore} disabled={loadingMore}>
                  {loadingMore ? 'Loading…' : 'Show older runs'}
                </button>
              )}
            </section>
            <aside className="sd-rule-sides" aria-label="About this rule">
              <Side title="Instructions" onEdit={() => onEdit('instructions')}>
                <span className="sd-rule-side__text sd-rule-side__text--clamp">{rule.text || 'None yet.'}</span>
              </Side>
              {rule.project && (
                <section className="sd-rule-side">
                  <span className="sd-rule-side__title sd-rule-side__title--static">Project</span>
                  <button type="button" className="sd-rule-side__item" onClick={() => onOpenProject(rule.project!.id)}>
                    <span className="sd-rule-side__tile"><ProjectGlyph /></span>
                    <span className="sd-rule-side__name">{rule.project.name}</span>
                  </button>
                </section>
              )}
              <Side title="Repeats" onEdit={() => onEdit('repeats')}>
                <span className="sd-rule-side__text">{rule.repeats}</span>
              </Side>
              <Side title="Permissions" onEdit={() => onEdit('permissions')}>
                <span className="sd-rule-side__row">
                  <span className="sd-rule-side__tile"><PermissionGlyph mode={rule.permission.id} /></span>
                  <span className="sd-rule-side__pair">
                    <span className="sd-rule-side__name">{rule.permission.name}</span>
                    {rule.permission.description && <span className="sd-rule-side__text">{rule.permission.description}</span>}
                  </span>
                </span>
              </Side>
              <section className="sd-rule-side">
                <span className="sd-rule-side__title sd-rule-side__title--static">
                  Always allowed
                  <span className="sd-rule-side__tick"><TickGlyph /></span>
                </span>
                {rule.allowed.length > 0 ? (
                  <ul className="sd-rule-allowed">
                    {rule.allowed.map((a) => (
                      <li key={a.id} className="sd-rule-allowed__row">
                        <span className="sd-rule-allowed__icon"><IntegrationGlyph id={a.integrationId} /></span>
                        <span className="sd-rule-allowed__name">{a.integration}</span>
                        <span className="sd-rule-allowed__action">{a.action}</span>
                        <HintButton
                          label="Ask first again"
                          placement="above"
                          className="sd-rule-allowed__remove"
                          onClick={() => onRemoveAllowed(a.id)}
                        >
                          <TrashGlyph />
                        </HintButton>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="sd-rule-side__text">Nothing yet. When it asks and you choose “Always allow”, the action shows here.</p>
                )}
              </section>
            </aside>
          </div>
        </article>
      </div>
    </div>
  );
}
