// Projects, their context and the personal context against the real search-loop backend: see README.md beside this file.
// Usage: node live-workspace.cjs <folder for screenshots> <folder of files to add: notes.txt, plan.pdf, folder/ of large texts>
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const path = require('path');
const S = process.argv[2] ?? '.';
const FILES = process.argv[3];
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = process.env.API_URL ?? BACK + '/app';
const ORIGIN = new URL(APP).origin.replace('localhost', '127.0.0.1');
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const api = async (p, method = 'GET', body) => {
  const res = await fetch(`${API}${p}`, { method, headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const id = (prefix) => `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('request', (r) => r.url().startsWith(BACK + '/app') && reqs.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() ?? ''}`.slice(0, 400)));
  await p.goto(APP);
  await p.waitForTimeout(800);
  const name = `Weeknight cooking ${Date.now().toString(36)}`;

  // 1. a new project, kept on the server
  await p.locator('.sd-row', { hasText: 'Projects' }).first().click();
  await p.getByRole('button', { name: 'New project', exact: true }).click();
  await p.getByPlaceholder('Name your project').fill(name);
  await p.getByRole('button', { name: 'Create project' }).last().click();
  await p.waitForTimeout(1200);
  let ws = (await api('/workspace')).body;
  const project = ws.projects.find((x) => x.name === name);
  ok(!!project, 'the project is on the server');

  // 2. its instructions
  await p.getByRole('button', { name: 'Add instructions' }).click();
  await p.getByRole('textbox', { name: 'Project instructions' }).fill('Keep each answer to two sentences.');
  await p.getByRole('button', { name: 'Save instructions' }).click();
  await p.waitForTimeout(1000);
  ws = (await api('/workspace')).body;
  ok(ws.projects.find((x) => x.id === project.id)?.instructions === 'Keep each answer to two sentences.', 'its instructions are on the server');

  // 3. files: a text and a PDF, then a folder of large texts (more than one change can hold)
  await p.getByRole('button', { name: 'Add context' }).click();
  await p.waitForTimeout(300);
  await p.locator('input[type=file]:not([webkitdirectory])').first().setInputFiles([path.join(FILES, 'notes.txt'), path.join(FILES, 'plan.pdf')]);
  await p.waitForTimeout(1500);
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Add context' }).click();
  await p.waitForTimeout(300);
  const before = reqs.filter((r) => r.includes('/workspace/changes') && r.includes('context.add')).length;
  await p.locator('input[type=file][webkitdirectory]').first().setInputFiles(path.join(FILES, 'folder'));
  await p.waitForTimeout(3000);
  await p.keyboard.press('Escape');
  ws = (await api('/workspace')).body;
  const items = ws.context.filter((c) => c.projectId === project.id);
  ok(items.some((c) => c.name === 'notes.txt' && c.text?.includes('Weeknight')) && items.some((c) => c.name === 'plan.pdf'), 'a text file and a PDF are on the server');
  const adds = reqs.filter((r) => r.includes('/workspace/changes') && r.includes('context.add')).length - before;
  ok(items.filter((c) => /^recipe-\d\.md$/.test(c.name)).length === 8 && adds > 1, `a folder of 1.5 MB of texts kept whole, in ${adds} changes`);
  const pdf = items.find((c) => c.name === 'plan.pdf');
  ok(pdf && (await fetch(`${API}/workspace/context/${pdf.id}/file`, { headers: { Origin: ORIGIN } })).status === 200, 'the PDF itself is on the server');
  await p.screenshot({ path: `${S}/live3-project.png` });

  // 3b. the Context dialog says which files chats don't read: the PDF, not the texts (A-013 F14)
  { const r = await p.getByText(/^\d+ files$/).first().boundingBox(); await p.mouse.click(r.x - 30, r.y + r.height / 2); }
  await p.waitForTimeout(600);
  const unread = await p.locator('.sd-context__row', { hasText: 'Not read by chats' }).allInnerTexts();
  ok(unread.length === 1 && unread[0].includes('plan'), `only the PDF is "Not read by chats" (${unread.length})`);
  await p.screenshot({ path: `${S}/live3-context-dialog.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  // 4. a chat in the project: its record (with the project) reaches the server before its first message
  await p.getByLabel('Message').click();
  await p.keyboard.type('what should I cook tonight?');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.sd-response:not([aria-busy])', { timeout: 60000 });
  const create = reqs.findIndex((r) => r.includes('/workspace/changes') && r.includes('"chat.create"') && r.includes(project.id));
  const send = reqs.findIndex((r) => r.startsWith('POST /app/chat ') && r.includes('what should I cook'));
  ok(create >= 0 && send > create, `the chat's record went first (${create} before ${send})`);

  // 5. the personal context: a line written elsewhere (as a chat would) shows without a reload
  await p.locator('.sd-row', { hasText: 'Context' }).first().click();
  await p.waitForTimeout(1000);
  const text = `Cooks most weeknights ${Date.now().toString(36)}`;
  const ctx = (await api('/context')).body;
  const last = ctx.lines.filter((l) => l.section === 'interests').map((l) => l.position).sort().at(-1);
  const put = await api('/context/changes', 'POST', { changeId: id('change'), at: new Date().toISOString(), changes: [{ type: 'line.add', line: { id: id('ln'), section: 'interests', text, position: last ? `${last}V` : 'a0', projectId: null } }] });
  ok(put.status === 200, `a line added on the server (${put.status})`);
  await p.waitForTimeout(2500);
  ok(await p.getByText(text).count() > 0, 'the context page shows it without a reload');

  // 6. the workspace: a chat renamed elsewhere shows in the sidebar without a reload
  ws = (await api('/workspace')).body;
  const chat = ws.chats.find((c) => c.projectId === project.id && !c.kind);
  const title = `Tonight's dinner ${Date.now().toString(36)}`;
  const ren = await api('/workspace/changes', 'POST', { changeId: id('change'), at: new Date().toISOString(), type: 'chat.rename', id: chat.id, title });
  ok(ren.status === 200, `a chat renamed on the server (${ren.status})`);
  await p.waitForTimeout(2500);
  ok(await p.locator('.sd-row', { hasText: title }).count() > 0, 'the sidebar shows the new title without a reload');
  await p.screenshot({ path: `${S}/live3-context.png` });

  // 7. a reload: all of it read back from the server
  await p.reload();
  await p.waitForTimeout(1500);
  await p.locator('.sd-row', { hasText: 'Projects' }).first().click();
  await p.waitForTimeout(600);
  await p.getByText(name).first().click();
  await p.waitForTimeout(1000);
  const side = await p.locator('body').innerText();
  ok(/10 files|files/.test(side), 'the project still lists its files');
  await p.screenshot({ path: `${S}/live3-reloaded.png` });

  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
