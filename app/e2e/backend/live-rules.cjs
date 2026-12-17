// The Rules page against the real search-loop backend: see README.md beside this file.
// The harness gives the backend a made-up interpreter ("send me …" is a picks rule, "remind me to …" a reminder)
// and a made-up composer, so a run sends one fixed pick. The routes are /app/rules
// (search-loop A-035, A-036, A-044): a new rule waits for its YES, shown its preview first.
// Usage: node live-rules.cjs <folder for screenshots>
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = process.env.API_URL ?? BACK + '/app';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('request', (r) => r.url().includes('/app/rules') && r.method() !== 'GET' && reqs.push({ method: r.method(), path: new URL(r.url()).pathname, body: JSON.parse(r.postData() || '{}') }));
  const get = (path) => p.evaluate(async ([u]) => (await fetch(u, { signal: AbortSignal.timeout(20000) })).json(), [`${API}${path}`]);
  // There's no GET for one rule: it's read from the list.
  const one = async (id) => (await get('/rules')).rules.find((r) => r.id === id);
  const toast = () => p.locator('.sd-toast').last();

  const make = async (name, words, before) => {
    await p.locator('.sd-rules-actions__new').click();
    // With templates served (mvp83), the button opens a menu: a rule, or one from a template.
    const pick = p.getByRole('menuitem', { name: /^Rule/ });
    if (await pick.count()) await pick.first().click();
    if (before) await before();
    await p.locator('[data-field="name"]').fill(name);
    await p.locator('[data-field="instructions"]').fill(words);
    await p.getByRole('button', { name: 'Create', exact: true }).click();
  };

  await p.goto(APP);
  await p.waitForTimeout(600);
  await p.locator('.sd-row', { hasText: 'Rules' }).first().click();
  await p.waitForTimeout(800);

  // 1. scheduled tasks can be made on the backend (search-loop A-045; mvp102): the button offers one, and it's kept as a task
  ok((await p.locator('.sd-rules-actions__new').innerText()).trim() === 'New task', 'the main button is “New task”');
  await p.locator('.sd-rules-actions__new').click();
  await p.getByRole('menuitem', { name: /^Scheduled task/ }).first().click();
  await p.locator('[data-field="name"]').fill('Morning watercolor');
  await p.locator('[data-field="instructions"]').fill('list three watercolor ideas from my saves');
  await p.getByRole('button', { name: 'Create', exact: true }).click();
  await toast().waitFor({ timeout: 15000 });
  const task = reqs.find((r) => r.method === 'POST' && r.path === '/app/rules' && r.body.kind === 'task');
  ok(!!task, 'a task is sent as one (POST /app/rules, kind task)');
  const keptTask = task && (await one(task.body.id));
  ok(keptTask && keptTask.kind === 'task' && keptTask.status === 'active' && !!keptTask.nextRunAt, `the backend keeps it, active, with its next run (${keptTask ? keptTask.status : 'not kept'})`);
  ok(/created/.test(await toast().innerText()) && !/couldn|refus|can.t/i.test(await toast().innerText()), `and says so (“${(await toast().innerText()).split('\n')[0]}”)`);
  await p.locator('.sd-row', { hasText: 'Rules' }).first().click();
  await p.waitForTimeout(600);
  ok((await p.getByRole('tab').allInnerTexts()).join('|') === 'Yours|Templates', 'the backend’s templates have their tab');

  // 2. a new rule: said once the backend has it, waiting for its YES. Its editor offers only the triggers the backend serves.
  let runs_ = '', events = '';
  await make('Watercolor picks', 'send me watercolor ideas', async () => {
    await p.locator('[data-field="repeats"]').click();
    runs_ = await p.getByRole('menu', { name: 'Runs' }).innerText();
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: /^Event:/ }).click();
    events = await p.getByRole('menu', { name: 'Event' }).innerText();
    await p.keyboard.press('Escape');
  });
  ok(!/deadline/.test(runs_) && /Random times/.test(runs_), 'no “Before a deadline” on offer');
  ok(/save/i.test(events) && !/email|calendar|scroll session/i.test(events), `the one event served: a save (${events.split('\n')[0]})`);
  await toast().waitFor({ timeout: 15000 });
  const created = reqs.find((r) => r.method === 'POST' && r.path === '/app/rules' && r.body.kind !== 'task');
  ok(created && created.body.text === 'send me watercolor ideas', 'it’s sent (POST /app/rules)');
  ok(/created/.test(await toast().innerText()), `the toast comes after the answer (“${(await toast().innerText()).split('\n')[0]}”)`);
  let rule = await one(created.body.id);
  for (let i = 0; !rule && i < 20; i++) { await p.waitForTimeout(250); rule = await one(created.body.id); }
  if (!rule) console.log('not listed:', created.body.id, JSON.stringify((await get('/rules')).rules.map((r) => r.id)));
  ok(rule && rule.status === 'draft' && rule.preview && rule.preview.text, `the backend holds it as a draft with a preview`);

  // 3. its page shows the preview; it can't run or be switched on before it starts
  await toast().getByRole('button', { name: 'See its preview' }).click();
  await p.waitForSelector('.sd-rule-preview', { timeout: 5000 });
  const shown = await p.locator('.sd-rule-preview__text').innerText();
  ok(shown.replace(/\s+/g, ' ').trim() === rule.preview.text.replace(/\s+/g, ' ').trim(), `the preview is the backend’s (${shown.slice(0, 60).replace(/\n/g, ' ')}…)`);
  ok(await p.getByRole('button', { name: /Run now/ }).isDisabled(), 'Run now waits until it’s started');
  ok((await p.locator('.sd-rule-page__switch').getAttribute('disabled')) !== null || (await p.locator('.sd-rule-page__switch').isDisabled()), 'the switch waits too');
  await p.screenshot({ path: `${S}/live-rules-preview.png` });

  // 4. Start it: the YES, saying the preview was shown
  let n = reqs.length;
  await p.getByRole('button', { name: 'Start it' }).click();
  await p.waitForSelector('.sd-rule-preview', { state: 'detached', timeout: 5000 });
  await p.waitForTimeout(600);
  const start = reqs.slice(n).find((r) => r.method === 'PATCH');
  ok(start && start.body.status === 'active' && start.body.previewSeen === true, 'Start sends status active with previewSeen (PATCH)');
  ok((await one(rule.id)).status === 'active', 'the backend has it as active');
  ok(/Active/.test(await p.locator('.sd-rule-page__switch').innerText()), 'the page says Active');

  // 5. Run now: waits for the backend, then the run is listed. The made-up run is quick, so its answer is held a second.
  // (not on the Electron window: once Playwright holds a request there, it no longer reports the page's requests)
  const HELD = !process.env.CHECK_NO_FULFIL;
  if (HELD)
    await p.route('**/app/rules/*/run', async (route) => {
      await new Promise((done) => setTimeout(done, 1000));
      await route.continue();
    });
  n = reqs.length;
  await p.getByRole('button', { name: /Run now/ }).click();
  await p.waitForTimeout(300);
  if (HELD) ok(/Running/.test(await p.locator('.sd-rule-page__controls .sd-rule-btn--strong').innerText()), 'the button says Running… while the run is out');
  await p.waitForSelector('.sd-rule-run', { timeout: 30000 });
  await p.waitForTimeout(500);
  ok(reqs.slice(n).some((r) => r.method === 'POST' && r.path.endsWith('/run')), 'it’s sent (POST …/run)');
  const runs = (await get(`/rules/${rule.id}/runs`)).runs;
  ok((await p.locator('.sd-rule-run').count()) === runs.length && runs.length > 0, `the run is listed (${(await p.locator('.sd-rule-run').first().innerText()).replace(/\n/g, ' · ')})`);
  await p.screenshot({ path: `${S}/live-rules-run.png` });

  // 6. pause it with the switch
  n = reqs.length;
  await p.locator('.sd-rule-page__switch').click();
  await p.waitForTimeout(800);
  ok(reqs.slice(n).some((r) => r.method === 'PATCH' && r.body.status === 'paused'), 'the switch pauses it (PATCH paused)');
  ok((await one(rule.id)).status === 'paused', 'the backend has it as paused');

  // 7. a reminder, and a request the backend can't make into a rule: its words are shown
  await p.locator('.sd-rule-top__back, [aria-label="Back"]').first().click().catch(() => p.locator('.sd-row', { hasText: 'Rules' }).first().click());
  await p.waitForTimeout(500);
  await make('Plants', 'remind me to water the plants');
  await p.waitForFunction(() => [...document.querySelectorAll('.sd-toast')].some((t) => /Plants/.test(t.textContent)), null, { timeout: 15000 });
  const plants = await one(reqs.filter((r) => r.method === 'POST' && r.path === '/app/rules').at(-1).body.id);
  ok(plants && plants.status === 'draft' && /water the plants/.test(plants.preview?.text ?? ''), `a reminder waits with its preview (${plants?.preview?.text})`);
  // "Change it": a waiting rule can't be changed on the backend (409), so a new one with its words takes its place
  await p.locator('.sd-toast', { hasText: 'Plants' }).getByRole('button', { name: 'See its preview' }).click();
  await p.waitForSelector('.sd-rule-preview');
  await p.getByRole('button', { name: 'Change it' }).click();
  ok((await p.locator('[data-field="instructions"]').inputValue()) === 'remind me to water the plants', 'Change it opens a new rule with its words');
  await p.locator('[data-field="instructions"]').fill('remind me to water the garden');
  await p.getByRole('button', { name: 'Create', exact: true }).click();
  await p.waitForFunction(() => /water the garden/.test(document.querySelector('.sd-rule-preview__text')?.textContent ?? ''), null, { timeout: 15000 });
  const after = (await get('/rules')).rules;
  ok(!after.some((r) => r.id === plants.id) && after.some((r) => r.status === 'draft' && /garden/.test(r.text)), 'the new one replaces it, and its page shows the new preview');
  await p.locator('.sd-rule-top__back, [aria-label="Back"]').first().click().catch(() => p.locator('.sd-row', { hasText: 'Rules' }).first().click());
  await p.waitForTimeout(500);
  // Over the backend's 2,000 characters: the form holds it back itself now, so it never gets to be refused.
  await p.locator('.sd-rules-actions__new').click();
  { const pick = p.getByRole('menuitem', { name: /^Rule/ }); if (await pick.count()) await pick.first().click(); }
  await p.locator('[data-field="name"]').fill('Too long');
  await p.locator('[data-field="instructions"]').fill(`send me ${'watercolor '.repeat(200)}`);
  ok(await p.getByRole('button', { name: 'Create', exact: true }).isDisabled(), 'instructions over the backend’s limit can’t be sent');
  await p.locator('[data-field="instructions"]').fill('x');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  { const leave = p.getByRole('button', { name: /^(Discard|Leave|Don’t save)/ }); if (await leave.count()) await leave.first().click(); }
  ok(!(await p.locator('.sd-rule-card', { hasText: 'Too long' }).count()), 'and no card is made');
  await p.screenshot({ path: `${S}/live-rules-list.png` });

  ok(errs.length === 0, `no errors (${errs.join(' | ')})`);
  await b.close();
})();
