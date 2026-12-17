# Running Scroll Digest: the app and the backend

Everything is on the branch `experiments/search-loop`. The app is in `app/`, the backend in `experiments/mvp/`.
There are four ways to run it, from no setup to your own data. Start at the top.

## Once: install

You need Python 3.12, Node 22 and git.

```bash
git clone https://github.com/cookie-is-yummy/digester.git
```

```bash
cd digester && git checkout experiments/search-loop
```

```bash
pip install -r experiments/mvp/requirements.txt -r experiments/demo/requirements.txt pytest
```

```bash
cd app && npm ci && cd ..
```

## 1. The app alone, with demo accounts (no keys, no backend)

```bash
cd app && npm run dev
```

Open `http://localhost:5173`. Everything on screen is a stand-in kept in your browser.
Settings › Demo switches between three made-up accounts: an art student, a markets researcher and a streamer.
Nothing is sent anywhere.

## 2. The combined check (no keys, no real data)

```bash
scripts/check-combined.sh
```

It runs the backend on a made-up library with fake models, builds the app against it, and runs eight browser checks.
It takes about six minutes and should end with eight lines of "passed". It needs Playwright's Chromium.
Run it after pulling, to know your copy works before you add keys.

## 3. The app on the real backend, as a demo account

This uses real models, so it needs keys. Set them in your shell, never in a file in the repo.

| Variable | For | Needed |
| --- | --- | --- |
| `DIGESTER_ANTHROPIC_API_KEY` | The chat, digests, board helpers, tasks | Yes |
| `OPENAI_API_KEY` | Search vectors, built on each import | Yes |
| `YOUTUBE_API_KEY` | Video lengths and details | Optional |

Step 1. Write the demo accounts' exports. They land in `data/demo/`, which git ignores.

```bash
cd app && npm run demo:export && cd ..
```

Step 2. Tell the backend who they are. If you have no `data/mvp/people.json` yet:

```bash
mkdir -p data/mvp && cp data/demo/people.json data/mvp/people.json
```

If you already have one, copy the three entries from `data/demo/people.json` into it instead.

Step 3. Start both ends as one demo. The handles are `demo-art`, `demo-markets` and `demo-streamer`.

```bash
scripts/dev.sh demo-art
```

The backend is on port 8765 and the app on 5173. Leave it running.

Step 4. In a second terminal, load the demo into the backend.

```bash
cd app && npm run demo:seed -- art
```

It sends the demo's Instagram and YouTube exports through the backend's own importer, then its projects, chats, boards, context and rules.
Expect about 80 lines done and about 20 refused. The refusals are known gaps, listed below.

Step 5. Open `http://localhost:5173`. Chat, search and scroll sessions work at once.
`scripts/dev.sh` takes every listed person as having agreed (`MVP_CONSENT_ASSUMED`, A-053), so no consent text is shown.
Use it only for founders and demo accounts. For anyone else, start with `MVP_CONSENT_ASSUMED=0`: the consent text then comes back in the chat.

To change demo, stop `dev.sh` and start it with another handle.

## 4. The app on the real backend, with your own data

Step 1. Add yourself to `data/mvp/people.json`. The handle is any short name. No library is needed; you start empty.

```json
{
  "me": { "name": "Your name", "timezone": "America/New_York" }
}
```

Step 2. Start both ends.

```bash
scripts/dev.sh me
```

Step 3. In the app, open Plugins, pick YouTube or Instagram, and send your export.
For YouTube, ask Google Takeout for history in JSON. For Instagram, ask for a download in JSON and leave Messages out.
The import shows its stages. Building the search costs a few cents to a few dollars, by library size.

A newer export adds to what you have. It never removes what an older export brought in.

Your data stays under `data/`, which git ignores. Never commit anything from it.

## What is switched on

`scripts/dev.sh` turns these on. Set one to `0` before the command to leave it off, for example `MVP_TASKS=0 scripts/dev.sh me`.

| Switch | What it adds |
| --- | --- |
| `MVP_DIGESTS` | A digest of a session, when you ask for one |
| `MVP_SESSIONS_LIVE` | Sessions the app measures while you scroll |
| `MVP_BOARD_AGENTS` | The board's helpers: ask, change (add, rewrite, rename, move, recolour, remove; A-055), and the router that tells them apart |
| `MVP_TASKS` | Scheduled tasks that read your history and answer |
| `MVP_MEMORY_TIDY` | "Tidy" for a project's memory |
| `MVP_APP_PROJECTS` | Projects in the app. On under `scripts/dev.sh` |
| `MVP_APP_PICKERS` | The model and effort pickers: Opus (up to Medium), Sonnet, Haiku. On under `scripts/dev.sh` |
| `MVP_BRAIN_SUGGEST` | The chat may offer a task nobody asked for (A-058, accepted 16 Dec), with the prompt `brain_v11`. Off, also under `scripts/dev.sh`: not measured. `MVP_BRAIN_PROMPT=brain_v11` alone changes nothing: this switch picks it. A task's last day (`until`) is taken only with it |
| `MVP_BRAIN_SCOPE` | An ask only for something from outside the history leaves the history alone, with the prompt `brain_v12`. Off until its eval is run: `python3 -m mvp.eval_scope` (before and after). No effect with `MVP_BRAIN_SUGGEST=1`. |
| `MVP_DESKTOP` | Set by the desktop entry only (`python -m mvp.desktop --profile <folder>`; A-063). Consent is never assumed and no router file is borrowed. Not for `scripts/dev.sh`. | The Electron shell that starts it: [desktop/README.md](desktop/README.md).
| `MVP_WEB_OFFER` | An "Allow web search" card under an answer, when a small model reads the question as one for the web (A-062). On under `scripts/dev.sh`; off otherwise. Its eval: `python3 -m mvp.eval_webneed --out data/mvp/eval_webneed` (16 Dec: 68 of 68). Needs the web part on. `MVP_WEB_NEED_MODEL` picks its model |
| `MVP_BOARD_CHANGE_PROMPT` | `board_change_v1` picks the board change helper's older prompt, which only adds (A-055). Unset: `board_change_v2` |
| `MVP_HISTORY_DELETE` | Delete history by date (A-054). On under `scripts/dev.sh`, off otherwise. The app needs `VITE_HISTORY_DELETE=1` with it, which `app/.env.backend` sets |
| `MVP_KEEP_FAILED_EXPORTS` | `1` keeps an export whose import was refused or failed, in the inbox's `.failed` folder. Off by default: the file is deleted and only the reason is kept |
| `MVP_CONSENT_ASSUMED` | No consent text: every listed person counts as agreed, marked `+assumed`. Founders and demo accounts only |

Off, on purpose: `MVP_TASK_ACTIONS` (a task that emails you after a yes). One eval row is being re-run first.

## Known gaps when seeding a demo

| Refused | Why |
| --- | --- |
| Rules with notifications, or tasks that act | The backend's tasks only read for now |
| Rules marked "set up in a chat first" | They are made by asking in a chat |
| Plugins such as TikTok, Vimeo, Spotify, Pinterest | The backend has YouTube, Instagram, email, calendar link and to-do only |
| Most demo items outside YouTube and Instagram | No importer for those sources yet |
| AI-written context lines, past rule runs, session digests | Only the backend writes those; they appear as it works |

## Getting newer work

The app is still built on its own branch. To bring its latest commits into this one:

```bash
scripts/sync-app.sh
```

Then run `scripts/check-combined.sh` again. Neither branch is deleted or rewritten.

## If something fails

| You see | Do |
| --- | --- |
| "Failed to fetch" toasts and empty pages | The app cannot reach the backend. Pull the latest branch, stop every other copy of the app (`npm run dev`) and backend, then run `scripts/dev.sh <handle>` again. It now waits for the backend and says what is wrong |
| `scripts/dev.sh` says a port is in use | Something else runs on 5173 or 8765. The app must be on 5173: the backend refuses pages from any other port |
| `people.json ... there is no library at ...` | Remove the `library` line for that person, or fix its path |
| The app shows stand-in data though the backend runs | You started `npm run dev`. Use `scripts/dev.sh`, which runs the app in backend mode |
| "No backend answers" from `demo:seed` | Start `scripts/dev.sh <handle>` first, and wait for port 8765 |
| "Search needs your agreement first" | The backend runs with `MVP_CONSENT_ASSUMED=0`, or was not started by `scripts/dev.sh`. Restart it with `scripts/dev.sh`, or agree in a chat: send `hi`, reply `I agree` |
| "Something is waiting for your answer in a chat" | A setup question or a card is open in a chat. Answer it or reply `skip` |
| A chat answers without the model | No Claude key is set; the backend's start-up lines say so |
| "This server's spending limit is used up", or `claude_cap` in the backend's lines | All Claude spend on this computer has reached the limit, evals included. `scripts/dev.sh` sets it to $25 and prints the spend so far when it starts. Set the limit above that number: `MVP_CLAUDE_CAP_USD=60 scripts/dev.sh <handle>` |
| A library with both Instagram and YouTube and no `r7/router.npz` | Nothing to fix: since A-061 it is built and searched without the file, with the prior `prior-p1-notext`. The import still copies the file from any library in `people.json` that has one. To use it, copy it from a founder's library into `data/all/r7/` before importing. It is not in git |
| `import: refused (the Instagram export has no followers and following file)` | Expected for the demo accounts today: their Instagram export lacks that file, so only their YouTube items come in |
| `import: failed (...)` with another reason | The bracket names the cause: no OpenAI key in that terminal, a refused key, a budget, or an error's type |
| `chat core: not asked (open)` | A setup question or a card waits in that chat. Answer it or reply `skip` |
| An import stops at "Building the search" | The backend's `import: failed (...)` line says why: most often no `OPENAI_API_KEY` |
| Port 8765 or 5173 is busy | Stop the other copy, or the combined check, first |

More detail: `docs/13-working-across-app-and-backend.md` for changing either end, `app/README.md` for the app, `experiments/STATE.md` for the backend.
