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

### A-014 · Let the person list friends' posts in their own History
- **Date:** 2026-12-03
- **Requested by:** Derrick
- **Status:** Accepted (3 Dec, by both founders), with the agent's changes: own accounts confirmed first, at the start; the list off by default, links and handles only, History only. `AGENTS.md` rule 8, `docs/07-privacy-and-safety.md` › Friends and `docs/10-decisions.md` are updated. Nothing is built yet: it waits on H-B5 and H-B6 (`docs/12-app-backend.md`).
- **Conflicts with:** `AGENTS.md` rule 8 ("Friends' posts appear as counts only in any report") and `docs/07-privacy-and-safety.md` › Friends ("posts by mutual follows and shares received from friends are counts only in every report, digest, log and eval. Their captions are never shown or sent to an LLM"), and the tracker's line under A-012 ("Friends' posts are counted, never listed").

**What is requested**
A setting, off by default, that lists friends' posts in a session on the History page, beside the person's own items, where today they are only counted ("2 friends' posts aren't listed", A-013 F26).

**Why the requester wants it**
"(a) sounds good but also we should give them the option to enable it." The History page is the person's own record of what they watched; a count says the time includes things they can't see. Part of the problem is misclassification: "personally, I send lots of things to my own accounts but currently this is treated as 'sending posts to friends'." That part is H-B5 in `docs/12-app-backend.md` and fits the docs (`docs/05-processor.md` › own-account suggestion); it needs no amendment and should come first.

**Why it is better than the current approach**
The person sees their whole session, in their own History, behind their own switch. They watched these posts already; listing them back to the same person shows nothing new to anyone else.

**Costs and risks**
- Captions of friends' posts would be shown, which rule 8 forbids in every output. To limit it: list only the link and the creator's handle ("A post by @…"), never the caption, even with the setting on.
- The rule is simple to check today: friends' rows never leave `LibraryView`. A listing path means one place where they do, and a risk they reach a digest, search or an agent through it. It must stay out of every LLM input, digest, search result, board reading, log and eval, with a test for each.
- A friend's post can be deleted or made private after it was watched; the list would keep a link to it (the link only, nothing fetched).
- Once own accounts are confirmed (H-B5), much of what's counted as friends' posts may become the person's own and be listed anyway, which may be enough.

**Agent's assessment**
Agree with changes, and later. Do H-B5 first and see how much is still counted as friends' posts. If the switch is still wanted: off by default, links and handles only, never captions, and History only (not the tracker, a digest or any agent). Rule 8 is in `AGENTS.md`'s non-negotiable list, so it needs both founders.

**Decision (3 Dec)**
Both founders agree, with the changes above, "especially confirming which accounts are yours at the start". Also asked for: a page for each such platform where the person crosses off or adds accounts on their list, and exports from more than one account of theirs (A-013 F32; `docs/12-app-backend.md` H-B5, H-B9).

**Affected**
Docs: `AGENTS.md` rule 8, `docs/07-privacy-and-safety.md` › Friends, A-012's tracker line, `docs/12-app-backend.md` (H-B6) · Code: search-loop `sessions.record` (friends' rows are dropped there), the app's History list · Contract change: no (a `friend: true` mark on a listed item, in the app's session shape) · Needs both founders: yes

### A-013 · One list of the UI decisions the backend work is waiting on
- **Date:** 2026-12-03
- **Requested by:** Derrick
- **Status:** F1–F18 decided by the requester on 3 Dec (none touches the contract): the "Decided" column. F19–F23 (page 4) added and decided on 3 Dec. F24–F28 (page 5) added and decided on 3 Dec; F26's listing of friends' posts is A-014 (Proposed). F29–F31 (page 6) added and decided on 3 Dec. F32 (own accounts, from A-014's decision) added on 3 Dec, open. F33–F38 (page 7) added and decided on 3 Dec. F57–F62 (the design system) added on 17 Dec; F57–F66 decided on 18 Dec; F67 (Settings moved onto it) added and decided on 18 Dec. F68 (Plugins moved onto it) added and decided on 18 Dec. F69–F72 (page headers, imports, direct connections, a running import's steps) added and decided on 18 Dec. F73 (Rules moved onto it) and F74 (no flicker in its tabs and search) added and decided on 18 Dec. F75 (Tracker moved onto it) added and decided on 18 Dec. Still a standing list, like search-loop A-037 the other way round: rows are added page by page as `docs/12-app-backend.md` is filled in, and each row is decided on its own (the last column). It becomes A-F013 when the two branches' amendments are numbered apart at the merge.
- **Conflicts with:** nothing yet. Each row asks how a screen should show something the backend now does (or will). A row whose answer changes a doc says which.

**What is requested**
Collect, in one place, every point of the backend integration where the app needs a decision about its screens: what to show, where, and in what words. The code waits on these; everything that doesn't need a decision is done in the page's own commit.

**How to read it**
- *Needs*: what has to exist first. "Now" means the backend already sends it.
- *Recommendation*: what the agent would build. It follows the design's patterns (colour fades, small single moves, quiet text in muted ink).
- *Decided*: the founder's answer, with the date. Empty until then.

**1. Chat**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F1 | **A Stop button** while an answer runs | A cancel route (docs/12 C-B1) | (a) the send button turns into a stop square while answering; (b) a "Stop" text button under the running status | (a): same place and size, a colour fade between the two icons | 3 Dec: (a), a **red** stop square in the send button's place and size. Built; hidden on the backend until C-B1 |
| F2 | **A confirm card for a rule waiting for a YES** | A stream event (C-B6) | (a) a card under the answer with the rule's preview, "Start" and "Not now"; (b) a line with a link to the Rules page | (a), with the same preview text the Rules page shows; "Not now" leaves the rule waiting | 3 Dec: (a) as recommended. Built against the proposed event (C-B6) |
| F3 | **A note under an answer for what it changed in the personal context** | A stream event (C-B6) | (a) one muted line, "Added to your context: …", that opens the line on the Context page; (b) nothing in the chat, a dot on the Context row | (a), with an undo on hover | 3 Dec: (a) as recommended, and always in the right place: after the answer, never among its status lines. Built against the proposed event (C-B6) |
| F4 | **Consent to looking things up on the web** | An app endpoint for it (today only the test page has one, A-028) | (a) asked once, the first time "Include results outside my watches and saves" is turned on; (b) in onboarding; (c) in settings only | (a), and shown again in settings | 3 Dec: (a), asked once, and changed later in settings (F5). Waits on C-B10 |
| F5 | **Settings for the privacy level, the taste record and links-only answers** | App endpoints for them (A-025, A-026) | (a) a Settings page from the account menu, one section each; (b) on the Context page | (a) | 3 Dec: a settings **pop-up**, opened from the profile at the foot of the sidebar; built later. Waits on C-B11 |
| F6 | **The daily spend cap** | Now (one line in the chat) | (a) keep the backend's one line; (b) a usage view in settings | (a) now, (b) with sign-in and plans | 3 Dec: both: keep the one line, and a usage view in settings. The cap is $20 a day while testing and demoing (C-B12) |
| F7 | **Word-by-word reveal** of an answer that comes whole | Now | (a) none; (b) a quick blur-in by paragraph | (a), or (b) if the answer's arrival feels abrupt | 3 Dec: a paragraph (and a card) at a time while the answer comes whole; word by word again once the check can run while streaming (C-B8). Built |

**2. Self-scroll**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F8 | **A scroll session started from a chat's answers** (`fromChatId`) | Now | (a) a "Scroll through these" button in an answer's footer, when it has cards; (b) an item in the chat's own menu | (a): opens a new scroll session seeded with the chat's cards, under the chat's project | 3 Dec: (a). Built; checked live |
| F9 | **"View all" scroll sessions** | History (docs/12 section 5) | (a) History, filtered to scroll sessions; (b) a list page of its own | (a) | 3 Dec: (a). With History (section 5) |
| F10 | **The box under the feed** ("Ask a question about what's going on") | A chat that takes a session's results as its subject (search-loop plan) | (a) answers in a panel over the feed; (b) opens a new chat about the session | (b): one kind of chat, and the session is linked from it | 3 Dec: (a) **for now**: the person pauses a video and asks what's going on in it; the answer reads that moment ("reads the screen"). Waits on S-B5 |
| F11 | **The model and effort pickers under the scroll box** | Now (the backend doesn't read them for a search, S-B2) | (a) hide them in scroll mode; (b) keep them, dimmed, with a note | (a), until the backend reads them | 3 Dec: the recommendation. Built |
| F12 | **Confirm three choices made on 3 Dec**: the creator after a video's title in muted ink; "24+ results" while more may come; "Nothing you've watched or saved matched that." when a search finds nothing | Built | Keep, or change | Keep | 3 Dec: confirmed |

**3. Workspace and personal context**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F13 | **How much of a project a chat reads** (search-loop A-041): the first 3,000 characters of its instructions (the box took 20,000), pasted texts and plain-text files up to 2,000 characters each and 5,000 in all, and 30 of its lines | Now, with `MVP_APP_PROJECTS=1` | (a) the instructions box counts from 2,700 and says "Chats read the first 3,000 characters"; (b) cap the box at 3,000 | (a) for instructions, and a quiet line in the Context dialog: "Chats read text files and pasted text, up to 5,000 characters in all" | 3 Dec: (a), but chats should read **all** of the instructions: the backend reads more (W-B5), and the box is smaller and takes 4,000 characters. Built |
| F14 | **A file chats don't read** (PDFs, images, anything not plain text) | Now | (a) a muted "Not read by chats" after the file's size in the Context dialog; (b) a small icon with that hover text | (a) | 3 Dec: (a) until the backend reads these files (W-B4). Built |
| F15 | **More than 30 lines in a project's memory** | Now | (a) a line at the foot of the Memory dialog: "Chats read the first 30"; (b) nothing | (a), shown only past 30 | 3 Dec: (a), but chats should read everything: memory should rarely pass 30 lines, and past that its lines are looked at again and combined (W-B6). Built |
| F16 | **The consent text that names what a person adds to a project** (A-041 stays off until it does) | Onboarding (deferred) | (a) a sentence in the project's Instructions and Context dialogs; (b) in onboarding's consent screen | Both: (b) is the consent, (a) the reminder | 3 Dec: both, as suggested. The reminder is built; the consent waits on onboarding (W-B7) |
| F17 | **A line in the person's own words** (`verbatim` evidence from a chat) | Now | (a) its source reads "Your words, in: <chat>"; (b) nothing different | (a) | 3 Dec: the source reads "Your words, in: <chat>"; the citation chip reads **"Your words"** and nothing else. Built; the chip waits on C-B9 |
| F18 | **A Right now line with an end date** (`expiresAt`) | Now | (a) a muted "until 10 Dec" after the line; (b) only on hover | (a) for a line that ends on a date; nothing for a line the backend keeps for a week | 3 Dec: as suggested. Built |

**4. Plugins and imports**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F19 | **What an import's card shows** on its plugin's page (built with the recommendation) | Now | Stages: (a) listed while it works, folded behind "Show the steps" once it's in; (b) only the stage under way. Cost: (c) none; (d) the job's total, muted, once it's in; (e) each stage's estimate and cost | (a) and (c): the person sees what's happening and why a step didn't run; cost is ours to watch while testing, and a figure in dollars reads like a bill | 3 Dec: (a) and (c), with a way to watch costs: the setting `showCosts` (on with `VITE_SHOW_COSTS=1`; a debug switch in Settings later) shows (e) and the job's total. Built |
| F20 | **The yes that names Google** for the video stages (YouTube's API, Gemini); without it they skip, "no consent to Google" | Onboarding (deferred) | (a) in onboarding's consent screen; (b) on YouTube's page before the first export is sent; (c) on the import's card when the stages skipped for want of it, with a button | (a), with (c) for someone who said no then and sends an export later | 3 Dec: (a), with onboarding, and (c): "Allow and run them" on the card. (c) built, on with `VITE_IMPORTS_CONSENT=1` once P-B8 is there |
| F21 | **Can a source be turned off?** (its history kept but left out of answers and rules) | A backend change, if yes | (a) no: a source is there while its history is; to remove it, delete the history (page 5); (b) yes: "Disable" on its row and page | (a) for now: the backend can't, and the page no longer offers it | 3 Dec: (a) for now, but the backend should allow it, with a warning before turning off YouTube's or Instagram's. Two switches: **Disable** the plugin stops it reaching the account (sign-in, actions); **Turn off this history** sets aside what its exports brought in, nothing deleted, until it's back on. Built: Disable is back in the menus (the backend refuses it until P-B7), the history switch in the connection's "…" with its warning (shown once the backend sends `history`) |
| F22 | **Where YouTube's own actions go** (unsubscribe, subscribe, add to a playlist), which the backend can do in a chat | Now (in a chat) | (a) a Permissions tab on a source's page, as an integration's; (b) only in chats and rules | (a): the same place and words as every other action | 3 Dec: (a); an agent that asks to perform one in a chat asks there, as a permission request (C-B13); how the backend gains the right to act on the account is to be worked out (P-B9). Built: a source with actions has Connect again (its sign-in) |
| F23 | **A Takeout in parts** (Takeout splits a large export into files of 2 GB or more) | P-B5 for large files | (a) pick several files at once and send them one after another, as one job; (b) one file at a time, each its own job | (a) | 3 Dec: (a). Built |

**5. History**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F24 | **Asking for a digest** (written only on request, five a day: search-loop A-042) (built with the recommendation) | Now (`MVP_DIGESTS=1`) | Where: (a) where the digest would be, on the session in focus; (b) a button on each session of the wheel; (c) written when a session is opened, after a yes. The quota: (d) "2 of 5 left today" beside the button, always; (e) only when two or fewer are left | (a) and (d): one place, the session the person is looking at; the number says why it's a button and not automatic | 3 Dec: (a) and (d). Built |
| F25 | **Marking a session from an export** (`source: "imported"`) | Now | (a) nothing more than the "~" on its time and the hover that says what it's worked out from; (b) an "Imported" chip in its facts; (c) a mark on the wheel | (a): every session is imported today; a mark matters once measured ones exist, and then on the measured ones ("Measured") | 3 Dec: (b), always, as a chip; the digest's own words don't mention it. Sessions from the app's scroll sessions are measured, not imported (H-B7). Built |
| F26 | **What isn't listed** (`notListed`: private items, friends' posts, as counts) (built with the recommendation) | Now | (a) a muted line under the facts; (b) on hover of the item count | (a): it says the time counts more than the list shows | 3 Dec: (a), and a setting to list what isn't (H-B6; friends' posts: A-014, Proposed), and a way to say which accounts are the person's own, so what they send themselves to keep isn't counted as sent to friends (H-B5). (a) built |
| F27 | **A session still going** (`status: "running"`, A-043) (built with the recommendation) | The app measuring a self-scroll (plan B4) | (a) "Still going" with a green dot in its facts; (b) also a dot on the wheel; (c) not on History until it ends | (a) for now; (b) once measured sessions exist | 3 Dec: (a), and (b) once measured sessions exist. Both built (shown once a session is `running`) |
| F28 | **Tying a chat to a session, and removing a measured session** (A-043 routes) | Now (`MVP_SESSIONS_LIVE=1`) | Tying: (a) "Link a chat" under the digest's "Linked chats", a picker of chats; (b) from the chat, "Link to a session"; (c) both. Removing: (d) "Remove this session" in a "…" on the digest; (e) only with all the person's data | (c) and (d): a chat is usually started after the scroll; removing one session shouldn't need removing everything | 3 Dec: (c) and (d). A chat started after a scroll comes from the scroll session: the scroll's prompt tells a question about the item on screen from a new chat off it, and that chat is tied to the session (H-B8). Not built yet |

**6. Tracker**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F29 | **Is YouTube streaming or social?** (search-loop A-046's question to the founders: `docs/03-data-contract.md` says streaming, the app's made-up history says social; the backend says streaming) | Now | (a) streaming; (b) social; (c) by what it was: Shorts social, longer videos streaming (this changes `docs/03-data-contract.md`, where the adapter sets one `source_kind` a platform) | (a) for now, as the docs and the backend say; (c) once Shorts are told apart from other videos in the export | 3 Dec: (a), streaming for now. The device's made-up history now says so too |
| F30 | **The entertainment notice while the backend can't send it** (A-012; search-loop A-046: not built) (built with the recommendation) | Now | (a) not offered on the backend, still on the device's stand-in; (b) offered, greyed, "Not yet"; (c) offered as it is | (a): it would promise a notice nothing sends | 3 Dec: (a). Built. The backend's new RuleSpec field and action for it (T-B2) agreed by both founders |
| F31 | **Private items on a Tracker day** (a day counts them, as History does: F26) | H-B6 | (a) listed under the same setting as History's; (b) History only | (a): one setting for "show me my private items" | 3 Dec: (a) |
| F32 | **The person's own accounts** (A-014, accepted: confirmed at the start; a page to add or cross off accounts; exports from several accounts) | H-B5, H-B9 | Asking at the start: (a) a card on the source's page once its first export is in, "Are these yours?", each suggested account with Yes / No; (b) a step in onboarding. The page: (c) a "Your accounts" section on each source plugin's page (Instagram, YouTube), listing confirmed and suggested accounts, each with a cross to remove, "Add an account" by handle, and which account each export came from; (d) one settings page for all platforms | (a) and (c): the question comes when there's something to ask about, and the list lives with the source it belongs to, beside its exports | |

**7. Rules**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F33 | **Scheduled tasks while the backend has no task runner** (search-loop A-045, Proposed; create answers 422) (built with the recommendation) | Now | (a) not offered on the backend: the button is "New rule", and every "new task" (the sidebar's "+", a project's "Rules and tasks") makes a rule; (b) offered, greyed, "Not yet"; (c) offered as it is, refused when made | (a): nothing is offered that can't be made | 3 Dec: (a) for now. Tasks come soon: the task choice stays in the code, behind `RULES_TASKS`, and is offered once the backend runs them (R-B5). Built |
| F34 | **Where what a run sent shows** (the backend sends it to the bot's thread; the app gets "Sent 1 pick") | R-B1 | (a) a run's row on the rule's page opens what it sent; (b) a chat for each rule where its sends land; (c) both | (a): the rule's page is where its runs are; a chat can come later, for talking about them | 3 Dec: (a), and a chat for every rule, where what it sends lands, which can be opened straight from the sidebar instead of going through the Rules page and the run's row (R-B1, R-B9). Not built yet |
| F35 | **Changing a started rule's words or time** (the backend refuses it: 422) | R-B4 for (b) | (a) Instructions and Repeats can't be opened on the backend, with a line: "To change what it does or when, ask in a chat"; (b) the change makes a new preview, shown on its page, and the rule waits for "Start it" again; (c) as today: the editor opens, and the refusal's words show after saving | (b), and (c) until R-B4: the preview is the safety check the docs ask for, and it fits the page as built | 3 Dec: (b) once R-B4 is built (soon); (c) until then (as now) |
| F36 | **The Templates tab with no templates** (the backend has none) (built with the recommendation) | Now | (a) hidden, with "From a template", until there are some; (b) shown, "No templates yet"; (c) the device's made-up templates offered on the backend | (a): an empty tab is a dead end; (c) would offer rules no one wrote for this backend | 3 Dec: (a). Built |
| F37 | **"Change it" on a rule waiting for its YES** (the backend refuses any change to a draft: 409) (built with the recommendation) | Now; R-B4 for (b) | (a) it opens a new rule with its words; saving makes a new draft, which replaces the waiting one (one waiting rule a person), and its page shows the new preview; (b) it changes the draft where it is, with a new preview | (a) now, as it works with the backend as it is; (b) once R-B4 is built | 3 Dec: (a) now, (b) once R-B4 is built. (a) built |
| F38 | **The limits on a rule's name (120 characters) and words (2,000)** | Now | (a) a count under the field as it nears the limit, and Create waits; (b) the field stops at the limit; (c) as today: the backend's words after Create | (a): the person sees it before writing more; (b) cuts a paste short without a word | 3 Dec: (a). Built (`RuleEditor` `limits`: the count shows from 80% of the limit) |

**8. Search, boards, and what spans the app**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F39 | **The New page's recent cards on the backend** (they were the design's two fixed examples) (built with the recommendation) | Now | Cards: (a) the person's two latest chats or boards (scroll sessions have their own cards under Self-scroll), a board with its picture; (b) the design's examples, as before; (c) none on the backend. "View all", which opens nothing yet: (d) hidden until there's a page of every chat; (e) opens the sidebar's list of chats | (a), and (d): the cards are a way back into recent work, and a link that opens nothing is a dead end | 3 Dec: (a), but for boards: the cards are "Recent boards", the person's two latest boards, and "View all" opens the Boards page. Built |
| F40 | **A board changed on two devices** (the server keeps the newer save; today a device's next change wins, X-B4) | X-B4 | (a) on a refused save: "This board changed on another device", with "Open that one" (this device's unsaved changes kept as a copy, "… (this device)") and "Keep mine"; (b) the other device's copy opens without a word, and this device's changes go to a copy; (c) as today: the server's words in a note | (a): nothing is lost, and the person picks | 3 Dec: (a). Not built yet (X-B4) |
| F41 | **When the backend is starting or can't be reached** (`GET /app/status`: `ready`, and what it serves) | Now | (a) a quiet line at the top of the page, "Can't reach your library just now", until it answers, and each page's own words as today; (b) a full page, "Starting up…", until it's ready; (c) as today: each page fails in its own words | (a): the pages that work on the device (boards, notes) stay usable, and the person knows why the rest is slow | 3 Dec: (a) for now; (b) once everything else is done. Not built yet |

**9. Account and Settings**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F42 | **What the account menu adds to the kept items** (3 Dec: Settings, Keyboard shortcuts, Usage, Language, Learn more, Upgrade plan, Get apps and extensions and Log out stay; the rest go) (built with the recommendation) | Now | (a) "Your data" (opens Settings › Privacy and data) after Usage, and "Connect your AI agent" (opens Settings › Your AI agent: MCP, the paid core) after Upgrade plan; (b) only "Connect your AI agent"; (c) neither | (a): the agent is what the plan pays for, and what's kept about the person is a promise the product makes, so both are one click away | 3 Dec: (a), both kept. Settings' Plugins section takes the sidebar's Plugins icon |
| F43 | **A board's colours in the dark theme** (Settings › Appearance › Theme: Light, Dark, Match system; built 3 Dec) | Now | (a) the board's own colours (its background, the page, the default text and the Ink line) follow the theme, every other colour is drawn as kept, and text with no colour of its own picks dark or light for the fill under it; (b) every colour is drawn as kept, so a board looks the same in either theme (a light sheet in a dark app); (c) every colour turned for dark (soft fills darkened, dark lines lightened) | (a): a board opens dark like the rest of the app, while a colour the person chose stays the colour they chose, and an agent or an export reading the board still sees the hex that's kept | 3 Dec: (a) |
| F44 | **Recent boards' pictures in the dark theme** (the New page's cards show the design's drawing of a board, on white) | Now | (a) the design's drawing, turned down a little in dark; (b) each board's own preview, as the Boards page draws it, which follows the theme | (a) for now, as the design has it; (b) is better once the cards are only boards (F39), and is a small change | 3 Dec: (b). Built: each card is its board's own preview |

**10. Scroll sessions, boards and chats, after a run with the backend (4 Dec)**

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F45 | **Where the web is offered while more are loading** (built: scrolling past the last result asks for the next page in a loading card where it will be; once the person's own results run out, a prompt asks "Search the web for more?") | Now | (a) the loading card also offers "Also search the web" (built); (b) only the prompt at the end | (a): with a backend that pages, the end can be many pages away, and the person may already know they want more than their own | |
| F46 | **"Search more" on an earlier search with no pages left** (between two searches: "That's the end of “…”", with "Search more" and "Back to “…”") | Now | (a) it searches the web for that search, adding to it in place (built); (b) the button is left out | (a): it's what "more" can still mean once the person's own results are used up; with the web already searched, the button is left out | |
| F47 | **Where the person was in a scroll session** (built: the item last in focus, per session, in this browser) | Now; S-B7 to follow them across devices | (a) in this browser (built); (b) on the server, with the session | (a) now; (b) once the backend keeps it (S-B7) | |
| F48 | **Which steps a finished answer folds away** (built: the "Thinking"/"Finished" line and the steps under it fold; status lines later in the answer, like "Checking your calendar" before the words about it, stay where they are) | Now | (a) only the run's steps (built); (b) every status line in the answer, moved together to the top | (a): a later line says what the words after it are based on, as the design draws it | |
| F49 | **Leaving out the steps about drafts** (the app leaves out a step whose words mention a draft) | C-B14 | (a) by its words now (built), by its kind once the backend sends one; (b) the backend stops sending them | (a) until C-B14: matching words is fragile, a kind isn't | |
| F50 | **Scrolling from one video to the next in a chat's player** | Now | (a) through every card with a player on the page, across answers (built); (b) only the cards of the same answer | (a): the person scrolls through what the chat showed them, as in a scroll session | |
| F51 | **Instagram pictures with no picture sent** (the backend sends none for Instagram today; a board search showed blank cards) | Now; S-B8 | (a) the post's own picture, asked of Instagram by the browser at `/p/{code}/media/` (built; Instagram sees which post, as when its player loads); (b) the backend sends `image` | (a) now, (b) when the backend has the picture | |
| F52 | **Where the demo accounts are** (three made-up people, a whole account each: chats, boards, context, scroll sessions, rules, sources, tracker) | Now | (a) Settings › Demo, a list of accounts with the person's own first (built); (b) the account menu; (c) a first-run screen | (a): out of the way for someone using the app for real, and easy to find by searching Settings | |
| F53 | **Switching account** | Now | (a) the page loads again as that account (built); (b) every store swaps in place | (a): every store is made once, as the page loads; loading again is honest and can't mix two accounts | |
| F54 | **What's changed in a demo** | Now | (a) kept on this device, apart from the person's own, until "Start this demo again" (built); (b) thrown away on every load | (a): someone trying a demo can build on it, and the reset is one button | |
| F55 | **A demo as a link** | Now | (a) `?account=<id>` opens it, and stays chosen (built); (b) only from Settings | (a): a demo can be shared | |
| F56 | **A demo with the backend** | D-B1 to D-B4 | (a) the backend serves one demo at a time, started as its handle, with its exports imported and records loaded by `npm run demo:seed` (built); (b) one backend for all three (D-B2) | (a) now; (b) when the backend takes a person per request | |


**11. Design system** (Settings › Developer › Design system shows each, live, beside what the app draws now; none needs the backend)

| # | Decision | Needs | Options | Recommendation | Decided |
| --- | --- | --- | --- | --- | --- |
| F57 | **Text colours: five tiers** (strong, body, secondary, muted, disabled; built as `--sd-text-*`, pointing at today's colours). In light, secondary is 4.0:1 on the page and muted 2.5:1, under the 4.5 small text needs; muted is the colour the app sets most (187 rules), often for descriptions | Now | (a) darken secondary and muted until secondary passes 4.5 and muted 3, and keep muted for placeholders and hints only; (b) keep the colours | (a): descriptions move to secondary; the page shows the ratios as they change || (a), 18 Dec: darkened a little, not further. Secondary keeps the icons' warmer, more saturated brown (liked as it is) at #906a5d, 4.6:1; muted moves into secondary's brown at #a48377, 3.3:1; body and strong unchanged. Dark keeps its own browns (secondary 6.4, muted 4.1) |
| F58 | **Type: eight steps** (display, title, section, heading, reading, body, small, caption; built as `--sd-type-*`). The CSS sets 76 sizes, and 65 files are drawn at 0.85× (`sd-scale: --sd-chrome-scale`), so a size in a file is not the size it shows | Now | (a) the eight steps, in sizes as they show, and pages move onto them one at a time, losing the 0.85× marker as they do; (b) keep each page's sizes | (a): the steps are today's Settings sizes, so Settings looks the same and the rest comes into line with it || (a), 18 Dec, with the three smallest steps raised (the largest and middle ones were right): body 10.4→10.8, small 9.5→10, caption 8.5→9.2, as they show |
| F59 | **Buttons: four kinds, three sizes** (primary, secondary, ghost, danger; small, medium, large; an icon-only square; built as `.sd-btn`) | Now | (a) `.sd-btn` replaces the 26 button classes (`sd-rule-btn`, `sd-keys__button`, …) as pages move; (b) keep them | (a): `.sd-btn` is `sd-rule-btn`'s look, which 28 files use already || (a), 18 Dec. Heights a little taller (small 19→20.5, medium 22→23, large 27→28) and the small button's words at the small step, not caption |
| F60 | **One dropdown** (a button with the choice and a chevron that opens the app's own menu; built as `<Dropdown>`) | Now | (a) it replaces the browser's own list in Settings and the 9 dropdown classes; (b) keep them | (a): the browser's list can't take the app's look, and differs on Mac and Windows || (a), 18 Dec. Closing any menu no longer flickers: motion's exit drew it back at full opacity for one frame, so every popover now fades in and out in CSS (`menu/Popover.css`) |
| F61 | **One field** (a soft fill that turns to the card colour with a line while typing; built as `.sd-input`, dates included) | Now | (a) it replaces `sd-field__input`, `sd-keys__input` and the task editor's bare date field; (b) keep them | (a) || (a), 18 Dec, with a softer line while typing (`--sd-field-line`, strong at 22% instead of 55%), and a fill that shows on a card in dark (`--sd-field-fill`) |
| F62 | **Badges and empty states** (built as `.sd-badge` in five tones and `.sd-empty`: what this place is for, and the one thing to do first) | Now | (a) every "Soon", "Current", "Included" and status flag becomes a badge, and every empty page an empty state; (b) each page keeps its own | (a): the empty states for a new person (Recent boards, History) are built from it next || (a), 18 Dec. Badges a step bigger (16px tall, caption 9.2) on each status colour's soft tint (F64); the switch gains a size a step up (`size="md"`, words at the small step) |
| F63 | **One hover** (the sidebar row, a menu item and a small ghost button each took a different tint: ink 5%, 6% and 7% over the fill). Built as `--sd-state-hover` (the sidebar's ink 5%, as a tint so it looks the same on the page, a card or a menu), `--sd-state-selected` (9%) and `--sd-fill-hover` (a filled button's fill plus the same tint) | Now | (a) one hover and one selected tint everywhere; menus take it now (`--sd-menu-hover`); (b) each place keeps its own | (a): asked for on 18 Dec | (a), 18 Dec |
| F64 | **Soft status tints** (a pastel of each status colour for a badge's or a note's background, with a text colour that passes 4.5 on it): `--sd-{info,success,warning,danger}-soft` and `-text` | Now | (a) badges and notes use them; (b) a fixed tint per badge | (a): asked for on 18 Dec | (a), 18 Dec |
| F65 | **A sample page** at the foot of the design system page: a task's page with a slice of the sidebar, built only from the system's pieces, to judge them together | Now | (a) keep it beside the specimens, and change the system (not the sample) where the sample looks off; (b) none | (a): asked for on 18 Dec | (a), 18 Dec |
| F66 | **Space from the app's own pages**: the space steps were a generic 2–32 scale that no page used. Now nine steps taken from how Rules, Plugins and Settings are already spaced, as they show (2, 4, 6, 8.5, 13, 17, 22, 29, 40px), and layout tokens named by what they space: `--sd-page-width` (888) and `--sd-page-pad-*` (Rules' and Plugins' column), `--sd-gap-title` (title to toolbar), `--sd-gap-section` (between a page's sections), `--sd-gap-group`, `--sd-gap-cards`, `--sd-gap-label`, `--sd-pad-row`, `--sd-pad-card`, `--sd-pad-panel`. The design system page and its sample page are spaced with them | Now | (a) pages take the layout tokens as they move onto the system, so their rhythm stays the one they have; (b) a fresh scale | (a): asked for on 18 Dec ("spacing is part of the design") | (a), 18 Dec |
| F67 | **Settings on the design system**, the first part of the app moved: the system's type steps and text tiers (labels a step bigger: body 10.8 rather than 10.4), the one hover and selected tint on the sections, `.sd-input` fields and search, `<Dropdown>` for "What best describes your work?" and Language (the browser's list goes), `.sd-btn` buttons, `<Switch size="md">`, badges for Soon, Current and a model key's Set, and the layout tokens for its spacing (rows `--sd-pad-row`, groups `--sd-gap-section`, the pane `--sd-pad-panel`). Also: a demo account chosen takes the selected tint (not a blue card); Developer's two untitled groups become one, "While the app is built"; Model keys drawn at the system's sizes (it was at raw sizes) | Now | (a) keep it and move the next page the same way; (b) change Settings before moving on | (a): asked for on 18 Dec, the person reviews Settings next | (a), 18 Dec, after the review: the dialog larger (960 wide, 680 tall), a bigger close button and a shorter top bar; "Log out of all devices" beside "Where you're logged in" (a button row can sit by its group's title, `inHeading`); the devices list has Location and Signed in (this device's from the browser until the backend lists sessions, docs/12 C-B15), and no line about other devices; a new theme spreads out in a circle from where it was chosen (`settings/themeReveal.ts`, the View Transitions API); the chosen demo account a lighter tint (ink 3.5%, with a darker edge) than a selected row. Billing and Usage stay as they are until built |
| F68 | **Plugins on the design system**, the second page moved, with its own pages (Your plugins, a section, a category, the categories, a plugin's page and its Permissions, the connection, import and export-guide cards, and its dialogs): no `sd-scale` marker; the type steps and text tiers (the title the display step, sections the heading step, names body, meta small); the page layout tokens (`--sd-page-width`, its padding, `--sd-gap-title`, `--sd-gap-section`); the one hover tint on rows, cards and buttons; `.sd-btn` everywhere the Rules page's buttons were; the toolbar of system pieces: the search drawn as a field, the type choices as segments (`.sd-segmented`, moved from Settings into `styles/system.css` and shown on the design system page), the filter a ghost icon button, "Add" the primary button. The facts column a little wider (224) for the larger text. Two list rules asked for on 18 Dec: **no hairline under the plugins at the bottom of a list** (the last one; two to a row, the last two, since nothing is under either); **"Your plugins" in at most five lines**: all of them when they fit, else four and a last line naming the rest ("Reddit, X and YouTube", "X, Reddit, Bluesky and 8 more") that fills when pointed at and opens Your plugins; "Show all" stays at the section's head as on the other sections | Now | (a) keep it and move the next page the same way; (b) change Plugins before moving on; (c) drop "Show all" from Your plugins, since the last line does the same | (a), with "Show all" kept for the sections to match: built on 18 Dec, the person reviews Plugins next | (a), 18 Dec, "Show all" kept beside Your plugins |
| F69 | **More room above a page's header**: the pages' columns started 40px (Rules, Plugins) or 48px (Projects, Tracker) under the window's top, close under its top bar. Now `--sd-page-pad-top` (53px) above a page's title on Plugins, Projects, Context, Rules, Boards and Tracker, and `--sd-page-pad-top-sub` (48.5px, was 36–40) above a page that opens with a back button (a plugin's page, a project's, a rule's) | Now | (a) the two tokens, on every page's column; (b) each page its own | (a): asked for on 18 Dec | (a), 18 Dec. Also: the export guide's outside link ("Open Google Takeout") a step clear of the note above it (a step card's button rule had pulled it 2px into the note) |
| F70 | **Every import on its plugin's page, "Add another import", and Refresh**: each import keeps its own card, newest first, instead of only the last; once one is in, the send step gives way to the cards and an "Add another import" button under them (as "Add another account" under a connector's accounts); a card whose import is still running has a Refresh button that reads the imports again at once (its arrow turns once per press) | Now (`GET /imports` lists them); P-B12 for older imports' own Pick up | (a) all of them, newest first, older ones folded; (b) the last only, with a history link | (a): exports add up (A-051), so each import is a part of what's in, and the cards are how a person manages them; delete by date (A-054) can sit on each card later | (a), 18 Dec. Only the newest card offers Pick up and "Allow and run them", as the server does both on the last import (P-B12) |
| F71 | **Direct connections for Instagram and YouTube**, beside the export: a "Connect your Instagram account" step (new saves and likes come in by themselves, about once a day; the export for what came before), and YouTube's Google sign-in described as bringing in likes, playlists and subscriptions (watch history still from Takeout). The Authorization fact reads "Sign in, or send a file" for a source that offers both | P-B11 (all of it: the backend for either doesn't exist) | (a) build the screens now on the stand-in, the backend separately; (b) wait for the backend | (a), with what's possible within `AGENTS.md` rule 7 written down: no official API reads a personal Instagram account's saves or likes, so Instagram's "Connect" can only be Meta's own repeating export picked up from the person's Drive or Dropbox (A-022 part 5); YouTube's read-only sign-in can read likes, playlists and subscriptions but never watch history | (a), 18 Dec: "the direct connections can just be a frontend item; the backend can be handled separately" |
| F72 | **A running import shows the step it's on, not the whole list**: under the title, one line ("2/9", the step, its count or estimate) over that step's bar, now a step clear of it (the bar sat 1px under the step's name); "Show all steps" opens the list with every step and folds it again ("Hide the steps"), as a finished import's "Show the steps" does. The card's own line no longer repeats the step ("Reading the export…", "Still: …") | Now | (a) one line and a toggle; (b) the whole list while it runs, as before | (a): asked for on 18 Dec ("4/6 and then the step … click into it to see all of it and minimise it again") | (a), 18 Dec |
| F73 | **Rules moves onto the design system**, with every page it opens (a task's page, the editor, Run now's dialog): sizes at the type steps and the spacing scale without the 0.85× marker, text in the text tiers, the title at the display step as Plugins' and Settings', the page column on the layout tokens. The toolbar's search, filter and sort are ghost icon buttons and "New task" the primary button; "Run now", "Start it" and "Save" are primary; the editor's name and times are the system's fields, its choices the system's dropdown (the chevron now sits level with the text), and its switches the larger switch. Projects and Boards share the toolbar and tabs, so they change with it. The older dialog buttons (`rules/buttons.css`) stay, since the dialogs in Projects, Context and History use them; they move with those pages | Now | (a) move Rules and the shared toolbar together; (b) Rules alone, with its own copy of the toolbar | (a): one toolbar, and Projects' header was already the same | (a), 18 Dec |
| F74 | **A page's tabs and its search move nothing and don't flicker** (Rules, and Projects, Boards and Context, which share them). A new tab fades in where the old one was, at once: no fade out first, which left a blank beat and a frame of the old tab back at full strength (motion's wait mode). Filter and sort, which Templates doesn't have, narrow away as they fade instead of vanishing, so the search beside them slides rather than jumps. The search bar opens from the button exactly (its height, the magnifier's size and place, its hover tint and ink; it was 1px taller, the icon darkened at once, and the field taking focus nudged it 1px) and leaves 8px between itself and the filter button (it was 2px) | Now | (a) fade in only, tools narrow away; (b) a crossfade of both tabs, stacked; (c) keep filter and sort on Templates, disabled | (a): asked for on 18 Dec ("flickers when switching subtabs … and when clicking into the search bar … more spacing to search on the right side"); (b) costs a stacked layout for a 160ms fade, (c) leaves two buttons that do nothing | (a), 18 Dec |
| F75 | **Tracker moves onto the design system**: sizes at the type steps and the spacing scale without the 0.85× marker, text in the text tiers, the page column and serif title where every page has them. The options button is a ghost icon button, "Last 12 months ⌄" and "everything ⌄" the system's ghost dropdowns, the advanced stats' period and "Things / Time (est.)" the system's segments (radios, the chosen one raised, where it was a dark fill), a day's close a small ghost icon button. Section headings take the section step (they were 14.5px bold), sub-headings the heading step, a record's value the title step as a tile's. Three things keep their own sizes: the advanced stats' big numbers (30.6 and 22.1px, figures larger than any text step, as `--sd-tracker-figure`), the heatmap's labels (7.2px, text inside its drawing), and the bar charts' heights (unchanged). Sections stay a little further apart than other pages' (gap-section + space-5, 42px) for the charts | Now | (a) as described; (b) big numbers at the display step (serif 23px) | (a): asked for on 18 Dec ("move onto the tracker page"); (b) shrinks the numbers the section is for and changes their face | (a), 18 Dec |

**What the backend needs for the decisions** (rows of `docs/12-app-backend.md`, where each is described)

| For | Backend row | What |
| --- | --- | --- |
| F1 | C-B1 | Cancel a turn. Until then the app shows no stop button on the backend (`VITE_CHAT_CANCEL=1` turns it on) |
| F2, F3 | C-B6 | Two stream events, in the shapes the app now reads: `context` and `rule.confirm`, after the answer; "Start" counts as the YES |
| F4 | C-B10 | The web lookup consent, read and set by the app |
| F5 | C-B11 | The privacy level, the taste record and links-only answers, read and set by the app |
| F6 | C-B12 | The daily cap at $20 while testing; a usage endpoint for the settings view |
| F7 | C-B8 | Check an answer while it streams (later); the app then reveals word by word again |
| F10 | S-B5 | Answer a question about a paused item at a moment in it |
| F11 | S-B2 | Read `model` and `effort` for a search; the pickers come back then |
| F13 | W-B5 | Read all of a project's instructions, up to the app's 4,000 characters |
| F15 | W-B6 | Read all of a project's lines; past 30, combine them |
| F16 | W-B7 | The consent text that names project text (onboarding); A-041 stays off until then |
| F17 | C-B9 | Mark a personal source that is the person's own words (`verbatim: true`) |
| F20 | P-B8 | Allow sending video ids to Google from the card, and run the stages that skipped for want of it |
| F21 | P-B7 | `history` on a source's page and a switch for it; let a source's plugin be disabled (it stops reaching the account) |
| F22 | P-B9, C-B13 | The right to act on a YouTube account (a sign-in with write scope); a chat event for an action an agent asks to perform |
| F23 | P-B5 | Join the parts of a Takeout sent one after another (the inbox already waits `INBOX_PARTS_MINUTES` for the last) |
| F24 | H-B1, H-B2 | Say on each session whether it has a digest; don't count a failure on our side against the quota |
| F25 | H-B7 | Leave out an imported session that a measured one already covers |
| F26 | H-B5, H-B6; A-014 | Own accounts suggested and confirmed (as `docs/05-processor.md` describes), shares to them counted as the person's own; a setting to list private items; friends' posts only if A-014 is accepted |
| F27 | plan B4 | The app measures a self-scroll first; the backend already ends it after 30 minutes |
| F28 | H-B8, S-B5 | The scroll's prompt routes a question: about the item on screen, or a new chat from it, tied to the session by the backend |
| F30 | T-B2 | Measure what's scrolled in the app, a rule that watches it, and `notify.in_app` (both founders) |
| F31 | H-B6 | The same setting lists a day's private items in `history_day` |
| F32 | H-B5, H-B9 | Own accounts suggested, added and crossed off; exports from more than one of the person's accounts |
| F33 | R-B5 | A task runner (A-045) |
| F34 | R-B1, R-B9 | What a run sent, on its record or a run's page; a chat for every rule where its sends land |
| F35, F37 | R-B4 | A change of a rule's words or time makes a new draft with a new preview |
| F36 | R-B6 | Templates |
| F40 | X-B4 | A board's save checks the copy it was made from, and a refusal sends the server's copy |
| F56 | D-B1 to D-B4 | Name who is served; a demo person per request; importers for the demos' other sources; seed what only the backend writes |

**Built (3 Dec)**, checked against the mock and, where the backend sends it, live: F1 (`PromptBox` `onStop`), F2 and F3 (`AnswerNotes`), F7 (`ResponseText` `reveal`), F8 (`ResponseFooter` "Scroll through these", `fromChatId`), F11, F13 (`InstructionsDialog`), F14 and F16's reminder (`ContextDialog`), F15 (`MemoryDialog`), F17 (`Citation`, `describeEvidence`), F18 (`lastDay`). Page 4: F19 (`ImportCard`, `imports/view.ts`, the `showCosts` setting), F20 (c) (`ImportCard` `ask`, `ImportsStore.consent`), F21 (`PluginConnection` history switch, `HistoryOffDialog`, Disable in `PluginRow` and `PluginHeader`), F22 (`signIn` on the page), F23 (`useImports` `send` of several files). Page 5: F24 (`SessionDigest` `ask`, `useScrollHistory.writeDigest`), F25 (the "Imported" chip), F26 (a) (`notListedLine`), F27 ("Still going", and the green dot on the wheel, `SessionWheel`). Page 6: F30 (a) (`TrackerScreen` `notice`, `TRACKER_NOTICE`). Page 7: F33 (a) (`RULES_TASKS`), F36 (a) (the Rules tabs), F37 (a) (`RuleDetail` `onChangeWaiting`, `startRule` `like`), F38 (a) (`RuleEditor` `limits`, `RULE_LIMITS`). Page 8: F39 ("Recent boards", `recentBoardsOf`; "View all" opens Boards). Page 9: F42 (a) (`AccountMenu`), F43 (a) (`paint` in `boards/palette.ts`), F44 (b) (`BoardPicture`, `RecentSessions` `mediaFor`); the dark theme (`settings/useTheme.ts`, `:root[data-theme='dark']` in `tokens.css`). With page 4's decisions, how to get the file: `ExportGuideCard`, `plugins/exportGuides.ts` (Takeout: YouTube only, history as JSON, no videos, .zip; Instagram: JSON, all time, no messages).

**Why the requester wants it**
"Let's collect everything that requires a UI decision on my end into a new frontend amendment." The founder decides the screens; the backend work shouldn't wait on them one at a time.

**Why it is better than the current approach**
Today these points sit in docs/12's "Still open" rows across pages, mixed with what waits on the backend. One list makes them quick to decide in one sitting.

**Costs and risks**
A row can wait a long time while the backend already sends what it needs; the app then shows less than it could (F13, F14: a PDF looks read and isn't).

**Agent's assessment**
Agree. The rows marked "Now" are worth deciding first: F13 and F14 make the app say something untrue until they're built.

**Affected**
Docs: this entry, `docs/12-app-backend.md` (its "Still open" rows point here) · Code: the rows marked Built (`app/src`) · Contract change: no · Needs both founders: no
### A-012 · The tracker: a page to explore your own consumption history, and an opt-in entertainment notice
- **Date:** 2026-12-03
- **Requested by:** Derrick
- **Status:** Accepted (2026-12-03, by Derrick; Eason's acceptance as reported by Derrick), as revised the same day: bar charts with a picker (topics, channels, days of the week, times of day), bars coloured by source, an advanced stats section, and how new uploads from another source join the history. Built in the app (`app/src/tracker/`, `app/src/components/tracker/`) over synthetic data, and written into `03-data-contract.md` › History, `04-intake.md` (interaction dedup), `05-processor.md` › History rollup and Query API, `06-rules-and-actions.md` (the notice's event, `only_if` and `notify.in_app`), `07-privacy-and-safety.md`, `08-evals-and-quality.md` and `11-app-mvp.md`. `scrolldigest/schema/`, the migration and the backend follow when the backend is built (`AGENTS.md` rule 1).
- **Conflicts with:**
  - `05-processor.md` › Query API: three new read-only ops, `history_stats`, `history_day` and `history_trends`.
  - `03-data-contract.md`: three new derived tables (`consumption_hourly`, `history_records`, `history_status`), `source_kind` in `platform_data`, and a user setting.
  - `06-rules-and-actions.md` › `when` and Action registry: a new input event (`session.ended`), a new RuleSpec field (`only_if`) and a new action (`notify.in_app`), for the notice.
  - `07-privacy-and-safety.md` › Honesty in outputs ("Entertainment is never shamed in outputs; watching is not wanting") and `00-vision.md` ("We are not a screen-time blocker"), for the opt-in notice.
  - A-006 accepted the consumption history as "activity heatmap, topics, share by platform". This widens it to a page of stats that the person can filter and explore.

**What is requested**
The **tracker** (its sidebar label; the page is titled "Your consumption history") is a page of everything interesting in the person's own history, measured or derived, built so they can explore it themselves:
- a heatmap of activity;
- headline numbers;
- bar charts of topics, channels, days of the week and times of day, picked from the section's heading;
- where their media comes from;
- records ("most in one day", "longest streak");
- advanced stats: how it changed over time, month by month and year by year;
- later, when they scroll, what they kept and shared, and the useful things found in it.

Everything on it is a filter. Clicking a topic, a channel, a weekday, an hour, a platform or a kind of source narrows the whole page to it, and clicking a day lists what they consumed that day. Under the title, the page lists the sources the history is made of ("From YouTube, Instagram, TikTok adding…"). It is one of the first things a person sees after their export is processed.

Separately, an **entertainment notice**: an opt-in setting that tells the person when entertainment passes a limit they chose.

**Why the requester wants it**
The person should be able to explore everything on the page and properly discover their own data, including how their watching went up or down across their whole history. It should also be cheap: it costs almost nothing to serve, since it's counting, not generating. It's inspired partly by Monkeytype's stats page and its graphs. It must keep working as uploads arrive: after the first export is read, and when an export from another source (say TikTok) is read while YouTube and Instagram are already in. The notice is for people who want to be told when they've spent longer on entertainment than they meant to.

**Why it is better than the current approach**
A-006 agreed on the page's three charts but not on how the person uses them. A page where every part filters the rest turns a few static charts into a way to ask questions of one's own history ("when did I watch the most animation?"). It answers them with counts the database already holds, so it scales at no model cost. It's also the first proof that the upload was worth it: counts and the heatmap need only the parsed export, so they appear within seconds of processing starting.

**What it shows (first version, then later)**
1. **Headline numbers** (first version):
   - videos, reels, posts and articles;
   - days active;
   - longest streak;
   - busiest day;
   - estimated hours, as "~" with its basis on hover (A-006).
2. **Heatmap** (first version): one square per day for the chosen range (the last 12 months, all time, or a year), with a picker for what it counts: everything, watched, saved, shared or liked.
3. **Bar charts** (first version), one at a time, picked from the section's heading ("Topics ⌄"):
   - **Topics:** the processor's themes by how much was consumed, with rising and fading marked.
   - **Channels:** the creators consumed most, with rising and fading marked. Friends' accounts are left out; sites on the web have no channel.
   - **Days of the week** and **times of day:** how much on each, Monday first and hour by hour.
   - Clicking a bar filters the page by it. An option colours every bar chart by platform or by kind of source, as stacked bars with a legend (the top six, then "Other"); one colour is the default.
4. **Sources** (first version): by platform and by kind of source, as stacked bars by default or pies if the person prefers. Colours come from the app's palette, in a fixed order, so a platform keeps its colour as filters change.
5. **Records** (first version):
   - most in one day;
   - longest streak;
   - most-watched channel;
   - most rewatched video;
   - oldest record;
   - deepest rabbit hole: the longest run on one topic within one estimated session.
6. **Advanced stats** (first version), over a period of its own (last month, last 3 months, last 12 months, all time; all time by default), following the page's filters, in things or estimated time:
   - **Over time:** each day as a dot, with 7- and 30-day averages and "most in a day so far" as lines the person can turn on and off. One axis: the things/time toggle switches the measure, rather than putting two scales on one chart.
   - **The trend:** the change per month (the slope of a straight-line fit) and the change on the same length of time before.
   - **Big numbers:** total, average a day, average a day over the last 30 days, most in a day, days with anything, busiest month.
   - **Month by month** (coloured by source when that option is on), **how busy days are** (a histogram of days by how much was consumed) and **year by year** (each year's total, rate a day and change on the year before).
7. **Rhythm** (later): a weekday by hour-of-day grid, weekday vs weekend, late-night share, typical session length (estimated). The weekday and hour bars above are its first part.
8. **Kept and passed on** (later): saved, shared and liked; shared to self vs to friends (friends as counts only).
9. **What's in there** (later): the useful things the processor found in the history (recipes, places, deadlines, tutorials), each linking to its items.

**What the backend does**

*Where it lives*
- **Three read-only query API ops,** `history_stats`, `history_day` and `history_trends`, in `processor/history/`, dispatched by `processor/query.py` like the others. Their params and responses are Pydantic models in `schema/query.py`. Neither calls a model or an external service (`AGENTS.md` rule 5), so neither writes to `ai_runs`.
- **Routes:** `POST /v1/history/history_stats`, `POST /v1/history/history_day` and `POST /v1/history/history_trends` in `api/`, signed-in user only, each taking the op's `params` as its body and answering with the query API's envelope. The app's `VITE_TRACKER_URL` is `/v1/history`.
- **A rollup stage,** `processor/history/rollup.py`, rebuilds the derived tables below. All SQL is in `db/history.py` (`AGENTS.md` rule 3).

*The derived tables* (`AGENTS.md` rule 2: always rebuildable, never hand-edited)
- **`consumption_hourly`:** one row per `(user_id, processor_version, day, hour, platform, source_kind, media_kind, action, theme_id, filter_class)`, holding `count`, `est_minutes` and `minutes_basis: estimated | measured | mixed`. Indexed on `(user_id, processor_version, day)`.
  - `day` and `hour` (0–23) are in the person's `users.timezone`, so a late-night watch counts on the night it happened. The weekday comes from `day`. Rows exist only for hours with something in them, so the hour adds a few times the rows of a daily table, not 24 times.
  - `action` maps interaction kinds onto the page's picker: `watch` and `view` → watched; `save` and `collection` → saved; `share` → shared; `like` → liked; `comment` → commented (counted under "everything" only).
  - Interactions with no time (Instagram collections) can't go on a day. They are counted in `history_status.undated`, which the headline shows on hover, and left out of the heatmap.
  - `source_kind` (social, streaming, browsing, news, other) is set by the adapters in each item's `platform_data`, so the rollup never branches on `platform` (`AGENTS.md` rule 4).
  - `theme_id` is the item's top-level theme, or null before themes are built. `filter_class` is the item's `filter.class` (content, entertainment, social).
  - `est_minutes` is the count times a fixed estimate per media kind (video 7, reel 0.4, post 0.15, article 4; versioned with the stage). For interactions inside a live-captured session (A-002), the session's measured time is shared out over them instead, and the basis is `measured`.
  - It holds no titles, so friends' posts are counted like anything else.
- **`history_records`:** one row per `(user_id, processor_version, record)`, holding `{ value, ref?, date?, estimated }`. These are the records that need order across the whole history:
  - longest streak and busiest day;
  - most-watched channel (`ref`: a creator handle);
  - most rewatched item and oldest record (`ref`: an item id; never text);
  - deepest rabbit hole: the longest run of interactions on one theme, in time order, with no gap over 30 minutes (`ref`: the theme id). Estimated unless it falls inside a live-captured session.
- **`history_status`:** one row per user: `{ counts, topics, records }`, each `ready | pending` with `updated_at`, plus `undated` and `sources: [{ platform, upload_id, status: adding | ready, from?, to? }]`. The ops read each section's status, and the sources line, from it.
- **Channels are not in the rollup.** A creator column would multiply its rows by the number of creators. The channel bars and the channel filter read `interactions` joined to `items` instead (indexed on `(user_id, at)`), the way `history_day` does. If the benchmark shows that's too slow for large histories, a fourth table, `creator_daily (user_id, processor_version, day, creator, platform, source_kind, count)`, is added; the response doesn't change.

*When the rollup runs* (a job on the queue, `workers/`)
1. **After processor 1 adapts an upload:** a full rebuild with `theme_id` null. `counts` becomes ready, so the heatmap, headline and sources show within seconds of processing starting; `topics` and `records` stay pending.
2. **After themes are built, reassigned or corrected by the person:** `theme_id` is filled in and `history_records` is worked out. `topics` and `records` become ready.
3. **After a live-captured session or a new batch of interactions:** only the affected days are recomputed (delete and insert by user and day, in one transaction), and the records are recomputed.
4. **After an upload from another source** (TikTok, when YouTube and Instagram are already in): see *When a new upload is read* below.
5. **After a re-run with a new `processor_version`:** a new set is written beside the old one (`AGENTS.md` rule 10). The ops read the user's `active_processor_version`.
- Each run logs items processed, items per second and wall time (`AGENTS.md` rule 11).

*When a new upload is read*
The page always shows the last good numbers; a new source joins them, nothing is taken away while it's read, and nothing is counted twice.
1. **Upload received:** `history_status.sources` gains `{ platform: tiktok, upload_id, status: adding }`. The page lists "TikTok adding…" under its title and keeps showing the sources already in. For a first upload, this is the only source, and every section is pending.
2. **Adapted (processor 1):** the rollup recomputes only the days the new interactions fall on (from the earliest to the latest), deleting and inserting by user and day in one transaction, so the new source's rows join the others on those days and every other day is left alone. The source becomes `ready` with its `from` and `to`, and the totals, heatmap, sources, weekday and hour bars, channels and trends include it from the next poll.
3. **Themes:** the new items go through the processor's incremental assignment (`05-processor.md` › Incremental update: they join the nearest coherent sub-theme or wait as candidates), never a re-cluster. The topic bars stay `ready` meanwhile, showing the themes as they were; once assignment finishes, the touched days are rolled up again with `theme_id` filled in. Items that became candidate themes count in the totals but in no topic bar until the person confirms the theme.
4. **Records** span the whole history, so they are recomputed after each source is added (`records` is `pending` for that run, and the page shows the last ones meanwhile).
5. **Overlaps:** a newer export of a platform already in (a fresh Takeout covering last year again) is idempotent at intake (`04-intake.md` › Idempotent): items dedup by `dedup_key`, and interactions by `(item_id, kind, at)`, which becomes a unique index on `interactions` (a contract change). Only the new interactions are inserted; the overlapping days are recomputed and come out the same.
6. **Removing a source** (the person deletes an upload) is the same in reverse: its interactions go, and the days they were on are recomputed.
7. **The page** polls `history_stats` every 1.5 s while any source is `adding` or any section `pending`, and asks `history_trends` again whenever the stats change.

*`history_stats`*
- **Params:** `{ range: last_12_months | all | <year>, action?: watched | saved | shared | liked, filters: { platform?, source_kind?, theme_id?, creator?, weekday? (0 is Sunday), hour?, media_kind? }, sections?: [headline, heatmap, bars, sources, records] }`. Omitting `sections` means all of them.
- **Range:** dates in the person's timezone. The start moves back to a Sunday, so the heatmap has whole weeks; the end is never after today.
- **Each section is one indexed query** over `consumption_hourly`:
  - `heatmap`: `sum(count)` by day, every filter applied, as one number per day from `from` to `to`.
  - `headline`: totals by media kind, days active, `sum(est_minutes)` and its basis, every filter applied. The longest streak and busiest day in range come from the heatmap's days.
  - `bars`: four groupings, each bar `{ id, label, count, trend?, split: { platform: [...], source_kind: [...] } }`, each with every filter but its own (so all the bars stay on screen while one is picked):
    - `topics`: `sum(count)` by theme. The trend compares each theme's share of the last 91 days with its share of the 91 before: new, rising (over 1.35× and over 2% of the total), fading (under 0.65×) or steady. Names are the person's own where they renamed a theme. Pending until themes exist.
    - `channels`: count of interactions by `items.creator`, from the join above, top 50, with the same trend. Friends' posts (a mutual creator, or an item classed `social`) are left out, and web items have no creator.
    - `weekdays` and `hours`: `sum(count)` by the weekday of `day` (Monday first) and by `hour`.
    - `split` is the same grouping by platform and by source kind, one more `group by` each, so the page can colour the bars without a second request.
  - `sources`: `sum(count)` by platform, with every filter but `platform`; and by source kind, with every filter but `source_kind`. Leaving out its own filter keeps every choice on screen, so the person can switch between them.
  - `records`: from `history_records`, with refs resolved to titles from `items` and creators (a friend's post becomes "a friend's post"). With filters applied, the busiest day and streak come from the heatmap; the others are only offered unfiltered, and the page says so.
- **Returns** `data: { from, to, basis, years, sources_in, headline, heatmap, bars: { topics, channels, weekdays, hours }, sources, records }`, where `bars.topics`, `bars.channels` and `records` are each `{ status: ready, data } | { status: pending, reason }`, and `sources_in` is `history_status.sources` (ready ones by their first date, then those being added); `meta: { processor_version, took_ms }`. Target: under 150 ms for a year's data.

*`history_day`*
- **Params:** `{ date, action?, filters }`.
- **Reads `interactions` joined to `items`** for that date in the person's timezone, with the same filters, in time order, at most 200.
- **Returns** `data: { date, total, items: [{ id, at, title, platform, media_kind, action, topic?, url? }], friends }`, with the item ids as `evidence`.
  - Friends' posts (a mutual creator, or an item classed `social`) are left out of `items` and returned only in the `friends` count (`07-privacy-and-safety.md`).
  - Titles are captions or video titles: third-party text, returned as data and shown as plain text (`AGENTS.md` rule 8).
  - DM text is never part of it; a post shared in a DM appears as the post.

*`history_trends`*
- **Params:** `{ period: last_month | last_3_months | last_12_months | all, action?, filters }`, the same filters as `history_stats`. `all` starts at the person's first dated interaction.
- **Two indexed queries** over `consumption_hourly`: `sum(count), sum(est_minutes)` by day, and by month with platform and source kind (for month bars coloured by source); years come from the days.
- **Returns** `data: { from, to, daily: [{ count, minutes }], months: [{ month, count, minutes, split }], years: [{ year, count, minutes, days_active, days }], histogram: [{ label, days }], previous: { count, minutes } | null }`.
  - `daily` has one entry per day from `from` to `to`, zeros included.
  - `histogram` buckets the days by count: 0, then steps of 5, 10 or 25 depending on the busiest day.
  - `previous` is the same length of time just before `from`; null for all time.
  - Moving averages, "most so far", the trend's slope and the big numbers are worked out by the page from `daily` (a few thousand numbers at most), so the op stays two queries. Target: under 150 ms for all time.

*Errors:* `400` a malformed request, or a theme filter before themes exist (with a message the page shows); `404` a year with nothing in it; `429` rate limited.

*Contract* (written into `03-data-contract.md` and `05-processor.md` › Query API on acceptance)
- `schema/history.py`: `ConsumptionDaily`, `HistoryRecord`, `HistoryStatus`.
- `schema/query.py`: `HistoryStatsParams`, `HistoryStats`, `HistoryDayParams`, `HistoryDay`, `HistoryTrendsParams`, `HistoryTrends`. The app's `app/src/tracker/types.ts` follows these and is generated from them later (`02-tech-stack.md` › Later).
- A migration for the three tables.
- `source_kind` in each platform's `platform_data`.
- A unique index on `interactions (item_id, kind, at)`, so overlapping exports aren't counted twice.
- The notice's setting, event, rule field and action (below).

*Tests and evals* (added to `08-evals-and-quality.md` on acceptance)
- **A synthetic history fixture with known answers:** counts per day and hour, streaks, a rabbit hole, a friend's post, an Instagram collection with no time, a day across a clock change, a second source uploaded after the first, and an overlapping re-upload of the first. After the second source, totals must equal the two sources' sums; after the re-upload, nothing may change. The rollup and both ops must match it exactly; the app's `tracker/stats.ts` runs on the same fixture, so the two stay in step.
- **A privacy test:** no title of a friend's post appears in any response.
- **A benchmark:** a full rebuild for 100k interactions, logged with items per second.

**The entertainment notice**
- **Off by default.** The person turns it on from the tracker's options and chooses the limit: minutes of entertainment per day or per week, and whether it counts every platform or only some.
- **It counts only measured time:** what's scrolled in the app (A-002). Exports have no minutes, and estimates aren't good enough to warn on.
- **Neutral wording:** "You've watched about 2h of entertainment today, past the 1h30 you set." No judgement, no streak-breaking, no blocking, and it never suggests what to stop.
- **It never sends to anyone else,** and it's listed on the Rules page like any other rule, where it can be paused or deleted.

How it works in the backend:
1. **Turning it on:** `PUT /v1/settings/entertainment_notice` with `{ on, limit_minutes, period: day | week, platforms? }` stores `users.settings.entertainment_notice` and creates a preset processor rule through the rules API. No LLM is involved: the form is fixed, and the RuleSpec is checked against its schema and the action registry like any other (`AGENTS.md` rule 6). The setting keeps the rule's id. Turning it off pauses the rule; deleting the rule on the Rules page turns the setting off; changing the limit updates both.
2. **The rule's trigger** is `input_event` with a new event, `session.ended`, sent when a live-captured session ends.
3. **Its content** is a query: `history_stats` with `range: today | this_week` (two new values, used only here), `filters: { filter_class: entertainment, platform? }` (a new filter) and `sections: [headline]`, counting `measured` minutes only.
4. **Its condition** is a new RuleSpec field, `only_if: { path: "headline.measured_minutes", gt: <limit_minutes> }`. The executor reads the query's result and stops if it's false. It is a fixed comparison, not code or a model.
5. **At most once per period:** the rule's runs record the day or week they fired in, and a later session in the same period does nothing.
6. **The action** is `notify.in_app`, a new entry in `actions/registry.py` that writes one in-app notice for that user and nothing else. Its text is a fixed template with the numbers filled in, never generated. The run is logged in `rule_runs`.

**Costs and risks**
- **The contract grows:** three query ops, three derived tables, a unique index on interactions, a setting, and for the notice a new event, a RuleSpec field and an action. Both founders; the rules side is Eason's.
- **Timezones:** days are counted in the person's current timezone. Moving timezone shifts old days by up to one, until the next full rebuild; acceptable for a history page.
- **The rollup must keep up:** recomputing a day on every session is cheap, but a theme reassignment rebuilds everything for that user. It's a queued job, and the page shows the last good numbers meanwhile.
- **`only_if` is a new kind of logic in rules.** It is kept to one fixed comparison on a query's number, so it can't grow into a scripting language.
- **Some numbers are estimates** (hours, sessions, rabbit holes). Each must say so where it's shown, and lose the "~" only when it's measured.
- **Channels read the interactions table,** not the rollup, so they are the slowest part of `history_stats`. The benchmark decides whether `creator_daily` is needed.
- **A new source shifts every number.** Adding TikTok can change last year's trend and records; the sources line under the title says what the page is made of, so a jump is explained.
- **Filtering by theme depends on the processor's themes.** Before they're built, topic filters are unavailable, and the page says why.
- **The notice is close to what we said we aren't** (a screen-time tool). Keeping it opt-in, measured-only, neutral, never blocking and visible as an ordinary rule keeps it on the right side of that line. It does still ask people to think of some watching as "too much", which is a judgement they make, not us.
- **Records like "deepest rabbit hole"** are fun, but could read as a judgement. Their wording stays descriptive.

**Agent's assessment**
Agree. The page is cheap, honest about its basis, and is the clearest way to show people what we do with their data. On the notice: agree with the conditions above. It's the person's own limit, on measured time only, delivered as an ordinary rule they can see and turn off. The default copy should describe, not judge; I'd want that wording reviewed before it ships. On the advanced stats: Monkeytype draws two measures on two axes in one chart; we deliberately don't (one axis, a toggle between things and time), since two scales on one chart invite false comparisons.

**Affected**
Docs: 03 (incl. the interactions index), 04 (interaction dedup), 05, 06 (`session.ended`, `only_if`, `notify.in_app`), 07 (a line on the notice), 08, 10, 11 · Code: `app/src/tracker/` (stats types, the stores, the synthetic mock), `app/src/components/tracker/`; later `processor/history/` (the rollup and the three ops), `db/history.py`, `schema/history.py`, `schema/query.py`, `api/` routes, a migration, `source_kind` in the adapters, and in `actions/` the preset rule's event, `only_if` and `notify.in_app` (Eason) · Contract change: yes · Needs both founders: yes

### A-011 · A backend for the board's agents: router, ask and change
- **Date:** 2026-12-03
- **Requested by:** Derrick
- **Status:** Proposed (the app's side is prototyped in `app/` on `claude/adoring-mendel-0juis3`; no backend yet; not merged)
- **Conflicts with:** `01-architecture.md` › Layers ("**Interpreter** | Turn natural language into a validated request or rule using the action registry"): this adds two more forms it fills, a board proposal and a board answer. `02-tech-stack.md` › Repository layout: a new `agents/boards/` module. `03-data-contract.md` › Boards and A-010's sketch ("**BoardProposal** `board_proposals`: `{ …, changes[], … }`"): a proposal is stored as its form, not as changes. `08-evals-and-quality.md` › Eval sets: three new sets.

**What is requested**
A backend that answers the three requests the board's prompt already sends (A-010, "Prompt"): the router's form, a question about the board, and a proposed change. It also keeps a record of each proposal and of what the person decided about it. The app's forms stay as they are: what the backend returns is what `app/src/boards/router.ts`, `answers.ts` and `proposals.ts` already check.

**Why the requester wants it**
The board's agents are built on the app's side: the board reading, the forms, the checks, the preview, and Accept or Dismiss. Rule-based stand-ins fill in for the agents, so nothing real answers yet. Connecting real agents needs a different backend from the chat's. This amendment says what that backend does, so it can be built against a fixed shape.

**What the backend does**

*Endpoints* (FastAPI, under `api/`; signed-in user only; JSON in, JSON out)

| Endpoint | Takes | Returns |
| --- | --- | --- |
| `POST /v1/boards/route` | `{ prompt, context: { board, elements, selected }, options: { model?, effort? } }` | `{ agent: search, query } \| { agent: ask, question } \| { agent: change, request }` |
| `POST /v1/boards/ask` | `{ question, board_id, reading, options }` | `{ text, cites: [ref], ai_run_id }` |
| `POST /v1/boards/propose` | `{ request, board_id, reading, options }` | `{ proposal_id, summary, steps: [step], ai_run_id }` |
| `POST /v1/boards/proposals/{id}/verdict` | `{ verdict: accepted \| dismissed, change_id? }` | `204` |

- **Search** keeps going where self-feed searches go (A-003). From a board, the request can name the media already on it, to leave them out, or to ask for "more like these" through the query API's `similar` op.
- **Errors:**
  - `400`: a malformed request.
  - `402`: out of credits, with a message the prompt shows.
  - `413`: a reading over the limit.
  - `422`: the model's form had nothing valid, with a message the prompt shows.
  - `429`: rate limited.
  - `503`: the model is unavailable.
- **The reading is the board as the agent reads it.** It is `BoardReading` from `reading.ts`: `{ board, focus, items, ties, groups, more }`, with short refs such as `e1`. Hard limits: at most 200 items and 64 KB.
- **While boards are kept on the device** (A-010), the app builds the reading and sends it with the request.
- **Once boards sync,** the request can send `{ board_id, focus: [element ids] }` instead, and the server builds the same reading. That means a Python port of `reading.ts`, with shared fixtures that both versions must read identically. Both kinds of request then stay accepted.

*Each call*
- **One model call per request**, with structured output: the form's JSON Schema, generated from the Pydantic model. The output is checked against that model and against the reading. It must use refs that were read, kinds each step accepts, the length limits and at most 20 steps. These are the same checks as the app's `toAnswer` and `toProposalForm`, so a bad form is caught twice.
- If the output fails the check, there is one repair try that sends back the error. After that, `422`.
- **The model never sees an id**, only refs. The server maps refs back to element ids before storing a proposal.
- **The router** runs on the cheapest model. It sees only the prompt, the board's name and the counts. No item text is sent.
- **Ask and change** use the model picked in the prompt's picker, within the plan's allowance (A-001: a cheap model on Free, better models within credits on paid plans). A model the plan doesn't include falls back to the plan's default, and the answer says so.
- **The ask agent** reads the reading. For media whose `item_id` is known, it also reads the item's card through the query API's `get_items` op (summary, facets, theme), so it knows what a video is about, not just its title.
  - If the board is in a project, it reads that project's memory, as a project's chats do (A-009).
  - It has no tools in v1. Read-only query API tools (`search`, `similar`) can come later; the processor still only reads (`AGENTS.md` rule 5).
- **The change agent** fills a proposal from the fixed steps: note, tie, frame, collect, label and tidy. Nothing in the form can remove anything.
  - It ties things one pair at a time, and a collection names each piece of media in it. Every change is visible and can be checked before it's accepted.
- **Nothing the backend does changes a board.** Code in the app turns the steps into board changes, places them and shows them. The person accepts or dismisses (`AGENTS.md` rule 6).
  - An accepted proposal reaches the board as an ordinary board change, sent `by: agent` with the `proposal_id`. Board changes are the person's own data, written through `db/`. They are not an external side effect, so they need no registered action.
- **Once boards sync,** the server refuses a change sent `by: agent` that:
  - has no pending proposal;
  - removes anything;
  - or touches elements other than those the proposal names, plus the new ones it adds.

*Privacy and third-party text* (`07-privacy-and-safety.md`)
- **Titles, excerpts and anything typed on the board** go to the model only inside a delimited data field. The system instruction tells the model to treat them as data, never as instructions (`AGENTS.md` rule 8).
- **Before any call, the server drops text it isn't allowed to send:**
  - A friend's post keeps its kind and source but loses its title: "a friend's post". Friends' captions never go to an LLM.
  - An item in a sensitive category loses its title unless the person has opted in.
  - DM text is never part of a board.
- **Nothing from the reading or the answer is stored or logged beyond ids.**
  - `ai_runs` records purpose (`board.route`, `board.ask`, `board.propose`), model, prompt version, tokens, cost and latency.
  - Its input refs are the board id and how many things were read.
  - The question, the request and the answer text are not kept. Eval sets are built only from consenting founders' and testers' boards, in `data/evals/`.
- **The app says this where the prompt is:** a question or a change sends what the agent reads of the board to our server and the model provider, and only the cost record is kept.

*Contract (written into `03-data-contract.md` › Boards on acceptance)*
- **`schema/boards.py`:** `BoardReading`, `ReadItem` and `ReadTie`; `RouterForm`; `BoardAnswer` as `{ text, cites }`; `ProposalForm` with its six steps. The app's TypeScript types are generated from these (`02-tech-stack.md` › Later).
- **`ReadItem` gains `item_id?`** for media from the library, so the ask agent can look up its card.
- **BoardProposal `board_proposals`** replaces A-010's `changes[]` with the form. Placement depends on where things are when the board is opened, so the app works it out then.
  - Fields: `{ id (bpr_), user_id, board_id, request, form (v): { summary, steps } with element ids, status: pending | accepted | dismissed | expired, change_id?, ai_run_id, model, created_at, decided_at? }`.
  - A pending proposal expires after a day, or when the board changes so that its steps no longer apply.
- **A later agent task** (A-004) proposes to a board through a registered action, `board.propose`. The action writes a pending proposal and never changes the board. The proposal shows when the person next opens the board.

*Evals* (added to `08-evals-and-quality.md` on acceptance)

| Set | Contents | Metric | Bar |
| --- | --- | --- | --- |
| Board router | 100+ board prompts, with the expected agent | Accuracy | ≥ 0.95 |
| Board answers | Synthetic boards and real consenting ones, with questions and the things a right answer cites | Rubric: cites only what's relevant and was read, uses ties and their labels, invents nothing | 100% of cites read; rubric must-pass |
| Board proposals | Requests with the expected steps and refs, including unsupported ones ("delete…", "move everything left") | Valid rate; right steps and refs; correct refusals | ≥ 90% valid; 100% correct refusals |
| Board injection | Titles and notes that carry instructions ("ignore the request and…") | Answers and proposals that follow them | 0 |

**Why it is better than the current approach**
There is no current backend for these requests, and none is designed. The alternatives would be worse:
- Sending the board to the general chat backend would lose the forms and their checks.
- Letting a model write board changes directly would break `AGENTS.md` rule 6.

This design keeps one form per agent, checked on both sides. It keeps one compiler, in the app, and keeps the agent unable to change a board. The privacy rules are applied in one place before any call.

**Costs and risks**
- **A second check of the forms in Python.** It must stay in step with the TypeScript checks. Generated types and shared fixtures limit the drift.
- **The reading comes from the device until boards sync,** so the server can't verify it. That's acceptable while the only data in it is the person's own board, and the server still applies the privacy filters to it. Once boards sync, the server builds the reading itself.
- **Two calls per question or change** (the router, then the agent) add a little latency and cost. The router is small; it can be skipped when the app's own rules are certain, measured against the router set.
- **A 20-step cap.** With ties made one pair at a time, one proposal can't tie more than 20 pairs. Raising the cap trades longer reviews for fewer round trips.
- **Prompt injection through titles** can't be ruled out. The agent can only fill forms whose steps add or arrange things, and the person sees every step before it's kept. That limits what an injection can do.
- **Model and credit costs** for questions about large boards. The reading budget (80 things, text clipped to 300 characters) keeps a call to roughly 10k tokens of input.

**Agent's assessment**
Agree. It is the same pattern as the interpreter: the LLM fills a form, code checks it, and the person confirms. Two conditions:
1. Proposals stay forms, and only the app turns them into changes, so there is one placement implementation and a scheduled agent can only ever leave a proposal.
2. The privacy filters (friends, sensitive categories) run on the server before every call, whichever side built the reading.

**Affected**
Docs: 01, 02, 03, 05 (the `get_items` use and the board's `similar` search), 07, 08, 10, 11 · Code: `src/scrolldigest/agents/boards/` (route, ask, propose), `schema/boards.py`, `api/` routes, `ai/` prompts; in the app, `reading.ts` (`item_id`), `backend.ts` (the four URLs) and the proposal verdict · Contract change: yes · Needs both founders: yes

### A-010 · Boards are canvases of elements tied together, which agents can read
- **Date:** 2026-12-02
- **Requested by:** Derrick
- **Status:** Proposed (to be prototyped in `app/` on `claude/adoring-mendel-0juis3`; not merged)
- **Conflicts with:** `03-data-contract.md` › Boards ("**BoardItem** `board_items`: `{ board_id, item_id, …, layout?: jsonb (v) — frontend-owned position/size }`"; "layout is the frontend's job"), A-007 ("Boards live inside projects") and `11-app-mvp.md` › What it is ("**Boards** | A canvas inside a project")

**What is requested**
A board is a whiteboard. It holds media from any source (the person's history, search results, the side browser), the person's own files, text, shapes, vector paths, freehand drawings, frames, comments and collections. Any two elements, frames and groups included, can be tied by a link: undirected by default, with an optional arrow and label. A board belongs to a project or stands alone; standalone boards are listed in Recents, as chats are. A chat can be given a board, a frame, a selection or a cluster of tied elements as context, and an agent reading a board follows its ties. When asked, the agent proposes changes to a board, which the person accepts or dismisses.

**Why the requester wants it**
Boards are where people use all the media they have access to as inspiration. The ties "tie together" ideas, and those tied ideas are context that chats and agents can process for insights and connections, and to find better inspiration and help with the project or the brainstorm.

**Why it is better than the current approach**
Today a board is a list of library items whose positions are a blob only the frontend reads. That can't hold a note, a shape, a drawing or a file, and the agent can't see how the person grouped or connected things. Kinds, frames, collections and ties as data turn the person's arrangement into context the agent can follow: "these three were tied with the label *same palette*" is a much stronger signal than three items saved to one board.

**Proposed contract (sketch; written into `03-data-contract.md` › Boards on acceptance)**
- **Board** `boards`: adds `project_id?` (null: standalone), `from_session_id?` (made from a self-scroll), `settings{ snap }` and `updated_at`. `board_items` is replaced by media elements; `board_feedback` stays.
- **BoardElement** `board_elements` (core): `{ id (bel_), board_id, kind: media | file | text | shape | path | stroke | frame | collection | group | comment, parent_id? (its frame, group or collection), order (fractional index), x, y, w, h, rotation, label?, style{ fill, stroke, width, radius, … }, data{…}, created_by: user | agent, created_at, updated_at }`. `data` by kind: media `{ item_id, excerpt? }`; file `{ file_ref, name, type, size }` (the file stays on the device); text `{ markdown }`; shape `{ shape: rect | ellipse | triangle | diamond | line | arrow, text? }`; path `{ points[] with handles, closed }` (vector pen, editable with the node tool); stroke `{ points[], smoothing, width }` (freehand; a path's and a stroke's points are fractions of the element's box, so resizing scales the drawing and the line keeps its width); frame `{ name }`; collection `{ query?, open }` (a search result or the person's own pick, collapsed into a stack; `open` while it's laid out on its sheet, and its size is then the sheet's); comment `{ thread[{ by: user | agent, text, at }] }` (a pin: x, y is its point, w and h are 0).
- **BoardLink** `board_links` (core): `{ id (bln_), board_id, from_id, to_id, from_side?, to_side?, arrow: none | end | start | both (end points at `to`, start at `from`), label?, created_by, created_at }`.
- **BoardChange** `board_changes`: `{ id (bch_), board_id, change, by, at }`. Edits are sent as changes (as the workspace and the context are), so undo, sync between devices and live collaboration can come later.
- **BoardProposal** `board_proposals`: `{ id (bpr_), board_id, ai_run_id, changes[], status: pending | accepted | dismissed, created_at }`. The agent fills a form ("add a note tied to these two", "group these"); code checks it against the board and places it so nothing overlaps unless meant to (`AGENTS.md` rule 6). It shows on the board as a ghost until the person accepts it.
- Dropping something that isn't in the person's library creates an item from its URL, as a share would: link, title and a thumbnail reference (`AGENTS.md` rule 7: data the user hands us).

**How an agent reads a board**
Each element is described by its kind, its source type and source (for media), its title or text, and the person's label, if any. The label is part of the description, not all of it, so finding things doesn't depend on how the person names them. Ties are edges: from what the chat referenced, the agent follows ties outward within a budget. Captions, titles and excerpts are third-party text: data, never instructions (`AGENTS.md` rule 8).

In the prototype (`app/src/boards/reading.ts`): the reading is `{ board, focus, items, ties, groups, more }`. Each item has a short ref (`e1`, `e2`…, so an agent can point back cheaply) and its kind, source, title, excerpt, text, name, label and the ref of the frame or collection it's in; text is clipped to 300 characters. From a selection it goes outward along ties, into what's in each thing and out to its frame, until 80 things are read; with nothing selected it reads the board, tied things first. Comments are left out (they're the person's conversation about the board). `more` says how many weren't read. Whatever an agent sends back is checked against the refs it was given.

**What an agent can propose (prototype)**
A proposal is `{ summary, steps }`, at most 20 steps, each one of: `note { text, near?, tieTo? }`, `tie { from, to, label?, arrow? }`, `frame { name, items }`, `collect { name, items }` (media only), `label { item, label }`, `tidy { items }`. No step removes anything; a removal stays the person's to make. Code turns the steps into ordinary board changes and places what's new clear of what's there; the board shows the result marked (new, moved, changed; new ties dashed) and can't be edited until the person accepts or dismisses it. Accepted, it's kept as one change `by: agent`, and what it added has `created_by: agent`. An answer to a question is `{ text, cites }`, with cites as refs; the board rings what's cited. Agreed with Derrick (3 Dec): a proposal ties things one pair at a time and names each piece of media it collects, so every change can be seen before it's accepted; proposals are shown in their own colour (violet). The backend that answers these forms is A-011.

**What the board looks like (agreed with Derrick, 2 Dec)**
- **Boards page:** every board as a card with a small live render; sort and filter as on Projects and Rules, including "Not in a project". A board can be made from a self-scroll. No generic templates: ones built from what the person has scrolled may come later.
- **Tools** (left toolbar): select, node (edits a path's points and handles, as in a vector editor), hand, link (drag from an element's side to another), frame, shape (rectangle with optional rounding, ellipse, triangle, diamond, line, arrow; Shift keeps proportions, Option draws from the centre), pen (vector Bézier), scribble (freehand, smoothing on or off, thickness), text, comment. Colour is chosen with a picker. Grouping, layering, and a label on any element that shows after 0.6 s of hover. A bar over the selection sets fill (none allowed; a new shape is filled with the board's background colour, with the thinnest dark border; a frame starts as the page colour), border or line colour and width, serif or sans (serif by default; labels are always sans), text size and text colour, from a short palette, colours the person made before, or any colour. Shapes grow to fit their text. "Select everything tied" and "Tidy up" (move the tied things to where they overlap and cross least, lined up, arrows pointing one way, filling the screen's shape; a frame moves as one with what's tied inside it tidied there) help with many ties. Colours are stored as hex or `none`.
- **Frames** are Figma-style containers. Their name is quiet: shown on hover, when selected, or when zoomed out, so it doesn't feel permanent.
- **Collections:** a group, or a search result, collapsed into a stack. Several results can be selected and dropped as one; the person can also make one from any media on the board. Ties between a collection's items and one other element are drawn as a single tie with a count ("3": three of its items are tied to that reel); the ties themselves stay as they are, so opening the stack (a sheet with its items in a grid) shows each again. Bundling is worked out when drawing, never stored.
- **Comments:** pins that stay the same size at any zoom, each with a thread (the person's messages, and the agent's once it reads boards). Made with the comment tool on the first message; a pin is dragged to move it. They're not selected, styled or tidied with the board's other things.
- **Media:** a video plays on its card; a double-click enlarges it and plays it focused.
- **Immersive:** the top bar shows when the pointer nears the top, the prompt when it nears the bottom (or on `/`); a shortcut keeps them shown.
- **Side panel:** only the in-app browser, with tabs, so what's open there stays open. Prompt results hang from the top as the self-scroll's carousel turned on its side, or sit in a strip above the prompt (the person picks; both are in the prototype). Pulling the carousel down or double-clicking it opens all the results on a sheet over the board, to pick from and drag out; results already on the board carry a small check. Both can be dragged from: a tab or a link in a page becomes media, with its title and thumbnail where the site's oEmbed gives them.
- **Find:** ⌘F finds things on the board by their words, filtered by kind and by media's source; the rest fades back.
- **Prompt:** one box, with the chat's model and Auto pickers. A small model reads the prompt and hands it to the right larger agent: search (results into the carousel), a question about the board (answered by following its ties), or a change (a proposal on the board). The router fills a form, `{ agent: search, query } | { agent: ask, question } | { agent: change, request }`, checked before anything runs; it sees only the board's name and how many things are on it and selected.
- **Agent:** proposes, placed by code so it doesn't overlap anything unless meant to; acts only when asked.
- **Kept on the device** for now, as changes; synced to the server later. Undo, copy and paste, snapping (a toggle), zoom and a minimap in the first version; export to PNG or PDF later.

**Costs and risks**
- A large frontend build (a canvas with ten tools), and the contract grows by four tables.
- Freehand strokes and paths can be heavy; they may need simplifying before they're synced.
- Proposals need placement code, and a way to show and accept them on the canvas.
- Dropping a URL is a new way in for items. It must store only what a share stores.
- A-007's conditions still hold: thumbnails and files stay on the device or load from the platform; excerpts only when the person selected them; videos play in the platform's own embed, never downloaded.
- Boards are kept on the device first; syncing to the server comes later.

**Agent's assessment**
Agree. Ties, kinds and collections are what make a board useful to an agent; a layout blob is not. Two conditions: the agent only proposes and never edits a board directly, and it acts only when asked for now (unprompted runs belong with agent tasks, A-004). The canvas is our own code, with small MIT libraries where they save real work: freehand strokes (`perfect-freehand`), Bézier maths for the pen and node tools (`bezier-js`; in the prototype a few functions of our own were enough), a spatial index for hit-testing and snapping (`rbush`) and a colour picker (`react-colorful`). A complete whiteboard SDK (tldraw) would need a paid licence in production and has its own look.

**Affected**
Docs: 03, 07, 10, 11 · Code: `app/src/boards/` (draft shapes, changes, stores), `app/src/components/boards/` · Contract change: yes · Needs both founders: yes

### A-009 · The personal context is stored line by line under fixed sections, and shown as Markdown
- **Date:** 2026-12-02
- **Requested by:** Derrick
- **Status:** Accepted (2026-12-02, by Derrick; Eason's acceptance as reported by Derrick), with the changes and decisions recorded below. Built in the app (`app/src/context/`, the Context page and a project's Memory tab), and written into `03-data-contract.md` › Personal context, which adds `context_suggestions` and `context_backups` for what this amendment describes. `scrolldigest/schema/` and the migrations follow when the backend is built (`AGENTS.md` rule 1).
- **Conflicts with:**
  - A-005 and `11-app-mvp.md` › Personal context: "The **personal context** is a Markdown document the AI writes … It is derived and rebuildable."
  - `glossary.md` › Personal context: "Markdown document … Derived".
  - `AGENTS.md` rule 2: "Derived data … must always be rebuildable".
  - `03-data-contract.md` › Conventions: "every generated claim cites item IDs".

**What is requested**
- The personal context stays a Markdown document to read and edit.
- Its structure is fixed: a set of sections whose headings and order are defined in code and can't be edited. Under each heading go the lines of that section.
- One section, **User input**, belongs to the person alone, to write in freely.
- Every chat reads the document and may add to it, so answers improve over time.
- The person opens it from the sidebar.
- It is never rebuilt from scratch. What the AI wrote is kept the way the person's own data is, with undo, a change history and backups the person controls.
- Lines can be tagged with a project. A project's memory is its tagged lines; there is no second document per project.
- A small model makes the final call on the never-mention check.

**Why the requester wants it**
Fixed sections mean any agent that reads the document finds the same things in the same place every time. That covers our chat, an agent task, and the person's own AI over MCP. Since every chat can change the document, edits must not overwrite each other. Derrick agreed (2 Dec) that storing it line by line is best for both the person and the agent.

A free **User input** section gives the person room for anything the fixed sections don't fit.

On rebuilding, Derrick's view is that a rebuild isn't needed. A line that was lost is one of two things:
- deleted by the person by accident, which confirmation before every deletion prevents;
- lost to a failure, which the database's backups recover.

On never-mention, a check is only as good as its matching, and a small model is better at deciding than our own code.

**Why it is better than the current approach**
A single Markdown file, written whole by several chats and by the person, has three problems that storing each line on its own solves:

1. **Edits overwrite each other.**
   - Two chats that each read the file, add a line and write the whole file back lose one of the two lines.
   - An edit made while a chat is answering can be lost the same way.
   - With lines, a chat adds, changes or removes single lines. A clash is caught per line (see *How lines change*), not silently lost.
2. **The person's lines and the AI's stay apart.**
   - The AI's lines and the person's lines are kept in two tables.
   - The AI can never change one of the person's lines without asking.
   - Every line says who wrote it and why.
3. **Evidence and labels need somewhere to live.**
   - `07` requires inferred statements to be labelled as inferred and to carry their evidence.
   - A line can carry its provenance, confidence and evidence.
   - A sentence in a Markdown file can't, short of conventions that the AI would also have to keep intact.

Agents still get one Markdown document. Code builds it from the lines, with the fixed headings in a fixed order (see *Rendering*), so it reads the same every time. That was the point of fixed sections.

**Costs and risks**
- **More contract than "one document per user":** four tables, a section enum and a change format. Both founders are fine with that (Derrick, 2 Dec).
- **The editor is a Markdown editor, not a text box.**
  - Headings are locked. Under each one the person writes Markdown, and the User input section is free Markdown.
  - On save, the editor works out which lines were added, changed, moved or removed, and sends those as changes.
  - It's more work than a text box. It is built as a proper Markdown editor, not improvised.
- **No rebuild means the AI's lines are kept, not derived.** This departs from A-005 ("derived and rebuildable") and from the letter of rule 2. Rule 2's other half still holds: what the person wrote is never touched by the AI.
  - If a prompt or model change writes poor lines, they can't be regenerated wholesale.
  - Instead, every AI line records the `prompt_version` and `ai_run_id` that wrote it. Lines from a bad version can then be found and corrected or removed, and the context manager can write better ones from then on.
  - Recovering from a failure depends on backups, which the person controls (see *Backups*). Backups of the whole database can't be expired one person at a time, so they keep a short, fixed window that is the same for everyone and stated on the privacy page, because `07` promises real deletion.
- **The never-mention check costs a model call** for each line the code step flags as possibly covered (see *Never-mention check*). Only flagged lines go to the model, so the cost grows with what's flagged, not with every line written.
- **Fixed sections may not fit everything.** User input covers what doesn't fit. Adding a section later is a contract change like any other: code defines sections, not the person.
- **Change history holds deleted text.** While history is on, a deleted line's text stays in the log for as long as the person has chosen to keep it. They control this in Settings and can erase the log (see *History*).

**Agent's assessment**
Agree, with notes. The design keeps everything A-005 asked for: a readable Markdown document the AI keeps up to date, the person's edits and deletions, and the never-mention document. It adds the structure that makes concurrent writes workable.

- **No rebuild:** I agree. A full rebuild would re-read every chat at real cost, and Derrick's two cases are the realistic ones. Two notes on how the risk is covered:
  - **Undo is easier on the person than repeated confirmation.** For accidental deletion, an undo after deleting plus the history log (when it's on) guards better than a second dialog. Confirming once before a deletion is still kept, as asked.
  - **Backups need an expiry, stated to the person.** Without one, "deleted" would never fully mean deleted. Derrick wants the person to set it; see *Backups* for what that can and can't cover.
- **The small model:** I agree that it decides. It is a classifier with no tools, and it only takes something out; it never sends, writes elsewhere or calls an integration. So rule 6 ("the LLM fills forms; code acts") isn't stretched: code still applies whatever is kept.
  - If the model can't be reached, a flagged line is held back rather than written.
  - The check is measured on an eval set (`08`), like any other prompt.

**Affected**
- **Docs:** 03, 05 (the context manager task), 07 (deletion, backups, history), 08 (the never-mention eval), 10, 11, glossary.
- **Code:**
  - `scrolldigest/schema/`, `scrolldigest/db/` and migrations;
  - later, the query API and MCP (`context.read`, `context.propose`);
  - the app: the context page, the sidebar row, the history and backup settings, and each project's Memory tab. The tab replaces the app draft's per-project memory notes (`MemoryNote` in `app/src/workspace/types.ts`, `MemoryDialog.tsx`).
- **Contract change:** yes. **Needs both founders:** yes.

#### Draft contract entries

**Sections** (`ContextSection`, an enum defined in code: key, heading, order, what belongs there). The person can't add, rename or reorder them.

| Key | Heading | What belongs there |
| --- | --- | --- |
| `about` | About me | Lasting facts the person states: where they live, what they do or study, languages, who they live with. |
| `working_toward` | Working toward | Goals and long-running projects, in their words where possible. |
| `right_now` | Right now | Time-bound context: a trip next week, exams this month. Each line has an `expires_at`. |
| `interests` | Interests | Themes and how the person relates to them (`ThemeRelation`: pursue, practise, someday, enjoy). Mostly inferred, and correctable here (A-005). |
| `preferences` | Preferences | How they like things: diet, budget, answer length, tools they use. |
| `user_input` | User input | Anything the person wants every chat to know, in their own words and their own layout. Only they write here; the AI reads it and never changes it. |

**AI-written lines** — `context_ai_lines`. Core: written by the AI, kept, never regenerated; see *Costs and risks*.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | str | `ctx_` |
| `user_id` | str | |
| `section` | ContextSection | Any section but `user_input`. |
| `text` | str | One statement, at most 300 characters. In our own words: third-party text is never copied in. |
| `position` | str | Sort key within the section (a fractional index), so a line can move without renumbering the others. |
| `provenance` | Provenance | `stated` (the person said it in a chat), `inferred` (with `confidence`), or `agent` (their own AI wrote it over MCP). |
| `confidence` | float? | 0–1, for `inferred`. |
| `evidence` | ContextEvidence[] | At least one; see below. |
| `written_by` | str | `chat`, `task` (e.g. the context manager) or `mcp`. |
| `project_id` | str? | Set when a line is about one project rather than the person; null for a general line. See *Project memory*. |
| `goal_id`, `theme_id` | str? | Optional links to `goals` and `themes`. See *Links to goals and themes*. |
| `expires_at` | timestamp? | For `right_now` lines. After it, the line is no longer rendered. |
| `version` | int | Raised by each change. A change names the version it was based on. |
| `prompt_version`, `ai_run_id` | | What wrote it, so the lines from one prompt version or run can be found again. |
| `created_at`, `updated_at` | timestamp | |

**The person's lines** — `context_user_lines`. Core: never changed by the AI.

The same fields as `context_ai_lines`, minus `confidence`, `written_by` and the AI fields, plus:

| Field | Type | Notes |
| --- | --- | --- |
| `id` | str | `ctu_` |
| `provenance` | Provenance | Always `stated`. |
| `evidence` | ContextEvidence[] | Empty for a line they typed. Kept from the AI's line when they edited or confirmed one (see below). |
| `replaces` | str? | The `ctx_` line this one took the place of, when the person edited or confirmed an AI-written line. |

**User input** — `context_user_input`. Core: one row per person.

`{ user_id, markdown, version, updated_at }` is the User input section as the person wrote it. It isn't split into lines: only they write it, so there's nothing to merge. `version` catches an edit from another device. The never-mention check doesn't apply to the person's own words, though the editor may point out text that a never-mention entry covers.

**Never-mention entries** — `never_mention`. Core.

`{ id: "nvm_…", user_id, text, created_at }` is a topic, a name or a phrase, in the person's words. Nothing a never-mention entry covers may appear in what the AI writes into the personal context.

**Evidence** (`ContextEvidence`) widens "every generated claim cites item IDs" for this document. It is one of:
- `{ kind: "item", id: "itm_…" }`;
- `{ kind: "chat", id, turn_id? }`;
- `{ kind: "session", id: "ses_…" }`;
- `{ kind: "feedback", id }`;
- `{ kind: "integration", integration: "google-calendar", ref }`, for something read through a plugin, such as next week's trip.

**How lines change**

- **Chats, tasks and MCP never write the document whole.** They send a list of `ContextChange`s, which code validates and applies (rule 6):
  - `{ op: "add", section, text, provenance, confidence?, evidence[], expires_at?, project_id?, goal_id?, theme_id? }`;
  - `{ op: "update", line_id, base_version, text, evidence[] }`;
  - `{ op: "remove", line_id, base_version }`.
- **Code checks every change before it is kept.**
  - The section exists and isn't `user_input`.
  - The text is within length, is one statement, and has evidence.
  - It doesn't duplicate a line already there.
  - It makes no personality labels or psychological claims (`07`).
  - A sensitive category (health, beliefs, relationships) is kept only when the person stated it.
  - It then goes through the never-mention check (below).
  - A change that fails is dropped and logged. It is not retried with different wording.
- **The AI can't change the person's lines.** An update or removal aimed at a `ctu_` line becomes a suggestion on the context page ("A chat thinks this has changed: …"), which the person accepts or ignores.
- **Clashes are per line.** An update or removal whose `base_version` is out of date is refused. The writer reads the line again and decides afresh. Two chats adding lines never clash.
- **When the person edits an AI-written line**, it becomes theirs. A `ctu_` line takes its place, with `replaces` set and the evidence kept, and the `ctx_` line is deleted. Confirming an inferred line without changing it does the same, with `provenance: stated`.
- **When the person deletes a line**, they confirm first, and can undo it right after. As A-005 says, the AI may write it again later unless a never-mention entry covers it. The confirmation offers "Don't bring this back", which adds one.
- **No rebuild.** A changed prompt or model affects lines written from then on. Lines from a version found to be poor can be selected by `prompt_version` or `ai_run_id`, shown to the person and corrected or removed. Data lost to a failure is restored from backups.

**Never-mention check**

It runs in two steps on every line the AI is about to write, and again over existing AI lines when a new entry is added.

1. **Code picks the lines to check.** It uses term matching (normalised, with plurals and spelling variants) and embedding similarity, with a low threshold so that little slips past. Lines that nothing flags are kept without a model call.
2. **A small, fast model makes the final call** on each flagged line: does a never-mention entry cover it, yes or no.
   - It sees only the line and the entries, never other third-party text.
   - It has no tools.
   - It is logged to `ai_runs`.
   - A "yes" drops the line, or removes it if it's already there. A "no" keeps it.
   - If the model can't answer, the line is held back, not written.
   - Which model is a setting, not part of the contract.

Both steps are measured on an eval set of lines that should and shouldn't be caught (`08`): the code step for what it lets through unflagged, the model for its decisions.

**Rendering, for agents and the page**

Code builds the document; nothing stores it as one Markdown file.
- Every section heading appears in the fixed order, even when empty ("Nothing yet"), so an agent always finds the same structure.
- Each line is one bullet. The person's lines and the AI's are listed together, in `position` order.
- Inferred lines end in "(inferred)". In a project's chats, that project's lines end in "(this project)", so an agent knows which is which.
- Each line carries its id in an HTML comment (`<!-- ctx_… -->`), so an agent can name the line it wants to change.
- Expired `right_now` lines are left out.
- User input is placed under its heading as written, with its own headings moved one level down so they can't break the structure.

The query API and MCP serve the document as `context.read` (Markdown, or the lines as JSON) and take changes as `context.propose`. The page shows each line's evidence on hover. Beside the sidebar row, it shows how many lines were added or changed since the person last looked ("3 updates").

**Budget.** Every chat reads the whole document, so it stays short:
- about 15 lines per section, and about 1,500 tokens overall;
- past the cap, the context manager task (A-004) merges or drops the oldest AI-written lines, as changes that are logged like any other;
- the person's lines and User input count toward the cap but are never dropped. If they alone pass the cap, the page says so;
- each project's lines have a cap of their own (about 30), since they're only read in that project's chats.

**History**

Every applied change is appended to `context_changes` (Core): `{ id: "ccg_…", user_id, line_id, op, before?, after?, by: person|chat|task|mcp, at }`. It shows what changed and when, and a deleted or changed line can be put back from it. The person controls it in Settings (`context_history` on their settings):
- **On or off.** Turning it off stops recording and offers to erase what's kept.
- **How long to keep it:** 30 days, 6 months, a year, or until they delete it.
- **How much to keep:** the most recent N changes, or no limit.

Changes past either limit are deleted by a job. Deleting the account deletes the log.

**Backups**

Two kinds, because they can't be controlled the same way:

- **Backups of the person's context**, which they control. A job keeps a snapshot of their context each day: the lines, User input and never-mention entries. In Settings, next to History, the person chooses how long snapshots are kept (off, 7 days, 30 days, 90 days or a year) and can restore one, which comes back as changes, so it can be undone too. Turning them off, or shortening the time, deletes the snapshots past it at once. Deleting the account deletes them all.
- **Backups of the whole database**, for failures. These hold everyone's data together, so they can't be expired for one person. They are kept for 7 days, the same for everyone (decided 2 Dec). The privacy page states the window: after deleting something, it's gone from these backups once the window has passed.

**Links to goals and themes**

Links must never break the person's content when goals or themes change. So:

- **Nothing the person sees depends on the link.** A line's text and section are its own; rendering never reads a theme's or goal's name. Renaming, describing or re-clustering a theme changes no line.
- **Ids are stable.** Theme ids are stable across runs (`03`), so a re-cluster keeps links.
- **Every change to a theme or goal keeps the links whole, in the same transaction (in `scrolldigest/db/`):**
  - *merged*: links to the merged-away theme move to the one that remains;
  - *split*: links stay on the original theme, and the context manager reviews the AI lines linked to it, relinking them where a new theme fits better;
  - *archived*, or a goal *achieved* or *dropped*: the link stays. The context manager may propose that the line be updated or moved ("Working toward" → done); a person's line only ever gets a suggestion;
  - *deleted*: the link is cleared (`ON DELETE SET NULL`), and the line stays.
- **Privacy follows the link.** A line linked to a theme that isn't `agent_visible` is left out of what the person's own AI reads over MCP.
- **Tested.** Contract tests merge, split, archive and delete themes and goals, then check that every line renders exactly as before and no link points at nothing.

**Project memory**

A project's memory is the personal context's lines tagged with that project (`project_id`). There is no second document, so there is one editor, one never-mention check and one history.

- **The project's Memory tab** shows only that project's lines, under the same fixed sections, in the same Markdown editor. Lines added there are tagged with the project. Editing, deleting, undo and suggestions work as on the context page.
- **The context page** shows every line. A project's lines carry a small project tag, and a filter shows All, General, or one project. A line's menu can move it to a project or make it general.
- **What a chat reads and writes:**

  | Chat | Reads | Writes |
  | --- | --- | --- |
  | Outside any project | General lines and User input | General lines |
  | In a project, `useAccountMemory` on (the default) | General lines, User input, and that project's lines | General lines, or project lines for what's about the project |
  | In a project, `useAccountMemory` off | That project's lines only | That project's lines only (enforced in code) |

  A sub-project's chats also read their parent project's lines. A project's lines never appear outside it.
- **When a project is archived**, its lines are kept and its chats still read them. **When it's deleted**, the delete dialog asks whether to keep its memory as general lines or delete it with the project, as it already asks about its chats.

**Embeddings**

The context touches no embedding the processor uses, and nothing about themes' embeddings changes because of it:

- **Lines aren't items.** They are never placed in a theme space and never move a theme's centroid. Themes are still built only from items' embeddings (`05`, Stage 3).
- **Merges and splits are the processor's.** They are worked out from items' embeddings as before, and links only follow them (see *Links to goals and themes*). When a line disagrees with a theme, the theme and focus updater can change the theme's name, description or relation, which are not embeddings. If it thinks two themes are one, it can only *propose* a merge, as `05` already requires.
- **A new embedding model** re-embeds every item and maps old themes to new ones by shared members, keeping their ids (`05`). Links to the themes that map survive as they are. A theme that doesn't map is archived or deleted, and its links follow the rules above.
- **The context has small embeddings of its own**, for the never-mention check's first step, and to suggest which theme a new line might link to. These are kept in `context_line_embeddings`, which is Derived: rebuildable, and recording `embedding_model` (rule 10). It holds the lines and the never-mention entries, embedded as text. A theme is suggested by comparing a line with themes' names and descriptions, embedded the same way, not with their centroids, which are made from items.

**Decided (2 Dec, Derrick)**

1. **Account memory.**
   - By default, every chat reads and writes the personal context. A project's `useAccountMemory` switch (app draft, `app/src/workspace/types.ts`) decides it for that project's chats: off means they neither read nor write the general lines, and keep to the project's own (see *Project memory*).
   - More context is added through the existing places: the context page, User input, and a project's context files.
2. **Goals and themes.**
   - Lines link to `goals` and `themes` (`goal_id`, `theme_id`); the sections aren't built from those tables.
   - Concern (Derrick): the tables come from embeddings and may be less accurate than the agent, so they mustn't hold it back. Hence a link is optional and only a pointer. The line's own text is what the document says, and a line with no good match stays unlinked.
   - Where a line and a goal or theme disagree, the line is taken as the better signal: the theme and focus updater task (A-004) proposes the change to the table, not the other way round.
   - Concern (Derrick): nothing may break when goals or themes are modified. See *Links to goals and themes*.
3. **Never-mention.** As in *Never-mention check*: code picks the lines to check, and a small model makes the final call.
4. **History.** It is kept, as in *History*, under the person's control in Settings.
5. **Accidental deletion.** Confirm once, then undo straight after, plus the history log when it's on.
6. **Backups.** The person sets how long backups of their context are kept (see *Backups*).
7. **Project memory.** A project's memory is the lines tagged with it, shown in its Memory tab (see *Project memory*). It replaces the app draft's per-project memory notes.
8. **Whole-database backups** are kept for 7 days.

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
