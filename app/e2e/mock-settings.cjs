// The account menu and Settings on the stand-in (a mock build, `npx vite build`, served on 4174): the menu's items,
// Settings opened from it and by its shortcuts, a name that reaches the sidebar, the search, a switch kept, a button
// that leaves for a page, the theme (dark, and the system's), and the New page's recent boards.
// Usage: node e2e/mock-settings.cjs <folder for screenshots>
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
  const dialog = p.getByRole('dialog', { name: 'Settings' });

  // The New page's cards are the latest boards; "View all" opens Boards.
  ok((await p.locator('.sd-recent-sessions__title').innerText()) === 'Recent boards', 'the New page lists “Recent boards”');
  ok((await p.locator('.sd-recent-sessions .sd-board-preview').count()) === 2, 'each card shows its board’s own preview');
  await p.locator('.sd-recent-sessions__view-all').click();
  await p.waitForSelector('.sd-rules-actions__new', { timeout: 5000 });
  ok(true, '“View all” opens the Boards page');

  // The account menu
  await p.locator('.sd-account__row button').click();
  const menu = p.getByRole('menu', { name: 'Account' });
  await menu.waitFor();
  const items = (await menu.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim());
  const want = ['Settings', 'Keyboard shortcuts', 'Usage', 'Your data', 'Language', 'Learn more', 'Upgrade plan', 'Connect your AI agent', 'Get apps and extensions', 'Log out'];
  ok(want.every((w) => items.includes(w)), `the menu has its items (${items.join(', ')})`);
  ok(!items.some((i) => /Get help|Send feedback|guest passes|changelog|API keys/.test(i)), 'and none of the ones left out');
  ok((await menu.innerText()).includes('you@example.com'), 'the account’s email is at its top');
  await p.screenshot({ path: `${S}/mock-settings-menu.png` });
  await menu.getByRole('menuitem', { name: /Log out/ }).click();
  await p.waitForTimeout(300);
  ok(/nothing to log out of yet/.test(await p.locator('body').innerText()), 'Log out says why it does nothing yet');

  // Settings from the menu
  await p.locator('.sd-account__row button').click();
  await menu.getByRole('menuitem', { name: /^Settings/ }).click();
  await dialog.waitFor();
  ok((await dialog.locator('.sd-settings__title').innerText()) === 'Account', 'Settings opens on Account');
  await dialog.getByRole('textbox', { name: 'Full name' }).fill('Sam');
  await p.waitForTimeout(200);
  ok((await p.locator('.sd-account__name').innerText()).trim() === 'Sam', 'a full name typed in Settings is the sidebar’s');
  await dialog.getByRole('textbox', { name: 'Full name' }).fill('');

  // On the design system: its one dropdown (never the browser's list), its type steps, its one selected tint
  ok((await dialog.locator('select').count()) === 0, 'no browser list: a choice is the design system’s dropdown');
  await dialog.getByRole('button', { name: /What best describes your work/ }).click();
  await p.getByRole('menuitemradio', { name: 'Student' }).or(p.getByRole('menuitem', { name: 'Student' })).first().click();
  await p.waitForTimeout(200);
  ok((await p.evaluate(() => localStorage.getItem('sd.settings.work'))) === 'Student'.toLowerCase(), 'a choice made in its menu is kept');
  ok(/Student/.test(await dialog.getByRole('button', { name: /What best describes your work/ }).innerText()), 'and shows on the dropdown');
  const font = await dialog.locator('.sd-settings__label').first().evaluate((e) => getComputedStyle(e).fontSize);
  const body = await p.evaluate(() => { const e = document.createElement('span'); e.className = 'sd-type--body'; document.body.append(e); const f = getComputedStyle(e).fontSize; e.remove(); return f; });
  ok(font === body, `a row’s label is the body step (${font})`);
  const tint = await dialog.locator('.sd-settings__nav-item[aria-current]').evaluate((e) => getComputedStyle(e).backgroundColor);
  ok(/0\.09\)$/.test(tint), `the chosen section takes the one selected tint (${tint})`);

  // Where you're logged in: this device's row with its location and sign-in date, and "Log out of all devices" by the title
  const heads = await dialog.locator('.sd-settings__tr--head [role=columnheader]').allInnerTexts();
  ok(heads.join() === 'Device,Location,Signed in,Last active', `the devices list has a location and when it signed in (${heads.join(', ')})`);
  ok((await dialog.locator('.sd-settings__group-head', { hasText: 'Where you’re logged in' }).getByRole('button', { name: 'Log out of all devices' }).count()) === 1, '“Log out of all devices” sits by its title');
  ok(!/listed here once you sign in/.test(await dialog.innerText()), 'and no line about other devices');

  // The search
  await dialog.getByRole('searchbox', { name: 'Search settings' }).fill('autoplay');
  const auto = dialog.getByRole('switch', { name: /Autoplay videos and audio/ });
  ok((await auto.count()) === 1 && (await dialog.locator('.sd-settings__found-in').allInnerTexts()).join() === 'Feed and playback', 'the search finds Autoplay, under Feed and playback');
  const was = (await auto.getAttribute('aria-checked')) === 'true';
  await auto.click();
  ok((await p.evaluate(() => localStorage.getItem('sd.settings.autoplay'))) === String(!was), 'its switch is kept');
  await p.screenshot({ path: `${S}/mock-settings-search.png` });
  await dialog.getByRole('searchbox', { name: 'Search settings' }).fill('zzzz');
  ok(/No setting matches/.test(await dialog.innerText()), 'a search that finds nothing says so');
  await dialog.getByRole('searchbox', { name: 'Search settings' }).fill('');

  // The Plugins section wears the sidebar's own Plugins icon
  const navIcon = await dialog.locator('.sd-settings__nav-item', { hasText: 'Plugins' }).locator('svg').evaluate((e) => e.innerHTML);
  const sideIcon = await p.locator('nav, aside').getByText('Plugins', { exact: true }).first().locator('xpath=ancestor::button[1]').locator('svg').first().evaluate((e) => e.innerHTML);
  ok(navIcon === sideIcon, 'the Plugins section has the sidebar’s Plugins icon');

  // The theme: dark, then the system's
  await dialog.locator('.sd-settings__nav-item', { hasText: 'Appearance' }).click();
  await p.evaluate(() => {
    window.__reveals = 0;
    new MutationObserver(() => 'themeReveal' in document.documentElement.dataset && window.__reveals++).observe(document.documentElement, { attributes: true });
  });
  await dialog.getByRole('radio', { name: 'Dark' }).click();
  await p.waitForTimeout(700);
  ok((await p.evaluate(() => window.__reveals)) > 0 && !(await p.evaluate(() => 'themeReveal' in document.documentElement.dataset)), 'a new theme spreads out from the choice, and the reveal ends');
  const theme = () => p.evaluate(() => document.documentElement.dataset.theme);
  const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok((await theme()) === 'dark' && (await bg()) === 'rgb(27, 23, 21)', 'Dark turns the page dark');
  ok((await p.evaluate(() => localStorage.getItem('sd.settings.theme'))) === 'dark', 'and is kept');
  await p.screenshot({ path: `${S}/mock-settings-dark.png` });
  await p.emulateMedia({ colorScheme: 'light' });
  await dialog.getByRole('radio', { name: 'Match system' }).click();
  await p.waitForTimeout(700); // the new theme is put on once the reveal has caught the page
  ok((await theme()) === 'light', 'Match system, with the system light, is light');
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.waitForTimeout(100);
  ok((await theme()) === 'dark', 'and turns dark when the system does');
  await p.reload();
  await p.waitForTimeout(600);
  ok((await theme()) === 'dark', 'and opens dark after a reload');
  await p.emulateMedia({ colorScheme: 'light' });
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+,' : 'Control+,');
  await dialog.waitFor();
  await dialog.locator('.sd-settings__nav-item', { hasText: 'Appearance' }).click();
  await dialog.getByRole('radio', { name: 'Light' }).click();
  await p.waitForTimeout(700);
  ok((await theme()) === 'light' && (await bg()) === 'rgb(252, 251, 249)', 'Light turns it back');

  // A setting that isn't built yet is shown, and can't be used
  await dialog.locator('.sd-settings__nav-item', { hasText: 'Notifications' }).click();
  ok((await dialog.getByRole('switch').first().isDisabled()) && (await dialog.locator('.sd-settings__soon').count()) > 0, 'what isn’t built yet says “Soon” and can’t be used');

  // A button that leaves Settings for a page of the app
  await dialog.locator('.sd-settings__nav-item', { hasText: 'Plugins' }).click();
  await dialog.getByRole('button', { name: 'Open' }).click();
  await p.waitForTimeout(500);
  ok((await dialog.count()) === 0 && (await p.locator('.sd-plugins').count()) > 0, '“Open” closes Settings for the Plugins page');

  // The shortcuts
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+,' : 'Control+,');
  await dialog.waitFor();
  ok((await dialog.locator('.sd-settings__title').innerText()) === 'Account', 'Mod+, opens Settings');
  await p.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+/' : 'Control+/');
  await dialog.waitFor();
  ok((await dialog.locator('.sd-settings__title').innerText()) === 'Keyboard shortcuts', 'Mod+/ opens the keyboard shortcuts');
  ok((await dialog.locator('.sd-settings__shortcut', { hasText: 'Rectangle' }).count()) === 1, 'a board tool’s key is listed, from the toolbar’s own list');
  await p.screenshot({ path: `${S}/mock-settings-shortcuts.png` });

  ok(errs.length === 0, `no errors (${errs.join(' | ')})`);
  await b.close();
})();
