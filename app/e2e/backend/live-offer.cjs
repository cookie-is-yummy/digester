// A task the chat offers without being asked (search-loop A-058), against the real backend with a made-up
// model and MVP_BRAIN_SUGGEST=1: the card under the answer, the editor it opens, and that nothing exists before Create.
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = BACK + '/app';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const idle = (p) => p.waitForFunction(() => !document.querySelector('.sd-response[aria-busy]'), null, { timeout: 60000 });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const posts = [];
  p.on('request', (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/app/rules' && posts.push(JSON.parse(r.postData() || '{}')));
  const tasks = () => p.evaluate(async (api) => (await (await fetch(`${api}/rules`)).json()).rules.filter((r) => r.kind === 'task'), API);
  await p.goto(APP);
  await p.waitForTimeout(800);
  const before = (await tasks()).length;

  // 1. a goal is stated and nothing is asked for: the answer, then the offer under it
  await p.click('.sd-prompt__input');
  await p.keyboard.type('I need to find inspiration for my upcoming final essay for philosophy, due on 18 December');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400);
  await idle(p);
  await p.waitForSelector('.sd-answer-offer', { timeout: 10000 }).catch(() => undefined);
  const card = p.locator('.sd-answer-offer');
  const label = await card.locator('.sd-answer-rule__title').innerText().catch(() => '');
  ok(/^Want a look through your history each day until 18 December for “inspiration for my upcoming final essay”\?$/.test(label), `the offer is under the answer (${label})`);
  ok(await p.locator('.sd-response').first().innerText().then((t) => t.includes('Watercolor portrait lesson 1') && !t.includes('Want a look')), 'the answer itself says nothing of it');
  ok((await tasks()).length === before && posts.length === 0, 'nothing is set up by the offer');

  // 2. the card is still there after a reload (the turn is kept with its offer)
  await p.reload();
  await p.waitForTimeout(1500);
  const again = await p.locator('.sd-answer-offer').count();
  if (!again) { // the chat is not the one on screen after a reload: open it from the sidebar
    await p.locator('.sd-row', { hasText: /final essay/i }).first().click().catch(() => undefined);
    await p.waitForTimeout(1200);
  }
  ok(await p.locator('.sd-answer-offer').count() === 1, 'the offer is kept with the turn');

  // 3. "Set it up" opens the task editor with the draft; still nothing exists
  await p.locator('.sd-answer-offer').getByRole('button', { name: 'Set it up', exact: true }).click();
  await p.waitForTimeout(600);
  const until = p.locator('.sd-rule-editor__until input');
  ok(await until.inputValue().catch(() => '') === '2026-12-18', 'the editor shows the last day it runs');
  ok(await p.locator('input, textarea').evaluateAll((els) => els.some((e) => /^Inspiration for my upcoming final essay/.test(e.value))), 'the draft’s title is filled in');
  ok(await p.locator('textarea').evaluateAll((els) => els.some((e) => /^Look through my history for things that help with this: inspiration for my upcoming final essay\./.test(e.value))), 'and what it would do, in plain words');
  ok((await tasks()).length === before && posts.length === 0, 'opening the editor makes nothing');

  // 4. Create is the yes: the task is made, with its last day
  await p.getByRole('button', { name: 'Create', exact: true }).click();
  await p.waitForTimeout(1200);
  const made = (await tasks()).find((t) => /final essay/.test(t.title));
  ok(posts.length === 1 && posts[0].kind === 'task' && posts[0].until === '2026-12-18', `one task is asked for, with its last day (${posts.length} sent)`);
  ok(!!made && made.status === 'active' && made.until === '2026-12-18' && made.permission === 'manual', `it is kept and active (${made ? made.title : 'not made'})`);
  await b.close();
})();
