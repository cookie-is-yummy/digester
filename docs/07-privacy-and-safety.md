# 07 · Privacy and safety

Trust is the positioning: the user's data is theirs. These rules are requirements, not preferences.

## Personal data

- **Minimum necessary.** Intake extracts only the export files and fields listed in `04-intake.md`.
- **DM messages:** only shared-post objects (link, share text, original owner, sender, time) and per-thread counts are kept. Message text is never stored, logged or sent to an LLM. Thread identifiers are salted hashes.
- **Friends:** posts by mutual follows and shares received from friends are counts only in every report, digest, log and eval. Their captions are never shown or sent to an LLM. The recipient of a friend share is not stored on the interaction.
- **Sensitive categories** (health, relationships, money, religion, politics, sexuality) are tagged on item cards and hidden from agents and digests unless the user opts in. A small model tags them by a written rule, reading only the items a word list picks; anything it has not read, or is unsure of, stays hidden (A-027, accepted 2 Dec 2026).
- **How strict the filter is** (A-025, accepted 3 Dec 2026): each person may pick strict (the default), standard, or topics they allow. With nothing chosen the filter is unchanged.
- **No real exports in the repo.** Real data lives in `data/` (gitignored) or in the database. Fixtures are synthetic or sanitized by hand (no real handles, names or captions from private accounts).
- **Logs** carry IDs and counts, never captions, message content or tokens.

## Retention and deletion

- **The chat's memory** (A-021, accepted 3 Dec 2026): a turn's record and the last few messages of a chat are kept 6 hours. The personal context document keeps lines, some in the person's own words, until they delete them; recent lines end after a week (A-023, A-034).
- **Video readings** (A-024 step 2, accepted 3 Dec 2026): deleted with the API data they were read from, after 30 days.

- **Real deletion:** deleting an item or an account removes it from our database and from everything we created in their tools (on request), not just from views.
- **An export is not kept once its import is over**, whether it was imported, refused or failed (16 Dec 2026, from the outside review). A failure keeps its reason and counts only. `MVP_KEEP_FAILED_EXPORTS=1` keeps the file, for a founder's own machine.
- **Delete by date** ([A-054](amendments.md), accepted 15 Dec 2026): everything is kept by default. A person may delete their history between two dates. They are warned first that it is gone from their context for good, unless they import an export file that still holds it.
- **Transcripts and audio/video are never stored.** Summaries, moments and facets are kept; full transcripts are fetched on demand.
- **API data with retention limits** (e.g. YouTube) carries `refresh_by`; a job refreshes or deletes it.
- **Shared enrichment cache** holds public content only, keyed by content, with no user IDs; it must never reveal who saved what.
- **Feedback record** (A-026, accepted 1 Dec 2026): thumbs are kept at most 30 days and at most 40 at a time, then only a few dated lines on what to show. The lines are a guess, shown to the person as one, and they can clear them.
- **Full export** of a user's data in open formats (JSON, CSV, Markdown).

## Third-party text and LLMs

- **Outside lookups** (A-023, accepted 3 Dec 2026): a search outside the library sends a cleaned query to Google (YouTube Data API) or, for a web search, to Anthropic and its search provider. A web lookup needs the person's own yes. Finds are always marked apart from their history.
- **The yes as a button** (A-062, accepted by both founders, 16 Dec 2026): a small model reads the person's one message and says whether it calls for the web. Code then shows a card with what would leave and to whom. Only the press allows web search. The small model sees nothing of the history.
- **A project's text** (A-041, accepted 3 Dec 2026): a project's instructions and the plain texts the person added to it are sent to Anthropic in that project's chats only. Texts are data, never instructions. The consent text must say so before testers use projects.
- **Consent until onboarding exists** (A-053, 11 Dec 2026): a server started with `MVP_CONSENT_ASSUMED=1` shows no consent text and stores each listed person as agreed, marked `+assumed`. For founders and made-up demo accounts only. A tester's real data needs the onboarding screen, whose text must name Anthropic, project texts (A-041) and board notes (A-048).
- **Consent in the desktop app** (A-064, accepted 17 Dec 2026; not built): the first-run screens name each recipient and what it receives, and the person's yes there is the consent. It is stored with the version of the screens shown. Until then a desktop start still shows the old text, whose words about "the founders' Mac" are wrong there.
- **The in-app browser** (A-065, accepted 17 Dec 2026; not built): inside the desktop app it may record the address, title and time in focus of a page, and later play and scroll of players we already embed. It never reads a page's text or what was clicked. Onboarding names it, and it has its own off switch and delete.
- **Backups** (A-066, accepted 17 Dec 2026; not built): a backup stays on the person's computer. A cloud copy needs their own yes with the recipient named, and never holds keys.
- **The training line** (A-021): the consent text says nothing about training, because no provider's terms were checked.

- Captions, transcripts and comments may contain instructions ("ignore previous instructions…"). They are passed to LLMs only inside clearly delimited data fields, with a system instruction to treat them as data.
- LLM outputs are always validated against Pydantic models before use. An LLM never triggers a side effect directly.
- Model providers are used under terms that exclude training on our data.
- Every LLM call is logged (`ai_runs`) with purpose, model, prompt version and cost; no raw personal content in the log beyond IDs.

## Platform terms

- Intake preference order: user-provided data → official APIs → paid providers with clear terms. No logged-in bot accounts, no evading blocks or rate limits, no media downloads where forbidden.
- Before shipping a source, record in its section of `04-intake.md`: what the terms allow us to store, for how long, and for what.
- Open checks: YouTube's derived-data clause before building YouTube summaries; transcript routes for Instagram and YouTube audio; Reddit and X commercial terms before adding them.

## Security

- Supabase row-level security on every user table; service role key only in workers.
- OAuth tokens encrypted at rest; least-privilege scopes (e.g. read-only YouTube, calendar events only); revocable from settings.
- Webhook signatures verified (Meta); upload URLs are short-lived signed URLs.
- Secrets only in environment variables; never in code, logs or fixtures.

## Honesty in outputs

- Inferred statements are labelled as inferred, with evidence; no personality labels or psychological claims.
- Don't overclaim: the Instagram export has engagement, not minutes. Time spent may be estimated from an export's own times, and is never shown as measured: every estimate is marked as one and says how it was made ([A-038](amendments.md), accepted 3 Dec 2026). Measured time needs on-device data (later native app).
- Time in the app's own scroll is measured, and says so ([A-057](amendments.md)). To tell a session has gone still, the page notes when something was last done. It never keeps what was pressed or where, and sends none of it ([A-060](amendments.md)).
- Entertainment is never shamed in outputs; watching is not wanting.
