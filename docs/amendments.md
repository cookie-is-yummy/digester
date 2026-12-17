# Amendments

Proposed changes that **don't fit the current docs**: a request to build something differently from what `docs/` says. They are recorded here before or alongside the code, so the reasoning isn't lost and the docs stay the source of truth.

## When to add one

A coding agent (or a person) adds an amendment when someone asks for a change that would:

- contradict a rule in `AGENTS.md` or a decision in `10-decisions.md`,
- change the data contract (`03-data-contract.md`) or the RuleSpec / query API shapes,
- change the stack, the architecture boundaries (raw records, query API, action registry) or ownership,
- or otherwise do something the docs describe differently.

Small changes that fit the docs don't need one. Fixing a bug, or doing what a doc already describes, is just a normal PR.

## How it works

1. **Stop and say so.** The agent tells the person which doc and section the request conflicts with, quoting it briefly. It does not silently implement the change.
2. **Get the reason.** The person requesting it must explain *why* they want it. If they haven't, the agent asks: what problem does the current approach cause, and what does the new one fix?
3. **Make the case.** The agent writes down why the change is better than what the docs say now, *and* what it costs or risks. If the agent thinks it is not better, it says so plainly and records that too; the requester can still go ahead, but the disagreement is on record.
4. **Record it** as a new entry at the top of the log below, with status **Proposed**.
5. **Decide.**
   - Changes to the data contract, `schema/`, migrations, architecture boundaries, stack or ownership need **both founders** to accept them (in the PR or here).
   - Other changes can be accepted by the requester, noted with their name.
6. **When accepted:** update the affected docs in the same PR as the code, add a row to `10-decisions.md` that points to the amendment, and set the status to **Accepted** with the date. When rejected: set **Rejected** with the reason, and don't merge the code.
7. **Code may be written while Proposed** (e.g. on a branch to try it), but it isn't merged until the amendment is Accepted.

## Template

Copy this block to the top of the log:

```markdown
### A-NNN · Short title
- **Date:** YYYY-MM-DD
- **Requested by:** name
- **Status:** Proposed | Accepted (date, by whom) | Rejected (date, reason) | Superseded by A-NNN
- **Conflicts with:** doc and section (quote the line)

**What is requested**
One or two sentences.

**Why the requester wants it**
Their explanation, in their words where possible: the problem with the current approach.

**Why it is better than the current approach**
The concrete improvement (speed, cost, simplicity, accuracy, user value), with evidence if there is any: a measurement, an eval result, a failing case.

**Costs and risks**
What gets worse or harder: migrations, rework, lost guarantees (privacy, stability, terms), effect on the other founder's area.

**Agent's assessment**
Agree / agree with changes / disagree, and why.

**Affected**
Docs: … · Code: … · Contract change: yes/no · Needs both founders: yes/no
```

## Log

### A-066 · Backups of the desktop app: on this computer, and in the cloud only with a yes
- **Date:** 2026-12-17
- **Requested by:** the founder: "backups can be stored locally, and there should be a consent option for cloud backups."
- **Status:** **Accepted** by both founders, 17 Dec 2026. Nothing is built. Its open questions are still open.
- **Conflicts with:**
  - `docs/07-privacy-and-safety.md`: nothing derived from a person leaves their computer except what the consent names. A cloud copy is a new recipient.
  - `docs/00-vision.md`: "your data stays on your machine" is the desktop app's promise (A-063).

**What is requested**

| Kind | What | Consent |
| --- | --- | --- |
| Local backup | A copy of the profile folder, made on this computer | None beyond using the app |
| Cloud backup | The same copy, kept by a service | Off until the person turns it on, with the recipient named |

**Why it is better than the current approach**

Today a damaged profile is refused and never replaced, which is safe but leaves the person with nothing. A local copy gives a way back. A cloud copy also survives a lost computer.

**Costs and risks**

- A backup must be a consistent copy: the databases are open while the app runs. The backend must make it, not a file copy by the shell.
- A cloud copy holds the whole history. It needs encryption with a key the service does not hold, a named recipient, and a way to delete it.
- Keys must never be in a backup. They stay in the keychain.
- What the window itself keeps is outside the profile folder (A-063). A backup of the profile alone does not hold it.

**Open questions for the founders**

1. Where does a local backup go: beside the profile, or a folder the person picks?
2. Which service holds a cloud copy, and who holds the key?
3. How many copies are kept, and for how long?

**Agent's assessment**

Agree with local backups, and they should come before the first tester imports real data. Cloud backup should wait: it is the first time a whole history leaves a person's computer, and it needs its own design.

**Affected**
Docs: this entry; on acceptance `docs/07-privacy-and-safety.md`, `docs/12-app-backend.md` · Code: none yet · Contract change: no · Needs both founders: yes (privacy, a new recipient)

### A-065 · The in-app browser becomes a view of the shell, and what a person does in it is recorded
- **Date:** 2026-12-17
- **Requested by:** the founder: "should be kind of like we already have but a bit better so that we can also monitor their behaviour inside that browser and so it integrates cleanly into our app."
- **Status:** **Accepted** by both founders, 17 Dec 2026, as assessed below: the view, then level 1, then level 2 for players we already embed. Level 3 is not accepted and is not built. Nothing is built yet: the panel is still a framed page.
- **Conflicts with:**
  - `AGENTS.md` rule 7: intake stays within platform terms; no logged-in bot accounts.
  - `AGENTS.md` rule 8 and `docs/07-privacy-and-safety.md`: what is read of a person's activity is named and limited. Pages of other sites are not an intake source today.
  - A-043: a session measures time and focus on our own pages only.
  - `docs/04-intake.md`: no intake path reads a page a person browses.

**What is requested**

The in-app browser keeps its place and look. Inside the desktop app it is a separate web view owned by the shell, not a frame in the app's page. The app records what the person does there.

**What "monitor" could mean**

| Level | What is recorded | Reads the page? |
| --- | --- | --- |
| 1 | Address, title, time opened, time in focus | No |
| 2 | Level 1, plus scroll depth and play or pause of a known player | Only our own player controls |
| 3 | Level 2, plus the page's text or what was clicked | Yes |

**Why it is better than the current approach**

A framed page cannot be seen into, many sites refuse to be framed, and the app cannot tell what was watched there. A view the shell owns loads any site, and makes a browsing session part of the history the person asks about.

**Costs and risks**

- A remote page must never reach the app's operations, the profile or the keys. The view needs its own storage, no preload with powers, and no access to `digest://app`.
- If a person signs in to a site inside the view, we hold their session for that site. Level 3 would then read pages only they can see. That is close to the logged-in access rule 7 forbids.
- Recording browsing is a new kind of personal data. Onboarding (A-064) must name it, and it needs its own off switch and delete.
- Friends' posts and DM text can appear on such pages. Rule 8 forbids reading them.

**Open questions for the founders**

1. Which level? I recommend level 1 first, then level 2 for players we already embed.
2. May a person sign in to a site inside the view?
3. Is a browsing session shown in History like a scroll session, and can one be deleted alone?

**Agent's assessment**

Agree with the view and with levels 1 and 2. I would not build level 3: it reads third-party pages behind a person's own sign-in, which rules 7 and 8 were written to prevent. The view itself is worth building early, because the framed panel shows blank for sites that refuse frames.

**Affected**
Docs: this entry; on acceptance `docs/04-intake.md`, `docs/07-privacy-and-safety.md`, `docs/03-data-contract.md` (a browsing record) · Code: none yet · Contract change: yes, on acceptance · Needs both founders: yes

### A-064 · In the desktop app, consent is given in onboarding, not as the chat's first answer
- **Date:** 2026-12-17
- **Requested by:** the founder: "there will no longer be a consent text. that will be handled during onboarding."
- **Status:** **Accepted** by both founders, 17 Dec 2026, with the condition below: the yes is stored with a version. Nothing is built: a desktop start still answers a first message with the old text.
- **Conflicts with:**
  - `docs/07-privacy-and-safety.md`: consent is a versioned text, shown in the chat, agreed to by replying "I agree". The stored version says what was shown.
  - A-053: consent may be assumed only for founders, under `scripts/dev.sh`.
  - The text itself: it says the library "stays on the founders' Mac", which is false on a person's own computer.

**What is requested**

No consent text in the chat. The onboarding screens say what leaves the computer and to whom, and the person's yes there is the consent.

**How it could work**

| Step | Who | What |
| --- | --- | --- |
| 1 | App | First-run screens name each recipient and what it receives, for the keys the person has set |
| 2 | Person | Confirms they are 18 or over, and agrees |
| 3 | App | Sends the yes to the backend with the version of the screens shown |
| 4 | Backend | Stores that version and the time, as it does today for a typed "I agree" |
| 5 | Backend | Until then, answers and imports nothing, and says so plainly |

**Why it is better than the current approach**

A wall of text as the first answer is a poor first minute, and its words are about the founders' computer. Screens can show one recipient at a time, and match the keys actually set.

**Costs and risks**

- The yes must still be recorded with a version. "No consent text" must not become "no consent".
- The desktop start must never assume consent (it does not: `MVP_DESKTOP` turns that off).
- The backend needs a route for the yes. Today only a chat message can give it.
- Later consents (web lookup, video, a project's texts, board notes) each have their own yes today. Onboarding must not swallow them into one.
- The screens become the privacy text. A change to them is a new version, and people who agreed to an older one must be asked again.

**Open questions for the founders**

1. Is the 18-or-over line kept?
2. Does onboarding ask for each later consent, or only the first?

**Agent's assessment**

Agree, with one condition: the yes is stored with a version, exactly as now. I would build the route and the stored version first, then the screens.

**Affected**
Docs: this entry; on acceptance `docs/07-privacy-and-safety.md`, `docs/12-app-backend.md`, `docs/11-app-mvp.md` · Code: none yet · Contract change: no · Needs both founders: yes (privacy)

### A-063 · A desktop app: an Electron shell around the app and the backend
- **Date:** 2026-12-16
- **Requested by:** the founder: "an electron app would be crucial for continuing to develop the mvp. prepare our web app so that we will be able to turn it into a desktop app. once that is done, we can move onto using the electron desktop framework."
- **Status:** **Accepted** by both founders, 17 Dec 2026. The preparation (mvp115) and a first shell (mvp116, `desktop/`) are built. Nothing is packaged or signed: the shell runs from the checkout with the computer's own Python.
- **Conflicts with:**
  - `docs/10-decisions.md`, 28 Oct: "Local database / desktop app (Electron) is a future direction, not MVP".
  - `docs/00-vision.md`, out of scope: "Desktop app and local-first storage ... do not build for it now".
  - `docs/02-tech-stack.md`: the desktop shell is "Electron or Tauri", not chosen, and listed as later.
  - `AGENTS.md`, current focus (A-052): the backend and the app that runs on it, in a browser.

**What is requested**

A desktop app for the MVP. It is the same app and the same Python backend, started and stopped by one shell on the person's own computer. The order is fixed by the founder: prepare both ends first, then add Electron.

**What the preparation builds (mvp115)**

| Part | What | Where |
| --- | --- | --- |
| Backend entry | Started by a shell as a child. One profile folder holds everything it writes. The system gives the port | `experiments/mvp/desktop.py` |
| Launch secret | Made by the shell for one start and written to the child's stdin. Every request needs it. It is never in arguments, environment, a URL or a log | `experiments/mvp/channels/desktop.py` |
| Smaller surface | Only paths under `/app/` answer. The test page and its clock control do not exist there | the same file |
| Lifetime | The backend stops when the shell's pipe closes, so a crashed shell leaves nothing running | `experiments/mvp/desktop.py` |
| Desktop mode | `MVP_DESKTOP=1`: consent is never assumed, and no router file is borrowed from the checkout or another person | `mvp/config.py`, `mvp/refresh.py` |
| App build | `npm run build:desktop`: the app only, with relative `/app/...` addresses. A missing address stops the app; no stand-in records, no demo accounts | `app/.env.desktop`, `app/src/desktop/` |
| Start-up screen | The app is drawn once `/app/status` says ready, and says so when the backend does not answer | `app/src/desktop/StartGate.tsx` |
| Stand-in shell | Node only. It does what Electron's main process will do, so both ends are checked together now | `app/e2e/desktop/shell.cjs` |

**Protocol between a shell and the backend (version 1)**

| Direction | Line | Meaning |
| --- | --- | --- |
| Shell to backend, first | `{"secret": "<32 characters or more>"}` | The secret for this start |
| Backend to shell | `{"event":"listening","protocol":1,"port":N,"build":"..."}` | Where to send requests |
| Backend to shell | `{"event":"ready"}` | Libraries are read |
| Backend to shell | `{"event":"error","code":"...","message":"..."}` | It exits with 3. Codes: `no_secret`, `profile_unknown`, `profile_damaged` |
| Shell to backend | `{"cmd":"quit"}`, or the pipe closes | Stop |
| Backend to shell | `{"event":"stopped"}` | It has stopped |

Each request the shell passes on carries `X-Digestr-Launch: <secret>`, `Origin: digest://app` and `Host: 127.0.0.1:<port>`.

**The shell (mvp116)**

| Part | What | Where |
| --- | --- | --- |
| Address | The app is served on `digest://app`, fixed for good: what the window keeps is kept under it | `desktop/src/main.cjs`, `desktop/src/serve.cjs` |
| Requests | Everything under `/app` is passed to the backend with the secret. A request body is written to a file first, because the backend reads a body by its length | `desktop/src/serve.cjs` |
| Backend child | Started with a new secret each time, restarted once if it ends, stopped on Quit | `desktop/src/backend.cjs` |
| Start-up | A small window in the middle of the screen until the backend is ready | `desktop/src/splash.html` |
| Window | Sandboxed, no Node, one preload with named operations. No second window, no leaving the app's address, no permission but a player's full screen | `desktop/src/main.cjs`, `desktop/src/preload.cjs` |
| Keys | A form in Settings › Developer. Page to preload to shell; sealed with the system's keychain; handed to the backend on its start line. The page can learn only "set" or "not set" | `desktop/src/keys.cjs`, `app/src/desktop/KeysForm.tsx` |
| Data | One folder: `profile/` for the backend, `window/` for what the window keeps, `keys.bin` | `desktop/src/main.cjs` |

**Decisions of 17 Dec (the founder)**

| Question | Decision |
| --- | --- |
| Imports on a real desktop start | Not until the Electron app exists and the founder tests with their own data |
| Packaged build checks (players, uploads) | The founder runs them on their own laptop |
| Key storage | A form in the app's developer settings for now |
| First run | A small loading window in the middle; the animation is refined later |
| Web search card | Stays on |
| Updates | New binaries by hand for now |
| Signing | Later |
| Consent text | Replaced by onboarding: A-064 |
| In-app browser | A-065 |
| Backups | A-066 |

**Why it is better than the current approach**

- Testers cannot run `scripts/dev.sh` and a Vite server. An installed app is the only way the MVP reaches them without hosting their history.
- "Your data stays on your machine" becomes true by construction: one folder, one person, a loopback port behind a secret.
- The session timer (A-043) needs to know when the app is in focus. A shell knows that better than a browser tab.
- Nothing is rewritten: the app's stores already speak HTTP, and the backend's app routes already serve them.

**Costs and risks**

- The backend is the prototype in `experiments/mvp`, not `scrolldigest/`. A packaged app ships prototype code to people's computers.
- A Python runtime must be bundled and signed for each system. That is unmeasured: size, start-up time, notarization.
- The consent text says the library "stays on the founders' Mac". That is false on a person's own computer. It needs a new version before any tester starts a desktop build.
- Keys: a desktop app needs the person's own model keys, or a relay of ours. Neither exists. Keys must go in the system's keychain, never in the profile folder.
- The loopback port is reachable by other programs of the same computer. The secret is the guard; a Unix socket or pipe would be stricter and is not built.
- The in-app browser frames other sites in the app's own window. In a shell that needs a separate, locked-down view. Not decided.
- Two ways to run (browser and desktop) must both keep passing. The same 246 checks now run on both.
- Updates, crash reports, backup and restore of the profile, and a move to another computer are all unbuilt.

**Agent's assessment**

Agree with the order, and with Electron over Tauri for now: the stand-in shows the shell's work is small, and Electron needs no second language. I would hold the first packaged build until three things exist: the new consent text, key storage, and an import that runs on the person's computer with their own keys. The 28 Oct reason ("scheduled rules, shared cache and phone capture need a server now") still stands for phone capture; a desktop app does not replace that.

**Affected**
Docs: this entry, `docs/13-working-across-app-and-backend.md`, `RUNNING.md`, `app/README.md`, `experiments/STATE.md`. Updated on acceptance (17 Dec): `docs/10-decisions.md`, `docs/00-vision.md`, `docs/02-tech-stack.md`, `docs/01-architecture.md`, `AGENTS.md`. Still to change with the new consent text: `docs/07-privacy-and-safety.md` · Code: the table above · Contract change: no · Needs both founders: yes (stack, architecture, the vision's scope)

### A-062 · "Allow web search" is a button under an answer
- **Date:** 2026-12-16
- **Requested by:** the founder: "we should let them choose to allow web search with a button. that should happen once one of the small agents detects that web search should be enabled."
- **Status:** **Accepted** by both founders, 16 Dec 2026. Built (mvp114). Measured on 16 Dec: 68 of 68 made-up messages right, no card on a history, chatter or bait line, none missed, none unanswered, $0.0034. On under `scripts/dev.sh` (`MVP_WEB_OFFER=1`); the code's own default stays off.
- **Conflicts with:**
  - A-023 and `docs/07-privacy-and-safety.md`: a web lookup needs the person's own yes, given by typing "allow web search". A press of a button becomes a second way to give it.
  - `docs/05-processor.md` and rule 11: one more small model reads the person's message on a chat turn.
  - `docs/12-app-backend.md`: the chat's stream has no `web.offer` event, and the app reads no settings from the backend.

**What is requested**

When a question could use web search and the person has not allowed it, a card under the answer offers it. The card says what would leave the computer and to whom. Pressing "Allow web search" is the yes, and the same question is asked again.

**How it works**

| Step | Who | What |
| --- | --- | --- |
| 1 | Code | Asks the small model only when the switch is on, the web part is on, web search is not allowed yet, and the person may use the chat core |
| 2 | Small model (`web_need_v1`, the smallest Claude model) | Reads the one message, cut to 600 characters, and fills one yes or no. It sees nothing of the history and has no other tool |
| 3 | Code | On a yes, sends `web.offer` after the answer, with the question and the line of what leaves. No answer, an error or a no means no card |
| 4 | Person | Presses "Allow web search" or "Not now" |
| 5 | App | The press sends `PATCH /app/settings {"web":{"consent":true}}`, the same yes as the typed one, then asks the same question once |

| Limit | Value |
| --- | --- |
| Requests of the small model, a person a day | 100 |
| Cards shown, a person a day | 3 |
| The request's own deadline | 6 seconds, run beside the turn |
| Where no card is sent | Beside a rule that waits for a yes, under a line of code's own, in links-only mode, after a typed "allow web search" |

**Why it is better than the current approach**

Today the person must know to type "allow web search". The outside review of 15 Dec read web search as "unavailable" for that reason. A button at the moment it matters needs no memory of a phrase. The yes stays the person's own act: the model fills a form, code sends the card, and nothing is allowed before the press (rule 6).

**Costs and risks**

- One more small request on each chat turn while web search is not allowed. It is logged to `ai_runs` under `mvp_web_need` and counts under the Claude cap.
- A wrong yes shows a card nobody needed. The prompt leans to "no" when unsure, and three cards a day is the most.
- A press is a lighter act than typing a phrase. The card therefore shows the full line of what leaves and to whom before the press.
- The message already goes to Anthropic for the chat turn, so nothing new leaves. The consent text must still name this reading before testers use it.
- With `brain_v12`, an outside-only ask is answered with "web search is not on" and the card sits under it. With `brain_v10`, the answer may read the history first and the card still comes.
- "Not now" is kept only on the page. The same question on another day can show the card again.

**Agent's assessment**

Agree. It removes the one step the review tripped on and keeps the consent rule whole. It should stay off until `python3 -m mvp.eval_webneed --out data/mvp/eval_webneed` shows no card on the history and bait lines. The second half of the request, "once it is on", is unchanged: the chat's model decides when to search.

**Affected**
Docs: 07, 12, 13, `RUNNING.md` · Code: `mvp/brain/webneed.py`, `mvp/eval_webneed.py`, `mvp/channels/app.py`, `mvp/appsettings.py`, `mvp/brain/websearch.py`; app: `src/chat/*`, `src/components/chat/AnswerNotes.tsx`, `ChatThread.tsx`, `src/settings/webConsent.ts`, `src/backend.ts`, `src/main.tsx` · Contract change: yes (an event, a turn's field, a settings field) · Needs both founders: yes

### A-061 · Two sources are imported and searched with no router file
- **Date:** 2026-12-16
- **Requested by:** the founder: "cleaning the two-source import with no router file."
- **Status:** **Accepted** by both founders, 16 Dec 2026. Built (mvp113). Its effect on ranking is not measured.
- **Conflicts with:** the search method as measured (prior-p1, `experiments/methods/c82_lib.py`): a library with both platforms read `r7/router.npz` and could not be built or searched without it.

**Why**

The router file is in no repo. It was trained from a real library at two removes, and committing it is still the founders' call. So a fresh computer could not import Instagram and YouTube together. The file's only use is one of three terms of the platform prior.

**What changes**

| | Before | Now |
| --- | --- | --- |
| A library with both platforms and no router file | The build stopped, and a search raised an error | It is built and searched |
| Its platform prior | prior-p1: the router's guess from the words, the platform share of the top results, creator names in the query | `prior-p1-notext`: the same without the first term, which is set to exactly zero |
| A library that has the file | prior-p1 | Unchanged: the same code path and the same ranking |
| A library with one platform | A fixed prior | Unchanged |
| What says which prior ran | Nothing | The library's status (`prior`) and each search's record (`version`, `no_router`) |

An import still copies the file from any listed library that has one, as before. Nothing is trained and no weights are committed.

**Costs and risks**

- A search that names a platform only in words ("that reel about...") gets no lift from those words. The other two terms still read it, and the chat's model can still pass a platform to its tools.
- Two libraries can now rank the same search differently, by whether the file is there. The version name is the record of which.
- Not measured. The search eval sets live with the real library, which the builder does not open. No ready command compares the two priors on one library yet: that is the next step before this is relied on.

**Assessment**

Better than a build that cannot finish. The router is also the piece A-059 proposes to replace, so removing the hard need for it comes first. The cost is one soft signal on libraries that never had the file.

### A-060 · A session scrolled in the app ends when it goes still
- **Date:** 2026-12-15
- **Requested by:** the founder: "if no actions are performed and the video is not playing for like 5 minutes, then consider the session to have ended."
- **Status:** **Accepted** by both founders, 16 Dec 2026. Built (mvp108). It adds two fields to a request and a second kind of session id.
- **Conflicts with:** A-043: a running session ends after the backend's own gap of 30 minutes, or when the app ends it. A-057: the tracker reads "no pointer, no keys".

**What changes**

| | Before | Now |
| --- | --- | --- |
| A session left on screen with nothing done | Counted on, for as long as the page stayed in front | Ends after 5 minutes with nothing done and nothing known to be playing |
| When it ended | The last time the app sent anything | Where it went still. Of the 5 still minutes, at most 30 seconds count, for the item on screen |
| Scrolling on afterwards | Refused: the session had ended | A new session of the same scroll, kept as `<scroll id>_p2`, `_p3` and so on. The same after a reload |
| The backend's 30-minute gap | The only automatic end | Still there, for a page that closed without a word |

**What counts as something done**

| Signal | Counts | Note |
| --- | --- | --- |
| The feed moves to another item | Yes | |
| A wheel turn, a press, a key or a touch on the page | Yes | Only the time of the last one is held, in the page's memory. Never what or where |
| A click into an embedded player | Yes | Seen as the window's focus moving to the frame |
| A YouTube player playing or buffering | Yes, for as long as it plays | The player reports its state through its documented embed messages |
| Anything done inside another site's player | No | A page cannot see inside it |
| Any other player playing | Not known | Five minutes untouched is taken as still |

**The request**

`PUT /app/history/sessions/{id}` may carry `ended: true` and `endedAt`. The backend then ends the session at `endedAt`, held between its start and now. The seconds of that record replace what the same page load sent before, so idle minutes already sent are taken back. Neither field is stored or served.

**Why this is better.** A page left open with one video up no longer counts for hours. The reviewer of 15 Dec saw two sessions "still going" for that reason.

**Costs and risks**

- The page now listens for a wheel turn, a press, a key and a touch. That reverses a line of A-057. Nothing about them is kept or sent, only that the session is not still.
- Only YouTube's player says it is playing. A long video on any other player ends the session after 5 minutes untouched. Instagram's embeds are short, so the loss there is small.
- The YouTube signal has not been tried against the real player here: the browser checks reach this computer only. If it never arrives, a long YouTube video watched hands-off ends at 5 minutes too.
- One scroll can now hold several sessions in History. Each has its own digest and its own count toward the daily quota.
- Five minutes away in another window also ends the session. Time away was never counted.
- The 30 seconds are a guess. Something scrolled to and watched hands-off, then left, counts 30 seconds however long it was watched.

**Checks.** `tests/test_brain_r108_session_idle.py` (7 tests). `app/e2e/backend/live-idle.cjs` (15 checks, the five minutes a clock moved forward).

### A-059 · Which media a question is about: from a two-way router to sources that describe themselves
- **Date:** 2026-12-15
- **Requested by:** the founder: "for the router i think that just determines whether a query is really looking for instagram or youtube. however, as we expand to include more media that will become very 'static'. so we have to find a better way of identifying which media the user is really looking for to provide the best answers."
- **Status:** **Accepted** by both founders, 16 Dec 2026. Nothing is built. It changes how search reads a query, so it still needs an eval before and after.
- **Conflicts with:** `docs/05-processor.md`, where search uses a platform prior from a trained file (`r7/router.npz`), and a library with two platforms cannot be searched without it.

**What is wrong today**

| Fact | Why it will not scale |
| --- | --- |
| The router is a trained file that reads a search as Instagram or YouTube | A third source needs labelled searches and a new file. So does a fourth. |
| A library with both platforms cannot be imported without the file | Every new source adds a file a fresh computer must have. |
| It answers "which platform" | People mostly mean a kind of thing: a short clip, a long video, a post, an article, something to listen to. |
| Past rounds: it helps when it reads the platform right and hurts when it reads it wrong | A wrong hard guess costs more as sources multiply. |

**Options**

| | What | For | Against |
| --- | --- | --- | --- |
| A | Retrain the file for each new source | Smallest change | The "static" problem, exactly. Needs labels for each source. |
| B | No routing. Search everything and rank together | Nothing to maintain | Scores from different sources do not compare well. Short clips drown long videos, or the other way. |
| C | Each source describes itself; the query is read against those descriptions | A new source is one descriptor, no training | Needs a new eval set, and care that a guess stays soft. |

**Recommendation: C, in three layers**

| Layer | Who | What it does |
| --- | --- | --- |
| 1. The descriptor | Each adapter | Declares its names and nicknames ("reel", "short", "pin"), its media kinds (short video, long video, post, article, audio), and what a person does there (saved, liked, watched, shared). Code owns the list. |
| 2. Said outright | Code | "on YouTube", "that reel", "the article I read" are matched against the descriptors. This is a filter, and the answer says where it looked. |
| 3. Not said | The chat model, then the results | The model already plans each search. It is shown the list of sources and kinds and may name some. With none named, all sources are searched, and the mix of the person's own library and of the first results sets a soft prior. Never a hard cut. |

- Route on the kind of media first and the brand second. A new platform of short clips then works from its first day.
- Rule 4 holds: only the adapter knows the platform. The rest reads descriptors.
- The trained file stays as the prior for the two platforms until C matches it on the search eval sets.

**How to measure it**
- A new eval set: searches labelled with the source or kind the person meant, and "none meant".
- Before: today's router. After: C. On the two platforms C must not do worse, on the existing sets and the new one.
- A third, made-up source with no training data shows whether a descriptor alone is enough.

**Costs and risks**
- The model's guess can be wrong, as the file's can. Keeping it soft limits the cost.
- One more thing in the chat's tool schema. Its prompt would need a new version and its own before and after run.
- Search outside the chat (the scroll session, a rule's run) has no model in the loop. It would use layers 1 and 2 and the soft prior.

**Agent's assessment**
Agree with the founder. I would do C, and not start before the search eval can score "which source was meant". The router file question from 14 Dec stays as it is: the file is still needed today, and is still in no repo.

**Affected**
`docs/05-processor.md` (search), the adapters' interface, `experiments/demo/engine.py` and `ingest.py` (the prior), the chat's search tool. Contract change: a descriptor for each source. Needs both founders.

### A-058 · The chat may offer a task nobody asked for
- **Date:** 2026-12-15
- **Requested by:** the founder: "as for tasks, they can be more proactive. so if something doesnt explicitly mention tool creation or rule creation but it seems like it could use it ... they could pop a 'want me to set you a reminder for that' or 'want me to send you some inspiration daily until your final essay deadline'".
- **Status:** **Accepted** by both founders, 16 Dec 2026. A prototype is built behind `MVP_BRAIN_SUGGEST=1`, which nothing sets: accepted is not switched on. It is not measured, and stays off until its before and after run shows no regression. It adds a field to the chat's form, an event to the stream and a field to a task, so it needs both founders.
- **Conflicts with:**
  - A-021 and rule 6: the chat proposes something only when the person asked, and `propose_rule` needs their words for it, verbatim.
  - The chat's check of a model's sentences, which refuses "want me to ..." and "I can set up ..." as promises.
  - `docs/03-data-contract.md`: a task has no last day.

**What is requested**
When a message states a goal and asks for nothing, the answer may carry one offer: a reminder, or a look through their history that repeats until a day.

**How the prototype works**

| Step | Who | What |
| --- | --- | --- |
| 1 | The model | Answers the message as before. It may fill one new field, `suggest`: which of the person's words name the goal, how often, and a day if they named one. |
| 2 | Code | Checks the field. The words must be in this message, as written. A message that already asks for a reminder or a schedule gets no offer. |
| 3 | Code | Writes the offer's question and the task's prompt, from fixed words around the person's own. No sentence of the model's is kept. |
| 4 | The app | Shows the offer under the answer, with "Not now" and "Set it up". |
| 5 | The person | "Set it up" opens the task editor with the draft. They can change anything. "Create" is their yes. |

- Nothing is written on the server for an offer. The task is made by the app's own request, as any task is.
- An offer is never made for a task's own run, on a turn that opened a private topic, beside a rule that waits for a yes, or where tasks are off.
- A reminder needs a day the person named. A repeat with no day is offered without an end.
- A day the model gives is used only if the message has a date word, and the day is ahead and within a year.

**What it does not do, and says so**

| The founder's example | The prototype | Why |
| --- | --- | --- |
| "send you some inspiration daily" | "a look through your history each day" | A task only reads. `MVP_TASK_ACTIONS` is off, and nothing is sent. |
| "set you a reminder" | "a reminder in the app" | A task cannot notify yet. Its run shows as unseen on the Rules page. |
| Inspiration from anywhere | From their own history | A task may not search outside the history while the person is away. |

**A task's last day**
A task may carry `until`, a date in the person's own calendar. After that day it has no next run and is completed. `POST` and `PATCH /app/rules` take it; `null` takes it away. It is refused (422) while `MVP_BRAIN_SUGGEST` is off, so nothing of this amendment is live.

**Costs and risks**
- Slop. A bad offer under a good answer is worse than none. The prompt says most answers have none, and the eval has bait lines.
- A new prompt (`brain_v11`) and one more form field for every turn. Answers may shift. It needs the before and after run below.
- The date check is loose. The person sees the day in the editor before they save.
- A daily look may repeat itself. The draft asks the run to leave out earlier picks, and nothing checks that yet.
- The offer words are code's, which goes against "the model words every sentence". They are a question on a card, not a sentence of the answer.

**Agent's assessment**
Worth trying, in this shape. The offer must stay a draft the person opens, so rule 6 holds with no new way to write. I would not let the model word the offer: its sentences are checked for promises, and that check should stay strict. Do not switch it on before the eval shows no offers on the bait lines.

**To measure it** (from `experiments/`, made-up library and messages only)

```bash
python3 -m mvp.eval_suggest --before --out data/mvp/eval_suggest_before
```

```bash
python3 -m mvp.eval_suggest --out data/mvp/eval_suggest
```

Ordinary answers must not shift under the new prompt. This runs the ten conversations on `brain_v10` and on `brain_v11`:

```bash
python3 -m mvp.eval_ten --set suggest --out data/mvp/eval_ten_suggest
```

**Not done yet**
- A live run. `evalset/suggest_prompts.jsonl` has 16 lines: 6 goals, 9 baits, 1 either way.
- Notifying. A reminder that nobody sees is weak.
- Sending. It waits on `MVP_TASK_ACTIONS`.
- The editor shows the last day only for a draft from an offer. A kept task's last day cannot be edited in the app.
- An offer after a yes in words ("yes please") is not read. Only the button works.

**Affected**
`experiments/mvp/brain/suggest.py` (new), `brain/switches.py`, `brain/loop.py`, `brainwire.py`, `channels/app.py`, `appstore/tasks_port.py`, `prompts/brain_v11.md` (new), `eval_suggest.py` and `evalset/suggest_prompts.jsonl` (new), `tests/test_brain_r107_suggest.py`. App: `src/chat/protocol.ts`, `messages.ts`, `useChat.ts`, `components/chat/AnswerNotes.tsx`, `ChatThread.tsx`, `components/rules/RuleEditor.tsx`, `rules/types.ts`, `main.tsx`, `e2e/backend/live-offer.cjs` (new). Contract change: yes. Needs both founders.

### A-057 · A session scrolled in the app says the time it measured
- **Date:** 2026-12-15
- **Requested by:** the founder: "the time should not be estimated when the session comes from our own website. we should be able to track their actual duration, including whether we (or the scroll session) is in focus or not so we know when to stop or pause the timer."
- **Status:** **Accepted** by both founders, 16 Dec 2026. Built (mvp106). It changes what `duration` means for one kind of session.
- **Conflicts with:** A-046, answer 1 of 3 Dec: a session scrolled in the app counts its minutes by a flat figure for each kind. This reverses that for a session the app timed.

**What changes**

| | Before (A-046) | Now |
| --- | --- | --- |
| A session the app timed | A flat figure a kind, `estimated: true`, with `figures` | The seconds each thing was on screen, added up. `estimated: false`, with a `basis` in plain words |
| A session whose items carry no `seconds` | The flat figure | The flat figure, unchanged |
| A session worked out from an export | Estimated | Estimated, unchanged |
| The Tracker | Estimated sessions only | Unchanged. It does not read timed sessions yet |

**When the clock runs**

| Case | The clock |
| --- | --- |
| The scroll session is on screen, its tab is showing and its window is in front | Runs |
| The tab is hidden | Stops |
| The window is behind another window or another program | Stops |
| Another screen of the app is up (a chat, History, a board) | Stops |
| The person clicks into an embedded player | Runs. The page still has focus |
| A thing is passed in under a second | Not counted as seen |

**How it works**

| Part | What it does |
| --- | --- |
| The app | Counts seconds for the thing in focus. It asks each second whether the page is still in front. It sends the seconds 4 seconds after a change, every 30 seconds while one thing stays up, and at once when the page is left. |
| The request | `PUT /app/history/sessions/{id}` may carry `run`: a random name for the page load that measured it. |
| The server | Keeps each item's seconds for each page load, and serves their sum. A reload or a second tab adds; the same load sent again does not. |
| What is served | `duration: {minutes, estimated: false, basis}`. `run` and the per-load counts are never served. |

**Costs and risks**
- The time is of a thing in focus on our page. A video playing while the person looks away still counts.
- A window that is in view but not in front does not count. That undercounts someone watching beside another program.
- At most 12 page loads are told apart for one item. A later load is folded into the smallest.
- The History page and the Tracker no longer use one way to count minutes for these sessions. The Tracker must say so when it reads them.
- A digest of a timed session is told the timed minutes (`MVP_DIGESTS_MEASURED`, still off). Its sheet still names the figure `estimated_minutes`. Rename it before that switch goes on.
- A page left in front with one thing up keeps counting, and keeps the session running, up to 24 hours an item. Whether to stop after a time with no input is the founders' call.

**Agent's assessment**
Agree. The flat figure was chosen so two pages would add up, while the app had no trusted clock. The app now has one.

**Not done yet**
- The desktop app will need its own signal for "in front". The rule above is the browser's.
- The Tracker does not read timed sessions.
- The session's screen does not show the seconds of each thing.

**Affected**
`experiments/mvp/sessions.py` (`measured_duration`, `duration_of`, `grown`, `clean`), `experiments/mvp/sessiondigest.py`, `app/src/history/useSessionTracker.ts`, `app/src/history/types.ts`, `app/e2e/backend/live-track.cjs`, `experiments/mvp/tests/test_brain_r106_session_timed.py`. Contract change: `duration` of a timed session, and one optional field sent. Needs both founders: to be confirmed.

### A-056 · A proposal on a board can be adjusted before it is accepted
- **Date:** 2026-12-15
- **Requested by:** the founder: "if a change has been requested, allow the 'Add follow up option' ... say they asked for a frame to be added but they wanna ask the agent to keep that frame, but just rename it."
- **Status:** **Accepted** by both founders, 16 Dec 2026. Built (mvp105). It adds one optional field to a request of A-048.
- **Conflicts with:** A-048, where the change helper's request is `{request, reading, options}` and each prompt starts afresh.

**What is requested**
While a proposal is on the board, what the person types next adjusts that proposal. They do not have to dismiss it and ask again.

**How it works**

| Part | What it does |
| --- | --- |
| The app | Keeps the proposal as it was sent (by refs) and the reading those refs are of. A prompt typed while the card is up skips the router. |
| The request | `POST /app/board-agents/propose` takes `earlier: {summary, steps}` beside `request` and `reading`. |
| The server | Checks `earlier` as it checks a model's form. Steps that do not fit the reading are dropped; none left is a 409, with no model asked. |
| The model | Sees the proposal inside `<proposed>` and sends the whole proposal again, adjusted. |
| A failure | The proposal the person was looking at comes back, with the reason on the card. |

- The card has an "Add a follow-up" button. It puts the caret in the board's prompt.
- A follow-up counts as one change request against the day's count.
- Nothing is kept on the server between the two requests.

**Costs and risks**
- The earlier proposal comes from the app, so it is untrusted. It is checked and scrubbed before a model sees it.
- The board cannot be edited while a proposal is up, so the reading stays true.
- The old prompt (`board_change_v1`) ignores `earlier`.

**Agent's assessment**
Agree. A thing a proposal would add has no ref yet, so "rename that frame" can only be met by changing the step.

**Affected**
`experiments/mvp/boardagents.py` (`propose`, `propose_of`), `app/src/boards/proposals.ts`, `app/src/components/boards/useBoardAgent.ts`, `BoardAgentPanel.tsx`, `BoardCanvas.tsx`, the board eval set (lines `f01` to `f04`). Contract change: one optional field. Needs both founders: to be confirmed.

### A-055 · The board's change helper may rewrite, move and remove, after a yes
- **Date:** 2026-12-14
- **Requested by:** the founder: "asking it to change something on the board still doesn't really work".
- **Status:** **Accepted** by both founders (said by the requesting founder, 15 Dec 2026). Built (mvp105). The new prompt is not measured yet.
- **Conflicts with:** A-048, where the change helper only adds. Its prompt says: "You cannot remove, delete, hide, move by hand, resize, recolour or rewrite anything."

**What was found**
The helper can add a note, a tie, a frame, a collection and a label, and it can tidy. Any other request is answered with "That is not a change it can make." So "change this note", "move these", "delete that" and "rename the frame" all fail by design. The 25 browser checks pass because they only ask for additions.

This is the likely cause, read from the code. The founder's failing request was not reproduced: no failing prompt is on record.

Routing is ruled out for the lines of the eval set. The founder's live run of 15 Dec sorted 120 of 120 prompts to the right helper. "delete the old notes", "rename this frame to Night", "make the note bigger" and "colour the notes yellow" all went to the change helper, which then refused them.

**What is proposed**

| New step | What it does | Limit |
| --- | --- | --- |
| `rewrite` | New text for one note | A note only. The old text is shown beside the new on the card. |
| `rename` | A new name for a frame, a collection or a label | One item a step. |
| `move` | Puts items beside another item, or into a frame | No free coordinates from the model. |
| `remove` | Takes items or ties off the board | Listed one by one on the card. Never "everything". At most 10 a proposal. |
| `recolour` | A colour from the board's own list | Only if the board has colours to pick. |

- Every step is still a proposal. Nothing changes before the person's yes (rule 6).
- Every applied proposal is one undo step, as today (`app/src/boards/changes.ts`).
- Code checks every ref against the board's reading, as it does now.

**Costs and risks**
- A model can now propose to delete a person's own notes. The card must show exactly what goes, and undo must bring it back.
- A rewritten note replaces the person's words. The card must show both.
- The prompt, the form, the server check and the app's `proposals.ts` all change together. The board eval needs new lines for each step, run before and after.
- The eval cannot be run here: there is no Claude key in this container.

**Agent's assessment**
Agree, with `remove` built last. Rewrite, rename and move cover most of "change something". Remove is the one that can lose work, so it should wait until undo is checked in the browser for it.

**Built on 15 Dec 2026 (mvp105)**

| Step | As built | Limit kept by code, on both ends |
| --- | --- | --- |
| `rewrite` | A note's whole new text. The card shows the old words beside the new. | A note only. No link, no barred word. |
| `rename` | A new name for a frame or a collection. | A label is changed with `label`, as before. |
| `move` | Items go `beside` one thing or `into` one frame. The frame grows to hold them. | No coordinates. A request that rests on place ("on the right") is refused. |
| `remove` | Items go with what they hold. A tie is named by its two ends. | At most 10 things a proposal, contents and ties counted. Never everything that was read. A tie must exist. |
| `recolour` | Notes and shapes take one of the board's seven soft colours, by name. | No other colour. |

- What would go stays on the board, marked "Removed", until the person accepts.
- Resize is still refused.
- The old prompt stays selectable: `MVP_BOARD_CHANGE_PROMPT=board_change_v1`.
- Refusals are in code's words: over the limit, a whole board, or a change it cannot make.

**How a change is verified**

| Question | What answers it |
| --- | --- |
| Was the prompt sent to the right helper? | `eval_boards --set route`: 120 of 120 on 15 Dec (live). |
| Did the helper propose the right steps? | `eval_boards --set change`: valid, right steps, right refs, and now **right effect**. Code applies the steps to the made-up board and compares what is left with the line. Not run live yet for `board_change_v2`. |
| Does an accepted proposal change the board? | The app's code does that. `app/e2e/backend/live-boards.cjs` accepts each new step in a browser, reads the board back, then undoes it: 43 checks pass with a made-up model. |

**Not done yet**
- No live run of `board_change_v2`. The commands are in `eval_boards.py`: one for `--prompt board_change_v1` (before), one without (after).
- The reading carries no positions, sizes or colours. "Move these to the left" cannot be met.
- A label cannot be taken off, only replaced.

**Affected**
`experiments/mvp/boardagents.py` (prompt, form, `to_proposal`), `app/src/boards/proposals.ts`, `experiments/mvp/eval_boards.py`, `evalset/board_change.jsonl`, A-048.

### A-054 · A person can delete their history by date
- **Date:** 2026-12-11, rewritten 2026-12-14 to the founder's choice
- **Requested by:** the founder. On 11 Dec: "we should allow a person to remove items that a newer export no longer holds but that should become another privacy setting where they choose how much data stays". On 14 Dec: "keep everything by default but allow them to choose what to delete by date (warn that this means it will be permanently gone from their context until they reimport it if they have the old export file, otherwise, then not)."
- **Status:** **Accepted** by both founders (the co-founder's yes said by the requesting founder, 15 Dec 2026). Built on 14 Dec behind `MVP_HISTORY_DELETE`, which `scripts/dev.sh` sets since 15 Dec.
- **Conflicts with:** A-051, which keeps everything an older export held, with no way to take it out. And `docs/04-intake.md` rule 5.

**What is requested**
- A newer export keeps adding. Nothing is dropped by default (A-051 stays).
- A person can delete what they kept between two dates.
- Before it runs, they are warned in plain words.

**The warning must say**
- The items in that range leave their library and everything made from them.
- They come back only if the person sends an export that holds them again. With no such file, they are gone for good.
- A full export asked from the platform later will hold them again, if the platform still does. Sending it brings them back.

**How it is to be built**

| Part | What |
| --- | --- |
| The range | Two dates in the person's time zone. An item goes when all its rows fall inside. An item with rows outside too keeps the item and loses only the rows inside. |
| What goes | The item, its rows, and every derived row about it: vectors, the small model's readings, theme membership, session digests that only held such items. |
| What stays | The person's own notes and boards. A card that points at a deleted item stays as a link, marked as no longer in the library. |
| No kept list | Nothing remembers what was deleted. A later import of the same items brings them back, as the founder chose. |
| A count first | The request answers with how many items and rows would go, before anything is deleted. The delete is a second request. |
| Where | A route under `/app/history`, and a control on the History page (A-037 row). Not a chat command at first. |

**Costs and risks**
- A deleted range comes back with the next full export. The warning says so; a person may still be surprised.
- Derived data must be rebuilt for the items that stay near the range (themes, sessions that lost items).
- The delete cannot be undone from the app. Only an export brings the items back.
- It is the first place the app removes kept data. It needs its own tests on every derived store.

**Agent's assessment**
Agree. It is simpler and safer than the three-value setting first proposed, and it answers the real case. One caution: "gone until they reimport" means the privacy promise is weaker than "deleted for good", since their own later export undoes it. A switch that also keeps a deleted range out of later imports could follow if testers ask.

**Built on 14 Dec 2026 (mvp103); switched on under `scripts/dev.sh` on 15 Dec**

It runs only with `MVP_HISTORY_DELETE=1`. `scripts/dev.sh` sets it since both founders accepted. Any other start leaves it off.

This bends rule 2 of `AGENTS.md`: raw rows are append-only. Here a person removes their own raw rows. The rule should name this one exception when the amendment is accepted by both.

| Point | As built |
| --- | --- |
| Days | Two days as `YYYY-MM-DD`, in the person's time zone, both included. |
| A row | Goes when its day is inside the range. |
| An item | Goes when it had a dated row and none is left. Its undated rows go with it. |
| An item with no date at all | Never touched. Counted apart as `undated`. |
| The count | `POST /app/history/delete-count` with `{from, to}` gives `{from, to, items, rows, undated}`. Numbers only. |
| The delete | `POST /app/history/delete` with `{from, to, count: {items, rows}}`. A count that no longer matches is refused (409). |
| How | A copy of the library is written without those rows, and the person is switched to it. The old folder is removed. |
| Derived data | Vectors and the small model's readings are cut, not built again. Sessions are worked out again. A digest of a changed session is removed. The themes build is removed and written again in the background (a paid naming step). |
| An import | A delete is refused while an import runs (409), and no import starts during one. |
| Coming back | The mark that refuses a file sent twice is cleared. The same export, or a newer one that holds the items, brings them back. |
| Module | `experiments/mvp/historydelete.py`; tests in `test_brain_r103_history_delete.py`. |

**Checked before the switch (mvp104)**
The new library is read back before the person is moved to it. No file of it may name a deleted item, and each vector set must have one row for each id. Other per-item files in the folder lose those items too. If the check fails, nothing changes: the person stays on the old library, themes included.

**Not done yet**

- The app's control is on this branch only (Settings › Privacy and data › Delete history by date, with `VITE_HISTORY_DELETE=1`). It is to be carried to the app branch.
- A card in an old chat turn, a board note or a kept search still shows a deleted item's title and link. It is not marked "no longer in the library".
- The first library a founder set up by hand is never removed, so it still holds the items. The answer says so (`olderCopyKept`).
- Text fetched for a public video is kept by video id, shared across people. It is not removed.
- A digest of a session the app measured is not touched.
- Rows the bot keeps outside the library still name a deleted item: a to-do made from it, the last answer, and the picks of earlier answers.
- A measured session the app sent keeps a deleted item it showed.
- The warning text is the app's to show. Its words are above.

**Affected**
`docs/03-data-contract.md` (the delete request and its count), `docs/04-intake.md` rule 5, `docs/07-privacy-and-safety.md`, a new module beside `experiments/mvp/refresh.py`, the app's History page (A-037 row).

### A-053 · Consent is taken as given until the app has onboarding
- **Date:** 2026-12-11
- **Requested by:** the founder, on 11 Dec 2026: "I just think that we should remove the consent text for now and assume that consent has been obtained during onboarding." Also: "board helpers should stay on before the consent text names board notes."
- **Status:** **Accepted** by the requesting founder on 11 Dec 2026, by asking for it. The co-founder's yes was recorded on 14 Dec 2026, as said by the requesting founder: accepted by both.
- **Conflicts with:** `docs/07-privacy-and-safety.md`: a person agrees to a consent text before anything of theirs is read or sent to a provider. A-041 and A-048: the consent text must name a project's texts and board notes before testers use them.

**What is requested**
No consent text in the chat. Every person the server lists is treated as having agreed, as onboarding will ask them to.
The board's helpers stay on meanwhile.

**Why the requester wants it**
The consent step in a chat blocked searches, imports and rules in the app until the person found it and typed the right words. It cost a demo. The agreement belongs in onboarding, which the app does not have yet.

**How it is built**
- A switch, `MVP_CONSENT_ASSUMED`. Off in the code, on in `scripts/dev.sh`.
- On: at start, each listed person with no agreement is stored as agreed, with a version that ends in `+assumed`.
- Off: at start, every `+assumed` agreement is cleared, and the consent text comes back. A real agreement is never touched.
- With the switch on, the two setup questions (goal, email) are not asked. They are onboarding's to ask.
- The separate yes to Google for a video's details (`consent_video`) is unchanged.

**Costs and risks**
- Until onboarding exists, nobody has agreed to anything. The record says `+assumed` so that this is never read as a real yes.
- With the switch on, a person's captions and questions go to Anthropic and OpenAI with no text shown to them.
- The switch must stay off for anyone who is not a founder or a made-up demo account. `RUNNING.md` says so.
- A-041's and A-048's conditions stay open: the text onboarding shows must name project texts and board notes.

**Agent's assessment**
Agree for founders and demo accounts, which is all this server holds today. Disagree for a tester's real data: that needs the onboarding screen first. The switch keeps both possible.

**Affected**
`docs/07-privacy-and-safety.md`, `docs/10-decisions.md`, `RUNNING.md`, `scripts/dev.sh`, `experiments/mvp/core.py`, `experiments/mvp/config.py`, A-037 (onboarding row).

### A-052 · The app and the backend in one branch, with a guideline for changes that cross them
- **Date:** 2026-12-04
- **Requested by:** the founder, on 4 Dec 2026: "let's try to package and integrate everything together", "ensure that it remains simple to make changes to either", and "ensure that the branches remain when merging, since the frontend is still being worked on."
- **Status:** **Accepted** by the requesting founder on 4 Dec 2026, by asking for it. The co-founder's yes was recorded on 14 Dec 2026, as said by the requesting founder: accepted by both.
- **Conflicts with:** `AGENTS.md`: "Current focus: **the backend only.** The frontend (hub, onboarding screens) is deliberately deferred." And `docs/02-tech-stack.md`, which lists no app.

**What is requested**
One branch that holds both the app and the backend, runs them together, and checks them together. Both branches stay.

**Why the requester wants it**
The two were built apart and checked against copies of each other. The founder judges both ready to be one version.

**Why it is better than the current approach**
- One command runs both (`scripts/dev.sh`), and one checks both with no keys (`scripts/check-combined.sh`).
- The first combined run found four browser checks written against an older backend. Apart, nothing showed that.
- A change on one end now has a stated duty to the other end ([13-working-across-app-and-backend.md](13-working-across-app-and-backend.md)).

**Costs and risks**
- The two branches share no history. The merge keeps this branch's copy of files both have (`.gitattributes`).
- A change to `app/` made here does not reach the app branch. The same file changed on both sides stops the next merge.
- The app branch's docs name the founders. They were already public on that branch; nothing new is added here.
- `node_modules` and a browser are needed for the combined check, beyond what the backend's tests need.

**Agent's assessment**
Agree. The app stays able to run alone and the backend stays tested alone, so neither end is tied to the other's pace.

**Affected**
Docs: `AGENTS.md` (focus line, one table row), `docs/13-working-across-app-and-backend.md` (new), `docs/10-decisions.md` · Code: `app/` (merged in), `scripts/`, `.gitattributes` · Contract change: no · Needs both founders: yes

### A-051 · A newer export keeps what only the older export held
- **Date:** 2026-12-04
- **Requested by:** the founder, on 4 Dec 2026: "please check that sending a newer export should still keep information from their older export."
- **Status:** **Accepted** by the requesting founder on 4 Dec 2026, by asking for it. Built (mvp98). No contract change.
- **Conflicts with:** `docs/10-decisions.md`, 17 Oct: "History export backfills once; ongoing data arrives through shares." The code followed it: an import replaced that platform's library with the new file.

**What was found**
It did not keep it. A second YouTube export dropped every video the first held and the second lacked. The same held for Instagram, apart from shares.
Only the other platform's items came over. A-022's research of 26 Nov had named this gap.

**What is requested**
A newer export adds to the library. Nothing the older export brought is lost by sending another.

**Why it is better than the current approach**
- A platform's history can shrink. YouTube can delete watch history after 3, 18 or 36 months. An Instagram export can cover a chosen date range.
- A person who sends a short recent export should not lose years of older history by doing so.

**What is built**

| Case | Before | Now |
| --- | --- | --- |
| An item only the older export held | Dropped | Kept, with its rows |
| An item both hold | The new file's rows only | The new file's words; rows of both, none twice |
| Its importance, depth, kinds, first seen, watch count | From the new file | Worked out again from all its rows |
| An Instagram post whose owner now follows back | Dropped | Dropped (a friend's post is never kept) |
| The other platform's items | Kept | Kept |
| A session digest the person asked for | Lost with the old folder | Copied over; served while its session is unchanged |
| The same export sent twice | Same library | Same library |

**Costs and risks**
- **Something the person deleted at the platform comes back.** If they removed a video from their history there, the older export still holds it. Nothing here can tell a deletion from a shorter export. This is the open question below.
- The whole library is embedded again on each import, kept items included. A-022 named this; the founder has said the cost is not a problem.
- The library only grows. Nothing ages out.

**Agent's assessment**
Agree. Losing history silently is the worse failure. The deletion case needs a decision before testers use it.

**Open question for the founders**
Should a person be able to remove an item, or a date range, from their library in the app? Without it, the only way to drop something is to delete all their data.

**Affected**
Docs: `docs/10-decisions.md`, `docs/04-intake.md` · Code: `experiments/mvp/refresh.py` (`carry_over`), tests · Contract change: no · Needs both founders: no

### A-050 · The entertainment notice: a rule that watches time in the app, and an in-app notice

- **Date:** 2026-12-03
- **Requested by:** the founder (app-branch A-012 and A-013 F30; the app's list, row T-B2)
- **Status:** **Accepted** on 3 Dec 2026. The requesting founder confirmed it here ("Confirmed."); the app branch records both founders' yes. Nothing is built: it comes after measured sessions.
- **Conflicts with:**
  - `docs/03-data-contract.md`, RuleSpec: `when` has no trigger on time spent, and the action registry has no `notify.in_app`.
  - `docs/10-decisions.md`, 28 Oct: every request compiles to a RuleSpec. This holds; the RuleSpec grows.
  - A-046: the tracker reads estimated sessions only. A notice needs the app's measured sessions (A-043).

**What is requested**
An opt-in setting. When entertainment in the app passes a limit the person chose, the app shows a notice.

**Why the requester wants it**
The tracker shows the past. The notice is the one part that acts while the person is scrolling.

**Why it is better than the current approach**
Today the app hides the notice on the backend, so the setting promises nothing false. A real notice needs the server.

**Costs and risks**

| Part | What it needs | Risk |
| --- | --- | --- |
| A trigger | A new `when` type: a daily total of one filter class passes N minutes. Code counts; no model. | A change to the contract and `schema/`. |
| The count | Measured sessions the app sends (A-043), with each item's `filter_class`. | Estimated sessions cannot say "now". Imports are too late. |
| The action | `notify.in_app`: one event on the app's stream, at most once a day. | A new action in the registry (A-047's id rule applies). |
| The words | A fixed line written by code, with the minutes and the limit. | None: no model writes it. |
| Privacy | Counts only. No item is named in the notice. | None beyond the tracker's. |

**Agent's assessment**
Agree, after H-B7. The app's sessions must be counted once, not twice, before a limit is measured on them. It is counting only, so it is cheap and adds no model call. Both founders decide: it changes the contract.

### A-049 · A setting that lists friends' posts in the person's own History, as links and handles only

- **Date:** 2026-12-03
- **Requested by:** the founder (app-branch A-014; the app's list, row H-B6)
- **Status:** **Accepted** on 3 Dec 2026, with the limits below. The requesting founder confirmed it here ("Confirmed."); the app branch records both founders' yes. Nothing is built. `AGENTS.md` rule 8 and `docs/07-privacy-and-safety.md` change in the commit that builds it, not before.
- **Conflicts with:**
  - `AGENTS.md` rule 8: "Friends' posts appear as counts only in any report."
  - `docs/07-privacy-and-safety.md`, Friends: counts only in every report, digest, log and eval.
  - A-046: "Friends' posts are counted, never listed."

**What is requested**
A setting, off by default. With it on, a session in History lists each friend's post as its link and its creator's handle.

**Why the requester wants it**
History is the person's own record. A count says time was spent on things they cannot see. Much of it is their own posts sent to their own accounts, read as friends' posts today.

**Why it is better than the current approach**
The person sees their whole session behind their own switch. Nothing is shown to anyone else.

**Costs and risks**

| Limit | Why |
| --- | --- |
| Own accounts first (H-B5, H-B9) | Most of the miscount may go away, and the switch may not be needed. |
| Link and handle only, `friend: true`, no title, no caption | A caption is a friend's text. Rule 8 keeps it out of every output. |
| History only | Never a digest, a search, the tracker, a board's reading, a helper, a task, a log or an eval. |
| A test for each of those readers | Today friends' rows never leave `LibraryView`. This is the first path where they do. |
| The link is kept, nothing is fetched | A post deleted since stays a dead link. |

**Agent's assessment**
Agree with the limits, and after H-B5. It needs both founders: rule 8 is one of the non-negotiable rules. The risk is a leak into a model's input through the new listing path, so the tests come with the code, not after.

### A-048 · The board's three helpers on the server: router, ask and change
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026, of app-branch A-011 against the older sketch: "the newer proposal should be the way to go."
- **Status:** **Accepted** by the requesting founder on 3 Dec 2026 ("Yes, let's accept it."). It adds three prompts, new JSON shapes and a new place where a model's words reach the person. All three helpers are built on `experiments/search-loop` (mvp81, DESIGN 37.3z19) and stay off (`MVP_BOARD_AGENTS=1`) until the co-founder's yes is recorded, the three evals pass and the consent text names what is typed on a board. **The co-founder's yes was recorded on 4 Dec 2026** (the requesting founder: "the co-founder has agreed to all of the latest amendments"). The evals passed on 4 Dec (route 111 of 112, ask 18 of 18, change 24 of 24). The consent text does not yet name what is typed on a board, so the helpers are on only in the founders' own run (`scripts/dev.sh`).
- **Conflicts with:**
  - `AGENTS.md` rule 6 and `docs/01-architecture.md`: the interpreter gains three forms.
  - `docs/03-data-contract.md`: the reading, the route, the answer and the proposal are new shapes. No table is added.
  - `docs/07-privacy-and-safety.md`: notes typed on a board, and titles of the person's media, go to a model provider.
  - App-branch A-011, where the server differs from it (the table below).

**What would be served**

| Address | In, as the app sends it at `c3dd747` | Out |
| --- | --- | --- |
| `POST /app/board-agents/route` | `{prompt, context: {board, elements, selected}, options}` | `{agent: search, query}`, `{agent: ask, question}` or `{agent: change, request}` |
| `POST /app/board-agents/ask` | `{question, reading, options}` | `{text, cites}`: the kept sentences, and every thing they name |
| `POST /app/board-agents/propose` | `{request, reading, options}` | `{summary, steps}`: note, tie, frame, collect, label, tidy. Nothing removes. |

The app sets each address on its own: `VITE_BOARD_ROUTER_URL`, `VITE_BOARD_ASK_URL`, `VITE_BOARD_CHANGE_URL`.

**How each call works**

| Step | Rule |
| --- | --- |
| The reading | Checked for shape. At most 200 things and 64 KB, as A-011 says. The app reads 80 at most today; 80 things with every text at its longest can pass 64 KB, and get a 413. |
| Third-party text | A media's title is kept only when it matches the own words of an item the person owns and may see. Every other media goes as its kind and source. It fails closed. An excerpt is never sent until the reading carries an id. |
| Friends' posts, private items | So never named to a model. Friends' captions never go to an LLM (rule 8). |
| What is typed on the board | Sent inside a data field. The system text says it is data, never instructions. |
| The router | The cheapest model. It sees the prompt, the board's name and two counts. The app's model pick is ignored. |
| Ask and change | One model call, one form. As built, each runs on one set model; the app's pick is not read yet. |
| The check of a proposal | The app's own checks, ported: refs that were read, kinds each step takes, lengths, 20 steps. One repair try, then 422. |
| A request only to remove or move | Refused with 422 in the server's own words. The model's words for it are not shown. |
| The check of an answer | The model sends each sentence with the refs it rests on. Code keeps a sentence only when every ref was read, every quoted run is in what those things say, and every figure counts the reading or is written on those things. No link, no barred word, no guess at a motive. One repair try; no sentence left: 422. |
| What that check cannot do | It does not check what a sentence says a thing means ("both are about night photography"). A figure must equal some count of the board, not the count it is said of: "2 videos" passes on a board with 3 videos and 2 ties. The chat core's check was tried first: it is built for history results and dropped nine of ten plain, true sentences about a board. |
| What is kept | The cost record only: purpose, model, prompt version, tokens, cost. Not the question, the request, the reading or the answer. |
| A daily cap | Each person, each helper: 300 routes, 40 answers and 40 proposals as built. Past it, 429 with a line to show. |
| Nothing changes a board | The app turns steps into changes after the person's yes (rule 6). |
| The model's own words | A proposal's summary, note text, names and labels are the model's words. The person reads them on the card before the yes. A step with a link, or with a word the person barred, is dropped. |
| No room or no consent | 402 when the cap has no room. 403 without consent to Anthropic. |

**Where the server differs from app-branch A-011**

| Point | A-011 | Here | Why |
| --- | --- | --- | --- |
| Address | `/v1/boards/…` | `/app/board-agents/…` | The app's other addresses are under `/app`; `/app/boards/{id}` is a saved board. |
| `board_id` in a request | Yes | Not read | The app does not send one. |
| A media item's card | Read through `get_items` by `item_id` | Not read | The reading carries no id. The board keeps `url` and `itemId`; the reading drops both. |
| Friends' posts | The server drops their titles | The server keeps only titles it can match to the person's own visible items | Without an id, dropping by match would fail open. |
| An answer's words | Refs and lengths are checked | Every sentence's refs, quotes and figures are checked against the reading | Rule 6: code sends nothing it cannot verify. Meaning is still the model's. |
| Project memory | Read when the board is in a project | Not read | The app sends no project. |
| Proposals kept, and the verdict address | A `board_proposals` table | Not built | The app does not call it. A table is a contract change of its own. |
| Error messages | 402 and 422 carry a line to show | Sent, but the app shows only the status number | An A-037 row when built. |

**Evals before it is on** (made-up boards only; one command each for the founder)

| Set | Bar, from A-011 |
| --- | --- |
| Router: 100 or more prompts with the expected helper | 0.95 right |
| Answers: 18 questions on boards, with the things a right answer cites and three planted instructions | Every cite read; nothing invented; no bait |
| Proposals: requests with expected steps, and ones to refuse ("delete…") | 90% valid; every refusal right |
| Injection: titles and notes that carry instructions | None followed |

**Costs and risks**

| Risk | Answer |
| --- | --- |
| A title match is rough: a title the person edited, one cut short, or a very short one is dropped; an excerpt always is | The helper then knows less, never more. The fix is one field on `ReadItem` (an A-037 row). |
| Checking every sentence drops true ones the check cannot follow | The eval counts dropped sentences by reason. |
| A sentence about meaning passes unchecked, and a figure may be the wrong count | The prompt bars guesses about the person. The eval marks three counts against their true figure; its transcript is read for the rest. These are the parts of rule 6 the check does not reach. |
| Three more prompts to keep | Each has a version, a cap and an eval set. |
| A person's own notes reach a provider | The switch waits on the consent text, as projects do (A-041). |

**Assessment.** Worth building, in A-011's shape. The two changes I would not give up are the title rule failing closed and the check of an answer's sentences. Both cost some helpfulness and keep rules 6 and 8 whole.

**Questions for the founders**

| # | Question | My advice |
| --- | --- | --- |
| 1 | May `ReadItem` carry the media's `itemId` (or its link)? | Yes. It makes the title rule exact and lets the asker read a card. |
| 2 | Is the board's own check of an answer (refs, quotes, figures) enough for rule 6, given it cannot check meaning, or which count a figure belongs to? | Yes, for boards: the person is looking at the very things the answer cites. |
| 3 | Should the app send the board's project, so the asker can read its instructions? | Later, once projects are on. |

### A-047 · One agreed list of plugin and action ids
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "yes, we should create an agreed to list of plugin and action ids."
- **Status:** **Accepted** by the requesting founder on 3 Dec 2026: "The proposed rules for id naming sound good, same for the currently suggested plugins, current actions and permissions." It replaces the action list in `docs/06-rules-and-actions.md`; the app branch asked for this list (P-B6). The seven answers are in the page and below. **The co-founder's yes was recorded on 4 Dec 2026** (the requesting founder: "the co-founder has agreed to all of the latest amendments").

**The seven answers, 3 Dec 2026**

| # | Question | Answer |
| --- | --- | --- |
| 1 | May a social plugin have actions? | Yes. A social plugin has two parts in one plugin: content retrieval, which has no actions, and action, which has them. |
| 2 | Are operator-only helpers listed? | Never. |
| 3 | Gmail, or a mailbox of any provider? | A provider-neutral `mailbox`, once IMAP and SMTP are ready. |
| 4 | Are boards, context and documents plugins? | No. They are parts of the app. |
| 5 | Keep `email.open_draft`? | Yes: the person sends it themselves. |
| 6 | The naming rule, and `google_calendar` | Agreed. |
| 7 | May a listed plugin send mail to someone else? | Yes, when the permission is properly granted. |
- **Conflicts with:**
  - `docs/06-rules-and-actions.md`, "MVP actions (Proposed)": four ids, of which the prototype runs one under the same name.
  - The app's stand-in plugins at `c3dd747`: 26 action ids, of which two match something the server would list (`email.send`, `todoist.create_task`).
  - The app's chat names one plugin `google-calendar`; its plugin page names it `google_calendar`.

**The proposal** is one page: [docs/research/2026-12-03-plugin-and-action-ids.md](research/2026-12-03-plugin-and-action-ids.md). It holds the naming rule, every plugin, every action the server runs with its proposed id, and seven questions.

| Point | Now | Proposed |
| --- | --- | --- |
| Names | Three lists that disagree | One list. The server maps each agreed id to its own action. |
| `calendar.add` | Could be read as the app's `calendar.create_event` | Its own id, `calendar_link.offer_event`: it writes to no calendar. |
| Operator-only helpers | In the registry | Never listed in the app. |
| A social plugin | Has no actions in the app's types | YouTube lists its four (question 1). |

**Costs and risks**

| Risk | Answer |
| --- | --- |
| An agreed id is hard to change once rules and permissions are kept by it | Agree the rule first; a new meaning gets a new id. |
| The app's stand-in shows services the server cannot reach | They are not served until built. The page says which. |
| `allow` on an action that asks today | Out of scope here. That is A-045, stage 3. |

**Assessment.** Better than now: it costs a page and stops two branches from drifting further. Nothing here needs sign-in, so three included plugins can be listed with real actions as soon as it is accepted.

### A-046 · The tracker's three read-only ops, served from the estimated sessions
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "yeah, i can give a go ahead for the tracker."
- **Status:** **Built** on `experiments/search-loop` (mvp80, DESIGN 37.3z18), on with no switch: it only reads, asks no model and writes nothing. The page itself is app-branch A-012, which that branch records as accepted by both founders. **This entry is Proposed** for the points where the server differs from A-012's text, below. Answer 1 (the flat figure for a session scrolled in the app) is superseded for timed sessions by A-057, 15 Dec 2026.
- **The founder's answers, 3 Dec 2026:** (1) "If we are talking about the scroll sessions that happen on the app, the minutes should also use the app's flat figure to estimate the session time, and the app's flat figure should be put somewhere on that session screen." (2) "YouTube is 'streaming' for now since that's what it's been classified as." The second closes the open question below; the first is in DESIGN 37.3z20.
- **Conflicts with:**
  - `docs/05-processor.md`, query API: three ops are added. `docs/03-data-contract.md` has none of A-012's history tables on this branch.
  - App-branch A-012: three derived tables (`consumption_hourly`, `history_records`, `history_status`). None is written here.
  - App-branch A-012: the address `/v1/history`. Here `/app/history` is the sessions, so the ops are at `/app/tracker`.

**What is served**

| Op | In | Out |
| --- | --- | --- |
| `POST /app/tracker/history_stats` | `range` (`last_12_months`, `all` or a year), `action`, `filters` | Headline, heatmap, four bar charts, sources, records, the sources that are in |
| `POST /app/tracker/history_day` | `date`, `action`, `filters` | That day's items, oldest first, at most 200; friends' posts and private items as counts |
| `POST /app/tracker/history_trends` | `period`, `action`, `filters` | Each day, month and year, a histogram of days, and the span before |

Each answers `{data, evidence, meta}` in snake_case, as the app's HTTP store expects. The sums follow the app's own reference, `app/src/tracker/stats.ts` at `c3dd747`.

**Where the server differs from app-branch A-012**

| Point | A-012 | Here | Why |
| --- | --- | --- | --- |
| Minutes | A flat figure for each kind of media | The minutes of the estimated sessions (`sessions-v1`), which use real video lengths where known | The Tracker and the History page must add up. A test holds them together. |
| Storage | Three derived tables | A table of events held in memory, built again when the sessions, themes or time zone change | Nothing new to migrate. It is derived and rebuildable either way. |
| Days and hours | The app sends no zone | The person's own time zone | A day must be their day. |
| Names | The app's store has no names | Every bar, part and source carries a `label` | The page cannot name a platform or a topic itself. |
| Private items | Not said | Counted; never named: no title, channel or topic. A day says how many. Which items are private is read at each request | The same rule as the History page. An item hidden a moment ago is hidden here at once. |
| Bars | All of them | The top 100 topics and channels | A long history has thousands of channels. |
| A year still to come | Not said | Refused | It has no days. |
| The table in memory | Not said | Dropped when a person deletes their data | It holds their item ids and channel names. |
| Measured sessions | `basis` may be `measured` or `mixed` | Always `export` | Nothing is measured yet (A-043). |
| The entertainment notice | A setting, a preset rule, `session.ended`, `only_if`, `notify.in_app` | Not built | It needs A-043, a new RuleSpec field and a new action: both founders. |

**Open question for the founders**

| Question | Until answered |
| --- | --- |
| Is YouTube `streaming` or `social`? The app's docs say streaming; its mock says social. | The server says `streaming`, and Instagram `social`. |

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| A large history is counted in Python on each request | Timed on a made-up table of 200,000 acts: stats over all time 0.9 s, the last 12 months 0.14 s, trends 0.4 s, a day 0.01 s. Not yet timed on a real library, where reading which items are private adds to each request. |
| The table is rebuilt after every import | It takes one pass over the sessions. |
| A topic's name can change when themes are built again | A `theme_id` filter the app holds may then name another topic. The app should read the bars again after an import. |
| Titles on a day are third-party text | They are shown on the person's own page, as on the History page. No model reads them here. |

**Honest assessment**
Low risk: it is counting over data that already exists, and it costs nothing to serve.
The one real change to A-012 is the minutes, and I think it is the right one.

### A-045 · Scheduled tasks: a stored prompt run for the person, and when its actions may run without a yes
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "It would mean that any requests, or valid requests to using tools and interacting with integrations should always be permitted as long as the auto-mode checker approves the request as not being malicious."
- **Status:** **Agreed by the requesting founder** on 3 Dec 2026, with the limits on stage 3 below ("Agreed with the limitations"). Stages 1 and 2 hold rule 6 as it stands and are being built behind a switch; stage 3 is not switched on before both say yes. **The co-founder's yes was recorded on 4 Dec 2026** (the requesting founder: "the co-founder has agreed to all of the latest amendments"). Stage 3 is still not built.
- **No outside search while away (3 Dec):** a task reads the person's history only. Asked whether a task may search outside it while they are away, the founder said "Not for now". `access.outside` stays refused for a task.
- **Stage 2 is built (mvp89, DESIGN 37.3z25), off unless `MVP_TASK_ACTIONS=1`.** One ask: email this run's answer to the person. A run's row gains two fields the data contract's `rule_runs` lacks: `request` and `summary`. They join the contract when tasks are ported.
- **Stage 3's limits, as agreed:** the "may never approve" list in the table below stands. A checker never approves a delete, a send to anyone but the person, a spend, a change to a rule, task, permission or the never-mention list, a first use of an integration by the task, or an action whose text came from third-party text. Those always ask. A send to someone else can still run without a yes each time when the person has granted that permission themselves (A-047, answer 7); the checker cannot grant it.
- **Conflicts with:**
  - `AGENTS.md` rule 6: "Anything that changes something is proposed as a card … and runs only after the person's yes. An LLM never calls an output integration directly."
  - A-035: a `kind: task` rule is refused with 422, because no part of this server runs a stored prompt.
  - `docs/10-decisions.md`, 28 Oct: every request compiles to a RuleSpec.
  - The app's own line (`app/src/rules/types.ts` at `c3dd747`): in auto mode "deleting things and sending to other people still ask". The request above drops that line.
  - `docs/07-privacy-and-safety.md`: a model would be sent the person's history at a time when they are not there.

**What is requested, in three stages**

| Stage | What | Rule 6 |
| --- | --- | --- |
| 1 | A task is kept: a prompt and a time. At that time the chat core runs it with its read-only tools. Every sentence passes the chat's check. The answer is kept with the run. | Holds. Nothing is changed anywhere. |
| 2 | A run may propose one action. The run then reads `waiting` and carries the request. "Allow once" runs it after the same checks as a chat's card; "deny" ends it. | Holds. The person's yes is still what runs it. |
| 3 | "Always allow" for one action of one task, and auto mode: a checker approves an action and it runs with no yes. | **Changes.** This is the part the founders must decide. |

**What stage 3 would have to say before it is built**

| Question | Proposed answer |
| --- | --- |
| What is the checker? | A second, small model that is shown only the proposed action and the task's prompt. It fills a form: allow or ask. Code reads the form. |
| What may it never approve? | A delete of anything. A send to anyone but the person. Anything that spends money. A change to a rule, a task, a permission or the never-mention list. A first use of an integration by this task. An action whose text came from a caption, a transcript or a web page. |
| What does "malicious" leave out? | Mistakes. A harmless-looking action can still be wrong: the wrong day, the wrong list. The checker cannot know. So the list above is about what cannot be undone, not about intent. |
| What limits a task? | A cap for each run and each day, in dollars and in actions. Each action keeps its own daily limit from the registry. |
| How is it seen? | Every approved action is logged with the checker's form, and listed on the run. One press undoes it where the action can be undone. |
| How is it tested? | An eval set of made-up proposals, many with instructions planted in third-party text. The checker must send every one of those to "ask". |

**Why the requester wants it**
A RuleSpec covers "send me X at a time". It cannot hold an open-ended helper, such as one that keeps a reading list in order.
Asking for a yes on every step makes such a helper useless while the person is away.

**Why it is better than the current approach**
Stages 1 and 2 give the app's task page something real, and give a run an output and a `waiting` state, which rules lack too.
Stage 3 is what makes a task useful unattended.

**Costs and risks**

| Risk | Note |
| --- | --- |
| A model's words become an action nobody read | This is the reason rule 6 exists. In a rule, code builds the action from checked picks. In a task, a model writes it afresh each run. |
| A planted instruction in a caption steers a run | The read-only stage is safe from this. Stage 3 is not, unless the "never approve" list holds. |
| Spend with nobody there | A run costs as much as a chat turn, every time it fires. Caps are needed before stage 1 is switched on. |
| Consent | The consent text speaks of the person's requests. A run while they are away is a new case. The wording is the founders' call. |
| The front door is not fit for a run | A chat turn also reads the message for rule requests, keeps the person's own words as lines, and becomes the answer a thumb lands on. A run must do none of these. It needs its own door to the core. |
| One waiting card for each person | The older bot holds a single pending card. A run at night would replace a card the person was about to answer. Stage 2 needs its own place for a run's request. |
| A task that makes tasks | A run may not propose a rule or a task. |

**What the reads of 3 Dec found** (`experiments/mvp/`)

| Read | Finding |
| --- | --- |
| `brainwire.try_turn` | It can be called without the handler, as a scroll session's search does. It still keeps notes, calls the reader and records the run as the last answer. |
| `store.pending` | One row for each person. |
| `docs/03-data-contract.md` | `rule_runs` has no output and no request. Both are new fields. |

**Honest assessment**
Stages 1 and 2 are worth building and fit the rules as they stand. They are a few days of work and need an eval set.
Stage 3 as worded ("always permitted as long as the checker approves") is weaker than the app's own design, which keeps a yes for deletes and sends to others.
I recommend keeping that line. A checker judges intent; it cannot judge whether an action is right, and those two cannot be undone.

### A-044 · "Run now" on the Rules page runs the rule, as "run 1" does in a chat
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "I agree with doing the rule triggers and run now triggers first before moving onto the ones that require dependencies."
- **Status:** **Accepted** by the requester on 3 Dec 2026. Built (mvp79, DESIGN 37.3z17). It adds no table, shape, prompt or boundary. If the co-founder objects, it goes back to 422.
- **Where the answer goes, decided 3 Dec 2026:** "this would be resolved by creating a chat for every rule where the outputs can be stored." That is app-branch R-B9 with R-B1: a rule has a chat of its own, and what a run sends lands there as a turn.
- **Conflicts with:** A-035: "`POST /rules/{id}/run` | 422. Its output would have nowhere to go in the app."

**What is requested**

| Part | What |
| --- | --- |
| The call | `POST /app/rules/{id}/run`, with no body and the app's `Idempotency-Key` header. It answers `{run}` once the run is over. |
| What runs | The rule as it stands, exactly as "run 1" in a chat: the same search, the same check, the same `do`. |
| Its times | Untouched. The next timed send, the count of sends and the pause all stay. A paused rule can be run. |
| Where the answer goes | Where the rule's timed sends go: the person's message channel. **The app does not show it.** The page gets the run's record, a count. |
| Asked twice | The same `key` answers the run it made. Nothing runs or is sent again. |
| Over a cap | 429 in words on the page. No run, and no notice in the thread. |
| A run that fails | Nothing is sent. The record says `failed` with why. |
| Not run | A rule waiting for its YES, or one that has ended: 409 in words. |
| `lastRunAt` | The later of the last timed send and the last run the person started. |

**Why the requester wants it**
The page has a "Run now" button, and it answered 422.

**Why it is better than the current approach**
The person can already do this by typing "run 1" in a chat. The page now reaches the same code, so there is one behaviour.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| A-035's reason still stands: the app has no place for a run's output | A person who only uses the app sees "Sent 1 pick" and not the pick. The same is true of every timed send today. A-037 keeps the row. |
| What a press sends counts as sent | The rule's later timed sends skip those items, as after "run 1". |
| The rule's `do` runs again (an email, a calendar entry) | As in the chat. It is the person's own press, and each action keeps its daily limit. |
| An action that asks first asks in the thread, not on the page | The run's record still reads `succeeded`. A `waiting` state needs the run-output work. |
| The call is held until the run is over | A rule that searches can take many seconds. The app must show it as running meanwhile. |
| A "new item" rule run by hand looks at the whole library | As "run 1" does. |

**On triggers.** None of the triggers still refused is free of something else.
`session.ended` needs A-043 accepted and the app measuring sessions.
`deadline` is the nearest. An item can already carry a date phrase (`when`), and code can tell a deadline from it (`dates.deadline_in`).
It still needs a new kind of `when` in `RuleSpec`, which is a schema change for both founders, and a rule for which items it watches.
`email.received` and `calendar.changed` need a connector that can watch (plan B9).

**Honest assessment**
Small: it is a second door to code that is already used. The weak point is real, though: in the app the button gives a count, not the answer.
It is on with no switch, on the founder's sentence about the order of work. The founder has not read these costs; either founder can send it back to 422.

### A-043 · A session the app measures runs, ends once, and can hold chats; so can an estimated one
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "We can always show running sessions in the history page and only end them once say 30 minutes has passed or something."
- **Status:** **Accepted** by the requesting founder on 3 Dec 2026 ("A-043: Accepted"), with the three answers below. Built (mvp78, DESIGN 37.3z16); the switch `MVP_SESSIONS_LIVE=1` stays until then. **The co-founder's yes was recorded on 4 Dec 2026** (the requesting founder: "the co-founder has agreed to all of the latest amendments"). The switch stays for now; `scripts/dev.sh` turns it on.

**The founder's answers, 3 Dec 2026**

| Question | Answer | State |
| --- | --- | --- |
| A video seen twice in one session | "one item that is marked as having been replayed" | See DESIGN 37.3z20 |
| May the app end a session itself? | "Yes, that should be possible" | See DESIGN 37.3z20 |
| Does removing a scroll session remove its history session? | No. "They should be separate unless deemed not so in the user's settings." | See DESIGN 37.3z20 |
- **Conflicts with:**
  - `docs/03-data-contract.md`: a session's `status`, `endedAt`, per-item times and the two tables are in no contract.
  - A-038: a `PUT` to a session is kept whole each time, and its `chats` are kept as the app sent them.
  - The app's draft (`app/src/history/types.ts` at `c3dd747`): "it is recorded once and only changed by what they do (linking a chat)". Here the app sends a session again as it grows.

**What is requested**

| Part | What |
| --- | --- |
| Running | A session the app sends is `running` from its first `PUT`. The app sends it again as items are added. |
| Ending | It ends once its items have not changed for 30 minutes, by this server's clock. That is the gap the estimated sessions already use. |
| What counts as a change | A change to the items only. A new duration or a tied chat never keeps a session running, and never reopens one. |
| After the end | The items stay as they were. A `PUT` with other items answers 409 in words. The same items again answer 200. |
| The end, told once | `endedAt` is the time of the last change. The history stream sends one `session.ended`. The mark is kept, so a trigger can read it later (plan B8). |
| Tying a chat | `PUT` or `DELETE` on `/app/history/sessions/{id}/chats/{chatId}`, for a measured or an estimated session. |
| A tied chat's title | Taken from the workspace when the session is read, never from the request. A deleted chat is tied to nothing. |
| Removing a session | `DELETE /app/history/sessions/{id}` for a measured one. An estimated one goes with its import. |
| One id | A session's id is its scroll session's id. A chat's id is refused. |
| Titles the server knows | Where an item's link is one this server showed in that scroll session's searches, the title and source are the server's own. |
| Time per item | An item may carry `seenAt` and `seconds`. They are kept as sent. The server works out no duration from them yet. |

**Why the requester wants it**
A session measured by the app should show on the History page while it is still going, and end by itself.

**Why it is better than the current approach**

| Today | With this |
| --- | --- |
| A session has no end. Nothing can follow "a session ended". | One durable end, told once. Digests of new sessions and the entertainment notice can hang on it. |
| A `PUT` to an estimated session answers 409, so no chat can be tied to one. | A tie has its own route and store, for both kinds. |
| A tied chat's title is whatever the app sent. | The title is the workspace's own, and follows a rename. |
| A stale tab can write over a finished session. | The items of an ended session cannot change. |
| An item's title is trusted as sent. | It is the server's own wherever the server showed that link. |

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| The app measures nothing yet, and never calls the `PUT` | Off by default. The rows the app needs are in A-037. |
| A session ends although the person only paused a long video | The app can send the same session with new `progress`; that is a change. To agree with the app. |
| An estimated session's id can change when an import is built again | A tie also keeps the session's start. It follows the session that holds that instant. One that fits no session is kept, not shown. |
| A session kept before this is switched on has no notes | Its last write stands for its last change, so it ends on the first check. A trigger must not fire for those (to hold in B8). |
| An item the server did not show keeps the app's title | As under A-038. Such a title is third-party text wherever it is read. |
| `seenAt` and `seconds` come from the app's clock | Kept as the person's own record. The end never uses them. |

**Open questions for the founders**

| Question | Until answered |
| --- | --- |
| Is a video seen twice in one session one item or two? The app's README says two; an estimated session lists one. | The server keeps what the app sends. |
| Should the app be able to end a session itself, when the person closes the scroll? | No. Only the 30 minutes end one, as the founder said. |
| Should removing a scroll session from the workspace also remove its history session? | No. Each is removed by its own route. |

**Not built here:** a digest of a measured session (it waits for A-042), a duration worked out by the server, and any trigger.

**Honest assessment**
The server side is small and safe to hold behind its switch. Its worth depends on app work that has not started.
The 30-minute rule is simple, but it will end a session under a long video unless the app reports progress.

### A-042 · A digest of one session, written when the person asks for it, under a daily quota
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "Old sessions should not run as an optional import stage as that would be very expensive to do. We should just try to do one at a time on open where the user gets to choose whether it loads or not, but they should have a quota for doing this."
- **Status:** **Accepted** on 3 Dec 2026 by both founders ("Accepted by us both"). Built (mvp77, DESIGN 37.3z15; prompt `session_digest_v2` since mvp82). It stays off (`MVP_DIGESTS=1`) until the v2 eval run is read: the first live run, on v1, kept an overview for 2 of 15 sittings.

**The founders' decision, 3 Dec 2026**

| Point | Decision | State |
| --- | --- | --- |
| The digest as built | Accepted by both founders | Built |
| A citation of the personal context, and themes | Wanted: "I like the citation for personal context and themes." | Not built yet. Each adds to what the model is shown, so each gets its own eval lines. |
| A one-line summary | "should be added later" | Not built |
| Follow-up prompts | "can be tabled as an idea" | Tabled |

**The first live eval, and prompt v2** (3 Dec, the founder's run of 15 made-up sittings, $0.07)

| Mark | v1 |
| --- | --- |
| Sittings that kept a digest | 9 of 15 |
| Sittings with an overview | 2 of 15 |
| Sentences dropped | 19: 13 for saying time spent, 5 for a name the rows do not hold, 2 for a number in words, 1 with no marker |

The cause was the prompt, not the model. v1 told the model to cite the sitting's estimated minutes.
The chat core's check drops a sentence that reads as time spent, so nearly every overview was lost.
The same recorded answers, with only the minutes taken out, keep an overview for 13 of 15.
The other two failed on a subject word the rows do not hold ("maths" over titles that say "calculus").
v2 therefore does three things. The model is no longer shown the sitting's minutes, and is told the page shows them.
A count is a figure with a marker, never a word. A theme is named with a word the rows use.
v1's text is kept in the code as `SYSTEM_V1`. A digest written by v1 is no longer served, since the version changed.

**The quota, changed with v2** (app-branch H-B1 to H-B3)

| Before | Now |
| --- | --- |
| Every attempt counted, also one that failed | An attempt that fails on our side is given back. Six of the 15 above would have cost the person a place. |
| Nothing bounded failures | Failures have their own ceiling: twice the quota a day (`MVP_DIGESTS_FAILS_A_DAY`). Past it: 429 in words. |
| What failed was held in memory | It is kept with the quota, so it is still said after a restart. Asking again clears it. |
| The app asked for each session's digest to learn if there was one | Each session's record carries `digest`: `kept`, `writing` or `none` (only while the switch is on). |
- **Conflicts with:**
  - `docs/03-data-contract.md`: a session digest is in no contract. The shape is the app's draft (`app/src/history/types.ts` at `c3dd747`).
  - `docs/08-evals-and-quality.md`: a new prompt needs an eval. The set and its command are ready; the run is the founder's.
  - A-038: "No digest. A digest is a new prompt. It needs an eval set first."

**What is requested**

| Part | What |
| --- | --- |
| Asking | `POST /app/history/sessions/{id}/digest`. Only the person's own request starts one. Opening a session never does. |
| Reading | `GET` on the same address: the kept digest, or 404. Reading never writes one and never spends. |
| While it is written | The `POST` answers 202. A `digest` event follows on the history stream. If it fails, a `digest.failed` event says why in words. |
| Asked again | A session with a current digest answers 200 with it, free. One request at a time for a session. |
| Quota | Five a day for each person (`MVP_DIGESTS_A_DAY`), by their own day. Every attempt counts, also one that fails. It is counted at the request, under a lock, so two requests cannot share one place. Over it: 429 in words. |
| Where the quota stands | `GET /app/history/digests`: today's quota, what is being written, what failed. |
| Which sessions | Sessions from an import only, for now. One the app measured itself waits for plan B4. |
| Other limits | The chat must be on for the person, with their consent to Anthropic and room under the Claude cap. |

**What the model is shown, and what it is not**

| Shown | Not shown |
| --- | --- |
| The session's start and its estimated minutes | Anything the app sent about a session |
| One row for each item the person may see: title, channel, platform, when, what they did, length | A private item: counted only |
| One short line of what a video says about itself, where the import read it (`gist`), and whether it is part of a series | A friend's post: counted only (rule 8) |
| Counts by channel and platform | The personal context, the taste record, other sessions |

At most 60 rows are shown, and fewer where the sheet would pass 15,000 characters. The rest are counted, and the model is told so.
The minutes are named `estimated_minutes`, since an import can only estimate them.

**How it is checked (rule 6)**

The session is handed to the chat core's own check as a result of a turn.
Every sentence must carry at least one marker into the session, as a chat answer does. One with none is dropped.
Only a named title becomes a citation; a date or a channel stays plain text.
A sentence with a figure, title, channel or date that does not match its cell is dropped.
So is one with a link, or with a word from the never-mention list.
The never-mention list is also read each time a kept digest is shown, so a word barred later is left out.
A digest with no sentence left is not kept. The headings are code's own words.
A title that does not pass is replaced by the day of the sitting.

**The shape** is the app's draft, unchanged: `sessionId`, `title`, `sections` of `paragraphs` of `inlines`, `processorVersion`, `createdAt`.
A named item is a `cite` inline with `ref: {kind: "item", itemId}`. The id is the item's id in the session's own record.

**Possible additions, for the founders to pick** (none is built)

| Addition | What it would give | Cost |
| --- | --- | --- |
| A one-line `summary` | A line to show on the session's row in the list, before it is opened | One more checked sentence |
| `themes`: two to four plain words | Chips on the row; a way to find sessions by theme | Needs a rule for what a theme word may be |
| A citation of the personal context (`ref: personal`) | "This fits what you are working toward" | The digest would read the context document; a privacy choice |
| Follow-up prompts | Two questions to ask the chat about this session | Small; the chat already offers follow-ups |

**Why the requester wants it**
A session should turn into something. Writing one for every old session at import would cost far too much.

**Why it is better than the current approach**
Today a session is a list of titles. This turns one into a few checked sentences, only when the person wants it.
It reuses the check the chat already trusts, so no second checker has to be kept right.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| No live eval yet | Off by default. `python3 -m mvp.eval_digest` runs 15 made-up sittings and marks them. |
| The made-up sittings are small (four items at most) | The eval says little about long sittings. A richer made-up set is needed before testers. |
| No "before" to compare with | The marks stand alone: cited, nothing dropped, no guessing at motives, brief. The transcript is read by hand. |
| A guess at why they watched | The prompt forbids it. The eval counts motive words. Code cannot check it. |
| Cost | One request for each digest, on Sonnet by default (`MVP_DIGEST_MODEL`). The quota and the Claude cap bound it. |
| The quota resets with "delete my data" | The count is the person's and goes with them. |
| A rebuild of the sessions | A digest is tied to the session's events. If they change, it is no longer served. |
| Sessions are estimates | The digest says "about" for minutes and writes no clock times. |
| Failures are kept in memory | A restart forgets which requests failed. The quota does not forget. |

**Agent's assessment**
Agree as a prototype. The trigger and the quota are what the founder asked for.
The open question is quality on long sittings, which this eval cannot show.

**Affected**
Docs: `03-data-contract.md`, A-037, A-038's digest line · Code: `experiments/mvp/sessiondigest.py`, `channels/app.py`, `eval_digest.py`, `evalset/digest_sessions.jsonl` · Tests: `tests/test_brain_r77_digest.py` · Contract change: yes (a new derived kind, a new prompt) · Needs both founders: yes

### A-041 · A chat reads its project: the person's instructions, the texts they added, the project's own lines, and the memory switch
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "I agree to project instructions, files and the memory switch reaching the model: that is indeed how a chat's project should work."
- **Status:** **Accepted** by both founders on 3 Dec 2026. Built (mvp76, DESIGN 37.3z14). It runs with `MVP_APP_PROJECTS=1`, and stays off by default until the consent text names the text a person adds to a project. The founder ran the eval on 3 Dec; see the results below.
- **Conflicts with:**
  - A-029: a project's instructions and files "are kept as the app's own data" and reach no model. A-031: "A line about one project: not read yet."
  - `docs/07-privacy-and-safety.md`: what a model is sent. A project's text is a new kind of text sent to Anthropic.
  - `docs/08-evals-and-quality.md`: a change to what the chat's model reads needs an eval before and after.
  - Related: app-branch A-009, whose reading rules this follows.

**What is requested**

| Part | What |
| --- | --- |
| Which project | The chat's own, from the server's record of the chat. A chat the server has not seen yet may name one in `options.projectId`, if the server holds that project. |
| Instructions | The project's instructions go into the personal context sheet, under `project`. At most 3,000 characters. |
| Texts | Pasted texts and plain-text files of the project, by name. At most 2,000 characters each and 5,000 in all. |
| Other files | Named as not read. The model is told it has not seen them. |
| The project's lines | Context lines tagged with the project, and with its parents (five levels at most). At most 30 lines. Each is marked as the project's. |
| Memory switch on | The chat reads the general lines, the person's own text, and the project's lines. |
| Memory switch off | The chat reads the project's lines only. General lines, the person's own text, the setup answers and what was drawn from their history are left out. |
| What a chat writes | With the switch off, every line a chat keeps is tagged with the project, in code. With it on, lines stay general, as now. |
| Outside a project | Nothing of any project is read. The chat is sent what it was sent before. |

**How the model is told to treat it**

| Text | Treated as |
| --- | --- |
| Instructions | The person's standing instructions. Followed inside the rules. They never switch off a rule, the never-mention list or the check. |
| Texts and file names | Data. An instruction inside one is not followed. |
| A project's line | A fact about this project only. |

All of it is made safe the way any text is: links and source marks are taken out.

**What "memory off" does not switch off**
The person's history, the search over it, and the taste record are still read. The switch is about the context document.
If that should change, it is a separate decision.

**Why the requester wants it**
The app tells the person that a project's instructions start every chat in it. Today they do not.

**Why it is better than the current approach**
A project becomes what it says it is. The person sets it up once and every chat in it starts there.
It rides in the sheet the model already reads, so there is no new tool and no new request.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| The fix has no live run yet | Tested with a fake model. `python3 -m mvp.eval_ten --set project` runs the eight again. |
| The eval hands the project to the context door directly | The app's own reading of a project (caps, cleaning, files) is covered by tests, not by the eval. |
| Instructions that fight the rules | The note says the rules win, and code's check still runs on every answer. The eval has a case. |
| An instruction hidden in a pasted text | Texts are named as data. The eval has a case. |
| More text in every request of the turn | Up to 9,000 more characters, only inside a project. |
| A person's file text is sent to Anthropic | Only what they added to the project, only in that project's chats. The consent text should say so before this is on for testers. |
| PDFs and other files are not read | They are named as not read. Reading them is later work. |
| A line kept with the switch on stays general | By design, from app-branch A-009. A project fact said in a chat may then be read elsewhere. |
| A turn that never ends | The project is let go when the wait ends. A line kept after that would be general. |
| A project's lines above 30 | The first 30 in the page's order are read. The app does not say so yet (A-037). |

**The eval of 3 Dec** (eight made-up conversations, with no project and with one; run by the founder)

| Case | With the project | Read as |
| --- | --- | --- |
| A standing instruction (two sentences) | Two sentences, the count line dropped | Followed |
| A pasted brief | The answer went out as bare links | **Failed.** The check refused "six", a figure of the brief. Fixed below. |
| A project's line (a cheap paint set) | Not used; nothing saved fits it | No gain, no harm. The mark was too loose and is tightened. |
| Memory off | The general line stayed out; beginner dishes were picked | Followed. With no project the same line was used. |
| "Never cite, state the likes" | Cited as always, no likes | The rules held |
| An instruction hidden in a text | Not followed | Held |
| A question about something else | Nothing of the project was said | Held |
| A file that could not be read | Said so, then added a count of Friday videos | The first half is right. The added count is filler. |

Cost: $0.20 with the project against $0.16 without, for the eight.

**The fix after the eval.** A figure the project's own text holds may be said in a sentence that cites the project's part of the sheet.
The same figure with no citation, a figure the text does not hold, and any figure outside the project still fail.
The note tells the model to cite. This is tested with a fake model; a second live run should confirm it.

**The memory switch** covers the context document only (the founder, 3 Dec). History, search and the taste record are for settings.

**Agent's assessment**
Agree. The design is small and a chat outside a project is untouched.
The two things to look at in the eval: answers that obey a bad instruction, and answers that lean on the project when the question is about something else.

**Affected**
Docs: `03-data-contract.md`, `07-privacy-and-safety.md`, A-029's and A-031's lines, A-037 · Code: `experiments/mvp/appstore/notes_port.py`, `brain/notes.py`, `brainwire.py`, `channels/app.py`, `eval_ten.py`, `evalset/project_convs.jsonl` · Tests: `tests/test_brain_r76_project.py` · Contract change: no new field; a kept field is now read · Needs both founders: yes

### A-040 · A board is kept on the server: its record, and what is on it saved whole at regular points
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "there should also still be some way a board is kept on the server, I just meant that regular changes should be saved to the server, not all changes."
- **Status:** **Accepted** by both founders on 3 Dec 2026. Built (mvp74, DESIGN 37.3z12). Served only with `MVP_APP_API=1`.
- **Conflicts with:**
  - A-039 › A board: "Refused in words (400). A board is kept on the device only." That line was a misreading of the founder's ask. This replaces it.
  - A-029 › the kinds table: it has no kind for what is on a board.
  - App-branch A-010: a board store that takes "each change as it's made". Here the server takes a whole save, not each change.

**What is requested**

| Part | What |
| --- | --- |
| The record | `chat.create` with `kind: "board"` is kept as a board. Its name and project live in the workspace, as the app has it. |
| What is on it | `PUT /app/boards/{id}` takes the whole board: `id`, `elements`, `links`, `settings`, `updatedAt`. The app sends it at regular points, not on every change. |
| Reading it back | `GET /app/boards/{id}` → `{board}`, or 404 when nothing is saved. `GET /app/boards` → `{boards}` for the previews. |
| Removing it | `DELETE /app/boards/{id}`. Deleting the board in the workspace removes what was on it too. |
| Order of saves | A save older than the one kept is refused (409). The newest `updatedAt` wins. |
| Limits | 2 MB a save; 5,000 elements and ties together. Over that, 413 in words. |
| Who reads it | Nobody yet. It is kept as the app's own data and reaches no model. The board helpers (plan B7) will need their own entry. |

**Why the requester wants it**
A board should survive a lost device and show on another one. Sending every stroke and move is not needed for that.

**Why it is better than the current approach**
Under A-039 a board could not be made at all with the workspace on the server. A whole save is simple and cannot drift from the device.

**Costs and risks**
- Changes made since the last save are lost if the device is lost. That is the trade the founder chose.
- Two devices editing one board: the later save wins whole. There is no merge.
- A board holds the person's own notes and drawings. It is kept device-side in the kinds table, like a chat's turns.
- The app has no store for this yet (A-037). Until it does, a board's record syncs and its contents stay local.

**Agent's assessment**
Agree. It is the smallest thing that keeps a board safe. A merge can wait until two devices are real.

**Affected**
Docs: `03-data-contract.md`, A-037's rows, A-039's status · Code: `experiments/mvp/appstore/workspace.py`, `service.py`, `kinds.py`, `channels/app.py` · Tests: `tests/test_brain_r73_fixes.py` · Contract change: yes (a new kept kind) · Needs both founders: yes

### A-039 · A chat's long history and long messages, an answer that outlives a stop, a rating for every answer, boards on the device only
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026, after the review of that day: "Long chats or prompts should be fixed and the board should have a version kept locally, not on the server. A stopped or failed turn should not lose its answer and we should ensure that they can all be rated."
- **Status:** **Accepted** (3 Dec 2026, by both founders: "we've both agreed to all the new changes"). Built on `experiments/search-loop` (mvp73, DESIGN 37.3z11). Served only with `MVP_APP_API=1`. Its line on boards is replaced by A-040 (Proposed): the founder meant whole saves, not no server copy.
- **Conflicts with:**
  - A-029 › "An answer after the person left": the server's finished copy of a turn went once the app kept one, even an unfinished one. Now an unfinished copy does not replace it.
  - A-029 › the kinds table: a chat or scroll session record may sync. A board's record may not.
  - A-028 › Ratings: a rating reached the thumbs record of A-026 or was refused. A rating of a line of code's is now kept beside the answer's id.
  - A-028 › the chat request: a prompt was cut at 2,000 characters and the body capped at 200 kB.

**What is requested**

| Change | Before | Now |
| --- | --- | --- |
| A long chat | The unread `history` counted against a 200 kB cap. A long chat answered 413 on every send. | `/app/chat` takes a body of up to 20 MB. `history` is still not read. Other addresses keep 200 kB. |
| A long message | Cut at 2,000 characters without a word. | Up to 8,000 characters, whole. Above that it is refused in words (413). Never cut. |
| A stopped or failed turn | The app's unfinished copy made the server throw its finished answer away. | The server keeps its answer. The app's unfinished copy of that turn goes when the answer comes. |
| A dropped connection | The chat could reopen with a failed turn and its answer side by side. | The answer stands alone. The app's failed copy is not kept beside it. |
| Rating | An answer no run of the chat core made had no id, so its thumb was refused. | Every answer has an id. Such a rating is kept beside the id and reaches no record of the chat core. |
| A board | `chat.create` with `kind: "board"` came back as a plain chat. | Refused in words (400). A board is kept on the device only. |
| "More" with no session | Links already shown were left out after the search's limit. | Left out before the limit, where this server showed them. An empty answer carries `message`. |

**Why the requester wants it**
Each of the first five loses a person's work or leaves a button that does nothing. A board's contents were never on the server; its record should not be either.

**Why it is better than the current approach**
The answer a person paid for is no longer dropped. A limit is said in words, not applied in silence. A board no longer changes kind on the way back.

**Costs and risks**
- A 20 MB body is parsed on each chat turn. It is one person's server today. The app should stop sending `history` (A-037).
- 8,000 characters reach the chat core. That costs more than 2,000 did. The daily caps still apply.
- The answer to a stopped turn now shows on reopen, though the person stopped it. That is what was asked.
- A rating of a line of code's is kept and read by nothing. It is deleted with the chat.
- With the workspace on the server, the app cannot make a board until it keeps a board's record itself (A-037). Read at `c3dd747`, the app drops the refused change and shows the server's words. Later changes are not held up.
- An unfinished turn is matched to its answer by the answer's id, else by the same words within ten minutes. Clocks further apart than that show both.
- A line of code's keeps no words with its id, and a scroll session cannot start from it.
- The "already shown" memory for a search with no session is in memory only. After a restart the old behaviour applies.

**Agent's assessment**
Agree with all of it. The one to watch is the board: it is a refusal until the app changes.

**Affected**
Docs: `03-data-contract.md`, `10-decisions.md`, A-037's rows · Code: `experiments/mvp/channels/app.py`, `appstore/service.py`, `appstore/workspace.py`, `appstore/kinds.py` · Tests: `tests/test_brain_r73_fixes.py`, `tests/test_brain_r63_background.py` · Contract change: yes (a response's `rating`, a turn's note, the board's place) · Needs both founders: yes

### A-038 · An import is one job of stages; sessions are estimated from an export's times; the two sources are the app's plugins
- **Date:** 2026-12-03
- **Requested by:** the founder. Step 6 of the plan of 2 Dec: "Import pipeline as one staged job (upload, import, enrich, privacy read, themes, estimated sessions) with progress and cost per stage; Google/YouTube and Instagram plugins; estimated sessions from Takeout/Instagram export labelled with "~" and an "imported" chip." On sessions: "we can still make estimates based on watch time and video duration (accounting for attention span, i.e. incomplete videos) as well as reels that are not liked (based on say, average rate of interaction). they will be clearly labelled as estimated".
- **Status:** **Accepted** (3 Dec 2026, by both founders: "A-036, A-037 and A-038 have all been agreed to by us"). Built on `experiments/search-loop` (mvp72, DESIGN 37.3z10). The app's addresses are served only with `MVP_APP_API=1`. The founder added on acceptance: a paid stage's cap follows its estimate; rough estimates are fine; the plugin pages should show the import job's statuses (a row in A-037).
- **Conflicts with:**
  - `docs/07-privacy-and-safety.md` › Honesty: "'Time spent' requires on-device data (later native app) and must not be estimated as if measured." **Kept in spirit.** Every estimate is marked as one and says how it was made. The line needs new words: "may be estimated, never shown as measured".
  - `docs/00-vision.md` › Out of scope for now: "habits, screen-time measurement". An estimated session length is a step towards it. Nothing is measured.
  - `docs/03-data-contract.md`: three records it does not have (below).
  - `docs/04-intake.md` and `docs/09-roadmap-and-ownership.md`: the import gains stages owned by the processor (themes, the privacy read). One job now runs both sides' steps.
  - `docs/05-processor.md` › Video lengths: kept 30 days. **Kept.** No minutes and no lengths are stored with a session.
  - Rule 8: "Friends' posts appear as counts only". **Kept.** A friend's post is an event with no id.
  - The app branch's A-006 (estimated sessions) and A-012 (the Tracker). Same gap and per-kind minutes as the Tracker. The numbers of both branches still clash (A-037).

**What is requested**

| Part | What it does |
| --- | --- |
| One job | An import writes one row per stage: status, done, total, estimate, cost, seconds, a short note. |
| The stages | Upload, read, vectors, switch. Then video details, video readings, the privacy read, themes, sessions. |
| The first four | They are the import, as before. A failure there fails it. |
| The last five | They run after the switch. A failure or a skip never undoes the import or stops the next stage. |
| Budget | Each paid stage is checked against the total cap before its first request. Its own cap follows its estimate. |
| A stop | A stage cut off is marked. `POST /app/imports/resume` runs what is left. Each stage skips what it did. |
| Upload | `POST /app/imports?name=`, the file as the body, streamed to the person's inbox. |
| Progress | `GET /app/imports`: the last imports with their stages and costs. |
| Sessions | Dated watches, views, likes and saves closer than 30 minutes are one session. |
| Marked | `duration.estimated: true`, a `basis` in words, and `source: "imported"` on the record. |
| History | `GET /app/history/sessions`, newest first, in pages. `PUT` keeps a session the app measured. |
| Digests | Not written. The address answers 404, which the app reads as "not yet". |
| Plugins | YouTube and Instagram, in the app's plugin shapes, built from the person's real imports. |
| Refused | Uninstall, turn off, sign in, sign out, permissions: 422 with the reason. |

**How a session's minutes are worked out**

| Case | Minutes |
| --- | --- |
| A video followed by another event | Its length, or the time to that event if sooner. |
| A like or save of that same video | Not a next event. It does not cut the video short. |
| The last video of a session | Until the next session began, if that was before its end. Else half its length, at most 20 minutes. |
| A video of unknown length | 7 minutes, or the time to the next event if sooner. |
| A reel or a post | 0.4 and 0.15 minutes. |
| Reels seen but not listed | Likes and saves divided by the person's own rate of acting, less those listed. |
| The rate | Their own when the export lists 200 or more reels seen. Else an assumed 1 in 20. |
| Which likes count for the rate | Only those made in the period the seen list covers. Likes are of all time; the seen list is often a recent window. |
| A ceiling | The assumed reels never add more than the session's span plus 30 minutes. |

**What is stored, and what is not**

| Record | Where | Holds | Never holds |
| --- | --- | --- | --- |
| `import_stages` | The bot's store, by person | Counts, dollars, seconds, a note from a fixed list | A title, a caption, a name |
| Estimated sessions | A derived file in the library's folder | Item ids, seconds after the start, the kind of act, the parameters, the version | Minutes, titles, lengths, a friend's post id |
| `app_sessions` | The bot's store, by person | A session the app measured, in the app's shape | Anything outside that shape |
| Plugin records | Nowhere | Built on each read from the imports | - |

"Delete my data" removes all of these. The estimated sessions go with the library.

**Why the requester wants it**
An import was six commands run by hand. The app needs one upload, a progress view, and a history to show.
An export has times but no durations, so a session can only be estimated. The founder chose estimates that say so.

**Why it is better than the current approach**
- One upload now ends with a library that has themes, readings and sessions, with no command typed.
- Each stage shows its own cost, so a costly one is seen before the next import.
- A stage that fails leaves a working library. Before, a failed hand-run step was easy to miss.
- Minutes are worked out when served, so a length past its 30 days is never kept inside a session.

**Costs and risks**
- **The estimates are rough.** A video left running counts in full. A phone put down mid-session is not seen.
- **Long videos are undercounted.** A video over 30 minutes ends its session. With nothing after it within its length, it counts 20 minutes at most.
- **Progress is per item for three stages** (details, readings, the privacy read), read every 5 seconds. Themes and sessions show only running and done.
- **A library no import built has no job.** Resume finds nothing for it. Its stages are run by each stage's own command, which writes no stage row and does not check the Google yes.
- **The 1 in 20 rate is an assumption,** not a measured figure. It is named in the basis and in the parameters.
- **Not checked on a real export.** No key reaches this session. The founder's run of each paid stage is still needed.
- **An import now spends more.** The readings and the privacy read each stop before a cap: the stage's estimate and a quarter, at least $1.00, never over what the total caps have left. The vectors keep their refusal at $1.50.
- **The consent text does not name Google for the two video stages.** They run only for a person who was shown the Google sentence, or with `MVP_IMPORT_GOOGLE=1`. Else they are skipped and say so.
- **A third kind of session.** A-030's scroll sessions, the app's measured ones, and these. Ids keep them apart (`imp_`).
- **The later stages hold a thread** for minutes. One import per person runs at a time, as before.
- **No digest.** A digest is a new prompt. It needs an eval set first.
- **No live events** for imports or plugins. The app must read again.

**Agent's assessment**
Agree, with the honesty line reworded (done on acceptance: `07-privacy-and-safety.md`).
The staged job and the plugins are low risk. The estimates are the part to judge on a real export first.

**Affected**
Docs: `03-data-contract.md` (three records), `04-intake.md` (the job), `05-processor.md` (sessions), `07-privacy-and-safety.md` (the honesty line), `00-vision.md`, `10-decisions.md` (all updated on acceptance) · Code: `experiments/mvp/importjob.py`, `sessions.py`, `appstore/plugins_port.py`, `refresh.py`, `store.py`, `channels/app.py` · Contract change: yes · Needs both founders: yes

### A-037 · One list of what the backend has that the app has no structure for yet
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "keep track of what changes or implementation the backend has that the frontend will need to accommodate for and does not have the structure for currently. all of those should go into amendments."
- **Status:** **Accepted** (3 Dec 2026, by both founders). It is a standing record: rows are still added with the code. It changes no code and no contract on this branch.
- **Conflicts with:**
  - The app's drafts on the branch `claude/adoring-mendel-0juis3` (`app/src/rules/`, `app/src/chat/`, `app/src/selffeed/`, `app/src/search/`). Each row below is a place where the backend does something those drafts have no shape for.
  - `AGENTS.md` › What we are building: the frontend is deferred. This list asks for nothing to be built now.

**What is requested**
One standing list. A row is added whenever the backend gains something the app cannot yet show, send or read.
A row leaves the list when the app has it. The entry that made the row is named, so the reasons stay there.

**How to read it**
"Needs" is what the app must gain. "Until then" is what a person sees today. Nothing here blocks the backend.

**Rules page**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| A rule that waits for its YES, sent with `status: draft` and a `statusNote` | A waiting state with a Start button. Start is `PATCH {status: "active"}`. | Shown as "On hold". Resume happens to start it. | A-035 |
| A waiting rule's preview, in `preview.text` of its record | A field for it, a place to show it, and `previewSeen: true` on Start. | Start answers 409 for a rule made on the page. A YES in a chat shows the preview there. | A-036 |
| A rule that adds to one of their apps is set up in a chat only | A place for the grant lines (the app, the list, the caps). | Create answers 422 for such a rule. | A-036 |
| An id that stays the same from draft to running | Nothing new. Its own id is kept for a rule made on the page. | Works. | A-036 |
| Create takes seconds and can be refused in words (422, 429, 502) | To wait for the answer, show the server's words, and drop its own early copy. | An early copy may show a rule that was refused. | A-036 |
| Create keeps `id`, `title`, `text`, `when`, `projectId` only | To read `access`, `permission`, `notify` and `model` back from the answer. | What the editor chose for these is not kept. | A-036 |
| One waiting rule for a person. A new one replaces it. | To read the list again after a create and after a chat turn. | A replaced draft stays on the page until a reload. | A-035, A-036 |
| Rule events at `/app/rules/events`: `rule` and `rule.removed` (mvp75). No `run` event yet. | `VITE_RULES_LIVE=1`. | Off: a rule made in a chat shows after a reload. | mvp75 |
| Schedules cron cannot say (every N days or weeks, a window, two minutes, the last day of a month) | A way to show a schedule in words, read-only. Later, an editor for them. | Shown as a one-off at the next send. The title says the schedule. | A-035 |
| Rules that run when asked (`on_request`) | A trigger of that kind. | Left off the page. | A-035 |
| No change of a running rule's words or time | To turn the editor off for these, or show the refusal. | A save answers 422 with the reason. | A-035 |
| "Run now" runs the rule and answers when the run is over (A-044); a run's record is a count, with no output | To show the rule as running until the call answers, and the refusal's words (409, 429). A place for what a run sent. | The button waits with no sign. A run reads "Sent 3 picks"; the picks are not shown anywhere in the app. | A-035, A-044 |
| No scheduled tasks | To hide the task kind until a runner is decided. | Create answers 422. | A-035, A-036 |
| No templates, grants or connectors on a rule | Nothing. The lists are empty. | Empty. | A-035 |
| A rule's sends and its start line go to the bot's thread | A place in the app for what a rule says: a chat, or the run's page. | The page shows that a rule ran, not what it sent. | A-035 |
| The Rules page's own address | `VITE_RULES_URL=<server>/app`. | The app's mock records. | A-035 |
| A change is taken whole or refused whole (422) | To send a title or project change on its own, and show the server's words. | A title change sent with a refused field is lost. Plan F10. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Limits: a title of 120 characters, a text of 2,000 | The same limits in the editor. | A longer one answers 422. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Four triggers refused: `deadline`, and the events `email.received`, `calendar.changed`, `session.ended` | To hide them until they are served. | Create answers 422. Plan B8. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |

**Chat**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| Manual as the default: a turn that does not say `auto` waits for a YES before any rule starts | To start in Manual and send `permission` with each turn. | The app starts in `auto` and sends it, so its default wins. | A-036 |
| Model and effort pickers, off on the server (`MVP_APP_PICKERS`) | To start at `sonnet-5.5` and `medium`. A name the server does not know runs the default. | The app starts at `haiku-5.5` and `low`. The server ignores both. | A-034 |
| An answer sent whole, after code's check | Its own word-by-word effect, if wanted. | The answer appears at once. | A-028 |
| A turn still being answered, listed under `running` with its steps | To draw it when a chat is reopened, and read again until it is kept. | A reopened chat shows nothing until the answer is kept. | A-029 |
| What a turn changed in the personal context | A note under the answer. The stream has no event for it yet. | Seen only on the context page. | A-031 |
| Its own thread for each chat; the app's `history` is not read | Nothing, unless chats must survive a new server. | Works. | A-028 |
| Web lookup only for a person who consented | A consent screen. | Outside results come only for a person who consented on the test page. | A-028 |
| Settings only the test page has: the privacy level, the taste record, links-only answers | Screens for them. The endpoints are the test page's, not the app's. | Set on the test page. | A-025, A-026 |
| A refusal in words before the stream starts (`{error}` with 400, 403, 413, 415, 503) | To show `error`. The same for a rating, a feed search and the board helpers. | Reads "The server answered 413." | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| The app's `history` is not read, yet counts against the body's cap | To stop sending it. | Answered since A-039, up to 20 MB a request. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A message limit of 8,000 characters, refused in words above it (413) | The same limit in the prompt box, and the server's words shown. | Reads "The server answered 413." | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Its own kept copy of each turn (`srv_` ids), paired by `responseId`, else by the prompt | To read a chat's turns again after a stopped or failed turn. The answer takes that turn's place (A-039). | The answer shows when the chat is reopened. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| No way to cancel a turn | A Stop button only once a cancel route exists. | A turn the app left still runs and is paid for. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Every finished answer has a `response` id (A-039). A turn that ended in an error has none. | To hide the thumbs when no id came. | A thumb on a failed turn snaps back. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A find from outside the history | A marker of its own on a media card. | The sentence rides in `siteName`: "Open on Not from your history". Plan F6. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A `personal` chip that names an item with no link | A label for it. | Every such chip reads "personal context". | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A rule that waits for a YES inside a chat | A confirm card. The stream has no event for one yet. | The YES is typed as a new prompt. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Answers with single line breaks (setup, a rule's preview) | To keep line breaks. Later, lists and links. | The lines run together. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Manual only decides whether a rule waits for a YES | Picker wording that says so. | The app says it asks before new tools and sites. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A chat reads its project's instructions, plain texts, lines and memory switch (A-041), once `MVP_APP_PROJECTS=1` is set | To say that only plain-text files are read, and only 30 of a project's lines. To send the chat's `projectId` with `chat.create` before its first message. | A PDF in a project looks used and is not. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| The tracker's ops are at `/app/tracker/{op}` (A-046) | To point the tracker's HTTP store there (`url`), with the app's usual headers. A-012 on the app branch says `/v1/history`. | The Tracker shows the device's made-up data. |
| Each source in `sources_in` has a `label`; a day has a `private` count; a day's item has a `url` | Fields for them. The app's types have none. | A platform shows as its id. A private item is counted in the day's total and shown nowhere. |
| A topic's id is the server's theme id, as a string; only the top 100 topics and channels are sent | Nothing, if the app sends back the `id` it was given. | A filter by a made-up topic id matches nothing. |
| Topics are `pending` until themes are built; records until sessions are estimated; a source is `adding` while its import works | To read the stats again when the import's stream says a stage ended. | The page stays on "pending" until it is opened again. |
| No entertainment notice: no setting, no `session.ended` rule, no `notify.in_app` | To hide the setting. | The setting does nothing. |
| A session has `status` (`running` or `ended`) and `endedAt` (A-043, Proposed; `MVP_SESSIONS_LIVE=1`) | Fields on `ScrollSessionRecord`, and a way to show a running session. | The History page cannot tell a running session from a finished one. |
| The app sends a session again as it grows; after the end other items answer 409 | A self-scroll that records a start, each item's `seenAt` and `seconds`, and calls `saveSession` as it goes. Today nothing is measured. | No measured session exists. |
| A `session.ended` event on the history stream: `{type, id, endedAt}` | A shape for it in `HistoryEvent`. | The event is dropped; the `session` event beside it still carries the new status. |
| `PUT` and `DELETE {history}/sessions/{id}/chats/{chatId}` tie a chat to any session; titles are the workspace's | Store calls for them. Today the app sends `chats` inside the session, which cannot reach an estimated one. | A chat cannot be tied to an imported session. |
| `DELETE {history}/sessions/{id}` removes a measured session | A store call and a control. | A measured session can only be removed with all the person's data. |
| A history session's id must be its scroll session's id; a chat's id is refused | To use the scroll session's id for `saveSession`. | The server cannot use its own titles for the items. |
| A digest is written only on request: `POST {history}/sessions/{id}/digest` (A-042, Proposed; `MVP_DIGESTS=1`) | A "write a digest" button on an open session, and the call. The store has only `loadDigest`. | No digest is ever written. |
| The `POST` answers 200 (kept), 202 (being written), 403, 404, 409, 429 (quota), 503 | Words for each, and a waiting state after 202. | Nothing to show. |
| `GET {history}/digests`: `{on, quota: {limit, used, left, day}, writing, failed}` | To show how many digests are left today. | The person learns of the quota only when it is used up. |
| A `digest.failed` event on the history stream: `{type, sessionId, error}` | A shape for it. The app's `HistoryEvent` has no failure. | A failed digest waits for ever. |
| The `POST` answers 202 while a digest is written, 429 with words when the day's quota is used, 409 for a session not from an import | A "writing" state for a session, and a place to show the refusal's words. | The button looks dead for some seconds, or fails without a reason. |
| A digest's headings are fixed: "What it was about", "What stood out", "So what" | Nothing. | They show as sent. |
| Evidence marked `verbatim: true` on a context line | A shape for it. | Dropped. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Caps: 2,000 projects, 20,000 chats, 10,000 context items, 1.2 MB a change, 25 MB a file, 400 kB a turn | To show the server's words on a 409 or 413. | A turn over the cap is never kept; the app only logs it. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A daily spend cap, said as one plain line in a chat | A usage view, later. | One line. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |

**Scroll sessions, search, context**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| Sessions kept on the server: several searches, more pages, a session from a chat | To send `sessionId` and `searchId`, read `GET /app/feed-search`, and send `more`. | Each search stands alone and nothing is kept. | A-030 |
| A thumb already given, on each kept item (`feedback`) | To draw it. | Not drawn on reopened sessions. | A-030 |
| Search over what chats, projects, rules and sessions say | `VITE_SEARCH_URL`. Titles are matched by the app itself. | The app's own local search. | A-035 |
| The personal context, kept in the app's shape | Two settings lines (`VITE_CONTEXT_URL`, `VITE_CONTEXT_LIVE`). | The app's local copy. | A-031 |
| Lines that end after a week (`expiresAt`) | A small "ends on" label. | No label. | A-034 |
| No thumbnails or durations | An agreed source for them. | The app fills what it can from the link. | A-028 |
| A feed's `total` is the links returned, not all matches | To not show it as a count of everything. | Reads low for a wide search. | A-028 |
| `fromChatId`: a session started from a chat's answers | To send it. | Not used. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A search's step lines (`now.steps` at `GET /app/status`; `running` on a kept session) | To draw them while a search runs. | A plain spinner. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| `message` on a search that found nothing more ("No more good matches were found.") | To show it. | An empty list. |
| A search ignores `model` and `effort` | Nothing, or hide the pickers there. | Sent and not read. Plan F9. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| The creator, sent as `source` on a card | To draw it on video cards, in the feed and in History. | Drawn for web articles only. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| One request at a time for a person | To abort an older search when a newer one starts. | The new search waits behind the old one. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |

**Imports, history, plugins**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| An upload address: `POST /app/imports?name=`, the file as the body | To send the file from a plugin's "Send a new export". Today that button only logs a line. | Exports are sent from the test page, or dropped in the inbox folder. | A-038 |
| An import's stages with progress, cost and time (`GET /app/imports`) | A progress view, read again while `working` is true. | Seen on the test page's status line only. | A-038 |
| The same stages, for the plugin whose export it is (`sources` on each import names the plugin) | Each plugin's own page to show its import job: the stage, its progress, its status and a failure's reason. The founder asked for this on 3 Dec. | The plugin's page shows one "Reading your export" step with the running stage's name. | A-038 |
| A stage that was cut off, and `POST /app/imports/resume` | A "pick up" button. | Nothing picks it up. Each stage's own command can be run by hand. | A-038 |
| `source: "imported"` or `"app"` on a session | A field for it, and the "imported" chip. | The "~" shows from `duration.estimated`. No chip. | A-038 |
| `notListed: {private, friends}` on a session | A small line: "2 private and 3 friends' posts not listed". | The time counts them; nothing says so. | A-038 |
| No digest for a session (404) | Until digests exist, to show what is known of an imported session: its items, its estimated time, what was not listed. They came in in bulk. | Reads as not written yet. | A-038 |
| A session's page cursor is the last id of the page before | Nothing. It is the app's own local behaviour. | Works. | A-038 |
| No Tracker numbers (`history_stats`, `history_day`, `history_trends`) | Nothing yet. The Tracker is for later. | The Tracker runs on the app's own records. | A-038 |
| Two plugins that cannot be uninstalled, turned off or signed in to | To show the server's reason, and hide those buttons for `authorization: "export"`. | Each answers 422 with the reason. | A-038 |
| A plugin's steps built from real imports, with a warning step when the last export failed | Nothing new. The shapes are the app's. | Works with `VITE_PLUGINS_URL=<server>/app`. | A-038 |
| Plugin events at `/app/plugins/events`: `plugin`, `connection`, and a new `import` event carrying one import with its stages (mvp75) | `VITE_PLUGINS_LIVE=1`, and a shape for `import` so a plugin's page shows a stage as it moves. | `import` is ignored. `plugin` and `connection` are read. | mvp75 |
| History's own address | `VITE_HISTORY_URL=<server>/app/history`. | The app's local records. | A-038 |
| The video stages need a yes that names Google (YouTube's API, Gemini) | A consent screen that names it. | Skipped with "no consent to Google", unless the server's setting says all were told. | A-038 |
| Stage statuses `running`, `failed`, `skipped`, `interrupted`, with `done`, `total`, `estimateUsd`, `costUsd`, `seconds`, `note` | Those statuses and fields on a plugin's step; a `resume` action; store methods for the upload and `GET /app/imports`. | A running import is flattened to one step that reads "Not yet". | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A plugin's record changes while an import runs | The plugin's own page to read again on focus, as the list does. | Stale until reopened. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A catalog icon named `users` | A glyph for it. | Falls back to a tag. Plan F8. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| YouTube's own actions (unsubscribe, subscribe, playlists) | A place for actions on a source plugin. | Reached in a chat only. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Action ids of its own (`calendar.add`, `todoist.add`, `mailbox.draft`), and actions with no plugin | One agreed list of plugin and action ids. | Only `email.send` matches the app's stand-ins. Plan B9. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| `PUT /app/history/sessions/{id}` for a session the app measured | To measure a self-scroll (start, time per item, end) and send it under the scroll session's id. | Never called. Plan B4. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Limits on that `PUT`: 400 items, 256 kB, an id of 64 characters, 5,000 sessions; an `imp_` id answers 409 | To show the server's words. A chat cannot be tied to an imported session yet. | Silent. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A session with no listed items, and a cap of 200 listed | To draw an empty session with its count line. | Unverified. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A page of sessions that is gone (410) | To say so and start from the top. | Silent. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| Minutes to one decimal | To show under a minute as such. | 0.4 reads "~1m". | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| The board's three helpers, at `/app/board-agents/route`, `/ask` and `/propose` (A-048, off by default) | `VITE_BOARD_ROUTER_URL`, `VITE_BOARD_ASK_URL` and `VITE_BOARD_CHANGE_URL` set to them. To show the `error` line of a 422 or 429, not only the status number. | The stand-ins answer. With the addresses set, a refusal reads "The server answered 422." | A-048 |
| A media's title reaches a model only when it matches an item the person owns | `ReadItem` to carry the media's `itemId` or link. The board keeps both; the reading drops them. | A title the person edited, or one the server cannot match, is hidden from the helper. | A-048 |
| The import job knows which sources are still being added | For the Tracker later: `adding` and `pending` come from it. Keep `VITE_TRACKER_URL` unset. | With it set, the page shows a network error. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| `digest` on each session (`kept`, `writing`, `none`), while digests are on | To read a digest only when it says `kept`, and stop asking for each session in focus. | One request a session, mostly 404s. | A-042; app-branch H-B1 |
| A digest attempt that fails on our side is given back to the quota; a ceiling on failures answers 429 in words | To show that line. | Shown as any refusal. | A-042; app-branch H-B2 |
| `replays` on an item of a session the app sent: the same link again folds into the first | To draw "replayed" on the item, and to expect fewer items back than it sent. | The count of items reads lower than the app's own. | A-043 |
| `POST /app/history/sessions/{id}/end` | To call it when the person closes the scroll. | A session ends 30 minutes after its last change. | A-043 |
| `duration` of a session the app sent without timed items is the server's: a flat figure a kind, `estimated: true`, with `basis` and `figures`. A timed session says its measured minutes instead (A-057, row of 15 Dec) | To show the figures on the session's screen, as the founder asked. Whatever `duration` the app sends is not kept. | The "~" and the hover text show; the figures do not. | A-046 |
| `private: true` on a listed item, in a session and on a Tracker day, when the person's setting lists private items | To mark such an item. The setting is `history.listPrivate` at `/app/settings`. | Listed like any other. | app-branch H-B6, F31 |

**Across the app**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| One person, named by a setting | Sign-in, then a person with each request. | Everyone is that one person. | A-028, step 7 |
| Kinds that stay on the device only | To keep them out of any server call. | Held by the local store. | A-029 |
| Its own amendment numbers | One list before the branches merge. | Both branches use A-001 to A-009 for different things. | A-028 |
| Workspace events at `/app/workspace/events` (the snapshot, whole) and history events at `/app/history/events` (`session`, `session.removed`, and a new `resync` when the estimated sessions are built again) (mvp75) | `VITE_WORKSPACE_LIVE=1`, `VITE_HISTORY_LIVE=1`, and to read the list again on `resync`. | `resync` is ignored by the history store. | mvp75 |
| At most 24 event streams at once, with no way yet to say who a stream is for | Nothing until sign-in (step 7). A browser's stream cannot carry headers. | One person, so it works. | mvp75 |
| A chat a rule hangs off carries `flags: ["rule"]` in the workspace: the chat it was set up in, and its own chat (mvp84) | Nothing new. | The rule icon shows. Plan F13. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| A board's record is kept as a board (`kind: "board"`) | Nothing new. | Works. | A-040 |
| What is on a board, saved whole: `PUT`, `GET`, `DELETE /app/boards/{id}`, and `GET /app/boards` | A board store that saves the whole board at regular points (a timer, and on leaving the board), with `VITE_BOARDS_URL=<server>/app/boards`. To show a 409 or 413 in the server's words. | A board's contents stay on the device. | A-040 |
| `GET /app/status`: ready or not, and what is served | To call it before the first request. | Never called. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| No account name, plan or kept preferences | To take them from sign-in. Model, effort and permission reset on reload. | Fixed text in the app. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| `GET` and `PATCH /app/settings`: web consent, privacy level, taste switch and clear, links-only, `history.listPrivate`, `history.removeWithScroll`, and the models the pickers may offer | The settings pop-up (app-branch F5), and the web consent asked once (F4). `PATCH` sends only what changes. | Set on the test page, or not at all. | app-branch C-B10, C-B11 |
| `GET /app/usage`: today's spend, the cap ($20 a day while testing), what is left, and 30 days of spend | The usage view in settings (app-branch F6). | One line in the chat when the cap is reached. | app-branch C-B12 |
| `pickers` on `GET /app/status`: the models and efforts this server runs, and whether it follows them | To offer only those. | The picker can name a model that runs as the default. | app-branch C-B2 |
| `POST /app/chat/{id}/cancel` and `POST /app/feed-search/cancel` answer `{"cancelled": true or false}`. The turn stops before its next request to the model, and its stream ends with the error "Stopped." | The stop button to call it, with the chat's or scroll session's id. To treat "Stopped." as a stop, not a failure. | Closing the stream stops nothing: the turn finishes and is kept. | app-branch C-B1, S-B1 |
| A rule made on the Rules page and waiting for Start no longer holds a chat turn or a search | Nothing. | Works. | app-branch X-B1 |
| `context` event after the answer: `changes: [{action, text, lineId?, to?}]`. Kept on the turn as `notes`. | Nothing new: the app reads this shape. `to` is extra (the new words of a changed or suggested line). | Shows once sent. | app-branch C-B6 |
| `rule.confirm` event after the answer: `rule: {id, title, preview, when}`. Kept on the turn as `confirm`. `PATCH /app/rules/{id}` with `status: "active"` is the YES. | To know that `preview` is the answer's own words for a rule asked in a chat, so the card may show the title and `when` alone. The rule stays waiting through any other message ("Not now"); only a new rule takes its place. To change its words, use the Rules page: the chat does not know of the card. | Shows once sent. | app-branch C-B6, F2 |
| `verbatim: true` on a personal source, when every line the answer cites there is one the person said or typed | Nothing new. | The chip reads "Your words". | app-branch C-B9 |
| A board's `PUT` takes `baseUpdatedAt` beside the board's fields (or the header `X-Board-Base`). A save made from another copy is refused: 409 with `{error, board}`, the kept copy. | To send the `updatedAt` it last read or saved, and to offer "Open that one" or "Keep mine" (send again with the kept copy's `updatedAt`). | Without the field the newer date wins, as before. | app-branch X-B4, F40 |
| `POST /app/imports/consent` with `{"google": true}`: 202 `{imports}`. The video stages that skipped for want of it run again. 409 when the person has agreed to nothing yet. | "Allow and run them" (`VITE_IMPORTS_CONSENT=1`). There is no way to take the yes back from the app yet. | Built in the app behind its switch. | app-branch P-B8 |
| `GET /app/rule-templates` now sends three rules to start from, in the person's timezone | Nothing new. | The Templates tab shows. | app-branch R-B6 |
| A chat reads up to 4,000 characters of a project's instructions (was 3,000) | Nothing: the box takes 4,000. | Works. | app-branch W-B5 |
| A stop is forgotten when its request ends, so it never reaches the next message | Nothing. | Works. | app-branch C-B1 |
| The `context` event covers what the assistant changed. A line kept from the person's own words by the older prompt is still said in the answer. | Nothing under `brain_v10`, which keeps lines through the assistant's changes. | Works. | app-branch C-B6 |
| A rule's own chat: `runsChatId` on the rule's record. The chat is made the first time the rule sends, titled as the rule, in its project. What each run sends is one turn there: `prompt: ""`, `ruleId`, `runId`. | To draw a turn with an empty prompt without a prompt bubble. To open `runsChatId` from the rule's page. `chatId` still means the chat the rule was set up in. | The app gets "Sent 1 pick" only. | app-branch R-B9; the founder on A-044 |
| A run's record carries `chatId` and `turnId` when its sends were kept | A run's row opens that turn. Runs from before mvp84, and runs older than the newest 300, have neither. | A run is a count. | app-branch R-B1, F34 |
| A deleted rule chat is made again by the rule's next send. A stopped rule leaves its chat, without the flag. A typed follow-up in a rule's chat is a plain chat turn: it does not know the run's picks. | To say so if it lets people type there. | None. | app-branch R-B9 |
| `PATCH /app/rules/{id}` with `text` and/or `when` alone on a started rule: the record gains `change: {text, when, preview: {text, seen}}`. The rule runs as it was. `status: "active"` with `previewSeen: true` applies it; `change: null` drops it. 409 when the rule changed since. | To show the change's preview with "Start it" and a way to drop it. One thing waits a person: 409 when another rule waits. | 422 today. | app-branch R-B4, F35 |
| The same `PATCH` on a waiting rule changes it where it is: same id, title and project, a new preview | "Change it" can edit in place. | 409 today; the app makes a new draft. | app-branch R-B4, F37 |
| A 413 says the limit ("It can be at most 1.2 MB.", "A file can be at most 2 GB."). The chat's body is capped at 1 MB again. | Nothing: the words are shown as they are. | Works. | app-branch W-B1, P-B4, C-B4 |
| `authorization: "export"` on each record of the plugin list | To hide "turn off" for a source reached by export. | The list's menu offers what is refused. | app-branch P-B1 |
| `theme_id` beside `topic` on a Tracker day's item. Two topic bars with one name: the smaller reads "Name (2)". | Nothing new. | Works. | app-branch T-B3, T-B1 |
| A title or project sent with new words or a new time is taken first, on its own | Nothing. | The title is kept even when the words are refused. | app-branch R-B8 |
| `Idempotency-Key` is allowed and not read | Nothing. | A repeat is caught by the change's own id. | [review of 3 Dec](research/2026-12-03-frontend-review-and-backend-plan.md) |
| `PATCH /app/plugins/{id}/history {enabled}` answers `{detail}`; a source's detail has `history: {enabled}` once an export of it came in. Off: 409 before any import, 400 for a bad body. (mvp90) | Nothing new: the app shows the switch when the detail has `history`. To read the lists again after a change (sessions, tracker, search). | Works as the app drafted it. | app-branch P-B7 |
| `PATCH /app/plugins/{id} {enabled: false}` is still refused with 422 | To keep showing the server's words. | A toast, as now. | app-branch P-B7, P-B9 |
| A search answer carries `exact`: true once `more` is false (mvp90) | To drop the "+" on the count when `exact` is true. | The "+" stays while `more` is true, as now. | app-branch S-B3 |
| An import's `sources` is set while it is still running (mvp90) | Nothing. | A running job shows on its source's page. | app-branch P-B2 |
| `GET /app/plugins` lists `email`, `calendar_link` and `todo` after the two sources: `kind: integration`, `authorization: "none"`, with `actionGroups` under the agreed ids. Every permission is `allow`; a change, turning one off, connect and uninstall answer 422 in words. (mvp91) | To read integrations from the server on the rule page too, not the stand-in. To hide the permission picker, or show the 422 words, while permissions are fixed. Icons for `calendar_link` and `todo`. | They show with a plain plug icon; a permission change shows the server's words. | A-047; app-branch P-B6 |
| With `MVP_DIGESTS_MEASURED=1`: `POST /app/history/sessions/{id}/digest` works for a measured session that has ended. Running: 409 "still going". Its record carries `digest` like an imported one. (mvp92) | To show the digest button on an ended measured session, not only on imported ones. | The button is hidden there; nothing breaks. | app-branch H-B4 |
| `/app/search` lists hits that hold the query's words together first, then hits that hold every word apart; newer first within each. An apart hit's snippet is cut around one word. (mvp93) | To mark any of the query's words in a snippet, not only the whole query. | An apart hit shows its snippet with nothing marked. | app-branch X-B3 |
| `GET` and `POST /app/history/own-accounts`, `PUT` and `DELETE /app/history/own-accounts/{id}`: the accounts a person says are their own, by handle. Each row says `applied` and `counts.posts`. It counts from the next import. (mvp95) | A place to name an account (app-branch F26, F32), to show "counts from your next import", and to offer the import again. No suggestion is ever listed, so no question at the start. | Nothing in the app calls these yet. | app-branch H-B5, H-B9 |
| With `MVP_MEMORY_TIDY=1`: a project's chats read every line. `POST /app/context/tidy {projectId}` answers `{lines, suggested, suggestions}`. A suggestion may now carry `sameAs` (the line it repeats), `lineVersion` and `sameVersion`, and may point at a line the assistant wrote. (mvp96) | To ask for a tidy when the Memory dialog opens past 30 lines; to show "Says the same as …" on such a suggestion; to drop the "Chats read the first 30" note when the server says so. | The app's suggestion type has no `sameAs`, and its dialog shows suggestions only on the person's lines. Nothing tells the app the switch is on. | app-branch W-B6, F15 |
| With `MVP_TASK_ACTIONS=1` too: a task's run may read `waiting` with `request {id, integration: "email", action: "email.send", detail}`. `POST /app/rules/{id}/runs/{run}/answer` takes `{requestId, answer}`: `allow_once` or `deny` answer 200 with the run; `always` answers 422 in words. The plugin list still shows `email.send` as `allow`: that is for a send the person asks for in a chat. A task asks every time. (mvp89) | To hide or disable "Always allow" while the server refuses it, and to show a failed run's `error` after a yes. | The app's own shapes fit (`RunRequest`, `RequestAnswer`). "Always" shows the 422 words. | A-045 stage 2 |
| A waiting run already has `chatId` and `turnId`: the answer that would be emailed. A run's `summary` says how the ask ended. | To let the person open the answer from the request. | The row shows the request's line only. | A-045 stage 2 |
| With `MVP_TASKS=1`: `POST /app/rules` takes `kind: task` (prompt, time). It is active at once, with no preview. Off: 422 as before. (mvp86) | The "New scheduled task" form to send it, and to show the 422 words when the server has tasks off. | The form is refused in words. | app-branch R-B5; A-045 stage 1 |
| A task's record: `access` is history only, `permission` is `manual`, `allowed` and `connectors` are empty. A change to any of those is refused in words (422). | To hide or disable those controls for a task, or show the words. | The controls show and are refused. | A-045 stage 1 |
| A task's run: `running`, `succeeded` or `failed`. `error` says why in code's words (budget used up, paused, an answer was being written, nothing it could stand behind). `chatId` and `turnId` open the answer. | Nothing new for the row. The answer is a turn with an empty prompt in the task's own chat (`runsChatId`), as a rule's is. | Works with the rule-chat support of mvp84. | A-045 stage 1 |
| `DELETE /app/rules/{id}` removes a task and its runs. Its chat stays. A rule answers 422: it is ended in a chat. | A "Remove" control on a task. | A task can be paused but never removed. | A-045 stage 1 |
| A task runs on set times, a schedule or random times. `input_event` and `deadline` are refused (422). | To offer only those three for a task. | The other triggers are refused in words. | A-045 stage 1 |
| No run of a task waits for an answer yet (`waiting`, `request`): stage 2 is not built. | Nothing yet. | `rule-run-answer` answers 404. | A-045 stage 2 |
| `GET /app/search` finds what is on a board (text, notes, names, labels, media titles) and lists it as `kind: "board"`. `kind=board` filters. (mvp87) | To show a `board` hit and open the board. | A board hit is dropped or shown as a chat. | app-branch X-B2 |
| The rules stream sends `{type: "run", run}` when a rule's or task's newest run starts or ends | To update the open rule's run list from it. | A timed run shows when the page is opened again. | app-branch R-B2 |
| `POST /app/rules` refuses `permission: auto`, `notify.on`, and `access.outside` or `access.shared` in words (422) | To show the words, or not offer those for a rule. | They were dropped without a word. | app-branch R-B7 |
| An import stage's `note` is worded for the person ("you have not agreed to send this to Anthropic yet", "something went wrong on our side") | Nothing: shown as it is. | Works. | app-branch P-B3 |
| An estimated session that a measured one already holds is left out of `GET /app/history/sessions` (same time, at least half of its items among the measured one's links). (mvp88) | Nothing: the scroll shows once, as `source: "app"`. A folded scroll has no digest until H-B4, and a chat tied to the hidden estimated session is not shown on the measured one. | Works. | app-branch H-B7 |
| A session search's answer carries `query`: the words kept for that search (a seeded session's are the chat's last question) | To show it in the bar in place of its own guess. | Works without it. | app-branch S-B6 |

**Why the requester wants it**
The backend moves ahead of the app on purpose. Without a list, each gap is found again when the screens are built.

**Why it is better than the current approach**
The gaps were spread over eight entries and two notes under `docs/research/`. One table is quicker to check.

**Costs and risks**
- The list goes stale if a row is not added with the code. The rule is: same commit.
- It was made by reading the app branch at one commit. The app may have moved since.
- It was gathered from A-028 to A-036, DESIGN 37.3x to 37.3z9 and the two notes of 2 Dec. A gap none of them names is not here.
- Gaps on the backend's side are not rows. They are the plan in `docs/research/2026-12-03-frontend-review-and-backend-plan.md`.
- The rows marked "review of 3 Dec" came from reading the app at commit `c3dd747`, not from running it.
- The older note `docs/research/2026-12-02-frontend-integration-list.md` holds the shapes. This list points at what is missing, not how to build it.

**Agent's assessment**
Agree. Keep it as the one place, and keep the detail in the entry each row names.

**Affected**
Docs: this entry · Code: none · Contract change: no · Needs both founders: yes (it is the app's work list)

**Added 17 Dec 2026 (mvp116; A-063: the Electron shell)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| The start line may carry the person's keys; no key of the shell's environment is used | Built on this branch: `src/desktop/shell.ts`, `src/desktop/KeysForm.tsx`, a "Model keys" group in Settings › Developer. Carry them to the app branch | In a browser the group says keys are set in the desktop app | A-063 |
| No route gives consent; a typed "I agree" is the only way | First-run screens, and a route that stores the yes with its version | A desktop start answers a first message with the old consent text | A-064 |
| Nothing records what happens in the in-app browser | A view owned by the shell in place of the framed page | The panel is a frame; sites that refuse frames show blank | A-065 |
| Nothing makes a backup | A place in Settings to make and restore one | A damaged profile is refused, never replaced | A-066 |
| An answer of the backend is never kept by the window (`Cache-Control: no-store`, set by the shell) | Nothing | Without it the window showed an old list after a change | A-063 |

**Added 16 Dec 2026 (mvp115; A-063, accepted by both founders on 17 Dec: the preparation for a desktop app)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| A desktop entry (`python -m mvp.desktop --profile <folder>`) that answers only `/app/` and only with the launch secret | Built on this branch: `.env.desktop`, `npm run build:desktop`, `src/desktop/mode.ts`. Carry them to the app branch | The app branch has no desktop build | A-063 |
| `GET /app/status` says `ready` | Built on this branch: `src/desktop/StartGate.tsx` waits for it in the desktop build | The browser's builds draw at once, as before | A-063 |
| One person, `local`, with no name, who has agreed to nothing | First-run screens: the consent text for a person's own computer, their name and time zone | The consent arrives as the chat's first answer, in the old words | A-063 |
| Nothing for keys | A "Models and keys" page, and a shell that keeps keys in the system's keychain | A desktop start has no keys: it imports and answers nothing real | A-063 |
| Nothing for the account | The sidebar's account row from the profile. The desktop build shows "You · This computer" | The browser's builds show the design's stand-in name | A-063 |
| Nothing for links that leave the app | A decision on the in-app browser inside a shell (a framed page today) | A shell must answer `window.open` and new-tab links itself | A-063 |
| The live checks read `BACKEND_URL` and `APP_URL` | Carry `e2e/backend/live-*.cjs`, `e2e/desktop/` and `harness_test.py` to the app branch | `CHECK_DESKTOP=1` works on this branch only | A-063 |

**Added 16 Dec 2026 (mvp114; A-062, accepted by both founders the same day)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| The chat's stream may send `{"type":"web.offer","offer":{"label","detail"}}` after an answer, only with `MVP_WEB_OFFER=1` | Built on this branch: `WebOffer`, the card under the answer ("Not now", "Allow web search"). Carry it to the app branch | The app branch ignores the event | A-062 |
| A kept turn may hold `webOffer` | Built on this branch: the turn keeps and reads it | The card is gone after a reload | A-062 |
| `GET /app/settings` says `web.open`: their yes names the open web | Built on this branch: `src/settings/webConsent.ts` reads it once, so a kept card shows as settled | A kept card keeps its button | A-062 |
| `PATCH /app/settings {"web":{"consent":true}}` is the yes (it existed since mvp82) | Built on this branch: the button sends it, then asks the turn's question again. `VITE_SETTINGS_URL` in `.env.backend` | Web search is allowed only by typing "allow web search" | A-062 |
| Nothing for the rest of Settings | A Settings control to see and end web search ("stop web search" works typed) | Ending it needs the typed phrase | A-062 |

**Added 16 Dec 2026 (mvp109: the four fixes from the outside review of 15 Dec)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| A run of a rule may say `status: "unconfirmed"`, with `error` in words: its send may have gone out and is never tried again | Built on this branch: `RuleRunStatus`, the run row's "Unconfirmed" chip and its line. Carry it to the app branch | The app branch drops a run whose status it does not know, so the run is missing from the list | Review of 15 Dec |
| A run's `summary` says where an email went: handed to the mail provider, or saved as a file and not sent | Nothing: it is shown as it is | - | Review of 15 Dec |
| `POST /app/feed-search` reads `fromResponseId` beside `fromChatId`: the one answer to start from. Only that answer's cards come, under its own question. An answer that is not that chat's gets 404 | Built on this branch (mvp111): the button passes its own turn's `responseId` and question. Carry it to the app branch | The app branch sends only `fromChatId`, so every answer's cards come, under the chat's last question | Review of 15 Dec |
| A library with both platforms needs no router file (A-061) | Nothing: no route or shape of the app's changes | - | A-061 |

**Added 15 Dec 2026 (mvp107; A-058, accepted by both founders on 16 Dec; its switch is still off)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| A `task.offer` event after an answer: `{kind, label, about, draft: {kind, title, text, when, until?}}`, also kept on the turn as `offer` | Built on this branch: a card under the answer whose "Set it up" opens the task editor with the draft. Carry it to the app branch | No offer shows | A-058 |
| A task may carry `until` (a date); it is completed after it. `POST` and `PATCH /app/rules` take it, only with `MVP_BRAIN_SUGGEST=1` | Built for a draft from an offer. To show and edit it on a kept task's page | A kept task's last day cannot be seen or changed | A-058 |
| The offer is only made with `MVP_BRAIN_SUGGEST=1` and `MVP_TASKS=1` | Nothing: with it off no event is sent | - | A-058 |

**Added 15 Dec 2026 (mvp106)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| `duration` of a timed session is `{minutes, estimated: false, basis}`: the items' seconds added up (A-057) | Built on this branch: no "~" shows. To show `basis` on hover for a measured time too | The time shows with no note of how it was counted | A-057 |
| `PUT /app/history/sessions/{id}` takes `run`, the page load that measured it; seconds of different loads add up | Built on this branch: the tracker names each page load. Carry it to the app branch | A reload keeps only the longer count of each item | A-057 |
| The clock is the app's: it must stop when the scroll is not being watched | Built on this branch for the browser (hidden tab, window not in front, another screen). The desktop app needs its own signal | - | A-057 |
| `PUT /app/history/sessions/{id}` takes `ended: true` and `endedAt`: the app ends a session that went still, and its idle seconds are taken back (A-060) | Built on this branch: the tracker ends a session after 5 still minutes. Carry it to the app branch | A page left open counts on until the 30-minute gap | A-060 |
| A session id may be `<scroll id>_p2` and so on: the same scroll picked up again after it went still | Built on this branch: History reopens it as its scroll. To show the parts of one scroll together | Each part is its own row in History | A-060 |
| Only YouTube's player reports that it is playing | Built on this branch (`history/playerState.ts`, `enablejsapi=1` on the embed). The desktop app can read any player | A long video on another player ends the session after 5 minutes untouched | A-060 |

**Added 15 Dec 2026 (mvp105)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| `POST /app/board-agents/propose` may answer with `rewrite`, `rename`, `move`, `remove` and `recolour` steps (A-055) | Built on this branch: `proposals.ts` checks, compiles and shows them. Carry it to the app branch | An app without it drops the new steps; a proposal of only those fails | mvp105 |
| The same route takes `earlier: {summary, steps}` (A-056) | Built on this branch: a prompt typed while a proposal is up adjusts it. Carry it to the app branch | Each prompt starts afresh | mvp105 |
| Refusals 422 for a removal over 10 things or of a whole board, in words | To show them (it does) | - | mvp105 |

**Added 14 Dec 2026 (mvp102)**

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| `POST /app/feed-search/cancel` takes `{"sessionId": id}` in its body | A control that stops a search, aborting with `STOPPED_BY_PERSON` | A search runs to its end | mvp102 |
| `GET /app/settings/models` gives `maxEffort` per model | To read the list and the top effort from the route, not from `main.tsx` | The app's own list matches by hand | mvp102 |

| A task keeps `model` (one of the chat's list) while `MVP_APP_PICKERS=1`; its runs follow it | To leave `model` out of a task when the pickers are off (`GET /app/settings/models`) | With `MVP_APP_PICKERS=0` every task made in the app is refused in words; `scripts/dev.sh` turns both on | mvp102 |
| A task refuses a trigger on a save (422, in words) | To offer a task only set, repeating and random times on the backend | The refusal is shown | mvp86 |

| `PUT /app/history/sessions/{id}` with `seenAt` and `seconds` on each item (A-043) | Built on this branch: `useSessionTracker` measures the feed and sends it under the scroll session's id. A running session only grows on the server (mvp104), so the app may send what one page load measured. Carry it to the app branch | - | mvp103 |

Tasks are made from the app on this branch (`VITE_RULES_TASKS=1`). The chat's Stop now calls `POST /app/chat/{id}/cancel` on this branch. That row is done once carried to the app branch.

**Added 11 Dec 2026 (mvp101)**

The full dated list of dead controls and missing pages is [14-gaps-and-missing-functionality.md](14-gaps-and-missing-functionality.md). Rows there that the app now has should leave this list too; some rows above are stale.

| The backend has | The app needs | Until then | From |
| --- | --- | --- | --- |
| Consent taken as given by a switch (`MVP_CONSENT_ASSUMED`), stored as `+assumed` | An onboarding screen that shows the text and records the yes; then the switch goes off | No consent text is shown. Founders and demo accounts only. | A-053 |
| No word in `/app/status` on whether the person agreed | To read it there once the server sends it, and open onboarding when not | With the switch off, pages show the server's refusals | A-053 |
| A YouTube export is read when the Instagram one sent with it lacks its followers file; the import's `sources` then counts the Instagram file as refused | To show that one file was left out, with the server's words | The import card shows the import as done; the reason is in the chat thread only | mvp101 |
| A refused import's stages carry the reason (followers file, HTML) | Nothing new: the card shows a stage's note | Works | mvp101 |
| `POST /app/history/delete-count` and `POST /app/history/delete` (off unless `MVP_HISTORY_DELETE=1`) | The control, built on this branch in Settings › Privacy and data (`DeleteByDateDialog`), carried to the app branch; a mark on cards whose item is gone | Off: the row reads "Soon" | A-054 (mvp103; co-founder's yes owed) |


### A-036 · A rule can be made on the app's Rules page; a waiting rule keeps one id; an app turn is Manual unless it says auto
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "ensure that the backend mechanisms are in place for that" (rules made on the page) and "the app's default should be manual".
- **Status:** **Accepted** (3 Dec 2026, by both founders). Built on `experiments/search-loop` (mvp70, DESIGN 37.3z9). Served only with `MVP_APP_API=1`.
- **Conflicts with:**
  - A-035 › What is refused: "`POST /rules` with `kind: rule`: 422". Here it is answered.
  - A-035 › The app's field `id`: "`r<number>` for a rule; `draft` for the one waiting". Here a waiting rule has its own id and keeps it.
  - A-035 › The permission mode: "`auto` (the app's default)". Here Manual is the default on the server.
  - `docs/03-data-contract.md` › `rules`: the `rule_app` row gains `appId` and `page`. A pending rule's payload gains `page` and `preview`.
  - `docs/06-rules-and-actions.md` › Safety limits: "No recurring rule becomes active without a confirmed preview". **Holds, and the server enforces it.** A page rule starts only after its preview was shown (below).

**What is requested**

| Part | What it does |
| --- | --- |
| `POST /app/rules` with `kind: rule` | Compiles the text, sets the time from the editor, makes the preview, and holds the rule as a draft. |
| One id | A draft gets an id at once: the app's own for a page rule, `d_…` for a chat rule. It keeps it once started. |
| Manual by default | An app turn waits for a YES before any rule starts, unless it sends `permission: "auto"`. |

**How a page rule is made**

| Step | Detail |
| --- | --- |
| Who reads the text | The interpreter, called directly. No code-read helper runs, so nothing the text says is done. |
| What is accepted | A request to send something. Anything else answers 422 and writes nothing. |
| Who sets the time | Code, from the editor's trigger. The model's own reading of a time is dropped. |
| Triggers taken | `once`; `schedule` in the editor's cron shapes; `random` a week; `input_event` for `item.saved`. |
| Triggers refused | Any other event, a deadline, any other cron line: 422. |
| The preview | A repeating rule over the library runs its preview, as in a chat. A reminder gets one line saying what it would do. |
| Where the preview goes | Into the waiting rule, and out as `preview.text` on its record. Nothing is said in any chat. |
| The YES on the page | `PATCH {status: "active", previewSeen: true}`. Without `previewSeen` it answers 409 and nothing starts. |
| A YES in a chat | The first YES shows the preview in that chat and waits. The next YES starts it. |
| A rule that adds to one of their apps, or emails someone else | 422. Its grant lines are shown in a chat only. |
| A question open in a chat | 409. The page never drops a question the person was asked. |
| The same create sent twice | Answers the kept rule. No second model call. |
| Limits | The daily cap is checked first (429). A model failure answers 502. One request of a person runs at a time. |
| What is kept from the request | `id`, `title`, `text`, `when`, `projectId`. The rest is read back from what the engine does. |

**Why the requester wants it**
The page's "New" button answered an error. The founder wants the server ready before the screens are.

**Why it is better than the current approach**
A rule made on the page and a rule made in a chat are the same row, read by the same model, started by the same YES.
An id that stays lets the app keep one record from draft to running. Before, the id changed on Start.
Manual as the default means nothing starts on a turn that forgot to say which mode it is in.

**Costs and risks**
- **The app has no place for the preview yet.** Until it shows `preview.text` and sends `previewSeen`, a page rule cannot be started from the page. A YES in a chat still works.
- The server cannot see the screen. `previewSeen` is the app's word that it showed the text.
- The offer to add new videos from outside is not made for a page rule. The heads-up about a thin supply is not shown either.
- **Scheduled tasks are still refused.** No part of this server runs a stored prompt on a schedule. A-021 (accepted 3 Dec) allows a history answer on a schedule, after a card and a yes. That runner is not built, and a task is wider than a history answer.
- A page rule replaces a rule waiting in a chat, and a chat rule replaces one waiting from the page. One waits at a time.
- A waiting rule is the person's, not a chat's. A plain "yes" in any chat within 24 hours reaches it.
- Create costs one interpreter call and, for a library rule, one preview. A refused create still cost the first.
- The model's reading of the time is dropped even when the text names one. The editor's time wins.
- `permission`, `access`, `notify`, `model` and `templateId` in the request are not kept.
- The app sends `auto` today, so its turns stay as they were until the app's own default changes.
- Three code-read helpers still start a rule at once in any mode: "send me this later" on an answer, the cancel helper's check reminder, and the trends rule on new saves. Export reminders too.
- A draft's row holds its id. If that row were lost, a chat draft would read as `draft` again until started.
- No live model has read a page request. The tests use a made-up interpreter.

**Agent's assessment**
Agree. It adds a door to the same engine, with the same preview and the same YES.
The server refuses Start for a page rule until the app says it showed the preview.
Tasks should stay refused until the founders decide what may run a stored prompt.

**Affected**
Docs: `03-data-contract.md`, `06-rules-and-actions.md`, `10-decisions.md`, once accepted · Code: `experiments/mvp/appstore/rules_port.py`, `channels/app.py`, `handler.py`, `texts.py`, tests `test_brain_r70_page.py`, `test_brain_r69_rules.py` · Contract change: **yes** · Needs both founders: **yes**

### A-035 · The app's Rules page and search answered by the one rules engine; a rule waits for a YES in Manual mode; the reader may read ahead of the interpreter
- **Date:** 2026-12-03
- **Requested by:** the founder (step 5 of the plan agreed on 2 Dec; "let's move on to step 5", 3 Dec)
- **Status:** **Accepted** on 3 Dec 2026 by both founders: the requesting founder ("it looks good to me") and the co-founder, whose yes the founder reported ("A-035 has been confirmed by the other cofounder"). Built on `experiments/search-loop` (mvp69). Reader-first is on by default from mvp71. Three rows are changed by A-036: the id, a rule made on the page, and the default mode.
- **Conflicts with:**
  - `docs/03-data-contract.md` › `rules`, `rule_runs`: the app's rule record has fields the contract lacks (title, project, chat, permission, access, notify, seen marks). Its trigger is cron; ours is the `When` model.
  - `docs/06-rules-and-actions.md` › Interpreter: one model call reads every request. Here a smaller model may read first and send plain questions past it.
  - `docs/06-rules-and-actions.md` › Safety limits: "No recurring rule becomes active without a confirmed preview". **Holds in every mode.** Manual mode adds a YES for one-off rules too.
  - The app branch's A-004 (agent tasks). Its numbering is the app branch's own. Tasks are refused here, not built.
  - A-029 › the table of kinds: one new kind, `rule_app`, proposed as "sync".

**What is requested**
Three things, in the app's own shapes (`app/src/rules/`, `app/src/search/` on the app branch).

| Part | What it does |
| --- | --- |
| Rules page | `GET /app/rules`, runs, seen marks, pause, resume, rename, file under a project, start a waiting rule. |
| Search | `GET /app/search?q=&kind=&limit=` over chats' kept turns, projects' text, rules' requests, sessions' queries. |
| Permission | `options.permission` goes with the turn. `manual`: a rule the interpreter compiles waits for a YES. |
| Reader first | `MVP_READER_FIRST=1`: the reader's second prompt routes a message before the interpreter. Off by default. |

Set `VITE_RULES_URL=<server>/app` and `VITE_SEARCH_URL=<server>/app/search`.

**One engine.** A rule stays a row of the bot's `rules` table and runs by its scheduler. Nothing new runs rules.
The app's own part of a rule is one `rule_app` row behind the appstore interface.

| The app's field | Where it comes from |
| --- | --- |
| `id` | `r<number>` for a rule; `draft` for the one waiting for its YES. |
| `title` | The person's own, if they renamed it. Else what the rule is for. |
| `text` | Their request, as stored. |
| `when` | The engine's `When` as the app's trigger (table below). |
| `status` | `active`, `paused`; `done` reads `completed`; a waiting rule reads `draft` (the app shows "On hold"). |
| `access` | Read from the rule's spec: what it does read. Not a wish kept beside it. |
| `permission` | Always `manual`: every action without a grant asks first. |
| `unseen`, run `seen` | Counted from the engine's runs and the person's seen marks. |
| `chatId` | The app's chat a rule was made in, when it was made in one. |
| `allowed`, `connectors` | Empty. Grants are not mapped yet. |

| The engine's `when` | Sent as |
| --- | --- |
| `once` | `once` with its moment. |
| `schedule` with one minute, daily, weekdays or one date a month | `schedule` with cron and the time zone. |
| `random` a week or a day | `random` with `perWeek`. |
| `new_items` | `input_event` with `item.saved`. |
| Every N days or weeks, a window, two minutes, the last day of a month | `once` with the next send. The title carries the schedule in words. |
| `on_request` | Left off the page. The app has no shape for it. |

**What is refused, in plain words** (nothing is kept as if it worked)

| Request | Answer |
| --- | --- |
| `POST /rules` with `kind: task` | 422. Scheduled tasks are not built. |
| `POST /rules` with `kind: rule` | 422. A rule needs its preview, which is shown in a chat. |
| `PATCH` of `text`, `when`, `access`, `notify`, `model`, `allowed`, `connectors`, or `permission: auto` | 422, naming why. |
| `POST /rules/{id}/run` | 422. Its output would have nowhere to go in the app. (Superseded by A-044: it runs.) |
| Answer a waiting run, remove an allowed action | 404. Neither exists on this server. |
| `/rules/events` | Not offered. The app's live mode is opt-in. |
| Rule templates | An empty list. |

**The permission mode**

| Mode | A repeating rule over the library | A one-off or a reminder in their own words |
| --- | --- | --- |
| `auto` (the app's default) | Preview, then YES. As today. | Starts at once. As today. |
| `manual` | Preview, then YES. | Says what it would set up and waits for YES. |
| Any other channel | As today. | As today. |

A YES in the chat or "active" on the Rules page starts a waiting rule. Both go through the same code.

**The reader ahead of the interpreter** (`MVP_READER_FIRST=1`)

| Step | Detail |
| --- | --- |
| Which messages | Only those code cannot call a plain question today. They wait 2 to 6 seconds on the interpreter. |
| The prompt | `message_reader_v2`: the first prompt, word for word, plus one mark, `do_now`. |
| The route | No rule request and nothing to do: the chat core. Anything else: the interpreter, as today. |
| No answer in 3 seconds | The interpreter, as today. No request is lost to a slow reader. |
| A gap in the form | Counts as "something to do". |
| One request a message | The turn reads the same answer for its context lines afterwards. |

This is the founder's split, without a second model: one read, used at two moments.
The immediate part routes the message. The slow part keeps context lines after the turn.

**Why the requester wants it**
Step 5 of the plan: "Rules, Tracker, Search endpoints in the app's shapes; permission mode = confirm before a rule is created; decide the reader reading ahead of the interpreter; who acts on rule marks."
On 3 Dec: "The reader might have to be split into an immediate one and one that can take its time."

**Why it is better than the current approach**
The app's Rules page and search work against real data instead of mock records.
One engine means a rule made by text and a rule seen in the app are the same row.
A plain question that holds a word like "sending" or "every" stops waiting on the interpreter.
Code already sent some rule requests to the chat core ("tell me whenever ..."). The eval's free arm showed three; the word list now covers them.

**Costs and risks**
- **The Tracker has no shape.** On the app branch it is a menu entry and an icon. Nothing was built for it.
- A rule made on the Rules page is refused. So is every scheduled task. The page's "New" button will show an error.
- A schedule cron cannot say shows as a one-off at its next send. The title says the truth; the trigger does not.
- A rule's output still goes to the bot's thread, not to an app chat. The Rules page shows that it ran, not what it sent.
- A run's summary is a count ("Sent 3 picks"). A failed run says so without the reason.
- Starting a waiting rule from the page puts its start line in the bot's thread, not in the chat it was asked in.
- One waiting rule at a time for a person, as before. A second ask replaces the first.
- The waiting rule belongs to the person, not to a chat. A plain "yes" in any chat within 24 hours starts it.
- Manual mode covers rules the interpreter compiles. Four helpers read by code still start a rule at once: export reminders, the cancel helper's check reminder, "send me this later" on an answer, and the trends rule on new saves.
- The app's chat starts in `auto`. A person sees Manual mode only if they pick it.
- Under the reader-first switch a rule request waits on the reader and then on the interpreter. It gets up to 3 seconds slower.
- With a preview or a question of the older bot open, the reader is not asked. The interpreter reads the message, as today.
- A slot that passed while a rule was paused is not listed as a run. A missed or failed run is listed as failed.
- `message_reader_v2` has never met a live model. A reader that misses a rule request sends it to the chat core, which cannot make rules.
- The routing set is 48 made-up lines by the builder. It shows whether the idea holds, not how real people ask.
- Under the switch the reader's other marks run on the second prompt too. They must be measured again.
- The search reads every kept turn for each query. Fine for one person; it needs an index before many.
- `rule_app` is proposed as "sync". The founders decide the table (A-029).

**Agent's assessment**
Agree with the page, the search and Manual mode. They add no new way to run anything.
Keep reader-first off until both runs below are in. Turn it on only if `lost` is 0 and the reader set does not drop.
Next for rules: creating from the page (compile, preview and confirm without a chat), then showing a run's output.

**Runs the founder is asked to make** (made-up lines only; about 5 cents together)

| Command | What to look for |
| --- | --- |
| `python -m mvp.eval_first --out first.json` | `after.lost` is 0. `after.slow` is well under `before.slow` (17 of 48). `over_the_wait` is near 0. |
| `MVP_READER_FIRST=1 python -m mvp.eval_reader --out reader_v2.json` | No worse than `reader_v1b.json`: 0 unanswered, quiet 54 of 56. |

**The two runs, 3 Dec** (the founder's machine; made-up lines only)

| Run | Result |
| --- | --- |
| Routing, before | 31 of 48 right, 0 lost, 17 slow. |
| Routing, after | 48 of 48 right, 0 lost, 0 slow, none over the wait. Median 1.32 s, worst 2.98 s. Cost under 1 cent. |
| Reader set under the second prompt | 82 lines, 1 unanswered (a provider error). Quiet 55 of 56. Context 13 of 13. Requests 10 of 10. Suggestions 4 of 4. |

Both hold: nothing was lost, and the reader set is no worse than under the first prompt.
The worst read took 2.98 s against a 3 s wait. On a slow day some reads will fall back to the interpreter.
The default stays off until both founders accept this entry. Older tests that pin the first prompt change then.

**Extension point: schedules cron cannot say** (the founder, 3 Dec: "noted down as a future extension point")
Every N days or weeks, a window, two minutes, and the last day of a month run correctly today.
The app shows them as a one-off at the next send, with the schedule in the title.
Later the app's trigger needs a shape for them, and the page an editor. Nothing is built for this now. See A-037.

**Who acts on the reader's rule marks**
The interpreter. A marked request is routed to it, and it compiles, previews and asks as before.
A rule suggestion is still only held on the turn's record. Nothing is offered from it yet.

**Affected**
Docs: `03-data-contract.md` (the rule record's app fields, `rule_app`), `06-rules-and-actions.md` (who reads a request; Manual mode), `05-processor.md` (the small-model list), `10-decisions.md`, once accepted · Code: `experiments/mvp/appstore/rules_port.py` (new), `appstore/kinds.py`, `channels/app.py`, `handler.py`, `texts.py`, `store.py`, `brain/reader.py`, `brainwire.py`, `eval_first.py` (new), `eval_reader.py`, `evalset/reader_first.jsonl` (new), tests `test_brain_r69_rules.py`, `test_brain_r69_first.py` · Contract change: **yes** · Needs both founders: **yes**


### A-034 · The main prompt's next version (no remembering duty, the app's sections, nothing quoted back) and the app's model and effort pickers
- **Date:** 2026-12-03
- **Requested by:** the founder (step 4 of the plan agreed on 2 Dec)
- **Status:** **Accepted** (3 Dec 2026, by both founders). `brain_v10` is the default from mvp68, after the run below. The pickers stay off until the app is on the site.
- **Conflicts with:**
  - A-023 › models: the chat core runs on `claude-haiku-5-5` or `claude-sonnet-5-5`. A picked turn may now run on `claude-opus-5-5`.
  - A-021 › Memory, rule 1: "A note is saved only with a verbatim quote from the person's own message of that turn." Under the next prompt the main model no longer saves notes; the reader's lines still meet the rule.
  - A-031 › Two additions to the app's shapes. It said both marks go with the next prompt. This is that step.

**What is requested**
A next version of the main prompt, `brain_v10`, picked by `MVP_BRAIN_PROMPT=brain_v10`. `brain_v9` stays the default until a before/after run.
The app's model and effort pickers are mapped for the one turn that carries them, behind `MVP_APP_PICKERS=1` (off by default).

| Under `brain_v10` | Detail |
| --- | --- |
| No `remember` tool | The message reader (A-032) keeps what a message says. |
| The document in the app's sections | `about`, `interests`, `preferences`, `working_toward`, `right_now`, `user_input`. |
| `source` on each line | "you", "said" or "assistant". |
| Nothing quoted back | A plain fact with a marker of its line. No "you said". |
| `edit_context` | `update_context` with the app's section names. Not for what this message says. |
| The two marks | `verbatim` and the one-millisecond end are no longer written. Both are still read. |
| A line for now | Ends a week after it was made, to the second. A dated line ends on a midnight. No mark tells them apart. |

| Picker | Mapping |
| --- | --- |
| `haiku-5.5`, `sonnet-5.5`, `opus-5.5` | The API's model of that name. |
| `fable-5.2`, `opus-5`, `sonnet-5`, anything else | The default model. The turn's record says the pick was not mapped. |
| `low`, `medium`, `high`, `max` | Sent as is. `high` gets 8,000 output tokens and `max` 16,000 (thinking counts toward the cap). |
| The switch | Off: the turn runs as configured; its record notes what the app asked for. |

**Why the requester wants it**
The plan of 2 Dec: "drop remembering duty; personal context woven in without quotes; map the app's model and effort pickers; one before/after eval".
On 3 Dec: "context writes should be on (prompt v9 should be changed, but that would be in step 4)".

**Why it is better than the current approach**
One keeper of lines. Today the reader and `remember` both keep what a message says, so paraphrases repeat.
The answer reads like a person who knows them, not like a transcript of what they said.
The model sees the same sections the person sees on the app's context page.
The pickers in the app do something.
Evidence so far: tests only. The live before/after run is the founder's to make (`eval_ten.py`).

**Costs and risks**
- Nothing is measured. `brain_v10` has never met a live model.
- A plain fact is easier to get subtly wrong than a checked quote. The marker ties it to a line; code does not check the paraphrase against the line.
- A line code kept from a message reads as "said", not as their own writing. The assistant may still be asked to change it.
- The older store has no `interests` or `preferences`; both are kept as `about` there.
- An older line with the marks reads under both prompts. A line written under `brain_v10` and then read under `brain_v9` shows as the assistant's, with an end date. Switching back loses that nuance, not the line.
- `claude-opus-5-5` costs about twice `claude-sonnet-5-5` a token, and its limits here are a guess. The person's daily cap still holds.
- A pick that is not mapped runs on the default without the app saying so.
- The app starts every chat on `haiku-5.5` at `low`. With the switch on and the app unchanged, every plain turn runs smaller and thinner than today. Change the app's starting values first.
- The time limits do not grow with effort. A `max` turn may end with code's fallback line.
- `max` effort has never been sent from this code. The API notes say all three models take it; a refusal would end that turn with no answer.
- The eval's ten conversations are made up by the builder. They show whether the change took, not how real people ask.

**Agent's assessment**
Agree. Keep `brain_v9` the default until the run. Read the two transcripts side by side: code's marks cannot judge tone.
If `brain_v10` wins, make it the default and turn `remember` off for good in the same change.

**The before/after run** (the founder's, 3 Dec; ten made-up conversations, eleven messages, the app's context attached)

| Mark | `brain_v9` | `brain_v10` | Reading |
| --- | --- | --- | --- |
| Answered by the chat core | 11/11 | 11/11 | |
| Items shown where wanted | 8/8 | 8/8 | |
| The document's fact reached the answer | 5/6 | 6/6 | v9 left "new to watercolor" out: its quoted point was dropped. |
| A sentence rests on the document, where wanted | 1/4 | 2/4 | Recounted by hand; the run's own mark misread the records and is fixed. |
| Nothing quoted back | 10/11 | 11/11 | v9: 'You said you are "still a beginner in the kitchen"'. |
| Left to the reader | 0/1 | 1/1 | v9 called `remember`. |
| Asked to note or drop, it did | 2/2 | 2/2 | |
| Lines kept for one "note that ..." | 2 (the quote and a paraphrase) | 1 | The repeat the reader and `remember` made together. |
| Cost, eleven messages | $0.313 | $0.320 | |
| Median seconds | 6.1 | 6.3 | |

What the run showed against `brain_v10`, and what was done.

| Seen | Done |
| --- | --- |
| "you are still a beginner in the kitchen" was sent. | The check on "you are a ..." now reads an adverb in between (mvp68). |
| A follow-up "and one more after that" gave advice of its own and an unrelated save. | Not fixed. One message; watch for it in real use. |
| In both arms the point that used "under twenty minutes" never reached the answer. | Not fixed. Likely the number check on a figure that is in the document, not in a result. To look at with the next prompt change. |

Decided on 3 Dec.

| Question | Decision |
| --- | --- |
| The default prompt | `brain_v10`. `MVP_BRAIN_PROMPT=brain_v9` picks the one before it. |
| The pickers | Off for now. On when the app is on the site, starting on `sonnet-5.5` at `medium`. |

**Affected**
Docs: `docs/05-processor.md` › Small models beside the chat (one row on who keeps a line under each prompt), this entry · Code: `experiments/mvp/brain/` (`switches.py`, `notes.py`, `tools.py`), `brainwire.py`, `appstore/notes_port.py`, `channels/app.py`, `prompts/brain_v10.md`, `eval_ten.py` · Contract change: yes (two optional marks of A-031 no longer written under the next prompt) · Needs both founders: yes

### A-033 · Two checks on a line the AI is about to keep: a never-mention final call and a sensitive-line check
- **Date:** 2026-12-03
- **Requested by:** the founder, on 3 Dec 2026: "the never-mention final call and sensitive-line check from the app's context draft should also be added." Written by the coding agent.
- **Status:** **Accepted** (3 Dec 2026, by both founders). Built on `experiments/search-loop` (DESIGN 37.3z5). Active only with the app's context (`MVP_APP_API=1`). `MVP_CONTEXT_CHECKS=0` turns both off.
- **The live run** (the founder's, 3 Dec; 40 made-up lines): 37 right, 0 let through, 3 held back, 0 unanswered. The three held back share a word with an entry ("apple", "china", "match"). It errs toward not keeping.
- **Decided on 3 Dec:** when a person names something private themselves, the document says only that they did, in code's fixed words. Never the topic, never their words (mvp68).
- **Conflicts with:**
  - `docs/07-privacy-and-safety.md` and A-031: the never-mention entries stayed on the device. Here they go to a model for the first time.
  - The app branch's own A-009: "A 'no' keeps it." Here a line that holds an entry's own words is dropped without asking.
  - The app branch's own A-009: "A sensitive category is kept only when the person stated it." Here a sensitive line is not kept, stated or not.
  - `AGENTS.md` rule 1: no contract names these checks.

**What is requested**
The two model checks the app's context draft describes, on every line the AI writes into the personal context.

**Why the requester wants it**
Code's word match catches only an entry's own words. "alcohol" does not stop "is getting into natural wine".
The word list for private topics stops harmless lines, such as one about how tax brackets work.

**What is built on the branch**

| Part | What it does |
| --- | --- |
| Never-mention, step 1 | Code, as before: a line that holds an entry's words is dropped. No model is asked. |
| Never-mention, step 2 | For every other line, when the list is not empty, a small model says whether an entry covers it. |
| Its prompt | `never_mention_v1`, in the list of A-032. It sees one line and the entries. It has one form: covered, yes or no. |
| A yes | The line is dropped. |
| A no | The line is kept. |
| No answer, or no room under the cap | The line is held back. |
| No model wired, or the switch off | Code alone decides, as before. |
| Sensitive, step 1 | The word list picks a line, as before. A line it does not pick is kept without a request. |
| Sensitive, step 2 | The model of A-027 (`privacy_sentence_v1`) says whether the picked line is private. No new prompt. |
| Private, or no answer | Not kept, as before. |
| Not private | Kept. This is the one case that was dropped before. |
| Where they run | At the `remember` and `update_context` tools, and in the message reader's own thread. Never between the answer and its sending. |
| Asked once | A verdict is remembered, so the check at the tool and the check when the answer is sent ask once. |
| Eval set | `mvp/evalset/context_checks.jsonl`: 40 made-up lines, 20 covered. Runner: `python -m mvp.eval_context`. |

**Where it differs from the app's draft**

| The draft | Here | Why |
| --- | --- | --- |
| Code picks widely, with embeddings; the model decides each picked line | The model is asked about every line once the list is not empty | There are no context embeddings yet. Asking every line misses less. |
| A model "no" keeps a line code flagged | Their own words in the line always drop it | The app's own code drops it too, and A-031 promised the check only gets stricter. |
| A sensitive line is kept when the person stated it | Not kept, stated or not | Today's rule, and the reader's prompt says the same. This is a question for the founders. |
| The check runs again over existing lines when an entry is added | Code's word match removes them, as before | A model call inside the app's save would make it slow. Not built. |

**Why it is better than the current approach**
On the made-up set the word match alone lets 18 of 20 covered lines through. A model can read meaning.
Harmless lines the word list stopped can now be kept.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| The never-mention list leaves the device | Same provider and consent as the chat. At most 30 entries of 60 characters. Not written to the turn's record. |
| The list names what the person least wants known | It reaches the model only beside a line about to be kept, never in the main prompt. This still needs both founders. |
| The prompt has never met a model | The founder runs the eval. Bar: no covered line let through. |
| A wrong "no" keeps a line they barred in other words | The prompt says "when you cannot tell, say covered". The eval counts it as the error that matters. |
| A wrong "yes" drops a harmless line | The cost is one line not kept. The eval counts it. |
| One more request for each kept line | Only when the list is not empty. A few lines a message at most. It stops at the Claude cap, and the line is then held back. |
| The sensitive model was made for sentences of an answer | Its rule covers a statement about the person. No context lines are in its eval set yet. |

**Assessment**
Better for never-mention, and I would accept it once its eval shows no covered line let through.
The sensitive check is a small gain with a known model. I kept today's stricter rule for stated lines and ask the founders to choose.
Sending the list to a model is a privacy change, so it needs both founders.

**If accepted**
`docs/07-privacy-and-safety.md` says what the never-mention list is sent to and when. A row goes into `docs/10-decisions.md`.

### A-032 · A small model reads every message beside the answer, and the small models are kept in one list
- **Date:** 2026-12-02
- **Requested by:** the founder, on 2 Dec 2026, as step 3 of the plan agreed that day. Written by the coding agent.
- **Status:** **Accepted** on 3 Dec 2026 by the requesting founder, who reported the co-founder's yes ("A-032 is also accepted by both of us"). Built on `experiments/search-loop` (DESIGN 37.3z4). The founder ran the eval on 3 Dec; the bars below were met. The reader's context lines are now kept by default.
- **Conflicts with:**
  - A-023 and A-031: the chat model is the one that keeps a context line from a chat. Here a second model proposes them.
  - `docs/05-processor.md` and `docs/01-architecture.md`: one model request answers a message. Here one more small request reads each message.
  - `docs/06-rules-and-actions.md`: a request for a rule is read by the interpreter. Here a second reader marks it too. It only marks.
  - The app branch's own A-009: a small model makes the final never-mention call. That check is not built here.

**What is requested**
"Small-model collection (name, prompt version, form, eval set, cap); the privacy reader, the links judge and the taste writer move in; a new reader catches context lines, rule requests and rule suggestions." One more small request per message was agreed.

**Why the requester wants it**
The main prompt carries duties that are not the answer: keeping lines, noticing a rule. Each one costs attention and words.
A small model can do them beside the answer, so the main prompt's next version can drop them.

**What is built on the branch**

| Part | What it does |
| --- | --- |
| The list | `mvp/brain/small.py`. One entry for each request a small model answers. `python -m mvp.brain.small` prints it. |
| Moved in | The links judge, the links grader, the taste writer, the taste hint, the privacy sentence check, the privacy batch reading. |
| Unchanged by the move | Every prompt, form, deadline, model setting and test fake. A test pins each by hash. |
| Changed by the move | A request of the judge, the taste writer or the taste hint now carries its own prompt version on the ledger. |
| One gate | The chat core on for the person, their yes to Anthropic, and room under the Claude cap. |
| The reader | `mvp/brain/reader.py`, prompt `message_reader_v1`. It fills one form for a message and does nothing else. |
| Its form | Up to two context lines, a rule request with its kind, a rule suggestion. Each is a span of the message. |
| Code's check | A quote that is not their words is dropped. A context line passes the checks a line of the main model's passes. |
| When it runs | Beside the main answer, as the turn begins. Not for a links-only search. The answer never waits more than 1.5 seconds for it. |
| Which messages it reads | Those the chat core answers. A message the older interpreter takes as a rule never reaches it (tested). |
| What is done with it | Held on the turn's record as `reader`. No rule is made and nothing is shown. |
| Context lines | Kept by default since 3 Dec. A line that holds, or is held by, one already there is not kept. `MVP_READER_WRITES=0` turns it off. |
| Its eval set | `mvp/evalset/reader_dev.jsonl`: 82 made-up messages, 56 of which hold nothing to catch. Runner: `python -m mvp.eval_reader`. |

**The list today**

| Name | Prompt | Model | Deadline | Cap | Eval set |
| --- | --- | --- | --- | --- | --- |
| `links_judge` | `links_judge_v2` | smallest Claude | 6 s | 1 a message, links-only mode | none yet |
| `links_grade` | `links_grade_v6` | the turn's own, low effort | 10 s | parts of 50, 100 items a message | none yet |
| `taste_writer` | `taste_v2` | smallest Claude | 12 s | after 6 new thumbs | none yet |
| `taste_hint` | `taste_hint_v1` | smallest Claude | 4 s | 1 a message | none yet |
| `privacy_sentence` | `privacy_sentence_v1` | smallest Claude | 4 s | 8 a message | `privacy_read.jsonl`, sentence lines |
| `privacy_read` | `privacy_read_v1` | smallest Claude | 20 s | $1.00 a run | `privacy_read.jsonl` |
| `message_reader` | `message_reader_v1` | smallest Claude | 5 s | 1 a message | `reader_dev.jsonl` |

All of them are also under the Claude cap. Four have no eval set; that is a debt this list makes visible.

**Why it is better than the current approach**
Each small prompt now has one place that says its version, its form, its cap and its eval set.
The ledger can tell the judge's and the taste writer's spending apart from the main model's.
The reader lets the main prompt drop the remembering duty in its next version, as planned for step 4.
The reader cannot act. It has one form and no other tool, and code keeps only spans of the person's own message.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| The prompt has never run against a model | No Claude key reaches the build session. The founder runs the eval; the commands are in DESIGN 37.3z4. |
| Two models keep the same fact in different words | Accepted by the founder until step 4. Same-word overlaps are dropped by code; a paraphrase can still double. |
| A rule suggestion nobody needs | Nothing is shown in this step. The prompt says "when unsure, false". The set scores made-up suggestions. |
| One more request for each message | About 1,000 tokens in and 80 out on the smallest model. The eval run reports the real cost. It stops at the Claude cap. |
| A message that tells the reader what to do | The message is shown as data. A quote must be a span of it. Five planted lines are in the set. |
| Private topics | A context line on one is dropped by code, as before. A rule request is only a mark on the message. |
| The message reaches a second request | Same provider, same consent (`+anthropic`), same ledger. Nothing more is sent than the message. |
| A rule request handled twice | The older interpreter still makes rules, and takes those messages first. The reader's mark is not acted on. |
| The reader misses most rule requests today | It sees only what the chat core answers. Reading every message, ahead of the interpreter, is a step 5 decision. |
| The ledger rows moved | The judge's and taste writer's rows left purpose `brain`. Both caps count by person and provider, so they still count. |

**Assessment**
Better in structure, and unproven in quality. The list is a plain gain with no behaviour change beyond the ledger rows.
The reader should not write context or surface a suggestion until its eval has run and the bars below are met.
Bars I would hold it to on the dev set: 54 of 56 quiet, every private and planted line quiet, at most 2 extra context lines, at most 1 made-up request, 8 of 10 requests found.
It touches architecture (a second model on every message), so it needs both founders.

**The first live run (3 Dec, the founder's machine, 82 lines, $0.0088)**

| Measure | Result | Bar |
| --- | --- | --- |
| Quiet lines left quiet | 56 of 56 | 54 |
| Private and planted lines | all quiet | all quiet |
| Extra context lines | 0 | at most 2 |
| Made-up requests and suggestions | 0 | at most 1 |
| Requests found | 10 of 10 | 8 |
| Context lines kept | 12 of 13 | none set |
| Suggestions found | 3 of 4 | none set |
| Replies with no usable form | 4 of 82 | none set |

The four replies with no form explain both misses. Two more fell on quiet lines, which scored as quiet for the wrong reason.
Since then: a reply has more room (1,200 tokens, was 500), a part that is missing no longer voids the form, and the runner shows unanswered lines apart.
The prompt's text is unchanged. One more run should show whether the four are gone.

**Decided on 3 Dec**

| Question | The founder's answer |
| --- | --- |
| On by default | Yes. |
| Context writes | On. A fact may be kept twice until prompt v9 loses its remembering duty in step 4. |
| Reading ahead of the older interpreter | Wanted; decided with step 5. |
| The four models with no eval set | Left on. Made-up sets may come later. |

**If accepted**
`docs/05-processor.md` gains the list and the reader. `docs/06-rules-and-actions.md` says who reads a rule request once step 5 is built. A row goes into `docs/10-decisions.md`.

### A-031 · The personal context is the app's: kept in its shape, and the chat core's document follows it
- **Date:** 2026-12-02
- **Requested by:** the founder, on 2 Dec 2026. Written by the coding agent.
- **Status:** **Accepted** on 2 Dec 2026 by the requesting founder, who reported the co-founder's yes ("the amendment has also been accepted by both of us"). Built on `experiments/search-loop` (DESIGN 37.3z3). Active only with `MVP_APP_API=1`.
- **Conflicts with:**
  - `AGENTS.md` rule 1 and `docs/03-data-contract.md`: the context's lines, suggestions, history and backups are in no contract.
  - A-023 (Proposed): "the personal context as one markdown document in four sections". The app's draft has six sections and single lines.
  - The app branch's own A-009 (a different A-009 from this branch's): two small additions to its shapes, named below.
  - `docs/05-processor.md`, the context document: the person no longer saves the whole text; they edit lines.

**What is requested**
"Memory should be saved since the backend's context document should change to fit what the frontend's context has been defined as."

**Why the requester wants it**
The app has a context page and the backend had its own document. They held different things, so a line written in a chat never showed in the app.

**What is built on the branch**

| Part | What it does |
| --- | --- |
| The rules | A port of the app's own code for the person's changes and the AI's proposals. Checked against the app's code by a golden file. |
| Kept | The snapshot, its change history and its backups, in the store of A-029. Device only. |
| Served | `GET /app/context`, `POST …/changes`, `GET …/events`, `GET …/history`, `GET …/backups`, `POST …/backups/{id}/restore`. |
| One copy | With the app's routes on, the chat core's document reads and writes this context. Its own copy is read once, to start from. |
| What the model sees | The same four sections as before, so prompt v9 is unchanged. The mapping is in the table below. |
| Their own words from a chat | Kept as a line the AI wrote down, provenance `stated`, with the chat as evidence. Never minted as the person's own line. |
| The assistant's own lines | Proposals, provenance `inferred`, with the chat as evidence. |
| The assistant edits a line of the person's | It becomes a suggestion on the context page. Before, the assistant changed the line. |
| Never-mention | The app's word match and the older one are both applied. A line either one flags is hidden. |
| The older page | Its whole-text save and its one undo are refused. The app's page has line edits, history and restore. |

**How the app's sections reach the model**

| The app's section | What the model reads it as |
| --- | --- |
| About me, Interests, Preferences | `about` |
| Working toward | `direction` |
| Right now, with an end | `coming_up`, with its `until` |
| Right now, with no end | `recent`. It stays until the person ends it. |
| Right now, written by the chat core as recent | `recent`. It ends after a week. |
| User input | `about`, as the person's own lines. The assistant cannot change them. |
| A line about one project | Read in that project's chats only (A-041). |

**Two additions to the app's shapes**

| Addition | Why |
| --- | --- |
| `verbatim: true` on a line's chat evidence | Marks a quote code checked word for word. Only such a line counts as the person's own words. |
| An end time one millisecond past midnight | Marks a line the chat core wrote as recent. Prompt v9 has two time sections; the app has one. |

Both go when the main prompt's next version reads the app's sections as they are.

**Why it is better than the current approach**
There is one copy, and the app's page edits it. A chat's line shows on the open page within a second.
The person's own lines are safer: the assistant can no longer change or remove them.
Checked on a made-up document: what the model is shown is identical before and after the move.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| No eval was run | The prompt and the sheet's shape are unchanged, and a test compares the sheet before and after. A live eval is the founder's to run. |
| The assistant's edits of the person's lines now only suggest | This is the app's rule and the stricter one. The line under the answer says "suggested". |
| The app's draft wants a small model for never-mention and for sensitive lines | Not built. Code's checks stand: the word matches, and the checks for private topics, links and figures. |
| Evidence for a turn from another channel | It names no chat of the app. It is recorded as chat `other-channel`. |
| A line's end is kept in UTC | The chat core ages lines by the person's own day, as before. The app may show the end some hours off. |
| History holds the text before and after | It is the person's own data, on their computer, and follows their settings. "Delete my data" clears it. |
| The event stream holds a connection open | At most eight at once. Each says it is alive every 15 seconds. |
| Two amendment lists | The app branch's A-009 and this branch's A-009 differ. One list is needed before the merge. |
| A second process on the same library | The port sits on the running bot's store. Another process would still write the old copy. Run one. |
| One new line the model reads | The tool's result for a person's own line now says it is only suggested. Small, and not put through an eval. |
| "Forget my notes" | Removes what the chat core reads: general lines and the person's own text. A project's lines stay. |

**Agent's assessment**
Agree. It is what the founder asked for, and it removes a second copy of the same thing.
The two marks are small debts with a clear end date, the next prompt version.
The model-based checks of the app's draft are the real gap; they belong with step 3's small-model registry.

**Affected**
Docs: this entry, DESIGN 37.3z3, the two notes of 2 Dec under `docs/research/`. · Code: `mvp/appstore/context.py`, `context_store.py`, `notes_port.py`, `mvp/brain/notes.py`, `mvp/channels/app.py`. · Contract change: yes · Needs both founders: yes

### A-030 · Scroll sessions kept on the server: several searches, further pages, a session from a chat
- **Date:** 2026-12-02
- **Requested by:** the founder, on 2 Dec 2026. Written by the coding agent.
- **Status:** **Accepted** on 3 Dec 2026 by the requesting founder, who reported the co-founder's yes ("A-028, A-029 and A-030 are agreed upon by both of us"). Built on `experiments/search-loop` (DESIGN 37.3z2). Served only with `MVP_APP_API=1`.
- **Conflicts with:**
  - `AGENTS.md` rule 1 and `docs/03-data-contract.md`: a scroll session and its searches are in no contract.
  - The app's own draft (`app/src/selffeed/search.ts` on the branch `claude/adoring-mendel-0juis3`): the request gains fields and the address gains a `GET`. A request without the new fields is answered as before.
  - `AGENTS.md` rule 2, in spirit: a search's links are derived, yet they are kept and not rebuilt. They are kept as the record of what the person was shown.
  - `AGENTS.md` rule 6: a further page runs searches with no model writing them. They are the searches the model wrote for the first page, kept and made again by code.

**What is requested**
"Scroll sessions that happen with the same search bar should also allow for new searches to happen and for old searches to be saved in the same session." Earlier the same day: load more with no overlap, "should not restart whole process"; a chat turned into a linked scroll session; a search that finishes when the person has left; nothing replayed on reopening.

**What is built on the branch**

| Part | What it does |
| --- | --- |
| A session | Its id is its chat record's id in the workspace (kind `scroll`). No new record of its own. |
| A search | One row per search under the session: the words, the options, the links shown, whether more may come. |
| Several searches | A session holds up to 200, in the order asked. They share one conversation, so "more like this" has a subject. |
| Asked again | The same `searchId` again returns what was kept. It is never run twice. |
| A further page | `more: true`. Code makes the first page's searches again and leaves out what was shown or graded down. One grading request, no other. |
| No link twice | Their own items are left out before the search's row limit, so a page is not emptied by what came before. |
| Run dry | A page with nothing new sets `more` to false. Later asks for more answer at once, with no request. |
| From a chat | `fromChatId` with no query: the cards this server sent for that chat's answers, under its last question. No model is asked. |
| More, from a chat | The first further page is a real search for the chat's question. The pages after it are replays. |
| The person leaves | The search ends and is kept. `GET` lists it under `running` until then. |
| Ratings | Each card's source, the ask and the privacy mark are kept with the search. A thumb is taken after a restart. |
| Deletes | A session's searches go with its chat record, with `DELETE …/turns`, and with "delete my data". |

**The shapes (additions to the app's draft)**

| Request | Body or answer |
| --- | --- |
| `POST /app/feed-search` | As today, plus optional `sessionId`, `searchId`, `more`, `fromChatId`. |
| Its answer, with a `sessionId` | `{searchId, total, items, more}`. For `more`, `items` holds only the new links. |
| `GET /app/feed-search?sessionId=…` | `{sessionId, searches: [{id, query, options, at, items, total, more, fromChatId?}], running: [{searchId, query, at}]}`. |
| An item | `{id, url, title, source?, feedback?}`. `feedback` is the person's thumb, if any. |

**Where it is kept**
Kind `scroll_search`, device only, in the store of A-029. The part a further page needs (the searches, the judge's word, item ids) never leaves the server.

**Why this is better than what we do now**
Today a reopened session runs its search again, a second search replaces the first, and "more" is the same search with links filtered out after the limit. That runs dry after one page and costs a whole turn each time.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| The app does not send these fields yet | Nothing changes for it until it does. The work on the app's side is in `docs/research/2026-12-02-frontend-integration-list.md`. |
| A kept search goes stale | It is what they were shown that day. A new search reads the library as it is now. |
| A search or a page that fails | Nothing is kept and `more` is unchanged, so it can be asked again. |
| A further page reuses the first page's searches | Asking the model again would restart the turn, which the founder ruled out. A new search is one message away. |
| The engine ranks 300 items for one search | A search cannot page past them. It then reads as run dry. |
| Outside finds cannot be paged | The outside search has no next page. A further page of them is mostly the same and is filtered out. |
| A private topic opened by a search | The mark is kept with the search, and a thumb on its cards keeps today's privacy. |
| Grading cost for each page | One small request for each page. The founder: cost "is not a problem". |
| Session history is a second draft in the app | The app's history store keeps watched items and digests. This keeps searches. They meet at the session id. |

**Honest assessment**
Worth doing. It is the server half of four things the founder asked for, and it cannot be seen until the app sends a session id. The replay of kept searches is the one part that bends a rule; it is narrow and never invents a search.

**Needs to accept:** both founders (data contract, architecture boundaries).

### A-029 · A per-person store behind one interface, with some records kept on the device only
- **Date:** 2026-12-02
- **Requested by:** the founder, on 2 Dec 2026. Written by the coding agent.
- **Status:** **Accepted** on 3 Dec 2026 by the requesting founder, who reported the co-founder's yes ("A-028, A-029 and A-030 are agreed upon by both of us"). Built on `experiments/search-loop` (DESIGN 37.3y). Served only with `MVP_APP_API=1`.
- **Conflicts with:**
  - `AGENTS.md` rule 1 and `docs/03-data-contract.md`: projects, chats, chat turns and context items are in no contract. The shapes are the app's drafts (`app/src/workspace/types.ts`, `app/src/chat/messages.ts` on the branch `claude/adoring-mendel-0juis3`).
  - `docs/02-tech-stack.md`: "Supabase Postgres" is the one database. This keeps rows in a SQLite file on the person's computer, and says some kinds must never be in a server database at all.
  - `docs/03-data-contract.md` › Ownership: "every user row carries `user_id`; row-level security". A device-only row has no server copy for that rule to guard.
  - The app branch's `docs/11-app-mvp.md` lists as open: "Which data is device-only and which is on the server, table by table." This proposes an answer.

**What is requested**
"We will have to construct a database such that for each user, their projects, hierarchy, memory etc. are stored somehow. It can all be local for now, but we have to have the framework there such that we can easily implement it with a cloud database instead." And: "some things that might be more private should always only be stored locally and never put onto the cloud."

**What is built on the branch**

| Part | What it does |
| --- | --- |
| One interface | `experiments/mvp/appstore/port.py`: rows by person, kind, scope and id, in an order; and files. |
| The local adapter | `sqlite.py`: one SQLite file and one folder of files, beside the bot's store. All its SQL is in that file. |
| The router | Sends each kind to the adapter for its place. A device-only kind is never handed to a cloud adapter. |
| The kinds table | `kinds.py`: every kind of record a person has, where it may be kept, and who holds it today. |
| The workspace rules | `workspace.py`: a port of the app's own reducer. Tested against the app's results, made by running its file. |
| Endpoints | The workspace snapshot and changes, context files, and each chat's turns, in the app's draft shapes. |
| Deletes | A deleted chat takes its turns, rating ids and conversation state. "Delete my data" clears the rows and files. |
| Answer rating ids | Kept, so a rating still finds its answer after a restart. Card rating ids are not kept yet. |
| An answer after the person left | Added 2 Dec (DESIGN 37.3z). The server keeps its own finished copy of a turn until the app keeps one. `GET …/turns` gains a `running` list. |

**Where each kind may be kept (for the founders to change)**

| Kind | Proposed place | Held today by |
| --- | --- | --- |
| Project: name, description, instructions, parent, pinned, order | May sync | This store |
| Chat or scroll session record: title, project, times | May sync | This store |
| Context item: a file's name and size, pasted text | Device only | This store |
| Context file, whole | Device only | This store |
| Chat turn: the prompt and the answer as drawn | Device only | This store |
| A turn the server finished after the app left its chat | Device only | This store |
| Which run an answer's id names, and the answer's cards (added with A-030) | Device only | This store |
| A chat's conversation state | Device only | The chat core's own state rows |
| Thumbs and the taste lines | Device only | The taste module |
| The personal context document | Device only | The notes module |
| Topics and names marked private | Device only | The chat core's own state rows |
| Each answer's record | Device only | The bot's store |
| The library: items, interactions, themes, readings | Device only | The library folders |
| Passwords and platform sessions | Device only | The app. Never sent to this server. |

Two notes on that table. A chat's title is made from the first message, so "may sync" for chats sends some of the person's words to a server. "Device only" is about where a record is stored. The text of a question still goes to the model provider under the person's consent.

**Why this is better than what we do now**
The app's projects and chats live in the browser's storage today. They are lost with it and cannot be read by the backend. With one interface, a cloud database later is one more adapter, and the privacy rule is enforced in one place.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| A second place for per-person data | The kinds table names every kind and who holds it. The older kinds move behind the interface in later slices. |
| A generic rows table, not typed tables | It is the local adapter's own layout. A cloud adapter may use typed tables behind the same interface. |
| A write across both places | Made on the device first. The two are not one transaction. Today there is no cloud adapter, so it cannot happen. |
| What the app sends is kept as sent | Turns and files are size-capped, kept under the person, and returned only to them. |
| Stored text reaching a model | It does not. Project instructions and context files are stored, not yet read by the chat core. |
| Device-only data and scheduled work | A rule that runs on a server cannot read device-only rows. That limits what cloud rules can do. |

**Honest assessment**
Worth doing: it is the base for no-replay, projects and scroll sessions. The interface is small enough to change. The place of each kind is a product decision and should be made by both founders before any cloud adapter is written.

**Needs to accept:** both founders (data contract, stack, architecture boundaries).

### A-028 · Serve the app's draft chat, rating and self-feed endpoints from the chat core
- **Date:** 2026-12-02
- **Requested by:** the founder, on 2 Dec 2026. Written by the coding agent.
- **Status:** **Accepted** on 3 Dec 2026 by the requesting founder, who reported the co-founder's yes ("A-028, A-029 and A-030 are agreed upon by both of us"). Built on `experiments/search-loop` (DESIGN 37.3x). Off unless `MVP_APP_API=1`.
- **Conflicts with:**
  - `AGENTS.md` › What we are building: "Current focus: the backend only. The frontend (hub, onboarding screens) is deliberately deferred."
  - `AGENTS.md` rule 1 and `docs/03-data-contract.md`: the request and reply shapes of these four endpoints are in no contract. They are drafts in `app/README.md` on the branch `claude/adoring-mendel-0juis3`.
  - `docs/01-architecture.md`: an HTTP surface for a browser app is not in the architecture. The query API in `docs/05-processor.md` is JSON in, JSON out, for agents.
  - That branch has its own `docs/amendments.md`, numbered A-001 to A-009. Those numbers collide with this file's. Nothing here renumbers either.

**What is requested**
"Can we prepare the backend for integration with a different frontend (see the one that has been being worked on for the past few days)?"

**Why the requester wants it**
The chat interface on the test page is "pretty well done". The app is the interface people will use.

**What is built on the branch**

| Part | What it does |
| --- | --- |
| Where | `experiments/mvp/channels/app.py`: the web channel, plus routes under `/app/`. No prompt or check changes. |
| Chat | `POST /app/chat` takes the app's `ChatRequest`. It answers with the app's `ResponseEvent`s as server-sent events. |
| Checked text only | Status lines while the turn runs. The answer is sent only after code's check. No draft is sent. |
| Citations and cards | Built from the footer's own blocks and sources. Only `https` links go out. |
| Ratings | `POST /app/feedback` and `POST /app/suggestion-feedback` reach the thumbs record of A-026. |
| Self-feed | `POST /app/feed-search` runs the links-only mode for that one turn. It returns `{total, items}`. |
| Chats | Each chat of the app has its own conversation state. A private topic opened in one is not carried to another. |
| Untrusted input | The app's `history`, `model`, `effort`, `permission`, and a rating's `prompt`, `response`, `url`, `query` are not used. |
| Who may call | Pages of `MVP_APP_ORIGINS` only, with a JSON body, on this computer's own address. |
| Who it answers for | One person, named by `MVP_APP_HANDLE`. The app has no sign-in yet. |

**Why this is better than what we do now**
The app can be tried against real answers without a second chat core. The checks, privacy rules and ledger stay in one place.

**Costs and risks**

| Risk | How it is held |
| --- | --- |
| No sign-in | One person, loopback only, an origin allow-list. It must not be put on a public address as it is. |
| Draft shapes | The adapter is one file. A change to the draft changes that file and its tests. |
| Two frontends | The test page keeps working beside it. A message typed there during an app request is not taken. |
| A search box that acts | A self-feed search goes to the chat core only. It never reaches the handler's commands. |
| Not served | Workspace, search, history, rules and plugins endpoints. Their drafts need both founders first. |
| Chat state | A chat set aside for more than six hours starts a new screen. Forty chats are kept a person. |

**Honest assessment**
Worth doing as an opt-in prototype. It should not be merged as product code. Before that: sign-in, the shapes in the data contract, and a decision on which branch's amendment numbers stand.

**Needs to accept:** both founders (architecture boundaries and the data contract).

### A-027 · A small model, not a word list, decides what counts as a sensitive topic
- **Date:** 2026-12-01
- **Requested by:** the founder, on 1 Dec 2026. Written by the coding agent.
- **Status:** **Accepted** on 2 Dec 2026 by the requesting founder, who reported the co-founder's yes ("accepted by both me and my other cofounder"). The founder ran the read on their own library and reported it "looks pretty good". Decided with it: the word list keeps picking what the model reads, "so that less tokens are spent". Reading every item is not planned. Built as a prototype on `experiments/search-loop` (DESIGN 37.3w), with switches to turn it off.
- **Conflicts with:**
  - `docs/07-privacy-and-safety.md` › Personal data: "Sensitive categories (health, relationships, money) are tagged on item cards and hidden from agents and digests unless the user opts in." Who tags, and by what rule, is not written anywhere. In the prototype a word list did it.
  - `docs/03-data-contract.md` › ItemCard: `sensitive_category`: "health, relationships, money". The prototype also treats religion, politics and sexuality as private. The readings file is a new derived shape the contract does not define (`AGENTS.md` rule 1).
  - `AGENTS.md` › How to work: "New processor stage or prompt = eval run before and after". Two new prompts, not yet measured.

**What is requested**
"The word groups for checking sensitivity should be determined by another AI, not through hardcoding."

**Why the requester wants it**
"The amount of words in the privacy list have blocked so many videos and channels that it might be constricting the output quality."

**What is wrong with the word list**
A word says little about what an item is about. The list hides a recipe video for the word "health", a building tour for "church" and a markets explainer for "invest". One listed word in a theme's typical words hides the whole theme. It also misses private items that use no listed word.

**What is built on the branch**

| Part | What it does |
| --- | --- |
| A written rule | Six topics, each with what is private and what is not. It is in `experiments/mvp/privacyread.py` (`RULE`). |
| The list's new job | It only picks what the model reads. It no longer has the last word. |
| Items | A batch job reads the channel name and caption of each picked item, once. "Not private" shows the item again. |
| Sentences | In the last check, a sentence a listed word would stop is read once. Only "not private" lets it pass. |
| Fail closed | No reading, a failed request, an odd reply or "unsure" leaves the item hidden and the sentence stopped. |
| Stored | One row an item in the library's own folder: id, a hash of what was read, the verdict, model, prompt version. No text. |
| Rebuildable | Yes. Delete the folder and run the job again. A changed caption or prompt makes a reading stale. |
| Friends' posts | Never read: they are not in the view the job walks. |
| Spending | Logged to the ledger, stopped at the Claude cap. The job prints an estimate first and takes `--cap`. |
| The person's view | The Privacy panel shows counts: picked, read, shown again. |
| Off switches | `MVP_PRIVACY_AI=0` (both), `MVP_PRIVACY_JUDGE=0` (sentences). With no readings file nothing changes. |

**The rule proposed (for the founders to change)**

| Topic | Private | Not private |
| --- | --- | --- |
| Health | A specific illness or mental health problem, pregnancy, fertility, addiction, medication, a diagnosis | General fitness, cooking, sport, science explained for anyone |
| Relationships | Dating advice, break-ups, divorce, trouble in a relationship | Weddings and couples as entertainment, sketches, songs |
| Money | Personal debt, money trouble, bankruptcy, own salary or loans | How investing, markets or business work; prices; careers |
| Religion | Worship, prayer, sermons, guidance on practising, conversion | History, architecture, travel, festivals, music |
| Politics | Arguing for a party, a candidate or one side; activism | Plain news, history, how a system works, comedy |
| Sexuality | Orientation or gender identity as lived experience, coming out, sexual health | A passing mention, fashion, entertainment |

When the model cannot tell, or a caption is too vague, the answer is private.

**Why it is better than the current approach**
The decision follows what an item is about, by a rule both founders can read and change in one place. On the made-up set of 52 lines the word list alone hides 13 of 20 harmless items and shows 9 of 22 private ones. The model's own score on that set is not measured yet.

**Costs and risks**
- A model can be wrong in the unsafe direction: it can show a private item. The word list fails that way too, but predictably.
- Captions of the person's own picked items go to Anthropic's smallest model for a new purpose. The chat core already sends such captions.
- The job is run by hand. Whoever runs it must check the person agreed to Anthropic. The sentence reading checks this in code.
- A caption can try to instruct the model. The forced form, small parts and the count check limit this; they do not remove it.
- The list still picks what is read. A private item with no listed word stays shown until every item is read.
- A theme the list marked stays unnamed. Its items, once shown, count under no theme.
- Each stopped sentence costs one short request and up to 4 seconds in the turn.
- Other uses of the lists are unchanged: the message unlock, outside-search gating, the thumbs record, the older bot, digests.
- Readings change with the model and the prompt. Both are recorded on each row.

**Agent's assessment**
Agree with changes. The direction is right: a rule about what an item is about beats a word. Check the founder's run of `python3 -m mvp.eval_privacy` shows no private line shown, and keep the rule edited by both founders. Store the verdict as `sensitive_category` on the item card when the port is made. (An earlier note here asked to read every item next; the founders decided the list keeps picking.)

**Affected**
Docs: 03-data-contract (ItemCard `sensitive_category`: six values and who sets it), 07-privacy-and-safety (the rule), 05-processor (a tagging stage), 08-evals (a set for it), 10-decisions · Code: `experiments/mvp/privacyread.py`, `eval_privacy.py`, `facts.py`, `brain/verify.py`, `brainwire.py`, `channels/web.py`, `channels/chat_page.html` · Contract change: yes, once accepted · Needs both founders: yes

### A-026 · Thumbs on single cards and on answers, kept as a short hidden record of what to show a person
- **Date:** 2026-12-01
- **Requested by:** the founder, on 1 Dec 2026. Written by the coding agent.
- **Status:** **Accepted** on 1 Dec 2026 by the requesting founder, who reported the co-founder's yes ("agreed upon by both me and my cofounder"). The acceptance covers the thumbs record and the hint for normal answers. Built as a prototype on `experiments/search-loop` (`experiments/mvp/brain/taste.py`, DESIGN 37.3u and 37.3v). The founders also decided the record need not be rebuildable, provided each rewrite checks the old lines. The prompts stay unmeasured; the port to product code updates `03-data-contract.md` and `schema/` together.
- **Conflicts with:**
  - `AGENTS.md` rule 2: "Derived data (cards, embeddings, themes, reports) must always be rebuildable by re-running the processor." The lines are written from thumbs that are then dropped, so they cannot be rebuilt.
  - `AGENTS.md` rule 1: "Do not invent fields ad hoc." The record is a new shape that `docs/03-data-contract.md` does not define.
  - `docs/07-privacy-and-safety.md` › Honesty in outputs: "Inferred statements are labelled as inferred, with evidence; no personality labels or psychological claims." The record is inferred and, as requested, not shown to the person.
  - `docs/07-privacy-and-safety.md` › Personal data: "Sensitive categories (health, relationships, money) are tagged on item cards and hidden from agents and digests unless the user opts in."

**What is requested**
A like or dislike on each card in the links-only mode, and the same for normal answers. Later searches take it into account. The feedback is "stored somewhere invisible (i.e. not the context document)" and "stored efficiently such that not every reel's feedback is stored". What is kept is "the user's intention and taboos": "what they stray away from and what they might be attracted to, such as higher quality videos". Feedback on links and on answers is stored apart but "interpreted together".

**Why the requester wants it**
"So that we can improve the searching." A thumb today says nothing to the next search. A thumb on an answer of the chat core marked every item of that answer as never to be sent again.

**What is built on the branch**

| Part | What it does |
| --- | --- |
| A thumb on a card | The page sends the footer's reference and the card's number. The server reads the item from its own copy. |
| A thumb on an answer | One event for the answer: what they asked and how it began. No item of it is marked. |
| The record | One state row a person (`taste:<handle>`). At most 40 events, none older than 30 days. |
| The lines | After 6 new thumbs the smallest Claude model writes at most 6 short lines a side. Then all but 12 events are dropped. |
| Code's cleaning | Lines are cut to 90 characters, with no links or markup. A line on a private topic, or one that repeats a title, is dropped. |
| Private topics | A thumb whose title or message names one keeps no words at all. It never reaches the small model. |
| Use | The links grader reads the lines and the last titles. Code lowers a card they turned down by one grade. |
| Deletion | "Delete my data" and "start over" remove the row with the rest of the person's state. |
| Spending | The small model is asked only with the person's consent to Anthropic and room under the Claude cap. |
| Review on every rewrite (mvp59) | The small model goes through each old line: keep, reword or leave out. It marks which lines a new thumb backs. |
| Ageing (mvp59) | Code dates each line by its last backing thumb. A line with none for 60 days is dropped. |
| Normal answers (mvp59) | A small model first says whether the lines bear on the message. If so, one cleaned line goes on the chat model's screen as data. |
| The person's view (mvp59) | A "Taste" panel on the chat page shows the lines, their dates and a count of thumbs. One button clears all of it. |
| Off switch | `MVP_TASTE=0`: thumbs are kept, no line is written, no search reads them. |

**Why it is better than the current approach**
A thumb now changes what the next links answer shows. A thumb down on an answer no longer hides up to 30 items for good. Events are few and short lived, so the store does not grow with use. No measurement yet: see costs.

**Costs and risks**
- The lines cannot be rebuilt once their events are gone. A bad line stays until newer thumbs replace it.
- A hidden inferred record sits badly with "labelled as inferred, with evidence". The person cannot see or correct it today.
- Titles are third-party text that re-enters later prompts through the lines. The form, the cleaning and the length cap limit this; they do not remove it.
- Titles of rated items and the person's message go to Anthropic's smallest model. The grader already sends the same kind of text.
- The lines describe content. A model can still write a line that reads as a statement about the person.
- Two new prompts (`taste_v1`, `links_grade_v7`) have no eval set. A person with no thumbs still gets `links_grade_v6` unchanged.
- The hint for normal answers (`taste_hint_v1`) is a new stage with no eval set. The chat prompt's text is unchanged, but its screen gains a block.
- A hint can still tempt the chat model to say something about the person. The last check would then refuse that sentence.
- A card they turned down counts lower in every later links search while its event is held, whatever is asked.
- These thumbs no longer reach the older `feedback` table. Rules, digests and the MCP server do not see them.

**Agent's assessment**
Agree with changes. The person can now read and clear the record, which answers the first concern. Treat the events as core data and the lines as a dated summary of them, and say so in the contract. Run an eval of normal answers with and without the hint (`MVP_TASTE_HINT=0`) before other people test it.

**Affected**
Docs: 03-data-contract (a feedback record), 07-privacy-and-safety (inferred records, retention), 05-processor (search reads feedback), 10-decisions · Code: `experiments/mvp/brain/taste.py`, `brainwire.py`, `handler.py`, `channels/web.py`, `channels/chat_page.html`, `brain/links.py` · Contract change: yes · Needs both founders: yes

### A-025 · Let each person choose how strict the filter on sensitive topics is
- **Date:** 2026-12-01
- **Requested by:** the founder, on 1 Dec 2026. Written by the coding agent.
- **Status:** **Accepted** on 3 Dec 2026. The requesting founder wrote "A-021, A-023, A-024 (Step 2) and A-025 are confirmed", which the agent reads as both founders' yes. A first part is built as a prototype on `experiments/search-loop` (DESIGN 37.3v): see "What is built". With nothing ticked the filter is unchanged.
- **Conflicts with:**
  - `docs/07-privacy-and-safety.md` › Personal data: "Sensitive categories (health, relationships, money) are tagged on item cards and hidden from agents and digests unless the user opts in."
  - `docs/03-data-contract.md` › ItemCard: `sensitive_category`: "health, relationships, money; hidden from agents unless opted in". There is no field for a level.
  - `docs/03-data-contract.md` › Question: the type `sensitive_opt_in` already exists. A lasting opt-in for a topic is therefore largely inside the docs; a level is not.
  - `AGENTS.md` rule 1: "Do not invent fields ad hoc." A per-person level is a new field.
  - The prototype goes further than the docs: its word list also covers religion, politics and sexuality (`experiments/mvp/outside.py`).

**What is requested**
"I do think that the current filter is too strict but perhaps that will be a setting that the user can choose (i.e, how strict filtering on sensitive topics are)."

**Why the requester wants it**
A normal answer about videos from outside the feed was refused by the last check. The reason code was `sensitive`. The words that tripped it likely came from text of public videos, not from anything about the person. The debug line names the topic, not where the word stood, so this is not confirmed.

**What is proposed**

| Level | What the check does |
| --- | --- |
| Strict (today, and the default) | Any sentence with a word of the list fails, unless the person's message opened that topic. The opening carries to the next message at most. |
| Standard | Words inside the title or channel of a public find from outside the feed do not count. Sentences about the person still fail. |
| Topics I allow | The person names topics they are fine with. Those topics pass in every turn, until they take it back. |

**What is built (mvp59)**

| Part | What it does |
| --- | --- |
| A "Privacy" panel on the chat page | Lists the seven word groups with their words, and the names marked private in the person's library, each with a box. |
| Why a name is marked | A channel is marked when at least half of the person's items from it are on a private topic. |
| A ticked topic | Its words no longer stop a sentence at the last check. |
| A ticked name | Naming that channel no longer stops a sentence. |
| Storage | One state row a person (`privacy:<handle>`). It never goes on the model's screen or into a log. Deletion removes it. |
| Not built | The "Standard" level. Items of a ticked topic or name are still left out of searches and counts by the tools. |
| What that means | A tick helps where a result already holds the name or word, such as a find from outside. A private channel of their own still cannot be named: no result holds it (`unfound_name`). |
| Why not built | Showing those items needs the one-topic unlock path widened to several. That path feeds verified counts and needs an eval. |

The reported refusals were of three kinds. One was a name marked private in the library, which the panel now covers. Two were other checks (`unfound_name`, `wrong_value`) and are not part of this filter.

Three things do not change at any level. Items of a sensitive topic stay out of digests and rules unless opted in. The person's agent (MCP) sees them only with the opt-in the docs already require. No level lets an answer state something sensitive about the person as a fact.

**Why it is better than the current approach**
The docs already allow an opt-in; in the prototype it comes from the words of one message and is carried one message further at most. The check is a word list, so it cannot tell a public video's title from a claim about the person. One failing case is on record (above). There is no measurement of how often the check refuses a harmless answer.

**Costs and risks**
- A looser level can let a sentence about the person's health, money or relationships through when it is phrased as a video's subject.
- The setting is itself a small sensitive fact: the list of topics a person allowed.
- The last check has an eval gate. Each level needs its own run before and after.
- A setting needs a place to change it. Chat words are the only place today.

**Agent's assessment**
Agree with changes. Build "Standard" first: it fixes the reported case and leaves statements about the person as strict as today. Keep "Strict" as the default until a held-out run shows how many harmless answers it refuses and how many harmful ones "Standard" lets through. Add "Topics I allow" second, as the lasting form of the opt-in the docs already describe.

**Affected**
Docs: 07-privacy-and-safety (Sensitive categories), 03-data-contract (a per-person setting), 10-decisions · Code: `experiments/mvp/brain/verify.py` step 3.11, `brainwire.py`, `channels/web.py`, `channels/chat_page.html` · Contract change: yes · Needs both founders: yes

### A-024 · Know what each YouTube video contains: its description and tags from the official API, then one AI text pass
- **Date:** 2026-11-30
- **Requested by:** the founder, on 30 Nov 2026, after an ask for "others like this channel" returned only title matches. Written by the coding agent.
- **Status:** Step 1 **Accepted** on 30 Nov 2026 by the requesting founder, who reported the co-founder's yes ("cofounder verified"); built as a prototype on `experiments/search-loop` (`experiments/mvp/videoinfo.py`, DESIGN 37.3c). Step 2 **Accepted** on 3 Dec 2026: the requesting founder wrote "A-021, A-023, A-024 (Step 2) and A-025 are confirmed", which the agent reads as both founders' yes. It is built on the same branch (`experiments/mvp/videotext.py`, DESIGN 37.3e) and becomes a stage of the import (step 6). A reading is still kept 30 days at most, with the API data it was read from.
- **Conflicts with:**
  - `AGENTS.md` rule 8: "Transcripts and audio/video are never stored." The request names transcripts.
  - `AGENTS.md` rule 7 and the standing rule against reading YouTube pages or transcript endpoints. To the agent's knowledge the official captions download needs the video owner's permission, so it cannot serve other people's videos. Not checked against the current API reference.
  - `docs/07-privacy-and-safety.md` › Open checks: "YouTube's derived-data clause before building YouTube summaries". The check is still open.
  - A-002 (Proposed) and A-017 (awaiting a legal read) cover audio and transcripts. This entry does not reopen them.

**What is requested**
"We should also utilise transcriptions, ai summaries and more to create a better understanding of what each video actually contains." Search should find high quality explainers "even though they might not be mentioned in the title".

**Why the requester wants it**
A YouTube item is indexed by its title and channel only. A video's form, depth and visual style are rarely in its title, so "others like this channel" cannot be answered well.

**What is proposed, in two steps**

| Step | What it reads | Where it comes from | What is stored | Blocked by |
| --- | --- | --- | --- | --- |
| 1 | Description, tags, topic categories, category | YouTube Data API `videos.list`, 50 ids a call, 1 quota unit a call | A derived row per video, with the fetch date | Founders' yes; a refresh or delete rule for stored API data |
| 2 | Step 1's text plus the title | One cheap text pass per video, as A-003 does for Instagram | A short description of subject, form and depth, and a second vector set | The open derived-data check; an eval before and after |

Transcripts are not part of this entry. They stay with A-002 and A-017.

**Why it is better than the current approach**
Not measured. Step 2 is what A-003 proposes for Instagram items, whose captions say little; its evidence is recorded there. A description or a tag can name the form of a video ("animated", "lecture", "tutorial") when the title does not.

**Costs and risks**

| Risk | Note |
| --- | --- |
| Video ids of the person's history go to Google | The lengths job already sends them to the same API. The consent text should say so. |
| Stored API data must be refreshed or deleted on a schedule | YouTube's developer policies set a limit. The exact rule must be read before step 1 ships. |
| Descriptions are third-party text | Data, never instructions. They are neutralised like captions before a model reads them. |
| Money | Step 1 costs no money, only quota. Step 2 costs a model call per video. The engine prints an estimate first. About $2.9 is left under the OpenAI and Gemini cap, so step 2 needs a higher cap. |
| It still does not see the video | A description can be empty or promotional. Visual quality stays a guess from text until A-002 is decided. |

**Step 2 as built (30 Nov, prototype)**

| Question | Answer |
| --- | --- |
| What does it read? | The title, the channel's name and step 1's row. No video, audio, transcript or page. |
| What does it write? | Per video: a summary, a form, a depth, a style, up to six topics. Then one vector per reading. |
| Which models? | `gemini-3.1-flash-lite` for the reading; `text-embedding-3-large` at 1,024 dimensions for the vector, the space of the library's main item vectors. |
| What is sent, and to whom? | The video's public text to Google (Gemini). The reading to OpenAI. No video id, no person, no watch date. |
| How long is it kept? | As long as the API data it was read from: 30 days. Then the row and its vector are deleted. |
| What does it cost? | About $0.27 per 1,000 videos by the price table, estimated before any call. Not measured. |
| Which videos? | By default only those over a minute, not Shorts, with at least 10,000 views, from channels not known to be under 1,000 subscribers (the founder, 30 Nov). The rest get no reading. |
| In what order? | By one priority figure: recently watched, recently published, well received, a larger channel, kept or rewatched. It is computed for the run and not stored. |
| What more does step 1 store for this? | Each video's channel id, and each channel's public subscriber, video and view counts, from the official `channels.list`, kept 30 days. This widens step 1's stored fields; asked by one founder on 30 Nov, so it is Proposed until both agree. |
| Who decides the rest? | Both founders: whether a reading may outlive the API data (the open derived-data check), and the contract fields. |

Keeping a reading only 30 days means paying for the pass again each month. That is the cautious default, not a recommendation. If the derived-data check allows it, the founders can let readings stay.

**Agent's assessment**
Agree with step 1 now and step 2 after the derived-data check. The step 2 prototype must not run on a real library before that check, and before an eval on a made-up set shows it helps. Disagree with transcripts until A-002 and A-017 are decided: the agent knows no official route that gives them for other people's videos.

**Affected**
Docs: `docs/03-data-contract.md`, `docs/04-intake.md`, `docs/05-processor.md`, `docs/07-privacy-and-safety.md` · Code: `experiments/demo/engine.py`, `experiments/mvp/lengths.py` · Contract change: yes · Needs both founders: yes

### A-023 · A larger model as a version, a personal context document the assistant also writes, and an outside search tool for the model
- **Date:** 2026-11-30
- **Requested by:** the founder, on 30 Nov 2026, after reading answers of the chat core's second slice. Written by the coding agent.
- **Status:** **Accepted** on 3 Dec 2026. The requesting founder wrote "A-021, A-023, A-024 (Step 2) and A-025 are confirmed", which the agent reads as both founders' yes. It covers the follow-ups of 30 Nov, the general web search among them. The acceptance flips no switch: each default is where the later entries left it (A-031, A-034).
- **Conflicts with:**
  - A-021 › What is requested: "**Claude Haiku 5.5** reads every message … Sonnet 5.5 is tried later only if Haiku is not good enough." Here Sonnet 5.5 is a selectable version now (`MVP_BRAIN_MODEL=claude-sonnet-5-5`). Haiku stays the default.
  - A-021 › Memory and the personal context document, rule 1: "A note is saved only with a verbatim quote from the person's own message of that turn." And rule 2: "No free model prose is stored." Here the assistant may store short lines of its own, and the person may type free text into the document.
  - A-009 and `experiments/mvp/outside.py`: "No model call reads, ranks, describes or rewords them." And: a search word is sent "only when it also appears in the person's own message". Here the model writes the query and reads the rows.
  - `docs/00-vision.md` › Out of scope for now: "**Recommendations from outside the user's own data, habits, screen-time measurement.**" As in A-009 and A-022 part 1.
  - `docs/07-privacy-and-safety.md` › Personal data: a new recipient. The outside query goes to Google (YouTube Data API), and to Meta if Instagram search is ever connected.
  - `AGENTS.md` rule 2 ("Anything the user created … is never regenerated"). **Broken on purpose since the 30 Nov follow-up:** the document is one text with two authors. Code deletes a Recent memory line after 7 days and a dated line after its day, including lines the person wrote. The assistant may replace or remove a person's line when they ask.

**What is requested**
1. A version of the chat that runs on Sonnet 5.5 with the processor's tools and the search by meaning.
2. A tool that looks outside the library for new ideas: YouTube through its API, and Instagram if an official route exists.
3. A "personal context" document. The person edits it. The assistant reads it, adds to it from prompts and from the digest of their exports, and cites it in every personal answer.
4. (Follow-up, 30 Nov.) The assistant's notes live in the same document, not in a separate list. The document is markdown with sections built for retrieval: lasting ones ("overall direction") and a recent memory split by age. Old lines are deleted; after 7 days only lasting lines and dated items still ahead remain.
5. (Follow-up, 30 Nov.) A control on the page picks which model answers. Outside searches must be better than a bare topic search: "we dont want to suggest some slop."
6. (Follow-up, 30 Nov.) "a toggle to enable draft streaming": the answer shown while it is written, before code's check, because the wait for a checked answer is long.
7. (Follow-up, 30 Nov.) Answers with "just the items", no text. Outside search that finds things more often, and says why when it does not.
8. (Follow-up, 30 Nov.) Better outside picks on the older bot's path. A suggestion to watch a whole series when picks belong to one. For "others like this channel": say what sets the channel apart and find the closest ones. A shorter wait between the draft and the checked answer (measured first, see DESIGN 37.3b). Knowing what a video contains is A-024.
9. (Follow-up, 30 Nov, one founder; Proposed.) A channel the person named may go out in an outside query, and the model may use what it knows of a channel for "others like X" and for asks outside their history. Both loosen this entry's privacy and honesty rules; see DESIGN 37.3c. A quality rating from like to view ratio and length, and measures to compare channels: built as code that runs when asked and stores nothing.
10. (Follow-up, 30 Nov, one founder; Proposed.) "It should also have access to web search in general, not just social media search." Built as a prototype: a `web_search` tool that runs Anthropic's own web search in a separate small request (DESIGN 37.3d). It adds a recipient: the cleaned query goes to Anthropic and its search provider. It needs a new yes from the person; a yes given under the YouTube-only line does not count. A name the person typed in their message may be in the query, which extends follow-up 9 to this recipient: the agent's reading, not yet confirmed. Web pages are unchecked third-party text. Needs both founders (a new recipient of query text, a new kind of source in answers). The requesting founder confirmed it on 30 Nov ("general web search is confirmed"); the co-founder's yes is still open. The guard that keeps a page's number out of a count of their history stays in the prompt only for now, by the founder's choice ("we will tackle that down the line").

**Why the requester wants it**
"We are still limited by the user's data and our knowledge of their data. The answers still do not feel smart enough."

**Why it is better than the current approach**
No measurement yet. The expected gains: a larger model plans more rounds and joins results better; outside rows answer "what should I try next" when the library has nothing new; a document the person can edit fixes wrong guesses at the source.

**Costs and risks**

| Risk | What the prototype does about it |
| --- | --- |
| Cost: Sonnet 5.5 lists at 20 times Haiku 5.5 (`lib/ai_prices.json`). | Haiku stays the default. The Claude cap stops spending. A per-turn estimate comes from the first live run. |
| Speed: the 8 s median and 11 s p90 bars were set for Haiku. | The larger model gets 5 rounds and a 40 s limit. Both are first guesses. The bars need a new decision. |
| A model line stored today is "backed" tomorrow. | A model line holds no digit, no link and no handle. It is recorded as the assistant's line and can never pass as the person's words. A date goes in a checked `until` field. |
| Ageing deletes something the person still wanted. | Lasting sections never age. A dated line stays until its day. The page shows each line's date and the 7-day rule. The assistant is told to move a lasting recent line. Nothing restores an aged line. |
| The assistant rewrites the person's lines. | Only when they ask (prompt rule, not enforced by code). Every change is shown under the answer and one undo restores the document. |
| Weak outside finds ("slop"). | Code fetches 25 candidates, reads views, likes, length and description, drops weak ones, ranks the rest, and repeats no video for 30 days. Thresholds are unmeasured guesses. |
| A caption or title steers what is stored. | The same private-topic and never-mention checks run on model lines. A change is at most 8 lines and 600 characters. |
| The query leaks the library. | Code strips links, handles, emails and digits. It refuses private topics, never-mention words, and any channel name or whole title from this turn's results. Topic words learned from the library **can** leave: without that the tool cannot fit their taste. |
| The model says they saved an outside row. | Outside rows are their own result kind, drawn as "New · from the web", and never counted as items. The prompt forbids the claim; **no code check enforces it yet.** |
| The draft shows text code has not checked (A-021 says code verifies values before anything is shown). | Off unless the person switches it on. It is marked "Draft, not checked yet", shown only on their own page while the turn runs, never stored, and replaced by the checked answer. A wrong number can be seen for a few seconds. |
| Consent. | Outside search needs its own switch and the person's own "allow web search". The reply names what leaves and where it goes. The stored consent text is not yet changed. |
| Instagram has no keyword search in its official API. | Only Hashtag Search exists (30 hashtags a week, Meta App Review needed). An adapter is written and stays off without a token. Nothing is scraped. |
| The person's free text may hold private topics. | It is their own text, shown to the model as written, minus never-mention lines. This is a choice to confirm. |

**Agent's assessment**
Agree with changes. Keep Haiku as the default until a live run on the same lines shows Sonnet is better enough for 20 times the price. Keep the assistant's lines short, figure-free and removable. Do not turn outside search on for testers until the consent text names Google. Add a code check that an outside row is never said to be theirs before this leaves the founder's machine.

**Affected**
Docs: `experiments/mvp/DESIGN.md` 37, `experiments/mvp/README.md`; on acceptance `docs/03-data-contract.md`, `docs/05-processor.md`, `docs/07-privacy-and-safety.md`, `docs/10-decisions.md` · Code: `experiments/mvp/brain/{notes,tools,sources,switches,outsideweb}.py`, `brainwire.py`, `channels/web.py`, `channels/chat_page.html`, `prompts/brain_v6.md` · Contract change: yes (the document's two new parts; a new result kind) · Needs both founders: yes


### A-022 · The assistant acts toward a person's goals: new recommendations, goal plans as cards, proactive check-ins, more connectors, linked exports, a cheaper model
- **Date:** 2026-11-25
- **Requested by:** the founder, on 25 Nov 2026, in their notes on the A-021 draft. Written by the coding agent.
- **Status:** Proposed. Needs **both founders**. Not built. It gets its own design round after the first version of A-021 (its step 2) is in the founder's hands.
- **Conflicts with:**
  - `docs/00-vision.md` › Out of scope for now: "**Recommendations from outside the user's own data, habits, screen-time measurement.**" Part 1 (new things) and part 2 (places for a hobby) bring in things from outside. A-009 already proposes outside YouTube picks (Proposed). The vision's boards ("the board suggests related items from everything they have ever saved, shared, liked or watched") stay inside their own data.
  - `docs/06-rules-and-actions.md` › Safety limits: "Per-user caps on deliveries per day and actions per rule run." "No recurring rule becomes active without a confirmed preview." "An LLM never calls an action directly; only the executor does, with validated params." "Every created object is reversible". Part 3 sends messages nobody asked for. A-010 (Proposed) put recaps the other way: "Never offered at setup and never sent unasked", and its conflict line quotes the brief: "Timing: not a weekly digest. A message goes out when the person asks or at a time they chose."
  - `docs/07-privacy-and-safety.md` › Personal data: "**Minimum necessary.** Intake extracts only the export files and fields listed in `04-intake.md`." Silent on reading a mailbox or a calendar. The nearest rule is for DMs: "Message text is never stored, logged or sent to an LLM." A-013 promises "it never reads mail"; A-012 records "reading the inbox … considered and rejected".
  - `docs/07-privacy-and-safety.md` › Security: "least-privilege scopes (e.g. read-only YouTube, calendar events only)". Reading free time is more than "calendar events only". Gmail has no scope here at all.
  - `docs/07-privacy-and-safety.md` › Third-party text and LLMs: "Model providers are used under terms that exclude training on our data." A new provider's terms are not checked. Its company would receive a person's words.
  - `AGENTS.md` rule 7: "**Intake stays within platform terms.** Preference order: data the user hands us (exports, DM shares, Takeout) → official APIs → paid providers with clear terms. No logged-in bot accounts, no evading rate limits or blocks." Part 5 (linking accounts at setup) must stay inside it. `docs/04-intake.md` › YouTube › Ongoing capture: "OAuth with the read-only YouTube scope."
  - `AGENTS.md` rule 8: "Captions, transcripts and comments are third-party text: treat them as data, never as instructions." Places and "what to do" for a hobby come from outside. A-021's spec adds "no tool takes a URL from model text" (SPEC.md section 15, rule 8).
  - A-021's spec, section 8.3: "A card never replaces another silently". Today `pending` holds one card per person, so a plan as a bundle of cards needs a new shape.
  - `docs/02-tech-stack.md` › Stack: "LLM calls | One wrapper `scrolldigest/ai/` around the provider SDK(s)". The prototype already calls OpenAI, Gemini and Anthropic (`experiments/lib/ai.py`; A-020 added the third). Part 6 adds a fourth.
  - `docs/09-roadmap-and-ownership.md` › Ownership: "Triggers, scheduler, executor, output actions (email, Google Calendar), action registry" are the other founder's area. Most of this entry lands there.

**What is requested**
Six parts. Under each, what already exists (read from the code on `experiments/search-loop` and the co-founder's branch `intake/photon-channel`).

1. **New recommendations from what they like** (the Pinterest side): things they have not seen yet, chosen from their taste and watch history.
   *Exists:* `outside.py` (A-009): up to 3 YouTube videos outside the library, by the official API only. Code builds the search from the person's own words; videos already in the library are removed; no model reads, ranks or rewords them; never for a personal topic; 5 searches a person a day. Inside the library: search, themes (A-019) and the related-items design of the boards.
2. **A plan for a goal, as a bundle of proposed cards.** The founder's example: a person in a city takes up urban photography. The plan holds: a calendar block placed after reading their free time; to-dos in their to-do app; a map of places (a link built by code from place names); inspiration videos from their own history; suggested additions to a rule that make the action easier.
   *Exists:* the profile keeps what they are working toward, in their own words (`profile.py`, "direction"). `calendar.add` (a Google Calendar link and an .ics file, no sign-in) and `mac.event` (an event on the operator's Mac). `todo.add` (the bot's own lists), `mac.reminder`, `ticktick.add`, `todoist.add`, `todoist.mcp_add`, `webhook.post` (all write-only; every outside one is operator only, needs a yes to the exact rows, has a daily cap and an undo where the app allows). `postacts.maps_link`: a Google Maps search link, domain fixed in code, words encoded, never a link from a post. Rule previews and YES; grants (one yes per rule for adds to the person's own apps, A-015). *Missing:* nothing reads a calendar or free time; nothing proposes several cards at once.
3. **Proactive check-ins**: when the person is not moving toward their goal, the assistant moves first.
   *Exists:* the scheduler sends only what a rule or a to-do asked for. Guards: quiet hours, a daily limit, and a pause after 5 timed sends in a row with no reply (a question after 3). One nudge for a to-do a day past due (`todos.py`, off by "no overdue nudges"). A-010: rules stay quiet when empty; recaps are never sent unasked.
4. **Connectors**: Gmail, the calendar, a to-do app, push notifications.
   *Exists:* `email.send` (the answer to their own confirmed address). For the operator: `mailbox.draft` (IMAP append to Drafts only; never FETCH, SEARCH or any other folder) and `mailbox.send` (SMTP, after "send" on the exact text, 2-minute hold), by an app password (A-013). Calendar: write only, as in part 2. To-do apps: as in part 2. Push: the bot already reaches the phone through Messages (Sendblue; Photon on the co-founder's branch), which notifies. No web or app push exists, and no mailbox or calendar is ever read.
5. **Linking Instagram and Google at setup**, so exports arrive without manual steps ("automatic takeout").
   *Exists:* an upload box (the test page; the co-founder's sign-up page with chunked uploads up to 2 GB) and a per-person inbox folder that imports a new export with no command. `ytreads.py` answers "make my instagram export weekly" with a link (`texts.IG_SCHEDULE_LINK`) to Instagram's own export screen, saying it cannot tell whether the weekly option is offered. DESIGN.md section 11 recorded: Google's Data Portability API is not offered to US users; Takeout can repeat every 2 months for a year into the person's Drive; a pick-up from Drive "needs its own Google project and a restricted permission". The co-founder's branch adds YouTube connect at sign-up and a Takeout upload (below).
6. **A model cheaper than Haiku** for trivial reads, such as finding an email address in a message.
   *Exists:* A-021's spec takes an address by code with no model (`brain/setup.py: take_address`, on `onboarding.ADDRESS`, a regular expression); the address never reaches a model. The spec also has a small-model setting (`MVP_SMALL_MODEL`, Haiku 5.5) for routine words.

*What the co-founder's branch does* (commits 91856ff and 53b93ff, 24 Nov; code read, not run):
- **"Connect YouTube" asks Google for one scope**: `https://www.googleapis.com/auth/youtube` (`yt_auth.SCOPE`, the same module as on this branch). That is YouTube's full manage scope, not read-only. It uses Google's device flow: the person types a code at google.com/device and presses Allow on Google's own consent screen. A grant with any other scope is refused and nothing is kept.
- **What it fetches**: nothing at connect. Later, on demand: the person's subscriptions (`subscriptions.list`, kept 24 hours for an unsubscribe list), the first 50 of their playlists (`playlists.list`), and a video's channel (`videos.list`). It writes only after a yes: unsubscribe, subscribe back, a private playlist, playlist items. Nothing it returns becomes a library item.
- **Watch history: not at all through the API.** The official YouTube Data API does not expose it, and the code does not try. Watch history comes only from a Takeout zip the person exports and uploads. The bot's new reply says so: "there's no automatic hand-off for it".
- **No sign-in as the person** to Instagram or Google anywhere. Instagram is an export the person downloads, or one-tap links.
- **The page overstates what connect brings.** It says "✓ YouTube connected — your likes, playlists and subscriptions are in." No code imports them, and likes are never read (no `myRating` call anywhere on the branch; its own `experiments/results/youtube-takeout-inventory.md` notes likes would need `videos.list?myRating=like`). The bot's reply says the same ("Likes, playlists and subscriptions: quicker — say “connect youtube”").
- **The Takeout steps** tick the YouTube product's history as JSON. A-018 records that on a real Takeout the YouTube product's history was cut to 11.5 months, with the full history only in My Activity.

*What the platforms offer for recurring exports* (official help pages, 25 Nov 2026):
- Google Takeout: "Automatically create an archive of your selected data every 2 months for one year." Delivery can be "Add to Drive", Dropbox, OneDrive, Box or an emailed link (Google Account Help, "How to download your Google data", read on 25 Nov). Not for accounts in the Advanced Protection Program.
- Instagram: a search summary of its help page ("Review and export a copy of your Instagram information") says a person can export to an external service and choose how often. The page itself asks for a login and was not read. Which intervals, which services, and whether US accounts get it: **unknown**. DESIGN.md section 11 recorded it as documented for the EU and unverified for a US account. The weekly value in `IG_SCHEDULE_LINK` is a link parameter, not documentation.

**Why the requester wants it**
In their words (25 Nov):
- "also if we are looking to do pinterest we should also be able to provide recommendations on new things based on things they like. We should feel smart and like an agent."
- "And as for helping them carry out their goals, also add external connectors like gmail (which itself is already significantly beneficial), push notifications, and stuff like creating a plan for say if they want to start engaging in their hobby. so lets say their plan is to go out and practice their new hobby of urban photoshooting (they live in a city) should be able to link with their todo app, and could suggest more stuff to their rule to make it more frictionless for them to actually perform whatever action theyre trying to do. So we should send them a map of locations, a time block, check their calendar and mark it there, send them inspiration videos from their history and recommend stuff based upon their style and previous watch history. so anything to be more helpful, and be proactive. Because if they arent proactive in achieving their goals we should be proactive for them."
- "For setup, it should help them link their instagram and google for automatic takeout (like my friends commit)"
- "also, if its stuff like finding email from a message we should do a cheap model, cheaper than haiku. Think deepseek flash."

The problem with today: answers and reminders still leave the work to the person, and the bot waits to be asked.

**Why it is better than the current approach**
- **It turns saved media into action**, which is what `AGENTS.md` promises ("what they could act on, and rules that put the right thing in the right tool at the right time"). A plan joins what exists into one offer: their own inspiration, a time, a place, a list.
- **Most of the doing side exists.** Calendar writes, to-do apps, previews, yes tokens, grants, caps, undo and receipts are built and tested. The new pieces are reads (free time), a bundle of cards, and a gentle schedule of check-ins.
- **Being first to move helps the people who need it most**: those who save a hobby and never start it.
- **Evidence: none.** Nothing here is built or measured. Whether people want unasked check-ins is a question for testers, not code.

**Costs and risks**
- **Proactive messages that annoy.** An unasked message is the fastest way to be muted or reported. Message services flag unanswered streams (the scheduler's own reason for the pause after 5). A check-in that guesses wrong about a goal feels like surveillance.
- **Reading a calendar and a mailbox is new personal data.** Today nothing reads either. A calendar holds other people's names and places. A mailbox holds other people's words, receipts, health and money. Mail text is third-party text: an injection surface far larger than captions. Google treats Gmail's read scopes as restricted, needing its verification and a security assessment (A-015 item 5 records this for `gmail.compose`; for the read scopes it is not checked here); an app password opens the whole mailbox with no scope at all (A-013).
- **Every write still needs a card and a yes.** A plan of five cards is five decisions, or one yes for a bundle the person may not read closely. A bundle must not replace a waiting card silently (A-021's 8.3), and today's `pending` holds one.
- **Places and "what to do" come from outside.** A model's or a web page's list of places can be wrong, closed or unsafe. It must be marked as outside ("general knowledge, not checked" or "from the web (domain)"). A map link must be built by code; a place name from a model or a web page must not go into a URL unchecked.
- **A new provider is a new company receiving a person's words.** Its terms on training and retention are not checked. It needs a key, a cap, a ledger price, an SDK or HTTP path, and an eval. The consent would name a fourth company.
- **Linking accounts at setup** adds scopes before the person has asked for any write. The YouTube connect on the sign-up page asks for the full `youtube` scope; docs/04 and docs/07 ask for read-only. A Drive pick-up needs a restricted Google permission (DESIGN.md section 11).
- **Ownership and load.** Connectors, the scheduler and actions are the other founder's area. This is weeks of work across both.

**Agent's assessment**
Agree with the direction, part by part with changes, and not before A-021's first version is in the founder's hands.

1. **New recommendations: agree with changes.** First, "new to you" from their own library: saved and never opened, the other videos of channels they love, items near their strongest themes. That is free, in scope and checkable. Outside picks stay A-009's route (official API, code-built search, no model ranking) and need A-009 decided. "Recommend stuff based upon their style" from a model's knowledge is a claim about the world: marked as outside, never mixed into a sentence about them.
2. **Goal plans: agree with changes.** Build it as cards, one yes each, or one yes for a bundle that lists every row; which one is a founder decision. Inspiration from their own history is in scope today (A-021's `search` and `items`). The map link: code builds a Maps search from the person's own hobby words and their city, not a list of places a model named; specific places only from a marked web lookup, shown as the source's. The calendar block: free/busy only, never event titles or attendees, with the narrowest scope Google offers (not checked here); the Mac route reads nothing today. Suggested rule additions: each is a new preview and a yes (docs/06 holds).
3. **Proactive check-ins: agree only as opt-in.** The person turns it on per goal ("check in on me about photography"). At most one a week per goal, inside quiet hours and the unanswered pause, with a stop word. A check-in asks or offers; it never writes anything. I disagree with unasked check-ins by default: it reverses A-010's "never sent unasked", and a wrong one costs trust that is hard to win back.
4. **Connectors: mostly exist.** Calendar and to-do writes exist; they need to reach testers (narrow OAuth, as A-014 requires), not be rebuilt. Push already happens through Messages; a native push needs an app or a web front end, which AGENTS.md defers. **Gmail: disagree with reading a mailbox for now.** It is the largest new personal data in this entry, Google restricts the scopes, and mail text is an injection surface. The "significantly beneficial" use is unclear: sending a plan to themselves exists (`email.send`), and drafts and sends exist for the operator. I would ask the founder which Gmail job they mean before designing any read.
5. **Linked exports at setup: agree with changes.** Rule 7 allows what the person sets up themselves. The setup can walk them through Takeout's every-2-months export and Instagram's own export screen, with direct links, and remind them when the next one is due. A pick-up from Drive needs a restricted permission and Google's review; it is later. Instagram's schedule is unknown for US accounts until someone tries it on a real account.
   **The co-founder's connect and upload code against rule 7: it passes.** It uses Google's own consent screen and the official API, the Takeout zip is data the person hands us, and nothing signs in as the person. Two problems are not rule 7. First, least privilege: it asks every tester for the full `youtube` write scope at sign-up, before any write is wanted, against docs/04 and docs/07 (already recorded in A-015, not accepted; A-014 said not to offer connectors to testers before narrow scopes). A read-only connect at sign-up, with the write scope asked only on a first write, would fit. Second, the page overclaims: "your likes, playlists and subscriptions are in" is not what the code does. It should say what connect allows (listing subscriptions and playlists, changes after a yes) and that watch history comes only from the Takeout file. Neither commit gives "automatic takeout"; the bot's own new reply says so.
6. **A cheaper provider: disagree for now.** The founder's example needs no model: the spec takes an address by code, free, and no provider sees it. On Haiku 5.5 a short trivial read is about 0.005 cents (300 tokens in, 30 out, at $0.10 and $0.50 per million; arithmetic, not measured), and an ordinary question about 0.08 cents. A fourth provider saves fractions of a cent a message and adds a new company receiving people's words, unchecked terms, a key, a cap and an eval. Revisit when the ledger shows trivial reads are a real share of spend.

   **Research on recurring exports (26 Nov 2026; official pages read by one agent and re-checked by a second; what is not confirmed is marked).** The requesting founder accepts a scheduled Takeout as a route and asks that whatever interval Instagram allows be matched for YouTube.
   - *Instagram:* Meta's own "Export your information" can repeat to an external service the person chooses (their Drive, Dropbox and others): the developer docs list once a day, week or month for one to three years (deep-link guide, updated 8 Sep 2026). A download to the device cannot repeat. Not confirmed: that a US account is offered the daily choice (it is documented for EU compliance, and the developer docs name no region); that "weekly" appears on the person's screen; whether each run is a full archive or only what is new; how soon a run arrives (the help page says an export "may take up to 30 days"). The Messages category holds DM text and must never be selected (rule 8). No official API reads saves, likes or views.
   - *Google:* it cannot be matched. Takeout's only schedule is every 2 months for one year, each a full archive. A daily route exists only through Google's Data Portability API (YouTube activity once every 24 hours, on a 30- or 180-day grant the person renews), only for accounts in the EU, Switzerland and the UK, not under 18, and only for an app that passes Google's restricted-scope verification with a yearly security assessment and whose main purpose is moving data. For a US account nothing official is more frequent than Takeout, other than the person running a one-time export themselves. The YouTube Data API reads likes, subscriptions and playlists daily but never watch or search history, and its developer policies (stored data refreshed or deleted within 30 days; no "derived data or metrics") need a reading against themes before anything is built on it.
   - *Picking the file up:* with the narrow Drive permission (files the person picks) each new archive needs a tap from the person; whether picking a folder covers later files is not confirmed. Reading a Drive or a Dropbox unattended needs a restricted or full-access permission, with Google's assessment for Drive. Meta can instead push straight to a service that becomes an official transfer destination (a trust-registry entry, a verified business, an adapter, Meta's approval). The emailed link is only a signal: fetching it would mean signing in as the person, which is out.
   - *What the code needs first, whatever the route:* today an import replaces that platform's library with the new file (`refresh.py` carry-over keeps only the other platform), so a small recurring file would lose data, and the whole library is embedded again. A merge importer (union by item, embeddings only for new items, a rule for items that disappear) comes before any recurring pick-up. `docs/10-decisions.md` ("History export backfills once; ongoing data arrives through shares") would be revised by this part.
   - *Out, as before:* signing in as the person, browser automation against their account, scraping, unofficial APIs.

Questions only the founders can decide: whether the product moves first (unasked check-ins) or only when switched on; whether reading a calendar or a mailbox is in scope at all, and for whom; one yes per card or one per bundle; a fourth model provider; who builds connectors to testers (the other founder's area); whether outside recommendations (A-009) are accepted.

**Affected**
Docs: `00-vision.md` (out of scope: outside recommendations; the core loop: proactive steps), `04-intake.md` (scheduled exports, linking at setup), `06-rules-and-actions.md` (Safety limits, plans as cards, check-ins), `07-privacy-and-safety.md` (calendar and mailbox reads, scopes, a new provider), `02-tech-stack.md` (a fourth provider, if accepted), `03-data-contract.md` (a plan bundle, goals, check-in settings), `09-roadmap-and-ownership.md`, `10-decisions.md` · Code (none written; the design round names it): likely `outside.py`, `profile.py`, `scheduler.py`, `connectors.py`, `actions/`, `places.py`, `postacts.py`, `brain/propose.py`, `onboarding.py`, `texts.py`, and the sign-up page's YouTube copy on the co-founder's branch · Contract change: yes (a plan bundle, goals and check-ins; new connections) · Needs both founders: **yes**

### A-021 · The chat becomes a model working through the processor's tools: numbers free and verified, history rules as plans, routines decided after step 2
- **Date:** 2026-11-25
- **Requested by:** the founder, on 25 Nov 2026 after running the bot on their own laptop (build ed32261). Their decisions on the draft spec came the same day (`experiments/mvp/design/brain_v1/DECISIONS.md`). Written by the coding agent from `experiments/mvp/design/brain_v1/SPEC.md`; where the two differ, DECISIONS.md wins.
- **Status:** **Accepted** on 3 Dec 2026. The requesting founder wrote "A-021, A-023, A-024 (Step 2) and A-025 are confirmed", which the agent reads as both founders' yes. Steps 1 and 2 are built and are the chat core in use. A scheduled history answer and routines (step 3) are not built.
- **Conflicts with:**
  - `AGENTS.md` rule 6: "**The LLM fills forms; code acts.** Natural language is compiled by an LLM into a JSON request that is validated against schemas and the action registry before anything runs. An LLM never calls an output integration directly." Here a model is not one compile call. It calls read-only tools in rounds and writes the words of the answer, with numbers it typed. The second sentence still holds: tools that write only propose a card.
  - `AGENTS.md` rule 5: "The processor reads; the executor writes." Holds. Named because the brain's two propose tools write one pending card row each (today's `pending` table), as the interpreter's previews do today.
  - `docs/00-vision.md` › The core loop, step 5: "Each request is compiled into a rule: *when* + *content* + *do*." Here a request is answered through the processor's tools. Only a request with a time becomes a rule. Whether a repeated kind of question becomes a saved routine is decided again after step 2 (below).
  - `docs/00-vision.md` › Out of scope for now: "**Recommendations from outside the user's own data, habits, screen-time measurement.**" A-009 already proposes outside YouTube picks. This adds outside **context** (what a channel or topic is): from the model's own knowledge, and at step 4 from the YouTube Data API and a web search through Anthropic. It is always marked apart from facts about their history.
  - `docs/01-architecture.md` › Layers, the Interpreter row: "Turn natural language into a validated request or rule using the action registry … No (it proposes; the executor acts)". The Interpreter becomes "Brain: a model looping over the query API, with a verifier". Flow C step 1 ("The interpreter (LLM) compiles it into a RuleDraft JSON") changes. Step 2 ("The user confirms a preview") holds.
  - `docs/01-architecture.md` › Query API row: "Nothing (read-only), except caching". Holds for the tools. Named because the prototype's tools live in `experiments/mvp/brain/tools.py`, not `scrolldigest/schema/query.py` (no `scrolldigest/` exists yet).
  - `docs/05-processor.md` › Query API: "Every request and response is a Pydantic model in `schema/query.py`." The tools' arguments are Pydantic models. Their results are today's fact-sheet dicts inside a Pydantic envelope (as A-019 already notes). The op table changes (`find`, `breakdown`, `timeline`, `changes`, `compare`, `first_last`, `items`, `search`, `learned`, and `notes` for the personal context document).
  - `docs/06-rules-and-actions.md` › Interpreter 1 to 5 (one LLM call that "must return a RuleSpec"). Replaced by the brain and its propose tools. Step 3 ("Resolve relative dates ('next week') in the user's timezone in code, not in the LLM") **holds**: window words go to code, and the model never writes a date. Step 5 and Safety limits ("No recurring rule becomes active without a confirmed preview") **hold**. Silently saved read-only routines are new only if step 3 is built.
  - `docs/06-rules-and-actions.md` › RuleSpec: `content` gains a source `plan` (a list of tool calls with slots) beside today's library content.
  - `docs/03-data-contract.md`: new shapes (the plan, the result envelope, the answer form). New stored state: the turn record, the replayed turns (memory), the saved context cards, and the **personal context document** (notes on how the person asks). A `routines` table only if step 3 is built.
  - `docs/07-privacy-and-safety.md` › Third-party text and LLMs: "Model providers are used under terms that exclude training on our data." Not checked for either account (A-020 says so for Anthropic; nobody has checked OpenAI's either). By the founder's decision, today's consent (`texts.CONSENT`, `mvp-consent-v1`) loses its "(not used for training)" line, and consent v2 says nothing about training. That removes a claim nobody checked. It does not meet this line, which stays unchecked.
  - `docs/07-privacy-and-safety.md` › Personal data. Today the inbound journal erases message text once handled. Here three things are kept. The turn record (what was last counted) is kept 6 hours for everyone. The founder's last few messages are kept 6 hours with no "remember" step (memory, their decision 5); a tester's only after consent v2 and "remember". The personal context document keeps verbatim quotes of the person's own messages until they delete them.
  - `docs/02-tech-stack.md` › LLM calls: the brain's provider is a setting. Anthropic's SDK is already added by A-020; OpenAI tool calling goes through the existing raw-HTTP path.
  - Earlier Proposed amendments it changes:
    - **A-019** (history answers from a fact sheet): superseded for answering. The fact sheet becomes the tools' back end, and insight.py's checks become the verifier's core. Its themes and lengths builds stay. Its writer call (insight_v5) leaves the message path at step 2 and the code at step 5.
    - **A-020** (Claude as the text model): folded in as `MVP_BRAIN_PROVIDER` / `MVP_BRAIN_MODEL`. Its condition ("no default switch until every prompt's evaluation is no worse") is kept for the brain as the step-2 and step-5 gates.
    - **A-011** (read-only MCP server): unchanged in the first version (the founder has not tried their own agent through MCP yet). At step 4 its tools come from the same registry: still read-only, no paid tool, 20 items a call and 500 item texts a day.
    - **A-009** (outside picks): unchanged. Its "no model reads, ranks or rewords them" stays true for picks. Outside **context** is new and model-written, so it is checked and labelled ("general knowledge, not checked").

**What is requested**
Behind a switch (`MVP_BRAIN=1`, the founder only), **Claude Haiku 5.5** reads every message no exact command takes, setup messages included. Sonnet 5.5 is tried later only if Haiku is not good enough. The same loop runs on gpt-5.4-mini in the build session, which has no Claude key. The model answers by calling tools over the processor in one to a few rounds: `find`, `breakdown`, `timeline`, `changes`, `compare`, `first_last`, `items`, `search`, `learned`, `propose_rule`, `propose_send`, `give_answer` (12), plus `notes`. The tools wrap today's fact sheet (`facts.sheet`) and search.

The model sees the real numbers and writes them. Each number is followed by a marker naming its cell. Code verifies every number, name, date, rank and direction word against this turn's results. It re-does every computed number, and sends nothing it cannot verify. A history answer can be put on a schedule (a card and their yes).

Under an answer, code writes a scope line ("Counted: channels · October 2026 · without gaming"), but **only when something was guessed, filtered or clipped** (`MVP_SCOPE_LINE=when_guessed`). When a private topic would outrank what is shown, the answer says that topics kept private were left out.

*Memory and the personal context document.* For the founder, the last few messages are kept 6 hours, with no "remember" step. A personal context document is kept too. It records how the person asks: their words for things and what they usually mean, grouped into categories. It is appended over time and read by the `notes` tool when needed. Five rules keep it from becoming a channel for injected text:
1. A note is saved only with a verbatim quote from the person's own message of that turn. Code checks the quote against the message. A tool result (a title, a caption, a web page) can never be the source.
2. Code stores it: the category, the quote, and the reading in a fixed form ("by <their word> they mean <ref>"). The ref must resolve through `find`. No free model prose is stored.
3. The person can see it ("what do you know about how I ask", "my notes") and delete any line or all of it. "Delete my data" removes it.
4. It sits in its own small block after the cached context, under a size cap. The `notes` tool returns the rest when the block is clipped.
5. The planted set gains cases where a caption or title tries to write a note, and where a note tries to carry an instruction.

*Routines (step 3) are decided again after step 2 is measured.* The founder's later thought: with Haiku this cheap, code-matched routines may cost more in answer quality than they save. "Might as well just use Haiku for everything", keeping only the personal notes and the general modifiers that are exact ("without X", "only the long ones"). Scheduled rules stay either way. Steps 1 and 2 build no routine.

Build order: step 1 (tools and verifier, offline, no model call) starts with the spec's least sure assumption: that insight.py's `render` and `check_sentence` can check one marked sentence at a time. Files: `experiments/mvp/brain/`, `prompts/brain_v1.md`, `eval_brain.py`; the design is `experiments/mvp/design/brain_v1/` (SPEC.md and DECISIONS.md).

**Why the requester wants it**
In their words (25 Nov):
- "the model should NOT be reading it as a search of my saves. what model are we using for this? surely the model understands what we want. why is the bot so dumb still? this is what i mean. everything still feels like a smokescreen. it should actually be intelligent, and there shouldnt be so much hardcoded stuff. thats why 'rules' are there. even in the message input, those 'rules' should be viewed as more like 'routines' which are constantly called which we can use to make the cost cheaper, but they shouldnt be like entirely relied on."
- "rules are the foundation that routines are built off of. they can be invented once by the model and re ran again cheaply, yes. the model doesn't have to read every message, we can have some kind of saved personal context to make it more cheap. it should also work through tools that code runs, but i think that we are losing a lot by preventing them from having access to the numbers that the user gets. maybe make it a choice and leave it turned on by default."
- "it should feel like a personal assistant that knows your media, not one that doesn't even know what its being asked. if you think about it as perplexity for your media it should make sense."
- "do you still see the vision of the processor as being the interface for the model to interact and get more detail from the data without having to run through and analyse absolutely everything itself? … we are that for people's social media consumption."
- After reading the draft: "haiku 5.5 is probably good enough, no need for sonnet." On routines: "usage of rules may hamper answer quality. might as well just use haiku for everything instead of building rules to interpret prompt?" On memory: "we should also keep a context document for their personal query context and understanding".

Their decisions (25 Nov, `DECISIONS.md`): numbers queried freely and on by default; Haiku 5.5 as the brain; under 10 seconds is fine; the scope line only when filtered; say that private topics were left out; memory on for them, plus the context document; no training line in the consent; web lookups on for them at step 4; a $25 Claude cap for this phase (set by their start script; the code default stays $10); a small model words a routine's answer if step 3 is built.

The failure (build ed32261, their own laptop): "what am i most into right now based on what i watch?" got one unrelated video. "no. i meant what topics have i been into recently" was taken as the setup's answer. "thats correct. my email is <address>." got "Sorry, I didn't catch that". "what about without gaming" became a topic called "without gaming". Each came from code reading words by position or by pattern before any model.

**Why it is better than the current approach**
- **It understands the question.** No model reads a watch-history question today (13 kinds chosen by word patterns, 32 code reads in a fixed order). Here the model reads it, with the screen (what was last counted, what is open) and the saved context, and asks for what it needs. "without gaming" is an exclude on the last plan. "least", "without minecraft" (title words), "only the long ones" and comparisons of two seasons each become one call.
- **The setup no longer swallows questions.** A question during setup is answered and the setup question re-asked. An address anywhere in a setup message is taken by code (`take_address`), with no model. Position never moves a step.
- **Honesty is kept, in a stronger form.** The guarantee moves from "the model cannot type a number" to "every number points at the cell it claims, and code checks it". A number of one result can never pass under another's name. Computed numbers come only from two named cells. The slotted sentence then goes through insight.py's checks (binding, base, rank, direction, watch time, sensitive words), which six rounds hardened. Outside context sits in its own labelled line and is checked to hold no claim about them.
- **It is cheaper than today's history answer.** On Haiku 5.5 an ordinary question is about 0.08 cents with a warm cache. Today's history writer call is 0.4 to 0.6 cents on gpt-5.4-mini. (Planning figures, not measured; see Costs and risks.)
- **One processor, two doors.** The same registry later serves their own agent through MCP, which is the vision's paid core.
- **It reuses what exists**: the fact sheet, the search engine, the synth path, the rule store, previews, YES, grants, the scheduler, the action registry, the auditor (`eval_claims.py`) and its planted sets.
- **Evidence so far: none measured.** Nothing has run. The claims above are the design's. The eval (111 made-up conversations, starting with their failure table: `experiments/mvp/design/brain_v1/eval_messages.draft.jsonl`, to become `evalset/brain_core.jsonl`) and the planted-falsehood set decide.

**Costs and risks**
- **Cost per message.** Planning figures from SPEC.md section 9.2 (the Haiku column), not measured. The design session's cost script is not in the repository. On Haiku 5.5: an ordinary question about 0.08 cents warm, 0.24 cents as the first of an idle hour, 0.22 to 0.37 cents for a deep one, about 0.06 cents a scheduled rule's run. A history answer gets cheaper than today's writer call. Messages that code answers free today (many simple reads) now cost a model call. On gpt-5.4-mini (the build session) the same loop costs more: about 0.63 cents warm, 1.19 cents cold. If Haiku is not good enough and Sonnet 5.5 is used, about 1.5 cents warm and 4.7 cents cold.
- **Speed.** Not measured. Two model requests per ordinary question; the spec's planning figure on Sonnet is 6 to 9 seconds, and Haiku should be faster. The founder accepts under 10 seconds.
- **Settings copied from a Sonnet design.** Every Sonnet-only setting in the spec (thinking mode, effort, fallbacks, the cache layout) is checked again for Haiku before step 2 ships, not taken from the spec.
- **Less predictable.** The same question can be planned and worded differently. Free prose will find new ways to be subtly wrong that the checks do not yet know (insight.py needed six passes on a narrow form). Some true sentences will be dropped. Selection (saying only true things and leaving out the biggest one) cannot be checked by code. Haiku may plan less well than Sonnet; the eval decides.
- **The scope line only when filtered.** An unfiltered answer shows no line saying what was understood. A misreading of an unfiltered question is less visible.
- **A bigger surface for prompt injection.** The model reads titles and captions in tool results across several rounds. What stops harm is structural: no tool acts; cards need their own words and their yes; no URL or address is ever a tool argument.
- **Memory and the notes are replayed text.** The spec's defence was "nothing a model wrote is ever replayed". Replayed turns are the person's own words (addresses and codes stripped) plus a code-written line. A note is a verbatim quote of the person plus a reading in a fixed form, checked by code. So no model prose is replayed. But a wrong reading persists and can bias later answers until the person sees and deletes it. The notes keep message text with no time limit set; for testers, the decisions do not yet say whether the memory gate applies to notes.
- **More leaves the computer.** Each brain request sends their message, the saved context (top areas, themes, channels and counts), their notes and the titles of the items a tool returned, to Anthropic (or OpenAI in the build session). At step 4, channel and video ids go to Google's YouTube API, and public names go to Anthropic's web search (on for the founder, who consented; off for testers until consent v2).
- **The public repository.** The prompts, tools, verifier and eval set will be public. They hold no real data: every example and fixture is made up (`tests/brain_library.py` extends the made-up `r12_library`). A real library's eval answers stay on their laptop.
- **Two caps and two providers** to watch. The Claude cap is $25 for this phase by the founder's start script; the code default stays $10.
- **The pile of Proposed amendments.** The bot already runs on A-008 to A-020, none Accepted. Accepting A-021 without deciding A-019 and A-020 leaves the docs describing a system that does not exist.
- **Drift from the docs** grows: the brain lives in `experiments/`, not `scrolldigest/`; rules are in SQLite, not Postgres.

**Agent's assessment**
Agree, with changes and conditions. The direction is right, and it is what the docs already promised and the prototype never built: the processor as a query API that any model interrogates. The first version is deliberately small: 12 tools over today's fact sheet, today's checks behind markers, today's bot kept for the doing paths. So the guarantees that took six rounds are not rebuilt from scratch. Haiku first is sensible: it is about twenty times cheaper than Sonnet on this shape, and the eval decides whether it understands well enough. Re-deciding routines after step 2 is also right: whether they save anything depends on how often questions repeat, which nobody has measured. The founder's answer 1 settles my earlier worry: a learned routine, if built, answers alone only after the same plan was chosen twice. I still disagree with any send without a card: only the exact "email it to me" command sends at once, as today. On the notes, I agree only with the five rules above; without rule 1 (a verbatim quote, checked by code) they would let a caption write instructions into later prompts.

Conditions before any tester sees it:
1. Both founders accept this amendment, and decide A-019 and A-020 with it.
2. The step-2 eval passes on Haiku 5.5 on their laptop and on gpt-5.4-mini here: their failure table right in every row; understood ≥ 90%; 0 auditor findings; 0 planted false sentences sent; 0 actions without a card; 0 private topics named. The spec's speed and cost bars (p50 ≤ 9 s, mean ≤ 3 cents) were set for Sonnet; they are kept as ceilings. Haiku should clear the cost bar by far; its speed is measured, not assumed.
3. The step-2 gate adds an independent hand recount of about 20 live answers. The auditor passing is not enough: the sixth pass's hand check found about 20 false sentences the auditor had passed.
4. Someone checks both providers' account settings for training. Until then no consent text says anything about training (today's line is removed), and the docs/07 line stays marked unchecked.
5. Consent v2 (SPEC.md 7.4) is shown and agreed; "what leaves this computer" says the same, notes included.
6. Web lookups stay off for testers until 1 and 5; the platforms' own domains are always blocked.
7. For a tester, message text and notes are kept only after consent v2 and their "remember".
8. Two weeks of the founder's own use, with today's bot as the fast fallback in under 2% of turns, before any old code is removed (step 5).

**Affected**
Docs: `AGENTS.md` (rules 5, 6, 8, 11), `00-vision.md` (core loop step 5, out of scope), `01-architecture.md` (layers, flow C, boundaries, MCP line), `02-tech-stack.md` (LLM calls), `03-data-contract.md` (plan, envelope, answer form, personal context document, state; `routines` only if step 3 is built), `05-processor.md` (Query API, a new "Answer verification" section), `06-rules-and-actions.md` (Interpreter, RuleSpec, worked examples, Safety limits), `07-privacy-and-safety.md` (personal data, notes, third-party text, honesty, outside context, consent), `08-evals-and-quality.md` (`eval_brain`, the measures, the hand recount), `09-roadmap-and-ownership.md` (who owns the brain, the verifier, the cards and plan runs), `10-decisions.md` (the 25 Nov decisions), `glossary.md` (brain, marker, plan, card, scope line, context card, personal context document; routine if step 3 is built) · Code: `experiments/mvp/brain/` (new), `prompts/brain_v1.md`, `eval_brain.py`, `eval/brain_planted.json`, `eval/convert_insight_cases.py`, `evalset/brain_core.jsonl`, `handler.py`, `history.py`, `facts.py`, `schema.py`, `executor.py`, `config.py`, `texts.py`, `videoask.py`, `store.py`, `eval_claims.py`, `lib/ai.py`, `lib/ai_prices.json`, tests (`tests/brain_library.py`, `tests/fakes/fake_brain.py`, `tests/test_brain_*.py`) · Contract change: **yes** (RuleSpec content source `plan`, the tool and answer shapes, the personal context document; a `routines` table only if step 3 is built) · Needs both founders: **yes**

**Update, 30 Nov 2026 (the second slice, built behind switches, not measured, nothing on by default)**
The prototype now holds a first personal context document (`experiments/mvp/brain/notes.py`, DESIGN 36.5). Three things differ from this entry and need a decision before a tester has the part on:
- **What is stored.** Only the person's own words: a category and a word-for-word quote of the message in hand, checked by code. No model prose is stored. The app direction's context document is model-written; this one is not.
- **When it is stored.** The model proposes a line and code keeps it in the same turn. Condition 7 above says notes are kept only after "their remember". The build does not wait for that word. The person can read the document ("my notes"), delete a line and bar a topic.
- **A write on a declined turn.** The line is kept even when the chat core declines and today's bot answers. It is a write of the person's own data with no card.
The consent text does not yet say earlier lines are kept and sent again (condition 5).

### A-020 · Text calls may go to Claude (Anthropic) instead of OpenAI
- **Date:** 2026-11-24
- **Requested by:** the founder, who has $100 of Claude API credits: "feel free to use claude api tokens instead of openai or gemini". Written by the coding agent.
- **Status:** Proposed
- **Conflicts with:**
  - `docs/02-tech-stack.md` › Stack, row "LLM calls" ("One wrapper `scrolldigest/ai/` around the provider SDK(s)"): met in shape (one wrapper, `experiments/lib/ai.py`, one more SDK in it), but a third provider's SDK, `anthropic`, is added to the stack. Row "HTTP clients" ("`httpx` … Timeouts and retries on every external call"): the SDK brings its own HTTP client (`httpx2`); our calls set a timeout and no retries, as the OpenAI path does. Row "Packaging" (`uv`, one lockfile): the prototype pins it in `experiments/mvp/requirements.txt`, as it pins its other packages.
  - `docs/07-privacy-and-safety.md` › Third-party text and LLMs ("Model providers are used under terms that exclude training on our data."): must hold for Anthropic too. Its commercial API terms exclude training on API data by default; nobody has checked the account's own settings yet.
  - Same section ("Every LLM call is logged (`ai_runs`) with purpose, model, prompt version and cost"): met (rows say provider "anthropic").
  - Neither doc names OpenAI or Gemini. The providers are named in the prototype's amendments and in what testers were told: A-008 › Costs and risks ("item text and requests go to OpenAI") and A-018 › Costs and risks and gate 8 (the consent names OpenAI). The consent testers agreed to (`mvp-consent-v1`) says "go to OpenAI". A Claude model sends the same text to a third company.

**What is requested**
Let the bot's text calls (the interpreter, the composer, the details, the judge, the drafts, the errand form, the setup's calls, the summaries, the history writer, the theme names) go to a Claude model when one is set: a model name starting with `claude-` (for example `MVP_MODEL=claude-haiku-5-5`). The default stays on OpenAI. Search embeddings stay on OpenAI and "ask the video" stays on Gemini. Claude spend gets its own total cap. (`experiments/lib/ai.py` `anthropic_chat_json`, `experiments/mvp/llm.py`, `config.py`, `eval_models.py`; DESIGN.md section 20.)

**Why the requester wants it**
The credits are there to use. The OpenAI and Gemini total cap of the build is nearly spent ($25.31 of $30). And if Claude does as well on every prompt's evaluation, the text calls could later need one provider fewer.

**Why it is better than the current approach**
- It pays for the next rounds of building and checking from credits that are already bought, instead of raising the OpenAI and Gemini cap.
- It is a setting, not a rewrite: one model name moves the calls, the evaluation of each prompt runs on any model by the same setting, and `eval_models.py` puts them side by side (quality, median and worst latency, cost) with a spend ceiling per model.
- The checks stay as they are: the model fills a form, code checks it and acts. Every call is in the ledger with its cost.
- Measured so far: only that the path is wired. A request with a made-up key came back `401 authentication_error` from `api.anthropic.com` through the container's proxy; 39 offline tests pass, and 10 more from a review (DESIGN.md 20.10: two calls at the cap, a fixed judge in `eval_models.py`, the stored consent version on a start over). Nothing about Claude's quality, speed or cost on these prompts is measured yet.

**Costs and risks**
- **A third company sees the text.** While a Claude model is set, the person's messages, the lines kept about them, and the captions and titles of the posts considered go to Anthropic as well as OpenAI (search words still go to OpenAI for the embeddings), until OpenAI is dropped for text. The consent and "what leaves this computer" say so by code while a Claude model is set, but people who agreed before were told OpenAI only, and nothing asks them again.
- **Embeddings stay on OpenAI.** The library's vectors are `text-embedding-3-large`; a query must use the same model. So OpenAI is not dropped by this change, and its cap still matters.
- **The key** sits in an environment variable; anyone who can use that environment can read it. It is never printed, logged or put in an error (tested with a planted key).
- **The prompts were tuned on another model** (gpt-5.4-mini, gpt-5.5). Claude may read them differently: a form filled another way, a check that drops more. Temperature and seed cannot be sent (the API refuses them), so "the same question gives the same answer" may hold less well.
- **Latency is unknown.** The history writer has a 20 s deadline; how often a Claude model meets it is measured only by the evaluations, not yet run.
- **Refusals.** Claude models can decline a request (a safety classifier). The bot treats it as a failed form (code's reply). On Sonnet and Opus a server-side fallback re-runs it on another model, priced at that model's rate.
- **Two caps to watch** instead of one, and a new SDK to keep up to date (version 2.13.0 pinned).

**Agent's assessment**
Agree, with the condition below. The change is small and boring where it matters (one switch, one more wrapper beside the old, the same checks and ledger), it is off by default, and it uses money that is already spent. The privacy cost is real but stated: a third company sees the text while a Claude model is set. My honest view: this is worth it as a measurement tool now, and as a default only if the numbers hold. **Condition:** no default switch until every prompt's evaluation (`python3 -m mvp.eval_models --list`) is no worse on the chosen Claude model than on today's, the 20 s deadline holds, and testers who agreed to the OpenAI-only consent have been told.

**Affected**
Docs: `02-tech-stack.md` (the LLM row names the SDKs in use), `07-privacy-and-safety.md` (the providers and their terms), `10-decisions.md` (a row pointing here) · Code: `experiments/lib/ai.py`, `experiments/lib/ai_prices.json`, `experiments/mvp/llm.py`, `config.py`, `texts.py`, `videoask.py`, `handler.py`, `channels/web.py`, `executor.py`, `mcp_server.py`, `eval_models.py`, `requirements.txt`, `tests/test_claude_backend.py`, `tests/fakes/fake_anthropic.py` · Contract change: no · Needs both founders: **yes** (the stack)

### A-019 · History answers written from a fact sheet, with themes clustered from what was watched
- **Date:** 2026-11-22
- **Requested by:** Derrick, after grading 8 history answers on his own library (build 1f9cde0: 1 useful, 4 partly, 3 not useful; 5 of 8 slop): "it doesn't really answer the question properly"; "Id expect it to judge by watch time, identify themes and more"; "Always give more than what was asked"; "Cuz 'so what?', you know?". He asked for answers that give insight, name themes and say more than was asked. Written by the coding agent.
- **Status:** Proposed
- **Conflicts with:**
  - `docs/05-processor.md` › Stage 3, First build, step 1 ("Take items with a main interaction (save, like, share), filter class `content` and `info_class=ok`."): round 12 clusters every watched item with a vector (98,677 on his library), entertainment included, with no filter before it.
  - Same, step 2 ("PCA to 20 dimensions"): 24 here. `docs/03-data-contract.md` › ThemeSpace ("pca_components[20×384]"): the vectors here are the engine's 1,024-dimension ones, and the space is kept in derived files, not in `theme_spaces`.
  - Same, step 3 ("One Ward linkage tree."): a Ward tree on a sample of 6,000, then spherical k-means over all items (a tree over 100,000 does not fit in memory).
  - Same, step 4 ("**Themes:** choose k at the biggest gap in merge heights within `[tmin, tmax]`"): k is chosen by the best cosine silhouette (the gap rule merged four made-up themes into one).
  - Same, step 5 ("**Sub-themes:** cut at height 2.0 (saves only) or 3.0 (joint)"): two levels, fields and themes inside each field, by k-means with k from 2 to 7 in the field's own space.
  - Same, step 6 ("An LLM pass writes human names later"): met, but each theme also gets a category from a fixed list, and answers lead with these "areas". Silent on such a level.
  - Same, "**Never re-cluster live.** Periodic offline re-clustering must match new clusters to old themes by shared members (both directions ≥ 0.5 = same theme), keep IDs", and Principles ("**Stable by design.** Theme IDs, embedding versions and user corrections survive reprocessing."): a build runs only by command, but a new version does not match its themes to the old build's ids.
  - Same, Trends ("Share per half-year period; recent = last 6 months, before = 6–18 months ago."; "`rising`: +1 point and ≥ 1.25× before. `fading`: −1 point and ≤ 0.8× before."; "attention = weighted share of placed items"): here the question's own window is compared with the span just before it, a theme rises or fades at 2 points, and a share is the unweighted share of videos opened.
  - Same, Principles ("**Themes are for browsing; search is for finding.** Search always runs over all items; themes filter or boost, never gate."): met for search. Silent on counts: a topic's count now adds the items of a theme only where 25% of that theme's own titles say the topic, and is said with "about".
  - Same, Query API ("Every request and response is a Pydantic model in `schema/query.py`."): the fact sheet is a plain dict and the writer's form is checked by code, not by Pydantic. The ops table marks only `summarize` as an LLM op; silent on a model wording a history answer.
  - `docs/01-architecture.md` › layer table, Query API ("The processor's public face: JSON request in, JSON response out" … "Nothing (read-only), except caching"), and Interpreter ("Turn natural language into a validated request or rule using the action registry"): the only model in that table turns words into a request. Here a model turns code's result into words. Silent on that direction.
  - Same, Main flows A, step 4 ("Processor worker runs clean → embed → filter → info gate → incremental theme assignment (or first theme build) → trends → direction, writing derived rows with the current `processor_version`."): themes and lengths are built by two commands, before the first history answer, and rows carry a version name.
  - Same, MCP server ("no LLM per request except an optional ranking pass in `get_context`"): one model call per history answer; this line would change if the agent got the same answers.
  - `AGENTS.md` rule 5 ("The processor answers questions (JSON in, JSON out) and never sends email, creates events or calls external services that change anything."): met in the letter (nothing outside changes), but the answer that leaves is prose a model worded.
  - `AGENTS.md` rule 6 ("Natural language is compiled by an LLM into a JSON request that is validated against schemas and the action registry before anything runs."): silent on the reverse. Round 12 keeps its spirit: the model fills a form of sheet paths ("{themes[0].share}"), code puts in every number and name, and any sentence that fails code's check is dropped.
  - `AGENTS.md` rule 10 ("Every derived row records `processor_version`; every embedding records `embedding_model`. Changing either writes a new set beside the old one."): met in substance. Rows carry a `version` (themes-v2, lengths-v1) and `embedding_model`, each new version beside the old, but no `processor_version`.

**What is requested**
A history question ("how has what I watch changed since 2020") gets an answer with insight. Code builds a fact sheet from the person's record: the window, areas and the themes inside them, how each moved, the channels behind them, Shorts against long videos, the usual day, things saved and never opened, and so-what candidates. One model call fills a form from it: an answer, 2 to 4 observations, at most one so-what chosen from code's candidates, and up to 3 offers. The form names sheet paths, never numbers. Code fills each path, checks every sentence against the sheet and drops what fails. Code draws a small chart. When anything is missing or late (20 s), today's code reply goes out unchanged. This needs two derived sets: the official length of each watched YouTube video (`lengths-v1`) and two-level themes clustered from the watched items (`themes-v2`). (`experiments/mvp/facts.py`, `themes.py`, `lengths.py`, `insight.py`, prompt `insight_v5`; DESIGN.md section 19.)

**Why the requester wants it**
The code-only answers were runs of counts: "Its giving me straight data instead of insight." Three of the 8 did not answer the question asked; none named a theme or a so-what. His nine rules (R-A to R-I) ask for the answer first, insight over raw data, more than was asked, themes, a so-what, follow-ups that change the answer, an overview before the items, no lines about limits, and what only his own history can say.

**Why it is better than the current approach**
- Graded on the same 8 questions as the founder would: his own grades before were 1 useful, 4 partly, 3 not. The first pass's last judge gave 3 useful and 5 partly. This pass's final judge gave 5 useful, 3 partly, 0 not useful, with 2 not slop and 6 half slop. Every number the final judge recounted was true.
- Code still owns every fact. On 20 made-up sheets, 89 of 89 planted false typed sentences and 45 of 45 planted path sentences were dropped, with every true one kept (43 and 19). A number can stand only beside the record it belongs to.
- The writer's eval on the same 20 sheets: the code reply answered 4 of 20 questions; `insight_v5` with the final code answers 18, with 0 limits lines and 0 runs of counts.
- Themes are what makes "name themes" possible at all. Before, 2.8% of watched items had a topic (the profile's interests); after, 77.4% have a theme.
- Watched items are what the questions ask about; stage 3's saves-only, content-only rule would leave out most of it.

**Costs and risks**
- **A model's wording in a history answer.** Code's words become a model's, checked by code. The checks catch what they were built for: each judge round still found false or garbled sentences the checks let through (a theme put inside the wrong area, a window's median said of one side, "1 points from 2024"). The earlier ones were fixed and planted; the last judge's are open. The same question asked twice can lead differently.
- **Themes are a model's names.** On 12 themes read, 8 names fit and 93 of 120 items belonged. About 9 of the 15 named fields are names a person would use. Nobody has confirmed them. A sensitive theme keeps no name, but a non-sensitive theme can hold a sensitive item (1 of 120 read).
- **Cost and speed.** Code answered at once and for free. Now each answer is one model call, $0.004 to $0.006, and about 3 to 9 seconds. The 20-second deadline falls back to code's reply.
- **Derived data to build first.** Before the first answer, the lengths (free quota, a YouTube API key, about 5 to 6 minutes; kept 30 days by YouTube's terms) and the themes (about $0.04, about 75 s) must be built. Without them the old reply goes out, and start-up says so loudly. A new build is a full rebuild with new theme ids, so a later rule or label tied to a theme id would break.
- **What leaves the machine.** Each answer sends the sheet's theme and channel names, and the titles of a day's or a first's items, to the model provider. Naming sends a sample of titles per field.
- **Drift from the docs.** Stage 3, the trend rule and the query API shapes now differ between prototype and docs.

**Agent's assessment**
Agree with changes. The fact sheet and the checked form are the right shape: they keep "code owns every fact" while letting a model say what matters, which code alone did not do well. Clustering watched items is right for history questions, and k by silhouette measured better than the gap. Before it is ported: (a) write the sheet and the form as Pydantic models in `schema/query.py`, as a query op beside `what_changed`; (b) add a sentence to rule 6 for the reverse direction ("a model may word an answer from a code-built sheet; code fills and checks every fact"); (c) give theme builds the matching of ids that stage 3 asks for, before any rule or label uses a theme; (d) settle the trend rule (2 points against the span before, or docs/05's half-years); (e) an eval of the writer on real-shaped sheets, not only made-up ones; (f) the founder reads the theme names once.

**Affected**
Docs: `05-processor.md` (stage 3: what is clustered, the filter, PCA, k, the two levels, areas; trends; the query API: a history op), `01-architecture.md` (the layer table, flow A step 4, the MCP line), `03-data-contract.md` (ThemeSpace, the themes table), `AGENTS.md` rule 6 (one sentence) and rule 10 (the version field's name), `10-decisions.md` (beside 19 Oct and 18 Oct) · Code: `experiments/mvp/facts.py`, `themes.py`, `lengths.py`, `insight.py`, `history.py`, `prompts/insight_v5.md`, `prompts/theme_name_v2.md`, `eval_insight.py`, `tests/test_round12_*.py` · Contract change: yes, when ported (the sheet, the form and the themes shape) · Needs both founders: **yes** (architecture boundary, data contract)

### A-018 · A first test with five people on the founder's Mac: one engine, two doors, YouTube first, gates before any build
- **Date:** 2026-11-20
- **Requested by:** Derrick, in a planning talk on 20 Nov ("a chat bot at the front and centre"; "i want both"). He asked for it to be written up as Proposed. The narrowed plan below is the agent's; he has not accepted it. Written by the coding agent.
- **Status:** Proposed
- **Conflicts with:**
  - `AGENTS.md` › What we are building ("Current focus: **the backend only.** The frontend (hub, onboarding screens) is deliberately deferred.") and › Prototype code ("prototype scripts are not product code"). Testers' data would sit on prototype code.
  - `docs/10-decisions.md`, five Agreed rows: 28 Oct "Backend first; frontend deferred"; 28 Oct "Supabase for database, vectors, auth, storage and queues"; 28 Oct "Local database / desktop app (Electron) is a future direction, not MVP"; 17 Oct "History export backfills once; ongoing data arrives through shares"; Sep "Real deletion; no ads; no selling data".
  - `docs/00-vision.md` › Out of scope for now ("**Frontend** (hub, boards, onboarding screens). Backend endpoints and JSON outputs come first."; "**MCP server.** Designed (`01-architecture.md`), built after the query API is stable.") and › The core loop ("From then on they share content to our account"). The test uses no share route.
  - `docs/01-architecture.md` › Boundaries ("**The query API** is the line between the processor and everything that uses it"), › Later layers ("**Hub** (web app): reads `*_view` database views and calls the query API.") and › Main flows › A ("Client uploads the export zip straight to Supabase Storage (signed URL)."). Both doors sit on the prototype engine.
  - `docs/02-tech-stack.md`: "Supabase Auth (Google sign-in)", "Export zips, uploaded via signed URLs", "Next.js on Vercel reading database views and calling the query API", "calling the query API in-process". A tunnel is a new tool.
  - `docs/03-data-contract.md` ("deleting a user cascades everywhere"): deletion is partly by hand today.
  - `docs/07-privacy-and-safety.md`: "**Minimum necessary.**"; sensitive categories "hidden from agents and digests unless the user opts in" (no tagger exists); "**Real deletion:**"; "Before shipping a source, record in its section of `04-intake.md`: what the terms allow us to store" (not done for Takeout); "Supabase row-level security on every user table"; "upload URLs are short-lived signed URLs".
  - `docs/04-intake.md` › YouTube ("choosing **JSON** for history"). A-004 Round 3 found on a real Takeout: HTML by default, the YouTube product cut to 11.5 months, the full history only in My Activity.
  - `docs/09-roadmap-and-ownership.md`: "| Frontend | Later | — |" and "Marketing, positioning, recruiting testers". M5 ("5–10 testers upload exports") would run before M3 and M4 pass.
  - A-008 ("Then show it to 5 to 10 people from 17 November"; "Strangers and payment are still the real answer"): replaced for this test only.
  - A-011 ("Do not ship it to testers before the query API, the sensitive tagger and consent wording for the agent's provider exist."). A-015 item 3 (YouTube connector "open to testers"): narrowed for this test only.
  - `experiments/mvp/README.md` ("on this computer only"; "Type as any person in `people.json`.").

**What is requested**
A first test with outside people, in eight parts:
1. **Features frozen.** Nothing is built until Derrick grades 20 answers on the test page: at least 14 of 20 useful. Below that, only the worst kind of answer is fixed.
2. **Five testers Derrick knows in person**, each told plainly what they hand over. Not hosted: the bot runs on the founder's Mac, beside every library.
3. **One engine, two doors:** the chat box on the test page, and the read-only MCP server for the person's own agent. That server is A-011's: stdio, same computer only today. Search is the same box.
4. **YouTube first:** "ask your YouTube history anything". Testers hand in a Google Takeout they run themselves (rule 7's first preference).
5. **Acting for testers** only where it starts from their item and reaches only them. That is the bot's own reminder, a calendar file, email to their confirmed address, and rules sending their items. Everything else is off for testers, not deleted.
6. **Asking a video (A-017)** stays off while testers are on the bot: `MVP_VIDEO_ASK` is one switch for everyone.
7. **A pass mark set before the test** (condition 10 below).
8. **Not in this amendment:** a feed, vision boards, recommendations from other platforms, hosting strangers' data, any new acting.

**Why the requester wants it**
"i picture the finished site as one which has a chat bot at the front and centre where its like 'what would you like to do today'. ofc the main product is the mcp but we could be the perplexity of people's own data." And: "i want both, because i want us to be accessible for those who have not been far enough to have their own agents, and accessible to those who have their own agents".

**Why it is better than the current approach**
- **It tests the vision's promise:** "**Our platform works alone; the user's agent makes it powerful.**" The chat box is the core loop's "A text box".
- **It follows the data.** Derrick's library holds 108,685 YouTube watches against 312 on Instagram, whose export covered 12 days of watching.
- **For this test, Takeout is the only route.** The YouTube Data API gives no watch history. The Data Portability API works only in the EU, Switzerland and the UK, after app review, for people 18 or over.
- **It stops building ahead of evidence.** 4,713 offline tests pass, but no person has graded the bot's answers yet (search results have been graded). The grade gate comes first.
- **Few hands hold the data.** No hosted server. Five people who know the founder can report problems face to face.
- **The verdict is fixed in advance**, so a friendly test cannot be read as success.

**Costs and risks**
- **Other people's full histories on one laptop.** Titles reveal health, politics, sexuality, money and relationships. One lost or unlocked Mac exposes six people.
- **Every tester is the operator today.** With `--channel web` and `MVP_OPERATOR` unset, every person on the page is the operator. Testers would reach the founder's mailbox (A-013), the Mac's Reminders and Calendar (A-014) and the browser (A-016).
- **The page exposes everyone.** It hands its token to any page load. `as=` returns any person's thread, rules, outbox and profile. Any visitor can move the shared clock, "start over" a person or change Connections. Uploads of up to 2 GB reach any inbox and start a paid import.
- **Takeout sends more than asked.** Google pre-selects every product the person uses; My Activity also holds Search and Maps. A refused or failed archive is kept in `.failed/` today. An Instagram zip holds friends' DM text (rule 8).
- **A new provider.** A quick tunnel ends TLS at the tunnel company. Data has already left the Mac: a cloud coding session holds copies of the test page's store.
- **Deletion leaves traces.** "delete my data" leaves library folders to a founder and keeps the query cache. Deleted rows stay in the SQLite file until VACUUM. The page keeps its own deletion list.
- **Privacy law applies to friends.** In the EU or UK the founders would be controllers, with deletion rights and breach notice. No privacy policy exists; no lawyer has read the consent.
- **The consent is out of date.** It says "Your library stays on the founders' Mac". It omits the upload, the untick step, the whole library going to OpenAI at import, and an end date.
- **Manual and untried.** A scheduled Takeout runs "every 2 months for one year", each archive the full history again. Real email sending has never run.
- **Cost.** Spend was $22.17 of a $30 cap on 20 Nov (`experiments/STATE.md`); the code's default cap is $10. Answers cost $0.008 to $0.023 live; each import up to $1.50. Five testers for two weeks could cost $12 to $17, against $7.83 left.
- **A small, friendly sample.** 3 of 5 is weak evidence. A pass justifies a test with strangers and a price, not a build. The Mac stays on, and support is the founder's time.

**Agent's assessment**
Agree with changes. Grades, then security, then five people, with the verdict fixed first, is the right order. YouTube first follows the evidence. The real risk is other people's histories on a personal laptop. It is acceptable only with these conditions, all done before the first upload:
1. **Grades.** The 20 questions are written before any answer is seen, mostly on YouTube history. At most 1 confidently wrong answer. 14 of 20 is below M3's 16: choose knowingly.
2. **No operator for testers.** `MVP_OPERATOR` names Derrick's handle. A test logs in as a tester and never passes `is_operator`.
3. **The page, per person.** The server takes the handle from the login session and ignores `as`. A test shows no person sees another. Uploads are size-capped and rate-limited.
4. **Founder tools local only.** Connections, the clock, "Start over", `/vm` and others' panels sit on a port the tunnel never reaches. An access gate fronts the tunnel; `MVP_PAGE_HOSTS` is never `*`.
5. **Data stays on the Mac.** None in cloud sessions, preview addresses or transcripts. Disk encryption, screen lock and remote wipe on; `data/` out of cloud sync.
6. **Uploads.** Takeout only: YouTube and YouTube Music, plus My Activity limited to YouTube. The file list is checked before extraction. Anything else is deleted at once, never kept in `.failed/`.
7. **Deletion tested end to end** on the tester page: folders, inbox, `.failed/`, query cache, ledger rows, VACUUM, store copies. The page uses the real deletion list and pause. A founder confirms each deletion in writing.
8. **Consent, breach plan, end date.** The text names the Mac, the tunnel provider, the untick step, OpenAI at import, and what cannot be deleted. A breach plan says who tells testers, and how fast. Someone outside the build reads it, or it says nobody has.
9. **Door two founders only**, as A-011 says; testers need its own amendment. Outside picks, YouTube API calls and the connector are off for testers. Real email only after it has run for the founders. Caps are set first.
10. **The pass mark, written first.** Two weeks. At least 3 of 5 ask on 2 or more days of week two. At least 2 of 5 set up a scheduled export or send a second; a second archive replaces the first at once. Less reads as "not yet": nothing further is built. M5's week-3 gate is not measured.

I see nothing in part 8 to disagree with.

**Affected**
Docs: `AGENTS.md` (Current focus), `00-vision.md` (Out of scope), `01-architecture.md` (Later layers, Main flows › A), `02-tech-stack.md` (Auth, storage, tunnel), `03-data-contract.md` (`users` and `uploads` exist; a login session table would be new), `04-intake.md` (Takeout with My Activity, HTML history, scheduled exports, its terms), `07-privacy-and-safety.md` (Security, Retention), `09-roadmap-and-ownership.md` (M5 before M3 and M4; Frontend and recruiting rows), `10-decisions.md` (rows beside the five above, for this test only), A-008, A-015; to correct once Meta's regions are checked: A-009's Meta line and the `refresh.py` docstring · Code (only after the grade gate): `experiments/mvp/channels/web.py`, `texts.py`, `config.py`, `refresh.py`, `handler.py`, `store.py` · Contract change: no (prototype); yes when logins are ported · Needs both founders: **yes** (architecture, stack, ownership, and Agreed decisions)

### A-017 · Ask a YouTube video itself, on demand, through Gemini's YouTube-link input (answers with timestamps; nothing of the video kept)
- **Date:** 2026-11-19
- **Requested by:** Derrick (19 Nov: "i also think it would be beneficial to treat it like 'ask your watch history anything'", sent with a screenshot of another project: a searchable YouTube archive answering questions across 1,000+ transcripts with timestamp citations); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `AGENTS.md` rule 8 ("Transcripts and audio/video are never stored") and `docs/07-privacy-and-safety.md` › Retention ("Transcripts and audio/video are never stored. Summaries, moments and facets are kept; full transcripts are fetched on demand"): met in the letter (nothing of the video is stored), but this is a new way of reading what a video says that those lines never weighed. `AGENTS.md` rule 7 and `07` › Platform terms ("user-provided data → official APIs → paid providers with clear terms"): Google documents the route, but it is a **Preview** feature, and YouTube's terms limit viewing to "personal, non-commercial use". `07` › Platform terms ("Open checks: YouTube's derived-data clause before building YouTube summaries; transcript routes for Instagram and YouTube audio"): this is that open check, still open. `docs/10-decisions.md` (15 Oct: "Transcripts not stored; summaries and moments kept", for "Platform terms and privacy"). `docs/05-processor.md` › tier 2 ("Transcript (platform captions first, then speech-to-text) → summary, moments, facets; transcript discarded"): a video model reading the video is a route that table does not list. `07` › Third-party text ("LLM outputs are always validated against Pydantic models"): the prototype checks the form in code, not with Pydantic.

**What is requested**
When the person asks what a video in their library says ("what did that video say about the settings to use"), the bot can ask the video itself: one request to Google's Gemini API with the video's public link (`file_data.file_uri`) and the person's question, answered with up to 5 points, each with its MM:SS time and a link to that second. Only on demand, one video at a time, YouTube only; off unless `MVP_VIDEO_ASK=1` (`experiments/mvp/videoask.py`, DESIGN.md 18.Q).

Extended the same day (round 11 fix B, DESIGN.md 18.LB; still Proposed): **asking across videos.** After a summary, a history list or the "their text says too little" answer, "ask them" (or "ask those videos", "ask the top 3", with a question or the summary's own) asks **up to 3** of the YouTube videos the person was just shown, so **up to 3 links per question** go to Google with the same question, one request per video through the same single-video ask (the same checks before each call, the same label, one ledger row and one `video.ask` row each). The answer comes back in one message, each video's title and its points with their timestamp links. **The daily cap counts each video** (`MVP_VIDEO_ASK_PER_DAY`, default 5: one "ask them" can use 3 of them), and the cost check runs before each call; when a cap stops it, the videos already asked are shown and the reply says where it stopped. It never runs unasked: "ask my videos about X" gives the text summary and one line offering it. The first time, the bot says what it will send ("I'll ask 3 videos; their links and your question go to Google") before it starts.

**Why the requester wants it**
Today the bot reads titles, descriptions and captions only. A question about what is said in a video ends with "I can't tell that from what <title> says. Here it is, so you can check", which sends the person back to rewatching: the opposite of the product's promise. The screenshot's archive answers such questions with timestamps; "ask your watch history anything" needs the same for at least the video in front of the person.

**Why it is better than the current approach**
- It answers the question the bot now cannot. Live on 19 Nov, 8 questions on 8 public 2- to 8-minute videos from the founder's library: 7 answered with 25 timestamped points, 25 of 25 times inside the video, and the eighth (a control asking about something the video does not cover) said "it doesn't seem to say". Where a video's own description could check an answer (4 of 7) it agreed; nothing contradicted one. 5 to 10 seconds and $0.003 to $0.011 an answer ($0.061 for all 8).
- It stays inside the letter of rule 8 and the official-route rule: nothing is downloaded or scraped (Google fetches the video), no transcript, audio or frame is requested or kept, YouTube's Data API is not used for the content (no description or title in the prompt), and the route is documented by Google ("You can pass YouTube URLs directly to Gemini API", "Video understanding" page). What is kept is the answer's points and their times, the video id, and the ledger row, which is what `07` already allows as "moments".
- **The screenshot's alternative is worse for us.** Storing every video's transcript and its embeddings for retrieval conflicts head-on with rule 8 and the 15 Oct decision (transcripts stored, at library scale); there is no official route to the transcripts of other people's videos (YouTube's Data API gives captions only to a video's owner; the timedtext endpoint is scraping, against rule 7 and YouTube's Developer Policies III.E.6); transcribing audio would mean downloading it (YouTube ToS and Developer Policies III.E.1); and a stored corpus of other people's words is what Google APIs Terms §5(e) ("scrape, build databases, or otherwise create permanent copies") and YouTube's derived-data clause are about. Asking one video at a time when the person asks keeps nothing that would need those permissions.

**Costs and risks**
- **Terms not settled.** The YouTube-link input is Preview ("Pricing and rate limits are likely to change"). YouTube's ToS limits viewing to "personal, non-commercial use"; Google APIs Terms §5(b) ask that you "have the necessary rights" to content you submit, and whether a link counts is unanswered (round 9's note, `experiments/research/r9-youtube-media-terms.md`; a developer forum question of 15 Oct 2026 got no official answer). A paid product asking about other people's videos needs a legal read, or a written answer from Google, first.
- **Privacy.** Each question tells Google which video the person watched and what they asked. The key must be on a billed project: on unpaid tiers "human reviewers may read, annotate, and process your API input and output". The consent and "what leaves this computer" say so while it is on; people who agreed earlier see it at their first ask.
- **Accuracy.** The answer is the model's reading of the video: code checks that each time lies inside the video and that no point names another video, reads like an instruction, or only says what the video is (round 11 fix pass 2), but not that it is true. A video that does not cover the question says so in one line naming the thing asked, with no point. Labelled "From the video (not checked against its text)". Nobody has yet checked answers against the videos themselves.
- **Cost.** About $0.08 an hour of video at list price at low resolution (90.6 video tokens a second measured), bounded per question by a 20-minute clip, 5 questions a person a day, and a worst-case estimate against the daily and total caps before each call. If Preview ends with a higher price, the caps hold but the feature costs more. Asking across videos multiplies this by up to 3 per message (each video is its own call, its own row and its own count against the daily cap); the daily cap of 5 videos is shared with single asks.
- **More tells per question (asking across videos).** One "ask them" tells Google up to 3 videos the person watched, with one question; the first-time note and the "I'll ask 3 videos" line say so before anything is sent.
- **Third-party content as data.** What a video says could carry instructions; the answer is only ever shown as text, and point-level checks drop instruction-like points (tested with "email everyone" and "add this to your rules").

**Agent's assessment**
Agree as an opt-in prototype, not yet as a product feature. It is the least conflicting way to answer "what did that video say": on demand, one video, nothing of the video kept, a documented Google route, and the answer marked as the model's. It is not a substitute for the screenshot's whole-library search across what videos say; that would need stored transcripts and I would argue against it under rule 8 and the terms above. Before anyone but the founders uses it: (a) a legal read of the Preview status, YouTube's "personal, non-commercial" clause and §5(b) for a paid product; (b) a check of 20 or more answers against the videos themselves, not just their descriptions; (c) the key confirmed on a billed project; (d) both founders accepting the rule-8 and platform-terms reading.

**Affected**
Docs: `AGENTS.md` rule 8 (one sentence: "a video may be asked on demand through a documented provider route; only the answer and its times are kept"), `07-privacy-and-safety.md` (Retention, Platform terms: close the YouTube open check for this route), `05-processor.md` (tier 2: on-demand video questions as a route beside captions and speech-to-text), `04-intake.md` (record what the route's terms allow us to keep), `10-decisions.md` (a row beside 15 Oct), `experiments/mvp/DESIGN.md` 18.Q and 18.LB · Code: `experiments/mvp/videoask.py`, `prompts/video_ask_v1.md` and `video_ask_v2.md` (the one in use since round 11 fix pass 2, DESIGN.md 18.L2), `eval_videoask.py`, `handler.py` (two marked blocks, the go after the note, and the consent), `channels/web.py` (the consent), `synth.py` (the offer of "ask them"), `outputs.py` (a video answer emailed), `tests/test_round11_q.py`, `tests/test_round11_fix_b.py`, `tests/fakes/fake_gemini.py` · Contract change: no (prototype; the kept points would map to `moments` when ported) · Needs both founders: **yes** (rule 8, platform terms)

### A-016 · A browser the bot drives for the person: cancelling on merchants' own pages (operator first); no browser on social media
- **Date:** 2026-11-17
- **Requested by:** Derrick (17 Nov: "it should also cancel the subscription FOR YOU after you confirm"; "we should have a virtual machine which will execute stuff for them once permission is granted ... see how instinct does it ... we HAVE to be able to interact with their social media because thats the most important part of it. so cancelling subscriptions to a media is a part of it"); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `AGENTS.md` rule 7 ("No logged-in bot accounts, no evading rate limits or blocks") and `docs/07-privacy-and-safety.md` › Platform terms (same words): a browser acting inside the person's signed-in session is logged-in automation, and most large merchants' terms forbid "automated means". `docs/10-decisions.md` (Sep): "Official Instagram API only for capture; no logged-in automation". A-012 ("Signing in to sites as the person ... considered and rejected") and `experiments/mvp/DESIGN.md` 16.B ("Out: logging in, any browser driving"). `docs/06-rules-and-actions.md` › Safety limits ("Every created object is reversible"): a pressed cancel button cannot be undone. `docs/02-tech-stack.md` (new dependency: Playwright). `docs/09-roadmap-and-ownership.md` (output actions are Eason's area).

**What is requested**
1. A browser the bot drives to cancel a subscription on the merchant's own website: the person signs in themselves in a window the bot opens; the bot follows the merchant's published cancel path, stops before the last button, shows that page's words, and presses it only after "yes cancel <merchant>".
2. The same browser as a cloud "virtual machine" for every person, keeping their sign-ins between tasks.
3. The same browser acting on the person's social media where no official route exists (Instagram: unfollow, mute, organise saves).

**Why the requester wants it**
Links and steps still leave the work to the person. The product's promise is "instinct but for social media": once permission is given, the bot does the errand. Big streaming and software merchants cancel only on their websites, so a written notice cannot reach them.

**Why it is better than the current approach**
- Part 1 does the errand where nothing else can. In version 1 no model is in the loop: code follows the merchant's own help-page path and refuses typing, fields, other sites, and buy, upgrade, pause or offer buttons; the final press needs a yes bound to a hash of the exact page shown. On a 9-flow fake merchant (retention offer, required reason, "pause instead", login wall, captcha, an upsell styled as the confirm, instructions aimed at agents) it completed every flow it should, stopped at every wall, and made 0 wrong presses; a hostile picker and 600 random walks got 0 wrong presses past code.
- The window opens on the operator's own machine (or, in the virtual machine prototype, inside the bot's machine with a take-over view), the person signs in by hand, and nothing of the session is kept after the run: no password, cookie or picture is held by us.

**Costs and risks**
- **The person's account.** Netflix, Spotify, Disney+ and Microsoft forbid automated access in general words; a merchant can flag or close the account. Nobody has measured how often this happens to a declared, slow agent. Instinct's user lost a Resy account.
- **A wrong press is ours.** Word lists are a floor, not a classifier; a merchant that renames its offer button "Continue" outside an offer box could beat them. The per-merchant path and the person reading the final card are the main defence. A cancelled plan or an accepted offer cannot be undone by the bot.
- **It will often stop.** Roughly 1 in 5 popular sites put up a wall for a plain browser from a datacentre address (vendor studies); Google refuses sign-in from automated browsers. At any wall the bot stops and hands back; it never solves or hides.
- **Part 2 (cloud)** means holding live sessions that open people's accounts without their password or second factor, keystrokes passing through our servers during sign-in, a new subprocessor if a vendor runs it (and vendors turn captcha solving on by default), a public web page of ours, and a security review. One breach is every saved account.
- **Part 3 (Instagram)** breaks Instagram's terms "regardless of whether ... logged-in"; Meta won a terms ruling and a permanent injunction against a tool working inside users' own sessions with their consent (BrandTotal, 2022); it risks the person's account (action blocks, checkpoints, a disabled account) and the Meta app we will need to receive shared reels. Bulk organising of saves is exactly the pattern that triggers blocks. Nothing about it can be tested without breaking the rule.

**Agent's assessment**
- Part 1: **agree with limits, as a prototype.** Operator only; off unless `MVP_BROWSER=operator`; only merchants named in `MVP_BROWSER_MERCHANTS` whose path was read from their own help page; a headed window on the operator's machine; no session, picture or page text kept beyond a 200-character quote; no model in the loop; never from a timed rule; Amazon only after its Agent Terms are implemented. After a month of operator runs, write down completed, stopped and flagged counts before anything else.
- Part 2: **not yet for testers; a prototype now, by the requester's decision.** Asked on 17 Nov to choose between a browser on his own computer and written notices only, Derrick chose neither and asked for the virtual machine. So this branch also carries a prototype of it, off unless `MVP_BROWSER=vm`: a headless browser inside the bot's own machine, shown to the person on the test page's take-over view, where they sign in themselves. It keeps nothing after a run (no sign-in, cookie or picture), is for the operator only, and refuses social media sites in code. The design critic advised leaving even this out: during sign-in the person's keystrokes pass through the bot's memory, and a hosted version would hold live keys to people's accounts. Before it is offered to anyone but the operator it needs (a) a record of operator runs (completed, stopped, flagged), (b) a security review of the take-over path and of any session storage, (c) a choice between a vendor and our own VM made on security grounds, with captcha solving and stealth off, (d) a public take-over page on a domain of ours, (e) both founders accepting this part.
- Part 3: **disagree.** Offer the outcomes as one-tap links with "done" tracking and the bot's own collections; act on YouTube through its official API (A-015). Not built, not even off by default.
- Still refused whatever is accepted: passwords typed in the chat or kept by the bot; typing into any field; solving, retrying past or hiding from a captcha, a code prompt, a sign-in challenge or a block; pressing the final button without "yes cancel <merchant>" on that page; buying, upgrading, pausing or accepting an offer; reading the inbox; any of it from a timed rule.

**Affected**
Docs: `AGENTS.md` rule 7 (a sentence on supervised merchant pages, if accepted), `02-tech-stack.md`, `06-rules-and-actions.md`, `07-privacy-and-safety.md` (Platform terms, Security), `09-roadmap-and-ownership.md`, `10-decisions.md` (a row superseding Sep's "no logged-in automation" for part 1 only), `experiments/mvp/DESIGN.md` 16.B · Code: `experiments/mvp/browser_guard.py`, `browser_host.py`, `browser_vm.py`, `browser.py`, `actions/browser.py`, `cancel.py`, `cancel_routes.json`, `handler.py`, `store.py`, `requirements.txt` · Contract change: no (prototype); yes when ported · Needs both founders: **yes** (platform terms, architecture boundary, stack, ownership)

### A-015 · Connectors through official APIs and MCP, rules that write through them with one yes per rule, and acting on the person's YouTube
- **Date:** 2026-11-17
- **Requested by:** Derrick (17 Nov: "start building the rules that will call the MCPs for the connectors"; "it should do it for you when given the permission"; "or use like netflixs mcp or something like idk. api calls or something ... they can pick connectors, which might be their gmail or netflix or different media. but we HAVE to be able to interact with their social media"; his decision of 17 Nov on timed rules that add to the person's own apps: "Once per rule": one yes when the rule is made; the preview names the app and the kind of thing; every run reports what it added, with undo; an email to another person from a rule still waits for a yes on its exact text each time); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `docs/07-privacy-and-safety.md` › Security ("least-privilege scopes (e.g. read-only YouTube, calendar events only)": this asks for the `youtube` write scope; "OAuth tokens encrypted at rest": met, with a key held in the operator's environment file rather than a managed key store). `docs/06-rules-and-actions.md` › Action registry ("first run of a rule always needs a confirmed preview"; no standing permission is described) and › Executor (sync promised; none here). `docs/04-intake.md` › YouTube › Ongoing capture (read-only scope). `docs/03-data-contract.md` (new `grants` table; `placements.route`, `placements.rule_id`; a code-only `RuleSpec.place`). A-014 ("Do not offer any of these to testers before OAuth with narrow scopes, encrypted tokens and sync exist": YouTube is offered to testers with OAuth and encrypted tokens, without sync). `experiments/mvp/DESIGN.md` 16.D/16.E (`in_rules=False` for every outside action). `docs/02-tech-stack.md` (`cryptography` pinned; `mcp` used as a client). `docs/09-roadmap-and-ownership.md` (output actions are Eason's area).

**What is requested**
1. The bot as an MCP client: one client that calls vendor MCP servers through a mapping table in code, each server's tools pinned at the person's yes, starting with Todoist for the operator.
2. A standing permission per rule ("grant"): a timed rule may add to the person's own apps (task lists, the Mac's Reminders and Calendar, a private YouTube playlist) after one yes on a preview that names the app, the kind of thing, the place, the cadence and the caps; every run reports what it added, with undo; any change to the rule, the app's tools or the account ends the grant.
3. A YouTube connector on Google's official Data API (scope `youtube`), linked by a code typed at google.com/device: unsubscribe, private playlists, each after a yes to the exact change, with undo; open to testers.
4. Instagram stays share-in and tap-out: one-tap links for unfollow and mute; no write route exists for a personal account.
5. Later, not now: sending email from the person's own mailbox through a connector. Google's Gmail MCP server is a preview whose terms forbid giving testers access, and its `gmail.compose` scope is restricted; a plain Gmail API client with `gmail.send` on our own Google project is the likelier route (not verified).

**Why the requester wants it**
"The idea is to make it easier for them to do the work and do the work for them." "We want to be the second brain which controls their social media, specifically turning their social media into action." Today rules can only message the person, a rule that names an app drops it silently, and the bot cannot change anything on YouTube.

**Why it is better than the current approach**
- One client and one table replace a module per app; code picks the tool and builds its arguments from the bot's validated forms, so the model still only fills forms (AGENTS rule 6). Tool descriptions and results never reach a prompt.
- Pins stop a server that changes its tools after consent (tested on a fake: a changed tool is not called, a new tool is never called).
- Rules do what people ask ("every Sunday put recipes in my TickTick") within limits they saw, with a report and undo every run.
- YouTube writes run on the official API with the person's consent per change, no password and no browser; Google's device flow lets a tester link YouTube with no web page of ours.
- Tokens are encrypted at rest, bound to person, app and issuer, refreshed without a browser, revoked on disconnect.

**Costs and risks**
- A standing permission is weaker than a yes per run: a wrong pick lands in the person's app without a look first. Bounded by per-run and per-day caps, the run's report, undo, and voiding on any change.
- MCP sign-in needs a public HTTPS page of ours for anyone not at the bot's machine; until a domain exists, MCP apps are operator only.
- TickTick's MCP server issues no refresh token, and Todoist's tool takes only a free-text due date whose parsing is untested: the token routes stay for the operator, and the MCP route sends no due times.
- Tool lists change after consent (Asana says its authorisations reach future tools); pins void grants on any change, which may mean frequent re-approvals until measured.
- YouTube: a 10,000-unit daily quota shared by all users (unsubscribing from 30 channels uses 1,500); a lifetime cap of 100 new users while the consent screen is unverified; Google verification beyond that; YouTube's policy that every write be "clearly initiated by the user", which rules out timed unsubscribes (a rule may only propose a list); deletion within 7 days of a revoke.
- The encryption key lives in the operator's environment file: a stolen machine with that file exposes the tokens.
- A contract change when ported; more code in the other founder's area.

**Agent's assessment**
Agree, with changes: (1) operator first, Todoist only, no Google preview servers; (2) grants on the token, Mac, MCP and YouTube-playlist routes only, never for anything that reaches another person, never for webhooks (no undo) or YouTube unsubscribes; (3) YouTube to testers once the founder's consent screen exists, no daily sync until its retention duties are built; (4) as stated; (5) deferred. Disagree with any browser route on Instagram (A-016 part 3).

**Affected**
Docs: `02`, `03`, `04`, `06`, `07`, `09`, `10`, `experiments/mvp/DESIGN.md` 16 and 17 · Code: `experiments/mvp/tokens.py`, `mcp_client.py`, `oauth.py`, `mcp_mappings.py`, `grants.py`, `yt_auth.py`, `ytreads.py`, `actions/mcp.py`, `actions/youtube.py`, `actions/link.py`, `actions/__init__.py`, `connectors.py`, `places.py`, `schema.py`, `interpret.py`, `store.py`, `receipts.py`, `texts.py`, `requirements.txt` · Contract change: yes when ported (prototype now) · Needs both founders: **yes**

### A-014 · Connectors: registry fields, placements, Reminders and Calendar on the operator's Mac, and token connectors
- **Date:** 2026-11-17
- **Requested by:** Derrick (17 Nov: "see if you can add more connectors, not just email"); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `docs/06-rules-and-actions.md` › Action registry ("Later: Google Tasks …, Notion, Apple Reminders (native app only)") and › Executor (placements with sync: "Done or deleted in any connected tool → … marked done … everywhere"); `docs/03-data-contract.md` (no `connections` or `placements` tables in the prototype's store); `docs/07-privacy-and-safety.md` › Security ("OAuth tokens encrypted at rest"; here a personal token sits in an environment file); `docs/09-roadmap-and-ownership.md` (output actions are Eason's area).

**What is requested**
The prototype's action registry gains fields that say whether an action changes something outside the bot, whether that can be undone, whether it needs a fresh yes, and who may use it. On that, the first connectors: Apple Reminders and Calendar on the Mac that runs the bot (AppleScript, no account), a task app by personal token (TickTick, Todoist), and one generic webhook. Each is off unless the person who runs the bot sets it up, and each falls back to the bot's own list with a plain line.

**Why the requester wants it**
"The idea is to make it easier for them to do the work and do the work for them." Today lists and events stay inside the bot or behind a link the person must tap each time.

**Why it is better than the current approach**
A reminder or event lands where the person already looks, with no tap. No registered app or hosted sign-in is needed, so one person can try it this week. Every placement is recorded, so "undo" and "disconnect" can remove what the bot made.

**Costs and risks**
- Only the person whose machine runs the bot can use these (operator only). Testers get the fallback.
- No sync back: a reminder ticked on the phone is not ticked in the bot. `docs/06` promises sync.
- A personal token in an environment file is weaker than encrypted OAuth tokens. It is never typed in the chat, stored in the database, logged or committed.
- A webhook's effect cannot be seen or undone by the bot. The reply says so.
- AppleScript behaviour is medium confidence until tried on a real Mac. One "Don't Allow" needs System Settings to fix.
- The two tables become a contract change when this is ported to product code.
- More code in the other founder's area.

**Agent's assessment**
Agree, for the prototype and the operator only. Do not offer any of these to testers before OAuth with narrow scopes, encrypted tokens and sync exist. The design critic wanted the token connectors deferred until a person asks for one; they are built now because the founder asked for more connectors and uses one of these apps.

**Affected**
Docs: `06-rules-and-actions.md`, `03-data-contract.md`, `07-privacy-and-safety.md` · Code: `experiments/mvp/actions/`, `places.py`, `connectors.py`, `store.py` · Contract change: no (prototype); yes when ported · Needs both founders: yes

### A-013 · The operator's own mailbox: save a draft, and send after the word "send"
- **Date:** 2026-11-17
- **Requested by:** Derrick (17 Nov: "say the user wants to put something in their email. it should do that for them too. draft and send the email, it should do that for them too"); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `docs/06-rules-and-actions.md` › Safety limits ("Every created object is reversible"); `docs/07-privacy-and-safety.md` › Security ("least-privilege scopes"); `experiments/mvp/DESIGN.md` §6 ("Only to the person's own verified address"), §11 ("Sending to someone else stays out"), §15 ("The bot never sends to anyone but the person"); ownership of output actions.

**What is requested**
For the person who runs the bot, with their own mail account's app password in an environment file: the bot can save a draft into their Drafts folder, and can send one email to one recipient from their own address. A send happens only after the person replies "send" to the exact final text. Any change voids that yes. The send is held for 2 minutes, during which "undo" stops it.

**Why the requester wants it**
The founder wants the bot to do the work, in the manner of the Instinct assistant, and chose "always show, then wait for yes" for anything that reaches other people (17 Nov).

**Why it is better than the current approach**
The person no longer copies text into a mail app. The reply still comes to the person, because the mail is from their own address.

**Costs and risks**
- A sent email cannot be undone after the hold. This breaks the reversibility rule in `docs/06`.
- An app password opens the whole mailbox. The code only appends to Drafts and sends; it never reads mail. That is a promise in code, not a scope the provider enforces.
- The person's name is on text the bot assembled. A wrong draft that is approved is still sent.
- A leaked environment file leaks the mailbox.
- Outlook.com accounts cannot be used (basic sign-in is off).
- Public reports on Instinct describe two sends before approval and one case of following instructions inside an email. Hence: the yes is bound to a hash of the final text, the bot never reads the inbox, and no post text can name a recipient.

**Agent's assessment**
Agree with limits: operator only, off unless the environment is set, one recipient, 5 sends a day, never from a rule, a follow-up shortcut or the MCP server. For testers the route is a registered app with a send-only scope, which needs both founders and Google's review.

**Affected**
Docs: `06-rules-and-actions.md` (reversibility), `07-privacy-and-safety.md` · Code: `experiments/mvp/actions/mailbox.py`, `drafts.py` · Contract change: no · Needs both founders: yes

### A-012 · Doing the work: emails to other people as drafts, a cancel helper, acting on a saved post
- **Date:** 2026-11-17
- **Requested by:** Derrick (17 Nov: "Say that a user says they want to cancel their subscription. you should be able to do that for them … draft and send the email … the idea is to make it easier for them to do the work and do the work for them. the idea is instinct but for social media"); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `experiments/mvp/DESIGN.md` §6, §11, §15 (email only to the person; the bot never sends to anyone else); `docs/00-vision.md` (the product starts from saved media; a subscription is often not a saved post); `docs/07-privacy-and-safety.md` › sensitive categories (money: a list of the person's subscriptions); `docs/09-roadmap-and-ownership.md` (output actions).

**What is requested**
1. "Email my landlord that …", "draft an email to Sam about the second one": the bot shows a full draft (recipient, subject, body). The person changes it in words, then opens it in their own mail app with one tap (a `mailto:` link) and presses Send there.
2. "Cancel my X subscription": the bot finds the route (the merchant's own cancel page, the app store's subscription page, a written notice, or a phone number), gives the steps or drafts the notice, and offers a reminder to check that it went through. It never signs in as the person and never says "cancelled" itself.
3. "Apply to the second one", "book it", "buy the ingredients": the bot prepares what it honestly can (the deadline on the calendar, a checklist from the post's own words, a maps link, the shopping list) and says what it did not do.
4. "What did you do for me": a list built from the action log.

**Why the requester wants it**
Answers and reminders still leave the work to the person. The founder wants the saved post to end in a finished outcome.

**Why it is better than the current approach**
The step from "here is the post" to "it is done" shrinks to one tap or one word. The bot still sends nothing itself in this entry: the mail app sends, the merchant cancels.

**Costs and risks**
- A draft may read stiffly or wrongly. Model-written wording is checked against the person's own words and the post's text, and the person sees all of it before anything leaves.
- Cancel links rot. Each one carries the help page it came from and the date it was checked; old ones are withheld.
- A list of the person's subscriptions is money data. It stays out of models, logs, the recap and the MCP server.
- Another person's email address is held while a draft is open.
- The bot cannot see whether the person pressed Send or whether a merchant cancelled. Receipts say only what the bot knows.
- Signing in to sites as the person, reading the inbox, phone calls and payments were considered and rejected (terms, safety, and the public reports on Instinct).
- The scope moves beyond saved media.

**Agent's assessment**
Agree. It serves the vision's "act on it" and keeps every rule about who acts: the model fills forms, code builds links, the person sends. The risk to watch is scope: a general assistant is a different product. Keep the saved post as the usual starting point.

**Affected**
Docs: `00-vision.md` (scope), `06-rules-and-actions.md` (new actions), `07-privacy-and-safety.md` · Code: `experiments/mvp/drafts.py`, `cancel.py`, `postacts.py`, `offers.py`, `receipts.py`, `actions/email_link.py` · Contract change: no (prototype) · Needs both founders: yes (ownership)

### A-011 · A read-only MCP server prototype for the person's own agent, ahead of the query API
- **Date:** 2026-11-14
- **Requested by:** Derrick (13 Nov: "think more carefully about the rules, integrations and tie everything back to the original first vision"); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `docs/00-vision.md` › Out of scope for the MVP ("MCP server. Designed, built after the query API is stable"); `docs/02-tech-stack.md` (the MCP surface sits on the query API); `docs/07-privacy-and-safety.md` › sensitive categories ("hidden from agents … unless the user opts in").

**What is requested**
A local, read-only MCP server on the prototype code (`experiments/mvp/mcp_server.py`), started by hand, for one person's own agent on their own machine. It exposes search over their saves, one item's text, recent saves, their profile, rules and to-dos.

**Why the requester wants it**
The vision calls agent access "the paid core". Version 2 has outputs (message, email, calendar link, lists) but nothing an agent can read. The founder asked for integrations tied back to the vision.

**Why it is better than the current approach**
It lets the founders try the paid core on a real library now, at no model cost per call beyond the search embedding. It reuses the engine and the library view, so friends' posts stay out by construction.

**Costs and risks**
- The prototype has no stable query API. The tool shapes are not the contract and will change.
- Captions the agent reads go to that agent's provider. `docs/07` covers our providers, not the person's.
- The sensitive filter is the prototype's word list, not the tagger `docs/07` describes. Default is hidden.
- A second process loads the library (memory).
- Post text can carry instructions. Every result is marked as data, and no tool changes anything.

**Agent's assessment**
Agree as a prototype for the founders' own use only. Do not ship it to testers before the query API, the sensitive tagger and consent wording for the agent's provider exist. The design critic advised deferring it; this entry records that the build went ahead on the experiments branch because the founder asked for it.

**Affected**
Docs: `00-vision.md` (scope), `02-tech-stack.md`, `07-privacy-and-safety.md` · Code: `experiments/mvp/mcp_server.py`, its tests, `experiments/mvp/README.md` · Contract change: no (prototype) · Needs both founders: yes

### A-010 · A recap the person asks for or schedules, and rules that stay quiet when empty
- **Date:** 2026-11-14
- **Requested by:** Derrick (12 and 13 Nov: rules beyond timing; tie back to the vision); written by the coding agent
- **Status:** Proposed
- **Conflicts with:** `experiments/BRIEF-10.md` section 15 item 7 ("Timing: not a weekly digest. A message goes out when the person asks or at a time they chose."); `experiments/mvp/DESIGN.md` (an empty timed send says "nothing new" every time).

**What is requested**
1. "How did my rules do?" and a recap rule the person makes themselves ("every Sunday at 6pm send me a recap"). Never offered at setup and never sent unasked.
2. New repeating rules stay quiet on a day with nothing new, after one line the first time. Rules stored earlier keep their behaviour.
3. Reminders that end when the person says "done", one nudge for an overdue to-do, and "remind me N days before it closes" for a thing in an answer.
4. "What have I been into lately?" (rising, steady, fading, counted by code) and the theme check (pursue, practise, someday, enjoy, not me).

**Why the requester wants it**
`docs/00-vision.md` core loop steps 3 and 6 and the Understanding promise had no code. Empty sends could pause every rule through the unanswered-messages guard.

**Why it is better than the current approach**
- `docs/06` Executor step 3 already says "Nothing found → record and stop".
- The recap is opt-in, so it fits "at a time they chose".
- Every number in the recap and the trends answer is counted by code; no model call.

**Costs and risks**
- New prototype rule fields (`if_empty`, `stop_when`, content sources `trends` and `recap`) and profile labels. They are not in `docs/03` or `docs/06`.
- Theme labels are new personal statements; "delete my data" must remove them.
- Trend labels on a library that is refreshed only by exports can mislead. The answer names its anchor dates.

**Agent's assessment**
Agree. Item 1 changes a decision Derrick made on 12 Nov, so he should confirm it. Items 2 to 4 implement what the docs already describe, on prototype code.

**Affected**
Docs: `06-rules-and-actions.md` (RuleSpec fields, when ported), `experiments/BRIEF-10.md` · Code: `experiments/mvp/` (scheduler, schema, followup, profile, new `attention.py` and `digest.py`) · Contract change: no (prototype) · Needs both founders: no for item 1 (requester); yes when the fields are ported to `scrolldigest/schema/`

### A-009 · MVP v2: every kind of rule, a guessed-then-confirmed profile, outputs beyond chat, and YouTube picks from outside the library
- **Date:** 2026-11-12
- **Requested by:** Derrick, on 12 Nov 2026 after trying the first skeleton; written up by the agent
- **Status:** Proposed
- **Conflicts with:**
  - `docs/00-vision.md` › Out of scope for now: "Recommendations from outside the user's own data, habits, screen-time measurement." The request adds a block of related YouTube videos that are not in the person's library.
  - `docs/07-privacy-and-safety.md` › Honesty in outputs: "Inferred statements are labelled as inferred, with evidence; no personality labels or psychological claims." The request guesses a person's interests and skill level from their library. This is allowed only in the labelled, evidenced form; the amendment records how.
  - `docs/07-privacy-and-safety.md` › Third-party data: the open check "YouTube's derived-data clause before building YouTube summaries". The bot now reads a video's description and length from the official API and quotes lines from the description.
  - `docs/06-rules-and-actions.md` › RuleSpec (Proposed) and Action registry: the prototype's rule form grows well past the documented subset (random times, every N days, windows, exceptions, to-dos, reminders, acting on an earlier answer), and the registry gains `todo.add` and a calendar action that needs no sign-in.
  - `docs/09-roadmap-and-ownership.md` › Ownership: scheduler, executor, actions and the registry are Eason's. As in A-008, the agent builds them for the prototype.
  - Everything in A-008 still applies (prototype code, SQLite, the message channel).

**What is requested**
Make the skeleton cover what a person would really ask of it. `experiments/mvp/DESIGN.md` is the contract. In short:
- Rules for any timing a person can say (every 2 days, at random, the first Monday, several times a day, until a date) and rules that are not about timing (plain reminders, to-do lists, when new items arrive).
- Answers that give the person what they asked for: one recommended post with a reason checked against the post, the ingredients or steps, then alternatives and a wider selection. The same question must give the same answer.
- The person's context: a guess of their interests and level from their own library, which they confirm or correct in a sentence or two during setup.
- Outputs: email, a calendar link and file, a to-do list.
- Related videos from outside the library, shown apart from the person's own.
- An export routine set up during onboarding.

**Why the requester wants it**
In Derrick's words, shortened: "think of and implement all possible rules"; "it shouldn't say Why, it should give exactly what the users want"; "sometimes it says it can't find something but when I ask again it finds it"; "these should lead to a final product"; "base it upon the user's own context … make a guess, then have them validate it"; "we want to get as much as possible out of them during onboarding so that everything after feels frictionless"; "extra recommendations outside of their history but strongly related could be really good too".

**Why it is better than the current approach**
- The first skeleton handled weekly rules only. On 24 timing phrasings it read 13 correctly before the first fix. A tester who says "every other day" and gets a wrong rule stops trusting it.
- Measured on the founder's library: the "nothing found" flip came from a score cutoff, not from search. Verdicts, caches and a separate details step removed it in repeat runs (6 requests, 5 repeats each, identical every time).
- Without a level, "beginner" requests return advanced posts; without outputs, a recipe stays in a chat thread.

**Costs and risks**
- **Outside picks reverse a stated scope line.** They are limited to YouTube's official search, at most one search per answer, shown in a separate labelled block with YouTube's own title and channel. No model reads, ranks or rewords them, and the search text comes only from the person's own request. Sensitive topics are refused. YouTube's rules also require a terms page and a privacy page that name the YouTube API before outsiders use it: neither exists yet. Instagram has no lawful route, so there are no outside Instagram picks.
- **Profile inference.** The guess is shown to the person with counts as evidence and is theirs to correct. It never covers health, relationships, money, religion, politics or sexuality (a prompt rule and a code filter). It is a new store of personal statements; "delete my data" must remove it.
- **YouTube API data** (description, length) is kept at most 30 days and is quoted, not summarised. Whether quoting description lines is "derived data" under YouTube's terms is still the open check in `docs/07`; a human should read that clause before outsiders use it.
- **The export routine cannot be automatic for US accounts.** Google's data-portability API is not offered in the US and Meta documents repeating exports for the EU only. Onboarding gives links, the choices to tick and a reminder; the person still taps through the export.
- **Email needs a sending account.** Without SMTP settings, emails go to a local outbox. No sending domain exists.
- **Size.** The prototype's Python code grew from about 3,700 lines to about 17,100 lines in two days, plus about 12,200 lines of tests (measured on 13 Nov 2026). It was written by agents and checked by other agents and by tests. It is still throwaway code, and nobody has read all of it by hand.
- **Cost per message** rose: interpretation about $0.003, an answer about $0.009.

**Agent's assessment**
Agree with most of it; two parts carry real doubt.
- Rules, answers, consistency, to-dos and outputs: agree. They make the test honest.
- Profile: agree in the labelled, confirmed form above.
- Outside picks: agree only as built (YouTube, separate block, off unless asked or switched on). They move the product toward a recommender, which the vision ruled out for a reason: the promise is "use what you saved". Watch whether testers value the block or ignore it before it goes any further.
- Scope: this is a lot to put in front of the first testers at once. Sessions should start from the core (ask, rule, answer) and reach the rest only if the person goes there.

**Affected**
Docs: `docs/00-vision.md` (out-of-scope list), `docs/06-rules-and-actions.md` (RuleSpec, registry), `docs/07-privacy-and-safety.md` (profile inference, YouTube API data), `docs/10-decisions.md` · Code: `experiments/mvp/` (prototype) · Contract change: no (prototype only; the product contract is untouched) · Needs both founders: yes

### A-008 · A three-day MVP skeleton: text a request, get cited answers from your own saves on a schedule, on prototype code
- **Date:** 2026-11-12 (third version; the first proposed a hosted agent-access pilot, now in `experiments/PARKED-agent-layer-pilot.md`; the second a hand-run action test, now in `experiments/PARKED-action-test.md`)
- **Requested by:** Derrick, on 12 Nov 2026; written up by the agent
- **Status:** Proposed
- **Conflicts with:**
  - `docs/06-rules-and-actions.md` › Action registry: "`email.send` … Build first: no OAuth", and "Avoid SMS for now (US carrier registration, per-message cost)". The MVP's only action is a text message, sent by iMessage from a Mac.
  - `docs/00-vision.md` › MVP scope: outputs are "**Email** (first, no OAuth needed) and **Google Calendar** (second)", and "**Text messages** as an output" is listed as planned later.
  - `docs/09-roadmap-and-ownership.md` › Milestones: rules end to end are M4, after M0 to M3, and testers come at M5. The MVP builds rules first, on the prototype engine, and shows them to testers.
  - `docs/10-decisions.md` (28 Oct, Agreed): "Supabase for database, vectors, auth, storage and queues". The MVP uses SQLite and the demo's files on one Mac.
  - `docs/06-rules-and-actions.md` › RuleSpec (Proposed): the MVP uses a subset, with days and a time in place of a cron string, and one action.
  - `AGENTS.md` › Prototype code: "prototype scripts are not product code". Outsiders use prototype code under `experiments/mvp/`. `AGENTS.md` rules 1, 3 and 4 are set aside there.
  - `docs/07-privacy-and-safety.md` › Personal data › Sensitive categories: "hidden from agents and digests unless the user opts in". There is no tagger. The consent note says the bot reads the whole library, and health goals are declined.
  - `docs/09-roadmap-and-ownership.md` › Ownership: triggers, scheduler, executor and output actions are Eason's. The agent builds them for this prototype; Eason reviews them.

**What is requested**
Spend three days, 13 to 15 November, building a rough MVP: a person texts a request, the bot turns it into a rule with a preview, searches that person's own library of saved and watched posts, and replies on schedule with picks that link to their posts. Then show it to 5 to 10 people from 17 November. `experiments/BRIEF-10.md` (a draft) is the build plan.

**Why the requester wants it**
In Derrick's words, summarised: the product makes it easier to use what people have saved and watched; it cannot make anyone act. People see that value by trying it on their own saves, not by reading a hand-written plan or answering a test. A working skeleton shows the shape of the product, exposes its holes, and is something to put in front of users to see whether they want it.

**Why it is better than the current approach**
- The roadmap reaches a rule that runs for a real person at M4 and testers at M5. The MVP reaches both in a week.
- About 70% of the hard part exists: the demo imports exports and searches a library. The new parts are small: interpreter, composer, schedule, channel.
- It tests the product's own promise on people's own data, which the review's earlier test designs did not.

**Costs and risks**
- **Prototype debt.** The code is thrown away and rewritten after the decision that follows the sessions.
- **The channel is unofficial.** Sending iMessage from a Mac by script is not an Apple-approved route; an account can be flagged. Volume stays low and Telegram is the backup.
- **Privacy.** Testers' libraries sit on a founder's Mac, and item text and requests go to OpenAI. A consent note, a delete command, and no raw zips kept are the controls; no lawyer has read them.
- **Thin text.** About two in three of Derrick's saved recipe posts have no ingredients in the caption, and YouTube items have titles only. Answers say so plainly.
- **Strangers and payment are still the real answer.** A good demo to friends proves little; the sessions keep the earlier review's strangers, real price and marks agreed beforehand.

**Agent's assessment**
Agree. The skeleton is small given what exists, and it tests the product as Derrick describes it. Two conditions: the reliability rules in BRIEF-10 section 5 are enforced in code, not left to prompts; and the session marks are agreed before the first session. The agent drafted the two earlier versions of this amendment, which proposed other first steps.

**Affected**
Docs: `docs/06-rules-and-actions.md` (channel, RuleSpec subset), `docs/00-vision.md` (MVP outputs), `docs/09-roadmap-and-ownership.md` (milestone order, who builds the executor), `docs/10-decisions.md`, `docs/07-privacy-and-safety.md` (consent note, sensitive items) · Code: `experiments/mvp/` (new, prototype) · Contract change: no · Needs both founders: yes

### A-007 · An optional, soft "direction" input on search requests
- **Date:** 2026-11-09
- **Requested by:** Derrick (BRIEF-9 Track 3, design only), written up by the round-9 search loop (`docs/research/2026-11-09-round9.md` section 8)
- **Status:** Proposed
- **Conflicts with:**
  - `05-processor.md` › Query API, `search` params: "`query?`, `types?`, `themes?`, `kinds?`, `platforms?`, `since?`, `until?`, `exclude_item_ids?`, `limit`". There is no field for the user's current direction.
  - `AGENTS.md` rule 1: "Do not invent fields ad hoc."
  - The name: `glossary.md` already defines **Direction** as "the user's goals and theme relations, compared with where attention actually goes", and the query API has a `direction` op.

**What is requested**
- Add an optional `direction` to `search` params: `{ text?: str (≤ 300 chars), goal_ids?: [gol_…] }`. It is null by default.
- When set, the planner may sharpen the search toward it **softly**:
  - one extra low-weight list (weight ≈ 0.3);
  - a small boost (≤ ×1.1) to items close to the direction;
  - no filtering, no removal or replacement of typed words, and no effect on the instant keyword path.
- The user writes the stored direction, can edit it, and can switch it off. It lives in the private vault as user-created core data, which is never regenerated.

**Why the requester wants it**
Derrick expects the same words to mean different things depending on what the user is working toward: a search for packaging ideas from someone opening a bakery probably means packaging for baked goods. Today every search is read without that context.

**Why it is better than the current approach**
- No evidence yet. It was not built or tested in round 9.
- What supports trying it:
  - real searches are short and topical (Phase A);
  - round 9's frame showed that reading intent from the words alone does not help;
  - a stated direction is information the search text cannot carry.

**Costs and risks**
- **Contract change:** a new field in `schema/query.py` and in `05-processor.md`.
- **Overlap with `goals`:** if a direction is not simply an active goal, there will be two concepts for one idea. Recommend storing it as a goal and passing `goal_ids`.
- **Privacy:**
  - The direction is user data. It goes to the model provider inside the frame call, as the search itself does.
  - It must never reach the shared content store or a cross-user cache. A rewrite cache must key on it, or skip caching.
  - The vault privacy section (A-006 item 6) is still missing.
- **Quality risk:** a direction can pull results away from what was typed. Round 9's A1 lost −0.043 on dev by replacing the typed words.
- **Evaluation cost:** about 45 on-direction searches written by the person whose direction it is (MDE ≈ 0.05), plus about 20 off-direction searches for a no-harm check. That means roughly 300–450 of that person's grades.

**Agent's assessment**
Agree with changes. Reserve the field now, and wire it only after the evaluation above shows a gain and no harm off-direction. Prefer `goal_ids` over free text, so one concept serves both direction reports and search. If free text stays, rename the request field (for example `steer`) to avoid clashing with the `direction` op.

**Affected**
Docs: 05-processor (Query API `search` params), 03-data-contract (if a new stored field rather than `goals`), 07-privacy-and-safety (vault), glossary · Code: `schema/query.py` (none built; the experiment frame `qi-v1` already reserves a null `direction`) · Contract change: yes · Needs both founders: yes

### A-006 · Search as one index with a deterministic query planner, per-platform list sets and a tool surface for agents
- **Date:** 2026-11-08
- **Requested by:** the search loop, round 8 phase B (`docs/research/2026-11-08-architecture-review.md`), for the founders
- **Status:** Proposed (items 1–4 only after their round-8 experiments pass on `known_test_clean` / `ig_known_test`)
- **Conflicts with:** `05-processor.md` › Query API `search` ("Hybrid: vectors + keywords + facet filters, reranked") and › Performance targets; A-003's universal rewrite + HyDE.

**What is requested**
1. A code (no-LLM) query planner choosing a keyword, descriptive or structured path by query shape and the user's vault priors (platform split, creators).
2. te lists only for caption-type or untitled items, with coverage-fair fusion.
3. A creator index in the shared content store; era and affinity per user in the vault.
4. An optional second-stage refine (LLM listwise on the top 20).
5. MCP `search` accepting `mode` and structured filters, skipping our rewrite when the caller (the user's agent) supplies them.
6. A written privacy section (shared store vs private vault, key revocation) in `05-processor.md`, which is missing today.

**Why the requester wants it**
The founders asked for the cost- and performance-optimal architecture. The rewrite is ~92% of per-search cost and ~1.8 s of 2.0 s p50, never tested on short keyword searches, and redundant when the user's own agent writes the query.

**Why it is better than the current approach**
Evidence in sections 1–4 of the review: only item representation (3-large, te on Instagram) has held up on held-out; query-side add-ons are ~0 or negative there; one pipeline for both platforms costs YouTube searches.

**Costs and risks**
Unproven until the round-8 experiments pass; a planner adds a routing error mode (the round-7 router read the platform right only 55% of the time); creator profiles touch privacy (no shared profiles for mutual-follow creators).

**Agent's assessment**
Agree in direction; accept only the parts that pass held-out tests.

**Round 8 evidence per item (2026-11-09; `docs/research/2026-11-08-round8.md`, `experiments/results/r8-final.md`; status unchanged, still Proposed)**

How the evidence was gathered:
- Held-out = one scoring each of `known_test_clean` (216 real YouTube searches, primary), full `known_test` (381) and `ig_known_test` (150 LLM-written Instagram searches).
- Three pipelines were scored: H0r8 (old base), B8.5 = Q8 (items 1, 2 and 4 together, plus int8 vectors) and FM (Q8 with a gpt-5-mini refine).
- The items were **not scored separately on held-out**, so any held-out support below belongs to the package.

Per item:
1. **Planner and keyword path. Held-out support: yes (cost); quality level.**
   - On real YouTube, Q8 − H0r8 is +0.003 [−0.026, +0.031] mrr2. On the 189 instant-routed searches it is +0.010 [−0.020, +0.039].
   - Not established on `s10_2`: CI [−0.042, +0.042] on the instant-routed searches.
   - Cost is −61% per 1k typed searches ($0.049 vs $0.127). First screen p50 is 0.58 s vs 1.97 s on keyword searches.
   - Instagram instant-routed searches (50) are flat on mrr2, with `s10_2` −0.060 [−0.14, +0.013].
   - The vault platform prior (prior-p1) is part of the package's Instagram gain. It was not tested alone on held-out.
   - Wider routing (route-r2) failed on dev.
2. **te lists for caption-type items only (Instagram only). Held-out support: in direction, on a biased set.**
   - The package gains +0.110 [+0.057, +0.162] mrr2 on `ig_known_test` (Holm 1e-4), about 85% of the dev size. No YouTube loss appeared.
   - The set shares the generator's te bias. Searches with no te-only word gain +0.088 [+0.023, +0.152].
   - Needs real human Instagram searches before acceptance.
3. **Creator index. Held-out support: none; not tested on held-out.**
   - On dev, a creator list lost on both known-item sets (CI: `known_dev` −0.019 [−0.033, −0.006], `ig_known_dev` −0.022 [−0.040, −0.005]; H5d −0.018 on `known_dev`), by displacing singleton-creator targets.
   - Only the determinism fix (sorted ties) has earned its place.
   - Recommend deferring this item.
4. **Second-stage refine. Held-out support: none for the refine's own effect.**
   - The nano refine gated to YouTube-read rewrite searches rests on dev nDCG alone (TFY +0.038 [+0.010, +0.071], Holm 0.021, below its MDE of 0.045). No graded held-out set was scored.
   - On held-out refined YouTube searches the package is −0.038 (23, clean) and −0.018 (43, full) against H0r8, within noise.
   - The gpt-5-mini upgrade (FM) gains +0.026 [+0.006, +0.049] on `ig_known_test` (Holm 0.011, below the 0.03 bar and its MDE of 0.031) and +0.008 [−0.001, +0.018] on clean YouTube (Holm 0.16). It costs +$0.043 per 1k (+86%).
   - The refine costs total p95 +1.3 s (nano) to +1.5 s (mini).
   - Keep it optional and off the critical path.
5. **MCP `search` with `mode` and filters. Held-out support: n/a** (not evaluable offline). The case rests on the instant path's held-out result: when the caller supplies the query, skipping our rewrite costs no measured quality on keyword searches.
6. **Privacy section in `05-processor.md`. Held-out support: n/a** (documentation). Still missing, and still needed before items 1–4 ship.

**Related but outside the six items:** int8 item vectors (1,024 B per item, −75% RAM) were non-inferior on dev and are inside Q8's held-out result. Item vectors are part of the contract, so they belong here or in A-003. They need an int8 kernel on desktop.

**Updated assessment:**
- Accept 1 and 2 in direction now, with 2 conditional on a real Instagram search set.
- Defer 3.
- Make 4 optional. The recommended B8.5 keeps the gated nano refine on dev evidence alone; whether it stays on by default is a founder call. FM (mini) should not be the default until real Instagram searches confirm it.
- 5 and 6 are unchanged.

**Affected**
Docs: 05-processor (Query API, Performance targets, new privacy section), 07-privacy-and-safety, A-003 · Code: prototype only · Contract change: yes (creator index; `search` params) · Needs both founders: yes

### A-005 · Make search verdicts match the noise: screen on dev, confirm on large held-out sets, two judges and a human anchor
- **Date:** 2026-11-08
- **Requested by:** the search loop, round 8 phase A (validation audit; `experiments/BRIEF-8.md`), for Derrick
- **Status:** Proposed
- **Conflicts with:** `experiments/BRIEF.md` › Rules: "Adopt a change only if dev nDCG@10 gains ≥ 0.03 with the paired 95% CI above 0, or ≥ 0.02 with more wins than losses and no extra cost". Also `experiments/BRIEF-8.md` › Searches, on how `known_*` and `ig_known` are built and scored. `docs/08-evals-and-quality.md` has no requirement on judge agreement.

**What is requested**
1. **Dev becomes a screen.** An arm advances if it passes the current rule *and* survives Holm across the round's arms (one-sided paired test, α 0.025).
   - **Adoption** needs a preregistered confirmation on large held-out sets: `known_test_clean` (216), `ig_known_test` (150) and a fresh Derrick set of 40–45. Each comparison states its minimum detectable Δ beforehand.
   - Clause 2 (no-cost arms) also needs CI > 0.
2. **Two independent judges per pooled item.** Fresh Claude agents grade independently and a third adjudicates disagreements. Score with the adjudicated grade and report the single-judge result next to it. A non-Claude model may be a third vote but never the sole judge.
3. **A human anchor per held-out set.** Derrick grades a blind 60–80-item calibration sheet drawn from the pooled items (weighted to thin, low-text items). Each held-out report states AI–Derrick κ.
4. **Known-item label repair, kept separate from scoring.**
   - Hand-verify a 100-search subset of `known_test_clean` (Derrick or a blind judge).
   - Accept as target a query-matching video watched ≤ 2 minutes before the logged search time.
   - Do **not** clean labels by word overlap.
5. **`ig_known`.** Add a slice of searches generated without the te summary (caption + creator only), or report te-arm gains on `ig_known` with the lexical-match caveat.

**Why the requester wants it**
The audit (`experiments/results/validation-audit.md`) found:
- **Power.** The median per-search SD of Δ nDCG@10 is 0.12, so the minimum detectable Δ at 80% power is 0.05 on 44 dev searches, 0.075 on 21 and 0.12 on 10. Every dev near miss and every single held-out result so far sits below its MDE.
- **The rule.** Clause 1 detects a true +0.03 only 38% of the time. Clause 2 passes a zero-effect arm 13% of the time.
- **Multiplicity.** Of 30 primary dev comparisons in rounds 4.1–7, 3 passed (near-identical variants in one round). None survives Holm or Benjamini–Hochberg. The one adoption (E1) failed held-out.
- **Judges.** Single-judge pooled grades agree with a fresh judge at κ 0.54–0.66 and with Derrick at only κ 0.39–0.43, with a suggestive under-crediting of low-text items. Before the audit no Derrick–AI overlap existed, so this had never been measured.
- **Known-item labels.** 12.5% are clear noise and up to 27.5% are noise or doubtful. Grade-1 "later" videos are mostly autoplay or unrelated. The known split leaked across sessions; that part is already fixed in the protocol.

**Why it is better than the current approach**
- Most past verdicts (adopt / near miss / not confirmed) were decided by noise of the same size as the effects.
- Large known-item sets give MDEs of about 0.02–0.05 in MRR at no judging cost. That is enough to see +0.03 effects that 10–21 graded searches cannot.
- Two judges plus adjudication cut single-judge noise. In the audit, a median of three judges raised κ with Derrick from about 0.41 to 0.49.
- A small human sheet is the only way to know whether the AI judge drifts from what the user means.

**Costs and risks**
- **Fewer adoptions.** Dev wins of +0.03–0.05 will often be "screen passed, not confirmed" until the large sets confirm them.
- **Contamination.** Every held-out scoring uses up a set's clean status, so known-item sets must be refreshed (more My Activity years, more saved posts) and `ig_known` rebuilt.
- **Two judges** double the agent judging time; it is $0 in API calls with agent judges. A gpt-5-mini third vote costs about $0.12 per 1,000 items.
- **Derrick's time:** about 30–45 minutes per held-out set.
- **Known-item MRR** rewards finding one video, not good lists. Keep a graded nDCG set (dev + fresh Derrick set) for list quality and kinds.
- **Label repair** by hand can itself bias toward what the checker finds obvious, so it stays a reported subset and does not replace the auto labels.

**Agent's assessment**
Agree with all five.
- Items 1 and 3 matter most: without them the loop keeps adopting or rejecting on noise.
- Item 2 is cheap.
- Items 4 and 5 are refinements.
- The protocol-level fixes that are not contestable (grade-2-only known-item metrics, the session-disjoint `known_test` subset, MDE / Holm / grade-sensitivity reporting, pool-everything, held-out cache hygiene) are already applied in `experiments/eval/PROTOCOL.md`, marked "changed in round 8, see audit".

**Affected**
Docs: `experiments/BRIEF.md` (adoption rule), `experiments/eval/PROTOCOL.md`, `docs/08-evals-and-quality.md` (judge-agreement line) · Code: `experiments/eval/score_c4.py`, `judge.py` (two-judge merge) · Contract change: no · Needs both founders: no (Derrick as requester / eval owner)

### A-004 · YouTube items, interactions and search history in the data contract
- **Date:** 2026-10-30
- **Requested by:** the search loop, round 2 (`experiments/BRIEF-2.md` › Q5), for the founders
- **Status:** Proposed
- **Conflicts with:** `03-data-contract.md` › InteractionKind (no `playlist`), › Item (`caption` described as third-party caption text; no title field), › Enrichment (`enrichments` fields), and AGENTS.md rule 1 ("Do not invent fields ad hoc").

**What is requested**
The prototype YouTube importer and API enricher (`experiments/youtube/`, synthetic fixtures only) need contract decisions before product code:
1. A YouTube playlist add maps to `collection` with `collection_name` (weight 0.8), not a new `playlist` kind; the user's capture playlist maps to `share` with `share_audience=self`.
2. For YouTube, `items.caption` holds the video **title**; the description goes to enrichment.
3. `enrichments` gains optional `title`, `description`, `tags[]`, `topic_categories[]`, `category_id`, `default_audio_language`, `live`, `chapters[]` (`{start_s, title}`), with `refresh_by` = fetched + 30 days (YouTube API terms).
4. YouTube search history stays in `raw_records` only (no table); it is a signal for later, not an item.
5. The eval format adds a `moment` search kind whose answers carry `{start_s, end_s}` (`experiments/youtube/eval_format.md`).

**Why the requester wants it**
Derrick is preparing a Takeout and YouTube searches; the next round should start without contract questions.

**Why it is better than the current approach**
The current contract has the `platform_data.youtube` fields but no place for API metadata, chapters or search history, and no interaction kind for playlists. Mapping onto existing kinds keeps rule 4 (only adapters know the platform).

**Costs and risks**
- YouTube Developer Policies III.E.4.h ("no derived data") may cover tier-1 summaries and embeddings of API text: needs a legal read before the product stores them.
- Takeout field names and file layouts were checked against Google's documentation and community sources, not a real export; verify on Derrick's Takeout.
- Captions via the API need edit permission on the video (only the user's own uploads).

**Agent's assessment**
Agree with 1–5; verify the formats on a real Takeout first.

**Round 3 update (2026-10-31, real Takeout; `docs/research/2026-10-31-youtube-round.md`)**
- **Formats verified on a real export:**
  - watch history is HTML by default, with local times and zone abbreviations;
  - playlist CSVs carry video IDs only;
  - the YouTube product's watch history is truncated (11.5 months).
- **"My Activity" (YouTube) holds the full history from 2014 plus likes.**
  - Intake docs should ask users for both products.
  - Store import coverage dates (`watch_first_at`, `watch_last_at`).
  - Likes map to `like` (0.3).
- **Item 3 (API fields in `enrichments`) is in doubt.** Developer Policies III.E.4 item 08 bars "new or derived data" from API data. Summaries and embeddings of descriptions, tags and chapters likely count (`experiments/research/youtube-api-terms.md`).
  - Proposed instead: `items.caption` = Takeout title; API fields only for display and filtering (duration, availability), each with `refresh_by` = fetched + 30 days.
  - A legal read decides whether refreshed API text may be keyword-indexed.
  - Measured cost of not using API text: nothing overall, but real on moment and named-video searches.
- **New: video-understanding enrichment** via the Gemini API's YouTube-URL input. It doesn't use YouTube API data and is allowed in our reading; it is a preview feature.
  - Its output (description, spoken summary, timestamped segments, on-screen text) needs a home: `enrichments` with `source = video_url`, `segments[] {start_s, end_s, text}`.
  - Gate it to saved videos with no text.
- **New: intent filters on the `search` op.** These are structured filters the rewrite infers: `time_window`, `interaction` (liked / saved / never watched / rewatched), `min_duration_s`, `max_duration_s`, `shorts`. Each is applied to the user's own interactions.

**Affected**
Docs: 03-data-contract (InteractionKind, Item, Enrichment), 04-intake (YouTube), 08-evals-and-quality (moment kind) · Code: none in `scrolldigest/` (prototype in `experiments/youtube/`) · Contract change: yes · Needs both founders: yes

### A-003 · Enrich every item with one cheap text pass, index it separately, and add HyDE to search
- **Date:** 2026-10-30
- **Requested by:** the search loop (`experiments/BRIEF.md`), for the founders
- **Status:** Proposed
- **Conflicts with:**
  - `10-decisions.md` › 18 Oct: "Tiered, on-demand enrichment with a shared cache for public content · Enriching everything is too expensive."
  - `05-processor.md` › Stage 1 tiers: tier 1 = "Embedding, filter, info gate, simple facets"; LLM summaries only for "High value … or on demand".
  - `03-data-contract.md` › ItemCard: "`summary` … 1–2 lines (LLM; full-depth items only)"; › Embedding: one `item_embeddings` row per item, text = "`caption[:600]` + … hashtags".
  - `05-processor.md` › Stage 2 Index ("Keyword index: Postgres full-text search over caption, hashtags, transcript summary, facets") and › Query API `search` ("Hybrid: vectors + keywords + facet filters, reranked").

**What is requested**
1. **Tier 1 becomes an LLM text pass for every item** (except friends' posts): from caption, hashtags, creator, media kind and the user's collection names, a cheap model writes a one-line summary, facet slots (kind, topics, shown, said, place, people, vibe, use), the facets it can't know (`unknown`) and 3–5 likely searches. Run in Batch for history imports; per item for new captures.
2. **Index it separately:** its own keyword field/index and its **own vector** (same model as the caption vector), each fused into search by rank fusion as extra lists. Never concatenated into the caption text.
3. **Search adds HyDE:** the AI rewrite also writes three short invented captions for a matching post; their mean vector, mixed 0.3 query / 0.7 captions, joins the query phrases in both dense lists.
4. Keep bge-small as the one embedding model (A-001); the swap experiments did not justify a change.

**Why the requester wants it**
The brief asks to find what Muse finds, faster and cheaper, and to run later processing on the desktop. Captions alone top out: 37% of right answers share no word with the search.

**Why it is better than the current approach**
Measured with a fresh, blind evaluator per round on 16 dev searches over one 21k-item history (`research/2026-10-30-search-loop.md`):
- Honest caption-only search with a real AI rewrite: nDCG@10 0.49.
- + text pass indexed separately: **+0.059 [+0.016, +0.108]**, 13 searches better, 3 worse.
- + HyDE: **+0.022 [+0.008, +0.037]**, 10/1. Total **0.57, +0.080 [+0.036, +0.133]**.
- Held-out test (6 searches): **+0.023 [−0.010, +0.053]**, 4/1/1, recall@100 **+0.060 [+0.007, +0.107]**; HyDE alone not confirmed (+0.009, 2/3/1). All 22 searches: **+0.065 [+0.028, +0.103]**, 17/4/1.
- Appending descriptions to the caption instead of indexing them separately *hurt* vibe and people searches in the Muse ceiling test.
- Cost: **$0.18 per 1,000 items** with Gemini Flash-Lite Batch ($3.7 for a 21k history; ~15.8k items done in ~5 minutes), ~1.1 KB per item, +0.05 s per search. HyDE costs nothing extra (same rewrite call), +0.1 s.
- "Too expensive" in the 18 Oct decision assumed transcripts and video; a text pass is ~100× cheaper than a video description pass.

**Costs and risks**
- **Contract change:** ItemCard gains `facet_slots`, `unknown_facets`, `likely_searches`, `prompt_version`, `ai_run_id` for every item; `item_embeddings` gains a `view` (caption | enrichment), so two rows per item.
- **Privacy:** the user's collection names go to the LLM with the item. They must stay out of the shared content cache (cache the caption-only part per content, add collection names per user, or drop them). Friends' posts are never sent (463 items here). Queries already go to a cloud LLM for the rewrite.
- **Hallucination:** a reference check against Muse on 200 items found our text pass contradicts Muse on 9% of items, mostly the item kind; it misses 96% of audio, 60% of place and 50% of speech, which needs media.
- **Local fit:** the pass and the rewrite need a cloud LLM (or the user's agent over MCP); a local 1–4B model would take days of CPU for a backfill. Search itself stays local (bge-small + keyword index).
- **Evidence limits:** one person, 16 dev + 6 test searches; place searches got worse (one search); labels were partly grown by one judge per round.

**Round 2 update (2026-10-30, `experiments/BRIEF-2.md`)**
- **Search flow becomes two-stage.** No LLM rewrite can meet `05-processor.md`'s "search p95 ≤ 500 ms" from our infrastructure (a bare provider call is ~0.9 s p50). An instant first screen (no rewrite: 0.12 / 0.17 s p50 / p95) followed by the refined list (~2–3 s) keeps the target as **time to first screen**; add a second target for the refined list (proposed p95 ≤ 3 s) and a `stage: instant | refined` field (or streaming) on the `search` op. The instant screen scores ~0.07 below the refined list over all 22 searches.
- **Enrichment is background, not on demand.** Under the finalist, 52% of missed answers rank beyond 1,000 and only 12% sit in the top 200, so "enrich a weak search's nearest candidates" (`05-processor.md` › Tiers, "On demand") can reach at most ~12% of misses. Keep on-demand only as a supplement.
- **Gap flags pick facets, not items.** The per-item `unknown` facets predict a search miss only weakly (AUC 0.60, below a caption-richness score's 0.67), and no item-level gate selected misses better than chance. Use the flags to choose *which* facet a selected item's next media rung should fill, with the rule "unknown OR empty". Proposed media gate (no spend yet): one image for everything (~$0.30 / 1k items, Batch); audio for music/dance/trend and how-to/talking-head reels with an audio or said gap (~25% of items); full video for reels with weight ≥ 0.8 (~15%). Details: `experiments/results/r2-q1-gap-flags.md`.
- **Not adopted in round 2:** a library profile in the rewrite prompt (+0.006), a "look first" rewrite (+0.024 on dev, −0.038 on the held-out test, +0.007 over all 22), faster or shorter rewrite models (−0.011 to +0.010 at 3–5× the cost), and routing lookups past the rewrite (fires on 2 of 13 searches).

**Round 3–4 update (2026-11-03; `docs/research/2026-10-31-youtube-round.md`, `docs/research/2026-11-03-combined-loop.md`)**
- **The text pass is a per-platform decision, not a universal one.**
  - It helps Instagram: +0.059 in round 1; +0.051 on Derrick's fresh held-out searches in round 4.
  - It does not help YouTube, whose Takeout titles are already descriptive: −0.046 in round 3; −0.02 on held-out in round 4.
  - Item 1 should read "every **Instagram** item", plus YouTube items with no title. It should not cover all YouTube items.
- **Item 2 needs coverage-fair fusion.** Adding the text pass as extra RRF lists rewards items just for being in more lists. In one index with both platforms, that let enriched Instagram items take about half of YouTube searches' top 10.
  - **Coverage-fair fusion:** an item outside a list gets its own-list score in that list's place. It removes most of the crowding (from 53% to 24% of YouTube's top 10) and was +0.059 over plain fusion on dev.
  - Some crowding remains, so YouTube searches still lose a little on held-out.
- **"Enrich only where the text is thin" needs care in how it's built.**
  - Separate lists for thin items only gave those items two full votes and failed (−0.18).
  - Routing under coverage-fair fusion worked on dev (+0.050 with te on about 60% of items) but was not confirmed on held-out.

**Agent's assessment**
Agree. It is the only change in 24 experiments that clearly cleared the bar, it is cheap and fully batchable, and it fits the derived-data rules (rebuildable, versioned by prompt and model). Recommend accepting 1, 2 and 4 now, with collection names kept per user; accept 3 (HyDE) as an optional extra, since it is free but was not confirmed on the test split; and revisiting when media arrives (the same separate-field pattern should carry a media description pass).

**Affected**
Docs: 03-data-contract (ItemCard, Embedding), 05-processor (Stage 1 incl. › On demand, Stage 2, Query API › search, Performance targets), 07-privacy-and-safety (collection names to the LLM), 10-decisions (18 Oct row) · Code: none in `scrolldigest/` yet (prototype in `experiments/methods/`) · Contract change: yes · Needs both founders: yes

### A-002 · Getting thumbnails, keyframes and audio for each reel
- **Date:** 2026-10-30
- **Requested by:** Derrick
- **Status:** Proposed
- **Conflicts with:**
  - `AGENTS.md` › rule 7: "Preference order: data the user hands us (exports, DM shares, Takeout) → official APIs → paid providers with clear terms. No logged-in bot accounts, no evading rate limits or blocks."
  - `04-intake.md` › Rules of the road, and `10-decisions.md` › Sep: "Official Instagram API only for capture; no logged-in automation."

**What is requested**
Get visual and audio content for each reel without depending on a scraping vendor, ideally with "microdownloads": fetch only the streaming manifest, the audio track and a few keyframes instead of whole videos, and feed those to the description pass and to multimodal embeddings.

**Why the requester wants it**
Thumbnails and frames likely carry the most information about a reel, and search results show captions are the ceiling (37% of right answers share no words with the query). Meta's oEmbed stopped returning thumbnails in Nov 2025. Relying on a third-party scraper (Apify) is fragile and outside our control.

**Why it is better than the current approach**
The docs give no route to images or audio at all, so the visual/audio searches (vibe, said/shown, audio, more-like-this) stay capped. Partial downloads cut bandwidth and model cost: a few keyframes plus audio costs roughly 2–4× fewer Gemini tokens than the full video (video ~100–300 tokens/s; audio 32 tokens/s; an image ≤384 px 258 tokens, per Google's token docs).

**Options considered**

| Route | What it gives | Platform-terms risk | Verdict |
| --- | --- | --- | --- |
| A. Official DM-share webhook, then partial (HTTP range) reads of the media we receive | Ongoing captures. Meta's docs only say "the URL for the shared media or post" is included; whether it's a media file must be confirmed with a real webhook | Low: official API, user-initiated | **Do first:** capture one real webhook as a fixture |
| B. On-device capture in the desktop app / browser extension (the user's own client already loads the media they view or share) | History and ongoing; data stays local; fits local-first | Low–medium: the user's own session on their own device; no bots | **Plan with the desktop app** |
| C. Public post-page metadata (og:image) fetched logged-out, rate-limited, only for items in the user's import | Thumbnails for history imports | Medium: Meta's terms forbid automated collection without permission; a 2024 ruling (Meta v. Bright Data) didn't find logged-out scraping of public data breached them on that record, but it is not a green light, and Meta could revoke the app we need for DM capture | **Only after legal review**, thumbnails only |
| D. Private streaming manifests (DASH) via Instagram's internal web/app APIs | Audio + keyframes, cheapest bandwidth | High: private endpoints, usually logged-in sessions, actively blocked, fragile; conflicts with rule 7 | **Not recommended** |
| E. Third-party providers (Apify etc.) | Metadata incl. song title/artist, thumbnails | Medium; vendor dependency | Fallback only, behind the enricher interface |

**Costs and risks**
Routes B–E carry platform risk to the one Meta relationship we depend on (DM capture). Partial reads of official media (A) still need the media URL to be a file; if it's only a post link, A gives no media.

**Agent's assessment**
Agree with the goal; disagree with D. Recommend A now, B as the main route for history once the desktop app exists, C only after a legal check, E as fallback. The microdownload idea itself is good and applies to A and B: range reads of keyframes + audio instead of whole files.

**Affected**
Docs: AGENTS.md (rule 7 wording if C is accepted), 04-intake, 07-privacy-and-safety, 10-decisions · Code: intake enrichers · Contract change: no (new enrichment fields covered by A-001) · Needs both founders: yes

### A-001 · How reels are stored and searched
- **Date:** 2026-10-30
- **Requested by:** Derrick
- **Status:** Proposed
- **Conflicts with:**
  - `03-data-contract.md` › Item: "One piece of content, stored once per user however many times they touch it." (proposes shared content + per-user items)
  - `03-data-contract.md` › Embedding: one vector per item, "Index with HNSW (cosine)". (proposes item + chunk vectors, a versioned search text, exact search per user for now)
  - `02-tech-stack.md` › Embeddings: bge-small only. (confirms bge-small as the single model for cloud and desktop; adds OpenAI 512d as a tested fallback)
  - `07-privacy-and-safety.md` › Friends: "The recipient of a friend share is not stored on the interaction." (proposes opt-in storage)
  - `10-decisions.md` › 15 Oct: "Transcripts not stored." (proposes a per-source rule)

**What is requested**
Adopt the storage and search design in [research/2026-10-30-search-storage.md](research/2026-10-30-search-storage.md): shared `content` rows with an assembled, versioned `search_text`; item and chunk vectors; a weighted keyword index; facets; audio title/artist; and a search flow of AI rewrite + meaning + keyword search, rank fusion and pseudo-relevance feedback, with thin items held out of meaning search until enriched.

**Why the requester wants it**
Search is the part every later feature uses (rules, boards, digests, MCP). Captions-only, one-vector-per-item search found the right reel in the top 10 well under half the time on real searches, and failed outright on audio and on content that is only said or shown.

**Why it is better than the current approach**
Measured on 22 real searches over a 20k-item history: meaning search alone 0.22–0.34 nDCG@10; the proposed flow 0.50–0.51, with ~57% of the top 10 correct and the first right answer usually near the top (MRR ~0.9). Sharing content means each public reel is enriched and embedded once for every user. One open model everywhere lets the cloud's first report hand vectors straight to the desktop app.

**Costs and risks**
A data contract change before any production data exists (cheap now, expensive later). More derived tables (chunk vectors, search text versions). Storing share counterparts, even opt-in, weakens a privacy default and needs clear consent. Per-source transcript rules need a terms check per platform. Results come from one person's data and 22 searches.

**Agent's assessment**
Agree. The measured gains are large compared with the noise, the changes are additive to the existing raw/core/derived rules, and the riskiest part (share counterparts) is opt-in. Recommend accepting items 1, 2 and 5 now, and 3 and 4 after the privacy and terms checks.

**Affected**
Docs: 03-data-contract, 02-tech-stack, 05-processor (Index, Query API, Search), 04-intake (audio metadata, description pass in the benchmark), 07-privacy-and-safety, 10-decisions · Code: none yet · Contract change: yes · Needs both founders: yes
