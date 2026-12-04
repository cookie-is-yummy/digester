import { useMemo, useState } from 'react';
import { Dialog } from '../dialog/Dialog';
import { DialogCloseGlyph } from '../rules/glyphs';
import { BackGlyph, ChevronGlyph, DocumentGlyph, FolderGlyph, InfoGlyph, SearchGlyph, TextGlyph } from './glyphs';
import { CONTEXT_TEXT_READ } from '../../workspace/context';
import type { ContextEntryData } from './types';
import '../rules/buttons.css';
import './fields.css';
import './ProjectDialogs.css';

export type ContextDialogProps = {
  open: boolean;
  onClose: () => void;
  entries: readonly ContextEntryData[];
  /** "17 files". */
  filesLabel: string;
  /** How full the project's context is, 0 to 1. */
  used: number;
  /** Its "Add": the ways to add open from it. Items added go in the folder shown, if one is. */
  onAdd: (anchor: HTMLButtonElement, folderId: string | null) => void;
  /** Whether the ways to add are open from it now. */
  adding?: boolean;
  /** Takes these out (a folder with everything in it). */
  onRemove: (ids: string[]) => void;
};

/**
 * "Context" (Image 3): what a project's chats are given, a folder at a time,
 * as a table (Name, Size, Details). A folder opens into its items; a text
 * that's kept opens to be read. The magnifier finds by name anywhere in it;
 * "Select" picks items to remove. At its foot, how full it is.
 */
export function ContextDialog({ open, onClose, entries, filesLabel, used, onAdd, adding = false, onRemove }: ContextDialogProps) {
  const [folderId, setFolderId] = useState<string | null>(null);
  const [readingId, setReadingId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFolderId(null);
      setReadingId(null);
      setSearching(false);
      setQuery('');
      setSelecting(false);
      setSelected(new Set());
      setConfirming(false);
    }
  }

  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  // A folder or text that's gone (removed here or elsewhere): back to the top.
  const folder = folderId ? byId.get(folderId) ?? null : null;
  const reading = readingId ? byId.get(readingId) ?? null : null;
  const path: ContextEntryData[] = [];
  for (let f = folder; f; f = f.parentId ? byId.get(f.parentId) ?? null : null) path.unshift(f);

  const needle = query.trim().toLowerCase();
  const rows = needle
    ? entries.filter((e) => e.name.toLowerCase().includes(needle))
    : entries.filter((e) => e.parentId === (folder?.id ?? null));

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const live = [...selected].filter((id) => byId.has(id));

  const title = reading ? (
    <span className="sd-context__crumbs">
      <button type="button" className="sd-context__back" aria-label="Back to the list" onClick={() => setReadingId(null)}>
        <BackGlyph />
      </button>
      <span className="sd-context__crumb-here">{reading.name}</span>
    </span>
  ) : path.length > 0 ? (
    <span className="sd-context__crumbs">
      <button type="button" className="sd-context__back" aria-label="Up a folder" onClick={() => setFolderId(folder?.parentId ?? null)}>
        <BackGlyph />
      </button>
      <button type="button" className="sd-context__crumb" onClick={() => setFolderId(null)}>
        Context
      </button>
      {path.map((f, i) => (
        <span key={f.id} className="sd-context__crumb-step">
          <span className="sd-context__crumb-sep" aria-hidden="true">/</span>
          {i < path.length - 1 ? (
            <button type="button" className="sd-context__crumb" onClick={() => setFolderId(f.id)}>
              {f.name}
            </button>
          ) : (
            <span className="sd-context__crumb-here">{f.name}</span>
          )}
        </span>
      ))}
    </span>
  ) : (
    'Context'
  );

  const actions = reading ? null : selecting ? (
    <>
      <span className="sd-context__count">{live.length} selected</span>
      <button type="button" className="sd-rule-btn sd-rule-btn--danger" disabled={live.length === 0} onClick={() => setConfirming(true)}>
        Remove
      </button>
      <button type="button" className="sd-rule-btn sd-rule-btn--plain" onClick={stopSelecting}>
        Cancel
      </button>
    </>
  ) : (
    <>
      <button
        type="button"
        className="sd-context__tool"
        aria-label="Search context"
        aria-pressed={searching}
        onClick={() => {
          setSearching((s) => !s);
          setQuery('');
        }}
      >
        <SearchGlyph />
      </button>
      <button type="button" className="sd-rule-btn sd-rule-btn--plain" disabled={entries.length === 0} onClick={() => setSelecting(true)}>
        Select
      </button>
      <button
        type="button"
        className="sd-rule-btn sd-rule-btn--plain"
        aria-haspopup="menu"
        aria-expanded={adding}
        onClick={(e) => onAdd(e.currentTarget, folder?.id ?? null)}
      >
        Add
      </button>
    </>
  );

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={title}
        aria-label={reading ? reading.name : 'Context'}
        width={680}
        className="sd-context-dialog"
        actions={actions}
        closeIcon={<DialogCloseGlyph />}
        footer={
          <div className="sd-context__foot">
            <span className="sd-context__meter" role="meter" aria-label="Project capacity used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)}>
              <span className="sd-context__meter-fill" style={{ width: `${Math.min(100, Math.max(used > 0 ? 1.5 : 0, used * 100))}%` }} />
            </span>
            <span className="sd-context__usage">
              {filesLabel} · {Math.round(used * 100)}% of project capacity used
              <span
                className="sd-context__info"
                tabIndex={0}
                aria-label="Your personal context is always attached too, and doesn't count toward this."
                title="Your personal context is always attached too, and doesn't count toward this."
              >
                <InfoGlyph />
              </span>
            </span>
          </div>
        }
      >
        {reading ? (
          <div className="sd-context__reader">
            <p className="sd-context__reader-meta">
              {reading.tag} · {reading.size} · {reading.detail}
            </p>
            <pre className="sd-context__reader-text">{reading.text}</pre>
          </div>
        ) : (
          <>
            {!folder && !needle && (
              <p className="sd-context__note">
                What you add here is sent with this project’s chats to the AI that answers them. Chats read text files and pasted text, up to{' '}
                {CONTEXT_TEXT_READ.toLocaleString('en-US')} characters in all.
              </p>
            )}
            {searching && (
              <input
                className="sd-field__input sd-context__search"
                type="text"
                role="searchbox"
                placeholder="Search context"
                aria-label="Search context"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
            {rows.length === 0 ? (
              <p className="sd-context__empty">
                {needle ? 'Nothing in it by that name.' : folder ? 'This folder is empty.' : 'Nothing here yet. Add files or text for this project’s chats to use.'}
              </p>
            ) : (
              <div className="sd-context__table" role="table" aria-label="Context">
                <div className="sd-context__row sd-context__row--head" role="row">
                  <span role="columnheader">Name</span>
                  <span role="columnheader">Size</span>
                  <span role="columnheader">Details</span>
                </div>
                {rows.map((e) => {
                  const opens = !selecting && (e.kind === 'folder' || e.text !== undefined);
                  const checked = selected.has(e.id);
                  const content = (
                    <>
                      <span className="sd-context__name" role="cell">
                        {selecting && <span className="sd-context__check" data-checked={checked || undefined} aria-hidden="true" />}
                        <span className="sd-context__icon">{e.kind === 'folder' ? <FolderGlyph /> : e.kind === 'text' ? <TextGlyph /> : <DocumentGlyph />}</span>
                        <span className="sd-context__label">{e.name}</span>
                        {e.tag && <span className="sd-context__tag">{e.tag}</span>}
                      </span>
                      <span className="sd-context__size" role="cell">
                        {e.size}
                        {e.unread && <span className="sd-context__unread">Not read by chats</span>}
                      </span>
                      <span className="sd-context__detail" role="cell">
                        {e.detail}
                        {e.kind === 'folder' && !selecting && <ChevronGlyph />}
                      </span>
                    </>
                  );
                  return selecting ? (
                    <button key={e.id} type="button" role="row" aria-selected={checked} className="sd-context__row" data-selected={checked || undefined} onClick={() => toggle(e.id)}>
                      {content}
                    </button>
                  ) : opens ? (
                    <button
                      key={e.id}
                      type="button"
                      role="row"
                      className="sd-context__row"
                      onClick={() => {
                        if (e.kind === 'folder') {
                          setFolderId(e.id);
                          setQuery('');
                          setSearching(false);
                        } else setReadingId(e.id);
                      }}
                    >
                      {content}
                    </button>
                  ) : (
                    <div key={e.id} role="row" className="sd-context__row">
                      {content}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Dialog>
      <Dialog
        open={open && confirming}
        onClose={() => setConfirming(false)}
        title={live.length === 1 ? 'Remove this item?' : `Remove ${live.length} items?`}
        width={400}
        blurBehind
        initialFocus="[data-cancel]"
        footer={
          <>
            <button type="button" className="sd-rule-btn" data-cancel="" onClick={() => setConfirming(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="sd-rule-btn sd-rule-btn--danger"
              onClick={() => {
                onRemove(live);
                setConfirming(false);
                stopSelecting();
              }}
            >
              Remove
            </button>
          </>
        }
      >
        <p className="sd-dialog__text">
          Chats in this project won’t be given {live.length === 1 ? 'it' : 'them'} any more.
          {live.some((id) => byId.get(id)?.kind === 'folder') && ' A folder goes with everything in it.'}
        </p>
      </Dialog>
    </>
  );
}
