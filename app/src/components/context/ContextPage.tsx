import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CONTEXT_SETTINGS } from '../../context/changes';
import { positionAfter } from '../../context/positions';
import { renderContext, sectionLines, updatesSince, type ContextScope } from '../../context/render';
import type { ContextEvidence, ContextHistoryEntry, ContextStore } from '../../context/types';
import type { ContextDoc } from '../../context/useContextDoc';
import { EyeToolGlyph, FilterToolGlyph, SlidersToolGlyph } from '../rules/glyphs';
import { RulesActions } from '../rules/RulesActions';
import { RulesScreen } from '../rules/RulesScreen';
import { AgentViewDialog, ContextSettingsDialog } from './ContextDialogs';
import { ContextLinesView } from './ContextLinesView';
import { ContextHistoryPanel, ContextSuggestions, NeverMentionPanel } from './ContextPanels';
import './ContextPage.css';

/** A project, as the context page needs it: for the filter, tags, and what its chats read. */
export type ContextPageProject = { id: string; name: string; parentId: string | null; useAccountMemory: boolean };

export type ContextPageProps = {
  doc: ContextDoc;
  /** For the history and backups, which the page loads itself. */
  store: ContextStore;
  projects: readonly ContextPageProject[];
  /** Lines were deleted: a note, with Undo. */
  onRemoved: (message: string, undo: () => void) => void;
  /** Something was done that deserves a note ("Backup restored"). */
  onNotice: (message: string) => void;
  describeEvidence: (e: ContextEvidence) => string;
  onOpenEvidence: (e: ContextEvidence) => void;
};

const TABS = [
  { id: 'context', label: 'Context' },
  { id: 'never', label: 'Never mention' },
  { id: 'history', label: 'History' },
];

/**
 * The Context page: what every chat knows about the person (A-009), laid
 * out like Projects and Rules. Its tabs: the context itself, under its
 * fixed sections (with what chats suggest changing in the person's own
 * lines first); Never mention; and History. The filter shows every line,
 * the general ones, or one project's; the eye shows the context as a chat
 * reads it; the sliders open how long history and backups are kept. What
 * chats added since the last visit has a dot until the person leaves.
 */
export function ContextPage({ doc, store, projects, onRemoved, onNotice, describeEvidence, onOpenEvidence }: ContextPageProps) {
  const { snapshot } = doc;
  const [tab, setTab] = useState('context');
  const [filter, setFilter] = useState<string>('all');
  const [dialog, setDialog] = useState<'agent' | 'settings' | null>(null);

  // When the person last looked, as it was when they came: the dots stay while they're here.
  const [seenAt, setSeenAt] = useState<string | null | undefined>(snapshot ? snapshot.seenAt : undefined);
  if (seenAt === undefined && snapshot) setSeenAt(snapshot.seenAt);
  const leave = useRef({ doc, updates: 0 });
  leave.current = { doc, updates: updatesSince(snapshot) };
  useEffect(
    () => () => {
      if (leave.current.updates > 0) leave.current.doc.markSeen();
    },
    [],
  );

  const scope: ContextScope = filter === 'all' ? { kind: 'all' } : filter === 'general' ? { kind: 'general' } : { kind: 'project', id: filter };
  const project = scope.kind === 'project' ? projects.find((p) => p.id === scope.id) : undefined;
  const withLines = useMemo(() => new Set((snapshot?.lines ?? []).map((l) => l.projectId)), [snapshot]);
  const filterOptions = [
    { id: 'all', label: 'Everything' },
    { id: 'general', label: 'General' },
    ...projects.filter((p) => withLines.has(p.id) || p.id === filter).map((p) => ({ id: p.id, label: p.name })),
  ];

  const rendered = useMemo(() => {
    if (!snapshot || dialog !== 'agent') return '';
    if (!project) return renderContext(snapshot);
    return renderContext(snapshot, { projectIds: [project.id, ...(project.parentId ? [project.parentId] : [])], accountMemory: project.useAccountMemory });
  }, [snapshot, dialog, project]);

  const putBack = (e: ContextHistoryEntry) => {
    if (!e.before || !e.section || e.section === 'user_input') return;
    const last = sectionLines(snapshot, e.section, { kind: 'general' }).at(-1)?.position ?? null;
    doc.addLine(e.section, e.before, positionAfter(last), null);
    onNotice('Put back');
  };

  const lines = snapshot?.lines ?? [];
  const inScope = (lineId: string) => {
    const l = lines.find((x) => x.id === lineId);
    return !!l && (scope.kind === 'all' || (scope.kind === 'general' ? l.projectId === null : l.projectId === scope.id));
  };

  return (
    <RulesScreen
      heading="Context"
      tabs={TABS}
      value={tab}
      onChange={setTab}
      actions={
        <RulesActions
          menus={
            tab === 'context'
              ? [
                  {
                    id: 'filter',
                    label: 'Show lines about',
                    icon: <FilterToolGlyph />,
                    active: filter !== 'all',
                    width: 200,
                    groups: [{ id: 'scope', title: 'Show', value: filter, onChange: setFilter, options: filterOptions }],
                  },
                ]
              : []
          }
          buttons={[
            { id: 'agent', label: 'As agents see it', icon: <EyeToolGlyph />, onClick: () => setDialog('agent') },
            { id: 'settings', label: 'History and backups', icon: <SlidersToolGlyph />, onClick: () => setDialog('settings') },
          ]}
        />
      }
    >
      {doc.status === 'failed' && !snapshot ? (
        <p className="sd-rules__note" role="alert">
          Couldn’t load your context: {doc.error}
        </p>
      ) : !snapshot ? null : tab === 'context' ? (
        <>
          <p className="sd-ctx-intro">
            What every chat knows about you. Chats add to it as you talk, and you can change anything: type straight into it. Lines marked <span className="sd-ctx-line__tag sd-ctx-line__tag--inferred">Inferred</span> are guesses until you confirm them.
          </p>
          {doc.error && (
            <p className="sd-ctx-over" role="alert">
              A change wasn’t kept: {doc.error}
            </p>
          )}
          <ContextSuggestions
            suggestions={snapshot.suggestions.filter((s) => inScope(s.lineId))}
            lines={lines}
            onAccept={doc.acceptSuggestion}
            onDismiss={doc.dismissSuggestion}
          />
          <ContextLinesView
            key={filter}
            doc={doc}
            scope={scope}
            seenAt={seenAt ?? null}
            projects={projects}
            onRemoved={onRemoved}
            describeEvidence={describeEvidence}
            onOpenEvidence={onOpenEvidence}
          />
        </>
      ) : tab === 'never' ? (
        <NeverMentionPanel
          entries={snapshot.neverMention}
          onAdd={(text) => {
            doc.addNeverMention(text);
            onNotice(`Chats won’t mention “${text}”`);
          }}
          onRemove={doc.removeNeverMention}
        />
      ) : (
        <ContextHistoryPanel store={store} version={snapshot} on={snapshot.settings.history.on} lineIds={new Set(lines.map((l) => l.id))} onPutBack={putBack} onSettings={() => setDialog('settings')} />
      )}

      <AgentViewDialog
        open={dialog === 'agent'}
        onClose={() => setDialog(null)}
        markdown={rendered}
        scopeNote={
          project
            ? `What a chat in “${project.name}” reads${project.useAccountMemory ? ': your general context, and this project’s lines.' : ': only this project’s lines (it doesn’t use account memory).'}`
            : 'What a chat outside projects reads. A chat in a project also reads that project’s lines.'
        }
      />
      <ContextSettingsDialog
        open={dialog === 'settings'}
        onClose={() => setDialog(null)}
        settings={snapshot?.settings ?? DEFAULT_CONTEXT_SETTINGS}
        onChange={doc.setSettings}
        store={store}
        onRestore={(b) => {
          void doc.restore(b.id).then(() => onNotice('Backup restored. What was there is backed up too'));
          setDialog(null);
        }}
      />
    </RulesScreen>
  );
}
