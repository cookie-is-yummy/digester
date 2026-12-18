// The design system page on the stand-in (a mock build, `npx vite build`, served on 4174): opened from Settings ›
// Developer, its sections drawn from the live tokens, what the app uses now under each, its dropdown, its theme
// switch and its toasts, in light and dark.
// Usage: node e2e/mock-design-system.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => {
  if (!c) {
    console.log('FAIL', m);
    process.exitCode = 1;
  } else console.log('ok', m);
};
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
  ok(sections.length === 11, `eleven sections (${sections.join(', ')})`);
  ok((await p.locator('.sd-ds-tier').count()) === 5, 'five text tiers');
  ok((await p.locator('.sd-ds-tier .sd-ds-ratio').count()) === 10, 'each tier shows its contrast on the page and on a card');
  ok((await p.locator('.sd-ds-type__row').count()) === 8, 'eight type steps');
  const shown = await p.locator('.sd-ds-type__row[data-step="body"] .sd-ds-type__sample').evaluate((e) => getComputedStyle(e).fontSize);
  ok(Math.abs(parseFloat(shown) - 10.8 * 1.2) < 0.2, `the body step shows at 10.8 design px (${shown} on screen)`);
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

  // Closing a menu fades it out and never draws it back at full opacity (motion's exit used to, for a frame)
  await dd.click();
  await p.waitForSelector('.sd-menu[data-sd-popover]');
  await p.waitForTimeout(250);
  await p.evaluate(() => {
    window.__fade = [];
    const t0 = performance.now();
    const tick = () => {
      const m = document.querySelector('[data-sd-popover]');
      window.__fade.push(m ? Number(getComputedStyle(m).opacity) : null);
      if (performance.now() - t0 < 450) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await p.mouse.click(1300, 120);
  await p.waitForTimeout(600);
  const fade = await p.evaluate(() => window.__fade);
  const shownFrames = fade.filter((o) => o !== null);
  const rebound = shownFrames.some((o, i) => i > 0 && o > shownFrames[i - 1] + 0.01);
  ok(!rebound && fade.at(-1) === null, `a click outside fades the menu out smoothly, then removes it (${shownFrames.map((o) => o.toFixed(2)).join(' ')})`);

  // One hover: a sidebar-style row, a menu item and a ghost button take the same tint
  const hoverOf = async (sel) => {
    const el = p.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    await el.hover();
    await p.waitForTimeout(250);
    return el.evaluate((e) => getComputedStyle(e).backgroundColor);
  };
  const hovers = [await hoverOf('.sd-ds-state-row'), await hoverOf('.sd-ds-states__menu .sd-menu__item'), await hoverOf('.sd-ds-states__buttons .sd-btn--ghost')];
  ok(new Set(hovers).size === 1, `a row, a menu item and a ghost button share one hover (${hovers[0]})`);

  // Soft status tints, with text that passes on them; the bigger switch and badge
  ok((await p.locator('.sd-ds-soft').count()) === 4, 'each status colour shows its soft tint');
  const softGrades = await p.locator('.sd-ds-soft .sd-badge').allInnerTexts();
  ok(
    softGrades.every((g) => g === 'AA'),
    `text on each soft tint passes 4.5 (${softGrades.join(', ')})`,
  );
  const sw = await p
    .locator('#sd-ds-controls .sd-switch--md .sd-switch__track')
    .first()
    .evaluate((e) => e.getBoundingClientRect().height);
  ok(Math.abs(sw - 16.5 * 1.2) < 0.5, `the system switch is a step up (${sw.toFixed(1)}px tall)`);
  const badge = await p
    .locator('#sd-ds-controls .sd-badge')
    .first()
    .evaluate((e) => e.getBoundingClientRect().height);
  ok(Math.abs(badge - 16 * 1.2) < 0.5, `badges are 16 design px tall (${badge.toFixed(1)}px)`);

  // Fields: the focus line is the soft one
  const field = p.locator('#sd-ds-fields .sd-input').first();
  await field.click();
  await p.waitForTimeout(350);
  const line = await field.evaluate((e) => getComputedStyle(e).boxShadow);
  ok(/0\.22\)/.test(line), `a field being typed in has the soft line (${line})`);

  // The sample page: the pieces together
  const sample = p.locator('.sd-sample');
  await sample.scrollIntoViewIfNeeded();
  ok((await sample.locator('.sd-sample__run').count()) >= 4, 'the sample page lists its runs');
  await sample.locator('.sd-sample__run').nth(1).click();
  ok((await sample.locator('.sd-sample__run').nth(1).getAttribute('aria-current')) === 'true', 'a run, clicked, is the selected one');
  const heights = await sample.locator('.sd-sample__suggestion').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  ok(new Set(heights).size === 1, `the suggested cards are one height (${heights.join(', ')})`);
  await sample.getByRole('button', { name: 'Save changes' }).click();
  await p.waitForTimeout(300);
  ok((await p.locator('.sd-toast', { hasText: 'Changes saved' }).count()) === 1, 'the sample page’s Save shows a toast');

  // A toast
  await p.getByRole('button', { name: 'A toast with Undo' }).click();
  await p.waitForTimeout(300);
  ok((await p.locator('.sd-toast', { hasText: 'Board deleted' }).count()) === 1, 'a toast shows, with its Undo');

  await p.evaluate(() => document.querySelector('.sd-ds').scrollTo(0, 0));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}/design-system-light-top.png` });
  for (const id of ['colours', 'states', 'type', 'buttons', 'dropdowns', 'fields', 'controls', 'feedback', 'shape', 'sample']) {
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
  for (const id of ['colours', 'buttons', 'sample']) {
    await p.locator(`#sd-ds-${id}`).evaluate((e) => e.scrollIntoView());
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${S}/design-system-dark-${id}.png` });
  }
  await p.locator('.sd-ds__head .sd-select').click();
  await p.getByRole('menuitemradio', { name: 'Light' }).click();

  ok(errs.length === 0, `no errors on the page${errs.length ? `: ${errs.join(' | ')}` : ''}`);
  await b.close();
})();
