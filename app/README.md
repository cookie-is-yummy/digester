# app

Frontend components for MVP 2, the app (`../docs/11-app-mvp.md`). React + TypeScript + Vite, with [`motion`](https://motion.dev) for animation. The desktop shell is not built yet (Electron is proposed, search-loop A-063); `npm run build:desktop` makes the build a shell will load, and `e2e/desktop/shell.cjs` stands in for the shell in the checks (`../docs/13-working-across-app-and-backend.md`).

```bash
npm install
npm run dev        # playground at http://localhost:5173 (chat components at /chat.html, self-feed at /selffeed.html, session history at /history.html)
npm run dev:api    # the same, with the projects section kept by a stand-in backend (dev/api.ts) instead of this browser
npm run build      # type-check + production build into dist/
```

`src/main.tsx` (the home screen), `src/chat-preview.tsx` (the chat components on their own, with a fake stream) `src/selffeed-preview.tsx` (the self-feed components, with a fake search) and `src/history-preview.tsx` (the session history screen and its piles, with stand-in sessions in a store that records new ones and writes their digests) are component playgrounds, not the app shell.

## Layout

```
src/
├─ styles/tokens.css            colours, sizes, font, and the interface's scale (one place to change the look); the dark theme's colours under `:root[data-theme='dark']`
├─ styles/scale.ts              rem() and scaled(): design px set from code, at the same scale
├─ styles/skeleton.css          `sd-skeleton`: a shape in the skeleton colour with a slow glint across it, for pictures and cards still loading (still under reduced motion)
├─ components/ask/              the ask (home) screen
│  ├─ AskHero.tsx               logo and heading (Figtree Medium) above the prompt box
│  ├─ PromptBox.tsx             white box with border and shadow; darker while typing; voice mode turns into send once there is text; `tools` puts a control beside "+" (the Chat · Scroll session toggle)
│  ├─ PromptIconButton.tsx      round button with a hover circle and a tooltip naming the feature
│  ├─ PromptOptions.tsx         the row under the prompt box, and its text buttons that open menus
│  ├─ pickers.tsx               project (searchable, the sidebar's projects), model + effort, permission mode; all from data
│  └─ glyphs.tsx                "+", microphone and voice-mode icons copied from ask.svg; send arrow; magnifier (PromptBox takes it as submitIcon to search)
├─ components/chat/              pieces of the chat (chat1.svg, chat2.svg)
│  ├─ ChatTopBar.tsx            the bar over a chat: Answer and Sources tabs (data-driven; arrow keys move between them)
│  ├─ tabIcons.tsx              the tabs' icons from chat1.svg (books, globe)
│  ├─ ChatPanels.tsx            one view per tab, stacked so each keeps its scroll; switching fades between them
│  ├─ ChatThread.tsx            the conversation: turns, a new prompt scrolled to the top, fade above the prompt box, "scroll to the end" button
│  ├─ SourcesList.tsx           the Sources tab: every source the answer cites, once each, with its logo, title and address
│  ├─ sources.ts                collects an answer's sources (citations and cards) without repeats, and the sites behind them
│  ├─ MediaCard.tsx             a link shown as a card: an article beside its picture, or a video/reel thumbnail with its credit; the "Site ↗" corner opens a new tab
│  ├─ MediaPopout.tsx           a video or reel's own player over the page; the card's thumbnail grows into it. Scrolling up or down over it hands over to the card before or after (`onStep`)
│  ├─ mediaSequence.ts          the cards with a player on the page, in the order they appear: `registerOpener`, and `openNeighbour` scrolls to the next or previous and opens it
│  ├─ embeds.ts                 chat media cards' players and YouTube thumbnails (the links are read in embed/platforms.ts)
│  ├─ ResponseFooter.tsx        under a finished answer: copy, good/bad response, "N sources" (opens the Sources tab), "N integrations", "…" (placeholder)
│  ├─ integrations.ts           apps the assistant acts in (Gmail, Google Calendar): names and logos; which an answer used
│  ├─ glyphs.tsx                the cards' and footer's icons (arrow, play, copy, thumbs from chat2.svg)
│  ├─ SentPrompt.tsx            the prompt that was sent: a light grey bubble at the right
│  ├─ ResponseText.tsx          the answer: serif paragraphs with citation chips, status lines and media cards; words fade in as it streams
│  ├─ StatusLine.tsx            "Thinking 3s": its own line; a highlight glosses over it every few seconds while it's under way
│  ├─ ThinkingSteps.tsx         the run's line and the steps under it: open while it runs, then folded into "Finished 15s", which opens them again; steps about drafts are left out
│  ├─ useWordReveal.ts          lets streamed words out at an even pace so each can fade in
│  ├─ Citation.tsx              chip: site logo and short name ("instagram +5"), or "personal context"
│  ├─ SiteLogo.tsx              a site's logo, or a globe if it won't load
│  ├─ sites.ts                  a link's site: short name ("nyt"), bundled logo, else the site's favicon
│  ├─ site-icons/               logos from chat1.svg and chat2.svg (Instagram, YouTube, NYT, Gmail, Google Calendar)
│  └─ types.ts                  response paragraphs, status lines, media cards, citations and their sources
├─ components/selffeed/          the self-feed (selffeed.svg): searching what you've watched and saved
│  ├─ SelfFeedScreen.tsx        a scroll session's screen: a start screen like the ask screen (scroll sessions under it); sending rises the prompt box to the top, where it becomes the query bar, with the switch under it; while searching, a status in the middle of the page, which says what was found and how long it took before it fades; then the results come in; `resultsLayout="fill"` gives them the whole page under the head. An ask box (`askComposer`) waits below the bottom edge and rises when the pointer nears the bottom or the keyboard reaches it. While a search is on screen the switches stay out of sight and show while the mouse moves about (not while scrolling or watching), staying while pointed at or in use; `options` puts more switches on their row (autoplay). `progressRef` adds a thin line along the very top of the page, its whole width, that fills as the results are scrolled through
│  ├─ FeedLoadingStatus.tsx     the status while a search runs: "Processing your request", "Browsing your library", "Searching for good fits", swapping through a blur, in the chat's status style
│  ├─ FeedViewer.tsx            what a search found, one at a time: the item in focus in the media carousel plays beside it, centred under the query bar where the carousel leaves room (else as far left as the bar's edge). It moves with the carousel frame by frame: scrolling a little (anywhere, over the player too) lifts it a little, fading and blurring it, as the next rises in from below; only the item the carousel comes to rest on loads its player. While watching, the carousel eases aside, out of focus. Keeps showing the same item when items are added, which fade in. `autoplay` starts each player as it comes to rest, where the site allows it. `end` adds one more stop past the last item, for a prompt; `back()` springs back from it with a bounce, and `active` says the carousel is resting on it. `onProgress` reports how far through the items, every frame
│  ├─ FeedEndPrompt.tsx         past the last result: a still status line asking about suggestions from outside the person's watches and saves, as rounded buttons with their keys on keycaps, "No thanks [Esc]" and "Yes, show me more [↵]": Enter and Esc answer it while it's `active`, unless someone is typing; yes turns it into a status under way
│  ├─ useFeedFlow.tsx           wires the viewer to the searches: earlier searches above the current one past breaks, the loading card or the end prompt past the last item, the prompt between two searches ("Search more" or back), and where the person was
│  ├─ FeedLoading.tsx           past the last item while the next page loads: a card of skeleton shapes with a glinting status in the middle, and "Also search the web" while that's off
│  ├─ places.ts                 the item last in focus in each scroll session, in this browser (localStorage, the latest 50)
│  ├─ FeedProgress.tsx          the line along the top edge of the page, edge to edge (wider as the sidebar slides away): guide-line colour, filling in the icons' brown, set every frame through a handle (no re-render)
│  ├─ FeedResults.tsx           the same as a list: a media embed card for each, one under another
│  ├─ useSuggestionFeedback.ts  thumbs up/down on results: shown at once, sent through a sender, taken back if sending fails
│  ├─ FeedQuery.tsx             the query bar over the results: greyed and read-only while searching ("Searching 2s"); then "1028 results 3s" beside the edit button, and editable in place (the button turns into search)
│  ├─ useFeedSearch.ts          the current search: search(query, options) runs one (a newer one replaces it, keeping the one before as `earlier` when its words differ), status goes searching → done or failed; extend(options) and more() add to a done search, the current one or an earlier one, without starting it over; a session opened again in this visit comes back from memory
│  ├─ glyphs.tsx                the edit button's pen from selffeed.svg
│  └─ types.ts                  a search's query and status
├─ components/home/HomeScreen.tsx  the ask screen turning into a chat: heading and recent sessions fade, the prompt box glides to the bottom; a panel slides out at the right
├─ components/browser/          the in-app browser in that right panel
│  ├─ BrowserPanel.tsx          back, forward, reload, the address (type a URL and press Enter), "open in a new tab", and the page; with `tabbed` (a board's), tabs that keep their pages, dragged out as links
│  ├─ BrowserToggle.tsx         the button at the top bar's right that opens and closes it
│  ├─ useInAppBrowser.ts        its state: open, its tabs (each with its page and history; a panel without tabs uses the one showing); turns what's typed into a URL
│  ├─ links.tsx                 LinkOpenerProvider and useInAppLink: links in answers open in the panel, not a new tab
│  └─ glyphs.tsx                back, forward, reload icons
├─ selffeed/                    talking to whatever finds results (no UI)
│  ├─ results.ts                a list of links (bare, or with a title, picture, length…) checked and turned into the cards' items; `parseFeedResults` reads pasted links or JSON
│  ├─ enrich.ts                 fills in missing titles, pictures and lengths from each site's oEmbed (YouTube, Vimeo, TikTok, Spotify); one line per site
│  ├─ search.ts                 self-feed searches over HTTP (`VITE_FEED_SEARCH_URL`), answered with a list of links; kept sessions read back
│  └─ feedback.ts               sending a rating on a result: to `VITE_SUGGESTION_FEEDBACK_URL`, or a mock that logs it
├─ chat/                        talking to whatever answers (no UI)
│  ├─ protocol.ts               ChatRequest out, a stream of ResponseEvents back; builds the response from events
│  ├─ transports.ts             HTTP backend (SSE or newline-delimited JSON) and a local mock
│  ├─ useChat.ts                one chat's turns, send, stop, reset, open (a kept chat, or a new one under the app's id), rate
│  ├─ messages.ts               each chat's turns as kept (a finished prompt and answer, and its rating): on this device, or the backend; see "Projects and chats" below
│  └─ useKeptChat.ts            keeps a chat's turns as they finish (and when rated), and opens a kept chat with its turns
├─ backend.ts                   where everything is read from and kept: each store from the backend when its VITE_* URL is set, else on this device; see "Backend" below
├─ http.ts                      what every HTTP store shares: the server's own words for a refusal (`{"error": …}`)
├─ storage.ts                   what a local store keeps its JSON in: localStorage, or anything that answers getItem and setItem (the desktop app's database, the dev API's file)
├─ mock/chatTurns.ts            kept turns for one seeded chat, so opening it shows a conversation
├─ mock/recipeAnswer.ts         the design's hard-coded answer, for the mock and the previews
├─ mock/feedSearch.ts           a stand-in self-feed search: 6–10 seconds, then a count and the stand-in results
├─ settings/                    Settings, as data (no UI)
│  ├─ sections.ts               its sections, groups and rows (switches, words, choices, buttons, values, lists); `soon` for what can't be used yet, with what it `waits` for; the search over them (`findSettings`); the account's stand-in name, plan and email (`ACCOUNT`)
│  ├─ shortcuts.ts              every keyboard shortcut, for Settings › Keyboard shortcuts; a board's tool keys come from its toolbar's list
│  ├─ useStoredSetting.ts       the person's on/off settings (autoplay, costs), each with its key and default in one list; kept in this browser, in step across tabs and the page
│  ├─ useStoredText.ts          the person's words and choices (their name, what answers call them, their work, theme, language), kept the same way
│  └─ useTheme.ts               the theme (light, dark, or the system's) on <html> as data-theme, set before the first paint and kept in step with the setting and the system
├─ search/                      what the search (⌘K) finds, with no UI: entries made from chats, scroll sessions, projects, rules and the personal context's lines (entries.ts, with the suggestions shown before anything's typed), matching and ranking (match.ts), and chats' kept turns loaded as text to look in (useChatTexts.ts); see "Search" below
├─ boards/                      boards (A-010), and where they're kept (no UI); see "Boards" below
│  ├─ types.ts                  elements (media, files, text, shapes, paths, strokes, frames, collections, groups, comments), ties, a board's contents, the changes made to it, and the store
│  ├─ changes.ts                what each change does (put, patch, remove, settings), its inverse (for undo), and reading a board from outside
│  ├─ geometry.ts               boxes, turning, hit tests, where a tie leaves an element and the S-curve it takes, and snapping to other elements
│  ├─ edit.ts                   the edits as changes: make, move (in and out of frames), group, ungroup, layer order, copy and paste
│  ├─ palette.ts                the colours to choose from (soft, strong), the defaults, line widths, the person's own colours (kept in this browser) and whether light text reads better on a fill, and `paint`: the board's own colours (background, page, default text, Ink) drawn in the theme's colours, every other colour as kept (A-013 F43)
│  ├─ vector.ts                 pen paths (Bézier segments, splitting a curve, a point made smooth, fitting the box again, turned or not) and scribbles' outlines (perfect-freehand 1.2.3)
│  ├─ collections.ts            collections: what a closed one hides, ties to its contents bundled onto the stack (with a count), and making, opening, closing, taking out and uncollecting as changes
│  ├─ ties.ts                   what's tied to what at the level of what the selection is in (a frame or group as one): everything tied to a selection, and tidying it up as one change (frames tidied inside, mirrored if that uncrosses ties, and the whole slid clear of everything else)
│  ├─ layout.ts                 tidy up: layouts in columns or rows by how things are tied (following arrows; long ones in bands) and organic ones lined up, the one with the fewest overlaps, crossings and ties through things, arrows one way, straight ties and the screen's shape kept
│  ├─ slots.ts                  the carousel's stops: each item, an empty stop between two searches, and one past the end; which item a stop is and which stop an item is
│  ├─ query.ts                  the Boards page's filter (all, no project, a project), search and sort
│  ├─ find.ts                   finding things on a board: words, kinds of thing and media's sources; what's found (a closed collection for what's hidden in it), top-left first, and the counts for the filters
│  ├─ router.ts                 the board's prompt: the router's form (search, ask, change), checked; over HTTP (`VITE_BOARD_ROUTER_URL`), or a few rules on the first words
│  ├─ reading.ts                how an agent reads a board: each thing by kind, source, title or text and label, short refs for them (e1, e2…), the ties with their labels and the tied groups; from the selection outward along ties, or the whole board tied things first, within a budget
│  ├─ answers.ts                the ask agent: a question and the reading in, an answer and the things it's about (refs) back, checked; over HTTP (`VITE_BOARD_ASK_URL`), or a stand-in that answers from the reading with a few rules
│  ├─ proposals.ts              the change agent: a proposal from a fixed set of steps (note, tie, frame, collect, label, tidy; nothing that removes), checked against the reading, then turned into the board's changes by code and placed clear of what's there; over HTTP (`VITE_BOARD_CHANGE_URL`), or a stand-in for a few requests
│  ├─ stores.ts                 boards kept on this device
│  ├─ server.ts                 boards kept on this device and saved whole to the server (`VITE_BOARDS_URL`, search-loop A-040): every 15 s while one has changes, when it's left and when the window is hidden; a board opens from the newer copy
│  ├─ useBoard.ts               one board: changes shown at once and kept in order, gestures kept as one change, undo and redo, and whether the server refused its last save (`saveError`)
│  └─ useBoardDocs.ts           every board's contents, for the Boards page
├─ context/                     the personal context (A-009), and where it's kept (no UI); see "Personal context" below
│  ├─ types.ts                  the AI's lines and the person's (kept apart), User input, never-mention entries, suggestions, settings, history and backups, the changes the person makes, the proposals the AI sends, and the store
│  ├─ sections.ts               the fixed sections: their order, headings, what belongs in each, and an empty one's placeholder
│  ├─ changes.ts                what each change does (one function, used by the local store and to show changes before they're kept), the limits (line length, 15 lines a section, 30 a project), history pruning, and reading a snapshot from outside
│  ├─ propose.ts                what a chat, task or the person's AI proposes, checked in code: never-mention flagged, the person's lines turned into suggestions, stale versions refused
│  ├─ render.ts                 which lines show where (all, general, one project's), what's new since the person looked, and the document agents read (fixed headings, "(inferred)", "(this project)", each line's id)
│  ├─ positions.ts              where a line sits in its section: fractional indexes, so lines are added and moved without renumbering
│  ├─ stores.ts                 kept in this browser (with its history and daily backups), or on the backend over HTTP
│  └─ useContextDoc.ts          the hook: the snapshot, and adding, editing, confirming, moving, deleting (with undo) and the rest; each shows at once and is taken back if the store refuses it
├─ workspace/                   the person's projects and chats, and where they're kept (no UI); see "Projects and chats" below
│  ├─ types.ts                  the records (projects with their description, instructions and account-memory setting, sub-projects, chats and scroll sessions, a project's context items), the changes that can be made to them, and the store they're kept in
│  ├─ changes.ts                what each change does (one function, used by the local store and to show changes before they're kept), and reading a snapshot from outside
│  ├─ stores.ts                 kept in this browser (localStorage; the desktop app's database later), or on the backend over HTTP
│  ├─ files.ts                  the files in projects' context, kept whole: in this browser's IndexedDB, or on the backend
│  ├─ useWorkspace.ts           the hook: the snapshot, and create, rename, describe, instruct, pin, archive, move and delete for projects (and whether one shares account memory), adding and removing its context, and the same for chats and scroll sessions; each shows at once and is taken back if the store refuses it
│  ├─ context.ts                a project's context as its dialog shows it: items for picked files (a folder picked whole keeps its folders; small text files are read) or pasted text, the file count, sizes ("10 kB"), tags ("MD"), how full it is, and the dialog's rows
│  ├─ projects.ts               the Projects page's search, sort and tab (archived projects only on "Archived"; pinned first; last updated, date created or name), when a project was last worked on (its newest chat), a project's sessions, "5 days ago", and a title from a prompt
│  └─ sidebar.ts                the sidebar's and the project picker's data from the records (Pinned, and Recents: the chats not under a pinned project). Archived projects are left out of both, and of the picker; their chats show in Recents
├─ history/                     the session history's records and where they're kept (no UI); see "Session history" below
│  ├─ types.ts                  the records (a scroll session, its digest), a page of sessions, the events a store hears of, and the store they're kept in
│  ├─ records.ts                reading records from outside (whole ones only; unknown kinds left out), and turning them into what the components show
│  ├─ stores.ts                 kept on this device (in memory, or localStorage; the desktop app's database later), or on the backend over HTTP
│  └─ useScrollHistory.ts       the hook: sessions newest first, older ones a page at a time, each digest fetched as its session comes into focus, and what's recorded or written elsewhere as it happens
├─ tracker/                     the tracker's numbers (no UI); see "Tracker" below
│  ├─ types.ts                  the query (range, what's counted, filters), the stats a page shows (the sources it's made of, headline, a count per day, bars of topics, channels, weekdays and hours each split by source, the breakdowns, records; sections that wait on processing say so), one day, the trends over a period, and the store
│  ├─ stats.ts                  the stats worked out from a list of events: the reference for what each number means, and the device's stand-in for the backend's `history_stats`, `history_day` and `history_trends`. Each breakdown and bar chart leaves out its own filter; friends' posts are counted, never listed, and never a channel
│  ├─ stores.ts                 counted on this device over a list of events (with sources that arrive late, to show one being added), or the query API over HTTP
│  ├─ useTracker.ts             the hooks: the stats for a query (kept while the next load, asked again while a section is pending or a source is being added), one day, and the trends (asked again when the stats change)
│  ├─ colours.ts                the breakdowns' palette by id (a platform keeps its colour whatever is filtered), the series for bars split by source (the top six, then Other), the heatmap's five browns and their quartile steps
│  └─ settings.ts               bars or pies, which bar chart shows and how its bars are coloured, and the entertainment notice (off unless turned on), kept on this device
├─ rules/                       rules and scheduled tasks: their records and where they're kept (no UI); see "Rules and scheduled tasks" below
│  ├─ types.ts                  the records (a rule or agent task: its prompt, trigger, status, project, how many entries are new, how much it may do without asking, the actions always allowed, its connectors, what of the person's media it reads and how they hear of it), its runs, the templates, the integrations a page names, the events a store hears of, and the store
│  ├─ describe.ts               a trigger in words: "Every Sunday at 10:00 AM", "Daily at 8:00 AM and 8:00 PM", "Random, 10 times a week", "Every email received", "3 days before each deadline" (cron's common shapes; others as the cron), and what one that runs on an event runs on next ("when the next email arrives")
│  ├─ schedule.ts               cron read and written in the editor's shapes (daily, weekdays, one day a week, one date a month, at one or more times; anything else is custom and kept as it is), a schedule with this device's time zone, and when a trigger next fires
│  ├─ records.ts                reading records from outside (whole ones only): rules, runs (a waiting one with what it asks), pages of runs, events
│  ├─ stores.ts                 kept on this device (in memory, or localStorage; the playground keeps them in this browser; "Run now" played out there, sometimes stopping to ask), or on the backend over HTTP (only what changed is sent; runs and answers carry an Idempotency-Key and are tried once more if the network drops)
│  ├─ query.ts                  search, filter (type, source, status) and sort (next run, name; completed one-offs only when asked for), for rules and templates
│  ├─ useRules.ts               the hooks: the rules and templates, changes heard of elsewhere, `markSeen`, `createRule`, `updateRule` and `removeAllowed` (shown at once, put back if the store says no), fetched again quietly when the window comes back; and one rule's runs (`useRuleRuns`: newest first, older ones a page at a time, kept up to date as they start and end (from events, or asked for every 3 seconds while one runs if the store sends none), `runNow`, `answer` for a run that asked, `markSeen` for one)
│  └─ view.ts                   the cards' data from the records: the flags, up to two, overlapping a little (its state: orange when paused or on hold, the text's colour when turned off; then blue for new entries; none: running or done, nothing new), the status's name, the project's name; and a rule's page: the line under its title ("Next run: today at 12:55 PM", "Turned off: …"), its runs ("Yesterday at 8:55 PM"), its permission, allowed actions and connectors by name
├─ mock/rules.ts                stand-in tasks as in rules.svg (rewritten in the first person, no one's name), each with past runs at the times its trigger would have fired (made-up lines of what they did, a failure or two), and eight templates
├─ plugins/                     plugins: social media the app reads from and integrations it acts through (no UI); see "Plugins" below
│  ├─ types.ts                  the records (kind, what it does, who made it, verified, included with the app, available / installed / disabled, its logo, its categories), the catalog (dynamic sections, static categories and their groups, the featured ones) and the store
│  ├─ records.ts                reading records from outside (whole ones only; an included one can't read as uninstalled)
│  ├─ stores.ts                 kept in this tab's memory, or on the backend over HTTP
│  ├─ usePlugins.ts             the hook: the plugins, `install`, `setEnabled` and `uninstall` (shown at once, put back if the store says no), changes heard of elsewhere, fetched again when the window comes back
│  ├─ usePluginDetail.ts        the hook for a plugin's own page: loaded as it opens (quietly again when it's added, turned off or uninstalled), `connect` (opens the platform's sign-in page if the store gives one) and `disconnect` (the buttons wait meanwhile), `setPermissions` (shown at once, put back if refused), sign-ins that finish or expire elsewhere
│  ├─ view.ts                   the cards' data from the records ("Social media", "By Scroll Digest"), which are installed (included ones first) and which can be added, a section's and a category's plugins, the featured categories and the catalog's groups; a plugin's page (`toPluginPage`: its connection's details with what it can do under each heading, its facts, each heading's permission or none when they differ), the three permissions and related plugins (most categories in common)
│  └─ query.ts                  the toolbar's query (words searched for, All / Social media / Integrations, Verified / Community) and the plugins and categories that match it: every word in the name, what it does, its maker, its type or a category's name
├─ mock/pluginDetails.ts        stand-in pages for them: what each does, how it's connected (Instagram's export and shares, YouTube's sign-in expired, files for TikTok, X, Pinterest and Reddit, a sign-in for the integrations) and the integrations' actions under their headings, the registry's where it has them
├─ mock/plugins.ts              stand-in plugins, each in a few categories, and the catalog (sections Most used, Trending and New; 22 categories under Media, Tools and Topics, 12 featured): platforms (Instagram, YouTube installed; TikTok, X, Pinterest, Reddit, Bluesky to add) and integrations (Google Calendar and Email included, Notion disabled; Gmail, Google Drive, Todoist, Obsidian to add), a few unverified
├─ mock/integrations.ts         what rules can act through (email, Google Calendar, boards, personal context, documents) and their actions, until the Plugins page lists the real ones
├─ mock/consumption.ts         a made-up consumption history for the tracker: about eighteen months of watching, saving, sharing and liking across 17 topics and six platforms, dated back from now from a fixed seed (quiet early on, busy over the last five months; Instagram's views only for its last ten days, as its export has); invented titles and channels
├─ mock/scrollSessions.ts       stand-in scroll sessions and their digests, as history records: mixed from the stand-in results and dated back from now, the digests made up
├─ mock/workspace.ts           the design's sample projects (one archived) and chats, a new device's starting point in the playground
├─ mock/projectTemplates.ts    the Projects page's templates (trip, cooking, learning): each its setup heading and question (whose answer names the project), a line about the project and instructions to start from
├─ mock/feedResults.ts          stand-in results, one of each kind of card (public posts by organisations, a site's own examples), and stand-ins from outside the person's saves (the Blender Foundation's open films)
├─ components/brand/Logo.tsx    the logo, copied from ask.svg (paths and gradients unchanged)
├─ components/embed/             media embed cards (selffeedcard.svg): the site's own player in a card, with its mark, the title and thumbs up/down
│  ├─ platforms.ts              the one place links to media are read: site, card shape (landscape, portrait, post, audio, article) and player URL (and its autoplaying one, where the site has it) for YouTube (and Shorts), Vimeo, TikTok, Instagram, X, Bluesky, Threads, Spotify, Apple Podcasts, SoundCloud
│  ├─ MediaEmbedCard.tsx        the card: player (lazy, over its poster; `holdPlayer` shows the poster alone; `autoplay` starts it as it loads), "open" in the in-app browser, rating; articles show their picture and opening lines instead
│  ├─ useEmbedHeight.ts         posts that size themselves (X, Bluesky, Instagram, Threads) report their height; a Bluesky handle is looked up for its DID
│  └─ platformMarks.tsx         each site's mark in its colour (Simple Icons paths, CC0)
├─ components/carousel/          the media carousel (selffeedcarousell.svg)
│  ├─ MediaCarousel.tsx         results as a wheel of thumbnails, cut off at the right edge with the glow's centre past it: scrolls (wheel, touch, mouse drag, arrow keys: the browser's own scrolling, snapped to each item, `--sd-carousel-step` of scrolling per item) and always settles on one, reported once it rests (not while dragging past) (and its position on every frame, `onPosition`, for what moves with it); click another to bring it in, the one in focus to open it. Given children, it fills its box and they sit beside it inside the same scrolling. `end` adds an empty stop past the last item; `handleRef.bounceTo(i)` glides back to an item with an overshoot. When the list changes it stays on the same item, and new ones fade in. `resting` eases it out of focus until the pointer or keyboard is on it; `narrow` gives a narrower rail, for a page with no player beside it
│  ├─ layout.ts                 where each thumbnail sits, how faded and how blurred, by its distance from the focus (measured from the design), and the spacing that keeps a gap between neighbours of any shape
│  ├─ CarouselThumb.tsx         a thumbnail labelled with its site's mark, a video's length and watched bar, or a short video's views; the title on a plain card when there's no picture; a skeleton while the picture loads, which fades in (`SkeletonThumb` for cards still to come)
│  ├─ useSnapScroll.ts          the same scrolling for any list drawn from the scroll position: snapped one step per item, the item in focus as it passes and the one it rests on, steering, dragging, the keys, staying on the same item when the list changes (the session wheel uses it)
│  └─ useDragToScroll.ts        dragging with the mouse, as touch can; says while a drag is under way, so nothing it passes counts as at rest
├─ components/search/            the search dialog (SearchDialog: field, kinds as tabs on a sliding chip, rows by heading, "…" and ↵ on the highlighted row, the keys at its foot) and Highlighted (where what's typed matched, shown stronger)
├─ components/resize/            a side panel's draggable edge: ResizeHandle (a line fades in when pointed at; drag, double-click for the default, or arrow keys) and usePanelWidth (the width in design px, kept on this device). The sidebar and the chat's browser panel use them
├─ components/swap/              content that changes with a switch: BlurSwap (the old copy blurs out as the new one blurs in, in one grid cell: the New page's heading and recent sessions, the prompt box's placeholder) and Reveal (a picker that folds away, blurring, as the permission picker does for a scroll session)
├─ components/tracker/           the tracker (history.svg): "Your consumption history", every part a filter on the rest
│  ├─ TrackerScreen.tsx         the page: the serif title and the sources under it, the headline tiles, the filter chips, the heatmap's header (range, what's counted, the kinds of media, less/more), a day opened under it, the bar chart its heading picks (topics, channels, days of the week, times of day), where it comes from, advanced stats, records, and the options (bars or pies, colour bar charts by source, the entertainment notice). In the playground it is the sidebar's Tracker
│  ├─ Heatmap.tsx               a square per day, a column per week, weekdays down the side and months along the bottom; a tip on hover, click or Enter (arrows move) to open a day
│  ├─ SourcesIn.tsx             "From YouTube, Instagram, TikTok adding…": the sources the history is made of; one clicked filters by it
│  ├─ BarsChart.tsx             a column chart (topics, channels, weekdays, hours, months, a histogram): rising, fading and new marked, in one colour or stacked by platform or kind of source with a legend; click to filter where the page allows it
│  ├─ AdvancedStats.tsx         how it changed over its own period: each day with 7- and 30-day averages and the most so far (one axis; things or estimated time), the trend, big numbers, month by month, how busy days are, year by year
│  ├─ chartScale.ts             round axis steps, a box's width for charts drawn to it, hours as "312h"
│  ├─ Breakdown.tsx             a breakdown as one stacked bar or a pie, with a legend naming every part and its share; click a part to filter
│  ├─ Records.tsx               the records as cards; one on a day opens it
│  ├─ DayPanel.tsx              one day's list: time, where from, kind, what was done, topic; friends' posts as a count
│  └─ ChartTip.tsx              the charts' hover tip (rows for a split bar; hidden on scroll)
├─ components/history/           the session history (session.svg): past scroll sessions
│  ├─ SessionHistoryScreen.tsx  the History screen: the wheel at the left, the session's digest in the middle (SessionDigest, or what `digest` returns), and what was watched in it on the media carousel at the right edge, where the self-feed has it, on its own (no player beside it, so it scrolls only under the pointer, and it rests out of focus until the pointer or the keyboard is on it; clicking the item in focus opens its link). Turning the wheel crossfades to the next session's digest and carousel, from its first item. It asks for the digest of each session that comes into focus and for older sessions as the wheel nears the last one loaded (`useScrollHistory` answers both). The carousel is `narrow` here. In the playground it is the sidebar's History
│  ├─ SessionWheel.tsx          the sessions on a wheel: a line curving round a centre off to the left, a dot and the day ("Today", "Yesterday", "Nov 23") for each, along its spoke, and its pile beyond; the one in focus at the middle, its day and dot darker and the time it began just inside the circle, the others out of focus the further they are (dates, dots, piles and the line itself, drawn in layers that soften towards its ends; the piles also smaller and fainter). Scrolls like the media carousel and reports the session it rests on; click another to turn to it, the one in focus to reopen it. `pictures`: the session in focus shows its thumbnails ('focused', as drawn), or none do ('never'), or all ('always')
│  ├─ SessionDigest.tsx         what the agent took from a session: a heading saying what it was about (Petrona for FS Brabo); chips for when it began, how long it lasted ("~" when estimated, and on hover what from) and what was watched (a count and the sites' marks, "+1" for more); its sections ("Summary", "Deep Dive") whose words can cite a linked chat, something watched or personal context (in the icon colour) or end in a chip (a site's mark and a handle); and the session's linked chats at the foot, each a chip that opens it. Pointing at (or focusing) a citation of something watched moves the History page's carousel to it. The session's own facts show at once; while the digest loads its heading is a quiet "Session digest", and it says so if the digest isn't written yet or couldn't be loaded (with "Try again")
│  ├─ SessionStack.tsx          a session drawn as a pile of what was watched: a translucent card per item, shaped by its kind (wide videos, tall short videos, near-square posts), so how much and what kind show at a glance; or the items' own thumbnails: the cards fan out to where the thumbnails go and the pictures fade in over them, and back the other way; a thumbnail further down is more out of focus the more lie on it
│  ├─ stackLayout.ts            the pile's layout: grouped by kind, each kind fanned out; one card per item for small sessions, growing more slowly to at most 15 (stackCardCount); the turns come from the session's id, so a session always looks the same
│  ├─ sessionDates.ts           "Today", "Yesterday", "Nov 23" ("Nov 23, 2025" another year), the time ("9:15 PM"), both in full ("Nov 26, 2026, 9:40 PM") and how long ("48m", "1h 5m", "~48m")
│  └─ types.ts                  what the components take: a scroll session (when it began, how long it lasted and whether that's an estimate, what was watched, its linked chats), its digest (heading, sections whose words cite chats, items or personal context) and where a digest is (loading, not written yet, failed, ready)
├─ components/rules/             the Rules page (rules.svg)
│  ├─ RulesScreen.tsx           the page: "Rules and scheduled tasks" in the serif, the tabs ("Yours", "Templates"; arrow keys move between them) with `actions` at the right, and the tab's content, faded across when it changes. Its `PageTabs` and `PagePanel` are the Projects page's tabs too. In the playground it is the sidebar's Rules
│  ├─ RulesActions.tsx          the search button, icon buttons that open menus of choices (filter, sort: headed groups with a tick, on/off toggles) or do one thing (`buttons`), each naming itself in a tooltip, and the dark "New task ⌄" with its menu (or a plain dark button: "New project"), all from data
│  ├─ ExpandingSearch.tsx       a search button that widens into a search bar (magnifier, text, clear); Escape, the clear button or leaving it empty folds it back
│  ├─ RuleCard.tsx              a rule or task: title with its flag at the right, two lines of its prompt, "Active · Every Sunday at 10:00 AM" and its project
│  ├─ TemplateCard.tsx          a template: its glyph on a filled tile (nothing else filled), title, what it does, when it would run (a clock, or a bolt for an event)
│  ├─ RuleGrid.tsx              the cards two to a row (one when narrow), for rules and for templates, with a note when there are none
│  ├─ RuleDetail.tsx            a rule's own page: its name in the serif, "Run now" and its on/off switch, the line under it; History (its runs: when, what it did, a blue dot when new, "Failed", "Running", "Needs you" when it stopped to ask; older ones a page at a time) at the left; Instructions, Project, Repeats, Permissions and "Always allowed" (each action with a button to make it ask first again) at the right, under it when the page is narrow. A rule on hold for its YES shows "Before it starts" under the header: what it would send, its links as links, "Start it" and "Change it". Instructions, Repeats and Permissions open the editor at that field; the project is a button that opens its page. In the playground a rule card opens it
│  ├─ RunRequestDialog.tsx      "Allow this action?": what a run stopped to ask (the integration and action, what it would do), answered "Don't allow", "Allow once" or "Always allow" (added to Always allowed)
│  ├─ RuleTopBar.tsx            its top bar: "Rules / Weekly dose of inspiration ⌄", as the chat's; "Rules" goes back, the title opens a menu of the other rules; an optional slot at the right (a project's search and pin); clear of the sidebar's corner icons while it's hidden
│  ├─ RuleEditor.tsx            "Edit scheduled task" (or rule), or with `mode="create"` "New scheduled task" ("Set up in a chat instead" under the title, placeholders, Cancel / Create, which waits for a name and instructions; closed with anything in it, it asks "Discard this task?" first): name, instructions with the permission and (a task's) model under them, the auto mode note, when it runs, and Advanced settings folded away: General (what of the person's media it reads: their history, outside results, posts friends sent them; its project, chosen from a menu to move it, with a button to open it), Connectors and Notifications (placeholders until the Plugins page). "Save changes" waits for a change; a click outside closes it only while nothing has changed. Under the name and instructions a count shows from 80% of their limits (`RULE_LIMITS`: the backend's 120 and 2,000 characters), red with how many too many once over, and Create waits
│  ├─ TriggerField.tsx          when it runs, in the editor: the kind of trigger, then a frequency, day or date and time; how many times a week; which event; how long before a deadline; or a date. A custom schedule is kept, with a note, until a frequency is chosen. `offered` narrows the kinds and events on offer (the one a rule has always shows)
│  ├─ SelectField.tsx           a filled field that opens a menu of choices ("Schedule ⌄")
│  ├─ buttons.css               the page's and editor's buttons: dark ("Run now", "Save changes"), filled, plain, and danger (red words on a light red fill, "Discard")
│  ├─ glyphs.tsx                the toolbar's icons, the clock and bolt, the templates' glyphs by name, and the rule page's (run, failed, allowed, trash, project, permission modes, integrations by id)
│  └─ types.ts                  what the cards, the rule page and its history take
├─ components/plugins/           the Plugins page's parts
│  ├─ PluginsPage.tsx           the frame for the page and the pages it opens: "← Plugins" (or wherever it came from), the heading in the serif with an optional "…" menu at the right (Submissions, Public directory) or a header of its own (a plugin's page), a toolbar slot and the content, in the Rules page's column; each page fades in
│  ├─ PluginsToolbar.tsx        the bar on the page and each page it opens, all from data: the search filling the row (Escape or × clears it), the toggles (All, Social media, Integrations; arrow keys move between them), the filter (Verified, Community: ticked, the menu stays open) and the dark "Add ⌄" (Upload plugin, Add custom connector, then Add marketplace). Each part is optional: the catalog has only the search and Add
│  ├─ PluginSection.tsx         a block: its name and "Show all →" (only when there's more)
│  ├─ PluginShelf.tsx           a dynamic category ("Most used", "Trending", "New"): its first six plugins as cards, two to a row, and "Show all →" to its own page. Stashed: shown only in the playground until there are enough plugins
│  ├─ PluginCategories.tsx      the static categories ("Categories", "Show all →" and the grid), and `CategoryCatalog`, the page of every category under its group's heading. Stashed as well
│  ├─ CategoryGrid.tsx          categories four to a row (two, then one, as it narrows): each its icon and name, filling when pointed at, opening its own page
│  ├─ PluginRow.tsx             an installed plugin: logo, name and verified badge, "Included" / "Disabled", its type and maker, and "…" (Disable or Enable, Uninstall; ours can't be uninstalled); a disabled one is greyed. Pointed at, it fills; clicked, it opens the plugin's page
│  ├─ PluginCard.tsx            a plugin to add: logo, name and badge, what it does, its type and maker; pointed at, it fills and its "+" fades in; once added, a tick stays. Clicked, it opens the plugin's page
│  ├─ PluginHeader.tsx          the top of a plugin's page: its logo on a tile, its name (Figtree), its maker and what it does; "✓ Added" ("Disabled", or a dark "Add") and "…" (Disable or Enable, Uninstall)
│  ├─ PluginDetail.tsx          under it: Overview and, for an integration with actions, Permissions (underlined tabs; arrow keys move between them); social media has only the overview, under a hairline. Overview: what it does, Connection, the facts at the right (under it when narrow), related plugins under a hairline
│  ├─ PluginConnection.tsx      the connection card: its name, "✓ Connected" / "Needs attention" (with a line saying why) / "Connect", "…" (Reconnect, Disconnect) and a chevron that opens what it signs in with and can do; then a card for each step (an account signed in, an export brought in), done, needing you or not yet, each with its own button
│  ├─ PluginFacts.tsx           the side column: Developer ("Verified" or "Community", with what that means in a tooltip), Safety and access, Authorization, Category (each opens its page), Listed, More info (links that leave the app)
│  ├─ PluginPermissions.tsx     what the permissions mean, then the actions under the integration's own headings (each folds away and sets all of its actions at once, "Custom" when they differ); each action has its permission (Always allow, Needs approval, Restricted) and opens to say more. One that always asks is allowed outright only after two warnings (A-008, proposed), and keeps an orange mark
│  ├─ OverrideDialog.tsx        those two warnings: what running without asking means, then a box to tick before "Always allow" works
│  ├─ PluginList.tsx            rows one under another or cards two to a row (one when narrow), a hairline under each one's text, and an optional "Gmail, Notion and 3 more" line (`moreLine`)
│  ├─ PluginLogo.tsx            the backend's logo, else the app's own for the id (marks.tsx: the bundled icons and Simple Icons marks), else a glyph on a filled tile
│  ├─ PluginBadge.tsx           the verified badge, and the muted line of chips and parts ("Included · Integration")
│  ├─ UninstallDialog.tsx       "Uninstall Notion?": signed out and removed, and the rules that use it stop; "Uninstall" in red
│  └─ glyphs.tsx                the badge, "…", "+", the tick, the arrows, and the categories' icons by name (an unknown one shows a tag)
├─ components/projects/          the Projects page and a project's own page
│  ├─ ProjectsScreen.tsx        the page: "Projects" in the serif; the tabs ("Your projects", and "Archived" only while a project is archived; tab, search and sort start afresh each time the page is opened) with search, sort and the dark "New project" at their right; the templates (not on "Archived") under a line, each with its drawing, in the page's colour inside a hairline border, its faint shadow growing when pointed at; then `ProjectGrid`, two to a row (one when narrow)
│  ├─ ProjectCard.tsx           a project: its icon on a tile, its name and when it was last worked on; pinned, a dark pin. Pointed at, it fills a shade deeper, the icon's lids lift, and "…" (Pin or Unpin, Edit details, Archive, Delete in red) and the pin (turns it on or off) show. Archived, it has no pin and "…" offers Unarchive. Pinned or unpinned, it glides to its new place, and the pin fills in or empties as a fade
│  ├─ ProjectPage.tsx           a project's page under the top bar ("Projects / Learning ⌄", search and the pin): its name and description, edited where they stand; the prompt box; its Recents (chats and scroll sessions); at the right Instructions, Context, Memory and Rules and tasks: a row each, nothing under it, a small count beside the label ("5 files", "2 rules, 3 tasks"). The whole row opens it and fills when pointed at; its button ("Edit", "Add", "View") fills only when pointed at itself, and can do something else (Context's "Add" opens the ways to add)
│  ├─ ModeToggle.tsx            in a prompt box beside "+" (a project's, and the New page's): Chat or Scroll session (what sending starts); a pill as tall as the box's round buttons, whose chip slides across while the labels fade
│  ├─ DeleteProjectDialog.tsx   "Delete “Learning”?": its chats move to Recents, its rules and tasks keep running; "Delete" in red
│  ├─ EditProjectDialog.tsx     "Edit details": a project's name and description; Save waits for a name; closed with changes, it asks "Discard unsaved changes?" first
│  ├─ CreateProjectDialog.tsx   "Create a project" ("New project", or the sidebar's "+" by Projects): what you're working on (its name), what you're trying to achieve (its description), optional context files; "Create project" waits for a name. Closed with anything in it, it asks "Discard unsaved changes?" over itself first
│  ├─ ProjectSetup.tsx          a template's two screens, in place of the Projects page: the template's question ("Where are you going?", an ⓘ beside it), whose answer names the project; then "Add reference materials": Memory ("Only you", "View memory") and Context (a "+", a drop zone, the files picked), and Continue to the project's page
│  ├─ ContextFiles.tsx          picking files for a new project's context: a button or a drop zone (drag over it, or click), and the list of what's picked, each with a remove button; they're added to its context once it's made
│  ├─ InstructionsDialog.tsx    "Set project instructions": one big box; "Save instructions" waits for a change; closed with one, it asks "Discard unsaved changes?" first
│  ├─ ContextAddMenu.tsx        the ways to add context: Upload from device (Files…, Folder…), Add text content, Link local folder
│  ├─ AddTextDialog.tsx         "Add text content": a title and the text, kept in the context like a file
│  ├─ ContextDialog.tsx         "Context": a table (Name with its tag, Size, Details) a folder at a time, with a path back up; a folder opens into its items, a kept text opens to be read. The magnifier finds by name anywhere in it; "Select" ticks items to remove (asked first, over it); "Add" opens the ways to add, into the folder shown. At its foot, a bar and "5 files · 2% of project capacity used"
│  ├─ MemoryDialog.tsx          "Memory": the personal context's lines about the project, under the same sections and edited the same way (ContextLinesView); then "Use account memory" and its switch, and a link to the Context page
│  ├─ ScheduledDialog.tsx       "Rules and tasks": the project's rules and tasks (a clock or a bolt, its name, when it runs, Active in green, Paused or On hold in orange); a row opens its page; "New" starts one
│  ├─ ProjectDialogs.css        those dialogs' rows, table, breadcrumb, meter and status pills
│  ├─ fields.css                a question over its soft filled answer box, as on the setup screens and in the dialog
│  ├─ glyphs.tsx                the pin (its fill fades, glyphs.css), the modes, the side column's icons, the templates' drawings, and the setup screens' plus, ⓘ, lock, file, remove and pages drawing
│  └─ types.ts                  what the cards, templates, Recents, side column and the project dialogs take
├─ components/sessions/          "Recent sessions" on the ask screen
│  ├─ SessionCard.tsx           reusable card: any picture with an inner shadow, white label with title and date
│  ├─ RecentSessions.tsx        heading, "View all", a card per session from data
│  ├─ DeleteSessionDialog.tsx   "Delete “…”?" for a chat (its messages go) or a scroll session (what was watched stays in History); "Delete" in red
│  ├─ types.ts                  session data and flags ('board' = vision board, 'calendar', 'scroll' = scroll session)
│  ├─ sessionFlags.tsx          each flag's illustration and screen-reader label
│  └─ illustrations/            vision board (bitmap from ask.svg), calendar (vectors from ask.svg), scroll session (film strip, bitmap from scroll_session_diagram.svg)
├─ components/switch/Switch.tsx  a small on/off switch with its label (role "switch"), as under the self-feed's query bar; or named by something else (`labelledBy`), and sized with its CSS variables
├─ components/checkbox/Checkbox.tsx  a checkbox with its label: a small rounded box that fills with ink, over a real checkbox
├─ components/dialog/Dialog.tsx  a dialog in the middle of the dimmed window, both ways: fades in as it grows from its middle (96% to full size) and shrinks back the same way; Tab stays inside, Escape closes it (after a menu open in it, and only the newest of several), focus goes back to what opened it. `blurBehind` blurs what's under it (a question over another dialog); without `closeIcon` it has no close button; `actions` puts buttons in its head ("Select", "Add"); `head` replaces its title (the search's field); `placement: 'top'` keeps it a fixed way down the window, so it doesn't move as its contents change
├─ components/dialog/RenameDialog.tsx  one name to change (a chat's, a scroll session's): the field starts selected; Save waits for a name
├─ components/dialog/DiscardDialog.tsx  "Discard unsaved changes?" over a dialog closing with changes: "Keep editing" (focused) or "Discard" in red
├─ components/menu/             dropdown menus: Popover (placement, outside click, keys), Menu items (`danger` for red ones: "Delete", "Uninstall"; a muted `shortcut`), flyout submenus (with an icon if wanted)
├─ components/account/          the account menu from the sidebar's account row (AccountMenu: Settings, Keyboard shortcuts, Usage, Your data, Language, Learn more, Upgrade plan, Connect your AI agent, Get apps and extensions, Log out), and the line glyphs it and Settings use, each with one small move on hover
├─ components/settings/         Settings (SettingsDialog): the sections under a search on the left, the chosen one on the right, every row drawn from settings/sections.ts; Mod+, opens it, Mod+/ at its shortcuts. The first part of the app on the design system (A-013 F67): only its tokens and pieces, sizes as they show
├─ components/boards/           the Boards page's cards and an open board (board.svg)
│  ├─ BoardCanvas.tsx           the canvas: pan and zoom, the tools, selecting, moving, resizing, turning, making shapes, text and frames, ties, groups, layers, labels, copy and paste, the context menu, the zoom menu (snapping, minimap) and the top bar that hides
│  ├─ BoardToolbar.tsx          the tools down the left; a tool with variants (shapes, select) opens them when held, clicked again or right-clicked
│  ├─ tools.tsx                 the tools, their variants and keys, as data
│  ├─ BoardElementView.tsx      how each element looks, at board scale: media cards (play on the board, play larger, open), text, shapes, frames, paths, scribbles, collections (a fanned stack, or an open sheet)
│  ├─ BoardLinks.tsx            the ties: S-curves between elements, arrows, labels, and a bundle's count
│  ├─ BoardStyleBar.tsx         the bar over a selection: fill, border or line (colour and width), serif or sans, text colour; select everything tied, tidy up
│  ├─ useDrawTools.tsx          the pen, scribble and editing a path's points: pointer and keys, what's drawn while drawing, and the colour and thickness bar beside the tool
│  ├─ useComments.tsx           comments: pins at screen scale (click to open, drag to move), the comment tool, and a pin's thread (reply, delete)
│  ├─ BoardColour.tsx           choosing a colour: the palette, the person's own colours, and "+" for any colour (drag, hex, red/green/blue, or picked off the screen)
│  ├─ BoardOverlay.tsx          at screen scale: selection and handles, hover, marquee, snapping guides, the link tool's dots, a tie being drawn
│  ├─ BoardCard.tsx             a board on the Boards page, with a live preview drawn by the same views; `BoardPicture`, that preview on the board's dotted ground, as wide as its box, is also each of the New page's recent-board cards (A-013 F44)
│  ├─ BoardPage.tsx             an open board and its side panel (the in-app browser, with tabs), which slides in from the right and stays loaded while closed
│  ├─ BoardPrompt.tsx           the prompt at the bottom (the chat's model and Auto pickers) and a line on what it's doing
│  ├─ useBoardAgent.ts          the prompt's way through: the router, then the agent it picked (search, ask or change), with the board's reading for the last two
│  ├─ BoardAgentPanel.tsx       over the prompt: an answer, with chips for what it's about (hover rings it on the board, click goes to it), or a proposal's steps with Accept and Dismiss
│  ├─ BoardResults.tsx          what a search found: the carousel hanging from the top, or a strip above the prompt; pulling the carousel down, double-clicking it or the expand button opens all of them on a sheet over the board (Esc folds it back; it fades while something is dragged from it, so the board takes the drop). Pick, drag or add (several as a collection); what's already on the board has a small green check
│  ├─ BoardCarousel.tsx         the self-scroll's carousel turned to hang from the top (carousel/layout.ts laid sideways): the focus in the middle, the rest curving up and away. Its scrolling is the browser's own, sideways and free (no CSS snapping), so trackpad swipes and their momentum run smoothly; an up-and-down wheel is moved sideways by hand (each gesture keeps to one way); once everything stops it glides to rest on the nearest item, leaning on in the way it was going; the mouse can drag the space between; arrow keys. Click another to bring it in, the one in focus to pick it
│  ├─ BoardSheet.tsx            the sheet's results in rows that each fill its width (every item in a row the same height, true to its shape; the last row may stop short), and the slider that sets how tall the rows aim to be (remembered)
│  ├─ BoardFind.tsx             find on the board (⌘F): words, filters by kind and source, stepping through, select all
│  └─ glyphs.tsx                the tools' and toolbar's icons
├─ components/context/          the Context page (designed from the Projects and Rules pages) and what a project's Memory tab shares with it
│  ├─ ContextPage.tsx           the page: "Context" in the serif, tabs (Context, Never mention, History) with a filter (everything, general, one project), "As agents see it" and "History and backups" at the right. Leaving it marks what's new as seen. In the playground it is the sidebar's Context, with a blue dot when chats changed it since the last visit
│  ├─ ContextLinesView.tsx      the fixed sections, each a heading (that can't be changed) and what goes there over its lines; a line's "…" confirms an inferred line, moves it to a project, shows why it's there (the chats and sessions it came from) or deletes it. Deleting asks first, offers "Don't bring this back", and leaves a note with Undo; lines deleted by typing get the same note
│  ├─ ContextPanels.tsx         what chats suggest changing in the person's own lines (Accept, Dismiss), Never mention, and History (who changed what, and when; a removed line can be put back)
│  ├─ ContextDialogs.tsx        "As agents see it" (the document a chat reads, to copy) and the history and backup settings, with the backups to restore
│  ├─ DeleteLineDialog.tsx      "Delete this line?", with "Don't bring this back" and the words to never mention
│  ├─ InlineMarkdown.tsx        a line's bold, italics, code and links, outside the editor; built as elements, never HTML
│  └─ editor/                   the editors, on ProseMirror: Markdown that formats as it's typed
│     ├─ ContextLineEditor.tsx  a section's lines, one per row, each knowing its line, so what changed is exact; kept when typing pauses or the editor loses focus; a row's labels and "…" sit beside its text, not in it
│     ├─ MarkdownEditor.tsx     User input: free Markdown (headings, lists, quotes, code), kept as Markdown
│     ├─ lineDiff.ts            an editor's rows against the lines it was given, as the person's changes (adds, edits, removals, the fewest moves)
│     └─ markdown.ts            the schemas, Markdown in and out, and the rules that format as it's typed
├─ components/toast/Toast.tsx   notes at the bottom right ("“Spanish” created", "Instructions saved", "“Reading list” added to context", "Project archived", "Notion uninstalled"): a white card with a green tick and a ×, rising in and fading out; each goes after five seconds, not while pointed at. `useToasts()` shows one (with an optional button, such as Undo); `ToastStack` draws them
├─ components/tooltip/          small tooltip above or below a button, HintButton (a button with one), and the shared open/close timing
├─ components/icons/            animated icons, one per file
│  ├─ IconFrame.tsx             shared <svg> shell and helpers
│  └─ PanelGlyph.tsx            the sidebar toggle from the design; mirrored, the browser panel's toggle
└─ components/sidebar/
   ├─ Sidebar.tsx               the frame: fixed top bar, scrolling middle, fixed account bar; hairlines appear on scroll
   ├─ SidebarFrame.tsx          the sidebar beside the page: hides (the page takes its room), toggle/back/forward stay in the corner, pointing at the left edge or those icons floats it back over the page; its right edge is dragged to widen it (`width`, `handle`)
   ├─ SidebarTopBar.tsx         hide/show sidebar, back, forward (icons from the design file); SidebarTopBarSpace keeps its room in the sidebar
   ├─ SidebarAccount.tsx        avatar, name, plan and chevron; opens account settings
   ├─ SidebarLabel.tsx          a row's label: fades out at the right only when it doesn't fit
   ├─ types.ts                  the data the sidebar is drawn from: nav items (with an optional "updated" dot), projects, chats, chat flags
   ├─ chatFlags.ts              icon and wording for each chat flag (scroll session, rule, board); a scroll session's feed icon comes from its kind
   ├─ row.css                   shared row styling: hover/selected fades, label fade, trailing slot
   ├─ useRowEngagement.ts       hover + keyboard-focus state for a row: "+" and "…" show while it's hovered or reached from the keyboard, not just because it's selected
   ├─ SidebarButton.tsx         top-section row: icon, label, optional "+" or shortcut hint, and a blue dot when something's new
   ├─ SidebarSection.tsx        small heading ("Pinned", "Recents") with a chevron; collapses what's under it; optional hover button (filter)
   ├─ SidebarCollapse.tsx       the smooth open/close box shared by sections and projects (its variants also open in a pinned project, and close it up when unpinned)
   ├─ SidebarProject.tsx        one project from data: its row, then its chats, which collapse smoothly
   ├─ SidebarProjectList.tsx    the pinned projects, dragged by their rows into the person's order (the others slide out of the way; Alt+↑/↓ from the keyboard); `onReorder` gets the new order
   ├─ SidebarProjectItem.tsx    the project's own row: icon (a chevron toggle on hover), name, "…" on hover
   ├─ SidebarSubList.tsx        indented list under a project, with the guide line and "View all"
   ├─ SidebarChatList.tsx       flat list of chats from data (Recents)
   ├─ SidebarChatItem.tsx       a chat: flag icons at the right, "…" on hover, card with title and date
   ├─ SidebarViewAll.tsx        the muted "View all" row, only past 10 chats (`SIDEBAR_LIST_LIMIT`)
   ├─ SidebarEmpty.tsx          a muted line where a list is empty ("No pinned projects", "No chats yet")
   └─ SidebarTooltip.tsx        that card, rendered beside the sidebar (`data-sd-sidebar`)
```

## Backend

`src/backend.ts` makes every store the app reads from and keeps to: each from the backend when its URL is set (in `app/.env.local`, say), else on this device, starting from the design's stand-ins. Nothing else in the app knows which.

| Variable | Store | Without it |
| --- | --- | --- |
| `VITE_WORKSPACE_URL` (`VITE_WORKSPACE_LIVE=1` for events) | projects, chats, a project's context | localStorage |
| `VITE_CONTEXT_URL` (`VITE_CONTEXT_LIVE=1`) | the personal context, with its history and backups (and so every project's memory) | localStorage |
| `VITE_CONTEXT_FILES_URL` (defaults to the workspace's) | context files, kept whole | IndexedDB |
| `VITE_MESSAGES_URL` (defaults to the workspace's) | each chat's turns | localStorage |
| `VITE_RULES_URL` (`VITE_RULES_LIVE=1`) | rules and scheduled tasks, a project's among them | localStorage |
| `VITE_HISTORY_URL` (`VITE_HISTORY_LIVE=1`) | scroll sessions and digests | memory |
| `VITE_TRACKER_URL` | the tracker's counts (`history_stats`, `history_day`, `history_trends`) | counted on this device over a made-up history |
| `VITE_PLUGINS_URL` (`VITE_PLUGINS_LIVE=1`) | plugins, and the imports of a source's export (`{url}/imports`) | memory; a stand-in import job |
| `VITE_SEARCH_URL` | the search (⌘K) looking in chats' and records' text | on this device, loading chats' turns as it opens |
| `VITE_BOARDS_URL` | what is on each board, saved whole (its name and project are the workspace's) | this device only |
| `VITE_FEED_SEARCH_URL` | self-feed searches (and searches from a board's prompt) | a mock |
| `VITE_BOARD_ROUTER_URL` | which agent takes a board's prompt | a few rules |
| `VITE_SETTINGS_URL` | whether web search is allowed, and the yes of the "Allow web search" card under an answer (search-loop A-062) | no card |
| `VITE_BOARD_ASK_URL`, `VITE_BOARD_CHANGE_URL` | answers to questions about a board, and proposed changes to it | stand-ins that follow a few rules |
| `VITE_CHAT_URL`, `VITE_FEEDBACK_URL`, `VITE_SUGGESTION_FEEDBACK_URL` | answers and ratings | mocks |

What the real backend (`experiments/search-loop`) serves for each store, whether it works, and what each side still has to change is in `../docs/12-app-backend.md`, page by page. A refusal comes back as `{"error": "<words>"}`; every HTTP store shows those words (`src/http.ts`). `e2e/backend/` runs the built app against that backend with its fake model, with no keys.

`npm run dev:api` starts the playground with `.env.api`, which points the projects section (workspace, context files, chat turns, rules), the personal context and the search at `/api`. `dev/api.ts` answers there, a Vite plugin for `vite` and `vite preview` only (never in the build): it runs the app's own local stores on the server, kept in `app/.dev-data/` (ignored by git), so the HTTP stores can be tried end to end before the real backend exists. It is not the backend: no sign-in, one person, stand-in data. The endpoints each store expects are under its heading below.

## Chat backend

The playground answers every prompt with a hard-coded response through a mock transport. To use a real backend, set `VITE_CHAT_URL` (for example in `app/.env.local`) to an endpoint that takes a `ChatRequest` (`{chatId, prompt, options}`; no earlier turns, since the backend keeps each chat's own thread, and at most 8,000 characters of prompt) as a JSON POST and streams `ResponseEvent`s back, as Server-Sent Events or one JSON object per line (`src/chat/protocol.ts`). A refusal before the stream starts is `{"error": "…"}` with a 4xx or 5xx status, and the chat shows its words:

```
{"type":"chat","chatId":"c_123","title":"Pasta recipes"}
{"type":"status","id":"run","label":"Thinking"}
{"type":"text","text":"You've recently watched"}
{"type":"cite","citations":[{"sources":[{"kind":"link","url":"https://…"}]}]}
{"type":"paragraph"}
{"type":"media","id":"m1","media":{"kind":"article","url":"https://…","title":"Lemony Roasted Mushroom Pasta","image":"https://…","creator":{"name":"…"},"date":"Updated April 9, 2025","siteName":"NYT Cooking"}}
{"type":"status","id":"cal","label":"Checking your calendar","integration":"google-calendar"}
{"type":"status","id":"cal","label":"Checking your calendar","done":true}
{"type":"status","id":"run","label":"Finished","done":true,"seconds":6}
{"type":"done"}
```

A `status` event adds a status line, or updates the one with the same `id` (send it again with `done: true` when the step ends; `seconds` is optional, the app counts it otherwise). A paragraph's text may hold single line breaks, which are kept. A media card from outside the person's history carries `"outside": true` (the backend's older `"siteName": "Not from your history"` is read the same way). Its `integration` names the app the step used (`integrations.ts`); the answer's footer counts them. A `media` event shows a link as a card (`kind` is `article`, `video` or `reel`); for YouTube and Instagram links the app finds the player itself, or the backend can send `embedUrl`. Text after a status line or a card starts a new paragraph.

### Feedback on answers

The backend can send `{"type":"response","id":"r_456"}` to name the answer it is streaming. Rating it in the footer (good, bad, or taking it back) shows at once and posts a `FeedbackRequest` to `VITE_FEEDBACK_URL`; if that fails, the rating goes back to what it was. Without the variable the playground logs the request instead.

```
{"chatId":"c_123","responseId":"r_456","rating":"good","prompt":"…","response":"…"}
```

`rating` is `"good"`, `"bad"` or `null` (taken back). `prompt` and `response` are the texts, so the endpoint can record feedback without looking the answer up.

### Feedback on self-feed results

The thumbs on a media embed card work the same way: the rating shows at once and a `SuggestionFeedbackEvent` is posted as JSON to `VITE_SUGGESTION_FEEDBACK_URL` (any 2xx counts as received); if that fails, the rating goes back. Without the variable the playground logs it.

```
{"itemId":"r1","url":"https://www.youtube.com/watch?v=…","query":"things that might inspire my next project","feedback":"good","at":"2026-11-30T…Z"}
```

`feedback` is `"good"`, `"bad"` or `null` (taken back).

### Self-feed results

A self-feed search is posted as JSON to `VITE_FEED_SEARCH_URL`, which answers with the results to show, in order: links, bare or with what's already known about them. Only `url` is needed. `model` and `effort` are the model picked under the prompt box (either may be absent, for the backend's default; the search-loop backend doesn't read them for a search yet).

```
POST {"query":"things that might inspire my next project","options":{"includeOutside":false,"model":"haiku-5.5","effort":"low"}}
200  {"total":1307,"items":[
       "https://www.youtube.com/watch?v=…",
       {"url":"https://www.tiktok.com/@…/video/…","title":"…","views":35200},
       {"url":"https://vimeo.com/…","title":"…","image":"https://…","duration":444,"progress":0.2}
     ]}
```

`duration` is seconds or `"7:24"`, `views` a count or `"35.2K"`, `progress` 0 to 1; `id`, `title`, `image`, `excerpt`, `source`, `date` and `atUri` are optional too (`selffeed/results.ts`, `FeedResultInput`). Entries that aren't web addresses are left out, the same link twice is shown once, and anything missing is filled in: an id from the link, a stand-in title ("YouTube video", an article's site and page), then the real title, picture and length from the site's oEmbed where it offers one. The list goes straight into the carousel, so whatever produces it (the query API's `search`, an agent, a pasted list) only needs links. Without the variable the playground's mock finds the stand-in results. The components page has "From a list of links", where any list (one link to a line, or this JSON) can be shown or added to the end of what's shown.

Past the last result the viewer offers suggestions from outside the person's watches and saves. Saying yes asks the same endpoint for more, with `includeOutside` on and the links already shown, so the answer need only hold what's new; it's added to the end:

```
POST {"query":"…","options":{"includeOutside":true},"exclude":["https://www.youtube.com/watch?v=…", …]}
```

This format is the app's draft, like the chat's: it should follow the query API (`docs/05-processor.md`) once that is built.

#### Kept scroll sessions

A search in a scroll session also names the session (its workspace record's id, `scroll_…`) and the search (`q_…`, made by the app). A backend that keeps sessions (search-loop A-030) answers with the search's id, whether there's a further page, its words when nothing (more) came, and the thumbs already given:

```
POST {"query":"…","options":{…},"sessionId":"scroll_…","searchId":"q_…"}
200  {"searchId":"q_…","total":24,"items":[{"id":"…","url":"…","title":"…","source":"@creator","feedback":"good"}, …],"more":true,"message":"…"}
POST {"query":"…","options":{…},"sessionId":"scroll_…","searchId":"q_…","more":true}     the next page of that search
GET  {url}?sessionId=scroll_…   200 {"sessionId":"…","searches":[{"id":"q_…","query":"…","options":{"includeOutside":false},"at":"…","items":[…],"total":24,"more":true}, …],
                                     "running":[{"searchId":"q_…","query":"…","at":"…","state":"running","steps":["…"]}]}
                                404  nothing kept
```

- **Opening a session** reads it with the `GET` (`selffeed/search.ts` › `createHttpFeedSessionLoader`) and shows its latest search as it was left, joined with the searches just before it that had the same words, with its thumbs, and the searches before those above it. A session opened again in the same visit is shown from memory. Nothing kept (or no backend): its search runs again.
- **A search still running** there is drawn as under way, counting from its `at`, with its latest step line in the bar and in the middle of the page. The `GET` is read every 1.2 s until it's done; a search started here gets its result from its own request.
- **Further pages**: scrolling past the last item shows a loading card there and asks for the next page with `more`, while the backend says there is one and a page brings something new; the new items take the card's place. Two failures in a row stop it. The count reads "24+ results" meanwhile, since `total` is the links sent, not every match.
- **Earlier searches**: a new search with different words keeps the previous one above it, past a break (`carousel/slots.ts`); the `GET`'s earlier searches show the same way on opening. The item in focus is kept per session in this browser (`selffeed/places.ts`).
- **The end offer** ("look beyond your watches and saves") waits until there are no more pages. Saying yes is a new search in the session, with `exclude`.
- **A refusal** shows the server's words in place of the results (e.g. 413 "That session holds no more searches.").
- **The creator** (`source`) shows after a video's title, in muted ink, unless the title already names it.

`useFeedSearch` aborts the request of a search a newer one replaced, so the browser stops waiting; the server still finishes it (docs/12 › C-B1).

### Adding a kind of media

A new site is one matcher in `components/embed/platforms.ts` (its link shapes, card shape and player), its id and name in `PlatformId` and `PLATFORM_NAMES`, and optionally its mark (`platformMarks.tsx`) and oEmbed address (`selffeed/enrich.ts`). Everything after that follows from the card shape it gets: the carousel's thumbnail outline and spacing, the viewer's size for it, its stand-in title. A link no matcher knows is an article card, so nothing breaks before it's added.

A new card shape is a new `EmbedShape`; the compiler then lists each place that needs a word about it (`THUMB_SHAPES` in `CarouselThumb.tsx`, `UNTITLED` in `results.ts`), and `FeedViewer.css` sizes it in the viewer.

### Autoplay

The switch beside "Include results…" (kept in this browser) starts videos, songs and episodes as they come to rest in focus. Sites that have an autoplay option get it (YouTube, Vimeo, TikTok, SoundCloud: `autoplay` on the player in `platforms.ts`); Spotify, Apple Podcasts and the social posts have none and wait for a click. Browsers may hold back sound until the person has clicked or typed on the page (searching counts); the desktop app can lift that. Turning it on or off doesn't reload a player already showing.

### Projects and chats

The sidebar's projects and chats come from a `WorkspaceStore` (`workspace/`). Without `VITE_WORKSPACE_URL` they're kept in this browser (the playground starts from the design's sample ones); with it, on the backend:

```
GET  {url}           200 {"projects":[{"id":"…","name":"Work","description":"","instructions":"","parentId":null,"pinned":true,"archivedAt":null,"useAccountMemory":true,"createdAt":"…","updatedAt":"…"}],
                          "chats":[{"id":"…","title":"…","projectId":"…","createdAt":"…","updatedAt":"…","flags":["rule"]},
                                   {"id":"…","title":"pasta in under 20 minutes","kind":"scroll","projectId":"…",…}],
                          "context":[{"id":"…","projectId":"…","parentId":null,"kind":"file","name":"plan.md","size":1830,"mime":"text/markdown","text":"…","createdAt":"…"}]}
POST {url}/changes   {"type":"chat.move","id":"…","projectId":"…","changeId":"change_…","at":"2026-12-01T…Z"}
                     2xx, with the snapshot after it or nothing; 4xx {"error":"…"} if it can't be made
GET  {url}/events    optional (live: true): the snapshot again, as server-sent events, when it changes elsewhere
```

The changes are `project.create` (with an optional description and instructions, as a template gives), `project.rename`, `project.describe`, `project.instruct`, `project.pin` (a newly pinned project goes last among the pinned), `project.reorder` (`ids`, in the person's order: they take the places they held; the sidebar's pinned projects are dragged into it), `project.archive` (`archived: true` sets the project's `archivedAt`; `false` clears it), `project.accountMemory` (`on`: whether it shares memory with chats outside projects), `project.move` (into another project, as a sub-project), `project.delete` (its chats move up, or go with it), `chat.create` (`kind: "scroll"` for a scroll session), `chat.rename`, `chat.move`, `chat.delete`, `context.add` (items, each a `file`, `text` or `folder`, with its `parentId` folder) and `context.remove` (`ids`; a folder goes with what's in it); `changes.ts` says what each does, and a backend should do the same. Ids are made by the app, so a change shows at once and can be sent again safely (`changeId`). Chat flags (rule, board) come from the store and no change sets them. A project's memory is the personal context's lines about it (below), not part of the workspace. The workspace keeps a file's name, size and type, and the text of text files up to 200 kB; the file itself is kept by a `ContextFileStore` (`workspace/files.ts`), in IndexedDB on this device or on the backend (below). The desktop app's own database can answer the same interfaces (`load`, `apply`, `subscribe`; or just `getItem` and `setItem`, `storage.ts`) when it comes.

Against a backend (`docs/12-app-backend.md` › Workspace): a `context.add` over 1 MB is sent as several changes in order, under the backend's 1.2 MB cap on one change (`inParts`); a file is sent only once its item has been kept (`settled()` answers with the snapshot the store confirmed); and a chat's messages wait (up to 3 s) for the workspace's changes made before them, so the backend knows the chat and its project when its first message comes (`afterReady`). A refused change is taken back and its words shown in a toast.

A scroll session started from a project's page is listed with its chats (A-005: projects group chats and self-scrolls): its title is what was searched for, and what was watched is kept in the history under the same id. A project's instructions are what every chat started in it is told first; its context is the personal context (always attached) and the files and texts the person adds, and its memory is the personal context's lines about it; its chats also read the general lines unless "Use account memory" is turned off.

The New page and a project's page both have a Chat · Scroll session toggle in the prompt box, beside "+". Switching it crossfades, with a blur, what depends on it: the heading and the recent sessions on the New page, the prompt box's placeholder on both; the permission picker folds away for a scroll session, while the model picker stays, since a model runs the session too. Sending in Scroll session mode makes a scroll session (in the picked project, if any) and opens its search. In the sidebar, a scroll session's row carries a feed icon. Pinned projects can be dragged into the person's own order (kept with the projects: `project.reorder`), and the sidebar's right edge, like the browser panel's left edge, can be dragged to widen it (a width is a preference of this device, kept in localStorage).

On the Projects page, pinned projects come first, then the rest, each in the chosen order; a project's "last updated" is its newest chat's, if that's later than its own change. Sending from a project's page makes a chat (or a scroll session) in it and opens it; it shows under the project in the sidebar if the project is pinned, and in Recents if not.

With `VITE_WORKSPACE_URL` set, a project's files and its chats' turns go to the same backend (or to `VITE_CONTEXT_FILES_URL` and `VITE_MESSAGES_URL`, if set):

```
PUT    {url}/context/{itemId}/file       the file as the body, its type as Content-Type (may arrive before the context.add that names it)
GET    {url}/context/{itemId}/file       the file; 404 if none is kept
DELETE {url}/context/{itemId}/file       after a context.remove (the app works out which files were inside a removed folder)
GET    {url}/chats/{chatId}/turns        200 {"turns":[{"id":"turn_…","prompt":"…","blocks":[…],"status":"done","responseId":"…","feedback":"good","at":"…"}],
                                          "running":[{"prompt":"…","at":"…","state":"running" | "waiting","steps":["…"]}]}; 404 for none
PUT    {url}/chats/{chatId}/turns/{id}   one finished turn (done, stopped or error); the same id again replaces it (a new rating)
DELETE {url}/chats/{chatId}/turns        a deleted chat's turns
```

A turn's `blocks` are the answer as the chat shows it (paragraphs, status lines, media: `components/chat/types.ts`). A new chat's id is made by the app and sent as the `chatId` of its first `ChatRequest`, so the chat, its turns and its record share one id. Sending from the New page in Chat mode makes a chat record (in the picked project, if any), as sending from a project's page does; opening a chat from the sidebar or a project loads its turns. `running` (optional) lists turns the backend is still answering: a chat reopened meanwhile draws them from their step lines and reads the turns again every 2.5 seconds until they're kept. After a turn stopped or failed here, the chat is read again the same way, for up to five minutes, since the backend's finished answer takes that turn's place.

This format is a draft too: projects and sessions are among the contract changes still to be made (`docs/11-app-mvp.md`), and these shapes should follow `docs/03-data-contract.md` once they're in it.

### Boards

Whiteboards to lay out what inspires the person and tie it together (A-010, still **Proposed**; `docs/03-data-contract.md` › Boards gains what's below once it's accepted). The sidebar's **Boards** lists them with a live preview of each, filtered (all, not in a project, one project's), searched (names and the words on them) and sorted (last edited, created, name); "New board" starts an empty one. A board's name and project are kept with the chats (a `chat` of kind `board`, id `brd_…`), so it shows in Recents and in its project like a chat; what's on it is kept by the board store under the same id.

An open board fills the window. Tools down the left: select (V), hand (H), link (L), frame (F), shapes (R rectangle, O ellipse, triangle, diamond, ⇧L line, ⇧A arrow), text (T), pen (P), edit points (A, under select) and scribble (D) and comment (C). The pen clicks corners and drags curves (Alt: a corner coming in; Shift: straight across, up or down, or at 45° from the last point, and the same for a handle); clicking the first point closes the path, and Enter, Escape or clicking the last point again ends it open. A path's points are edited with the node tool, a double-click or Enter: drag a point (or several, with Shift) or a handle (its partner turns with it; Alt breaks them), click the line to add a point, double-click a point to make it a corner or smooth, Delete to take points out. Scribble draws freehand, smoothed or as drawn, with a pen's pressure if it has one. The pen's and scribble's colour and thickness are set in a bar beside the tool and remembered on this device (`sd.boards.ink.v1`); paths and scribbles keep their points as fractions of their box, so resizing scales them, and only their line (and a closed path's fill) can be clicked. Shift keeps proportions (and lines at 45°), Alt draws from the centre; a frame takes in what it's drawn round, and what's moved into or out of one goes with it. Double-click edits text, enters a group, renames a frame or a tie's label, or plays a video larger. The link tool ties two things with an S-curve that leaves each square to the side facing the other; a tie has no direction until an arrow is added (its small bar steps through one way, the other way, both, none; or right-click), and can be labelled. ⌘G groups, ⇧⌘G ungroups, ⌘] / ⌘[ (with ⌥: to front, to back) layer, ⌘D duplicates, ⌘C / ⌘X / ⌘V copy and paste (a link pasted or dropped becomes a media card, text a text box), arrows nudge, ⌘Z / ⇧⌘Z undo and redo. ⌘' turns snapping to other elements on or off (also in the zoom menu, with the minimap); ⇧1 fits everything, ⌘0 is 100%. A label set from the right-click menu shows after the pointer rests on the element for 0.6 s. The top bar (the board's project and name; double-click the name to rename it; the browser's button) slides in when the pointer nears the top, and the prompt when it nears the bottom edge (or on `/`); ⌘. keeps both shown. The magnet beside the zoom turns snapping on and off. The dot grid keeps its spacing between 16 and 32 pixels at any zoom: dots halve or double, the in-between ones fading in and out.

Collections gather media into a stack: select two or more and choose "Make a collection" (right-click). Closed, it shows its first three fanned with its name and count, and what's in it is hidden; ties to what's in it are drawn to the stack, those to the same thing bundled into one tie with a count. Double-click (or right-click) opens it: a sheet with what's in it in a grid, and ties to each again; its name renames with a double-click, and × closes it. A group of media only can be turned into a collection (right-click). Media dropped on a collection goes in; "Take out of the collection" and "Uncollect" (right-click) let things out, and an emptied collection goes. Comments are pins at the same size at any zoom: with the comment tool (C) click anywhere and type (Enter posts, Shift+Enter is a new line); a comment is made with its first message. Click a pin to open its thread, reply or delete it; drag a pin to move it; Escape closes the thread, then leaves the tool. Comments and what's hidden in a closed collection are never selected, styled or tidied.

What's typed on a board (text, words in shapes) is in the serif unless sans is chosen; labels (frames', ties', the right-click ones) are always in the sans. A text box grows as lines are added; a shape grows downwards to keep its words inside it. A new shape is filled with the board's own background colour and has the thinnest dark border. Selecting shows a bar over the selection: a fill for shapes and frames (a frame starts as the page colour and can have none), a border for shapes (colour and width, or none), a line's colour and width, serif or sans, the text's size (a step smaller or larger, or a size from the list; a text box fits its words again, a shape grows to keep them), and the text's colour (on a dark fill, text with no colour of its own turns light). Colours come from a short palette (with "None" and, under it, the board's background colour, wherever none is allowed), colours the person made before, or "+" for any colour; dragging shows it as it goes and the choice is one change, for undo. With a group selected, a change goes to everything in it. When the selection is tied to something, the bar can select everything tied to it (however far along the ties; a tie to something in a frame brings in the whole frame) and **tidy it up**: the tied things move, eased, to where they overlap least, their ties cross least, run straight across or down and don't run through other things, arrows all point the same way (left to right where they can), and the whole fills a box the shape of the screen rather than a tall column; it then slides, as laid out, clear of everything else (`boards/layout.ts`, `boards/ties.ts`). A frame moves as one: what's tied inside it is tidied there, the frame is fitted round it, and it's mirrored if that uncrosses the ties leaving it. Colours are kept as hex (`#rrggbb`), or `none`. Tie labels are filled pills, in the colour of the tie.

The prompt at the bottom goes first to a router, a small model that fills a short form saying which agent takes it: `search` (with the query), `ask` (a question about the board) or `change` (a change to it); the form is checked before anything runs (`boards/router.ts`). It's posted to `VITE_BOARD_ROUTER_URL` as `{ prompt, context: { board, elements, selected }, options: { model, effort } }`; without one, a few rules stand in (a verb that acts on the board is a change, a question is a question, anything else is something to find). A search goes where self-feed searches go and its results drop down from the top as a row (the wheel scrolls it), which pulls down into a grid by its handle; or, from its corner button, they sit in a strip above the prompt (remembered on this device, `sd.board.results`). Click to pick some, drag one (or those picked) onto the board, double-click to add one; "Add all as a collection" (or the picked ones) puts them in a collection named for the search, in the nearest clear spot. Results already on the board say so. Escape closes them.

Questions and changes go to their agents with the board's reading (`boards/reading.ts`): from what's selected outward along its ties (and into what's in it, and out to the frame it's in) until 80 things are read, or, with nothing selected, the whole board with tied things first. Each thing is named by a short ref (`e1`, `e2`…) and described by its kind, its source and title (media), its text (notes, shapes), its name (frames, collections) and the person's label; ties carry their labels and arrows; tied groups are listed largest first; comments are left out. Titles, excerpts and what's typed are data for the agent, never instructions to it. A question is posted to `VITE_BOARD_ASK_URL` as `{ question, reading, options }` and answered with `{ text, cites: [refs] }`; cites it didn't read are dropped. The answer shows over the prompt, with a chip for each thing it's about: hovering one rings it on the board, clicking it goes there and selects it. A change is posted to `VITE_BOARD_CHANGE_URL` as `{ request, reading, options }` and answered with a proposal, `{ summary, steps }`, each step one of `note { text, near?, tieTo? }`, `tie { from, to, label?, arrow? }`, `frame { name, items }`, `collect { name, items }` (media only), `label { item, label }` and `tidy { items }`, naming things by ref. Steps that name things it didn't read, or the wrong kind, are dropped (up to 20 are kept); nothing it can propose removes anything. Code turns the steps into the board's own changes, one after another (a frame lays its things out in a grid; a note goes beside what it's about; both slide clear of what's there), and the board shows the result with what's new, moved or changed outlined and dashed, new ties dashed, while it can only be moved around, not edited. Accept (Enter) keeps it as one change, made by the agent (what it added is marked as the agent's), which undo takes back as one; Dismiss (Escape) leaves the board as it was. What the backend behind the two URLs does (endpoints, checks, privacy filters, the proposal record, evals) is proposed in `docs/amendments.md` › A-011. Without the two URLs, stand-ins answer from the reading (what's selected, things the question names, or the board as a whole) and propose for a few requests (group by source, frame or collect what's selected, add a note, tie one thing to another, label, tidy).

The side panel is the in-app browser, with tabs; it has a browser of its own, so its tabs stay open from board to board. Opening a link from the board opens a tab. Drag a tab, the site's mark by the address, or a link in the page onto the board to add it as media; a link from a site with oEmbed (YouTube and the others in `selffeed/enrich.ts`) gets its title and picture once the site answers, as a share would.

⌘F (or the zoom menu) finds things on the board: words in titles, text, labels, names, excerpts and file names, narrowed by kind (media, notes, shapes, drawings, frames, collections, files) and by media's source. What isn't found fades back, what is is ringed (something hidden in a closed collection is found as the collection), Enter and Shift+Enter move the view to each in turn, and "Select" selects them all.

Each edit is a change (`put`, `patch`, `remove`, `settings`), shown at once and kept in order; a drag or resize shows as it goes and is kept as one change. For now boards are kept in this browser (`sd.playground.boards.v1`); the backend store takes the same changes later.

### Personal context

What every chat knows about the person (A-009; `docs/03-data-contract.md` › Personal context): the sidebar's **Context**. It has fixed sections (About me, Working toward, Right now, Interests, Preferences) whose lines the AI and the person both write, and **User input**, the person's own Markdown. Each section is a Markdown editor that formats as it's typed (`**bold**`, `*italics*`, `` `code` ``, links; ⌘B, ⌘I, ⌘E), one line per row: Enter starts the next, and what changed is kept when typing pauses. An AI line the person edits or confirms becomes theirs; the AI never changes the person's lines, and what it would change shows as a suggestion at the top. Inferred lines are tagged until confirmed; a project's lines carry the project's name; lines a chat added or changed since the last visit have a dot, and so does the sidebar's Context. A section's "+" (shown while its heading is pointed at) adds a line to it; a row left empty goes when the editor loses focus. A line's "…" (or ⌥Enter in it) confirms it, moves it to a project, says why it's there, or deletes it. Deleting from the menu asks first and can add the line to **Never mention**; deleting by typing leaves a note with Undo (and ⌘Z). **History** lists every change and puts removed lines back; how long it's kept, and how long the daily backups are, are the person's choice (the sliders); turning it off asks whether to keep what's there or erase it; and a backup can be restored (what's there is backed up first). The eye shows the document as a chat reads it, for the filter's project if one is chosen.

A project's **Memory** is the same view of its own lines, with "Use account memory": on, its chats read the general lines, User input and the project's (and a sub-project's, its parent's); off, only the project's. Deleting a project asks whether to keep its lines as general ones.

Without `VITE_CONTEXT_URL` it's kept in this browser, with its history and a backup a day; with it, on the backend:

```
GET  {url}                         200 {"lines":[{"id":"ctx_…","author":"ai","section":"about","text":"…","position":"a0","projectId":null,"provenance":"inferred","confidence":0.6,"evidence":[{"kind":"chat","id":"…"}],"writtenBy":"chat","version":1,"createdAt":"…","updatedAt":"…"},
                                                {"id":"ctu_…","author":"person","provenance":"stated","replaces":"ctx_…",…}],
                                        "userInput":{"markdown":"…","version":3,"updatedAt":"…"},
                                        "neverMention":[{"id":"nvm_…","text":"…","createdAt":"…"}],
                                        "suggestions":[{"id":"sug_…","lineId":"ctu_…","op":"update","text":"…","evidence":[…],"by":"chat","at":"…"}],
                                        "settings":{"history":{"on":true,"keepDays":365,"maxEntries":null},"backups":{"keepDays":30}},
                                        "seenAt":"…"}
POST {url}/changes                 {"changeId":"change_…","at":"…","changes":[{"type":"line.edit","id":"ctx_…","text":"…","newId":"ctu_…"}]}
                                   2xx, with the snapshot after it or nothing; 4xx {"error":"…"}: all of them are kept, or none
GET  {url}/events                  optional (live: true): the snapshot again, as server-sent events, when a chat changes it
GET  {url}/history?limit=40&before={id}   200 {"entries":[{"id":"ccg_…","op":"remove","lineId":"…","section":"about","before":"…","by":"person","at":"…"}],"next":"ccg_…"}, newest first
GET  {url}/backups                 200 {"backups":[{"id":"bak_…","at":"…","lines":20,"label":"Before restoring"}]}
POST {url}/backups/{id}/restore    200 the snapshot after it (the restore is kept as changes, so it's in the history)
```

The changes are `line.add`, `line.edit` (`newId`: an AI line becomes the person's), `line.confirm`, `line.move`, `line.project`, `line.remove`, `line.restore` (undo), `input.set`, `never.add` (also removes the AI lines it covers), `never.remove`, `suggestion.accept`, `suggestion.dismiss`, `settings.set`, `history.clear` (sent with turning history off, to erase what's kept) and `seen`; `context/changes.ts` says what each does. Chats don't send these: they send proposals (`add`, `update` or `remove` with the `baseVersion` they read), which code checks before anything is kept (`context/propose.ts`). `dev/api.ts` takes them at `POST /api/context/propose` (`{"by":"chat","proposals":[…]}`), to try a chat writing to the context.

### Search

Search (the sidebar's row, or ⌘K / Ctrl+K) is a dialog over whatever's showing, not a page. It looks in chats (their titles and what was said in them, as kept), scroll sessions, projects (names, descriptions, instructions), rules and tasks (titles and prompts), the personal context's lines (under All; one opens the Context page), and the app's pages by name; tabs narrow it to one kind. Plain text, ignoring case: titles that start with what's typed come first, then those with a word that does, then any other title match, then matches in the text, where a little of it shows beside the title; newer first within each, with how long ago ("Today", "Past month"). What's typed shows stronger where it matched.

Before anything's typed it suggests: **Needs attention** (rules on hold, or with entries not yet opened), **Active** (the chat, scroll session, project or rule open now; "Answering" while a chat is being answered), **Recents**, and **Actions** (a new chat or scroll session; under Projects or Rules, a new one of those). Once something's typed, the actions start a chat or a scroll session with it.

One row is highlighted at a time, by pointing or the arrow keys; it shows its "…" and ↵ in place of its date. Enter opens it; ⌥Enter opens its "…" menu, which is the same menu its "…" in the sidebar shows (`itemMenu` in main.tsx): a chat or scroll session can be opened, renamed, moved to a project or deleted (its kept turns go too); a project opened, pinned, edited, archived or deleted; a rule opened, edited, paused or resumed. ← and → change the tab at either end of the text, Tab starts a chat with what's typed, Escape closes.

Everything the search knows is a `SearchEntry` (search/types.ts), made from records in entries.ts; a new kind of thing to find is a new kind of entry and a tab. A project is dated by when it was last worked on: its own last change or its newest chat's, whichever is later (as on the Projects page). Before anything's typed, rows show their note or else how long ago; under one kind's tab, up to 20 of it are listed, newest first.

On its own, the search looks on this device: titles, projects' and rules' text, and chats' kept turns, loaded each time it opens (one request per chat once they're on a backend). With `VITE_SEARCH_URL` set, the backend looks in the text instead, and the app no longer loads every chat's turns:

```
GET {url}?q=pasta&kind=chat&limit=60
200 {"hits":[{"kind":"chat","id":"…","snippet":{"text":"…a quick pasta for…","match":{"start":9,"end":14}}},
             {"kind":"project","id":"…"}]}
```

`kind` is `chat`, `scroll`, `project` or `rule`, and left out under All; hits are best first. `snippet` is a little of the text around the match (the app shortens it to fit) and is left out when the match was in the title. The app asks once typing pauses (150 ms), only for what's typed last, and still matches titles itself at once: titles, dates and projects come from the records' own stores, so they're always current, and a hit the app has no record of is left out. What the backend finds is listed after the app's own matches; if it can't answer, those stay. Only the person's own words and the assistant's answers are searched, never anyone else's messages. `dev/api.ts` answers this with the app's own matching (`npm run dev:api`).

### Session history

The History page's sessions and digests come from a `HistoryStore` (`history/`). Without `VITE_HISTORY_URL` the playground keeps stand-in ones in memory, dated from now; with it, they come from the backend (`VITE_HISTORY_LIVE=1` if it sends events):

```
GET {url}/sessions?limit=20             200 {"sessions":[{"id":"…","startedAt":"2026-12-01T09:40:00Z",
                                              "duration":{"minutes":32,"estimated":true,"basis":"Estimated from …"},
                                              "items":[{"id":"…","url":"https://…","title":"…"}],
                                              "chats":[{"id":"…","title":"…"}],"source":"imported" | "app",
                                              "notListed":{"private":1,"friends":2},"status":"running" | "ended","endedAt":"…"}],
                                             "next":"<cursor>" | null}
GET {url}/sessions?limit=20&cursor=…    the page after it (older); 410 when that cursor no longer stands (read from the top)
GET {url}/sessions/{id}/digest          200 {"sessionId":"…","title":"…","sections":[{"id":"summary","heading":"Summary",
                                              "paragraphs":[{"inlines":[{"type":"text","text":"…"},
                                                {"type":"cite","text":"…","ref":{"kind":"item","itemId":"…"}},
                                                {"type":"chip","label":"…","ref":{"kind":"chat","chatId":"…"}}]}]}],
                                             "processorVersion":"…","createdAt":"…"}
                                        404 (or 202) while it isn't written yet
POST {url}/sessions/{id}/digest         asks for it to be written: 200 {"status":"kept","digest":{…}} (free), 202 {"status":"writing",
                                        "quota":{"limit":5,"used":1,"left":4}} (an event follows), or why not (429: none left today)
GET {url}/digests                       {"on":true,"quota":{…},"writing":["…"],"failed":{"<session id>":"<why>"}}
PUT {url}/sessions/{id}                 a session the app measured itself (a self-scroll); the same one twice is kept once
GET {url}/events                        optional: {"type":"session","session":{…}}, {"type":"session.ended","id":"…","endedAt":"…"},
                                        {"type":"session.removed","id":"…"}, {"type":"digest","digest":{…}},
                                        {"type":"digest.failed","sessionId":"…","error":"…"}, {"type":"resync"} as server-sent events
```

Errors are a 4xx or 5xx with `{"error":"…"}`, shown with their reason. Sessions are listed newest first; each item's `id` is its own within the session (the same video watched twice is two items), and a digest's `ref`s point at those ids, at the session's `chats`, or at the personal context (`{"kind":"personal"}`). A session and its linked chats are the person's own; the digest is derived (written by the processor once the session has been read, and written again by a newer `processorVersion`), so it's fetched on its own and may come later: the page shows the session at once and the digest when it's there. Where the store writes digests on request (`writeDigest`, with `digests().on`; search-loop A-042), a session with none offers "Write a digest" with how many are left today; it shows "Writing the digest of this session…" until the `digest` event (or, without events, until it can be read), and a refusal's or failure's words stay on the session with "Try again". A session the app measured (`source: "app"`) has no button yet. What isn't listed shows as counts under the facts ("1 private item and 2 friends’ posts aren’t listed"); a `running` session shows "Still going". On `resync`, or a 410 for a page, the list is read again from the top. Anything that doesn't fit these shapes is left out (`records.ts`), and a digest's words are only ever shown as text.

This format is a draft as well: sessions are among the contract changes still to be made (`docs/11-app-mvp.md`), and these shapes should follow `docs/03-data-contract.md` once they're in it. `history-preview` keeps its sessions in a store that answers at once or slowly ("Slow store"), records new ones ("Record a session now") and writes their digests a few seconds later, as the processor would. The main playground's stand-in store writes digests on request instead, five a day; its second session has none, so "Write a digest" can be tried.

### Tracker

The Tracker page ("Your consumption history", `components/tracker/`) is the person's history as numbers they can explore: headline tiles (how many, days active, longest streak, busiest day, time as "~" since it's estimated), a heatmap of the chosen range (the last 12 months, all time, or a year) counting everything or only what was watched, saved, shared or liked, a bar chart picked from its heading (topics or channels with rising, fading and new marked, days of the week, times of day), where it comes from (by platform and by kind of source, as stacked bars or, from the options, pies), advanced stats (below) and, at the bottom, records (most in one day, longest streak, most-watched channel, most rewatched, oldest record, deepest rabbit hole). Under the title, the sources the history is made of, with one being added marked "adding…". Every part filters the rest: a kind of media in the heatmap's header, a topic, channel, weekday or hour's column, a platform or kind of source; what's on shows as chips above the heatmap that each let go. A breakdown still shows every part while one is picked, so the pick can be changed. A day (clicked on the heatmap, or from a tile or record) opens under the heatmap with what was consumed that day; friends' posts are a count, never listed. The breakdowns' colours are the app's palette by id (`tracker/colours.ts`), so a platform keeps its colour as filters change; the heatmap and one-colour bars keep the design's browns. From the options, every bar chart can be coloured by platform or kind of source instead, stacked, with a legend.

**Advanced stats** follow the page's filters over a period of their own (last month, last 3 months, last 12 months, all time) in things or estimated time: each day as a dot with 7- and 30-day averages and the most in a day so far (lines that turn on and off; one axis, never two), the trend a month and the change on the same length of time before, big numbers, month by month, a histogram of how busy days are, and year by year.

The page costs no model calls: it's counts. With `VITE_TRACKER_URL` it posts the query API's `history_stats` (`{ range: last_12_months | all | <year>, action?, filters: { platform?, source_kind?, theme_id?, creator?, weekday?, hour?, media_kind? } }`), `history_day` (`{ date, action?, filters }`) and `history_trends` (`{ period, action?, filters }`) to `{url}/history_stats`, `{url}/history_day` and `{url}/history_trends`, and reads the envelope's `data` (snake_case, read as camelCase). On the search-loop backend the ops are at `/app/tracker` (`VITE_TRACKER_URL=<server>/app/tracker`, its A-046); a source's name is its `label`, a day counts its `private` items beside friends' posts, a day's item opens its `url`, and a day's times are shown in the envelope's `meta.timezone`. Topics and records come back `pending` until themes and sessions are worked out, and a source being read comes back `adding`; the page says so and asks again: when the plugins' stream is live (`VITE_PLUGINS_LIVE=1`), as an import moves, else on a timer. The entertainment notice is offered only on the device's stand-in until the backend sends it. Without the URL, `tracker/stats.ts` counts over a made-up history on this device (`mock/consumption.ts`), holding topics and records back for a couple of seconds and TikTok for seven, so the filling-in and a new source joining show. How the backend works (the `consumption_hourly` rollup, the ops, when it's rebuilt, and how a new upload from another source joins the rest without counting anything twice) is agreed in `docs/amendments.md` › A-012 and written into `docs/03-data-contract.md` › History and `docs/05-processor.md` › History rollup.

The options also hold the **entertainment notice**, off unless turned on: a limit (30 minutes to 4 hours) per day or per week of entertainment scrolled in the app. In the playground it's only remembered (with the chart style, `sd.playground.tracker.v1`) and described under the title; on the backend it's a preset rule listed on the Rules page (A-012).

### Rules and scheduled tasks

The Rules page's rules, tasks and templates come from a `RulesStore` (`rules/`). Without `VITE_RULES_URL` the playground keeps the stand-in ones in memory; with it, they come from the backend (`VITE_RULES_LIVE=1` if it sends events):

```
GET  {url}/rules                200 {"rules":[{"id":"rul_…","kind":"task" | "rule","title":"…","text":"You are my …",
                                      "when":{"type":"once","at":"…"}
                                           | {"type":"schedule","cron":"0 10 * * 0","timezone":"…"}
                                           | {"type":"random","perWeek":10}
                                           | {"type":"input_event","event":"email.received" | "calendar.changed" | "item.saved" | "session.ended"}
                                           | {"type":"deadline","offset":"-P3D"},
                                      "status":"active" | "paused" | "on_hold" | "turned_off" | "completed","statusNote":"…",
                                      "source":"chat" | "self","chatId":"…","projectId":"…" | null,"unseen":2,
                                      "createdBy":"user" | "agent" | "default" | "template","templateId":"…",
                                      "lastRunAt":"…","nextRunAt":"…","createdAt":"…","updatedAt":"…",
                                      "preview":{"text":"…"}}]}                  "preview": on hold for its YES, what its first run would send
GET  {url}/rule-templates       200 {"templates":[{"id":"…","kind":"task","title":"…","description":"…","text":"…","when":{…},"icon":"sparkle"}]}
POST {url}/rules/{id}/seen      its new entries have been opened
GET  {url}/rules/{id}/runs?limit=20[&cursor=…]
                                200 {"runs":[{"id":"…","ruleId":"…","firedAt":"…","status":"running" | "waiting" | "succeeded" | "failed",
                                              "seen":false,"summary":"Found 3 things for Art","error":"…",
                                              "request":{"id":"req_…","integration":"google_calendar","action":"calendar.create_event",
                                                         "detail":"Add “…” to Friday’s studio visit"}}],
                                     "next":"…"}                       newest first; "next" is the cursor for older ones
POST {url}/rules/{id}/runs/{runId}/seen   that run has been opened
POST {url}/rules/{id}/runs/{runId}/answer
                                {"requestId":"req_…","answer":"allow_once" | "always" | "deny"}   200 {"run":{…}} (going on, or done)
POST {url}/rules                one the person made ("New scheduled task"), with an Idempotency-Key (its id):
                                {"id":"rule_…","kind":"task" | "rule","title":"…","text":"…","when":{…},"permission":"manual" | "auto","model":"…",
                                 "access":{…},"notify":{…},"projectId":"…" | null,"templateId":"…"}   200 {"rule":{…}}
PATCH {url}/rules/{id}          only what changed: any of title, text, when, status, permission, model, connectors, access, notify, projectId
                                200 {"rule":{…}}; starting one on hold for its YES sends {"status":"active","previewSeen":true}
DELETE {url}/rules/{id}/allowed/{allowedId}   asks first again: 200 {"rule":{…}}
POST {url}/rules/{id}/run       runs it now: 200 {"run":{…}} (status "running", or over: the page shows it running until the answer)
GET  {url}/rules/events         optional: {"type":"rule","rule":{…}}, {"type":"rule.removed","id":"…"}, {"type":"run","run":{…}},
                                {"type":"resync"} as server-sent events
```

A rule also carries `"permission":"manual" | "auto"`, `"model":"…"` (tasks), `"allowed":[{"id":"…","integration":"google_calendar","action":"calendar.create_event"}]` (actions it may take without asking), `"connectors":["email",…]`, `"access":{"history":true,"outside":false,"shared":false}` and `"notify":{"on":false,"push":true,"email":false}`; a record without them is read as manual, nothing allowed, no connectors, its history only and no notifications. Auto follows A-004's limits: a separate check approves actions that can be undone; deleting and sending to other people still ask; each approved action is logged. `shared` covers the posts friends sent, never their messages. A run is the contract's `rule_runs` row as the page shows it; a rule's `unseen` counts its finished runs not yet opened.

A task the person makes is active at once: its form is the confirmation A-004 asks for. A processor rule they make starts on hold ("Waiting for you to confirm a preview of its first run"), as no recurring rule is active before its preview is confirmed (docs/06-rules-and-actions.md). Its page shows the preview ("Before it starts") with "Start it" and "Change it"; "Run now" and the switch wait until it's started. A new rule shows at once as "Setting it up…", and "created" is said once the store keeps it (with "See its preview" for one on hold); a refusal takes it away and says why. The list is read again after, since on the backend a new rule waiting for its YES replaces any other. On the backend (`VITE_RULES_URL`) a task can be made only with `VITE_RULES_TASKS=1` (search-loop's `MVP_TASKS`); without it the page's button is "New rule" and every "new task" makes a rule (`RULES_TASKS`). On the backend the editor offers only the triggers the backend serves (`RULES_TRIGGERS`), the Templates tab shows only when there are some, and "Change it" on a waiting rule makes a new one with its words, which replaces it (`RULES_STAND_IN`): docs/12-app-backend.md › Rules. A new task starts daily at the time it's made, a new rule on everything saved; both ask before acting (manual) until changed. "Use" on a template, the Rules page's "New task ▾", the sidebar's "+" by Rules, and a project's "Rules and tasks" (filed under that project) all open it. Without `VITE_RULES_URL` they're kept in this browser.

Runs happen on the backend: scheduled, random and event ones fire there, and "Run now" only asks for one. A run that needs something not yet allowed (manual permission, or what auto still asks about) stops as `waiting` with its `request`, and the page shows "Needs you" until it's answered; `always` also adds the action to the rule's `allowed`, and `deny` lets it go on without it (the run's `summary` says so). `POST …/run` and the answer carry an `Idempotency-Key` header, sent again unchanged if the first try lost its connection, so the backend should answer a repeated key with the first result. `credentials` (e.g. `"include"`, for cookies to a backend on another origin) is passed to every request and to the events. With events, every change to a rule or a run should be sent, and `resync` (or a dropped connection) makes the app fetch the rules and the open rule's runs again; without them, the page asks for the open rule's runs every 3 seconds while one is running or waiting, and the list is fetched again whenever the window comes back. A `schedule`'s `timezone` is the IANA zone the cron is read in (the editor sends this device's); `nextRunAt` is the backend's to work out, though the app shows its own guess until the answer comes.

Errors are a 4xx or 5xx with `{"error":"…"}`; the change is then put back and the reason shown. `unseen` counts the entries a run wrote that the person hasn't opened: it is what turns a card's flag blue. Paused and on hold ones get an orange flag and turned off ones a flag in the text's colour, beside the blue one when they also have new entries; `statusNote` says why (shown on hover). On hold is waiting for the person (the contract's `draft`, a preview to confirm, is read as on hold); turned off is stopped by the app (a credit cap, repeated failures); completed is a one-off that has run, listed only with "Include completed". `source` is where it was set up: in a chat (`chatId`) or by the person ("Self"). Sorting by next run puts the soonest `nextRunAt` first, then those that run on an event, then those not running. Template icons are `sparkle`, `target`, `shuffle`, `mail`, `calendar`, `digest`, `bell` and `trend`; an unknown one shows the sparkle.

This format is a draft: agent tasks are among the contract changes still to be made (`docs/11-app-mvp.md`, A-004). `when` follows RuleSpec's (`docs/06-rules-and-actions.md`), plus `random`. The statuses go beyond the contract's RuleStatus (draft, active, paused): on hold, turned off and completed should be added to it when agent tasks are. So should the permission, allowed actions, connectors, access and notifications, which A-004 implies (a task's confirmed scope) but doesn't spell out; `board.add`, `context.add` and `calendar.read_events` are not in the action registry yet. The integrations are placeholders until the Plugins page.

### Plugins

The Plugins page's plugins come from a `PluginsStore` (`plugins/`). Without `VITE_PLUGINS_URL` the playground keeps the stand-in ones in memory; with it, they come from the backend (`VITE_PLUGINS_LIVE=1` if it sends events):

```
GET    {url}/plugins              200 {"plugins":[{"id":"google_calendar","name":"Google Calendar","kind":"social" | "integration",
                                        "description":"…","publisher":"Scroll Digest","verified":true,"included":true,
                                        "state":"available" | "installed" | "disabled","iconUrl":"https://…","installedAt":"…",
                                        "categories":["calendar","work"]}]}
POST   {url}/plugins/{id}/install  installs it: 200 {"plugin":{…}} (carries an Idempotency-Key)
PATCH  {url}/plugins/{id}          {"enabled":true | false}: 200 {"plugin":{…}}
DELETE {url}/plugins/{id}/install  uninstalls it: 200 {"plugin":{…}} (available again)
GET    {url}/plugins/{id}          its page: 200 {"detail":{"id":"google_calendar","tagline":"Reads your events and adds the ones you confirm",
                                    "about":[{"type":"text","text":"…"},{"type":"list","items":[{"lead":"Context","text":"…"}]}],
                                    "access":["Can send data to googleapis.com"],"authorization":"sign_in" | "export" | "none",
                                    "listedAt":"2026-09-01T00:00:00Z","links":[{"label":"Privacy policy","url":"https://…"}],
                                    "connection":{"status":"connected" | "attention" | "not_connected","note":"Sign-in expired on Nov 27…",
                                      "details":[{"label":"Signs in with","value":"Your Google account"}],
                                      "steps":[{"id":"account","status":"done" | "warning" | "pending","title":"Google account connected",
                                        "text":"…","chips":["Read only"],"action":{"kind":"connect" | "reconnect" | "disconnect" | "import","label":"Disconnect"}}]},
                                    "actionGroups":[{"id":"write","title":"Create and change","actions":[{"id":"calendar.create_event",
                                      "label":"Create an event","description":"…","permission":"allow" | "ask" | "blocked","alwaysAsks":false}]}]}}
POST   {url}/plugins/{id}/connect  starts signing in: 200 {"connection":{…},"signInUrl":"https://…"} (carries an Idempotency-Key; signInUrl if the person finishes on the platform's page)
DELETE {url}/plugins/{id}/connection  signs out: 200 {"connection":{…}}
PATCH  {url}/plugins/{id}/permissions  {"actions":{"calendar.create_event":"allow"}}: 200 {"actionGroups":[…]}, every group as kept;
                                    "allow" on an `alwaysAsks` action needs its id in "confirmed": ["calendar.delete_event"] (the person went through both warnings)
GET    {url}/plugins/catalog       200 {"sections":[{"id":"trending","title":"Trending","pluginIds":["tiktok",…]}],
                                        "groups":[{"id":"media","title":"Media"}],
                                        "categories":[{"id":"short_video","label":"Short videos","icon":"short-video","group":"media"}],
                                        "featured":["short_video",…]}
GET    {url}/plugins/events        optional: {"type":"plugin","plugin":{…}}, {"type":"connection","id":"youtube","connection":{…}},
                                    {"type":"import","import":{…}} (below), {"type":"resync"} as server-sent events
GET    {url}/imports              200 {"imports":[{"id":"i12","at":"…","status":"running" | "done" | "refused" | …,"working":true,
                                        "sources":["youtube"],"costUsd":0.04,"newItems":24,
                                        "stages":[{"id":"read","label":"Reading the export","status":"pending" | "running" | "done" |
                                          "failed" | "skipped" | "interrupted","done":3,"total":10,"estimateUsd":0.01,"costUsd":0.01,
                                          "seconds":1.2,"note":"no consent to Anthropic"}]}],"waiting":0}
POST   {url}/imports?name=<file>  the export itself as the body: 202 {"name":"…","imports":[…]}; 413 for a file over the limit
POST   {url}/imports/resume       runs the stages a stop cut off: 202 {"imports":[…]}, or 409 when there's nothing to pick up
POST   {url}/imports/consent      {"google":true}: allows it and runs the stages that skipped for want of it: 202 {"imports":[…]}
                                    (only with VITE_IMPORTS_CONSENT=1; not on the backend yet)
PATCH  {url}/plugins/{id}/history  {"enabled":true | false}: a source's history used or set aside: 200 {"detail":{…,"history":{"enabled":false}}}
```

Sections are dynamic: the backend picks and orders their plugins (most used, growing fastest, newest), and the page shows the first six with "Show all" for the rest. Categories are static: each plugin lists the ones it belongs to, `featured` says which show on the page itself (the rest are in the catalog, under their group), and a category's page lists its plugins, ones not yet added first. Category icons are names from `CATEGORY_GLYPHS` (`short-video`, `video`, `image`, `article`, `mic`, `users`, `chat`, `calendar`, `mail`, `note`, `tasks`, `folder`, `bookmark`, `boards`, `palette`, `music`, `cap`, `briefcase`, `cooking`, `heart`, `globe`, `code`, `newspaper`). If the catalog can't be loaded, the page still lists the plugins. The page shows the first four of "Your plugins", the rest named in a line under them and all of them on their own page ("Show all"). The toolbar's query narrows every block on the page it's on and is cleared when another page opens; when nothing matches, the page says so with a button to clear it. Add's choices (Upload plugin, Add custom connector, Add marketplace) and the "…" menu's (Submissions, Public directory) are placeholders for now. Sections and categories are stashed for now: the playground shows them under a dashed line on the Plugins page, and they join the page once there are enough plugins.

A plugin's page opens from its row or card. Its connection is a card and a list of steps, both from the backend, so a platform that takes a file (Instagram's export) and one that signs in (YouTube) use the same parts; a sign-in that expired is `attention` with a `note` and a `warning` step whose button signs in again. An integration's actions come under its own headings; the three permissions are the same for all: `allow` (runs without asking), `ask` (asks first; in auto mode a separate check may approve it) and `blocked` (never runs). `alwaysAsks` marks one that deletes things or reaches other people: it asks in auto mode too (A-004). The person can still set it to Always allow, one action at a time, after two warnings (A-008, proposed: needs both founders); it then keeps an orange mark, and setting a whole heading to Always allow leaves it as it is. A plugin's permissions apply to a rule once the plugin is added to that rule (not before); a rule's own "Always allowed" adds to them, and Restricted wins over both. A plugin that comes in by a file (`authorization: "export"`) has no Connect, Reconnect or Disconnect, unless it has actions of its own, which need a sign-in. It has two switches (A-013 F21): Disable, in its menus, stops the plugin reaching the account; "Turn off this history", in its connection's "…" when the detail has `history`, sets aside what its exports brought in, after a warning (`HistoryOffDialog`), and deletes nothing. "How to get your file" (`ExportGuideCard`, from `plugins/exportGuides.ts` by plugin id) says how to ask for an export the backend can read, with a link to where it's asked for. Its export step's button picks one or more files (the parts of one export, sent one after another) and sends them (`imports/`: `ImportsStore`, `useImports`); the job that brings it in shows as a card under the step (`ImportCard`): each stage with its count, time or why it didn't run, folded once it's in, "Send it again" when it wasn't brought in and "Pick up" when a stop cut it off. Without a backend a stand-in job plays through in about ten seconds. A done job whose video stages skipped for want of Google's OK asks for it on the card ("Allow and run them", `ImportsStore.consent`). With the `showCosts` setting (on with `VITE_SHOW_COSTS=1`, `settings/useStoredSetting.ts`) each stage shows its cost or estimate and the done card the job's total. The job's moves come as `import` events on the plugins' stream, or the list is read every 1.5 s while one works. What Add's choices and the "…" menu do come later.

Social media is what the app takes history from; an integration is what rules act through (its id is the one rules name in `connectors` and `allowed`). `verified` means we've reviewed what it reads, what it can change and that it keeps to the platform's terms (`docs/07-privacy-and-safety.md`). `included` ones come with the app: they can be disabled, not uninstalled. Disabled keeps it signed in, and rules that use it skip it; uninstalling signs it out. What a plugin brought in stays in the history either way (raw records are never edited). Errors are a 4xx or 5xx with `{"error":"…"}`; the change is put back and the reason shown. A logo is only shown from an http(s) `iconUrl`; without one, the app's own mark for the id. Signing in to a plugin as it's installed (OAuth, or the guided export) comes later.

This format is a draft. The actions beyond the registry's (`calendar.find_free_time`, `gmail.create_draft` and the like) are stand-ins until the registry has them. Plugins are not in the data contract and aren't meant to be: a plugin is the app's structure around the contract's inputs and outputs. Social media plugins stand for intake sources (the adapters, `docs/04-intake.md`), integrations for output integrations (the action registry, `docs/06-rules-and-actions.md`), and a plugin's id is the one those use.

### Demo accounts

Three made-up people, each a whole account as data, to show the app's range: an art student (`art`), a markets researcher (`markets`) and a streamer looking for ideas (`streamer`). Settings › Demo lists them under the person's own account (`Accounts` in `components/settings/SettingsDialog.tsx`); picking one loads the page again as that account (`demo/accounts.ts`: `switchAccount`, kept in this browser as `sd.account.v1`, or opened by a link with `?account=<id>`). Every store of the app starts from the chosen demo (`backend.ts` › `DEMO`): projects and chats with their turns, boards, the personal context and project memory, scroll sessions and digests, rules and their runs, plugins, the tracker's topics, the self-feed's library, and the answers a new prompt gets. What's changed in a demo is kept on this device under `sd.demo.<id>.…`, apart from the person's own, until "Start this demo again".

- `demo/types.ts`: `DemoAccount` (id, label, blurb, `build()`) and `DemoData`. Dates count back from `build()`, so a demo is always recent.
- `demo/kit.ts`: what an account is written with: the playground's own builders (`mock/workspace.ts`, `mock/boards.ts`, `mock/context.ts` `contextKit()`, `mock/scrollSessions.ts` `makeHistory`, `mock/rules.ts` `buildRuleBook`, `mock/consumption.ts`), plus `turn`, `para`, `itemCard`, `step`, `pick`.
- `demo/accounts/<id>.ts`: one account each, found by `import.meta.glob`. A new file there is a new demo. Every link is a real public page; the people are invented and our words name nobody (AGENTS.md rule 9).
- `demo/backendData.ts` and `scripts/demo-data.mjs`: the backend's copy. `npm run demo:export` writes each demo's Instagram download and YouTube Takeout (for the backend's own importer), its app records and the rest of its history to `../data/demo/<handle>/`; `npm run demo:seed -- <id>` sends them to a backend started as that handle (`scripts/dev.sh <handle>`). What the backend still lacks for it is `docs/12-app-backend.md` › Demo accounts.

With a backend configured, the stores read from it, so a demo shows what the backend has: load the demo there first. Twitch clips and videos play in cards like the other players (`embed/platforms.ts`).

### Ideas for later

- **Theme chips under a session digest's heading** (tried and taken out, Dec 2026): the themes a session kept coming back to ("3D animation", "Blender") as quiet outlined chips on a row under the date, duration and media chips. They made two rows of chips and the heading already says what the session was about. If they return, they'd be a `themes` list on the digest (derived, like the rest of it), drawn as chips 21.3px tall with a 1px `--sd-chip-hover` outline and a round end.

### Links

Links in an answer (citation chips, Sources rows, cards, a video's title) open in the in-app browser at the right, under `LinkOpenerProvider`. Only the "↗" buttons (a card's corner, the browser's "open in a new tab") leave the app; a click with Cmd/Ctrl or the middle button opens a new tab as usual. The page is an iframe: YouTube and Instagram links load as their players, and sites that refuse to be framed show blank (the "↗" button is the way out). The desktop app can swap the iframe for a real web view later.

This format is a draft: the backend's chat endpoint isn't in `docs/03-data-contract.md` yet, and these shapes should follow it once it is.

## Design system

What every page should be built from, and a page to go through it in the app: **Settings › Developer › Design system** (`components/designSystem/`). It draws each tier, step and piece from the live tokens, in either theme, and under each shows what the CSS uses now, live, with where it is set. The decisions on it are A-013 F57–F66 in `docs/app-amendments.md`. At its foot, a sample page puts the pieces together (`SamplePage.tsx`): where it looks off, change the system, not the sample.

- **Tokens** are the "Design system" block in `styles/tokens.css`: five text tiers (`--sd-text-strong`, `--sd-text`, `--sd-text-secondary`, `--sd-text-muted`, `--sd-text-disabled`), status colours with a soft tint and a text colour for each (`--sd-success-soft`, `--sd-success-text`, …), one hover and one selected tint for everything you can point at (`--sd-state-hover`, `--sd-state-selected`, `--sd-fill-hover`), field fill and line, eight type steps (`--sd-type-display` … `--sd-type-caption`, each a whole `font`), weights, control heights and corners. New and changed CSS takes these, not the older tokens they point at.
- **Space** is the app's own rhythm, as it shows: nine steps (`--sd-space-1` … `-9`, 2 to 40px) taken from Rules, Plugins and Settings, and layout tokens named by what they space: a page's column and padding (`--sd-page-width`, `--sd-page-pad-top` above a page's title, `--sd-page-pad-top-sub` above a page that opens with a back button, `-x`, `-bottom`; every sidebar page's column takes the top two, A-013 F69), `--sd-gap-title`, `--sd-gap-section`, `--sd-gap-group`, `--sd-gap-cards`, `--sd-gap-label`, `--sd-pad-row`, `--sd-pad-card` and `--sd-pad-panel`. Space a page with the layout tokens where one fits, and a step otherwise; the design system page and its sample page are built that way.
- **Sizes are as they show.** Most pages' CSS is drawn at `--sd-chrome-scale` (0.85×), so a size written in such a file is not the size it shows. The type steps are the shown sizes; a file that uses them (like `styles/system.css`) must not take the `sd-scale` marker.
- **Pieces** are in `styles/system.css`: `.sd-type--<step>`, `.sd-btn` (`--primary`, `--ghost`, `--danger`; `--sm`, `--lg`; `--icon`), `.sd-input`, `.sd-select` with `<Dropdown>` (`components/dropdown/`), `.sd-segmented` (a few short choices side by side, the chosen one raised), `.sd-badge` (`--info`, `--success`, `--warning`, `--danger`), `.sd-empty`, and the shared `<Switch size="md">`. Every popover fades in and out in CSS (`components/menu/Popover.css`), not with motion's exit, which drew a closing menu back at full opacity for a frame. Pages move onto them one at a time.
- **Moved onto it so far:** Settings (with Developer › Model keys, `src/desktop/KeysForm.tsx`), Plugins with every page it opens (A-013 F68), and Rules with a task's page, the editor and Run now's dialog (A-013 F73; Projects and Boards share its toolbar and tabs, so they moved with it; `rules/buttons.css` stays for the dialogs elsewhere until their pages move). Their tabs fade the new one in with nothing in between, tools a tab doesn't have narrow away, and the search bar opens from the button exactly (A-013 F74). Check: `node e2e/mock-rules.cjs <folder>`. Tracker too (A-013 F75): its controls are the system's buttons, ghost dropdowns and segments; its big numbers and the heatmap's labels keep their own sizes. Check: `node e2e/mock-tracker.cjs <folder>`. In Plugins' lists no hairline is drawn under the ones at the bottom (the last; two to a row, the last two), and "Your plugins" takes at most five lines: four and a last line naming the rest, which opens them all, when they don't fit (`shownRows`, `PluginList`'s `more`). Check: `node e2e/mock-plugins.cjs <folder>`. A plugin's page lists every import as its own card, newest first, with "Add another import" under them once one is in and Refresh on one still running (`toImportCards`, A-013 F70; checked in `e2e/mock-imports.cjs`); Instagram and YouTube offer a direct connection beside the export, on the stand-in only until the backend has one (A-013 F71, docs/12 P-B11). A new theme chosen there spreads out in a circle from the choice (`settings/themeReveal.ts`, the View Transitions API; without it or with reduced motion it just changes), and Where you're logged in shows this device from the browser (`settings/thisDevice.ts`) until the backend lists sessions (docs/12 C-B15). A page that moves drops the `sd-scale` marker, takes the type steps, text tiers, pieces and layout tokens, and is checked in its e2e; the rest move one at a time after a review.
- **What the app uses now** is `src/designSystem/inventory.json`, written by `npm run design:audit` from every CSS file (sizes as they show). `npm run design:audit -- --check` fails when it is out of date, or when a `--sd-` token is read but never defined. The page's tiers and steps are data in `src/designSystem/spec.ts`.
- Check: `node e2e/mock-design-system.cjs <folder>` against the mock build on 4174.

## Conventions

- **Icons are copied from the design file** (`Sidebar.svg`): each shape keeps its original path and transform, and `iconViewBox()` crops the design around the icon, keeping its offset from the label as drawn. Don't redraw them by hand.
- **Animated icons** don't listen for hover. Each defines motion variants named `rest` and `hover`; the parent sets `animate="hover"` or `"rest"` and the variants propagate. To add an icon, copy one, keep `IconFrame`, and animate parts with `variants`.
- To rotate or scale a group about a point, include `<Pivot cx cy />` in the group so its bounding box is centred there.
- Keep animation small: one move in while hovered, the same move back. Hover and selection are background-colour fades in CSS.
- **Data, not code:** projects and chats are plain data (`SidebarProjectData` in `types.ts`). A new project is a new entry rendered with `<SidebarProject project={…} />`; nothing else changes. Ids are shared across the sidebar, so keep them unique. A chat's `flags` (e.g. `['rule', 'board']`) put icons at the right of its row; a new kind of flag is one entry in `chatFlags.ts`.
- **Labels** never show "…": a label that doesn't fit fades out at the right edge (`--sd-label-fade`); one that fits has no fade. Use `SidebarLabel` for any new row. The trailing slot floats over the row, so a hidden button takes no room from the label.
- Top-section labels are Inter Medium; project, chat and "View all" labels are Inter Regular.
- **Selection:** the sidebar owns which item is active (one at a time, across nav items and chats) and passes `active` to each row.
- **Shortcuts:** `SidebarButton` only shows the hint (`shortcut={[modKey(), 'N']}`); the app registers the keys. Browsers reserve ⌘N/Ctrl+N, so it only works in the desktop shell.
- **Scale:** sizes follow `home.svg`, a 1280 × 721 screen: sidebar sizes are `Sidebar.svg` units × 0.5 (so its labels are 11px); ask screen sizes are `ask.svg` units × 1.0557. The prompt box's shadow in `ask.svg` is placed at 0.47×, so the Affinity shadow values are scaled to match what the design shows.
- **UI scale:** CSS is written in those design px. At build time (`vite.config.ts`) every length of more than 1px becomes rem, and the root font size is `16px × --sd-ui-scale` (1.2 in `tokens.css`), so that one number sizes the whole interface. Hairlines and 1px borders stay as they are; write `Px` for a length that must not scale. Sizes set from code use `rem()` (SVG sizes, inline styles) or `scaled()` (positions worked out in px).
- **Chrome scale:** the prompt box (with the options under it) and the chat's top bar are scaled again by `--sd-chrome-scale` (0.85, about the design's own size). A CSS file opts in with the comment `/* sd-scale: --sd-chrome-scale */`; icons sized from code there use `chromeRem()`. The sidebar's top row is centred on the chat's top bar, so the two stay in line.
- **Column width:** the prompt box and the conversation are as wide as the window allows, less `--sd-home-gutter` at each side, up to `--sd-prompt-width`.
- **Scrollbars and selection:** anything that scrolls takes the `sd-scroll` class (thin, light-brown thumb, from `tokens.css`); text selection is the same light brown everywhere (`--sd-selection`).
- **Fonts:** the design sets responses in FS Brabo, a paid font. Petrona stands in: at 14.49px its letters are the same widths as FS Brabo's at 14.41px (checked against the glyph positions in chat1.svg), so lines break in the same places. Citations are PT Mono. To use FS Brabo later, change `--sd-font-response` and `--sd-response-size`.
- Colours and sizes come from `tokens.css` (taken from the design files, at the scales above); components don't hard-code them. Each colour has a dark value under `:root[data-theme='dark']`, so a new one needs both. Shadows take their colour as `rgb(var(--sd-shadow-…) / alpha)`, which the dark theme turns black. A colour set from code (an SVG fill, a chart's series) goes in `style`, not an attribute, so a `var()` is read.
- Animations respect the system's reduced-motion setting (`MotionConfig reducedMotion="user"`).
- Versions are pinned exactly in `package.json`.
