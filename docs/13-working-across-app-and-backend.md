# 13 · Working across the app and the backend

The app (`app/`) and the backend (`experiments/mvp/`) now live in one branch, `experiments/search-loop` ([A-052](amendments.md)).
This page says how to run them together, how to check them, and how a change on one end is handed to the other.

## Where things are

| What | Where | Who changes it |
| --- | --- | --- |
| The app (React, TypeScript, Vite) | `app/` | The app's branch first; small fixes here |
| The backend's app routes | `experiments/mvp/channels/app.py`, `experiments/mvp/appstore/` | This branch |
| The addresses the app calls | `app/.env.backend`, read by `app/src/backend.ts` | Either, with the route |
| What the app needs from the backend | [12-app-backend.md](12-app-backend.md) | Whoever changes the app |
| What the backend has that the app lacks | A-037 in [amendments.md](amendments.md) | Whoever changes the backend |
| The app branch's own amendments | [app-amendments.md](app-amendments.md), a copy | `scripts/sync-app.sh` only |

## Run them together

```bash
scripts/dev.sh <handle>
```

It starts the backend on port 8765 and the app on port 5173, for the person named.
Keys come from the environment, as for the bot. The script says which switches it turns on.

To build the app against the backend without running it: `npm run build:backend` in `app/`.

## Check them together

```bash
scripts/check-combined.sh
```

It needs no keys and no real data.
It starts the backend's app routes on a made-up library with fake models, builds the app against them, and runs the app's eight browser checks.
The browser can reach this computer only.
Name checks to run only those: `scripts/check-combined.sh boards chat`.

**The desktop build (A-063).** The same checks run on the desktop build, through a stand-in shell and the backend's desktop channel:

```bash
CHECK_DESKTOP=1 scripts/check-combined.sh
```

The backend's real desktop entry, from an empty profile folder, has its own check. Build first (`npm run build:desktop` in `app/`):

```bash
cd app && node --require ./e2e/backend/offline.cjs e2e/desktop/live-desktop.cjs /tmp/desktop-check
```

The real Electron window (`desktop/`, mvp116) runs the same checks, then the shell's own on the backend's real entry:

```bash
CHECK_ELECTRON=1 scripts/check-combined.sh
```

It needs `npm ci` in `desktop/` and a display (`xvfb-run` on a server). The idle check and one made-up reply are left out there: Playwright cannot move the clock or replace a reply on a custom address.

| Rule | Why |
| --- | --- |
| A new store in `app/src/backend.ts` gets a line in `.env.desktop` and in `NEEDED` (`src/desktop/mode.ts`) | The desktop build must stop, not fall back to stand-in records |
| A new route lives under `/app/` | The desktop channel answers nothing else |
| A live check reads `BACKEND_URL` and `APP_URL`, never a fixed port | The desktop build has one address for the page and for `/app` |
| A new switch is added to `SWITCHES` in `mvp/desktop.py` only once accepted, with its consent line | A desktop start does not read `scripts/dev.sh` |
| The page asks the shell only through `window.digestr` (`app/src/desktop/shell.ts`, `desktop/src/preload.cjs`), and both change together | The page has no Node and no other way to the shell |
| A key never goes over `/app` | Keys go page to shell to the backend's start line |

On 16 Dec (mvp115) these were added or changed in `app/`, to carry to the app branch (A-063, accepted 17 Dec): `.env.desktop`, `src/desktop/mode.ts`, `src/desktop/StartGate.tsx`, `e2e/desktop/shell.cjs`, `e2e/desktop/live-desktop.cjs` (new); `src/backend.ts`, `src/main.tsx`, `vite.config.ts`, `package.json`, `.gitignore`, `e2e/backend/harness_test.py`, every `e2e/backend/live-*.cjs` (changed).

| Check | What it covers |
| --- | --- |
| `chat` | A question, its stream, stop, feedback |
| `scroll` | The feed, its search, feedback on a suggestion |
| `workspace` | Projects, files, the personal context |
| `plugins` | The sources, an import and its stages |
| `history` | Sessions and a digest on request |
| `tracker` | Counts against the backend's own answers |
| `rules` | A rule made, previewed, started, run and paused |
| `boards` | A board saved, the three helpers, a tie accepted, search |

Run it before every push that touches `app/`, `channels/app.py` or `appstore/`.

## The two branches

Both branches stay. The app goes on being built on its own branch, and this branch takes its new commits in.

```bash
scripts/sync-app.sh
```

The script merges the app branch, keeps this branch's copy of the files both have, and refreshes `docs/app-amendments.md`.
It never pushes to the app branch and never deletes it.
After it, run the combined check and fix what the merge broke before pushing.

Changes made to `app/` on this branch do not reach the app branch by themselves.
Keep them small, list them in the commit message, and tell whoever works on the app branch.
A file changed on both sides will stop the next merge, and git will name it.

## A change on one end suggests the other end's interface

A change is not done when its own end works. It is done when the other end knows what to do.

| You changed | In the same commit, write |
| --- | --- |
| A backend route, shape, limit, error or switch the app could use | A row in A-037: what the backend has, what the app needs, what happens until then |
| A backend route the app already calls | The row in `12-app-backend.md`, and the check in `app/e2e/backend/` |
| The app, so that it needs something the backend lacks | An entry under that page's "What the backend should change" in `12-app-backend.md` |
| The app's use of an existing route | The harness or the `live-*.cjs` check for that page |
| A shape both ends read | The data contract, by amendment if it is new |

Write the suggestion as an interface, not as a wish. Use this form:

```markdown
**Suggested for the app** (or: **for the backend**)
- Address and method: `POST /app/...`
- Sent: `{...}`, with each field's type and limit
- Answered: `{...}`; each refusal's status and its `error` line
- Until it is built: what the person sees today
- How it is switched on: the setting, and its default
```

Rules that keep the two ends apart:

- The app never needs a backend to run. With no address set, a store keeps to the device and its stand-in answers.
- The backend never needs the app. Every route is tested without it, with fakes.
- A new backend part ships behind a switch that is off, and the app hides what the backend does not serve.
- The app shows the server's own `error` line. The backend always sends one.
- Neither end reads the other's files. They meet only at the addresses in `app/.env.backend`.

## When a check goes stale

A browser check asserts what the backend did on the day it was written.
When the backend gains something, the check may fail though the app is right.
Fix the check in the same commit as the backend change, and say so in the commit message.
On 4 Dec 2026 four checks were brought up to date this way: templates, import stage wording, the digest prompt and the rule form's length limit.

Two things the plugins check now passes over are for the app branch to settle:

| Seen on 4 Dec | Where | Suggested for the app |
| --- | --- | --- |
| A refused export's reason shows twice: on the card, and as the stage's "Stopped: ..." line | The import card | Show the stage's line or the card's, not both |
| An import's stages arrive as five, then nine | The import card, first second | Draw the stages the job has planned so far; do not expect nine at once |

A demo account's Instagram export had no followers and following file, so the backend refused it (docs/04).
On 15 Dec (mvp107) these were changed here, to carry to the app branch (A-058, accepted by both founders on 16 Dec): `src/chat/protocol.ts`, `src/chat/messages.ts`, `src/chat/useChat.ts`, `src/components/chat/AnswerNotes.tsx`, `ChatThread.tsx`, `src/components/rules/RuleEditor.tsx` and `.css`, `src/rules/types.ts`, `src/main.tsx` (the offer's "Set it up"), `e2e/backend/harness_test.py`, and the new `e2e/backend/live-offer.cjs`.

On 16 Dec (mvp114) these were changed here, to carry to the app branch only if A-062 is accepted: `src/chat/protocol.ts`, `src/chat/messages.ts`, `src/chat/useChat.ts`, `src/components/chat/AnswerNotes.tsx`, `ChatThread.tsx`, `src/backend.ts`, `src/main.tsx`, `.env.backend` (`VITE_SETTINGS_URL`), and the new `src/settings/webConsent.ts` and `e2e/backend/live-web.cjs`.

On 15 Dec (mvp106) these were changed here, to carry to the app branch, for measured time (A-057): `src/history/useSessionTracker.ts`, `src/history/types.ts` (`run`) and `e2e/backend/live-track.cjs`.

On 15 Dec (mvp108) these were changed here, to carry to the app branch, for the idle end (A-060): `src/history/useSessionTracker.ts`, `src/history/types.ts` (`ended`), `src/components/embed/platforms.ts` (`enablejsapi=1` on the YouTube embed), `src/main.tsx` (History reopens `<scroll id>_p2` as its scroll), and the new `src/history/playerState.ts` and `e2e/backend/live-idle.cjs`.

On 16 Dec (mvp109) these were changed here, to carry to the app branch, for the review's four fixes: `src/rules/types.ts`, `src/rules/records.ts`, `src/rules/view.ts`, `src/components/rules/types.ts` and `src/components/rules/RuleDetail.tsx` (a run that is `unconfirmed`).
On 16 Dec (mvp111) these were changed here too, so "Scroll through these" opens one answer's cards: `src/main.tsx`, `src/components/selffeed/useFeedSearch.ts`, `src/selffeed/search.ts` and `e2e/backend/live-chat.cjs`.

On 15 Dec (mvp105) these were changed here, to carry to the app branch. For board changes (A-055, A-056): `src/boards/proposals.ts`, `src/components/boards/useBoardAgent.ts`, `BoardAgentPanel.tsx`, `BoardAgentPanel.css`, `BoardCanvas.tsx`, `BoardPrompt.tsx`, `e2e/backend/harness_test.py` and `e2e/backend/live-boards.cjs`.

On 14 Dec (mvp102) these were changed here, to carry to the app branch: `src/chat/transports.ts`, `src/chat/useChat.ts` and `src/selffeed/search.ts` (Stop tells the server; leaving a chat does not), `src/main.tsx` (the model and effort lists), `e2e/backend/live-chat.cjs`, and the new `e2e/backend/live-stop.cjs`. For tasks: `src/backend.ts` (`RULES_TASKS` reads `VITE_RULES_TASKS`), `.env.backend`, `e2e/backend/harness_test.py` (tasks and pickers on) and `e2e/backend/live-rules.cjs`. For Settings › Usage: `src/backend.ts` (`USAGE_TODAY`, `VITE_USAGE_URL`), `src/components/settings/SettingsDialog.tsx` (`values`) and `src/main.tsx`. For delete by date (A-054, off): the new `src/components/history/DeleteByDateDialog.tsx` and `e2e/backend/live-delete.cjs`, with `src/backend.ts` (`HISTORY_DELETE`), `src/settings/sections.ts`, `SettingsDialog.tsx` (`waiting`) and `src/main.tsx`. For session tracking (A-043): the new `src/history/useSessionTracker.ts` and `e2e/backend/live-track.cjs`, with `src/backend.ts` (`SESSIONS_TRACK`), `.env.backend` and `src/main.tsx`. For History: `src/main.tsx` (`onReopen`, `onOpenChat`) and `e2e/backend/live-history.cjs`.

On 11 Dec the demo export was changed here to write two empty ones (`app/src/demo/backendData.ts`). Carry that to the app branch.
A demo with both platforms then needs the platform router ([14](14-gaps-and-missing-functionality.md), issue 1).

Changes made to `app/` on this branch on 4 Dec, to carry to the app branch: `app/.env.backend`, two scripts in `package.json`, `e2e/backend/offline.cjs`, the harness's digest and board fakes, `live-plugins.cjs`, `live-rules.cjs`, `live-boards.cjs`, and the lead-ins in `src/boards/router.ts`.

## Where `12-app-backend.md` is behind this backend

`12-app-backend.md` is the app branch's page and is changed there, so a merge stays clean.
It was written against an older backend. Until the app branch updates it, these rows are out of date:

| Its item | It says | This backend |
| --- | --- | --- |
| P-B7, a source's history switch | Not yet | Served since mvp93: `PATCH /app/plugins/{id}/history` |
| H-B4, a digest of a measured session | Not yet | Built in mvp92, behind `MVP_DIGESTS_MEASURED` |
| H-B5 and H-B9, own accounts | Not yet | Served since mvp95: `/app/history/own-accounts` |
| W-B6, a project's memory | Not yet | Built in mvp96: `POST /app/context/tidy`, behind `MVP_MEMORY_TIDY` |
| R-B6, rule templates | None | Served since mvp83: `GET /app/rule-templates` |
| Scheduled tasks (A-013 F33) | Cannot be made | Built in mvp86 and mvp89, behind `MVP_TASKS` |

The app has no screen yet for own accounts or for the tidy. Both are rows in A-037.

## Switches for the combined run

| Switch | Turns on | In `scripts/dev.sh` | Why |
| --- | --- | --- | --- |
| `MVP_DIGESTS` | A session's digest on request (A-042) | On | Eval passed, 15 of 15 kept |
| `MVP_SESSIONS_LIVE` | Sessions the app measures (A-043) | On | Both founders accepted |
| `MVP_BOARD_AGENTS` | The board's router, ask and change helpers (A-048) | On | Evals passed; see the note below |
| `MVP_TASKS` | Scheduled tasks that read and answer (A-045) | On | 12 of 12 answered |
| `MVP_MEMORY_TIDY` | Tidy of a project's memory | On | No wrong removal in one run; two more runs wanted |
| `MVP_TASK_ACTIONS` | A task that waits for a yes, then acts | Off | One eval row of twelve fails |

Note on the board helpers: A-048 also asks that the consent text name what is typed on a board.
That text is not written yet. The switch is on for the founders' own run only, not for testers.

On 17 Dec (mvp116) these were added or changed in `app/`, to carry to the app branch: `src/desktop/shell.ts`, `src/desktop/KeysForm.tsx`, `src/desktop/KeysForm.css` (new); `src/settings/sections.ts`, `src/components/settings/SettingsDialog.tsx`, `e2e/backend/live-boards.cjs` (changed).
