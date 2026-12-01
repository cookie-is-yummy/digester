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
### A-008 · Let the person override "always asks" for one action, after two warnings
- **Date:** 2026-12-01
- **Requested by:** Derrick
- **Status:** Proposed (prototyped in `app/` on `claude/adoring-mendel-0juis3`; not merged)
- **Conflicts with:** A-004 › Agent's assessment, the auto-mode limits Derrick accepted on 30 Nov ("deleting things and sending to other people still ask the user")

**What is requested**
On a plugin's Permissions tab, an action that deletes things or reaches other people (`alwaysAsks`) can be set to "Always allow" for that one action, so rules and tasks that use the plugin run it without asking. The person is warned twice first: a dialog says what it means, then a second step asks them to tick that they understand before the button works. The action then keeps an orange warning mark, and its row says how to set it back. Setting a whole heading to "Always allow" leaves these actions as they are.

**Why the requester wants it**
"In case the user really wants it to be auto." Asking every time can be the wrong default for someone who has decided they trust a task with, say, deleting the calendar events it made itself.

**Why it is better than the current approach**
The person owns their accounts; a hard rule they can't change pushes them to work around it (or to stop using auto mode at all). One action at a time, after two warnings, keeps it a deliberate choice rather than a default.

**Costs and risks**
It removes the one guarantee A-004 gave for auto mode: that a task fooled by third-party text (a caption, a comment, later an email) still can't delete or send without asking. With the override on, an injected instruction can do exactly that, with no one checking. Deleting may not be undoable, and sending to other people never is. Support and trust cost if it goes wrong, even though the person chose it. The backend must check the override itself (the app sends `confirmed` with the change; a store refuses "allow" on an `alwaysAsks` action without it), and every run must still be logged where the person can see it.

**Agent's assessment**
Agree with changes, reluctantly. Keep it per action (never per plugin or per heading), behind both warnings, and visible afterwards. Also recommended before it ships: keep the override off for actions that send to other people until outbound email exists and has been tested against injected text, and keep showing every auto-run of an overridden action in History with a way to undo it where possible. Because it changes a limit both founders accepted in A-004, it needs both founders.

**Affected**
Docs: amendments (A-004), 06, 07, 10 · Code: `app/src/plugins/` (`applyPermissions`, stores, `usePluginDetail`), `app/src/components/plugins/PluginPermissions.tsx`, `OverrideDialog.tsx` · Contract change: no (plugins are app-side) · Needs both founders: yes


### The app direction, 30 Nov 2026 (context for A-001 to A-007)

Derrick presented a larger product shape on 30 Nov 2026, with eight mock screens. In one paragraph: a desktop app (phone later) that looks like a familiar AI chat, cites the user's own media history in its answers, embeds the platforms in a side panel so the user can scroll without leaving, offers a finite **self-scroll** feed built from their own history, logs each scroll session into a digest, shows a consumption history, lets scheduled agents act on their content, and gives them canvas-style vision boards inside projects.

The existing pipeline (intake → raw → adapters → processor → query API) stays as the engine underneath. The amendments below record where the new direction contradicts the docs. **Scope (decided 30 Nov):** this direction is confirmed, as a **separate second MVP** (`11-app-mvp.md`). It is not part of the current MVP. Docs 00 to 09 keep describing MVP 1 and its rules stay in force for MVP 1 code; the amendments below apply to MVP 2 only. Each "Agent's assessment" records the conditions the direction was accepted with. Eason's acceptance is recorded on Derrick's word; he can confirm or object here.

Unchanged and reconfirmed in the same conversation: the agent asks for confirmation before any side effect; MCP remains the paid core; DM contents are never read; reading email is a later plugin, not core.

### A-007 · Boards hold titles, thumbnails and user-selected excerpts
- **Date:** 2026-11-30
- **Requested by:** Derrick
- **Status:** Accepted for MVP 2 (2026-11-30, by Derrick; Eason's acceptance as reported by Derrick)
- **Conflicts with:** `07-privacy-and-safety.md` › Platform terms ("no media downloads where forbidden") and `10-decisions.md` 28 Oct ("Vision boards … come later in the frontend")

**What is requested**
Boards become a canvas the user drags items onto from the embed panel, across platforms. A board item shows title and thumbnail (logo or known metadata when no thumbnail exists), and can hold quotes, article excerpts and the user's own notes. Boards live inside projects.

**Why the requester wants it**
"Links don't look as good." People picture an ideal from things they have already seen; the board should show those things. Paywalled text is only saved when the user has access to it (a quote collection, a reading list).

**Why it is better than the current approach**
A board of bare links is not a vision board. The backend groundwork (`similar`, `suggest_for_board`, `boards` tables) already exists in the design.

**Costs and risks**
Storing thumbnails and paywalled excerpts on our server is redistribution of third-party media. Contract change: board items gain excerpt, note, position and thumbnail reference fields.

**Agent's assessment**
Agree with changes: thumbnails are cached on the device or loaded from the platform's own URL, never copied to our server; excerpts are stored only when the user selected them, as user data; the server holds links, titles and the user's notes. Derrick agreed to these conditions on 30 Nov.

**Affected**
Docs: 00, 03, 07 · Code: none yet · Contract change: yes · Needs both founders: yes

### A-006 · Estimated sessions and a consumption history
- **Date:** 2026-11-30
- **Requested by:** Derrick
- **Status:** Accepted for MVP 2 (2026-11-30, by Derrick; Eason's acceptance as reported by Derrick)
- **Conflicts with:** `07-privacy-and-safety.md` › Honesty in outputs ("'Time spent' requires on-device data (later native app) and must not be estimated as if measured") and `00-vision.md` › Out of scope ("habits, screen-time measurement")

**What is requested**
Group consumption into sessions with a digest per session, and show a consumption history (activity heatmap, topics, share by platform). Before the app measures anything, sessions are estimated from export timestamps and shown as approximate ("~1h"), with the basis on hover. Once the user scrolls inside the app, sessions are measured. Sources: exports, connectors, what is viewed in the in-app browser, optionally a screen-time import. For reading history specifically (unverified, to be checked per publisher): the publisher's privacy data export, saved-article lists, integrations with read-later apps, and an optional browser-history import filtered to a list of media sites.

**Why the requester wants it**
Most people have never seen this data. It lets them notice how much they consume and from where, and shows them what we do with their data.

**Why it is better than the current approach**
The doc's objection was estimating "as if measured". Labelled estimates, replaced by measured data from the app, keep the honesty rule's intent.

**Costs and risks**
Instagram exports hold views for about the last 7–11 days only, and Takeout has start times without durations. A platform-share chart built from exports reflects what the exports contain, not what the user watched. Contract change: a sessions table with an `estimated` flag. Browser history is among the most sensitive data a person has; a filtered import must do the filtering on the device, so unrelated history never reaches us (accepted by Derrick, 30 Nov).

**Agent's assessment**
Agree with changes: every estimated figure is marked as estimated in the data, not only in the UI; the platform-share chart states its basis ("from your exports") until measured data exists.

**Affected**
Docs: 00, 03, 07 · Contract change: yes · Needs both founders: yes

### A-005 · Personal context document, projects, and themes learned from feedback instead of a theme check
- **Date:** 2026-11-30
- **Requested by:** Derrick
- **Status:** Accepted for MVP 2 (2026-11-30, by Derrick; Eason's acceptance as reported by Derrick)
- **Conflicts with:** `00-vision.md` › Core loop step 3 (theme check), `10-decisions.md` 28 Oct ("the rest comes from the theme check") and 20 Oct (*someday* relation), `AGENTS.md` rule 2 (core and derived stay separate)

**What is requested**
1. A **personal context** document (Markdown) that the AI writes automatically about what the user is working on and toward. The user opens it from the sidebar and can add and delete.
2. A **never-mention** document written by the user. Anything listed there must not appear in the context. A deleted line may be written back by the AI unless the never-mention document covers it.
3. **Projects** and sub-projects, created by the user to group chats, boards and self-scrolls, and usable as a filter and a signal of direction.
4. The **theme check screen is removed**. Themes and their relations are still stored, but the user never sees a check. They are inferred from what the user prompts and says in chat, and tested by showing content in the self-scroll and using the like/dislike feedback.

**Why the requester wants it**
Context should follow what is happening now (a trip next week matters when they ask about Europe). A form is slower than learning from use.

**Why it is better than the current approach**
Feedback on real content is continuous and costs the user nothing extra. A readable document makes what we know inspectable, which serves the trust positioning.

**Costs and risks**
The context is derived (rebuildable); the never-mention document, projects and manual additions are user data (never regenerated). These must be stored separately or rule 2 breaks. Liking a video says "more of this", not whether a theme is *pursue*, *enjoy* or *someday*, so "watching is not wanting" loses its main input. Inferred lines (for example a skill level) need the inferred label that `07` requires.

**Agent's assessment**
Agree with changes: keep the two-store split above; relations are kept in the data and inferred from chat (confirmed by Derrick, 30 Nov); an inferred relation is stored as inferred, is visible in the context document, and can be corrected there; auto-written lines carry their evidence.

**Affected**
Docs: 00, 03, 05, 10, glossary · Contract change: yes · Needs both founders: yes

### A-004 · Agent tasks: scheduled LLM agents with tools, beside processor rules
- **Date:** 2026-11-30
- **Requested by:** Derrick
- **Status:** Accepted for MVP 2 (2026-11-30, by Derrick; Eason's acceptance as reported by Derrick)
- **Conflicts with:** `AGENTS.md` rule 6 ("The LLM fills forms; code acts … An LLM never calls an output integration directly") and `10-decisions.md` 28 Oct ("Every request compiles to a RuleSpec")

**What is requested**
A second kind of rule. Processor rules stay as RuleSpecs. **Agent tasks** are prompts ("You are Derrick's history librarian…") run on a schedule or on an event (every Sunday, every calendar change, random times a week) with tools. The chat proposes them when useful; some are created by default (context manager, theme and focus updater). Each states where its output goes. Limits by plan: Free has one, Pro and Max more, all bounded by usage credits.

An opt-in **auto mode** per user: instead of asking the user, a separate verifier agent checks each action a task wants to take and lets it run if it finds no problem.

**Why the requester wants it**
RuleSpecs cover "send me X on a schedule". They cannot express open-ended helpers that maintain context or look for inspiration.

**Why it is better than the current approach**
It covers the helpers in the mocks without stretching RuleSpec. It matches how users of AI products already think about scheduled tasks.

**Costs and risks**
A scheduled agent runs with nobody watching, so "confirm before acting" has no one to ask. Event-triggered tasks spend credits in the background. Task prompts read third-party text (captions, later email), which is the prompt-injection path rule 6 exists to close.

**Agent's assessment**
Agree with changes: an agent task may call only actions in the action registry; its destinations are fixed and confirmed when the task is created; anything outside that list becomes a proposal the user confirms; each task has a credit cap per run and per month.

On auto mode: agree with limits. A verifier lowers the risk but is itself an LLM reading the same material, so it can be fooled the same way. Recommended limits: the verifier sees the proposed action and the task's confirmed scope, not the raw third-party text; auto mode covers only actions we can undo (tracked placements); deleting things and sending to other people still ask the user; every auto-approved action is logged where the user can see and reverse it. Derrick accepted these limits on 30 Nov.

**Affected**
Docs: 01, 03, 06, 10, glossary · Contract change: yes · Needs both founders: yes

### A-003 · Self-scroll, with optional results from outside the user's own history
- **Date:** 2026-11-30
- **Requested by:** Derrick
- **Status:** Accepted for MVP 2 (2026-11-30, by Derrick; Eason's acceptance as reported by Derrick)
- **Conflicts with:** `00-vision.md` › Out of scope ("Recommendations from outside the user's own data")

**What is requested**
The **self-scroll**: a finite feed answering a query ("things that might inspire my next project") from the user's own watches and saves, played in the embed, with like/dislike on each item. A toggle adds results from outside their history. Outside results come from the YouTube search API; Instagram results from web search first, a paid provider if needed. Feeds can be filtered by project or opened for a board.

**Why the requester wants it**
The archive is unsearchable and normal scrolling is "gambling". Derrick considers this the main wow factor. Outside results also widen sources and reduce bias. The feed is finite by design until the user asks for more.

**Why it is better than the current approach**
It gives the processor's search and `similar` operations a daily-use surface, where the docs only had reports and rules.

**Costs and risks**
Success measure agreed in conversation: the share of shown items the user likes; time in app is a side signal, not a target. Outside results need a ranking and safety pass we have not designed. Instagram has no official search for this.

**Agent's assessment**
Agree. Build own-history first; add outside results from YouTube only, and decide on Instagram after measuring whether it is needed.

**Affected**
Docs: 00, 05 · Contract change: yes (feed sessions, feedback) · Needs both founders: yes

### A-002 · Embedded platform sessions in the app, viewing observed on the device
- **Date:** 2026-11-30
- **Requested by:** Derrick
- **Status:** Accepted for MVP 2 (2026-11-30, by Derrick; Eason's acceptance as reported by Derrick)
- **Conflicts with:** `AGENTS.md` rule 7 ("No logged-in bot accounts, no evading rate limits or blocks") and `10-decisions.md` Sep ("Official Instagram API only for capture; no logged-in automation")

**What is requested**
1. The app embeds the platforms in a webview. The user logs in themselves; sessions and passwords stay on the device. Only reel and post feeds are shown, not DMs.
2. The app records what the user views there, as a capture source that replaces exports over time. Preferred method: observe navigation and request URLs, without injecting code into the page.
3. The agent never drives the webview without the user's hands on it. Guided data-export setup happens with the user logged in and watching.
4. Later, with explicit permission, tokens may be stored on the server for automations that must run while the device is off.
5. Tasks that search Instagram for trends use an "agent Instagram" account of ours, not the user's.

**Why the requester wants it**
Users should not have to leave to scroll, cited items should open in place, and watching directly is better data than exports or scraping.

**Why it is better than the current approach**
Exports are one-off and DM shares take effort. Observed viewing is continuous and gives real durations.

**Costs and risks**
Embedding gives no permission: platforms do not grant a host app rights over what happens in the frame. Recording views from a logged-in session is outside what platform terms plainly allow, and platforms have acted against third-party clients. Whether URL observation is enough to identify each reel in a feed must be tested in a prototype.

**Agent's assessment**
Agree with parts 1 to 3. **Disagree with part 5:** an account of ours searching Instagram is the logged-in bot account rule 7 forbids, and it risks the product account that DM capture depends on; use web search or a paid provider behind the enricher interface. **Part 4 needs narrowing:** official OAuth tokens (Google, YouTube) on the server are already in the docs; session cookies for Instagram or a news site should never leave the device, whatever the user consents to.

**Update, 30 Nov:** Derrick withdrew part 5 as written and accepted device-only session cookies for now. Open: a compliant way for agents to search sites that have no search API (official APIs where they exist, web search, paid providers with clear terms).

**Affected**
Docs: 01, 04, 07, 10 · Contract change: yes (new capture source) · Needs both founders: yes

### A-001 · The product is an app with its own chat; frontend and desktop app move to the front
- **Date:** 2026-11-30
- **Requested by:** Derrick
- **Status:** Accepted for MVP 2 (2026-11-30, by Derrick; Eason's acceptance as reported by Derrick)
- **Conflicts with:** `10-decisions.md` 28 Oct ("Backend first; frontend deferred"; "Local database / desktop app (Electron) is a future direction, not MVP"), `00-vision.md` › Business model, and `09-roadmap-and-ownership.md` › Ownership

**What is requested**
A desktop app first, phone later, whose home screen is an AI chat. Answers cite the user's own reels, videos and articles and use the personal context. Plugins (calendar first, email later) are read for context and acted on with confirmation. Free users get a cheap model; paid tiers get better models within a credit quota. MCP remains the paid core. Some data stays on the device; data needed for scheduled work and MCP lives on the server, and the app always says which. Which data sits where is deferred until the stored data is defined.

Ownership loosens: Derrick owns the app and the more technical work; Eason owns more of the frontend and works on the app's frontend. The strict per-layer split in `09` no longer applies.

**Why the requester wants it**
People are used to AI chat and will start working at once in a familiar interface. The earlier shape (reports and emailed rules) is "fine" but smaller than the vision.

**Why it is better than the current approach**
It gives the product a place users return to daily. The pipeline already designed is what makes the chat's answers personal, so little backend design is wasted.

**Costs and risks**
Scope grows several times over with no code written yet. The stack gains an app framework and a second language; someone must own the app. Inference becomes a per-user cost. A split between device and server storage needs a rule for each table.

**Agent's assessment**
Agree on direction. Derrick intends to build and self-test before testers. Recommended first slice: the chat citing the user's own history from an export, which needs none of A-002.

**Affected**
Docs: 00, 01, 02, 09, 10 · Contract change: yes · Needs both founders: yes
