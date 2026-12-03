import { useCallback, useMemo, useRef, useState } from 'react';
import { PROJECT_CAP, SECTION_CAP } from '../../context/changes';
import { isUpdate, lastDay, sectionLines, type ContextScope } from '../../context/render';
import { CONTEXT_SECTIONS } from '../../context/sections';
import type { ContextEvidence, ContextLine, LineSectionKey } from '../../context/types';
import type { ContextDoc } from '../../context/useContextDoc';
import { Menu, MenuDivider, MenuItem, MenuOption, MenuSubmenu } from '../menu/Menu';
import { ContextLineEditor, type ContextLineEditorHandle, type LineMeta } from './editor/ContextLineEditor';
import { MarkdownEditor } from './editor/MarkdownEditor';
import type { LineDiff } from './editor/lineDiff';
import { DeleteLineDialog } from './DeleteLineDialog';
import './ContextPage.css';

export type ContextProjectRef = { id: string; name: string };

export type ContextLinesViewProps = {
  doc: ContextDoc;
  /** Which lines show: all, the general ones, or one project's (its Memory tab). */
  scope: ContextScope;
  /** When the person last looked, as it was when the page opened: newer AI lines show a dot. */
  seenAt: string | null;
  /** The projects a line can be about ("Move to project"), and whose names tag lines under All. */
  projects: readonly ContextProjectRef[];
  /** Lines were deleted: say so, with a way to put them back. */
  onRemoved: (message: string, undo: () => void) => void;
  /** What a piece of evidence is called ("Chat: Trip ideas"), and opening it. */
  describeEvidence: (e: ContextEvidence) => string;
  onOpenEvidence: (e: ContextEvidence) => void;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "From 2 chats and a scroll session", for a line's tooltip. */
function sourceTitle(line: ContextLine): string | undefined {
  if (line.author === 'person' && !line.replaces) return 'You wrote this';
  const count = (kind: ContextEvidence['kind']) => line.evidence.filter((e) => e.kind === kind).length;
  const parts = [
    count('chat') && plural(count('chat'), 'chat'),
    count('session') && plural(count('session'), 'scroll session'),
    count('item') && plural(count('item'), 'saved post'),
    count('integration') && plural(count('integration'), 'connected app'),
    count('feedback') && 'your feedback',
  ].filter(Boolean) as string[];
  const from = parts.length ? `From ${parts.join(', ')}` : undefined;
  if (line.author === 'person') return from ? `You confirmed this · ${from}` : 'You confirmed this';
  return from;
}

/**
 * The context's sections, as on the Context page and in a project's Memory
 * tab: each fixed heading with what belongs under it, then its lines in an
 * editor that formats Markdown as it's typed. A line's "…" confirms it,
 * moves it to a project, says why it's there, or deletes it (asking first,
 * with "Don't bring this back"). Lines deleted by typing can be put back
 * with the note that follows, or ⌘Z.
 */
export function ContextLinesView({ doc, scope, seenAt, projects, onRemoved, describeEvidence, onOpenEvidence }: ContextLinesViewProps) {
  const { snapshot } = doc;
  const [menu, setMenu] = useState<{ lineId: string } | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const [deleting, setDeleting] = useState<ContextLine | null>(null);
  const names = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  const meta = useCallback(
    (line: ContextLine): LineMeta => ({
      inferred: line.author === 'ai' && line.provenance === 'inferred',
      update: isUpdate(line, seenAt),
      project: scope.kind === 'all' && line.projectId ? names.get(line.projectId) ?? 'A project' : undefined,
      title: sourceTitle(line),
      until: lastDay(line) ?? undefined,
    }),
    [seenAt, scope.kind, names],
  );

  const save = useCallback(
    (diff: LineDiff) => {
      doc.change(diff.changes);
      if (diff.removed.length) {
        const removed = diff.removed;
        onRemoved(removed.length === 1 ? 'Line deleted' : `${removed.length} lines deleted`, () => doc.restoreLines(removed));
      }
    },
    [doc, onRemoved],
  );

  const onMore = useCallback((lineId: string, el: HTMLElement) => {
    anchor.current = el;
    el.setAttribute('aria-expanded', 'true');
    setMenu({ lineId });
  }, []);

  const closeMenu = () => {
    anchor.current?.setAttribute('aria-expanded', 'false');
    setMenu(null);
  };

  const line = menu ? snapshot?.lines.find((l) => l.id === menu.lineId) ?? null : null;
  const projectLines = scope.kind === 'project' ? (snapshot?.lines ?? []).filter((l) => l.projectId === scope.id) : [];
  const projectOver = scope.kind === 'project' && projectLines.filter((l) => l.author === 'person').length > PROJECT_CAP;

  return (
    <div className="sd-ctx-sections">
      {projectOver && (
        <p className="sd-ctx-over" role="status">
          Your lines for this project are past the {PROJECT_CAP} its chats read comfortably. Merging a few keeps answers sharp.
        </p>
      )}
      {CONTEXT_SECTIONS.map((s) => {
        if (s.key === 'user_input') {
          if (scope.kind === 'project') return null;
          return (
            <section key={s.key} className="sd-ctx-section" aria-labelledby={`sd-ctx-h-${s.key}`}>
              <header className="sd-ctx-section__head">
                <h2 id={`sd-ctx-h-${s.key}`} className="sd-ctx-section__heading">
                  {s.heading}
                </h2>
                <p className="sd-ctx-section__hint">{s.hint}</p>
              </header>
              <MarkdownEditor value={snapshot?.userInput.markdown ?? ''} placeholder={s.placeholder} label={s.heading} onSave={doc.setUserInput} />
            </section>
          );
        }
        const key = s.key as LineSectionKey;
        return (
          <LineSection
            key={`${key}|${scope.kind === 'project' ? scope.id : scope.kind}`}
            section={key}
            heading={s.heading}
            hint={s.hint}
            placeholder={s.placeholder}
            lines={sectionLines(snapshot, key, scope)}
            projectId={scope.kind === 'project' ? scope.id : null}
            over={scope.kind !== 'project' && sectionLines(snapshot, key, { kind: 'general' }).filter((l) => l.author === 'person').length > SECTION_CAP}
            meta={meta}
            onSave={save}
            onMore={onMore}
          />
        );
      })}

      <Menu open={!!line} onClose={closeMenu} anchorRef={anchor} placement="bottom-end" width={210} aria-label="Line">
        {line && (
          <>
            {line.author === 'ai' && line.provenance === 'inferred' && (
              <MenuItem label="Confirm" description="It’s right: keep it as yours" onSelect={() => doc.confirmLine(line.id)} />
            )}
            <MenuSubmenu id="project" label="Move to project" value={line.projectId ? names.get(line.projectId) : 'General'} width={200}>
              <MenuOption title="General" description="Every chat reads it" checked={line.projectId === null} onSelect={() => doc.setLineProject(line.id, null)} />
              {projects.map((p) => (
                <MenuOption key={p.id} title={p.name} checked={line.projectId === p.id} onSelect={() => doc.setLineProject(line.id, p.id)} />
              ))}
            </MenuSubmenu>
            {line.evidence.length > 0 && (
              <MenuSubmenu id="why" label="Why it’s here" width={230}>
                {line.evidence.map((e, k) => (
                  <MenuItem key={k} label={describeEvidence(e)} onSelect={() => onOpenEvidence(e)} />
                ))}
              </MenuSubmenu>
            )}
            <MenuDivider />
            <MenuItem label="Delete…" danger onSelect={() => setDeleting(line)} />
          </>
        )}
      </Menu>

      <DeleteLineDialog
        line={deleting}
        onClose={() => setDeleting(null)}
        onDelete={(neverMention) => {
          const gone = deleting;
          setDeleting(null);
          if (!gone) return;
          const entryId = doc.removeLines([gone.id], neverMention);
          onRemoved(neverMention ? 'Line deleted. It won’t be brought back' : 'Line deleted', () => doc.restoreLines([gone], entryId));
        }}
      />
    </div>
  );
}

type LineSectionProps = {
  section: LineSectionKey;
  heading: string;
  hint: string;
  placeholder: string;
  lines: ContextLine[];
  projectId: string | null;
  over: boolean;
  meta: (line: ContextLine) => LineMeta;
  onSave: (diff: LineDiff) => void;
  onMore: (lineId: string, anchor: HTMLElement) => void;
};

/** "+" beside a section's header. */
function AddGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M7 2.5v9M2.5 7h9" />
    </svg>
  );
}

/**
 * One fixed section: its heading (which can't be changed), what goes there,
 * and its lines. Pointing at the header shows a "+" that starts a new line
 * at the end.
 */
function LineSection({ section, heading, hint, placeholder, lines, projectId, over, meta, onSave, onMore }: LineSectionProps) {
  const editor = useRef<ContextLineEditorHandle>(null);
  // The same lines keep the same array, so the editor isn't told of a change that isn't one.
  const stable = useRef(lines);
  const same = stable.current.length === lines.length && stable.current.every((l, i) => l === lines[i]);
  if (!same) stable.current = lines;
  return (
    <section className="sd-ctx-section" aria-labelledby={`sd-ctx-h-${section}`}>
      <header className="sd-ctx-section__head sd-ctx-section__head--add">
        <div className="sd-ctx-section__titles">
          <h2 id={`sd-ctx-h-${section}`} className="sd-ctx-section__heading">
            {heading}
          </h2>
          <p className="sd-ctx-section__hint">{hint}</p>
        </div>
        <button type="button" className="sd-ctx-section__add" aria-label={`Add to ${heading}`} title={`Add to ${heading}`} onClick={() => editor.current?.addLine()}>
          <AddGlyph />
        </button>
      </header>
      <ContextLineEditor ref={editor} section={section} lines={stable.current} projectId={projectId} placeholder={placeholder} label={heading} meta={meta} onSave={onSave} onMore={onMore} />
      {over && (
        <p className="sd-ctx-over" role="status">
          Your own lines here are past the {SECTION_CAP} every chat reads comfortably. Merging a few keeps answers sharp.
        </p>
      )}
    </section>
  );
}
