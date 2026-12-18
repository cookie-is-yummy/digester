// The Rules page on the stand-in (a mock build, `npx vite build`, served on 4174), on the design system (A-013 F73):
// the page title at the display step, the toolbar of system buttons (shared with Projects and Boards), a rule's page
// with the primary button and the larger switch, and the editor's fields, dropdowns and buttons.
// Usage: node e2e/mock-rules.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => {
  if (!c) {
    console.log('FAIL', m);
    process.exitCode = 1;
  } else console.log('ok', m);
};
const css = (loc, prop) => loc.evaluate((e, k) => getComputedStyle(e)[k], prop);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils/.test(m.text()) && errs.push(m.text()));
  await p.goto(APP);
  await p.waitForTimeout(800);
  const nav = async (name) => {
    await p
      .locator('.sd-sidebar')
      .getByRole('button', { name: new RegExp('^' + name) })
      .first()
      .click();
    await p.waitForTimeout(700);
  };
  await nav('Rules');
  await p.waitForSelector('.sd-rules__heading');
  // The title at the display step, as Plugins'.
  const ruleTitle = await css(p.locator('.sd-rules__heading'), 'fontSize');
  await nav('Plugins');
  const pluginTitle = await css(p.locator('.sd-plugins__heading').first(), 'fontSize');
  ok(ruleTitle === pluginTitle, `the title is the display step, as Plugins’ (${ruleTitle})`);
  await nav('Rules');

  // The toolbar: ghost icon buttons and the primary "New …".
  const bar = p.locator('.sd-rules-actions');
  ok((await bar.locator('.sd-btn--ghost.sd-btn--icon').count()) >= 3, 'search, filter and sort are ghost icon buttons');
  ok((await bar.locator('.sd-btn--primary', { hasText: /^New (task|rule)/ }).count()) === 1, '“New task” is the primary button');
  await bar.locator('.sd-btn--primary').click();
  await p.waitForTimeout(300);
  ok((await bar.locator('.sd-btn--primary[data-open]').count()) === 1, 'its menu opens from it');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}/mock-rules.png` });

  // A rule's page.
  await p.locator('[class*=rule-card]').first().click();
  await p.waitForSelector('.sd-rule-page__column');
  ok((await p.locator('.sd-rule-page .sd-btn--primary', { hasText: 'Run now' }).count()) === 1, '“Run now” is the primary button');
  ok((await p.locator('.sd-rule-page .sd-switch--md').count()) === 1, 'its on and off is the larger switch');
  await p.screenshot({ path: `${S}/mock-rule.png` });

  // The editor.
  await p.locator('.sd-rule-side__block--edit').first().click();
  await p.waitForSelector('.sd-rule-form');
  ok((await p.locator('.sd-rule-form input.sd-input').count()) >= 1, 'the name is the system’s field');
  ok((await p.locator('.sd-rule-form .sd-select').count()) >= 1, 'the choices are the system’s dropdowns');
  ok((await p.locator('.sd-btn--primary', { hasText: /^Save/ }).count()) === 1, '“Save” is the primary button');
  await p.locator('.sd-rule-form .sd-select').first().click();
  await p.waitForTimeout(300);
  ok((await p.getByRole('menu').count()) === 1, 'a dropdown opens the app’s own menu');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${S}/mock-rule-editor.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);

  // Projects shares the toolbar.
  await nav('Projects');
  ok((await p.locator('.sd-rules-actions .sd-btn--primary', { hasText: 'New project' }).count()) === 1, 'Projects’ “New project” is the same primary button');
  ok((await p.locator('.sd-rules-actions .sd-btn--ghost.sd-btn--icon').count()) >= 1, 'and its tools the same icon buttons');
  console.log('errors', JSON.stringify(errs));
  ok(errs.length === 0, 'no errors on the page');
  await b.close();
})();
