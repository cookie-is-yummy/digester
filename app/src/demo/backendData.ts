import { createHttpChatMessagesStore } from '../chat/messages';
import { changesToMatch, createHttpContextStore } from '../context/stores';
import { createHttpRulesStore } from '../rules/stores';
import type { NewRule } from '../rules/types';
import { createHttpWorkspaceStore } from '../workspace/stores';
import type { WorkspaceChangeBody } from '../workspace/types';
import type { DemoData, DemoItem } from './types';

/*
 * A demo account for the real backend (scripts/demo-data.mjs runs this; the
 * app's own bundle never imports it).
 *
 * Its history goes in the way a person's does: as the exports they'd hand
 * over (docs/04-intake.md), which the backend's own importer reads and
 * builds a library from. Instagram as an account-data download in JSON (the
 * label_values layout), YouTube as a Takeout. What it watched elsewhere
 * (Vimeo, TikTok, X, Twitch, articles, podcasts) has no importer on the
 * backend yet, so it's written beside them as a list, for when one exists.
 *
 * What the person made in the app (projects and their context, chats and
 * their turns, boards, the personal context, rules) goes in through the
 * app's own routes, as the app writes it, with the app's HTTP stores.
 */

const DAY = 86_400_000;

/** Where an item came from, for the importers the backend has. */
export function platformOf(url: string): 'instagram' | 'youtube' | null {
  if (/(^|\.)instagram\.com\//.test(new URL(url).hostname + '/')) return 'instagram';
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(new URL(url).hostname)) return 'youtube';
  return null;
}

/** A YouTube link's video id (watch, youtu.be, /shorts/, /live/), or null. */
export function youtubeId(url: string): string | null {
  const u = new URL(url);
  if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null;
  return u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{6,})/)?.[1] ?? null;
}

/** A handle a creator could have: their name in lower case, letters, digits, dots and underscores. */
const handleOf = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w.]+/g, '')
    .slice(0, 30) || 'creator';

const secondsAgo = (now: number, days: number) => Math.round((now - days * DAY) / 1000);
const isoAgo = (now: number, days: number) => new Date(now - days * DAY).toISOString();
const words = (s: string) => s.split(/[,;]\s*|\s+/).filter((w) => /^[\p{L}\p{N}]{3,}$/u.test(w));

// ---------------------------------------------------------------- Instagram

type LabelValue = Record<string, unknown>;

function igEntry(item: DemoItem, ts: number, withCaption: boolean): { timestamp: number; media: []; label_values: LabelValue[] } {
  const creator = item.creator ?? '';
  const tags = [...new Set(words(item.keywords ?? '').map((w) => w.toLowerCase()))].slice(0, 6);
  const values: LabelValue[] = [{ label: 'URL', value: item.url }];
  if (withCaption) {
    values.push({ label: 'Caption', value: [item.caption ?? item.title, tags.map((t) => `#${t}`).join(' ')].filter(Boolean).join(' ') });
    if (tags.length) values.push({ title: 'Hashtags', dict: tags.map((t) => ({ dict: [{ label: 'Hashtag', value: t }] })) });
  }
  if (creator) {
    const username = handleOf(creator);
    values.push({
      title: 'Owner',
      dict: [
        {
          dict: [
            { label: 'URL', value: `https://www.instagram.com/${username}` },
            { label: 'Name', value: creator },
            { label: 'Username', value: username },
          ],
        },
      ],
    });
  }
  return { timestamp: ts, media: [], label_values: values };
}

/** The Instagram items as an account-data download in JSON: saved, liked, viewed and the saved collections. */
export function instagramExport(data: DemoData, now = Date.now()): Record<string, string> | null {
  const items = data.library.filter((i) => platformOf(i.url) === 'instagram');
  if (!items.length) return null;
  const rows = (pick: (i: DemoItem) => readonly number[] | undefined, withCaption: boolean) =>
    items.flatMap((i) => (pick(i) ?? []).map((d) => igEntry(i, secondsAgo(now, d), withCaption))).sort((a, b) => b.timestamp - a.timestamp);
  const collections = new Map<string, string[]>();
  for (const i of items) for (const c of i.collections ?? []) collections.set(c, [...(collections.get(c) ?? []), i.url]);
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  return {
    // The backend refuses an Instagram export without these two (it needs them to leave friends' posts out).
    // A demo account follows nobody and has no followers, so both are empty.
    'connections/followers_and_following/followers_1.json': json([]),
    'connections/followers_and_following/following.json': json({ relationships_following: [] }),
    'your_instagram_activity/saved/saved_posts.json': json({ saved_saved_media: rows((i) => i.saved, true) }),
    'your_instagram_activity/likes/liked_posts.json': json({ likes_media_likes: rows((i) => i.liked, true) }),
    'ads_information/ads_and_topics/posts_viewed.json': json({ impressions_history_posts_seen: rows((i) => i.watched, false) }),
    'your_instagram_activity/saved/saved_collections.json': json({
      saved_saved_collections: [...collections].map(([name, urls]) => ({
        label_values: [
          { label: 'Name', value: name },
          { title: 'Media', dict: urls.map((url) => ({ dict: [{ label: 'URL', value: url }] })) },
        ],
      })),
    }),
  };
}

// ---------------------------------------------------------------- YouTube

const csv = (rows: readonly (readonly string[])[]) => rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n') + '\n';

/**
 * The YouTube items as a Takeout: watch history (every watch; a save or a
 * like with no watch counts as one, as YouTube records it), Liked videos,
 * Watch later (saved and in no playlist), and each playlist.
 */
export function youtubeTakeout(data: DemoData, now = Date.now()): Record<string, string> | null {
  const items = data.library.filter((i) => platformOf(i.url) === 'youtube' && youtubeId(i.url));
  if (!items.length) return null;
  const root = 'Takeout/YouTube and YouTube Music';
  const watches = items
    .flatMap((i) => {
      const id = youtubeId(i.url)!;
      const times = i.watched?.length ? i.watched : [Math.max(...[...(i.saved ?? []), ...(i.liked ?? []), 0]) + 0.02];
      return times.map((d) => ({
        at: now - d * DAY,
        row: {
          header: 'YouTube',
          title: `Watched ${i.title}`,
          titleUrl: `https://www.youtube.com/watch?v=${id}`,
          ...(i.creator ? { subtitles: [{ name: i.creator }] } : {}),
          time: isoAgo(now, d),
          products: ['YouTube'],
          activityControls: ['YouTube watch history'],
        },
      }));
    })
    .sort((a, b) => b.at - a.at)
    .map((w) => w.row);
  const playlists = new Map<string, [string, string][]>();
  const add = (name: string, item: DemoItem, days: number) =>
    playlists.set(name, [...(playlists.get(name) ?? []), [youtubeId(item.url)!, new Date(now - days * DAY).toISOString().replace('Z', '+00:00')]]);
  for (const i of items) {
    if (i.liked?.length) add('Liked videos', i, i.liked[0]);
    for (const c of i.collections ?? []) add(c, i, i.saved?.[0] ?? i.watched?.[0] ?? 1);
    if (i.saved?.length && !i.collections?.length) add('Watch later', i, i.saved[0]);
  }
  const files: Record<string, string> = { [`${root}/history/watch-history.json`]: JSON.stringify(watches, null, 2) };
  const list: string[][] = [
    [
      'Playlist ID',
      'Add new videos to top',
      'Playlist Title (Original)',
      'Playlist Title (Original) Language',
      'Playlist Create Timestamp',
      'Playlist Update Timestamp',
      'Playlist Video Order',
      'Playlist Visibility',
    ],
  ];
  let n = 0;
  for (const [name, rows] of playlists) {
    files[`${root}/playlists/${name.replace(/[\\/:*?"<>|]/g, '_')}-videos.csv`] = csv([['Video ID', 'Playlist Video Creation Timestamp'], ...rows]);
    if (name === 'Liked videos' || name === 'Watch later') continue;
    const times = rows.map(([, t]) => t).sort();
    list.push([`PLdemo${data.id}${String(++n).padStart(4, '0')}`, 'False', name, 'en', times[0], times[times.length - 1], 'Manual', 'Private']);
  }
  files[`${root}/playlists/playlists.csv`] = csv(list);
  return files;
}

/** What has no importer on the backend yet: every other item, with what was done with it and when. */
export function waitingForImporters(data: DemoData, now = Date.now()) {
  return data.library
    .filter((i) => !platformOf(i.url))
    .map((i) => ({
      url: i.url,
      title: i.title,
      site: new URL(i.url).hostname.replace(/^www\./, ''),
      creator: i.creator ?? null,
      caption: i.caption ?? null,
      collections: i.collections ?? [],
      watched: (i.watched ?? []).map((d) => isoAgo(now, d)),
      saved: (i.saved ?? []).map((d) => isoAgo(now, d)),
      liked: (i.liked ?? []).map((d) => isoAgo(now, d)),
      shared: (i.shared ?? []).map((d) => isoAgo(now, d)),
    }));
}

// ---------------------------------------------------------------- zip

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Files as a zip (stored, not compressed: exports are small, and every reader reads it). */
export function zip(files: Record<string, string>, when = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const dosTime = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const dosDate = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = enc.encode(path);
    const body = enc.encode(text);
    const crc = crc32(body);
    const local = new Uint8Array(30 + name.length + body.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // names in UTF-8
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, body.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(body, 30 + name.length);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, body.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const size = centrals.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// ---------------------------------------------------------------- the app's records

/** Everything the app keeps for this account, as its stores exchange it with the backend. */
export function appRecords(data: DemoData) {
  return {
    workspace: data.workspace,
    messages: data.messages,
    boards: data.boards,
    context: data.context,
    rules: data.rules.seed,
    ruleRuns: data.rules.runs,
    plugins: data.plugins,
    history: data.history,
  };
}

/** The workspace as the changes that make it, in order: projects (a parent before its sub-projects), their context, then chats. */
export function workspaceChanges(data: DemoData): (WorkspaceChangeBody & { at: string })[] {
  const { projects, chats, context } = data.workspace;
  const out: (WorkspaceChangeBody & { at: string })[] = [];
  const done = new Set<string>();
  const add = (id: string) => {
    const p = projects.find((x) => x.id === id);
    if (!p || done.has(id)) return;
    if (p.parentId) add(p.parentId);
    done.add(id);
    out.push({
      type: 'project.create',
      at: p.createdAt,
      project: { id: p.id, name: p.name, description: p.description, instructions: p.instructions, parentId: p.parentId ?? null, pinned: p.pinned },
    });
    if (p.archivedAt) out.push({ type: 'project.archive', id: p.id, archived: true, at: p.archivedAt });
  };
  projects.forEach((p) => add(p.id));
  for (const p of projects) {
    const items = context.filter((c) => c.projectId === p.id);
    // A folder before what's in it.
    const ordered = [...items].sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder'));
    if (ordered.length)
      out.push({
        type: 'context.add',
        projectId: p.id,
        at: ordered[0].createdAt,
        items: ordered.map(({ projectId: _p, createdAt: _c, ...item }) => item),
      });
  }
  for (const c of [...chats].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
    out.push({ type: 'chat.create', at: c.updatedAt, chat: { id: c.id, title: c.title, projectId: c.projectId ?? null, ...(c.kind ? { kind: c.kind } : {}) } });
  return out;
}

type Log = (line: string) => void;

/**
 * Loads a demo's records into a running backend (`base` is its address, e.g. http://127.0.0.1:8765) through the
 * app's routes, as the app writes them; each part on its own, so one the backend refuses doesn't stop the rest.
 * `exports` are the export files, sent first as an import.
 */
export async function seedBackend(
  data: DemoData,
  { base, origin, exports = [], log = console.log }: { base: string; origin: string; exports?: { name: string; bytes: Uint8Array }[]; log?: Log },
): Promise<{ ok: number; failed: number }> {
  const app = `${base.replace(/\/+$/, '')}/app`;
  const headers = { Origin: origin };
  let ok = 0;
  let failed = 0;
  let n = 0;
  const changeId = () => `chg_demo_${data.id}_${Date.now().toString(36)}_${++n}`;
  const step = async (what: string, run: () => Promise<unknown>) => {
    try {
      await run();
      ok++;
    } catch (e) {
      failed++;
      log(`  ✗ ${what}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const ensure = async (res: Response) => {
    if (!res.ok) throw new Error(`${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
    return res;
  };

  log(`Imports (${exports.length})`);
  for (const file of exports)
    await step(`import ${file.name}`, async () =>
      ensure(
        await fetch(`${app}/imports?name=${encodeURIComponent(file.name)}`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/zip' },
          body: file.bytes,
        }),
      ),
    );

  const workspace = createHttpWorkspaceStore({ url: `${app}/workspace`, headers });
  const changes = workspaceChanges(data);
  log(`Workspace (${changes.length} changes)`);
  for (const change of changes) await step(`${change.type} ${'id' in change ? change.id : ''}`, () => workspace.apply({ ...change, changeId: changeId() }));

  const messages = createHttpChatMessagesStore({ url: `${app}/workspace`, headers });
  const turns = Object.entries(data.messages).flatMap(([chatId, list]) => list.map((t) => [chatId, t] as const));
  log(`Chat turns (${turns.length})`);
  for (const [chatId, t] of turns) await step(`turn ${t.id}`, () => messages.save(chatId, t));

  log(`Boards (${data.boards.length})`);
  for (const doc of data.boards)
    await step(`board ${doc.id}`, async () =>
      ensure(
        await fetch(`${app}/boards/${encodeURIComponent(doc.id)}`, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(doc),
        }),
      ),
    );

  const context = createHttpContextStore({ url: `${app}/context`, headers });
  log('Personal context');
  await step('context', async () => {
    const current = await context.load();
    const body = [...changesToMatch(current, data.context), { type: 'settings.set' as const, settings: data.context.settings }];
    // One change at a time, so a line the backend won't take (one it says only it may write) doesn't stop the others.
    for (const c of body) await step(`context ${c.type}`, () => context.apply({ changeId: changeId(), at: new Date().toISOString(), changes: [c] }));
  });

  const rules = createHttpRulesStore({ url: app, headers });
  log(`Rules (${data.rules.seed.length})`);
  for (const r of data.rules.seed)
    await step(`rule ${r.id}`, async () => {
      const input: NewRule = {
        id: r.id,
        kind: r.kind,
        title: r.title,
        text: r.text,
        when: r.when,
        permission: r.permission,
        access: r.access,
        notify: r.notify,
        projectId: r.projectId,
      };
      await rules.createRule(input);
      await rules.updateRule(r.id, { allowed: r.allowed, connectors: r.connectors, ...(r.status !== 'active' ? { status: r.status } : {}) });
    });

  const installed = data.plugins.filter((p) => p.state === 'installed');
  log(`Plugins (${installed.length} installed)`);
  for (const p of installed)
    await step(`plugin ${p.id}`, async () =>
      ensure(await fetch(`${app}/plugins/${encodeURIComponent(p.id)}/install`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' })),
    );

  return { ok, failed };
}
