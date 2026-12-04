// Makes context_golden.json: the app's own personal-context rules (app/src/context/ on the app branch) run on made-up
// changes with a fixed clock and counted ids. Last made from the app branch at commit 0175e5f.
// The Python port (mvp/appstore/context.py) is tested against the result (tests/test_brain_r64_context.py).
// The app's files import each other without extensions, so they are bundled first (esbuild comes with the app):
//   cd app && printf "export * from './src/context/changes';\nexport * from './src/context/propose';\nexport * from './src/context/stores';\nexport * from './src/context/positions';\n" > ctx_entry.ts
//   node_modules/esbuild/bin/esbuild ctx_entry.ts --bundle --format=esm --platform=node --outfile=/tmp/ctx.mjs
//   node make_context_golden.mjs /tmp/ctx.mjs > context_golden.json
import { pathToFileURL } from 'node:url';
let n = 0;
Object.defineProperty(globalThis, 'crypto', { value: { randomUUID: () => `n${++n}` }, configurable: true });
const C = await import(pathToFileURL(process.argv[2]).href);
const AT = (k) => `2026-12-0${1 + (k % 9)}T10:00:0${k % 10}.000Z`;
const ev = [{ kind: 'chat', id: 'chat_1' }];
const emoji = 'Likes long walks '.padEnd(298, 'x') + '🙂';         // 300 UTF-16 units
const tooLong = emoji + 'y';

// ---- the person's changes, one after another; each step keeps the snapshot (or the refusal)
const personSteps = [
  [{ type: 'line.add', line: { id: 'ctu_a', section: 'about', text: '  Lives   in\tLisbon ', position: 'a0', projectId: null } }],
  [{ type: 'line.add', line: { id: 'ctu_b', section: 'right_now', text: 'Exams this month', position: 'a0', projectId: 'p1' } }],
  [{ type: 'line.add', line: { id: 'ctu_a', section: 'about', text: 'Again', position: 'a1', projectId: null } }],
  [{ type: 'line.add', line: { id: 'ctu_c', section: 'user_input', text: 'No', position: 'a1', projectId: null } }],
  [{ type: 'line.add', line: { id: 'ctu_c', section: 'about', text: '   ', position: 'a1', projectId: null } }],
  [{ type: 'line.add', line: { id: 'ctu_e', section: 'interests', text: emoji, position: 'a0', projectId: null } }],
  [{ type: 'line.add', line: { id: 'ctu_f', section: 'interests', text: tooLong, position: 'a1', projectId: null } }],
  [{ type: 'line.edit', id: 'ctu_a', text: 'Lives in Porto', newId: 'ctu_x' }],
  [{ type: 'line.edit', id: 'ctu_a', text: 'Lives in Porto', newId: 'ctu_x' }],
  [{ type: 'line.edit', id: 'gone', text: 'x', newId: 'ctu_x' }],
  [{ type: 'line.move', id: 'ctu_a', position: 'a5' }],
  [{ type: 'line.move', id: 'ctu_a', position: 'a0V', section: 'preferences' }],
  [{ type: 'line.move', id: 'ctu_a', position: 'a0', section: 'nope' }],
  [{ type: 'line.project', id: 'ctu_b', projectId: null }],
  [{ type: 'line.project', id: 'ctu_b', projectId: null }],
  [{ type: 'line.project', id: 'ctu_b', projectId: 'p2' }],
  [{ type: 'input.set', markdown: 'First line\r\nsecond\rthird  \n\n' }],
  [{ type: 'input.set', markdown: 'First line\nsecond\nthird' }],
  [{ type: 'input.set', markdown: 'x'.repeat(20001) }],
  [{ type: 'never.add', entry: { id: 'nvm_1', text: '  My   Ex ' } }],
  [{ type: 'never.add', entry: { id: 'nvm_2', text: 'my ex' } }],
  [{ type: 'never.add', entry: { id: 'nvm_3', text: ' ' } }],
  [{ type: 'never.add', entry: { id: 'nvm_4', text: 'y'.repeat(201) } }],
  [{ type: 'never.remove', id: 'nope' }],
  [{ type: 'line.remove', id: 'ctu_b' }, { type: 'never.add', entry: { id: 'nvm_5', text: 'exams' } }],
  [{ type: 'line.remove', id: 'ctu_b' }],
  [{ type: 'never.remove', id: 'nvm_5' }, { type: 'line.restore', line: { id: 'ctu_b', author: 'person', section: 'right_now', text: 'Exams this month', position: 'a0', projectId: 'p2', evidence: [{ kind: 'nope', id: 'x' }, { kind: 'item', id: 'i1' }], version: 3, createdAt: AT(1), updatedAt: AT(2), extra: 1 } }],
  [{ type: 'line.restore', line: { id: 'ctx_r', author: 'ai', provenance: 'weird', writtenBy: 'robot', confidence: 0.4, promptVersion: 'v9', section: 'about', text: 'Restored AI line', position: 'a2', createdAt: AT(1), updatedAt: AT(1) } }],
  [{ type: 'line.restore', line: { id: 'bad', author: 'nobody', section: 'about', text: 't', position: 'a', createdAt: AT(1), updatedAt: AT(1) } }],
  [{ type: 'line.confirm', id: 'ctx_r', newId: 'ctu_r' }],
  [{ type: 'line.confirm', id: 'ctu_r', newId: 'ctu_r2' }],
  [{ type: 'line.add', line: { id: 'ctu_g', section: 'about', text: 'Kept', position: 'a3', projectId: null } }, { type: 'line.edit', id: 'gone', text: 'x', newId: 'y' }],
  [{ type: 'line.add', line: { id: 'ctu_g', section: 'about', text: 'Kept', position: 'a3', projectId: null } }],
  [{ type: 'settings.set', settings: { history: { on: false, keepDays: 2.5, maxEntries: null }, backups: { keepDays: null } } }],
  [{ type: 'settings.set', settings: { history: { keepDays: -1, maxEntries: 7.4 }, backups: { keepDays: 3.5 } } }],
  [{ type: 'settings.set', settings: 'nope' }],
  [{ type: 'seen' }],
  [{ type: 'history.clear' }],
  [{ type: 'suggestion.dismiss', id: 'nope' }],
  [{ type: 'suggestion.accept', id: 'nope' }],
];
let snap = C.EMPTY_CONTEXT;
const person = personSteps.map((changes, k) => {
  const change = { changeId: `c${k}`, at: AT(k), changes };
  try {
    const r = C.applyContextChange(snap, change);
    snap = r.snapshot;
    return { change, snapshot: r.snapshot, history: r.history };
  } catch (e) {
    return { change, error: e.message };
  }
});

// ---- the AI's proposals, and the person's answers to its suggestions
const start = snap;
const v = (id) => snap.lines.find((l) => l.id === id)?.version ?? 1;
const rounds = [
  () => ({ by: 'chat', proposals: [
    { op: 'add', section: 'about', text: ' Studies  design ', provenance: 'stated', evidence: ev },
    { op: 'add', section: 'about', text: 'studies Designs!', provenance: 'stated', evidence: ev },
    { op: 'add', section: 'interests', text: 'Into café culture', provenance: 'inferred', evidence: ev, expiresAt: '2026-12-20T00:00:00.000Z', projectId: 'p1', goalId: 'g1' },
    { op: 'add', section: 'interests', text: 'Bouldering', provenance: 'inferred', confidence: 7, evidence: ev },
    { op: 'add', section: 'interests', text: 'No evidence', provenance: 'stated', evidence: [] },
    { op: 'add', section: 'user_input', text: 'Wrong place', provenance: 'stated', evidence: ev },
    { op: 'add', section: 'about', text: 'Broke up with MY EX in May', provenance: 'stated', evidence: ev },
    { op: 'add', section: 'about', text: tooLong, provenance: 'stated', evidence: ev },
    { op: 'add', section: 'about', text: 'Loves berries and parties, less so glass', provenance: 'agent', evidence: ev },
  ] }),
  () => ({ by: 'task', promptVersion: 'p2', aiRunId: 'run_9', proposals: [
    { op: 'update', lineId: 'ctx_n1', baseVersion: 1, text: 'Studies product design', evidence: [] },
    { op: 'update', lineId: 'ctx_n1', baseVersion: 1, text: 'Stale', evidence: ev },
    { op: 'update', lineId: 'ctu_g', baseVersion: 1, text: 'Kept, changed', evidence: ev },
    { op: 'remove', lineId: 'ctu_a', baseVersion: v('ctu_a') },
    { op: 'update', lineId: 'ctu_b', baseVersion: v('ctu_b'), text: 'Exams until the 20th', evidence: ev },
    { op: 'update', lineId: 'ctu_g', baseVersion: 1, text: 'Kept, changed again', evidence: ev },
    { op: 'remove', lineId: 'nope', baseVersion: 1 },
    { op: 'update', lineId: 'ctx_n3', baseVersion: 1, text: 'About my ex', evidence: ev },
    { op: 'remove', lineId: 'ctx_n3', baseVersion: 1 },
    { op: 'add', section: 'about', text: 'From a task', provenance: 'stated', evidence: ev },
  ] }),
];
const ai = rounds.map((make, k) => {
  const r = make();
  const out = C.applyProposals(snap, r.proposals, { by: r.by, at: AT(k + 3), promptVersion: r.promptVersion, aiRunId: r.aiRunId });
  snap = out.snapshot;
  return { ...r, at: AT(k + 3), snapshot: out.snapshot, outcomes: out.outcomes, history: out.history };
});
const answers = snap.suggestions.map((s, k) => {
  const change = { changeId: `s${k}`, at: AT(k + 6), changes: [{ type: 'suggestion.accept', id: s.id }] };
  const r = C.applyContextChange(snap, change);
  snap = r.snapshot;
  return { change, snapshot: r.snapshot, history: r.history };
});

// ---- small pure pieces
const entries = [{ id: 'n', text: 'berries', createdAt: AT(0) }, { id: 'm', text: 'Glasses party', createdAt: AT(0) }, { id: 'o', text: '!!', createdAt: AT(0) }, { id: 'p', text: 'Café', createdAt: AT(0) }];
const flagged = ['Loves berries and parties, less so glass', 'A berry', 'cafe culture', 'Nothing here', 'Glass. Party!'].map((text) => ({ text, ids: C.flagNeverMention(text, entries).map((e) => e.id) }));
const covered = C.coveredLines(snap, { id: 'z', text: 'design', createdAt: AT(0) }).map((l) => l.id);
const match = C.changesToMatch(snap, start);
const positions = [];
let last = null;
for (let k = 0; k < 4000; k++) { last = C.positionAfter(last); if (k < 70 || k % 97 === 0) positions.push(last); }
const after = ['a0V', 'Zz', 'a0', 'az', 'b0z', 'bzz', 'A00000000000000000000000000', 'zzzzzzzzzzzzzzzzzzzzzzzzzzz', 'zzzzzzzzzzzzzzzzzzzzzzzzzzzV', 'zzzzzzzzzzzzzzzzzzzzzzzzzzzz', 'Yzz', 'a1G'].map((p) => { try { return [p, C.positionAfter(p)]; } catch { return [p, null]; } });   // null: not a key the app makes
const hist = [9, 8, 7, 6, 5, 4, 3, 2, 1].map((d) => ({ id: `h${d}`, op: 'add', by: 'person', at: `2026-12-0${d}T00:00:00.000Z` }));
const now = new Date('2026-12-09T12:00:00.000Z');
const pruned = [
  { on: true, keepDays: 365, maxEntries: null }, { on: false, keepDays: 365, maxEntries: null }, { on: true, keepDays: 3, maxEntries: null },
  { on: true, keepDays: null, maxEntries: 4 }, { on: true, keepDays: 5, maxEntries: 2 }, { on: true, keepDays: 0, maxEntries: 0 },
].map((history) => ({ history, ids: C.pruneHistory(hist, { history, backups: { keepDays: 30 } }, now).map((e) => e.id) }));
const read = C.toContextSnapshot({ lines: [{ id: 1 }, snap.lines[0], 'x'], userInput: { markdown: 5, version: '2' }, neverMention: [{ id: 'a' }, entries[0]], suggestions: [{ id: 's', lineId: 'l', op: 'update', at: AT(1), by: 'x', text: 4 }, { id: 't', lineId: 'l', op: 'add', at: AT(1) }], settings: { history: { on: 'yes' } }, seenAt: 5 });
console.log(JSON.stringify({ empty: C.EMPTY_CONTEXT, person, ai, answers, flagged, covered, match, positions, after, hist, now: now.getTime(), pruned, read }, null, 1));
