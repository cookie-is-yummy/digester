# The app against the real backend

Browser checks of the built app against the backend on `experiments/search-loop`, with no keys and no real data: the backend's app routes run with its own test fixtures (a made-up library, and a fake model that searches, then answers; a prompt or a feed search with "slow" in it takes 8 seconds). An export sent to it starts a made-up import job whose stages move over about ten seconds and leave the library as it is (`fake_refresher`): a file whose name holds "takeout" is YouTube's, and one whose name holds "refuse" isn't an export. What each check covers is in `docs/12-app-backend.md`.

1. A checkout of `experiments/search-loop` beside this one, and a Python with `experiments/mvp/requirements.txt`, `experiments/demo/requirements.txt` and `pytest` installed.
2. Start the backend's routes on port 8765 (it runs until the stop file exists):

   ```bash
   HARNESS_EXP=<search-loop checkout>/experiments HARNESS_PORT=8765 HARNESS_PORT_FILE=/tmp/sd-port HARNESS_STOP_FILE=/tmp/sd-stop \
     python -m pytest -q -s e2e/backend/harness_test.py -p no:cacheprovider --rootdir=<search-loop checkout>/experiments -c /dev/null
   ```

3. Build the app with the backend's addresses (`docs/12-app-backend.md` › Running the two together) into `dist-live`, and serve it on 4173, a port the backend allows:

   ```bash
   npx vite build --outDir dist-live && npx vite preview --outDir dist-live --port 4173 --strictPort
   ```

4. Run a check: `node e2e/backend/live-chat.cjs <folder for screenshots>` (chat), `node e2e/backend/live-scroll.cjs <folder>` (self-scroll) `node e2e/backend/live-workspace.cjs <folder> <files>` (projects and the personal context; `<files>` holds a `notes.txt`, a `plan.pdf` and a `folder/` of about 1.5 MB of `.md` files), `node e2e/backend/live-plugins.cjs <folder>` (the two sources and an import; it writes its two small made-up files into `<folder>`), `node e2e/backend/live-history.cjs <folder>` (the History page: the imported sessions and digests written on request, three a day; run it on a fresh harness, since the quota and the digests written stay), `node e2e/backend/live-tracker.cjs <folder>` (the Tracker: its counts compared with the backend's own answers), or `node e2e/backend/live-rules.cjs <folder>` (the Rules page: a rule made, its preview, Start, Run now, pause, a reminder changed, and a refusal). Build with `VITE_WORKSPACE_LIVE=1 VITE_CONTEXT_LIVE=1` for the workspace check, `VITE_PLUGINS_URL=http://127.0.0.1:8765/app VITE_PLUGINS_LIVE=1` for the plugins one, `VITE_HISTORY_URL=http://127.0.0.1:8765/app/history VITE_HISTORY_LIVE=1` for the history one, `VITE_TRACKER_URL=http://127.0.0.1:8765/app/tracker` (with the plugins' two) for the tracker one, and `VITE_RULES_URL=http://127.0.0.1:8765/app VITE_RULES_LIVE=1` for the rules one. `e2e/mock-imports.cjs` checks the same page against a mock build (`npx vite build`, served on 4174): the history switch, the guide, parts sent together, the Google OK and costs. Each starts from the New page; the backend keeps what earlier runs made, which they don't mind.
5. `touch /tmp/sd-stop` ends the backend.

`harness_test.py` imports the backend's own fixtures (`mvp.tests.*`), so it follows that branch's tests as they change. It switches on digests on request (`MVP_DIGESTS=1`, three a day) and sessions the app measures (`MVP_SESSIONS_LIVE=1`), builds the made-up library's estimated sessions, writes digests with a made-up model that cites the first item it's shown (`digest_step`), and makes rules with a made-up interpreter ("send me …" is a rule of picks, "remind me to …" a reminder) and composer (a run sends one fixed pick); it needs search-loop at `aec0ad6` or later.
