# 07 · Privacy and safety

Trust is the positioning: the user's data is theirs. These rules are requirements, not preferences.

## Personal data

- **Minimum necessary.** Intake extracts only the export files and fields listed in `04-intake.md`.
- **DM messages:** only shared-post objects (link, share text, original owner, sender, time) and per-thread counts are kept. Message text is never stored, logged or sent to an LLM. Thread identifiers are salted hashes.
- **Friends:** posts by mutual follows and shares received from friends are counts only in every report, digest, log and eval. Their captions are never shown or sent to an LLM. The recipient of a friend share is not stored on the interaction. *(MVP 2, A-014)* The one exception: the person may turn on a list of friends' posts in their own History page, off by default, showing each post's link and its creator's handle only, never the caption. That list never reaches a digest, search, the tracker, a board's reading, an agent, a log or an eval.
- **Sensitive categories** (health, relationships, money) are tagged on item cards and hidden from agents and digests unless the user opts in.
- **No real exports in the repo.** Real data lives in `data/` (gitignored) or in the database. Fixtures are synthetic or sanitized by hand (no real handles, names or captions from private accounts).
- **Logs** carry IDs and counts, never captions, message content or tokens.

## Retention and deletion

- **Real deletion:** deleting an item or an account removes it from our database and from everything we created in their tools (on request), not just from views.
- **Transcripts and audio/video are never stored.** Summaries, moments and facets are kept; full transcripts are fetched on demand.
- **API data with retention limits** (e.g. YouTube) carries `refresh_by`; a job refreshes or deletes it.
- **Shared enrichment cache** holds public content only, keyed by content, with no user IDs; it must never reveal who saved what.
- **Full export** of a user's data in open formats (JSON, CSV, Markdown).
- **Backups** *(MVP 2, A-009)*: whole-database backups are kept for 7 days, so anything deleted is gone from them within 7 days. The personal context's change history and its daily snapshots are kept only as long as the user chooses in Settings (or not at all), and are deleted with the account.

## Third-party text and LLMs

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
- Don't overclaim: the Instagram export has engagement, not minutes. "Time spent" requires on-device data (later native app) and must not be estimated as if measured.
- Entertainment is never shamed in outputs; watching is not wanting.
- *(MVP 2, A-012)* The tracker's estimates (time, sessions, rabbit holes) say so where shown ("~"), and lose the "~" only when measured. Friends' posts are counted, never listed or shown as a channel.
- *(MVP 2, A-012)* The entertainment notice is off unless the person turns it on and sets the limit. It counts measured time only, describes without judging ("about 2h of entertainment today, past the 1h30 you set"), never blocks, never goes to anyone else, and is an ordinary rule they can pause or delete.
