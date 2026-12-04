import { MAX_CONTEXT_TEXT, newId } from './changes';
import type { ContextEntryData } from '../components/projects/types';
import type { ContextItem, WorkspaceSnapshot } from './types';

/*
 * A project's context, as its pages show it: what's in it (a folder at a
 * time), how much room it takes, and the items to add for files the person
 * picked or text they pasted.
 */

/** How much text from a project's context a chat reads now, in characters, all items together (the backend's limit; docs/12 W-B5). */
export const CONTEXT_TEXT_READ = 5_000;

/** How much a project's context can hold, in bytes. Stand-in for the backend's own limit. */
export const CONTEXT_CAPACITY = 10 * 1024 * 1024;

type NewItem = Omit<ContextItem, 'projectId' | 'createdAt'>;

/** Text files the device reads, so a chat can too (others are read by the backend when it has them). */
const TEXT_TYPES = /^(text\/|application\/(json|xml|x-yaml|yaml|csv))/;
const TEXT_EXTENSIONS = /\.(md|markdown|txt|csv|json|ya?ml|xml|html?|rtf|tex)$/i;
const isText = (file: File) => TEXT_TYPES.test(file.type) || TEXT_EXTENSIONS.test(file.name);
/** Files a chat reads from the file kept on the server when their text isn't kept with them (the backend's list). */
const READ_FROM_FILE = /\.(md|markdown|txt|csv|json|ya?ml)$/i;
/** Whether chats read a file's text: kept with it, or a plain-text file the backend reads itself. PDFs, images and the rest aren't read (yet). */
const readByChats = (c: ContextItem) => c.text !== undefined || (c.mime ?? '').startsWith('text/') || READ_FROM_FILE.test(c.name);

/**
 * The items to add for picked files: each file, and a folder for each
 * folder in their paths (a folder picked whole), folders first. Text files
 * small enough are read, so their text is kept with them. `files` gives each
 * file's item id, for keeping the file itself (files.ts).
 */
export async function contextItemsFrom(
  files: readonly File[],
  parentId: string | null = null,
): Promise<{ items: NewItem[]; files: Map<string, File> }> {
  const kept = new Map<string, File>();
  const folders = new Map<string, NewItem>();
  const items: NewItem[] = [];
  const folderFor = (path: string[]): string | null => {
    let parent = parentId;
    for (let depth = 1; depth <= path.length; depth++) {
      const key = path.slice(0, depth).join('/');
      let folder = folders.get(key);
      if (!folder) {
        folder = { id: newId('ctx'), parentId: parent, kind: 'folder', name: path[depth - 1], size: 0 };
        folders.set(key, folder);
      }
      parent = folder.id;
    }
    return parent;
  };
  for (const file of files) {
    // A folder picked whole gives each file its path inside it: "docs/notes/plan.md".
    const path = (file.webkitRelativePath || file.name).split('/').filter(Boolean);
    const name = path.pop() ?? file.name;
    const text = isText(file) && file.size <= MAX_CONTEXT_TEXT ? await file.text().catch(() => undefined) : undefined;
    const id = newId('ctx');
    kept.set(id, file);
    items.push({ id, parentId: folderFor(path), kind: 'file', name, size: file.size, mime: file.type, ...(text !== undefined ? { text } : {}) });
  }
  return { items: [...folders.values(), ...items], files: kept };
}

/** The ids given and everything inside them (a folder's files and folders, however deep). */
export function withInside(items: readonly ContextItem[], ids: readonly string[]): string[] {
  const all = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of items) {
      if (c.parentId !== null && all.has(c.parentId) && !all.has(c.id)) {
        all.add(c.id);
        grew = true;
      }
    }
  }
  return [...all];
}

/** The item to add for pasted text. */
export function textItem(title: string, text: string, parentId: string | null = null): NewItem {
  return { id: newId('ctx'), parentId, kind: 'text', name: title, size: new Blob([text]).size, text };
}

export function contextOf(snapshot: WorkspaceSnapshot | null, projectId: string): ContextItem[] {
  return snapshot ? snapshot.context.filter((c) => c.projectId === projectId) : [];
}

/** Files and texts (not folders), anywhere in it. */
export const fileCount = (items: readonly Pick<ContextItem, 'kind'>[]) => items.filter((c) => c.kind !== 'folder').length;

/** A folder's size: everything in it, however deep. */
export function sizeOf(item: ContextItem, items: readonly ContextItem[]): number {
  if (item.kind !== 'folder') return item.size;
  return items.filter((c) => c.parentId === item.id).reduce((sum, c) => sum + sizeOf(c, items), 0);
}

export const totalSize = (items: readonly ContextItem[]) => items.reduce((sum, c) => sum + (c.kind === 'folder' ? 0 : c.size), 0);

/** "10 kB", "1.2 MB", as file lists say it. */
export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0).replace(/\.0$/, '')} kB`;
  return `${(bytes / 1_000_000).toFixed(1).replace(/\.0$/, '')} MB`;
}

/** What kind of file, for the small tag after its name: "MD", "PDF"; "Text" for pasted text. */
export function kindTag(item: ContextItem): string {
  if (item.kind === 'text') return 'Text';
  const dot = item.name.lastIndexOf('.');
  return dot > 0 ? item.name.slice(dot + 1).toUpperCase().slice(0, 5) : '';
}

/** A file's name without its extension: "build plan.md" is shown as "build plan" with an "MD" tag. */
export function displayName(item: ContextItem): string {
  if (item.kind !== 'file') return item.name;
  const dot = item.name.lastIndexOf('.');
  return dot > 0 ? item.name.slice(0, dot) : item.name;
}

/** "17 files", "1 file". */
export const filesLabel = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`;

/** "Oct 20", as the lists say a day. */
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** A project's context as the Context dialog lists it: folders first, then by name. */
export function contextEntries(items: readonly ContextItem[]): ContextEntryData[] {
  const order = (c: ContextItem) => (c.kind === 'folder' ? 0 : 1);
  return [...items]
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
    .map((c) => {
      const inside = c.kind === 'folder' ? items.filter((i) => i.parentId === c.id).length : 0;
      return {
        id: c.id,
        parentId: c.parentId,
        kind: c.kind,
        name: displayName(c),
        tag: c.kind === 'folder' ? '' : kindTag(c),
        size: formatSize(sizeOf(c, items)),
        detail: c.kind === 'folder' ? `${inside} ${inside === 1 ? 'item' : 'items'}` : shortDate(c.createdAt),
        ...(c.text !== undefined ? { text: c.text } : {}),
        ...(c.kind === 'file' && !readByChats(c) ? { unread: true } : {}),
      };
    });
}
