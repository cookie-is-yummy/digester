// Makes workspace_golden.json: the app's own reducer (app/src/workspace/changes.ts on the app branch) run on a
// made-up list of changes. Last made from the app branch at commit d64362b. The Python port (mvp/appstore/workspace.py) is tested against the result.
//   node --experimental-strip-types make_workspace_golden.mjs <path to app/src/workspace/changes.ts> > workspace_golden.json
import { pathToFileURL } from 'node:url';
const { applyChange, toSnapshot, EMPTY_WORKSPACE } = await import(pathToFileURL(process.argv[2]).href);
let n = 0;
const at = () => `2026-12-02T10:${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}Z`;
const c = (body) => ({ ...body, changeId: `change_${++n}`, at: at() });
const long = 'x'.repeat(260);
const changes = [
  c({ type: 'project.create', project: { id: 'p_work', name: '  Work   notes ' } }),
  c({ type: 'project.create', project: { id: 'p_art', name: 'Art', description: ' paint \n more ', instructions: '  Be brief.\nUse lists.  ', pinned: true } }),
  c({ type: 'project.create', project: { id: 'p_sub', name: 'Sketching', parentId: 'p_art' } }),
  c({ type: 'project.create', project: { id: 'p_work', name: 'Again' } }),
  c({ type: 'project.create', project: { id: 'p_none', name: '   ' } }),
  c({ type: 'project.create', project: { id: 'p_orphan', name: 'Orphan', parentId: 'p_missing' } }),
  c({ type: 'project.create', project: { id: 'p_long', name: long, description: long + long + long } }),
  c({ type: 'project.rename', id: 'p_work', name: 'Day job' }),
  c({ type: 'project.rename', id: 'p_missing', name: 'x' }),
  c({ type: 'project.rename', id: 'p_work', name: '' }),
  c({ type: 'project.describe', id: 'p_work', description: 'what I do  all day' }),
  c({ type: 'project.describe', id: 'p_work', description: '' }),
  c({ type: 'project.instruct', id: 'p_work', instructions: ' Line one\n\nLine two ' }),
  c({ type: 'project.accountMemory', id: 'p_work', on: false }),
  c({ type: 'project.pin', id: 'p_work', pinned: true }),
  c({ type: 'project.pin', id: 'p_art', pinned: true }),
  c({ type: 'project.pin', id: 'p_long', pinned: true }),
  c({ type: 'project.pin', id: 'p_work', pinned: false }),
  c({ type: 'project.pin', id: 'p_work', pinned: true }),
  c({ type: 'project.reorder', ids: ['p_long', 'p_art'] }),
  c({ type: 'project.reorder', ids: ['p_art', 'p_art'] }),
  c({ type: 'project.reorder', ids: ['p_art', 'p_missing'] }),
  c({ type: 'project.reorder', ids: ['p_work', 'p_sub', 'p_art', 'p_long'] }),
  c({ type: 'project.archive', id: 'p_long', archived: true }),
  c({ type: 'project.archive', id: 'p_long', archived: true }),
  c({ type: 'project.archive', id: 'p_long', archived: false }),
  c({ type: 'project.archive', id: 'p_long', archived: false }),
  c({ type: 'project.move', id: 'p_long', parentId: 'p_sub' }),
  c({ type: 'project.move', id: 'p_art', parentId: 'p_long' }),
  c({ type: 'project.move', id: 'p_art', parentId: 'p_art' }),
  c({ type: 'project.move', id: 'p_long', parentId: null }),
  c({ type: 'chat.create', chat: { id: 'chat_1', title: 'Pasta ideas' } }),
  c({ type: 'chat.create', chat: { id: 'chat_2', title: ' quick   reels ', projectId: 'p_art', kind: 'scroll' } }),
  c({ type: 'chat.create', chat: { id: 'chat_3', title: 'In sub', projectId: 'p_sub', kind: 'chat' } }),
  c({ type: 'chat.create', chat: { id: 'chat_1', title: 'Twice' } }),
  c({ type: 'chat.create', chat: { id: 'chat_4', title: '' } }),
  c({ type: 'chat.create', chat: { id: 'chat_5', title: 'Lost', projectId: 'p_missing' } }),
  c({ type: 'chat.rename', id: 'chat_1', title: 'Pasta in twenty minutes' }),
  c({ type: 'chat.rename', id: 'chat_9', title: 'x' }),
  c({ type: 'chat.move', id: 'chat_1', projectId: 'p_work' }),
  c({ type: 'chat.move', id: 'chat_1', projectId: null }),
  c({ type: 'chat.move', id: 'chat_1', projectId: 'p_sub' }),
  c({ type: 'context.add', projectId: 'p_art', items: [
    { id: 'ctx_folder', parentId: null, kind: 'folder', name: 'Refs', size: 99 },
    { id: 'ctx_file', parentId: 'ctx_folder', kind: 'file', name: 'plan.md', size: 1830.5, mime: 'text/markdown', text: '# Plan' },
    { id: 'ctx_text', parentId: null, kind: 'text', name: 'Pasted', size: 12.4, text: 'some words' },
    { id: 'ctx_bin', parentId: 'ctx_folder', kind: 'file', name: 'photo.png', size: -4, mime: '' } ] }),
  c({ type: 'context.add', projectId: 'p_art', items: [{ id: 'ctx_file', parentId: null, kind: 'file', name: 'again.md', size: 1 }] }),
  c({ type: 'context.add', projectId: 'p_work', items: [{ id: 'ctx_w', parentId: 'ctx_folder', kind: 'file', name: 'x.md', size: 1 }] }),
  c({ type: 'context.add', projectId: 'p_work', items: [{ id: 'ctx_w2', parentId: null, kind: 'text', name: '  ', size: 1 }] }),
  c({ type: 'context.add', projectId: 'p_work', items: [{ id: 'ctx_w3', parentId: null, kind: 'text', name: 'Note', size: 2.5, text: 'hi' }] }),
  c({ type: 'context.add', projectId: 'p_missing', items: [] }),
  c({ type: 'context.remove', projectId: 'p_work', ids: ['ctx_folder'] }),
  c({ type: 'context.remove', projectId: 'p_art', ids: ['ctx_folder'] }),
  c({ type: 'context.remove', projectId: 'p_art', ids: ['ctx_nothing'] }),
  c({ type: 'project.delete', id: 'p_sub', chats: 'keep' }),
  c({ type: 'project.delete', id: 'p_art', chats: 'delete' }),
  c({ type: 'project.delete', id: 'p_art', chats: 'delete' }),
  c({ type: 'chat.delete', id: 'chat_1' }),
  c({ type: 'chat.delete', id: 'chat_1' }),
  c({ type: 'project.delete', id: 'p_work', chats: 'keep' }),
];
let snap = EMPTY_WORKSPACE;
const steps = [];
for (const change of changes) {
  try {
    snap = applyChange(snap, change);
    steps.push({ change, after: toSnapshot(JSON.parse(JSON.stringify(snap))) });
  } catch (e) {
    steps.push({ change, error: e.message });
  }
}
process.stdout.write(JSON.stringify({ steps }, null, 1) + '\n');
