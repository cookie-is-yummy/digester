// The design system page on the stand-in (a mock build, `npx vite build`, served on 4174): opened from Settings ›
// Developer, its sections drawn from the live tokens, what the app uses now under each, its dropdown, its theme
// switch and its toasts, in light and dark.
// Usage: node e2e/mock-design-system.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils/.test(m.text()) && errs.push(m.text()));
  await p.goto(APP);
  await p.waitForTimeout(800);

  // Settings › Developer › Design system › Open
  await p.locator('.sd-account__row button').click();
  await p.getByRole('menuitem', { name: /^Settings/ }).click();
  const dialog = p.getByRole('dialog', { name: 'Settings' });
  await dialog.locator('.sd-settings__nav-item', { hasText: 'Developer' }).click();
  const row = dialog.locator('.sd-settings__row', { hasText: 'Design system' });
  ok((await row.count()) === 1, 'Settings › Developer lists “Design system”');
  await row.getByRole('button', { name: 'Open' }).click();
  await p.waitForSelector('.sd-ds');
  await dialog.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  ok((await dialog.count()) === 0, '“Open” closes Settings for the page');
  ok((await p.locator('.sd-ds__title').innerText()) === 'Design system', 'the page is titled “Design system”');

  const sections = await p.locator('.sd-ds__section-title').allInnerTexts();
  ok(sections.length === 9, `nine sections (${sections.join(', ')})`);
  ok((await p.locator('.sd-ds-tier').count()) === 5, 'five text tiers');
  ok((await p.locator('.sd-ds-ratio').count()) === 10, 'each tier shows its contrast on the page and on a card');
  ok((await p.locator('.sd-ds-type__row').count()) === 8, 'eight type steps');
  const shown = await p.locator('.sd-ds-type__row[data-step="body"] .sd-ds-type__sample').evaluate((e) => getComputedStyle(e).fontSize);
  ok(Math.abs(parseFloat(shown) - 10.4 * 1.2) < 0.2, `the body step shows at 10.4 design px (${shown} on screen)`);
  ok((await p.locator('.sd-ds-found').count()) > 40, 'the sizes the app uses now are listed under their steps');
  ok(/Every token read is defined/.test(await p.locator('.sd-ds__intro').first().innerText()), 'no token is read without being defined');

  // A size opens to show where it is set
  const first = p.locator('.sd-ds-type__row[data-step="body"] .sd-ds-found').first();
  await first.locator('summary').click();
  ok((await first.locator('.sd-ds-found__uses li').count()) > 0, 'a size opens to the rules that set it');

  // What the app draws now, beside the proposal
  ok((await p.locator('#sd-ds-buttons .sd-btn').count()) >= 20, 'buttons: four kinds by sizes, icon and disabled');
  ok((await p.locator('#sd-ds-buttons .sd-ds-specimen').count()) >= 6, 'buttons the app draws now, live');
  ok((await p.locator('#sd-ds-dropdowns .sd-ds-specimen').count()) >= 4, 'dropdowns the app draws now, live');
  ok((await p.locator('#sd-ds-fields .sd-ds-specimen').count()) >= 3, 'fields the app draws now, live');

  // The dropdown opens the app's own menu and takes a choice
  const dd = p.locator('#sd-ds-dropdowns .sd-select').first();
  await dd.click();
  await p.getByRole('menuitemradio', { name: 'Last month' }).click();
  ok(/Last month/.test(await dd.innerText()), 'the dropdown takes a choice from its menu');

  // A toast
  await p.getByRole('button', { name: 'A toast with Undo' }).click();
  await p.waitForTimeout(300);
  ok((await p.locator('.sd-toast', { hasText: 'Board deleted' }).count()) === 1, 'a toast shows, with its Undo');

  await p.evaluate(() => document.querySelector('.sd-ds').scrollTo(0, 0));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}/design-system-light-top.png` });
  for (const id of ['type', 'buttons', 'dropdowns', 'fields', 'controls', 'feedback', 'shape']) {
    await p.locator(`#sd-ds-${id}`).evaluate((e) => e.scrollIntoView());
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${S}/design-system-light-${id}.png` });
  }

  // Dark, from the page's own theme dropdown
  await p.evaluate(() => document.querySelector('.sd-ds').scrollTo(0, 0));
  await p.locator('.sd-ds__head .sd-select').click();
  await p.getByRole('menuitemradio', { name: 'Dark' }).click();
  await p.waitForTimeout(400);
  ok((await p.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'the page’s theme dropdown turns the app dark');
  const ratioLight = await p.locator('.sd-ds-tier').first().locator('.sd-ds-ratio').first().innerText();
  ok(/\d/.test(ratioLight), `contrast is read again in dark (${ratioLight.replace(/\s+/g, ' ')})`);
  await p.screenshot({ path: `${S}/design-system-dark-top.png` });
  for (const id of ['type', 'buttons', 'feedback']) {
    await p.locator(`#sd-ds-${id}`).evaluate((e) => e.scrollIntoView());
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${S}/design-system-dark-${id}.png` });
  }
  await p.locator('.sd-ds__head .sd-select').click();
  await p.getByRole('menuitemradio', { name: 'Light' }).click();

  ok(errs.length === 0, `no errors on the page${errs.length ? `: ${errs.join(' | ')}` : ''}`);
  await b.close();
})();
