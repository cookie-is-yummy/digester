# Desktop shell

The Electron shell of the desktop app ([A-063](../docs/amendments.md)). It starts the backend, serves the app's desktop build on `digest://app`, and passes every request under `/app` to the backend.

It runs from the checkout. Nothing is packaged or signed yet, and the backend runs on this computer's own Python.

## Run it

Once, in `app/` and in `desktop/`:

```bash
npm ci
```

Python needs the backend's packages (`experiments/mvp/requirements.txt`, `experiments/demo/requirements.txt`).

Then, from `desktop/`:

```bash
npm run build:app
```

```bash
npm start
```

| Variable | What | Default |
| --- | --- | --- |
| `DIGESTR_PYTHON` | The Python that runs the backend | `python3` |
| `DIGESTR_DATA` | The one folder the app keeps everything in | The system's app-data folder, `Digestr Dev` |
| `DIGESTR_APP_DIST` | The app's desktop build | `../app/dist-desktop` |
| `DIGESTR_BACKEND_LOG` | `1` prints the backend's own lines | off |

## Where things are kept

| Folder or file | Holds | Who writes it |
| --- | --- | --- |
| `<data>/profile/` | The library, chats, rules, costs: everything the backend keeps | The backend |
| `<data>/window/` | What the window keeps: settings, a board's local copy, the cache | Chromium |
| `<data>/keys.bin` | Model keys, sealed with the system's keychain | The shell |
| `<data>/spool/` | A request body on its way to the backend; emptied at each start | The shell |

Model keys are set in the app: Settings › Developer. The page can learn only whether a key is set.

## Files

| File | What |
| --- | --- |
| `src/main.cjs` | The window, the start-up window, the locks on what the window may do, Quit |
| `src/backend.cjs` | The backend child: secret, port, restart, stop |
| `src/serve.cjs` | What `digest://app` answers: the app's files, and `/app` passed on |
| `src/keys.cjs` | Keys: sealed, handed to the backend, never given back |
| `src/preload.cjs` | The few operations the page may ask for |
| `src/splash.html` | The start-up window |
| `tests/shell-check.cjs` | The shell on the backend's real entry |
| `tests/electron-shim.cjs` | Runs the app's live checks on the Electron window |

## Checks

```bash
CHECK_ELECTRON=1 scripts/check-combined.sh
```

Run it from the repository's root. It needs a display; on a server it uses `xvfb-run`. `CHECK_NO_SANDBOX=1` is only for a container that runs as root.

Two things are not checked on the Electron window, because Playwright cannot do them on a custom address: the idle check (it moves the page's clock), and one step that puts a made-up reply in place of the backend's.

## Limits of a desktop start

| Limit | Value | Why |
| --- | --- | --- |
| Library builds a day | 20 | The founders' server allows 2; here the person's own keys pay |
| The same export twice | Never built again | A build is paid for |
| One build's embeddings | $1.50 | The code's own cap |
| All Claude spend | $25 | The testing figure of `scripts/dev.sh` |

They are fixed in `experiments/mvp/desktop.py` (`LIMITS`), not read from the environment.

## Not here yet

- A packaged app with its own Python, an icon, signing and updates.
- First-run screens ([A-064](../docs/amendments.md)), the in-app browser as a view of the shell (A-065), backups (A-066): accepted, not built.
