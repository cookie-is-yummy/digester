// A-013 F19–F23 on the stand-in (a mock build, `npx vite build`, served on 4174): the history's own switch, the guide, parts sent together, the Google OK, costs.
// Usage: node e2e/mock-imports.cjs <folder for screenshots and its made-up files>
const { chromium } = require('playwright');
const fs = require('fs');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => {
  if (!c) {
    console.log('FAIL', m);
    process.exitCode = 1;
  } else console.log('ok', m);
};
(async () => {
  fs.writeFileSync(`${S}/takeout-1.zip`, 'PK'.repeat(4000));
  fs.writeFileSync(`${S}/takeout-2.zip`, 'PK'.repeat(3000));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils/.test(m.text()) && errs.push(m.text()));
  await p.goto(APP);
  await p.evaluate(() => localStorage.setItem('sd.settings.showCosts', 'true'));
  await p.reload();
  await p.waitForTimeout(800);
  await p.locator('.sd-row', { hasText: 'Plugins' }).first().click();
  await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Open Instagram' }).first().click();
  await p.waitForSelector('.sd-plugin-steps');
  // F21: the plugin's Disable (the service) and the history's own switch
  await p.getByRole('button', { name: 'More for Instagram' }).click();
  ok((await p.getByRole('menuitem', { name: 'Disable' }).count()) === 1, 'the header offers Disable (the service)');
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Connection options for Instagram' }).click();
  await p.getByRole('menuitem', { name: 'Turn off this history' }).click();
  await p.waitForSelector('text=Turn off your Instagram history?');
  ok(true, 'turning off its history warns first');
  await p.screenshot({ path: `${S}/mock-history-dialog.png` });
  await p.getByRole('button', { name: 'Turn it off' }).click();
  await p.waitForSelector('text=History off');
  ok((await p.getByRole('button', { name: 'Turn it back on' }).count()) === 1, '"History off", and a button to turn it back on');
  await p.screenshot({ path: `${S}/mock-history-off.png` });
  await p.getByRole('button', { name: 'Turn it back on' }).click();
  await p.waitForTimeout(500);
  ok((await p.getByText('History off').count()) === 0, 'back on');
  // the guide
  ok((await p.getByRole('button', { name: 'How to get your file' }).count()) === 1, 'the guide is on the page');
  if ((await p.getByRole('button', { name: 'How to get your file' }).getAttribute('aria-expanded')) === 'false')
    await p.getByRole('button', { name: 'How to get your file' }).click();
  await p.waitForTimeout(300);
  ok((await p.locator('a[href^="https://accountscenter.instagram.com"]', { hasText: 'Open Accounts Center' }).count()) === 1, 'its link to where the export is asked for');
  await p.screenshot({ path: `${S}/mock-guide.png` });
  // YouTube: two parts at once, the Google OK, costs
  await p.getByRole('button', { name: 'Plugins' }).first().click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Open YouTube' }).first().click();
  await p.waitForSelector('.sd-plugin-steps');
  ok(
    (await p.locator('a[href="https://takeout.google.com/"]', { hasText: 'Open Google Takeout' }).count()) +
      (await p.getByRole('button', { name: 'How to get your file' }).count()) >=
      1,
    'YouTube has the Takeout guide',
  );
  const c = p.waitForEvent('filechooser');
  // Its Takeout is already in on the stand-in, so the next file goes through "Add another import".
  ok((await p.locator('.sd-plugin-step button', { hasText: /^Send/ }).count()) === 0, 'a done import step keeps its words, not a second send button');
  await p.getByRole('button', { name: 'Add another import' }).click();
  await (await c).setFiles([`${S}/takeout-1.zip`, `${S}/takeout-2.zip`]);
  await p.waitForSelector('text=/Sending [12] of 2 files/', { timeout: 4000 }).then(
    () => ok(true, 'the parts go one after another'),
    () => ok(false, 'the parts go one after another'),
  );
  await p.locator('.sd-import .sd-plugin-step__title', { hasText: /^Brought in on/ }).waitFor({ timeout: 30000 });
  ok((await p.locator('.sd-import').count()) === 1, 'one job for both parts');
  if (await p.getByRole('button', { name: 'Show the steps' }).count()) await p.getByRole('button', { name: 'Show the steps' }).click();
  await p.waitForTimeout(400);
  ok((await p.getByText('Skipped: no consent to Google').count()) === 2, 'the video stages wait on Google');
  ok(/\$0\.\d+ in all/.test(await p.locator('.sd-import .sd-plugin-step__text').innerText()), 'costs: the job in all');
  ok((await p.locator('.sd-import-stage__meta', { hasText: '$' }).count()) >= 1, 'costs: beside its stages');
  await p.screenshot({ path: `${S}/mock-consent.png` });
  await p.getByRole('button', { name: 'Allow and run them' }).click();
  await p.waitForFunction(() => !document.body.innerText.includes('no consent to Google') && /Brought in on/.test(document.body.innerText), null, { timeout: 20000 });
  ok((await p.getByRole('button', { name: 'Allow and run them' }).count()) === 0, 'allowed: the video stages ran');
  await p.screenshot({ path: `${S}/mock-consent-done.png` });
  // 18 Dec: once one import is in, "Add another import"; each import keeps its own card; Refresh while one runs
  ok((await p.getByRole('button', { name: 'Add another import' }).count()) === 1, '"Add another import" once one is in');
  ok((await p.locator('.sd-plugin-step button', { hasText: /^Send/ }).count()) === 0, 'the first send step is gone');
  const c2 = p.waitForEvent('filechooser');
  await p.getByRole('button', { name: 'Add another import' }).click();
  await (await c2).setFiles([`${S}/takeout-2.zip`]);
  await p.waitForSelector('.sd-import__refresh', { timeout: 8000 }).then(
    () => ok(true, 'Refresh while it brings things in'),
    () => ok(false, 'Refresh while it brings things in'),
  );
  ok(/^\d\/\d+$/.test(await p.locator('.sd-import-now__count').first().innerText()), 'a running import shows the step it is on ("n/m")');
  ok((await p.locator('.sd-import').first().locator('.sd-import-stage').count()) === 0, 'its steps folded while it runs');
  await p.screenshot({ path: `${S}/mock-refresh.png` });
  await p.locator('.sd-import').first().getByRole('button', { name: 'Show all steps' }).click();
  await p.waitForTimeout(300);
  ok((await p.locator('.sd-import').first().locator('.sd-import-stage').count()) > 3, '"Show all steps" opens the list');
  await p.screenshot({ path: `${S}/mock-running-open.png` });
  await p.locator('.sd-import').first().getByRole('button', { name: 'Hide the steps' }).click();
  await p.waitForTimeout(500);
  ok((await p.locator('.sd-import').first().locator('.sd-import-stage').count()) === 0, 'and folds it again');
  if (await p.locator('.sd-import__refresh').count())
    await p
      .locator('.sd-import__refresh')
      .first()
      .click()
      .catch(() => {});
  await p.waitForFunction(() => document.querySelectorAll('.sd-import').length === 2 && !document.querySelector('.sd-import__refresh'), null, { timeout: 30000 }).catch(() => {});
  ok((await p.locator('.sd-import').count()) === 2, 'two imports, two cards');
  ok((await p.getByRole('button', { name: 'Add another import' }).count()) === 1, '"Add another import" stays under them');
  await p.screenshot({ path: `${S}/mock-two-imports.png`, fullPage: true });
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
