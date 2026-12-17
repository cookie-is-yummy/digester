// The desktop shell (search-loop A-063): one window on digest://app, one backend child, nothing else.
//
//   npm start            from desktop/, after `npm run build:app`
//
// Where things are (an unpackaged start, from the checkout):
//   DIGESTR_DATA       the folder for everything this app keeps. Default: the system's place for app data.
//                        <data>/profile/   the backend's one profile folder (experiments/mvp/desktop.py)
//                        <data>/window/    what the window itself keeps (its storage, its cache)
//                        <data>/keys.bin   the person's keys, sealed with the system's keychain
//   DIGESTR_PYTHON     the Python that runs the backend. Default: python3
//   DIGESTR_APP_DIST   the app's desktop build. Default: ../app/dist-desktop
const { app, BrowserWindow, protocol, session, shell, ipcMain, safeStorage, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { Backend } = require('./backend.cjs');
const { Keys } = require('./keys.cjs');
const { handler, SCHEME, ORIGIN } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const DIST = path.resolve(process.env.DIGESTR_APP_DIST ?? path.join(ROOT, 'app', 'dist-desktop'));
const ENTRY = path.join(ROOT, 'experiments', 'mvp', 'desktop.py');
const PYTHON = process.env.DIGESTR_PYTHON ?? 'python3';

// An unpackaged start keeps its data apart from an installed app's.
app.setName(app.isPackaged ? 'Digestr' : 'Digestr Dev');
const DATA = path.resolve(process.env.DIGESTR_DATA ?? path.join(app.getPath('appData'), app.getName()));
app.setPath('userData', DATA);
app.setPath('sessionData', path.join(DATA, 'window')); // the window's own storage, beside the profile, never inside it

// The app's address, fixed for good: what the window keeps is kept under it.
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let splash = null;
let win = null;
let keys = null;
let quitting = false;
const backend = new Backend({ python: PYTHON, entry: ENTRY, profile: path.join(DATA, 'profile'), origin: ORIGIN });
// The checks only (never a packaged app): pass to a backend that already runs, the fixtures of app/e2e/backend.
const ATTACH = !app.isPackaged && process.env.DIGESTR_ATTACH_PORT ? { port: Number(process.env.DIGESTR_ATTACH_PORT), secret: String(process.env.DIGESTR_ATTACH_SECRET) } : null;
if (ATTACH) Object.assign(backend, { start: async () => Object.assign(backend, ATTACH, { ready: true }), stop: async () => {} });
backend.on('log', (text) => process.env.DIGESTR_BACKEND_LOG && process.stderr.write(text));

function showSplash() {
  splash = new BrowserWindow({ width: 320, height: 180, frame: false, resizable: false, center: true, show: false, backgroundColor: '#fbf9f6', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false } });
  splash.once('ready-to-show', () => splash?.show());
  splash.on('closed', () => (splash = null));
  void splash.loadFile(path.join(__dirname, 'splash.html'));
}

function fail(message) {
  // no script runs in the splash: the words go through a dialog
  dialog.showErrorBox('Digestr could not start', message);
  app.exit(3);
}

function lockDown(contents) {
  // Nothing opens a second window of the app. A link that leaves goes to the system's browser, https only.
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // The window stays on the app. (A framed player navigates inside its own frame, which is not this.)
  contents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
}

function openWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 950,
    minWidth: 751,
    minHeight: 520,
    show: false,
    backgroundColor: '#fbf9f6',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true },
  });
  lockDown(win.webContents);
  win.once('ready-to-show', () => {
    win?.show();
    splash?.close();
  });
  win.on('closed', () => (win = null));
  void win.loadURL(`${ORIGIN}/`);
}

/** Only the app's own top page may ask the shell for anything. */
function fromApp(event) {
  const frame = event.senderFrame;
  return Boolean(win && frame && frame === win.webContents.mainFrame && frame.url.startsWith(`${ORIGIN}/`));
}

async function restartWith(change) {
  await change();
  await backend.stop();
  await backend.start(keys.forBackend());
  return keys.status();
}

function wire() {
  ipcMain.handle('keys:status', (event) => (fromApp(event) ? keys.status() : null));
  ipcMain.handle('keys:set', (event, name, value) => (fromApp(event) ? restartWith(() => keys.set(name, value)) : null));
  ipcMain.handle('keys:clear', (event, name) => (fromApp(event) ? restartWith(() => keys.clear(name)) : null));
}

async function start() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) return fail('The app is not built. Run "npm run build:app" in desktop/ first.');
  showSplash();
  fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
  fs.rmSync(path.join(DATA, 'spool'), { recursive: true, force: true }); // bodies left by a start that ended badly
  keys = await Keys.open({ file: path.join(DATA, 'keys.bin'), safeStorage });

  const ses = session.defaultSession;
  ses.protocol.handle(SCHEME, handler({ dist: DIST, spool: path.join(DATA, 'spool'), backend: () => ({ port: backend.port, secret: backend.ready ? backend.secret : null }) }));
  // The app asks for nothing a system must allow, except a player's full screen.
  ses.setPermissionRequestHandler((_contents, permission, answer) => answer(permission === 'fullscreen'));
  ses.setPermissionCheckHandler((_contents, permission) => permission === 'fullscreen');
  ses.on('will-download', (event, item) => {
    if (!item.getURL().startsWith('blob:digest://app/') && !item.getURL().startsWith(`${ORIGIN}/`)) event.preventDefault();
  });
  app.on('web-contents-created', (_event, contents) => lockDown(contents));
  wire();

  // The backend ended without being asked: one new start with a new secret; a second end within a minute is told.
  let lastEnd = 0;
  backend.on('ended', async () => {
    if (quitting) return;
    const soon = Date.now() - lastEnd < 60000;
    lastEnd = Date.now();
    if (soon) return fail("The app's own server keeps stopping. Your library is untouched; start the app again.");
    try {
      await backend.start(keys.forBackend());
    } catch (e) {
      fail(String(e.message));
    }
  });

  try {
    await backend.start(keys.forBackend());
  } catch (e) {
    const known = { profile_damaged: 'Your library folder is damaged. Nothing was replaced.', profile_unknown: 'The folder for your library holds something else.', no_python: `Python was not found ("${PYTHON}").` };
    return fail(known[e.code] ?? String(e.message));
  }
  openWindow();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(start);
  // macOS: closing the window leaves the app (and its scheduled tasks) running; Quit stops everything.
  app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
  app.on('activate', () => !win && backend.ready && openWindow());
  app.on('before-quit', (event) => {
    if (quitting) return;
    quitting = true;
    event.preventDefault();
    void backend.stop().finally(() => app.quit());
  });
}
