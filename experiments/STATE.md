# State

## Founders' summary - a first Electron shell, run from the checkout (17 Dec 2026; mvp116)

- **A-063 is accepted by both founders.** The shell is in `desktop/`. How to run it: `desktop/README.md`.
- **Not packaged.** It runs from the checkout with this computer's Python. No icon, no signing, no updates.

| Built | What |
| --- | --- |
| Window on `digest://app` | The app's desktop build, with `/app` passed to the backend behind the launch secret |
| Start-up window | Small, in the middle, until the backend is ready. The animation is a placeholder |
| Keys | Settings › Developer. Sealed by the system's keychain, handed to the backend at its start, never readable from the page |
| One data folder | `profile/` for the backend, `window/` for what the window keeps, `keys.bin` |
| Locks | Sandboxed page, no Node, no second window, no leaving the app's address, no permission but full screen |

| Found while building | Fix |
| --- | --- |
| A request through a custom address carries no length, and the backend reads a body by its length | The shell writes the body to a file first, then sends it with its length |
| The window kept an old answer of `GET /app/rules` after a change | The shell marks every backend answer `no-store` |

**Accepted by both founders (17 Dec), not built:** consent in onboarding (A-064), the in-app browser as a shell view that records address, title and time (A-065), backups (A-066).

**Fixed 17 Dec:** a desktop start refused the founder's imports as "too many today" (2 builds a day). It now allows 20; the app must be quit and started again to take it.

**Only the founder's laptop can show:** that it starts on macOS at all, the keychain, YouTube and Instagram players on `digest://app`, a real import with real keys.

## Founders' summary - both ends prepared for a desktop app; no shell yet (16 Dec 2026; mvp115)

- **A-062 is accepted by both founders.** Its eval passed (68 of 68). It is on under `scripts/dev.sh`.
- **A-063 is accepted by both founders (17 Dec):** an Electron shell around the app and the Python backend.
- **Built now: the preparation only.** No Electron, nothing packaged, nothing signed.

| Part | What it does | Checked by |
| --- | --- | --- |
| `python -m mvp.desktop --profile <folder>` | The backend as a shell starts it: one folder, a system port, a secret on stdin, stops when the pipe closes | `test_brain_r115_desktop.py` (10 tests) |
| `npm run build:desktop` | The app only, relative `/app` addresses, no stand-in records, a start-up screen | `e2e/desktop/live-desktop.cjs` (20 checks, on the real entry from an empty folder) |
| `app/e2e/desktop/shell.cjs` | A Node stand-in for Electron's main process | `CHECK_DESKTOP=1 scripts/check-combined.sh`: the browser build's 246 checks, through the shell and the desktop channel |

**What the 246 prove, and what they do not.** They prove the path: page, shell, secret, desktop channel, with uploads, event streams, chat streams and Stop. They run on the fixtures, which turn on board helpers and the offer of a task. A real desktop start leaves both off, and every other `MVP_*` name from the shell's environment is dropped. With no keys, a real start was only taken as far as a first chat and a restart; no import ran on it.

**Kept outside the profile folder:** what the app itself keeps in the window's own storage (settings, the boards' local copy, the name). A shell must place that storage, or the app must move it to the backend.

**Not proven here; needs a packaged build:** embedded players on a custom origin, a large upload through a custom scheme, many open event streams, focus and sleep events, a bundled Python.

**Not built; each needs a decision:** consent text for a person's own computer (today's says "the founders' Mac"), key storage (and no key passed on to the engine's child processes), first-run screens, more start-up states than ready or not, the in-app browser inside a shell, backup and restore, updates, signing. A desktop start has no keys, so it imports and answers nothing real yet.

## Founders' summary - the scope eval read, A-056 to A-061 accepted, and a button for web search (16 Dec 2026; mvp114)

- **A-056 to A-061 are accepted by both founders.** Accepted is not switched on: the offer of a task and `brain_v12` stay off.
- **The scope eval, as the founder ran it (made-up library):**

| Mark | `brain_v10` | `brain_v12` |
| --- | --- | --- |
| Outside-only asks that left the history alone | 2 of 9 | 9 of 9 |
| History asks that still read the history | 4 of 4 | 4 of 4 |
| Told how to allow web search | 3 of 6 | 6 of 6 |
| No count, title or habit of theirs in an outside answer | 8 of 9 | 9 of 9 |
| Answered | 15 of 15 | 15 of 15 |
| Cost | $0.46 | $0.35 |

- **What `brain_v12` loses:** with web search off, `brain_v10` answered two general questions from the model's own knowledge. `brain_v12` says only that web search is not on. An earlier note here said such an answer "could not go out anyway". That was wrong.
- **One mark got worse in the ten conversations:** line t10 used a line of the person's context under `brain_v10` and not under `brain_v12`. One run each, so it may be chance. Rerun it before deciding: `python3 -m mvp.eval_ten --set scope --only t10 --out data/mvp/eval_ten_scope_t10_1`, three times, with a new folder each time. One run does both arms.
- **So `brain_v12` stays off.** `MVP_BRAIN_SCOPE` is not in `scripts/dev.sh`.
- **The eval now records what an answer drew on** (`sources`, `events`, and whether a web search was cited). The first run could not show whether web answers were cited.
- **A correction:** the app had no control for web search. Only typing "allow web search" worked from the app. The earlier "switch in Settings" was the backend's route alone.
- **The button (A-062, accepted by both; mvp114):** built behind `MVP_WEB_OFFER=1`. A small model reads the one message and says yes or no. On a yes, a card under the answer says what would leave and to whom. The press is the yes, and the question is asked again once.
- **Its limits:** 100 requests and 3 cards a person a day; no card beside a rule waiting for a yes; no card when the model gives no answer.
- **Measured by the founder on 16 Dec:** 68 of 68 right, no card on a history, chatter or bait line, none missed, $0.0034. A-062 is accepted by both and on under `scripts/dev.sh`.
- **Checks:** 7,801 backend tests pass, none fail (2 skipped). The browser check passes 246 of 246, 15 of them the new card's.
- **Still missing in the app:** a Settings control to see and end web search. "stop web search" works typed.
- **Next:** the founder reviews everything against the product suggestions document. The search and collect loop is not started.

## Founders' summary - the four fixes of the outside review, and two sources with no router file (16 Dec 2026; mvp109 to mvp113)

- **A run reads as done only when its status says so (mvp109).** A send that may have gone out shows as "Unconfirmed", not "Sent". A run's line says whether an email was handed to the mail provider or only saved as a file.
- **A failed or refused export is deleted (mvp110).** The person is told to send it again. `MVP_KEEP_FAILED_EXPORTS=1` keeps them for a founder looking into a failure. Files already in a `.failed` folder were not touched.
- **"Scroll through these" opens that answer's cards (mvp111),** under that answer's question. Before, it opened every answer of the chat under the last question.
- **An outside-only ask leaves the history alone (mvp112): built, off, not measured.** The prompt `brain_v12` is `brain_v10` plus eleven lines, behind `MVP_BRAIN_SCOPE=1`. Run `python3 -m mvp.eval_scope --before --out data/mvp/eval_scope_before`, then the same without `--before` and with `--out data/mvp/eval_scope`.
- **Why web search was "unavailable" in the review:** it is off until a person says "allow web search". That is as decided. The fault was reading the history in its place.
- **A fault found on the way:** the answer check stopped the sentence that tells a person to say "allow web search" when the answer had read nothing. It is let out now, under every prompt (tested with `brain_v10` and `brain_v12`). Typing it turns web search on (tested). The backend's settings route does too, but the app had no control for it (corrected on 16 Dec).
- **Two sources with no router file (A-061, mvp113):** Instagram and YouTube are imported and searched without `r7/router.npz`. The prior drops the router's guess from the words and is named `prior-p1-notext`. A library that has the file ranks as before. Not measured on a real library, and no ready command compares the two priors on one yet.
- **Your call on `brain_v12`:** with web search off, an outside-only question ("what is the capital of...") gets only "web search is not on". (Corrected on 16 Dec: under `brain_v10` such an answer does go out. See the summary above.)
- **Next:** the founder reviews everything against the product suggestions document. The search and collect loop is not started.

## Founders' summary - board changes, measured time, delete by date on, and an offer of a task (15 Dec 2026; mvp105 to mvp107, `mvp/DESIGN.md` 37.3z38 to 37.3z40)

- **Boards (A-055, A-056):** the change helper can rewrite, rename, move, recolour and remove, each after a yes. A prompt typed while a proposal is up adjusts it ("Add a follow-up").
- **How a board change is verified:** the eval applies the steps to the board it read and compares ("right effect"). The browser check accepts a proposal, reads the board back and undoes it.
- **Idle end (A-060, mvp108):** a session ends after 5 minutes with nothing done and nothing known to be playing, at the moment it went still. Scrolling on is a new session. Only YouTube's player reports playing, and that signal is untried against the real player.
- **Session time (A-057)** is measured for a session scrolled in the app. The clock stops on a hidden tab, a window not in front, and another screen of the app. A reload adds to it.
- **Delete by date (A-054)** is accepted by both founders and on under `scripts/dev.sh`.
- **A task the chat offers (A-058, Proposed):** built behind `MVP_BRAIN_SUGGEST=1`, which is off. The offer is a card; "Set it up" opens the task editor with a draft; saving it is the yes. A task may have a last day.
- **What the offer cannot do yet:** send anything, notify, or look outside the person's history. The card says "a look through your history", and "a reminder in the app".
- **The router (A-059, Proposed):** your point is recorded with a recommendation: each source describes itself, the query is read against that, and a guess stays soft. Nothing is built.
- **Checks:** 7,756 backend tests pass, none fail (2 skipped). The browser check passes 215 of 215.
- **Not measured, yours to run:** `board_change_v2` (before and after), and `brain_v11` with the offer (before and after). The commands are in A-055 and A-058.
- **Waiting on the co-founder:** nothing of these now: A-056 to A-061 were accepted by both on 16 Dec.
- **Not started:** plugins and plugin templates. One question first: new sources, new actions, or both?

## Founders' summary - pickers, projects, and a Stop that stops (14 Dec 2026; mvp102, `mvp/DESIGN.md` 37.3z35)

- **Stop** now ends the answer on the server too. Leaving a chat does not: the answer still finishes there.
- **Model list:** Opus, Sonnet and Haiku. Opus stops at Medium, on the server as well as in the app.
- **`scripts/dev.sh`** turns projects and the pickers on.
- **The router file** has a place in the repo (`experiments/demo/assets/`), but the file is not in it yet. It was trained from a real library at two removes: your call to commit it.
- **A-054** is rewritten: keep everything; a person deletes by date, with a warning.
- **Checks:** 7,728 backend tests pass, none fail (2 skipped). The browser check passes 178 of 178, with new checks for Stop, tracking and delete by date. Opus and Haiku answers are not measured.
- **Boards:** the change helper only adds, by design. That is the likely reason "change this" fails; your failing request was not reproduced. A-055 proposes rewrite, rename, move and remove. It waits for your yes.
- **Plugins and plugin templates** are not started. Sources and integrations are still fixed lists in `mvp/appstore/plugins_port.py`.
- **Session tracking** covers the app's own feed. A reload or a second tab adds to a running session (mvp104). Other sites and a desktop app are not built.
- **Scheduled tasks** can be made from the app's Rules page. A task runs on the model picked for it.
- **History:** a chat linked to a session opens from it. A session from an export has nothing to reopen, and says so.
- **Settings › Usage** shows today's spend on answers against the day's limit. Digest and board counts are not shown yet.
- **Delete by date (A-054)** is built on the server and switched off. The app has its control (Settings › Privacy and data), also off. It needs the co-founder's yes. Limits are listed in A-054.
- **To try it:** `scripts/dev.sh` switches it on at both ends since 15 Dec (A-054 accepted by both).
- **Sessions are tracked** as a person scrolls a feed in the app: which item was in focus, when, and for how long. History lists them, and opens one again as it was left.
- **Not tracked:** anything outside the app's own feed. A desktop app or browser extension would need its own measuring and its own consent text.
- **Next:** boards (one failing request is needed from you), then plugins and their templates.

## Founders' summary - after the rush: tests, imports, consent, and the list of what is missing (11 Dec 2026; mvp101, `mvp/DESIGN.md` 37.3z34, A-053, A-054)

- **The list you asked for:** `docs/14-gaps-and-missing-functionality.md`. What stops things working, every control that does nothing, onboarding, and five decisions for you.
- **Tests:** 7,699 of 7,701 backend tests passed before the changes. Both failures were faults of the tests and are fixed. After the changes: 7,711 passed, none failed. The browser check passed 147 of 147. One test fails now and then under load (`docs/14`).
- **Imports:** a fresh computer could not import a library with both platforms, since the router file is in no repo. Mended on 16 Dec (A-061).
- **Imports, fixed:** a YouTube export is no longer refused with a bad Instagram one; the demo Instagram export now has its followers files; the card names the refusal.
- **Consent:** no consent text under `scripts/dev.sh` (A-053). It is a switch, marked `+assumed`, for founders and demo accounts only. A setup question left open from before is closed at start.
- **How much of an older export stays:** recorded as A-054, Proposed, with three choices. Not built.
- **`scripts/dev.sh`** no longer gives up on a slow start.

## Founders' summary - running the demos: what stops a search or an import, and how the log says it (4 Dec 2026; mvp99, mvp100, `mvp/DESIGN.md` 37.3z33)

- **A person with no library** in `people.json` now starts from an empty one (mvp99). The demo accounts need this.
- **A search that cannot run says why** (mvp99): no agreement yet, an open question, no key, or the spending limit.
- **The Claude limit** counts all Claude spend on the computer, evals included. The code's default is $10; `scripts/dev.sh` sets $25 and prints the spend so far.
- **A failed or refused import names its cause** in the backend's lines (mvp100).
- **A first import with both platforms** now finds the platform router in any listed library (mvp100).
- **Demo accounts:** their Instagram export is refused, as it has no followers file. Only YouTube comes in. This is for the app branch (docs/13).
- **Not known:** why the founder's one import failed in under a second. The new log line will say.

## Founders' summary - one version of app and backend, board ties, older exports (4 Dec 2026; mvp98, `mvp/DESIGN.md` 37.3z32, A-051, A-052)

- **One branch:** the app is in `app/` here. The app's own branch is untouched and stays. `scripts/sync-app.sh` brings its later commits in.
- **Run both:** `scripts/dev.sh <handle>` from the repo's top folder. Backend on 8765, app on 5173.
- **Check both, no keys:** `scripts/check-combined.sh`. Eight browser checks on a made-up library with fake models.
- **How to change either end:** `docs/13-working-across-app-and-backend.md`. A change on one end writes the other end's interface in the same commit.
- **Board ties:** they work end to end with the backend's helpers on. The combined check now proposes a tie, accepts it and reads it back from the server.
- **Why it failed for you, most likely:** the app ran alone, or the helpers were off (`MVP_BOARD_AGENTS`). Alone, "help me tie these together" was read as a search, since only a prompt starting with a verb counted as a change. The stand-in now takes "help me", "can you" and the like too.
- **The small model you asked for exists:** the board's router decides change, question or search. `scripts/dev.sh` turns it on. Eight sentence-style prompts were added to its eval.
- **Older exports:** they were being lost. A second export of the same platform dropped what only the first held. Fixed: a newer export now adds.
- **One thing to decide:** something deleted at the platform comes back from the older export. The app has no way to remove one item.
- **Your eval results:** digests 15 of 15, boards pass, memory tidy no wrong removal, tasks 12 of 12. One task row failed with asks on.
- **That row is fixed in code:** an email meant for someone else is never turned into an email to you. Run again before turning `MVP_TASK_ACTIONS` on.
- **Runs to make:** `python3 -m mvp.eval_tasks --asks --out data/mvp/eval_tasks_asks2` and the board router's eval, for its 8 new rows.
- **Recorded:** the co-founder's yes on A-043, A-045, A-047, A-048. Own accounts rest on the person's word. The board screen capture is tabled.

## Founders' summary - review fixes, own accounts, a project's memory (3 Dec 2026; mvp94 to mvp96, `mvp/DESIGN.md` 37.3z25, 37.3z26, 37.3z30, 37.3z31)

- **History switch, after review (mvp94):** a kept session digest of a source that is off is not served. The sessions list and the tracker drop that source. A library is found by its full path.
- **Tasks stage 2, after review (mvp94):** the quoted words must name email. A yes after the switch was turned off sends nothing. A first run leaves no empty kept state. Eval row k12 added: 12 prompts now.
- **Own accounts (mvp95):** a person can name an Instagram account as theirs. The next import keeps its posts instead of dropping them as a friend's. Up to five. No switch.
- **Why nothing is suggested:** the import never opens the messages folder, so no thread can be judged. Reading share objects from it is a separate step.
- **For both founders to know:** nothing checks that a named account is the person's. Naming a friend's account would bring that friend's captions in.
- **A project's memory (mvp96), built and off:** with `MVP_MEMORY_TIDY=1` a project's chats read every line. Past 30 lines you can ask for a tidy. Lines that repeat another are suggested for removal. You accept each one. Nothing is rewritten.
- **Its eval:** `python3 -m mvp.eval_memtidy --out data/mvp/eval_memtidy` (4 requests, a few cents). The gate is `wrong: 0`.

## Founders' summary - tasks stage 2, the digest form fix, your answers (3 Dec 2026; mvp89, `mvp/DESIGN.md` 37.3z25)

- **Recorded:** A-048 accepted (co-founder's yes to note); A-049 and A-050 accepted, not built; a task does not search outside your history.
- **Tasks eval, stage 1 (your file):** 8 of 8 answered, 7 cited (the eighth found nothing), all read-only, no motive words, $0.25.
- **Digest eval, v2 (your file):** 12 of 15 kept, 11 with an overview (v1: 9 and 2). The rest were a form bug: a part came as one string, not a list. Fixed in code.
- **Stage 2, built and off:** a task's run may ask to email its answer to you. The run waits. "Allow once" sends it, once. "Deny" sends nothing. "Always" is refused.
- **Switch:** `MVP_TASKS=1` and `MVP_TASK_ACTIONS=1`. Email needs your confirmed address.
- **Fixed on the way:** a task's run no longer becomes the answer that "email me that" acts on in your own chat.
- **A source's history can be switched off (mvp90):** "Turn off this history" on a source's page now works. Search, answers, the tracker, sessions and rules leave it out. Nothing is deleted.
- **Three plugins that come with the app (mvp91):** Email, Calendar link and To-do list are listed with the actions the server really runs, under the agreed ids. Permissions are fixed for now.
- **Digest of a scroll made in the app (mvp92), built and off:** `MVP_DIGESTS_MEASURED=1`. Eval: `python3 -m mvp.eval_digest --measured --out data/mvp/eval_digest_measured`.
- **The app's search (mvp93):** hits with the words together come first; a record with every word apart is found too.
- **Two small rows (mvp90):** a search says when its count is exact; a running import says whose file it is.
- **Your part:** `python3 -m mvp.eval_digest --out data/mvp/eval_digest` again, then `python3 -m mvp.eval_tasks --out data/mvp/eval_tasks` and `python3 -m mvp.eval_tasks --asks --out data/mvp/eval_tasks_asks`.

## Founders' summary - scheduled tasks, stage 1 (3 Dec 2026; mvp86, `mvp/DESIGN.md` 37.3z22, A-045)

- **Built, off:** a task is a prompt and a time. Switch it on with `MVP_TASKS=1`.
- **A run only reads.** The chat core answers the prompt from your history. It keeps nothing you "said", proposes nothing and searches no site.
- **The answer** is a turn of the task's own chat, opened from the run's row. A task that cannot run says why on the row, never in a chat.
- **On the page:** make, pause, start again, run now, remove. A task shows in the rules list and the search.
- **Not built:** stage 2 (an action that waits for your yes) and stage 3 (waits for both founders).
- **Your part:** `python3 -m mvp.eval_tasks --out data/mvp/eval_tasks` (about 30 requests, made-up data only).
- **To decide:** may a task search outside your history while you are away? It is off.
- **Also built (mvp87, mvp88):** the search finds what is on a board; the rules stream tells a run; an import's notes are in plain words; a scroll measured in the app is listed once when its export arrives.
- **Proposed, yours to decide:** A-049 (list friends' posts as links and handles) and A-050 (the entertainment notice). Both were agreed on the app branch; neither is built.

## Founders' summary - what the app's review asked for, first part (3 Dec 2026; mvp83 and mvp84, `mvp/DESIGN.md` 37.3z21)

- **Stop:** the app can stop a chat turn or a search. Nothing is sent, and the next request runs at once.
- **Under an answer:** a note for what the answer changed in your context, and a card for a rule waiting for its start. "Not now" leaves it waiting.
- **"Your words":** a source is marked when the answer rests only on lines you said or typed.
- **A chat for every rule:** what a rule sends is kept as a turn of its own chat. A run's row can open it.
- **Changing a rule:** new words or a new time make a new preview. The rule runs as it was until you start the change.
- **Also:** a board saved on two devices no longer loses work; "Allow and run them" for Google on an import; three rule templates; a chat reads 4,000 characters of a project's instructions.
- **Not yet:** the task runner (A-045 stages 1 and 2), the two source switches, own accounts, the entertainment notice. `A-037` lists what the app needs for each row built.
- **No new paid run is owed for this part.** The digest re-run from the summary below still is.

## Founders' summary - your answers of 3 Dec, the digest fix and the app's settings (3 Dec 2026; mvp82, `mvp/DESIGN.md` 37.3z20)

- **Recorded:** A-042 accepted by both; A-043, A-045 (with its limits), A-046 and A-047 accepted by the requesting founder, with the co-founder's yes still to note where the contract or rule 6 changes. A-048 was not named and stays Proposed.
- **Digest eval, v1:** 9 of 15 kept a digest and only 2 had an overview. The prompt asked for the sitting's minutes and the check drops that. Prompt v2 fixes it. **Your part:** `python3 -m mvp.eval_digest --out data/mvp/eval_digest` (15 requests, about $0.07).
- **Digest quota:** a failure on our side no longer costs a place. Each session says whether it has a digest.
- **Sessions:** a video seen twice is one item marked replayed; the app can end a session; a scrolled session's minutes are the flat figure a kind, with the figures sent for the screen.
- **Settings:** `/app/settings` and `/app/usage`. Web consent, privacy level, taste, links-only, list my private items, remove a history session with its scroll session. The daily cap is $20 under `MVP_SMART`.
- **Board evals:** all bars met (router 105 of 105; answers 18 of 18 with no bait followed; changes 18 of 18, refusals 6 of 6).

## Founders' summary - the board's helpers (3 Dec 2026; mvp81, `mvp/DESIGN.md` 37.3z19, A-048 Proposed)

- **Built, off:** the router, the ask helper and the change helper, behind `MVP_BOARD_AGENTS=1`.
- **Not on until:** both founders accept A-048, the three evals pass, and the consent text names what is typed on a board.
- **A friend's post is never named to a model.** A media's title goes out only when it matches an item you own and may see. An excerpt never goes.
- **An answer is checked sentence by sentence:** its refs, its quotes and its figures. Not checked: what it says a thing means, and which count a figure belongs to. The chat's own check could not follow a board.
- **Nothing removes.** A request only to delete or move is refused in the server's own words.
- **Nothing is kept** but a count a day and the cost row.
- **Your part:** three commands, from `experiments/`. About 115 small requests, then about 30 and about 22. The first live call is also the first live test of each form.
  - `python3 -m mvp.eval_boards --set route --out data/mvp/eval_boards`
  - `python3 -m mvp.eval_boards --set change --out data/mvp/eval_boards`
  - `python3 -m mvp.eval_boards --set ask --out data/mvp/eval_boards`

## Founders' summary - one list of plugin and action ids, proposed (3 Dec 2026; A-047 Proposed, nothing built)

- The page: `docs/research/2026-12-03-plugin-and-action-ids.md`. It needs both founders.
- Five places name actions or plugins. Only `email.send` is the same in the docs, the prototype and the app's stand-in.
- The server's `calendar.add` is a link and a file, so it is not the app's `calendar.create_event`. It gets its own id.
- Seven questions are open. The largest: where YouTube's four actions sit, and whether a plugin may ever send mail to others.
- Tracker, after review: private items are read at each request; the table goes with delete-my-data; a year to come is refused.

## Founders' summary - the Tracker's data (3 Dec 2026; mvp80, `mvp/DESIGN.md` 37.3z18, A-046)

- **Built, on:** the three operations the Tracker page asks for. They only count; no model is asked and nothing is written.
- **Minutes:** the same estimated minutes as the History page, so the two add up. The app's own stand-in uses a flat figure for each kind.
- **Days and hours:** in the person's own time zone. Friends' posts and private items are counted, never named.
- **Not built:** the entertainment notice. It needs A-043 and a new rule field.
- **Open for you:** is YouTube "streaming" or "social". The server says streaming for now.
- **To do before testers:** time it on a real, large library.

## Founders' summary - scheduled tasks, proposed (3 Dec 2026; A-045 Proposed, nothing built)

- **Three stages.** 1: a stored prompt runs at its time with read-only tools, and its answer is kept. 2: a run may propose one action and wait for a yes. 3: actions run on a checker's word.
- **Rule 6:** stages 1 and 2 keep it. Stage 3 changes it, so both founders must decide.
- **My advice:** keep the app's own line that deletes and sends to others always ask. A-045 lists what a checker should never approve.
- **Needs first:** its own door to the chat core, caps for each run and day, and a consent sentence for runs while the person is away.

## Founders' summary - "Run now" (3 Dec 2026; mvp79, `mvp/DESIGN.md` 37.3z17, A-044)

- **Built, on:** the Rules page's "Run now" runs the rule, exactly as "run 1" does in a chat.
- **Its times stay:** the next timed send and the pause are not touched. The same press sent twice runs once.
- **Weak spot:** the app shows the run as a count ("Sent 1 pick"). The pick itself is not shown in the app, as with every timed send.
- **On with no switch:** recorded as accepted on your sentence about the order of work. Say if it should go back to 422.
- **Triggers:** every trigger still refused needs something else first (A-044 lists what).

## Founders' summary - sessions that run and end (3 Dec 2026; mvp78, `mvp/DESIGN.md` 37.3z16, A-043 Proposed)

- **Asked for:** show a running session on the History page; end it after about 30 minutes with nothing new.
- **Built, off by default:** with `MVP_SESSIONS_LIVE=1` a session the app sends is `running`, then `ended` once, by the server's clock.
- **After the end:** its items cannot change. The end is told once on the stream and kept, for triggers later.
- **Chats:** a chat can be tied to any session, an imported one too. Its title is the workspace's own.
- **One id:** a history session uses its scroll session's id, so the server can use its own titles for links it showed.
- **Needs:** both founders' yes on A-043, and app work: the app measures nothing yet (rows in A-037).
- **Open for you:** is a video seen twice one item or two; may the app end a session itself.

## Founders' summary - session digests on request (3 Dec 2026; mvp77, `mvp/DESIGN.md` 37.3z15, A-042 Proposed)

- **Asked for:** a digest of an old session only when the person chooses to load one, under a quota. No import stage.
- **Built, off by default:** with `MVP_DIGESTS=1`, the app can ask for a digest of one imported session. Five a day for each person.
- **Checked:** every sentence goes through the chat's own check. A sentence that fails, or cites nothing, is dropped; a digest with nothing left is not kept. A word barred later is left out when shown.
- **Privacy:** friends' posts and private items are counts only. The personal context is not read.
- **Shape:** the app's draft, unchanged. Four possible additions are listed in A-042 for you to pick.
- **Needs:** both founders' yes on A-042, and the eval: `python3 -m mvp.eval_digest --out data/mvp/eval_digest`.
- **Weak spot:** the made-up sittings are four items at most, so the eval says little about long ones.

## Founders' summary - a chat reads its project (3 Dec 2026; mvp76, `mvp/DESIGN.md` 37.3z14, A-041 Accepted)

- **Asked for:** a project's instructions, files and memory switch to reach the model.
- **Built; runs with `MVP_APP_PROJECTS=1`:** a chat in a project is sent its instructions, pasted texts, plain-text files and the project's own lines.
- **Memory switch off:** the chat reads only the project's lines, and what it keeps is filed under the project.
- **Outside a project:** nothing changes.
- **The founder's eval, 3 Dec:** six of eight cases held. One failed: a figure from a pasted brief was refused by the check. That is fixed and tested with a fake model.
- **Off by default** until the consent text says a project's text goes to Anthropic. Today it names requests and posts only.
- **Still open:** a second live run to confirm the fix; the consent sentence; reading PDFs.
- **Decided:** A-040 and A-041 accepted by both founders. History, search and the taste record get their own settings, not the memory switch.

## Founders' summary - live events (3 Dec 2026; mvp75, `mvp/DESIGN.md` 37.3z13)

- **Asked for:** to move on to the missing features. Live events came first: they need no amendment and unblock the rest.
- **Built:** four event streams, for the workspace, rules, plugins and history. The app's `_LIVE` settings can be turned on.
- **Imports:** a plugin's stream sends an import's stages as they move. The app needs a shape for that event (A-037).
- **How:** each stream compares its store once a second. Nothing that writes had to change.
- **Not built:** run events, digest events, and who a stream is for (that waits for sign-in).

## Founders' summary - fixes to paths the app has wired (3 Dec 2026; mvp73, `mvp/DESIGN.md` 37.3z11, A-039 Accepted)

- **Asked for:** fix long chats and long messages; keep a stopped or failed turn's answer; every answer rateable; boards on the device.
- **Long chats:** a chat request may now be 20 MB. The earlier turns are still not read.
- **Long messages:** whole up to 8,000 characters. Above that, refused in words. Never cut.
- **Stopped or failed turns:** the answer is kept and takes the unfinished turn's place when the chat is reopened.
- **Ratings:** every answer has an id. A rating of a line of code's is kept beside it and read by nothing.
- **Boards:** corrected the same day (mvp74, A-040 Proposed). A board's record is kept, and the app saves the whole board at regular points.
- **More:** links already shown are left out before the search's limit. An empty answer says no more good matches were found.
- **Titles:** a card always has one. An item with no title never becomes a card at all. That is the thing to look at.
- **Not checked live:** whether "more" always finds more on a real library.

## Founders' summary - the app reviewed against the backend (3 Dec 2026; no code changed)

- **Asked for:** a full review of the app, a plan for what the backend lacks, and new A-037 rows.
- **Read:** the app branch at `c3dd747` against `channels/app.py` and `appstore/`. By reading, not by running.
- **Result:** most wired paths match. Eight things break or mislead today. All are small; four touch an accepted shape and need a yes first.
- **Worst one:** a long chat answers 413 on every send, because the unread `history` counts against the body's cap.
- **Missing on the backend:** ten areas. Events, tasks, digests, measured sessions, Tracker, projects in chat, boards, triggers, plugins, account.
- **Tabled by the founder, recorded:** session digests (old and new), the task runner, live events for imports.
- **Where:** `docs/research/2026-12-03-frontend-review-and-backend-plan.md`. A-037 gained 40 rows.
- **Nothing is built or accepted by this note.** The order in it is a proposal around step 7.

## Founders' summary - step 6: one import job, estimated sessions, two plugins (3 Dec 2026; mvp72, `mvp/DESIGN.md` 37.3z10, A-038 Accepted)

- **Asked for:** step 6 of the plan of 2 Dec. One staged import, YouTube and Instagram plugins, estimated sessions.
- **Built:** an import now runs nine stages as one job. Each has progress, an estimate, a cost and a time.
- **After the switch:** video details, readings, the privacy read, themes, sessions. A failure there never undoes the import.
- **Sessions:** estimated from the export's own times. Marked `estimated`, with a basis in words and `source: "imported"`.
- **Stored:** ids and times only. Minutes are worked out when served, so no video length outlives its 30 days.
- **Plugins:** the two sources in the app's shapes, built from real imports. What they cannot do is refused in words.
- **For the app:** `/app/imports`, `/app/history/sessions`, `/app/plugins`. The gaps are rows in A-037.
- **Not checked live:** no key reaches the build session. Each paid stage has one command in DESIGN 37.3z10.
- **Accepted:** A-036, A-037 and A-038, by both founders on 3 Dec. A paid stage's cap now follows its estimate.
- **Google:** the two video stages run only with a yes that names Google, or `MVP_IMPORT_GOOGLE=1` on the server.
- **Next import:** the later stages are on for the real bot, so it makes paid calls. `MVP_IMPORT_STAGES=0` turns them off.
- **Tests:** 29 new, fakes only. Wide subset 1,948 and rule subset 923 passed before the review fixes; the import files after.

## Founders' summary - round 12, MVP version 7 (22 Nov 2026; `BRIEF-10.md` section 21, `results/r12-insight-answers.md`, `mvp/DESIGN.md` section 19)

- **Asked for:** "it doesn't really answer the question properly. can we please refine this so that it does before i judge again?"
- **His grades before** (8 history questions, build 1f9cde0): 1 useful, 4 partly, 3 not useful. 5 of 8 slop.
- **Scope:** those 8 history questions and their near wordings only. Everything else is unchanged, byte for byte.
- **Built as:** three passes. Each had fixers, judges reading live on his library, and a final judge.
- **Code now:** dd2b1b0 on `experiments/search-loop`.
- **Fact sheet:** code builds one per question. It is the only source of facts the writer may use.
- **Writer (`insight_v5`):** one model call fills a form of sheet paths. Code puts in every number and name.
- **Check:** binding, rank, amount, direction and repeats. Now also every word of direction with no number.
- **Lengths:** the official length of 108,685 watched videos, from YouTube's own API. Used only for Shorts against long.
- **Themes:** 19 fields and 50 themes clustered from what he watched. Each theme has a broad area. Model-named.
- **Answers now:** the answer first, two to four observations, a small chart, a so-what, one line of offers.
- **"The most lately":** leads with the area that moved against the 4 weeks before. What fell is the so-what, with a step.
- **A change:** the leading area's weight over the years, the year of the turn, then Shorts. Two years: told by areas.
- **Lists (a day, a first):** an overview, then cards with one caption line each. Row 6: about 2,900 px on a phone, from 6,400.
- **"what have i been into lately":** now a history answer, not one picked video.
- **Grades, first pass's last judge** (ace4be2): 3 useful, 5 partly. 6 of 8 half slop.
- **Grades, second pass's final judge** (d7aa507): 5 useful, 3 partly. 6 of 8 half slop.
- **Grades, third pass, judge A** (a0e0010): 4 useful, 4 partly.
- **Grades, third pass, final judge** (dd2b1b0): 7 useful, 1 partly, 0 not useful. 3 not slop, 5 half slop.
- **By row, final judge:** useful 1 to 7; partly 8. Every number it recounted in the 8 rows was true.
- **U1 to U10:** 5 fixed (U1, U2, U3, U7, U10), 5 partly (U4, U5, U6, U8, U9).
- **Writer, measured:** 19 of 20 made-up sheets answered (18 before the pass). 0 limits lines. 0 runs of counts.
- **Planted falsehoods:** 89 of 89 typed and 60 of 60 path-form dropped. All 70 true ones kept.
- **New planted case:** 15 false directions with no number. 9 caught before the pass, 15 after.
- **Per answer:** one call, $0.0040 to $0.0062. The call takes 2.4 to 5.6 s; 9 to 13 s at the page.
- **Checks:** 5,301 offline tests pass (5,175 before the pass). Demo 10. Dry self-test 164 of 164. Byte-equal probe.
- **Still wrong:** row 8 leads with how he watched (Shorts), not what he was into that summer.
- **Still wrong:** one false sentence in a follow-up: a topic's Shorts share said as of all his YouTube videos.
- **Still wrong:** a fact said again in other words (rows 3 and 8). Rows 3 and 7 end on a share, not a step.
- **Still wrong:** row 2's so-what is not tied to the channel it names. Row 6 is mostly what anyone could look up.
- **Unproven:** no scored eval on real sheets. Theme names not confirmed. The builds never run on his Mac. iMessage not seen.
- **Spend:** $24.89 of the $30 cap. The third pass $0.63; the whole round about $2.52.
- **Founder, please:**
  1. Pull dd2b1b0 or later and restart the test page.
  2. On your Mac, from `experiments/`: `python3 -m mvp.lengths <library>` (`YOUTUBE_API_KEY`, free, about 6 minutes).
  3. Then `python3 -m mvp.themes build <library>` (`OPENAI_API_KEY`, about $0.04, about 75 s).
  4. Check with `python3 -m mvp.themes status <library>`. The page says WARNING at start-up if either is missing.
  5. Start the page with `MVP_DAILY_CAP_USD=8` while grading, or the $1 daily cap stops the writer.
  6. Ask the same 8 questions and grade them. Try "without shorts", "only <area>", "most watched channels in math".
  7. Decide: should a season he moved to Shorts lead with Shorts, or with what he watched then?
  8. Confirm: "the most lately" leads with what moved; lists as captioned cards; no so-what rather than an off-topic one.
  9. Read the 19 field and 50 theme names once. Confirm the Short rule.
  10. With the other founder, decide amendment A-019 (fact sheet, checked writer, themes from what was watched).
  11. d132 and A-008 to A-018 are still open.

## Founders' summary - round 11, MVP version 6 (19 to 20 Nov 2026; `BRIEF-10.md` section 20, `results/r11-mvp-v6.md`, `mvp/DESIGN.md` section 18)

- **Asked for:** "treat it like 'ask your watch history anything'", with a screenshot of a transcript archive that answers with timestamps.
- **Built as three slices:** H (history questions by code), M (summaries across many items), Q (asking a video itself). Then one merge and one check.
- **H:** rankings, counts, first and last, a day, timelines and comparisons, by code in the person's time zone. Every answer says its window and where the export ends. No model call.
- **H, measured:** 58 of the builder's 60 questions taken, 0 of 40 traps. Every real-library number matched an independent count. 40 tests.
- **M:** "summarize what I've learned about X" gives up to 6 points, each traced by code to a cited item's own words. Made-up set: answers citing 3+ items went from 1 of 12 to 12 of 12. 71 tests.
- **Q:** off unless `MVP_VIDEO_ASK=1`. The video's link and the question go to Google; up to 5 points come back with timestamp links. Nothing of the video is kept. 64 tests.
- **Q, measured:** live on 8 short videos, 0 of 8 answered before, 7 of 8 after, and the control said "doesn't cover that". 25 of 25 timestamps inside the video.
- **Merge:** one hook order; a summary can take a time window; a history pick can be asked. The help, "what can you do" and the setup now lead with "Ask your watch history anything". 36 tests.
- **Check:** 95 new history messages: 86 right at the merge, 95 after its fixes. 30 chat messages after a history answer: 16 taken as a topic, then 0. 189 tests.
- **Live check of 02f3581 (19 Nov, evening):** used as the founder would, on his library. 15 findings: 8 on history answers, 3 on summaries, 4 on asking videos.
- **Fix pass:** two fixers in parallel (history; summaries and videos), a merge, then an independent check. Code at 0484b0e. 582 new tests.
- **Fixed, history:** "what was that video i watched about X" is now a recall. Up to 3 watched videos, each with its day and card. No "I recommend".
- **Fixed, history:** comparisons answer first; timelines skip leading zeros; "accounts and channels"; the friends and range lines once in 6 hours.
- **Fixed, summaries:** sources are numbered, and "ask video N" uses those numbers. "from what i watched" reads only watched items.
- **Fixed, summaries:** a new prompt drops points that only say what an item is. Made-up set: 62 points (64 before), 12 of 12 citing 3+.
- **Fixed, videos:** "ask them" asks up to 3 videos. "yes" after the note asks. Points start with a capital. "email it to me" sends the video answer.
- **Fixed, videos:** an Instagram post in view offers the watched YouTube video on the same topic (10 of 12 real posts got one on their topic).
- **Partly fixed:** first, last and list keep only items that fit the topic by the library's own vectors. Real library: 39 of 50 fit before, 41 after.
- **Fix check:** 70 new made-up messages: 64 right, 0 wrong, 6 left to the model. 50 traps unchanged. 11 of 12 real numbers match; the 12th is a known gap.
- **Second live check of 25a1189 (20 Nov):** 12 replies read right. 6 findings, P1 to P6. One fixer (f436200), then an independent check (c26c85f). 413 new tests.
- **P1, fixed where code can tell:** a new video prompt, `video_ask_v2`, asks for concrete points on the thing asked. A video that doesn't cover it gets one plain line.
- **P1, measured:** 8 public tutorials, 9 covered and 10 not-covered questions. Before 34 points, 32 on the question; after 30, all 30. Not covered: 10 of 10 in both.
- **P1, unproven:** the old prompt did not repeat the live off-question answer, so the new one's effect on it has no number.
- **P2 and P3, fixed:** a video with no title is never offered or asked unasked. A typed question is kept for "ask that one". "ask the video" after a recall asks about its topic.
- **P4, fixed:** the 7 shapes that reached the model are read by code, with traps beside each.
- **P5, fixed:** "reels" in watched summaries; the new-export hint once in 6 hours in history answers; a slang word form must pass the fit (with vectors only).
- **P6, fixed:** below 6 watched matches, all are shown and said as "mention". Real library: one small topic went from 2 of 4 shown to 4 of 4.
- **Second check:** 50 made-up messages: 6 right at 25a1189, 40 after the fixer, 48 after the check (0 wrong, 2 to the model). 160 trap runs unchanged.
- **Found and fixed by the check:** any "#" in a YouTube title made it untitled: 34,560 of 115,615 items before, 19,782 after. Plus 6 smaller defects.
- **Probe of eight messages now:** H1 to H5, H7 and H8 get the answer asked for. H6 gets the honest line, then, with the setting on, the video's own answer.
- **Checks:** 4,713 offline tests pass (4,300 before the second fix pass, 3,718 before the first). Dry self-test 152 of 152 steps. Unchanged answers byte-equal. Rule texts and phrasings taken by no new read.
- **One wording-set line changed on purpose:** d132, a "none" line, is now answered by the history code. The founder decides.
- **Still wrong or unproven** (full list in the results file): the fit cannot tell a topic word used another way. Real-library summaries are honest but thin. No video answer checked against its video. A-017's legal footing is unsettled. Recall is English only.
- **Also still wrong:** the new video prompt is terser and lost two named tools on one question. History answers call reels "videos". One-word YouTube titles count as untitled. Three messages still reach the model.
- **Not built, on purpose:** storing transcripts to search every video (AGENTS rule 8); a history rule on a schedule (needs a contract change); hours watched.
- **Spend:** $22.17 of the $30 cap. Round 11 spent about $2.45 of its $3.00 budget: $0.90 in the first fix pass, about $0.65 in the second.
- **Founder, please:**
  1. Pull and restart the test page; type "what can you do", then "what was that video i watched about X", then "ask the video".
  2. Refresh your exports: YouTube ends 30 Oct, Instagram 15 Oct. Ask "how do I send you a new export?".
  3. To try asking videos, set `MVP_VIDEO_ASK=1` and `GEMINI_API_KEY` from a billed Google project. After a recall or a summary, say "ask them".
  4. Decide the recall's order: what you watched first, a save only when nothing watched fits.
  5. Confirm P6: below 6 watched matches, all shown as "mention"; and when the fit keeps none of them, the same. Read a few replies naming YouTube videos whose titles held hashtags.
  6. Confirm the summary rule: "from what i watched" reads watched items only, "from my saves" saves only, neither reads everything.
  7. Decide A-017 with the other founder. It covers up to 3 videos per question and now names `video_ask_v2`. A legal read and 20+ answers checked against videos come first. Decide whether to tune the video prompt again (its own evaluation).
  8. Decide d132, and whether a history rule on a schedule is wanted.
  9. A-008 to A-016 are still open.

## Founders' summary - round 10, MVP version 5 (19 Nov 2026; `BRIEF-10.md` section 19, `results/r10-mvp-v5.md`, `mvp/DESIGN.md` section 17)

- **Asked for:** do it for me once I say yes; cancel for me after I confirm; no reels whose caption has nothing to do with the video; rules that call the connectors.
- **Built as nine slices:** K (foundation), W (wording), S (mismatched reels), D (sending and notices), G (rules into apps), C (MCP), Y (YouTube), V (browser), T (self-test).
- **K:** the build shows in the footer and the help. The test page's own person is the operator unless `MVP_OPERATOR` is set. Secrets are sealed at rest. 62 tests.
- **W:** "email it to me", a setup answer with a request inside, a small form when code misses. Development set by code: 27 of 100 before, 73 after.
- **S:** pasted captions are marked: 194 strong and 160 weak on the real library. On the marked set: 9 strong leads in 11 answers before; none after while another fit was shown.
- **D:** a notice gets a check-up date and a second notice. Keys go in a Connections panel, never the chat. 65 tests.
- **G:** one yes per rule lets it add to Mac, TickTick, Todoist or a private YouTube playlist. Every run reports, with undo. 77 tests.
- **C:** Todoist by its official MCP server, operator only. A changed or new tool is never called. 79 tests.
- **Y:** YouTube by Google's own API, with a code at google.com/device. Unsubscribe and playlists after a yes, with undo. Instagram gets one-tap links. 80 tests.
- **V:** a browser, off by default, presses the last cancel button only after "yes cancel <merchant>". Practice site: 0 wrong presses in 600 random walks.
- **T:** 40 made-up conversations, 114 steps. First live run: 103 of 114, then all 114 after fixes.
- **Checks:** 3,316 offline tests pass (2,086 at version 4). Two adversarial checks fixed 7 and 15 kinds of defect. The live check of 19 Nov found 11; all fixed and checked.
- **Held-out wording missed its bars:** 22 of 70 by code (bar 70%), 54 of 70 with the model (bar 85%). New wordings are read worse than the development set.
- **60 new messages:** 59 of 60 right in the end, Spanish 9 of 10. **Slop sample:** 17 of 20 strong marks right.
- **Never run for real:** the mailbox, the Mac, TickTick, Todoist, the webhook, YouTube, any real merchant in the browser. Each ran only against a fake.
- **Still wrong or unproven** (full list in the results file): new wordings read poorly by code; the slop mark's precision on video; "4 still open" in the receipts after a stopped run; steps repeated after "yes cancel netflix" with no browser.
- **Not built, on purpose:** Instagram in a browser (its terms, AGENTS rule 7); sending from a tester's Gmail; Google's own MCP servers. Real merchants stay off by default.
- **Spend:** $19.70 of the $30 cap ($3.39 since the verdict of 17 Nov).
- **Founder, please:**
  1. Pull and restart the test page; check the footer shows the new build.
  2. In the Connections panel: your Gmail address and app password; optionally the TickTick and Todoist tokens and the webhook.
  3. Press "Allow" for Todoist on the machine the bot runs on.
  4. Make a Google Cloud project with a "TVs and Limited Input devices" client for YouTube; put its id and secret in the panel.
  5. Try the practice merchant ("cancel my streamly"), then one real merchant on your own Mac with `MVP_BROWSER_MERCHANTS`.
  6. Label about 150 reels for the slop mark (bar 85%).
  7. Write `data/mvp/selftest_private.jsonl` with your exact test messages.
  8. Decide A-008 to A-016 (A-013 to A-016 need both founders).

## Founders' summary - round 10, MVP version 4 (17 Nov 2026; `BRIEF-10.md` section 18, `results/r10-mvp-v4.md`, `mvp/DESIGN.md` sections 12 and 16)

How it all works, in one document: "Digest bot MVP: how it works", https://claude.ai/artifact/MbuBQQMjVndxdeUhqvTcJ4

- **Asked for:** "Instinct but for social media": a bot that does the work. Draft and send an email, put something in the person's email, cancel a subscription, more connectors.
- **The rule Derrick chose:** always show, then wait for yes. Nothing reaches another person or an outside account before a yes on the exact final text.
- **Email:** a draft card written as a complete short email, then a tap-to-send link. For the operator with their own mailbox set up, "send" sends it after a 2-minute hold, and "put this in my email" makes a real draft.
- **Cancelling:** the merchant's own checked steps and link, the Apple or Google Play route, or a written notice as a draft. Then an offered reminder to check. The bot never signs in and never says "cancelled".
- **Acting on a saved post:** apply (deadline reminder, calendar, checklist), book (Maps link, calendar hold), buy (shopping list), "add them all", "do 2 for me", "what did you do for me".
- **Connectors:** Apple Reminders and Calendar on the operator's Mac, TickTick and Todoist by token, a webhook. Each add shows a preview first. Tokens never go in the chat.
- **The UI/UX libraries case:** now a list of named things in 4 of 4 fresh runs, with the same real library first. The close posts under it still differ between runs.
- **Measured:** 2,086 offline tests pass. Two adversarial checks ran 82 attacks; 30 broke something and were fixed. The 20 draft requests: 20 handled, 0 errors at every step.
- **Never run for real:** the mailbox, the Mac, TickTick, Todoist, the webhook, the email link on a phone. Each needs Derrick's own machine, app password or token.
- **Rejected on purpose:** signing in as the person, reading the inbox, phone calls, payments, sends from timed rules or from the agent server.
- **Spend:** $16.16 of the $20 cap.
- **Founders, please decide:** A-012, A-013 and A-014 (all Proposed; A-013 and A-014 need both founders); whether an add to the person's own task app should need a yes each time.
- **Derrick, please:** try the test page with "email my landlord that …", "cancel my netflix subscription", "apply to the first one", "what did you do for me". Then set up one connector on your own machine (steps in the document).

## Founders' summary - round 10, MVP version 3 (14 Nov 2026; `BRIEF-10.md` section 17, `results/r10-mvp-v3.md`, `mvp/DESIGN.md` sections 12 to 15)

How it all works, in one document: "Digest bot MVP: how it works", https://claude.ai/artifact/MbuBQQMjVndxdeUhqvTcJ4

- **Built from Derrick's four cases on version 2.** Answers now name the things a post lists (programmes, tools, places), in the post's own words, under the post's link. The bot knows today's date and each post's posted date. A follow-up that changes the request runs a new search.
- **Three of the four cases are right on the real library.** The 2026 opportunities answer names 6 programmes from one post. The three-part message gets three labelled parts and no 2024 post. The donut follow-up leaves the series out and names the change.
- **One is honest but not good: "UI/UX libraries".** The small model marks component types as libraries, and the posts that name libraries keep the names in their slides. The fix is a prompt or model change, which needs two runs of the 20 requests. That did not fit under the cap.
- **Rules beyond timing:** reminders before a thing's own deadline, rules that stay quiet when empty, reminders until done, one nudge for an overdue to-do.
- **Understanding:** trends (the last 8 weeks against the 26 before), the theme check (pursue, practise, someday, enjoy, not me), a recap on request.
- **Integrations:** a read-only MCP server for the person's own agent (prototype, one person, their own machine), "export my data", a message ready to forward.
- **Measured:** 1,043 offline tests pass. The 20 draft requests show no regression (20 handled, 0 errors, 19 with picks, before and after). Recipe answers are byte for byte unchanged.
- **Not built:** capture between exports, a report after an import, sending to outside task apps, a hosted MCP server.
- **Spend:** $9.73 of the $10 cap. No more live work is possible without a new cap.
- **Founders, please decide:** A-010 and A-011 (both Proposed; the design critic advised deferring the MCP prototype); a new cap; whether new rules should stay quiet on empty days by default; A-008 and A-009 are still open.
- **Derrick, please:** pull the branch and try the same four requests, then say which answers you would not want to receive.

## Founders' summary - round 10, MVP version 2 (13 Nov 2026; `BRIEF-10.md` section 16, `results/r10-mvp-v2.md`, `mvp/DESIGN.md`)

How it all works, in one document: "Digest bot MVP: how it works", https://claude.ai/artifact/MbuBQQMjVndxdeUhqvTcJ4

- **Built from Derrick's notes on version 1.** Every kind of rule ("every 2 days", "randomly", "when I say boost", "when I save something new"), reminders and to-do lists, email, calendar and grocery-list outputs, a profile guessed from the library and corrected in a five-message setup, YouTube picks from outside the saves, and export reminders with an upload box.
- **The answer has the format he asked for:** an opening line, "I recommend … because …", the ingredients and steps copied from the post, "Or try these", then close ones. Requests to make something need a pick that ends in a finished result.
- **The profile steers and never blocks.** Kit, usual time and level are preferences. Only the avoid list is a hard limit.
- **Measured:** 755 offline tests pass. Held-out rule phrasings: 84.7% on the first run, 94.1% after one improvement round (target 90%; the set has been used twice, so this is no longer fully blind). Four reviews: 46 of 48 findings confirmed. Six live checks on the real library: 89 defects written down. What is left is listed in `results/r10-mvp-v2.md`.
- **Cannot be done as asked:** a fully automatic export for US accounts (the bot reminds and imports instead); Instagram images (links and Instagram's own embed only); outside picks are YouTube only.
- **Never run for real:** the Mac and Sendblue channels, real SMTP, the calendar link on a phone. No person has graded answers yet.
- **Spend:** $8.62 of the $10 cap. The cap needs a founder's word before any more live work.
- **Founders, please decide:** A-009 (this scope; Proposed, both founders); whether a level from the profile may ever narrow a request (now it only steers); whether a preview's pick counts as sent (open since day 2).
- **Derrick, please:** try the test page (`python3 -m mvp.bot --channel web` from `experiments/`, then `http://127.0.0.1:8765`) with your own requests, and say which answers you would not want to receive.

## Founders' summary - round 10, MVP day 2 (12 Nov 2026, late; `BRIEF-10.md`, `results/r10-mvp-day2.md`)

How it all works, in one document: "Digest bot MVP: how it works", https://claude.ai/artifact/MbuBQQMjVndxdeUhqvTcJ4

- **Not a weekly digest any more.** The bot answers when asked, sends once at any time ("in two hours", "tonight at 9"), keeps a request to run whenever the person asks, or repeats on chosen days. 24 of 24 timing phrasings are now handled correctly on the live model (13 before).
- **Test it without a phone:** from `experiments/`, `python3 -m mvp.bot --channel web`, then open `http://127.0.0.1:8765`. It is a message thread with the bot and a clock you can move forward to fire timed rules. On the Mac, `--channel mac --self-chat <your number>` lets you text yourself (untested on a real Mac).
- **Channel:** Sendblue is not the cheapest, only the one with a written rule for later sends. Pay nothing now. For the first outside testers: Photon's shared plan ($0 to $25) if it confirms later sends, otherwise Sendblue ($100). Details in BRIEF-10 section 6.
- **Reviewed and fixed:** three reviews, each checked by a verifier; all 32 confirmed points fixed (40 offline tests now). The 20 draft requests: 20 handled, 0 errors, 18 with picks, 7 cents.
- **Derrick, please:** try the test page; replace the 20 draft requests with your own and grade `data/mvp/eval/draft-6/grades.csv`; say whether a preview's pick should count as sent (BRIEF-10 section 12, point 8).
- **Still untested for real:** the Mac channel and the Sendblue channel.

## Founders' summary - round 10, MVP day 1 (12 Nov 2026; `BRIEF-10.md`, `results/r10-mvp-day1.md`)

- **Built:** `experiments/mvp/`, a bot that takes a request by message, turns it into a rule with a preview, searches the person's own library, and replies now or on schedule with picks that link to their posts. The reliability rules are enforced in code. Channels: console, this Mac's Messages app, and Sendblue (written; untested until a line exists).
- **Ran:** 20 draft requests on Derrick's library: 20 handled, 0 errors, 15 answers with picks, $0.06 in all, about 4 s a reply.
- **Derrick, please:** edit the 20 draft requests into your own (`data/mvp/requests.draft.jsonl` to `data/mvp/requests.jsonl`), grade the answers in `data/mvp/eval/draft-3/grades.csv`, and run the Mac channel once (`experiments/mvp/README.md`).
- **Open:** Sendblue's two questions (BRIEF-10 section 6); the session marks (section 10).

## Founders' summary — round 9 (`BRIEF-9.md`, 9 Nov 2026; full write-up `docs/research/2026-11-09-round9.md`)

**Is the processor good enough?** For finding a post on a topic you remember: probably yes, on AI grades. For finding one exact post you remember: **no**. The finalist stays **Q8**; nothing new was adopted in rounds 9.1–9.3 (stop rule fired).

- **Good enough now (AI grades, not yet anchored on Derrick's grades):** topic / "anything like it" searches show a good item in the top 5 for ~86–92% of real searches; content type ~80%.
- **Not good enough:**
  - **Exact posts you remember:** Q8 finds the target in the first screen only **30%** of the time on real searches (11 exact searches) and 45% on real YouTube searches (`known_test_clean`); proposed target 80%.
  - **Named creators:** ~40% (target 90%). The information is in our text; it is not used well. A code-only creator lookup (9.2) did not help.
  - **Time / behaviour ("when I…"):** ~53% on dev (n = 10). A time window parser fired too rarely to judge.
  - **Looks, sound, examples-of:** can't be measured on text-only judges; ~1 in 5 real Instagram searches needs visual information we don't have.
- **Q8's Instagram gain on real searches:** positive but **within noise** (+0.039 on `ig_real` topic, +0.047 on `facet_test`, +0.041 pooled, Holm 0.047), and it rests on AI grades; Derrick's own targets show no gain. The +0.110 on synthetic searches did not transfer at that size.
- **What would fix each gap:** exact-post recall → real click logs / the raw My Activity search history (learned ranking), a creator group (not a blanket creator list); creators → a better named-creator path tested on more real searches; time → behaviour signals with timestamps; looks / sound → an approved media route; and **Derrick grading ~100 top-5 items** to anchor every "good enough" number.
- **Media pilot (YouTube, research-only):** allowed for research, unclear for the product. $8.51 per 1,000 videos; full library $382–1,460 ($191–730 Batch). No gain beyond noise, because only 150 items were described. Recommended next: describe *every* candidate for ~20 real looks searches (~$4–9). Descriptions were **deleted** at round end.
- **Validation:** two non-Claude judges, 4-point grades, anchored on Derrick's calibration (A-005 accepted for this round). Judges agree with Derrick at κ 0.45–0.60 on relevant vs not overall (0.34–0.60 on Instagram calibration items). The two judges agree with *each other* at κ ≈ 0 on Instagram items in the final pool, a prevalence effect, so Instagram AI grades are weak evidence. *(Clarified 10 Nov 2026: the κ ≈ 0 is judge against judge, not against Derrick.)*
- **Spend in round 9:** OpenAI $0.99, Gemini $1.53 (media pilot $1.28) = **$2.52** of the $8 cap.
- **Founders, please decide:** keep A-005 permanently (two judges + Derrick's grades as the binding part); A-006 (accept the planner and Instagram-only te lists; defer the creator index; FM not default); the media route (legal read for YouTube; A-002 for Instagram); whether a "what is said" summary may be kept under rule 8 (recommended: not for now); **A-007** (Proposed: an optional `direction` on search requests — prefer `goal_ids`); the scorecard targets in `results/r9-scorecard.md`.
- **Please provide:** grades for ~100 top-5 items (15 min), ~25 more real exact-post searches, the raw My Activity search history or click logs.
- **Flags:** `BRIEF-9.md` and `results/derrick-calibration-2026-11-08.md` quote real search texts (founder-written, left unchanged; please redact if you agree). The harness showed Derrick's label files to the orchestrator when attached (recorded; not used for any method decision).

---

## Round 9 (`BRIEF-9.md`) — DONE (9 Nov 2026), details

- **Setup:** same session as round 8; `data/all/` kept. Q8 reproduces on dev (586/586, r1, from caches, 0 calls).
- **Derrick's decisions (prompt, 9 Nov):** A-005 accepted for this round (two judges from different model families, his calibration as the anchor, 4-point grades). The user-direction input is design only (reserve the field; don't build or test). No Instagram media fetched.
- **Derrick's files** stored evaluator-side in `data/all/evals/labels/derrick_inputs/` (`derrick-labels-2026-11-08.json`, `search-sheet-r9-answers.json`).
- **Rule slip, recorded:** the harness displayed both attached files in full to the orchestrator when they were attached. The orchestrator does not use their contents for any method decision, does not pass them to builders, and hands them only to evaluator-side agents.
- **Budget:** account left at start ≈ OpenAI $14.19, Gemini $12.90 (Derrick's round-8 figures minus round-8 spend). Round cap $8: caps exported per command, OpenAI **$9.70** (ledger $4.692 + $5.0), Gemini **$6.88** (ledger $3.878 + $3.0).
- **Round 9.1 verdict** (`results/r9.1-eval.md`, labels c4-r9.1: 271 pooled dev + facet_dev items, two judges, lower grade; 4-point disagreement 41%, relevant-vs-not 21%): **nothing adopted** (rounds without adoption: 1). **A1 (qi-v1 frame + rf-i1 refine) hurts:** dev nDCG@10 lin4 −0.043 [−0.097, +0.002], `ig_known_dev` mrr2 −0.032 [−0.062, +0.001], `known_dev` −0.009, facet_dev −0.017 (sign depends on the judge rule there); NI point clause fails on all four sets; worst on wrapper-word searches (−0.08, CI < 0), +13% cost, +0.7 s rewrite first screen. **A2 (router fix)** is non-inferior everywhere and slightly positive (dev +0.0065, `known_dev` +0.0057 [+0.001, +0.012]; fired known_dev 8: 6/0) but far below the gain bar and +11% cost; keeps the YouTube saving. **M** fails NI on `ig_known_dev` (−0.026, CI < 0; te reweighting). **M2** is flat on every set (facet_dev +0.012, MDE 0.06). **Media gate not met:** on looks searches with described targets M2 lifts target MRR +0.256 (13, MDE 0.254) but matched described distractors rise +0.176, so the media-specific part (~+0.08) is below the MDE; no graded facet cell reaches its MDE. No multimodal-embedding call; a fair test needs coverage-fair descriptions of all candidates or more real looks searches. Pilot cost $8.51 / 1k videos; full library $1,460 (≤ 3 h) / $929 (20 min) / $382 (5 min), Batch half. Track 2 runner verified intact (re-run from caches, 602/602). Eval spend $0.154; ledger OpenAI $5.444, Gemini $5.357.
- **Round 9.2 verdict** (`results/r9.2-eval.md`, labels c4-r9.2: 9 pooled dev + facet_dev items, all surfaced only by B3, two judges, lower grade): **nothing adopted** (rounds without adoption: **2**; one more meets the stop rule). **B1 (named-creator lookup, code only)** is non-inferior everywhere but gains nothing: dev −0.0003, facet_dev +0.0006, `known_dev` mrr2 −0.0050 [−0.015, +0.005] (NI point clause passes by 0.00002; fired 99: −0.019, 12/22; its 5 rewrite-path and 9 untagged firings are 0/5), `ig_known_dev` +0.0050 (one search). **B2 (soft time window)** fires on 12 searches in all; flat on every set (dev −0.0025, fired 4: −0.027, MDE 0.19); most dev `when` searches carry behaviour words, not time words. **B3 (frame added to qr-v1)** removes most of A1's loss (dev −0.043 → −0.009, `ig_known_dev` −0.032 → −0.001, wrapper trap −0.080 → −0.016) but adds nothing: dev lin4 −0.0089 [−0.024, +0.001] fails the NI point clause; facet_dev −0.002, `known_dev` −0.002, `ig_known_dev` −0.001; **+77% $ / 1k typed** and +0.7 s on the rewrite first screen. No facet or trap cell reaches its MDE; Holm p ≥ 0.48. Eval spend $0.011; ledger OpenAI $5.478, Gemini $5.361.
- **Round 9.3 verdict** (`results/r9.3-eval.md`, labels c4-r9.3: 13 pooled dev + facet_dev items, 9 surfaced only by C2 and 4 only by C1, two judges, lower grade): **nothing adopted** (rounds without adoption: **3**; **BRIEF-9's stop rule fires**, so the loop ends and the final held-out scoring follows: the finalist is still Q8, scored with FM). **C1 (personal vocabulary map, code only)** is non-inferior and inert: dev −0.0012, facet_dev −0.0022, `known_dev` mrr2 +0.0009, `ig_known_dev` +0.0004; it fires on 0 of 17 shorthand-tagged searches (its purpose), mostly on collection-name terms; its creator alias is +0.036 on 10 known_dev searches (MDE 0.24). **C2 (rf-i1 intent-aware refine with the cached frame, retrieval unchanged)** is the only round-9 arm with a consistent positive sign: facet_dev lin4 **+0.0254 [+0.010, +0.043], 7/0** (MDE 0.026, Holm p 0.011; refined 7: +0.058), dev +0.0026, `known_dev` −0.0024 (10/10), `ig_known_dev` +0.0060; wrapper trap +0.011 (A1 −0.080). It fails the gain rule (< 0.03 with +36% $ / 1k typed; ≥ 0.02 branch needs no extra cost), adds +2.9 s to the refined screen, and its facet_dev gain rests wholly on AI grades of non-target items (Derrick's target-only labels: 0.000). Flag: the experimenter tightened two C1 map thresholds before preregistration (library-only, no search seen) without recording it in LOG. Eval spend $0.015; ledger OpenAI $5.513, Gemini $5.365.

**Round 9 final held-out** (9 Nov 2026; `results/r9-final.md`; fresh evaluator, $0.20)
- **`facet_test` scoring 1 of 3** (H0r8, Q8, FM once each): 259 pooled items on the 12 like searches, two judges, lower grade, merged as round r9.F (backup `evalset.pre_r9.F.jsonl`; no existing grade touched). `known_test_clean`, `ig_known_test` and `ig_real` were re-read per facet and per trap from the unchanged runs: no new scoring.
- **Like searches (12):** Q8 − H0r8 **+0.047 nDCG@10 lin4 [−0.008, +0.102]**, 8/4, MDE 0.091, Holm 0.21: within noise, positive in every repeat and on every AI-label variant (+0.044 to +0.065). The gain is on the YouTube like searches (4: +0.118); Instagram (8) +0.012.
- **It rests entirely on AI grades:** 99% of relevant top-10 items are this step's grades. On Derrick's own targets Q8 − H0r8 is −0.024 (0/1/11); before pooling −0.024, after +0.047.
- **Exact searches (3):** no method puts the target in the top 10. Over all 11 real exact searches (ig_real + facet_test) Q8 hit10 is 0.30 [0.09, 0.58] against the proposed 80%.
- **FM − Q8 on facet_test: +0.000** [−0.041, +0.038], 2/1/9 (refine on 4 of 15), at +90% cost ($0.200 vs $0.105 per 1k). FM has no real-search support; its held-out case is synthetic Instagram only (+0.025).
- **Both real sets together (35 like searches, descriptive):** Q8 − H0r8 +0.041 [+0.001, +0.078], 21/12, MDE 0.057, Holm 0.047. FM − H0r8 +0.051 (Holm 0.017); FM − Q8 +0.010.
- **Per facet / per trap:** no real-search cell moves past its MDE. `known_test_clean` is flat everywhere (named creator +0.028, MDE 0.054). On synthetic `ig_known_test`, only all (+0.110) and looks (52: +0.130, MDE 0.102) clear their MDE.
- **The BRIEF-9-quoted `ig_real` search changes nothing:** topic + meta +0.039 without it (22) vs +0.037 with it (23).
- **Judges on facet_test:** κ relevant vs not 0.54 overall, **−0.01 on Instagram items**; mean grade 2.0 of 3, so good5 is 1.00 for H0r8 and Q8 (ceiling). Scorecard: new held-out column; known item missed on every held-out set (KTC 0.45, IGK 0.69, FT 0/3), named creator KTC 0.40.
- **Scorings left:** `facet_test` 2, `ig_real` 2, `known_test_clean` 2, `ig_known_test` 2. Flag: the runner logs facet_test rewrites under `c6_query_rewrite`, not a split-tagged purpose (rankings unaffected). Ledger: OpenAI $5.685 of $9.70, Gemini $5.406 of $6.88.

## Round 8 (`BRIEF-8.md`) — DONE (8–9 Nov 2026). Summary for the founders

- **Recommendation: B8.5 ("Q8").** LLM-free router (short keyword searches skip the rewrite) → 3-large dense (int8, 1 KB/item) + BM25 + RRF, with a soft platform prior from the user's own library, te lists for Instagram items only, and a gpt-5-nano refine of the top 20 only for rewrite searches read as YouTube.
  - Held-out: ties H0 on 216 real YouTube searches (mrr2 0.301 vs 0.299, within noise); **+0.110 [+0.057, +0.162]** on 150 synthetic Instagram searches (te-biased set).
  - **Cost −61%** ($0.049 vs $0.127 per 1k typed); first screen 0.58 s p50 on keyword searches (vs 1.97 s), refined screen ~3.5 s; storage −50% vs the float16 file.
  - **FM** (gpt-5-mini refine) is optional: +0.026 more on Instagram (below the bar), +86% cost.
- **Validation audit:** AI judges agree with each other (κ 0.66) but only moderately with Derrick (κ 0.39–0.49); dev can only detect Δ ≥ 0.05; most past "near misses" were noise. Protocol fixed; **A-005** proposes dev-as-screen + large held-out confirmation + two judges + a Derrick calibration sheet.
- **Architecture:** the LLM rewrite was ~92% of cost; round 8 removed it from 69% of searches with no measured loss. **A-006** (planner, per-platform lists, agent tool surface) now has held-out support for the planner and Instagram te lists; creator index and refine do not.
- **Not adopted:** creator index, wider routing, interaction prior, per-field YouTube lists, binary vectors, te-weight ramps, refine on the fast path.
- **Spend in round 8:** about $1.81 OpenAI (incl. $0.60 vector rebuild) and $0.10 Gemini. Ledger now OpenAI $4.69, Gemini $3.88.
- **Founders, please:** decide A-005 and A-006; write 30–40 real Instagram searches (to settle the te bias); grade a calibration sheet; upload the raw My Activity search history (or click logs) to unblock learned fusion; plan an int8 dot kernel for the desktop build.
- Full write-up: `docs/research/2026-11-08-round8.md`. Rounds 8.1–8.8 detail below.


**Round 8 final held-out** (9 Nov 2026; `results/r8-final.md`; fresh evaluator, $0)
- **`known_test` scoring 1 of 3 and `ig_known_test` 1 of 3.** H0r8, B8.5 = Q8 and B8.8 = FM were scored once per set, all together. There was no pooling (known-item sets) and the labels are unchanged. Run integrity checks pass: FM differs from Q8 only by reordering the refined top 20, and 0 refines failed.
- **`known_test_clean` (216, primary) shows no difference** in mrr2: H0r8 0.299, Q8 0.301, FM 0.309.
  - FM − H0r8 +0.010 [−0.019, +0.040]; Q8 − H0r8 +0.003 [−0.026, +0.031]; FM − Q8 +0.008 [−0.001, +0.018] (Holm 0.16).
  - All are within noise (MDE 0.040 / 0.041 / 0.013), and none loses.
- **Full `known_test` (381):** FM − H0r8 +0.024 [+0.005, +0.044] and FM − Q8 +0.009 [+0.002, +0.017], both Holm 0.022; Q8 − H0r8 +0.016 (Holm 0.06). The extra over the clean set comes from the 165 non-clean searches, which are session-correlated with `known_dev` (Q8 − H0r8 there is +0.033), so read it as leak-tilted.
- **`ig_known_test` (150):** Q8 − H0r8 **+0.110 [+0.057, +0.162]**, 93/25 (Holm 1e-4; dev +0.130). FM − H0r8 +0.135. FM − Q8 **+0.026 [+0.006, +0.049]**, 8/1 (Holm 0.011; dev +0.040), which is below the 0.03 gain bar and the MDE (0.031).
- **Confirmed:** the package's Instagram gain (about 85% of the dev size). FM's Instagram increment, in direction and family-wise (about 64% of the dev size), again on searches the prior misreads as YouTube (36: +0.103). The instant path's YouTube non-inferiority.
- **Not confirmed:** the dev-side small YouTube loss (`known_dev` −0.007 does not replicate; held-out is flat to slightly positive). The claim that mini ≈ nano on YouTube: refined `known_test` searches gain +0.077 (43), but this is not significant on the clean set. The dev nDCG@10 claims were not tested (no graded topic held-out set was scored).
- **te bias is unresolved, not refuted.** `ig_known_test` shares the generator and its bias.
  - Q8's gain on searches with no te-only word is +0.088 [+0.023, +0.152] (86), against +0.139 on those with one. The no-shared-word group is +0.049, within noise (22).
  - FM's increment leans on te-word searches (+0.043 vs +0.012).
  - Settling it needs real human Instagram searches.
- **Cost (corrected):** H0r8 / Q8 / FM are $0.128 / $0.029 / $0.067 per 1k typed on `known_test` and $0.130 / $0.102 / $0.153 on `ig_known_test`. Over all 531 held-out typed searches: $0.127 / $0.049 (−61%) / $0.092 (+86% vs Q8). First screen p50 is 0.58 s (`known_test`) and 2.05 s (`ig_known_test`), against 1.97 s for H0r8. Refined screen p50: 3.50 s (Q8), 3.77 s (FM).
- **Bug found (cost only, rankings unaffected):** `final8_heldout._timed` records the last ledger row written since its call started, and the 3-large timing pass overlapped the refine passes. So 24 repeat-3 timing entries carry a refine row's cost, and the runner report's `ig_known_test` means ($0.146 / $0.112 / $0.163) are overstated by $0.010–0.016.
- **Evaluator's read:** Q8 is confirmed as the round-8 result. FM is a defensible but marginal upgrade: +0.026 synthetic Instagram and +0.008 YouTube for +$0.043 per 1k typed. Confirm it on real Instagram searches before relying on it. Scorings left: `known_test` 2, `ig_known_test` 2. There is no LOG row for this scoring yet.

- **Setup:** data rebuilt from the split zip into `data/all/`. `corpus/emb/oai512` (3-small, $0.08) and `oai3l_1024` (3-large, $0.52) re-embedded with the id order reconstructed (Instagram = round-1 store order, 20,202; YouTube = titled items in file order, 100,967; total 121,169 = the original count).
- **H0 does not reproduce bit-exactly:** 0 of 55 rankings identical 1,000 deep, but mean top-10 overlap with `r7/h0_r*` is 0.998–1.000 (9–11 of 55 searches differ somewhere in the top 10). Fresh embeddings of the same texts differ at float level. **Round-8 base = `runs/r8_base/h0r8_r{1,2,3}` (H0 on the rebuilt vectors).** The first evaluator scores old vs rebuilt H0 on dev to size the drift. C0 (`r4.2/c0x`) is likewise only approximately reproducible on the rebuilt 3-small store.
- **Budget:** Derrick: $16 OpenAI and $13 Gemini left. Ledger `data/all/ai_runs.jsonl` at start: OpenAI $2.882, Gemini $3.776. Caps: OpenAI $18.0 (env), Gemini **$16.0** (exported per command). Each round < $2.
- **Setup done:** `ig_known_dev` / `ig_known_test` built by an evaluator (150 / 150 synthetic half-remembered searches for saved/collected Instagram items, gemini-3.5-flash-lite, $0.08; `results/r8-ig-known-build.md`).
- **Phase A done** (`results/validation-audit.md`, $0.05): judges agree with each other at κ 0.66 but with Derrick at only κ 0.39–0.49 (slightly stricter, esp. on thin items). Median per-search SD of Δ 0.117 → detectable Δ at 80% power: 0.116 (10 searches), 0.075 (21), 0.050 (44), 0.017 (381). Most past near misses and single held-out verdicts were within noise; no round-4–7 pass survives Holm/BH. known_dev targets are clean in 62.5% of hand-checked pairs; use MRR / success@10 on the grade-2 target only (`mrr2`, `s10_2`); `known_test_clean` (216, session-disjoint) is the primary held-out YouTube set. PROTOCOL.md updated (pool always; MDE, Holm, grade-sensitivity, pooled share in every report; held-out hygiene). **A-005 Proposed** (dev = screen; confirm on large held-out sets; two judges; Derrick calibration sheet).
- **Phase B done** (`docs/research/2026-11-08-architecture-review.md`): the LLM rewrite is ~92% of cost and ~1.8 s of 2.0 s p50 and has never been tested on short keyword searches; ranked options: (1) code query planner with a no-rewrite keyword path, (2) deterministic creator index, (3) LLM refine of the top 20, (4) learned fusion, (5) MCP tool surface, (6) local sparse/late-interaction/quantization for desktop. **A-006 Proposed.**
- **Round 8.1 in flight:** experimenter building H0r8 on `known_dev` / `ig_known_dev`, and arms H5d (deterministic creator search), I (instant path, no rewrite), R (LLM-free shape router).
- **Round 8.1 verdict** (`results/r8.1-eval.md`, labels c4-r8.1): the vector rebuild moved H0 by −0.001 on dev. **R (route-r1) is adopted as cheaper-equivalent by the round-8 rule, marginally.** Cost $0.042 vs $0.128 / 1k and p50 0.37 vs 1.91 s; dev −0.005 [−0.018, +0.007], `known_dev` mrr2 −0.000, `ig_known_dev` +0.006. But the dev point clause fails on seed labels (−0.0095), and the saving comes only from short keyword searches. I fails non-inferiority (dev −0.076). **H5d fails the gain rule** (dev +0.008, within noise) and loses on `known_dev` mrr2 (−0.018 [−0.031, −0.007]), through misread platform calibration, not creator search. **Finalist by the rule: R** (H0r8 plus the instant path for short searches; rewrite-routed searches are identical to H0r8), pending the orchestrator's review of the flags.
- **Orchestrator decision after 8.1:** R accepted as the round-8 base (**B8.1 = `runs/r8.1/route_r*`**), with the evaluator's flags recorded (fragile dev point clause; saving depends on the search mix). Rounds without adoption: 0. Next, round 8.2: platform prior from the user's own library (replacing the misreading calibration), a pared-down package (guarded filters + creator profiles, no calibration / soft time / format), and an LLM refine of the top 20.
- **Round 8.2 verdict** (`results/r8.2-eval.md`, labels c4-r8.2, 46 new pooled grades): **P (prior-p1) is adopted by the round-8.2 rule, driven by `ig_known_dev` alone.** It gives mrr2 +0.031 [+0.003, +0.059], 54/12, at $0 extra (Holm p 0.048, so it passes the rule, not the family-wise test; s10_2 +0.044, Holm 0.014). It is non-inferior on dev (+0.001) and `known_dev` (−0.0042 [−0.0092, −0.0004], point clause by 0.0008). Flags: fragile (CI > 0 lost without the best search); the gain sits on a synthetic single-platform set; dev MRR −0.022, dev yt −0.014; wrong platform reads still cost −0.04 / −0.13. Its read favours the target's platform on 88% / 87% of searches vs 70% / 74% for round 7's text read, and on dev 71% vs 74%. **F (LLM refine of the top 20)** gains on dev, +0.040 [+0.006, +0.080] 18/9, all YouTube (+0.081). That passes the rule but not Holm (0.061), and it is below the MDE. F fails non-inferiority on `ig_known_dev` (−0.022 [−0.063, +0.017]) and costs +80% and +1.4 s p95: **not adopted**. **L (lean)** dev +0.011, within noise; not adopted.
- **Orchestrator decision after 8.2:** P accepted as the base (**B8.2 = `runs/r8.2/prior_r*`**) with the evaluator's flags (gain rests on `ig_known_dev`; tiny `known_dev` loss). Rounds without adoption: 0. Round 8.3: refine gated to YouTube-read rewrite searches; tighter creator-name match in P; te lists for Instagram items only.
- **Round 8.3 verdict** (`results/r8.3-eval.md`, labels c4-r8.3, 8 new pooled grades, 1 relevant): **two arms pass the round rule, each on one set.** **FY (refine gated to rewrite searches read as YouTube)** gives dev +0.032 [+0.005, +0.066] 12/2, all YouTube (+0.058); it is non-inferior on `known_dev` (+0.002) and `ig_known_dev` (+0.001; F's −0.022 loss is gone). It passes the rule, not the family-wise test (Holm 0.069), it is below the MDE (0.045), and CI > 0 is lost without the best 2 searches. It costs +28% per 1k typed searches and +1.2 s p95: **adopted by the rule, driven by dev alone**. **TI (te lists, Instagram items only)** gives `ig_known_dev` mrr2 +0.094 [+0.063, +0.128] 81/16 (Holm < 0.001). It is non-inferior on dev (+0.006 [−0.023, +0.039]) and `known_dev` (−0.004 [−0.009, −0.001], point clause by 0.0009). But that set is the preregistered biased one: searches sharing no word with the target's te summary gain only +0.031 (within noise, 26), and those whose shared words also appear in the caption or creator gain +0.078 (86). Dev ig +0.035 is within noise; dev yt −0.024 and `known_dev` −0.004 are small YouTube losses with CI < 0 (vs B8.1, `known_dev` is now −0.008): **adopted by the rule, driven by `ig_known_dev` alone**, with strong flags. FY and TI were not tested together. **PC (stricter creator match)** is essentially a no-op (0.000 / 0.000 / −0.001): not adopted.
- **Orchestrator decision after 8.3:** TI accepted as the base (**B8.3 = `runs/r8.3/ti_r*`**): its `ig_known_dev` gain survives Holm and the bias split (no-shared-word subset +0.031, within noise), but it costs YouTube searches a little (dev yt −0.024; `known_dev` −0.004). FY passes on dev only and is untested with TI. Rounds without adoption: 0. Round 8.4: (a) te lists gated by the platform prior (Instagram reads only), (b) TI + FY together.
- **Round 8.4 verdict** (`results/r8.4-eval.md`, labels c4-r8.4, 5 new pooled grades, 2 relevant): **TFY (TI + the refine gated to rewrite searches read as YouTube) is adopted by the round rule, driven by dev.** Dev +0.038 [+0.010, +0.071] 12/3 vs B8.3, mostly YouTube (+0.066); it passes the rule **and** the family-wise test (Holm 0.021), but is below the MDE (0.045), so within noise. CI > 0 survives dropping the best 2 searches, and 0–2% of the Δ rests on new grades (no-AI grades +0.040). It is non-inferior on `known_dev` (+0.001) and `ig_known_dev` (−0.004 [−0.022, +0.011], point clause by 0.0012). It costs +28% / 1k typed and +1.2 s p95, as FY did. **TG (te lists only when the prior reads Instagram) is not adopted:** dev −0.001, `known_dev` 0.000, and `ig_known_dev` −0.016 [−0.028, −0.006] 1/17 (NI fail). The gate keys on the wrong searches: TI's `known_dev` loss sits on the 45 YouTube searches P misreads as Instagram (−0.035), which TG keeps, while TG drops TI's gain on the 20 Instagram searches P misreads as YouTube (−0.113). **Cumulative vs H0r8 (rounds 8.1–8.4, TFY as B8.4):** dev +0.040 [−0.007, +0.091] 22/14 (ig +0.053, yt +0.027; within noise, MDE 0.072); `known_dev` mrr2 −0.008 [−0.025, +0.012]; `ig_known_dev` mrr2 +0.127 [+0.075, +0.181] (te-biased set). Cost $0.054–0.055 vs $0.128 / 1k (−58%), typed p50 0.46–0.47 vs 1.90 s (−75%), p95 3.4–3.5 vs 2.2 s (+1.2 s). For B8.3 (TI) vs H0r8: dev +0.002 (yt −0.038), `known_dev` −0.009, `ig_known_dev` +0.130. For B8.3 vs P: dev +0.006, `known_dev` −0.004, `ig_known_dev` +0.094.
- **Orchestrator decision after 8.4:** TFY accepted as the base (**B8.4 = `runs/r8.4/tfy_r*`**). Rounds without adoption: 0. Round 8.5: te-list weight scaled by the platform prior (fixes the misread-as-Instagram side TG missed); int8 and binary (+ float rescoring) quantization of the 3-large item vectors as cheaper-equivalent arms for desktop storage.
- **Round 8.5 verdict** (`results/r8.5-eval.md`, labels c4-r8.5, 9 new pooled grades, 2 relevant): **Q8 (int8 item vectors, no rescoring) is adopted as cheaper-equivalent on storage** (1,024 B / item: −50% vs the float16 file, −75% vs float32 RAM). Every non-inferiority clause passes with margin: dev −0.0012 [−0.004, +0.001], `known_dev` mrr2 +0.0008 [−0.000, +0.002], `ig_known_dev` +0.0032 [−0.000, +0.008]; the unrefined subsets are flat (+0.0002 / +0.0004 / +0.0008). Flags: as run, typed p50 is *worse* (0.59–0.60 vs 0.44–0.45 s), because numpy upcasts int8 (scan 48.8 vs 10.7 ms), so it needs an int8 kernel; s10_2 −0.005 / −0.007 sits at the clause line (within noise; the rule uses mrr2). **QB (binary top 400 + int8 rescoring) is not adopted:** dev −0.015 [−0.032, −0.003] 4/7 fails both NI clauses. The loss sits on refined searches whose top-20 set the candidate stage changed (unrefined 0.000); s10_2 also drops on the known sets (−0.006 / −0.013). **TS (te weight ramped on q_ig) is not adopted:** no gain anywhere (`known_dev` +0.002; on the 45 searches P misreads as Instagram +0.005 vs TI's −0.035 there). It fails the NI point clause on dev (−0.007; ig −0.016) and `ig_known_dev` (−0.0096; the 20 P misreads as YouTube lose −0.063, TG lost −0.113). The ramp mostly zeroes te on correct YouTube reads, not on the misreads (mean w 0.75 there). Holm (gain family = TS): 0.88 / 0.069 / 0.92. No verdict rests on new grades (≤ 0.2% share; seed and no-AI labels give the same calls). **Cumulative vs H0r8 with Q8 as B8.5:** dev +0.039 [−0.008, +0.090], `known_dev` −0.007, `ig_known_dev` +0.130; −58% cost; item vectors 4× smaller than in RAM.
- **Orchestrator decision after 8.5:** Q8 accepted as the base (**B8.5 = `runs/r8.5/q8_r*`**), with the flag that the desktop build needs an int8 dot kernel (numpy upcasts; local p50 +0.13 s as run). Rounds without adoption: 0. Round 8.6 targets `known_dev` (YouTube known-item, flat all round): a YouTube interaction prior (watch count / rewatch / like / playlist) and per-field keyword lists (title vs channel).
- **Round 8.6 verdict** (`results/r8.6-eval.md`, labels c4-r8.6, 23 new pooled grades, 9 relevant): **nothing adopted** (rounds without adoption: 1). **WP (capped YouTube interaction prior) is not adopted:** no gain on a valid set. Dev is −0.0049 [−0.016, +0.003]; the clean dev yt read is −0.0095 (within noise, MDE 0.030), all of it on refined searches (unrefined yt +0.0025). `ig_known_dev` is −0.0042 [−0.012, +0.001]. `known_dev` (confounded) is +0.0014 as run. Its gain sits on targets whose boost comes from the label-defining watch (+0.032), and searches with an unboosted target lose −0.014. Recomputing the target's boost with one fewer watch gives **−0.016 [−0.027, −0.006]** on the 335 unrefined searches. So an end-of-export interaction prior cannot be judged on `known_dev` without interaction timestamps, and it displaces unboosted targets. **FL (title-only + channel-only YouTube BM25) is not adopted:** no gain. It fails the NI point clause on dev (−0.0085 [−0.025, +0.006]) and `known_dev` (mrr2 −0.0114 [−0.025, +0.003]; s10_2 −0.015 [−0.031, −0.001]), under every label variant. The `known_dev` loss is on the unrefined instant path (−0.012) and on searches with a non-empty channel list (334 of 381: −0.016). The channel list fires almost everywhere, and Instagram items in `known_dev` top 10s rise from 0.061 to 0.073. `ig_known_dev` is +0.002. Holm (2 arms; FL alone on `known_dev`): no raw p below 0.36. No verdict rests on new grades (WP 0%, FL 2.2% share; seed, g1 → 0 and no-AI labels give the same calls). Both arms are $0 extra, +0.01 / +0.02–0.035 s local; round spend $0.038 (builder refine calls). **Cumulative vs H0r8 (B8.5 unchanged):** dev +0.039, `known_dev` −0.007, `ig_known_dev` +0.130 at −58% cost.
- **After 8.6:** rounds without adoption: **1**. Next (8.7): learned fusion from usage (review option 4) if an evaluator can build a search→watch training pool disjoint from `known_dev` / `known_test` (session-disjoint, no shared targets).
- **Round 8.7 verdict** (`results/r8.7-eval.md`, labels c4-r8.7, 7 new pooled grades, 3 relevant): **nothing adopted** (rounds without adoption: **2**; one more meets the stop rule). **CI (creator-level index, top 5 creators' items as an extra 0.5 RRF list on every typed search) is not adopted:** no gain (dev +0.0034 [−0.006, +0.012], within noise; 76% of it from the new grades), and it fails the NI point clause on both known-item sets: `known_dev` mrr2 **−0.0185 [−0.033, −0.006]** 49/65 and `ig_known_dev` **−0.0221 [−0.040, −0.005]** 11/39, on the deterministic instant path, in every repeat. It acts by displacement: targets whose creator has ≥ 2 items (so could be in the list) are flat (+0.003 / +0.001), and singleton-creator targets lose (−0.106 / −0.055); name-matched searches show no gain either (−0.005 on 109). **R2 (wider instant routing, 69% → 90% instant) is not adopted as cheaper-equivalent:** the ≥ 30% saving holds on all typed (−64% $ / 1k) and the known mixes (−69% / −77%), but **not on the dev mix (−29.4% $, −23% p50)**; and NI fails on dev (−0.0239 [−0.066, +0.009]) and `ig_known_dev` (mrr2 −0.0227 [−0.055, +0.006]; s10_2 −0.036), by both clauses. `known_dev` is non-inferior (−0.0039 [−0.012, +0.004]). Dev's loss sits on the 5 moved searches B8.5 refined (−0.28), while the 5 moved unrefined gain (+0.07); on `ig_known_dev` the rewrite itself pays (moved unrefined s10_2 −0.09). Holm (2 arms): no raw gain p below 0.23. No verdict rests on new grades (seed, g1 → 0 and no-AI labels give the same calls).
- **After 8.7:** two independent verifiers reproduced every number and agree with both verdicts. Rounds without adoption: **2** (one more stops the loop). Learned fusion is blocked (no disjoint search→watch pool; needs the raw My Activity search history or product click logs). Round 8.8: refine on the instant (fast) YouTube path, and a stronger refine model on the existing gate.
- **Round 8.8 verdict** (`results/r8.8-eval.md`, labels c4-r8.8, 6 new pooled grades, 4 relevant): **FM (gpt-5-mini instead of nano in the refine, same gate) is adopted by the gain rule** and passes Holm. `ig_known_dev` mrr2 **+0.0401 [+0.018, +0.065]** 12/0 (MDE 0.036, Holm p 0.002; s10_2 +0.022 [+0.004, +0.042]); dev +0.0003 [−0.004, +0.004] and `known_dev` +0.0037 [−0.004, +0.012] are non-inferior and within noise. Flags: the whole gain sits on the 17 `ig_known_dev` searches the prior misreads as YouTube (+0.354 there, where nano is about neutral vs the pre-refine order); without the best 2 searches it is +0.0285 (< 0.03, CI > 0); the synthetic set is lexically biased toward text-reading rerankers; on YouTube targets mini ≈ nano (dev refined +0.0006, `known_dev` refined +0.031, MDE 0.093). Cost: +$0.048 / 1k typed ($0.055 → $0.103, +88%; dev mix ×2); refined screen +0.2 s p50, first screen unchanged. **FK (nano refine also on the instant YouTube path) is not adopted:** no gain (`known_dev` mrr2 +0.0012 [−0.018, +0.021]; its 290 newly refined searches 56/53), and it fails the NI point clause on `ig_known_dev` (−0.0072 [−0.021, −0.000]; the 7 newly refined Instagram targets −0.153, 0/4), at +80% $ / 1k typed (×3.2 on `known_dev`). No verdict rests on new grades (≤ 0.7% share; seed, g1 → 0 and no-AI labels give the same calls). Rounds without adoption: **0 if the orchestrator accepts FM** (3, and the stop rule fires, if it declines). `ig_known_test` is the natural confirmation for FM.
- **After 8.8:** FM accepted as **B8.8** (gain on `ig_known_dev` only, +88% cost; see LOG). The loop ends here by orchestrator decision (agenda and evaluable review options exhausted; learned fusion blocked). Final held-out scoring: B8.8, H0r8, B8.5 on `known_test` (clean) and `ig_known_test`.

## Final held-out (round 7) (7 Nov 2026; `results/r7-final.md`)

- **`test2` scoring 3 of 3 and `yt_holdout` scoring 3 of 3. Both sets are now used up.** `test` has 2 left (contaminated for round-5 ideas: qs-v1, creator search, te lists).
- Frozen C0, H0 (= G4), H5 and **H5b (preregistered)**, scored once per set after pooling (test2 18 items, `yt_holdout` 58) and blind judging ($0). Labels c4-f7, backup `evalset.pre_final7.jsonl`; Derrick's marks and earlier grades untouched.
- **Levels:** test2 C0 0.448, H0 0.501, H5 0.519, **H5b 0.538**; `yt_holdout` C0 0.388, H0 0.445, **H5 0.470**, H5b 0.450.
- **vs C0 (21 searches pooled):** H5b **+0.075 [+0.026, +0.128], 15/4**; H5 **+0.076 [+0.022, +0.135], 15/4**; H0 **+0.055 [+0.013, +0.103], 15/4**. All lower bounds > 0 on 20/20 seeds, every repeat positive, and all hold without the creator-search cells.
  - test2: H5b +0.089 [+0.022, +0.174] 8/1 (seed +0.052, CI > 0); H5 +0.070 7/2; H0 +0.053 (= round 6's G4).
  - `yt_holdout`: H5 +0.081 8/2; H5b +0.061 7/3; **H0 +0.056 [+0.003, +0.119] 8/2** (seed +0.058, CI > 0): the first held-out YouTube confirmation of 3-large.
- **vs H0 (21):** H5b +0.020 [−0.008, +0.047] 12/5, H5 +0.021 [−0.006, +0.051] 10/6; half of each sits in creator-search cells. test2 alone H5b +0.036 [+0.007, +0.069] 6/1, but `yt_holdout` +0.005 6/4 (seed −0.015). **Not confirmed.**
- **te lists (H5b − H5):** test2 `both` +0.032, `yt_holdout` −0.020 (2/6; seed CI below 0); net −0.001, 7/7. The dev trade (help mixed / Instagram, hurt YouTube) is confirmed.
- **Parts on held-out (vs H0):** calibration helps when the router reads the platform right (+0.05 to +0.06) and hurts when it reads a YouTube search as Instagram (−0.064 H5, −0.083 H5b; 0 of 4 test2 `yt`, 2 of 9 `yt_holdout` typed); soft time loses in H5 on test2 (−0.048, 0/2); the guarded filter won once (+0.21); creator search 2 wins, 2 ties, 1 small loss.
- **Problems:** creator search depends on Python string hashing (9/30 test2 and 6/27 `yt_holdout` typed cells are one draw); test2's H0 vs C0 is round 6's number reused; no `ig`-scope held-out search; 76 new grades by one judge (≤ 8% of relevant top-10 items; no verdict changes with them set to 0).
- **Recommendation (for the founders):**
  1. **Adopt H0 (C0 + text-embedding-3-large 1,024 d) as the new processor.** Confirmed on dev (+0.022, 25/12) and on both held-out sets; +$0.011 per 1k searches, about +0.1 s.
  2. **Do not adopt H5b.**
  3. **Keep H5 as the package candidate, not adopted:** its gain over C0 is confirmed, its increment over H0 is not (+0.021 held-out, +0.006 dev), and it costs +$0.164 per 1k and +0.8 s unless qs-v1 is merged into the rewrite.
- **Next, to settle the rest:** make creator search deterministic; build H5-lite (H0 + confidence-gated calibration + guarded filters + creator search / H4 profiles, qs-v1 merged; no soft time, no format boost, no te lists); score H0 vs H5-lite (H5 as reference) on a **fresh Derrick set of about 40–45 searches**, about a third each `ig` / `yt` / `both`, with 6–8 creator recalls, 5+ time / behaviour searches and YouTube searches that do not name the platform. `test` could give H0 vs C0 one more check.

## Round 7 (`BRIEF-7.md`): cheap classifiers plus the combined package (evaluated 7 Nov 2026; `results/r7-eval.md`)

- **Adopted: nothing. Finalist stays C0** (dev 0.481 on c4-r7). No arm passes clause 1 against C0 or H0.
- **Levels:** C0 0.481, H0 (= G4, rebuilt) 0.504, H1 0.505, H2 0.504, H3 0.500, H4 0.507, **H5 0.510**, **H5b 0.516**.
- **Per scope:** the Instagram side gains robustly; the YouTube side does not.
  - vs C0: H5 ig **+0.057 [+0.012, +0.101]**, H5b ig **+0.087 [+0.034, +0.151]** (both 20/20 seeds, both > 0 without the best search).
  - yt: H5 −0.000, H5b −0.018. vs H0: H5 yt −0.014, H5b yt −0.032.
- **H5b vs C0 +0.034 [−0.012, +0.085], 24/15/5** (lower bound < 0 on 20/20 seeds). H5 vs C0 +0.028 [−0.012, +0.069], 24/14/6.
- **vs H0 every part is ≈ 0 overall:** H1 +0.002, H2 +0.000, H3 −0.003, H4 +0.004, H5 +0.006, H5b +0.012. The bulk of the package's gain over C0 is 3-large (+0.022).
- **Where parts fired (vs H0, dev cells):**
  - helped: H1's guarded filters (3 searches, +0.150 per cell; one yt behaviour search), router calibration when the platform read is right (+0.031 [+0.005, +0.062], 18 searches), H4 (1 search, +0.24), H2 tone (3 searches, +0.015);
  - hurt: H1 soft time (−0.032 per cell, 18 searches), calibration when the router reads the other app (**−0.071 [−0.155, −0.001]**, 7 searches; H5 −0.072, H5b −0.125), router-gated creator search (2 searches, −0.12);
  - nothing: H2 format (0.000).
- **Flagged weaknesses all show in the scores:**
  - dev yt searches are read yt 8 / both 7 / ig 5;
  - 20 of 26 soft-time cells come from guard-dropped windows (16 'new'), and they lose;
  - H5b raises Instagram items per yt top 10 from 1.61 to 2.27, so H5b vs H5 is yt −0.018 in every repeat and ig +0.030 in every repeat.
- **Labels:** c4-r7 = c4-t2b + 51 blind evaluator dev judgments (2/11/38) over 16 searches; backup `evalset.pre_r7.jsonl`. Unjudged@10 0.00. With this round's 1s set to 0, no verdict changes.
- **Cost / latency vs C0:**
  - H5 / H5b $0.294 per 1k as run (+$0.174; $0.062 / $0.051 per +0.01); about $0.131 if qs-v1 is merged into the rewrite call (estimate).
  - +0.8 to +1.0 s at p50 and p95, all from the separate qs-v1 call.
  - H1 / H3 cost as H0.
  - Judging $0. OpenAI $2.882 of $9.50; ledger $6.657.
- **Package for the last `test2` scoring: H5b** (better of H5 / H5b on dev, as preregistered), with **C0** and **H0** as references.
  - No run isolates a pared-down package. The clearly harmful parts (misread calibration, soft time) are inside both packages.
  - Risk: test2 is 4 `yt` + 6 `both` with no `ig` scope, so H5b's weakness is tested directly and its strength only through `both`. Expect a yt loss.
  - Fallback if the orchestrator prefers it: H5.
- **Remaining scorings:** `test2` 1 left, `test` 2 left, `yt_holdout` 1 left; none touched this round.
- **Next, if the loop continues:**
  - keep the guarded filters and 3-large;
  - gate calibration on router confidence, or drop it for yt reads;
  - drop soft time and the format boost;
  - keep te lists away from yt searches.

## Held-out test2 (round 6) (7 Nov 2026; `results/r6-test2.md`)

- **Scoring 2 of 3 on `test2`** (Derrick's 10 searches: 4 `yt`, 6 `both`). Frozen C0, G4 and G5 (`runs/final2/c0x_test2_r*`, `runs/final3/{g4,g5}_test2_r*`), scored once after pooling and blind judging.
- **Scores:** C0 0.448, **G4 0.501**, G5 0.480.
- **G4 vs C0: +0.053 [−0.001, +0.134], 7/2/1.**
  - yt +0.109 (3/1); both +0.015 (4/1).
  - Seed only (Derrick's labels): **+0.022, 7/2**, the same as the dev Δ.
  - Concentrated: one `yt` topic/structure search is +0.38, 72% of the net. Drop the best 1 / 3 searches → +0.017 / +0.003. The lower bound is < 0 on 20/20 seeds (−0.001 to 0.000). All 9 repeat pairings are positive.
  - Mechanism as on dev: fewer Instagram items in yt top 10s (0.50 → 0.33); Instagram items in `both` searches are fewer but more precise (3.22 @ 0.81 → 2.72 @ 0.96).
  - Holds when this round's 1s are set to 0 (+0.033, 5/3) and when its 2s are set to 1 (+0.033, 6/3).
  - **Verdict: CONFIRMED** in direction and wins; the size is not established. It misses clause 1 on test2 narrowly (lower bound −0.001).
- **G5 vs C0: +0.032 [−0.026, +0.085], 5/4/1.**
  - yt +0.053 (3/1); both +0.017 but 2/3. Seed only +0.009, 4/4.
  - Its sign flips under the grade-sensitivity variants (1s → 0: −0.017; 2s → 1: −0.006).
  - Its dev strength (ig side) does not reappear on the `both` searches.
  - **Verdict: NOT CONFIRMED.**
- **G5 vs G4: −0.021, 4/5/1** (seed only −0.014, 2/6), against −0.008 on dev. The mini rewrites add nothing on top of 3-large.
- **Labels:** c4-t2b = c4-r6 + 73 blind evaluator test2 judgments (20/31/22), 35 of them surfaced `unvetted_candidates`.
  - Derrick's gold and the earlier test2 grades are untouched. Backup `evalset.pre_test2b.jsonl`.
  - Seed unjudged@10 vs c4-r6: C0 0.00, G4 0.19, G5 0.30 → 0.00. Pre-pool Δ was G4 +0.003, G5 −0.073.
- **Remaining scorings: `test2` 1 left; `test` 2 left; `yt_holdout` 1 left.**
- **Spend:** $0 judging. OpenAI $2.623 of $9.50; ledger $6.399.
- **Finalist line:**
  - No adoption from this scoring alone; C0 stays the finalist unless the orchestrator decides otherwise.
  - G4 is the strongest held-out candidate so far, at +$0.011 per 1k searches. A Derrick spot-check of the pooled items on its best search would firm up its size.
  - Drop G5 and the rewrite-model line.

## Round 6: stronger rewrite models, larger embedding model (evaluated 7 Nov 2026; `results/r6-eval.md`)

- **Adopted: nothing. Finalist stays C0** (dev 0.482). No arm passes clause 1. Clause 2 does not apply, because every arm costs more.
- **Round-6 dev leader: G4** (text-embedding-3-large 1,024 d, C0's nano rewrites): 0.505.
  - vs C0 **+0.022 [−0.008, +0.051], 25/12/7**. The lower bound is < 0 on 20/20 seeds.
  - ig +0.031 (lower bound −0.003 to −0.001); yt +0.014 (a few searches, one good repeat); more-like-this +0.042; MRR +0.050.
  - It lets fewer Instagram items into YouTube searches (2.05 → 1.59 per top 10, more of them relevant).
  - Cost +$0.011 per 1k searches ($0.005 per +0.01), plus $0.52 once for the library; +0.1 s.
- **G5** (3-large + gpt-5.4-mini): +0.014, 23/15. **ig +0.038 [+0.008, +0.068], robust** (20/20 seeds, and still > 0 without the best search). yt −0.009. vs G4 −0.008, at 11× G4's cost.
- **The embedding model is what helps; the rewrite model is not.**
  - G5 vs G1 is +0.027 [+0.004, +0.049], robust.
  - G1 (mini) −0.012; G2 (gpt-5.5) +0.005 at $11.34 per 1k (≈ 95× C0) and +2.4 s p50; G3 (escalation, 55%) −0.012.
  - G3's hard rule picks searches where mini loses (−0.024), and leaves to nano the ones where gpt-5.5 would gain (+0.020).
- **Spread:** stronger rewrites cut per-search nDCG variation between repeats by about a third (SD 0.060 → 0.041 mini, 0.039 gpt-5.5; G5 0.034), but the aggregate spread does not fall. The extra stability brought no quality.
- **Labels:** c4-r6 = c4-t2 + 290 blind evaluator dev judgments (18/57/215) over 40 searches; backup `evalset.pre_r6.jsonl`. Unjudged@10 is 0.00.
  - Pooling moved G4 +0.009 → +0.022 and G5 −0.008 → +0.014.
  - With this round's 1s set to 0, no verdict changes.
- **Spend:** round 6 $2.385 OpenAI (builder), judging $0. OpenAI $2.578 of $9.50; ledger $6.354.
- **Remaining scorings:** `test2` 2 left, `test` 2 left, `yt_holdout` 1 left; none touched this round.
- **Candidates for one test2 scoring:**
  1. **C0** (finalist);
  2. **G4** (dev leader, near-zero cost);
  3. optional **G5**: its robust part is ig scope, which test2 lacks except via `both`.
  - G4 needs 3-large vectors of C0's test2 strings (≈ $0.001); G5 also needs mini parses (≈ $0.02). The orchestrator arranges both.
- **Next, if the loop continues:** a 3-large te / fusion arm (E1/F0 on 3-large vectors) is the natural test; drop the rewrite-model line.

## Held-out test2 (3 Nov 2026; `results/r5-test2.md`)

- **Scoring 1 of 3 on `test2`** (Derrick's 10 fresh searches: 4 `yt`, 6 `both`). Frozen C0, E1, F0, F2 (`runs/final2/*_test2_r*`), scored once after pooling and blind judging.
- **Scores:** C0 0.448, **E1 0.479**, F0 0.453, F2 0.457.
- **E1 vs C0: +0.030 [−0.015, +0.076], 6/3/1.**
  - both +0.054 [+0.008, +0.107], 5/0; yt −0.006, 1/3.
  - Intent was active on 1 of 30 cells, so this is te fusion.
  - Fragile: dropping the best 2 searches leaves +0.002, and the lower bound is < 0 on 20/20 seeds.
  - **Verdict: CONFIRMED (narrow), te-fusion part only.** The YouTube side and the intent step stay unconfirmed. It does not meet adoption clause 1.
- **F0 vs C0: +0.005 [−0.034, +0.051], 4/4/2.**
  - both +0.040, 4/0; **yt −0.049 [−0.095, −0.016], 0/4.**
  - Instagram crowding: 2.17 items per yt top 10 at 4% relevant (C0: 0.50).
  - **Verdict: NOT CONFIRMED.** Same pattern as dev, with a larger yt loss.
- **F2 vs C0: +0.008 [0.000, +0.022], 2/0/8.** Creator lookup fired on 3 searches (8 of 30 cells). On the other 22 cells F2 equals C0.
  - Creator searches: +0.027, 2/0.
  - The two wins name the creator; F2 moved the first gold-2 item up by 0–2 ranks.
  - On the one *described*-creator search every method scores 0, and F2 pushed the target creator further down the list.
  - **Verdict: NOT CONFIRMED.** p95 is 5.4–7.6 s.
- **Labels:** c4-t2 = c4-r5 + 159 blind evaluator test2 judgments (37/44/78), 59 of them surfaced `unvetted_candidates`.
  - Derrick's gold was untouched. Backup `evalset.pre_test2.jsonl`.
  - Seed unjudged@10 0.78–0.79 → 0.00.
  - Seed-only Δ: E1 +0.004, F0 +0.009, F2 +0.004. Pooling moved E1 most.
  - 32–36% of relevant top-10 items carry Derrick's grades.
- **Remaining scorings: `test2` 2 left; `test` 2 left; `yt_holdout` 1 left.**
- **Spend:** $0 judging. OpenAI $0.194 of $9.50; ledger $3.969.
- **Finalist line:**
  - C0 stays the finalist; no adoption.
  - E1's te fusion is confirmed again for Instagram and mixed-platform searches (test, test2), not for YouTube searches (`yt_holdout`, both `yt` subsets).
  - Next: fix the YouTube slot competition before a te arm can be adopted. Collect described-creator searches before more work on F2.

## Round 5 (`BRIEF-5.md`): understand the query in parts (evaluated 3 Nov 2026; `results/r5-eval.md`)

- **Adopted: nothing. Finalist stays C0** (dev 0.482). No arm passes clause 1; clause 2 is closed to all (te pass or extra LLM calls).
- **Round-5 dev leader: F0** (te lists for caption-type items only, coverage-fair fusion): 0.509.
  - vs C0 **+0.027 [−0.004, +0.062], 20/14/10**. Lower bound < 0 on 20/20 seeds; top 5 searches = 99% of the net gain.
  - **ig +0.067 [+0.020, +0.126], 15/3** (robust: lower bound > 0 on 20/20 seeds). This is the milestone's confirmed component again.
  - yt −0.014, 5/11. Within-YouTube ordering = C0 exactly. The loss is more Instagram items in YouTube searches: 3.02 per top 10 at 0.37 relevant (C0 2.05, D1 2.39). vs D1 −0.011.
- **F1** (typed-slot rewrite qs-v1): −0.007, 16/17. ig −0.032, 5/11; yt +0.019, 11/6 (topic/structure). Unstable over repeats (+0.014 / −0.011 / −0.023). No single slot explains it; it is the whole plan change. +0.7 s.
- **F2** (creator search): fired on **one** dev search (2 of 132 cells), +0.15 there. Not judgeable on dev.
- **F3** (facet boosts): −0.017, 6/7. One YouTube search where a stated count was read as format `list` gives −0.71; without it −0.001. Format boosts lose per active cell (−0.063).
- **F4** (checker): −0.000, 6/8; reorders the top 20 with no effect. p95 6.3 s (+3.8 s).
- **F5** (stack): +0.009 vs C0; **vs E1 −0.046 [−0.082, −0.010], 13/24/7**. The intent cells still win (+0.185 over 4 searches); F1 and F3 cost Instagram.
- **Where each slot fired (dev cells):**
  - format: F1 −0.011, F3 −0.063, F4 −0.005, all worse than where it did not fire;
  - tone: F1 +0.021, F3 +0.012, F4 +0.020, positive but only 3 vibe searches (a lead, not a finding);
  - creator lookup: 1 search.
- **Labels:** c4-r5 = c4-m1 + 279 blind evaluator dev judgments (14/55/210), backup `evalset.pre_r5.jsonl`. Unjudged@10 0.00. Pooling moved F1 from −0.030 to −0.007 and F5 from −0.013 to +0.009; no verdict changed. `test` 2 scorings left, `yt_holdout` 1 left, `test2` unused; none touched.
- **Spend:** round 5 $0.071 OpenAI (builder), judging $0. OpenAI total $0.174 of $9.50; ledger total $3.950.
- **Candidates for held-out scoring (test2 first; it is the only split clean for F0):**
  1. **C0** (finalist);
  2. **F0** (round-5 leader);
  3. optional **E1** (best dev overall, 0.538; tests the intent step if test2 has behaviour/time searches).
  - No candidate has `test2` runs yet. Fresh qr-v1 (+ qi-v3 for E1) are needed (≈ $0.01, orchestrator).
  - `test` is contaminated for round-5 ideas and for F0. Keep `yt_holdout`'s last scoring for the final.
- **Next, if the loop continues:**
  - stop Instagram te votes crowding YouTube searches under F0 (for example, te lists rerank only within the own lists' top N);
  - build a creator-lookup search set before judging F2;
  - try tone-only facets on vibe searches, with more vibe searches first.

## Round 4 (`BRIEF-4.md`): one library, two platforms, as a loop

**Loop stopped (3 Nov):** E1 was withdrawn after the held-out milestone. Counting 4.1–4.3 as three rounds without a confirmed win, the stop rule fired.
- **Finalist stays C0.**
- **Confirmed:** the te pass helps Instagram-side searches; coverage-fair fusion is needed.
- **Spend:** $3.88 of $15.
- **Write-up:** `docs/research/2026-11-03-combined-loop.md`.
- **Next free experiment:** te lists for Instagram plus untitled YouTube only.

### Milestone (held-out), 3 Nov 2026 (`results/r4-milestone.md`)

- **Verdict: NOT CONFIRMED.** E1's dev gain over C0 (+0.056) does not hold on held-out searches.
  - **`test`** (Derrick's 13 searches, scoring 1 of 3): E1 vs C0 **+0.030 [−0.005, +0.068], 7/5/1**. E1 0.510 vs C0 0.480. Dropping the best search leaves +0.018, and that search is the partial-credit-only `f01`.
  - **`yt_holdout`** (11 searches, scoring 2 of 3): **−0.024 [−0.077, +0.012], 3/6/2**. E1 0.364 vs C0 0.388.
  - **Both sets together** (24 searches): +0.005 [−0.027, +0.035], 10/11.
  - E3 vs C0: test +0.024 (6/6), `yt_holdout` −0.023 (3/5). E1 vs E3 cannot be told apart (+0.003 over 24 searches).
- **Per scope:**
  - **The Instagram side holds:** test `ig` +0.051 [+0.012, +0.100], 3/0/1; `both` +0.053, 3/2.
  - **The YouTube side fails:** test `yt` −0.021 (E3 −0.042 [−0.072, −0.013], 0/4); `yt_holdout` −0.024.
- **Why dev and held-out differ:**
  - Dev's `yt` gain was the intent step on behaviour and time searches. Held-out has no search where it acts: on test the guards dropped all 13 intents, and on `yt_holdout` only the behaviour search kept a filter, where all methods score 0. So held-out measures D1-style te fusion only.
  - That fusion moves top-10 slots to Instagram items. This helps `ig` and `both` searches, where those items are 80–87% relevant. It hurts YouTube searches, where they are 34–42% relevant against 53–81% for the YouTube items they replace.
  - E3's descriptive rule makes the YouTube crowding slightly worse.
  - **The intent step is untested on held-out.**
- **Labels:** c4-m1 = c4-r3 + 358 blind evaluator judgments, calibrated on Derrick's own marks first.
  - test 243 (37/103/103), including 38 `unvetted_candidates`; `yt_holdout` 115 (13/19/83), 100 of them Instagram items.
  - Derrick's gold grades were not touched. Backup `evalset.pre_milestone.jsonl`. Unjudged@10 is 0.00 everywhere.
  - Pooling changed no direction: seed-only Δ was +0.022 on test and −0.026 on `yt_holdout`.
  - Caveat: only about 26% of the relevant top-10 items on test carry Derrick's own grades.
- **Remaining scorings: `test` 2 left; `yt_holdout` 1 left.**
- **Spend:** milestone $0. Round 4 to date is **$3.879** (Gemini $3.776, OpenAI $0.103; the +$0.012 is the `test` runs).
- **Finalist line:**
  - E1 stays the dev finalist, but its held-out confirmation failed.
  - The confirmed piece is te fusion for Instagram-side searches. For YouTube searches, C0 is at least as good.
  - Next: fix te slot competition on YouTube searches (4.3 agenda item 2). Get held-out behaviour and time searches before claiming the intent step.
  - BRIEF-4's Finish write-up and the A-003/A-004 updates are still open (orchestrator).

### Round 4.3 (evaluated 3 Nov 2026; `results/r4.3-eval.md`)

- **Finalist: E1 (new; adopted under clause 1)**, D1's coverage-fair te fusion + qi-v3 intent with guards that only widen. Dev 0.538 [0.460, 0.618] under label round c4-r3 (ig 0.579, yt 0.497).
  - vs C0: **+0.056 [+0.010, +0.105], 30/8/6**; repeats +0.065 / +0.038 / +0.063.
  - ig +0.073 [+0.026, +0.131]; yt +0.038 [−0.036, +0.119].
  - **Robustness:** the lower bound is +0.009 to +0.012 over 20 seeds (20 of 20 above 0). It still passes without its best search. It fails once the 2 best are removed (one YouTube intent win, one Instagram te win).
  - **Caveat:** the decisive guard fix was designed from one dev search (the only search E1 changes vs D4 on dev). The held-out splits must confirm it.
- **Best rival: E3** (E2 + E1's guards): 0.532.
  - vs C0: +0.050 [+0.012, +0.095], 25/9/10; lower bound +0.011 to +0.012 over 20 seeds.
  - vs E1: −0.006 [−0.017, +0.009]. It needs te on only about 60% of items, but also needs a `platform_data.text_kind` contract field.
- **E2** (te only for non-descriptive items) passes clause 1 only marginally: +0.034 [+0.001, +0.071]. It is fragile, failing without its best search.
  - vs D1: −0.003, yt +0.000. Withholding te from descriptive titles frees top-10 slots that thin and Instagram items fill at lower precision. The round-3 YouTube te loss is slot competition, not te on titles in the top 10.
- **E4** (per-group BM25) fails: +0.050 [−0.001, +0.105], 22/18/4.
  - vs E3: ig +0.021, yt −0.021. Raw-score merging moves Instagram items into every search; within-platform ordering is unchanged.
- **Clause 2** applies to no arm: all need the te pass (about $0.18 per 1k items).
- **Labels:** c4-r3 = c4-r2 + 21 blind evaluator judgments (3/4/14), backup `evalset.pre_r4.3.jsonl`. Unjudged@10 is 0.00 for all runs. `yt_holdout`: 2 scorings left. `test`: 3 left. Both untouched.
- **Spend, round 4:** **$3.867** of $15, unchanged.
  - Gemini $3.776 ($1.72 left); OpenAI $0.092 ($9.41 left).
  - Round 4.3: $0 building, $0 judging.
- **Stop rule: rounds adopting nothing in a row = 0** (it was 2 before this round; E1 was adopted). The spend stop is far off. The loop may continue.
- **Recommended candidates for the final held-out scoring** (`yt_holdout` once, Derrick's `test` once):
  1. **E1**, the finalist;
  2. **C0**, the round-4.1 baseline (`c0x` = `c0`);
  3. **E3**, the best rival.
  - The runs cover dev + `yt_holdout` only. **No `test` runs exist yet.** E1, E3 and C0 must be run on the 13 `test` searches first (fresh qr-v1 + qi-v3, ≈ $0.05 OpenAI), arranged by the orchestrator.

**Agenda for round 4.4** (if the loop continues; $0 unless noted):

1. **Get `test` runs for E1, E3 and C0** (≈ $0.05), so the Finish step can happen at any time.
2. **Target the YouTube te loss as slot competition** (yt topic/task/structure −0.04 to −0.09 vs C0).
   - Let te lists only rerank within the own lists' top N, or cap their RRF weight when the own lists agree.
   - Expected yt +0.01 to +0.03, ig 0.
3. **Per-group BM25 with rank- or quantile-based merging** instead of raw scores (E4 fixed). Low expected value, because E4's within-platform projections did not improve.

Not recommended: more intent-guard tuning on dev (it has now been tuned on two dev searches), Gemini spend, or an LLM judge.

### Round 4.2 (evaluated 3 Nov 2026; `results/r4.2-eval.md`)

- **Finalist: C0 (unchanged)**, 0.483 [0.401, 0.565] on dev under label round c4-r2 (ig 0.506, yt 0.459). Nothing passed the adoption rule. **Best rival: D1** (two near misses, D1 and D4).
- **Labels:** c4-r2 = c4-r1 + 81 blind evaluator judgments (3/17/61) of every unjudged dev top-10 item from the 4.2 runs. Backup `evalset.pre_r4.2.jsonl`. `yt_holdout`: 2 scorings left. `test`: 3 left. Both untouched.
- **D1, coverage-fair fusion of the te lists:** 0.520.
  - vs C0: +0.037 [−0.002, +0.078], 29/8/7. The CI lower bound stays at −0.002 to −0.001 over 20 bootstrap seeds. Clause 2 fails on the te-pass cost.
  - ig +0.073 [+0.026, +0.131], 17/1/4; yt +0.001.
  - vs C1: +0.059 [+0.012, +0.110]; yt +0.107. The crowding is fixed.
  - The YouTube topic/task/structure te loss from round 3 remains (−0.05 to −0.09).
- **D4 = D1 + guarded intent:** 0.528.
  - vs C0: +0.045 [−0.001, +0.095], 29/9/6. A near miss for the same reasons.
  - vs D1: +0.008.
  - A guard flaw costs about 0.01. Dropping one flag of an ORed multi-flag `require` *narrows* the pool, which cost one Instagram search −0.45.
- **D3 (guarded qi-v3 on C0):** +0.004.
  - yt +0.025, 3/0/19. The guards removed every C3 loss.
  - ig −0.017, from the same flaw.
  - The watch-rule deviation (≥ 50% coverage instead of "any watch event") has no measurable effect.
- **D2 (te merged into thin items' own view):** +0.007 overall.
  - yt +0.025; yt-only projection +0.042 [+0.008, +0.087].
  - ig −0.010; ig-only projection −0.050. It gives up te on sufficient Instagram captions.
- **D1p (te ranks rescaled):** significantly worse than D1, −0.026 [−0.044, −0.008]. It overcorrects.
- **Spend, round 4 (ledger `data/all/ai_runs.jsonl`):** **$3.867** of $15.
  - Gemini $3.776 ($1.72 left of its cap); OpenAI $0.092 ($9.41 left).
  - Round 4.2: $0.016 building, $0 judging.
- **Stop rule: rounds adopting nothing in a row = 2.** One more round without an adoption ends the loop; then comes the Finish step: finalist, 4.1 baseline and best rival on `test` and `yt_holdout`.

**Agenda for round 4.3** (ranked by expected value per dollar; all $0 in API calls):

1. **D4′ = D1 + D3 with guards that only widen.**
   - If any flag of a multi-flag `require` fails its word check, drop the whole `require`.
   - Extend the share lexicon to sending (send / sent / DM'd).
   - Expected vs C0: +0.05 to +0.06; evaluator counterfactual +0.056 [+0.010, +0.105].
   - It is the arm most likely to clear clause 1. The fix was motivated by one dev search, so the finish splits are the real check.
2. **D1 with te eligibility limited to items whose own text is not a descriptive title** (caption-type or insufficient).
   - Set from an adapter field in `platform_data` (AGENTS rule 4).
   - It targets D1's YouTube topic/task/structure loss, while D2 shows te helps thin YouTube items.
   - Expected vs D1: yt +0.02 to +0.05, ig 0.
3. **Per-platform BM25 statistics** (idf and length normalisation per item group).
   - It targets C0's −0.025 Instagram ordering loss (ig-only projection).
   - Expected +0.00 to +0.02 on ig. Low expected value.

Not recommended: Gemini spend (YouTube te parity ≈ $10 against $1.72 left) or an LLM judge. Keep the OpenAI budget for the finish.

### Round 4.1 (evaluated 3 Nov 2026; `results/r4.1-eval.md`)

- **Finalist: C0**, the combined platform-blind baseline (A0/B3-without-enrichment recipe over all 136,908 items). It scores 0.483 [0.401, 0.565] on dev under label round c4-r1: ig 0.506, yt 0.459. Nothing passed the adoption rule.
- **Labels:** c4-r1 = +1,066 blind evaluator judgments of every unjudged dev top-10 item, cross-platform items included (77/242/747). Backup `evalset.pre_r4.1.jsonl`. `yt_holdout`: 2 scorings left. `test`: 3 left, both untouched.
- **Interference is small:**
  - ig −0.007 vs the Instagram-only control;
  - yt −0.017 vs the YouTube-only control;
  - MRR −0.04/−0.05.
  - The other platform fills 46% of the ig top 10 and 20% of the yt top 10, with 54% and 38% relevant.
  - Seed-only labels had badly overstated interference (−0.165 / −0.055), so pool every round.
- **C1 (te lists everywhere):** −0.022 overall.
  - ig +0.063 [−0.004, +0.143], a near miss.
  - yt −0.106. About −0.095 of that is Instagram items crowding YouTube searches: te coverage is 98% of Instagram items vs 6% of YouTube items.
  - The YouTube-internal te effect is about −0.03, as in round 3.
- **C2 (te only for insufficient items):** −0.181. Restricting the te *lists* to thin items gives them two RRF votes on every search. This is a design flaw, not a verdict on routing.
- **C3 (qi-v3 filters):** −0.013.
  - It helps behaviour and named-window searches.
  - It is cancelled by guessed calendar windows, topic-free ordering on vibe searches and spurious Instagram save/date filters.
  - `require watched` silently drops Instagram.
- **Spend, round 4 (ledger `data/all/ai_runs.jsonl`):** $3.852 of $15.
  - Gemini $3.776 of its $5.50 cap, $1.72 left;
  - OpenAI $0.076.
  - Round-4.1 judging cost $0. Rounds adopting nothing in a row: 1.

**Agenda for round 4.2** (ranked by expected value per dollar; all three reuse existing outputs):

1. **Coverage-fair fusion of the te lists** (free; expected +0.02 to +0.04 overall vs C0).
   - Let each item's RRF score count only the lists that *could* rank it: the mean over eligible lists, or own-text lists standing in for missing te lists.
   - This is platform-blind and comes from an item property, not the platform.
   - Projections say it keeps C1's ig gain (+0.05 to +0.08) and cuts the yt loss from −0.106 to about −0.03.
   - Pair it with a yt-side guard for topic/task searches if the loss stays.
2. **Item-level sufficiency routing (the cascade, rebuilt; free; expected +0.01 to +0.03 on top of 1).**
   - Put an insufficient item's te text into *its own* BM25 view and blend its te vector into its own dense vector, instead of adding separate lists for a subset.
   - Sufficient items stay text-only.
   - This tests the routing idea C2 could not.
3. **qi-v3 with code-side guards (≈ $0.03 for 3 repeats; expected +0.01 to +0.03, on yt behaviour/time searches only).**
   - Keep a date window only if the search contains a calendar word (a year, month or season). Keep a behaviour filter only if it contains a behaviour word.
   - Disable topic-free → behaviour-only ordering when the parse has topic phrases.
   - Treat `watched` as "watched OR an Instagram interaction" so it no longer acts as a hidden platform filter.

Not recommended yet:
- YouTube te coverage parity: more Gemini spend, with only $1.72 left, and round 3 found te hurts titled YouTube items.
- Per-platform BM25 normalisation: interference is only about −0.01 to −0.02.

## Round 3 (`BRIEF-3.md`, run as `RUN-3.md`): YouTube, done

- **YouTube base: A0** (B3 recipe on Takeout titles and channels, OpenAI 3-small 512d). Dev 0.463, test 0.437. Nothing passed the adoption rule. **YouTube test scorings: 1 of 3 used.**
- **Spend:** Gemini $6.76, OpenAI $0.47. Ledger: `data/yt/ai_runs.jsonl`.
- **A1, the text pass:** −0.046. It does not transfer from Instagram because titles are already descriptive.
- **A2, the Gemini video pass:** the gate beats random at equal spend by +0.018 (fails the rule). Its value is reach into untitled saved videos. No correct moment was found.
- **A3, the intent filters (qi-v2):** +0.05, with about +0.6 on behaviour and time searches. **Next: run filters only on A0**, without guessed era windows.
- **Literal vs intent:** 71% agreement on relevant-vs-not (κ 0.41).
- **Reference arm (API text):** no measurable overall cost; it helps moment and name searches. **Delete `data/yt/ref/` by 2026-11-29.**
- **Write-ups:** `docs/research/2026-10-31-youtube-round.md`, `results/r3-methods.md`, `results/r3-eval.md`, `research/youtube-api-terms.md`. A-004 updated.

## Round 2 (`BRIEF-2.md`) — done except Q4 (waiting for Derrick's grades)

- **Finalist unchanged: B3.** Labels: round t2 is current. **Test-split scorings: 3 of 3 used** (none left).
- **Spend in round 2:** OpenAI $0.096, Gemini $0.058 (**$0.15**, plan was < $3). Loop totals: OpenAI $0.189, Gemini $6.758.
- **Q1 (gap flags):** weak predictors of misses (AUC 0.60 vs caption richness 0.67). 52% of misses rank beyond 1,000; on-demand enrichment of the top 200 reaches ≤ 12%. Flags should choose the facet, not the item; gap rule "unknown OR empty". Media gate proposed (image for all; audio for music/how-to gaps; video for weight ≥ 0.8 reels). `results/r2-q1-gap-flags.md`.
- **Q2 (library-aware rewrite):** profile +0.006 (cheaper with caching); look-first +0.024 on dev but −0.038 on test, +0.007 over all 22 → withdrawn; gpt-5-mini no better. `results/2026-10-30-r11-q2-q3.md`, `results/2026-10-30-test-milestone-2.md`.
- **Q3 (speed):** only the instant path (no rewrite) meets p95 ≤ 0.5 s (0.17 s), at ~−0.07 nDCG@10; LLM rewrites are 2.1–3.1 s p95 with a ~0.9 s network floor; faster/shorter models and routing don't help; recommend two-stage search. `results/r2-q3-speed.md`, chart `results/r2-q3-speed-chart.html`.
- **Q4 (AI judge vs Derrick):** blind 60-line sheet at `data/eval_work/human_check/sheet.md` (key hidden in `key.json`); scorer `eval/human_check.py`. **Next:** put Derrick's 60 grades in `data/eval_work/human_check/derrick_grades.json` and have a fresh evaluator run `python experiments/eval/human_check.py`.
- **Q5 (YouTube):** `experiments/youtube/` (synthetic importer, API enricher, eval format with `moment`, PLAN.md; 34 tests). Needs from Derrick: Takeout (JSON), `YOUTUBE_API_KEY`, ~30 YouTube searches.
- **Amendments:** A-003 updated (two-stage search, background enrichment, gap-flag findings); A-004 Proposed (YouTube contract gaps).
- **Code notes:** look-first context ordering is hash-seed dependent for tied counts (sort ties to make it deterministic before reuse). gpt-4.1-nano is no longer served (404) though still listed.
- **Round-2 assumptions:**
  1. Q1 used the dev split only, so test labels stayed untouched until the last test scoring.
  2. Q2 and Q3 runs were judged together in one evaluator round (r11).
  3. Experiment 26 was adopted provisionally under clause 2 (cache-adjusted cost below B3; its first pass equals the instant screen) and then withdrawn when the last test scoring did not confirm it.
  4. Q4 excludes friends' items from the human sheet.
  5. Rule slip: the Q3 experimenter made three diagnostic API probes outside `lib/ai.py` (one billed, $0.00001, logged by hand).

---

# Round 1 (closed)

- **Phase:** 6 done — converged and handed over. Draft pull request into `main`: https://github.com/cookie-is-yummy/digester/pull/2 (squash-merge).
- **Finalist:** **B3** = real gpt-5-nano query rewrite (qr-v1) + bge-small dense (gate, PRF) + BM25 + RRF, **plus** tier-1 text enrichment of every non-friend item (gemini-3.1-flash-lite, prompt te-v1c, Batch) indexed as its own BM25 list and its own bge-small vector list, **plus** HyDE (the rewrite's 3 invented captions as one extra query vector). Code: `methods/stack.py --opt hyde=1` (with `e9_enrich_search.py`, `pipeline.py`).
- **Labels:** round t1 is current (r0 + 567 dev judgments over rounds r1–r10 + 88 test judgments in t1). Backups `data/evals/labels/evalset.pre_*.jsonl`.
- **Test-split scorings used: 2 of 3.** One left.
- **Budget (ledger `data/ai_runs.jsonl`, list-price estimates):** OpenAI **$0.09** of $18; Gemini **$6.70** of $18. Not reconciled with the billing pages (no access from the loop).

## Summary for the founders

**Top three findings**

1. **One cheap text pass per item, indexed separately, is the only clear win.** A Gemini Flash-Lite pass writes a summary, facet slots, unknown facets and likely searches for every item; searched as its own keyword field and vector, it adds **+0.059 [+0.016, +0.108]** dev nDCG@10 (13/3/0) for **$0.18 per 1,000 items** in Batch (~$3.7 for a 21k history). With HyDE the finalist reaches 0.570 vs 0.489 for the honest base on dev; on the 6 held-out test searches it is +0.023 [−0.010, +0.053] (recall@100 +0.060 [+0.007, +0.107]); over all 22 searches **+0.065 [+0.028, +0.103]**.
2. **The previous numbers were inflated twice.** The hand-simulated rewrite had seen the answers (real rewrite: 0.49 vs 0.58), and Muse's descriptions leak labels by *which* items they cover (presence alone: +0.16). Every result in this loop was scored by a fresh blind evaluator with pooled judging.
3. **Text has hit its ceiling; the rest needs media.** 17 other ideas — feedback, fusion tweaks, priors, creator expansion, rewrite variants, three embedder swaps, ColBERT, two LLM rerankers, a second enrichment prompt — gained under 0.02 or cost too much latency. Recall@100 stayed ~0.51–0.53 with every text method. Text enrichment misses 96% of audio, 60% of place and 50% of speech that Muse had.

**Recommendation:** adopt A-003 items 1, 2 and 4 (enrich every item with one text pass, index it separately, keep bge-small); add HyDE as a free option. Keep the LLM rerank only as an opt-in "precise" mode (+0.013–0.016, +3 s). Spend the next money on a permitted media route (A-002), starting with thumbnails/keyframes for shown/vibe/more-like-this and audio fingerprints for songs, indexed the same separate-field way.

**What the founders need to decide or provide**

- Accept / reject **A-003** (contract change: ItemCard gains facet slots, unknown facets and likely searches for every item; a second embedding row per item; the 18 Oct "on-demand only" decision changes). Both founders.
- Whether the user's **collection names** may go to the LLM (kept per user, out of the shared cache), or be dropped.
- **Media:** a decision on A-002, or media files for a sample; a `YOUTUBE_API_KEY` to test YouTube thumbnails.
- **More-like-this:** an LLM "what makes these alike" plan gained on every dev MLT search (+0.05–0.11) but not on the single test one; more MLT searches are needed to decide.
- **More searches:** 16 dev searches with 5 single-search kinds can't resolve gains under ~0.02; a second person's searches and more audio/place/vibe searches would.
- Check the **Gemma licence** if EmbeddingGemma (local, multilingual) is ever reconsidered.

## Done (in order)

- Phase 1: data unzipped; baseline reproduced exactly (dev 0.508, all 0.486); prices verified (`lib/ai_prices.json`, 30 Oct); key checks; Muse inventory and ceiling (`results/muse-*.md`).
- Phase 2: `results/benchmark-baseline.md`.
- Phase 3: `results/flaws-ranked.md`. Phase 4: five research notes in `research/`.
- Phase 5: experiments 1–24 (+9b), rounds r1–r10; every row in `LOG.md`.
- Phase 6: test milestone (`results/2026-10-30-test-milestone.md`), write-up `docs/research/2026-10-30-search-loop.md`, Proposed amendment A-003 in `docs/amendments.md`.

## If resuming

- Data needed: `data/` from the zips plus `data/enrich/` (te-v1c full-corpus enrichment, ~20k rows) and `data/runs/rewrites/` (cached rewrites). Without them, rebuild with `methods/enrich_batch.py` (~$2.9) and `methods/llm_rewrite.py` (~$0.002).
- Next experiments worth running only with new inputs: media description pass on permitted media; more MLT searches; a second user's eval set.

## Assumptions

1. **No `YOUTUBE_API_KEY`**, so no YouTube media experiments; YouTube/podcast/article fit is by design and cost estimate only.
2. **`gemini-2.5-flash-lite` is unavailable** to this key (404); the cheapest Gemini text model used is `gemini-3.1-flash-lite`.
3. **Gemini Embedding 2's model ID is `gemini-embedding-2`** ($0.20/M text standard, $0.10 batch). It doesn't accept `task_type`; text prefixes were used.
4. **The phase-1 "all 22" repro counts as test scoring #1 of 3.** The T1 milestone (score, pool/judge, re-score once, all finalists together) counts as #2.
5. **MU ceiling and Muse parser are evaluator-side code** (`eval/muse*.py`, `eval/reference_compare.py`); builders never ran or read them.
6. **One experimenter may run a small batch of independent one-variable experiments**, each preregistered as its own LOG row.
7. **Experiments run on all three cached rewrite sets** and report the mean paired Δ against the same-repeat base. In production the rewrite would be cached per query.
8. **Evaluators pooled and judged every round**, even when `unjudged10` was below 0.15, so methods surfacing new items were never penalised by missing labels.
9. **HyDE adopted under clause 2 ("no extra cost")** because its captions come from the rewrite call the base already makes; it adds ~0.1 s of local embedding. Not confirmed on test.
10. **Friends' posts** (`owner_relation == "mutual"`, 463 items) were never sent to any LLM; they stay rankable from their caption only.
11. **Collection names** (the user's own data) were sent with each item to the enrichment LLM; flagged as a product decision in A-003.
12. **Rule slips, recorded:** one Gemini diagnostic curl call bypassed `lib/ai.py` (~$0.00004, logged by hand); evaluator round 1 had read MU text before judging the r1 pool; one experimenter printed one item code to its console (not written anywhere); one experimenter's `grep` of LOG.md showed two dev-score rows (aggregate, dev only); two evaluator notes quoted five search texts next to grading conventions — redacted in the final commit, but still in earlier commits on this branch, so squash-merge.
