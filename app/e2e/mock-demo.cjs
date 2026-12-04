// The demo accounts on the stand-in (a mock build, `npx vite build`, served on 4174): Settings › Demo lists them,
// picking one loads the page as that account, and each one's chats, context, rules, boards, history and self-feed are
// its own. Then "Start this demo again", and back to the person's own account.
// Usage: node e2e/mock-demo.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const DEMOS = [
  { id: 'art', label: 'Art student' },
  { id: 'markets', label: null },
  { id: 'streamer', label: null },
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils|frame-ancestors|Refused to/.test(m.text()) && errs.push(m.text()));
  await p.goto(APP);
  await p.waitForTimeout(800);
  const own = (await p.locator('.sd-account__name').innerText()).trim();
  const sidebar = p.locator('.sd-sidebar');
  const nav = (name) => sidebar.locator('.sd-row__main').filter({ hasText: new RegExp(`^${name}`) }).first();

  const openDemo = async () => {
    await p.locator('.sd-account__row button').click();
    await p.getByRole('menu', { name: 'Account' }).getByRole('menuitem', { name: /^Settings/ }).click();
    const dialog = p.getByRole('dialog', { name: 'Settings' });
    await dialog.getByRole('searchbox', { name: 'Search settings' }).fill('demo');
    await dialog.getByRole('button', { name: 'Demo' }).first().click().catch(() => undefined);
    await dialog.getByRole('searchbox', { name: 'Search settings' }).fill('');
    await dialog.getByRole('button', { name: 'Demo' }).first().click();
    return dialog;
  };

  for (const demo of DEMOS) {
    const dialog = await openDemo();
    const radios = dialog.getByRole('radio');
    ok((await radios.count()) === DEMOS.length + 1, `Settings › Demo lists your account and ${DEMOS.length} demos`);
    const card = dialog.locator(`[data-account="${demo.id}"]`);
    demo.label = demo.label ?? (await card.locator('.sd-settings__label').innerText()).split('\n')[0].trim();
    await Promise.all([p.waitForEvent('load'), card.click()]);
    await p.waitForTimeout(900);
    ok((await p.locator('.sd-account__name').innerText()).trim() === demo.label, `${demo.id}: the sidebar shows “${demo.label}”`);
    ok(/Demo/.test(await p.locator('.sd-account__row').innerText()), `${demo.id}: marked as a demo`);
    const chats = await sidebar.locator('.sd-chat-item').count();
    ok(chats >= 10, `${demo.id}: the sidebar lists its chats (${chats})`);
    await p.screenshot({ path: `${S}/mock-demo-${demo.id}-home.png` });

    // A chat with turns: the first plain chat in Recents that has an answer.
    const rows = sidebar.locator('.sd-chat-item');
    let answered = false;
    for (let i = 0; i < Math.min(await rows.count(), 14) && !answered; i++) {
      const row = rows.nth(i);
      if (/Scroll session|Saved to a board/.test(await row.innerText())) continue;
      await row.locator('.sd-row__main').click();
      await p.waitForTimeout(500);
      answered = (await p.locator('.sd-response').count()) > 0;
    }
    ok(answered, `${demo.id}: a chat opens with its answers`);
    if (answered) {
      ok((await p.locator('.sd-response .sd-cite, .sd-response [class*="cite"]').count()) > 0, `${demo.id}: the answer cites its sources`);
      await p.screenshot({ path: `${S}/mock-demo-${demo.id}-chat.png` });
    }

    // Personal context
    await nav('Context').click();
    await p.waitForTimeout(600);
    const context = await p.locator('main').innerText();
    ok(context.length > 800, `${demo.id}: the context page has its lines`);
    await p.screenshot({ path: `${S}/mock-demo-${demo.id}-context.png` });

    // Rules
    await nav('Rules').click();
    await p.waitForTimeout(600);
    ok((await p.locator('main').innerText()).length > 400, `${demo.id}: the rules page lists its rules`);
    await p.screenshot({ path: `${S}/mock-demo-${demo.id}-rules.png` });

    // Boards: the first opens with things on it.
    await nav('Boards').click();
    await p.waitForTimeout(600);
    const boardCard = p.locator('main .sd-board-tile__open').first();
    ok((await boardCard.count()) === 1, `${demo.id}: the boards page shows its boards`);
    await boardCard.click();
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${S}/mock-demo-${demo.id}-board.png` });

    // History
    await nav('History').click();
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${S}/mock-demo-${demo.id}-history.png` });

    // A scroll session finds its own items.
    const scrollRow = sidebar.locator('.sd-chat-item').filter({ hasText: 'Scroll session' }).first();
    await scrollRow.locator('.sd-row__main').click();
    await p.locator('button.sd-carousel__card:not(.sd-carousel__card--skeleton)').first().waitFor({ timeout: 12000 }).catch(() => undefined);
    await p.waitForTimeout(600);
    const found = await p.locator('button.sd-carousel__card:not(.sd-carousel__card--skeleton)').count();
    ok(found >= 3, `${demo.id}: a scroll session shows items from its history (${found})`);
    await p.screenshot({ path: `${S}/mock-demo-${demo.id}-scroll.png` });
  }

  // Start the demo again, then back to the person's own account.
  const dialog = await openDemo();
  ok((await dialog.getByRole('button', { name: /Reset/ }).count()) === 1, 'a demo can be started again');
  await Promise.all([p.waitForEvent('load'), dialog.getByRole('button', { name: /Reset/ }).click()]);
  await p.waitForTimeout(600);
  const back = await openDemo();
  await Promise.all([p.waitForEvent('load'), back.locator('[data-account="you"]').click()]);
  await p.waitForTimeout(800);
  ok((await p.locator('.sd-account__name').innerText()).trim() === own, 'back to your own account');
  ok(errs.length === 0, `no errors (${errs.slice(0, 3).join(' | ')})`);
  await b.close();
})();
