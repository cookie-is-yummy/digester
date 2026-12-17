"""PROTOTYPE ONLY - the MVP's own records, in one SQLite file under MVP_HOME (outside git).

Kept: people (handle, library folder, timezone, consent), their rules (their request text and the spec), runs (counts,
verdicts, cost; no captions), deliveries (item IDs), feedback, pending confirmations, the last answer's item IDs
(for follow-ups and "👎 2"), the channel IDs of sent messages (for tapbacks), and requests the bot could not do.
"""
import json
import os
import re
import sqlite3
import threading
import time
from datetime import datetime, timedelta, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS people (handle TEXT PRIMARY KEY, name TEXT, library TEXT NOT NULL, timezone TEXT NOT NULL,
  consent_version TEXT, consent_at TEXT, paused INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS rules (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, text TEXT, spec TEXT NOT NULL,
  status TEXT NOT NULL, created_at TEXT, next_run_at TEXT, last_run_at TEXT);
CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT, rule_id INTEGER, kind TEXT, at TEXT,
  n_candidates INTEGER, n_picks INTEGER, n_dropped INTEGER, fits TEXT, cost_usd REAL, status TEXT, error TEXT,
  prompt_version TEXT, seconds REAL);
CREATE TABLE IF NOT EXISTS deliveries (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT, rule_id INTEGER, run_id INTEGER,
  item_id TEXT, pick_number INTEGER, at TEXT);
CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT, item_id TEXT, rule_id INTEGER,
  kind TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS pending (handle TEXT PRIMARY KEY, kind TEXT, payload TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS last_answer (handle TEXT PRIMARY KEY, run_id INTEGER, rule_id INTEGER, items TEXT,
  goal TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS sent (channel_ref TEXT PRIMARY KEY, handle TEXT, run_id INTEGER, at TEXT);
CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT, text TEXT, intent TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS inbound (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT, ref TEXT, handle TEXT, text TEXT,
  tapback TEXT, tapback_ref TEXT, received_at TEXT, status TEXT, intent TEXT, run_id INTEGER, reply_ref TEXT,
  error TEXT, seconds REAL);
CREATE UNIQUE INDEX IF NOT EXISTS inbound_ref ON inbound(channel, ref) WHERE ref IS NOT NULL;
CREATE TABLE IF NOT EXISTS todos (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, text TEXT NOT NULL,
  item_id TEXT, url TEXT, due_at TEXT, reminded_at TEXT, done_at TEXT, created_at TEXT, list TEXT DEFAULT 'todo',
  removed_at TEXT);
CREATE TABLE IF NOT EXISTS profile_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, text TEXT NOT NULL,
  at TEXT);
CREATE TABLE IF NOT EXISTS interp_cache (key TEXT PRIMARY KEY, handle TEXT, raw TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS facts (library TEXT NOT NULL, item_id TEXT NOT NULL, kind TEXT NOT NULL, lines TEXT NOT NULL,
  prompt_version TEXT, at TEXT, attempts INTEGER DEFAULT 1, source TEXT, PRIMARY KEY (library, item_id, kind));
CREATE TABLE IF NOT EXISTS answer_cache (key TEXT PRIMARY KEY, handle TEXT, raw TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS ranked_cache (key TEXT PRIMARY KEY, library TEXT, ids TEXT, mode TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS youtube_cache (video_id TEXT PRIMARY KEY, ok INTEGER, duration_s INTEGER, description TEXT,
  fetched_at TEXT);
CREATE TABLE IF NOT EXISTS answers (run_id INTEGER PRIMARY KEY, handle TEXT NOT NULL, rule_id INTEGER, goal TEXT,
  kind TEXT, parts TEXT, picks TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS action_log (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, run_id INTEGER,
  rule_id INTEGER, slot TEXT, action TEXT NOT NULL, status TEXT NOT NULL, ref TEXT, detail TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, kind TEXT NOT NULL,
  subject TEXT, path TEXT, via TEXT, run_id INTEGER, at TEXT);
CREATE TABLE IF NOT EXISTS outside_searches (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT, day TEXT NOT NULL,
  at TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS outside_cache (key TEXT PRIMARY KEY, results TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS profile_guess (key TEXT PRIMARY KEY, library TEXT, result TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS imports (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, at TEXT, status TEXT,
  sources TEXT, library TEXT, old_library TEXT, counts TEXT, new_counts TEXT, estimate_usd REAL, cost_usd REAL,
  error TEXT, seconds REAL);
-- mvp72 (step 6, A-038): one row per stage of an import (importjob.py). Counts, cost and time only.
CREATE TABLE IF NOT EXISTS import_stages (import_id INTEGER NOT NULL, handle TEXT NOT NULL, stage TEXT NOT NULL,
  status TEXT NOT NULL, done INTEGER, total INTEGER, estimate_usd REAL, cost_usd REAL, seconds REAL, note TEXT,
  started_at REAL, PRIMARY KEY (import_id, stage));
-- mvp72 (step 6, A-038): a session the app measured itself and sent (PUT /app/history/sessions/{id}): the person's
-- own record, in the app's shape. Estimated sessions are never here: they are a derived file of the library.
CREATE TABLE IF NOT EXISTS app_sessions (handle TEXT NOT NULL, id TEXT NOT NULL, started_at TEXT NOT NULL,
  record TEXT NOT NULL, at REAL NOT NULL, PRIMARY KEY (handle, id));
-- mvp78 (plan B4, A-043 Proposed): this server's own notes on a session the app sent: when its items last changed
-- (by this server's clock), when it ended (set once), and which of its items this server knows (never sent).
CREATE TABLE IF NOT EXISTS app_session_state (handle TEXT NOT NULL, id TEXT NOT NULL, active_at REAL NOT NULL,
  ended_at REAL, known TEXT, PRIMARY KEY (handle, id));
-- mvp78: a chat the person tied to a session, measured or estimated: their own, kept through a rebuild. started_at
-- is the session's start when it was tied, so an estimated session whose id changed can be found again.
CREATE TABLE IF NOT EXISTS session_chats (handle TEXT NOT NULL, session_id TEXT NOT NULL, chat_id TEXT NOT NULL,
  started_at TEXT NOT NULL, at REAL NOT NULL, PRIMARY KEY (handle, session_id, chat_id));
-- round 9, slice A (DESIGN.md section 16.A): an email the bot wrote for the person to someone else. to_addr, to_name,
-- subject, body and parts are cleared 7 days after done_at; to_domain and status stay (for "what did you do for me").
CREATE TABLE IF NOT EXISTS drafts (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, kind TEXT NOT NULL,
  route TEXT, to_addr TEXT, to_name TEXT, to_domain TEXT, subject TEXT, body TEXT, version INTEGER DEFAULT 0,
  text_hash TEXT, sources TEXT, parts TEXT, status TEXT NOT NULL, ref TEXT, shown_at TEXT, created_at TEXT,
  done_at TEXT, job TEXT, sent_at TEXT);
-- round 9, slice B (DESIGN.md section 16.B): the cancel helper; no amounts, no account numbers
CREATE TABLE IF NOT EXISTS cancellations (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, merchant_key TEXT,
  route TEXT, status TEXT NOT NULL, check_rule_id INTEGER, draft_id INTEGER, created_at TEXT, updated_at TEXT);
-- round 9, slice D (C3, DESIGN.md section 16.D): an outside place per person, and what the bot made there (ids only,
-- never a title or a body)
CREATE TABLE IF NOT EXISTS connections (handle TEXT NOT NULL, connector TEXT NOT NULL, status TEXT NOT NULL,
  fails INTEGER DEFAULT 0, last_error TEXT, created_at TEXT, checked_at TEXT, PRIMARY KEY (handle, connector));
CREATE TABLE IF NOT EXISTS placements (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, connector TEXT NOT NULL,
  action TEXT NOT NULL, remote_id TEXT NOT NULL, run_id INTEGER, idem TEXT, created_at TEXT, removed_at TEXT);
-- round 10, slice K (DESIGN.md section 17.K): a rule's standing yes to add to one of the person's own apps (slice G
-- writes the logic). status: active | paused (failures in a row) | ended (end_reason says why). No titles, no tokens.
CREATE TABLE IF NOT EXISTS grants (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, rule_id INTEGER NOT NULL,
  connector TEXT NOT NULL, action TEXT NOT NULL, target TEXT, per_run INTEGER NOT NULL, per_day INTEGER NOT NULL,
  scope_hash TEXT NOT NULL, status TEXT NOT NULL, fails INTEGER DEFAULT 0, created_at TEXT, ended_at TEXT,
  end_reason TEXT);
-- round 10, slice S (DESIGN.md section 17.S): what the person said about a reel's caption and its video (core data,
-- never regenerated). kind: mismatch | match_ok; source: words | thumbs. creator: the account (a public handle);
-- fp: the caption's fingerprint (a hash, never its words).
CREATE TABLE IF NOT EXISTS caption_feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL,
  item_id TEXT NOT NULL, creator TEXT, fp TEXT, kind TEXT NOT NULL, source TEXT, at TEXT);
-- ---------- round 10, slice V (DESIGN.md section 17.V; A-016, Proposed): the browser that cancels ----------
-- a person's OK for the bot to press buttons on one merchant's site (revoked_at ends it), and one row per browser run:
-- counts, the last button's name and the hash the yes bound to, and at most 200 characters of the merchant's own
-- outcome sentence. Never a field value, a keystroke, a cookie, a picture or any other page text.
CREATE TABLE IF NOT EXISTS site_grants (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, site_key TEXT NOT NULL,
  granted_at TEXT, warning_version INTEGER, revoked_at TEXT);
CREATE TABLE IF NOT EXISTS browser_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, handle TEXT NOT NULL, site_key TEXT,
  cancellation_id INTEGER, host TEXT, status TEXT NOT NULL, presses INTEGER DEFAULT 0, refusals INTEGER DEFAULT 0,
  walls INTEGER DEFAULT 0, flags INTEGER DEFAULT 0, aborted INTEGER DEFAULT 0, seconds REAL, final_name TEXT,
  final_hash TEXT, outcome_quote TEXT, end_date TEXT, started_at TEXT, ended_at TEXT);
-- ---------- end round 10, slice V ----------
"""


# Columns added after the first build, each with a guarded ALTER TABLE so older stores still load.
ADDED_COLUMNS = [
    ("rules", "slot_at TEXT"),           # the time of the slot a rule is due for (next_run_at also holds retries and holds)
    ("rules", "paused_until TEXT"),      # a paused rule resumes at this UTC time ("pause it until Monday")
    ("rules", "skip_count INTEGER DEFAULT 0"),   # "skip the next two": the next N due sends are skipped and recorded
    ("rules", "skip_dates TEXT"),        # JSON list of local dates whose sends are skipped ("not on the 26th")
    ("people", "quiet TEXT"),            # JSON list of up to 4 quiet blocks; NULL = the default 22:00 to 08:00
    ("people", "snooze_until TEXT"),     # timed sends before this UTC time are skipped and recorded as 'snoozed'
    ("people", "tz_revert_to TEXT"),     # a temporary time zone: switch back to this zone ...
    ("people", "tz_revert_at TEXT"),     # ... at this UTC time
    ("runs", "lang TEXT"),               # the language the person wrote in, when it was not English (section 11)
    ("people", "direction TEXT"),        # what they are working toward, in their own words (filled by the profile slice)
    ("people", "prefs TEXT"),            # JSON: exclude_kinds, exclude_platforms, ... (filled by the profile slice)
    ("sent", "part INTEGER"),            # which part of a reply this channel message was (0 = the first)
    ("runs", "dropped TEXT"),            # JSON: what the checks removed, by reason (counts only)
    ("runs", "steps TEXT"),              # JSON: seconds per step (search, youtube, compose, extract) and cache hits
    ("people", "email TEXT"),            # the person's own address (slice 4), set by text; NULL = none
    ("people", "email_verified_at TEXT"),  # when they texted back the code sent to it; NULL = not confirmed
    ("people", "imported_from TEXT"),    # slice 5: the people.json library an import replaced (kept at the next start)
    ("imports", "work TEXT"),            # slice 5: an import's working folder, so a restart can put its files back
    ("answers", "spec TEXT"),            # round 8 (BN5): the spec an answer ran with (NULL in rows kept before)
    ("people", "profile TEXT"),          # slice 6: JSON {"interests": [...], "build", "guessed_at"} (profile.py)
    ("rules", "number INTEGER"),         # review fix X1 (experience): the rule's number for its person ("stop 3"),
                                         # given when it is made and never reused, so a finished rule shifts nothing
    ("youtube_cache", "published_at TEXT"),   # round 7, finding 91: snippet.publishedAt (NULL in rows fetched before)
    ("todos", "overdue_at TEXT"),        # round 8: when the one nudge about a to-do past its due time went out
    # ---------- round 10, slice K ----------
    ("placements", "route TEXT"),        # the action that made it ("todoist.add", "todoist.mcp_add"); NULL before
    ("placements", "rule_id INTEGER"),   # the rule whose run made it under a grant (slice G); NULL for a one-off
    ("youtube_cache", "channel_id TEXT"),   # videos.list snippet.channelId, for "that channel" (slice Y)
    # ---------- end round 10, slice K ----------
]


def numbered(rules):
    """(number, rule) pairs: each rule's own number (review fix X1, experience), or its place in the list for a rule
    given without one (the rule evaluation set's made-up rules)."""
    return [(r.get("number") or i, r) for i, r in enumerate(rules, 1)]


def by_number(rules, n):
    """The rule the person calls number n, or None."""
    return next((r for k, r in numbered(rules) if k == n), None) if n is not None else None


def number_of(rules, rule_id, default=None):
    """The number the person knows the rule by."""
    return next((k for k, r in numbered(rules) if r["id"] == rule_id), default)


def now_iso(dt=None):
    return (dt or datetime.now(timezone.utc)).astimezone(timezone.utc).isoformat(timespec="seconds")


_LIST_LINE = re.compile(r"^\s*(?:•\s*|\d+\.\s+)(.*)$")
_LABEL_LINE = re.compile(r"^[^\W\d_][\w ]{1,30} \(\d+\):$")


def _scrub_parts(parts, cut):
    """A kept answer's text without the detail lines in `cut` (lines read from a YouTube description, which may be
    kept 30 days at most), and without a label left with no lines under it."""
    out = []
    for p in parts:
        if not isinstance(p, dict) or p.get("type") != "text":
            out.append(p)
            continue
        kept = []
        for line in str(p.get("text") or "").split("\n"):
            m = _LIST_LINE.match(line)
            if m and m.group(1).strip() in cut:
                continue
            kept.append(line)
        lines = [x for i, x in enumerate(kept)
                 if not (_LABEL_LINE.match(x) and not (i + 1 < len(kept) and _LIST_LINE.match(kept[i + 1])))]
        out.append(dict(p, text="\n".join(lines)))
    return out


class Store:
    def __init__(self, path):
        self.path = os.path.abspath(path)
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        with self.lock:
            self.db.executescript(SCHEMA)
            for table, column in ADDED_COLUMNS:  # stores made by earlier builds gain these columns
                try:
                    self.db.execute(f"ALTER TABLE {table} ADD COLUMN {column}")
                except sqlite3.OperationalError:
                    pass  # already there
            self._number_rules()
            self.db.commit()

    def _number_rules(self):
        """Rules without a number get one (a store from an older build): the person's active and paused rules keep the
        numbers they were shown (their places in the list), the others come after; later rules continue from the top."""
        with self.lock:
            rows = self.db.execute("SELECT id, handle, status FROM rules WHERE number IS NULL ORDER BY id").fetchall()
            for handle in dict.fromkeys(r["handle"] for r in rows):
                top = self.db.execute("SELECT COALESCE(MAX(number), 0) FROM rules WHERE handle=?", (handle,)).fetchone()[0]
                mine = [r for r in rows if r["handle"] == handle]
                if not top:
                    mine = [r for r in mine if r["status"] in ("active", "paused")] + \
                           [r for r in mine if r["status"] not in ("active", "paused")]
                for k, r in enumerate(mine, top + 1):
                    self.db.execute("UPDATE rules SET number=? WHERE id=?", (k, r["id"]))
            if rows:
                self.db.commit()

    def x(self, sql, args=()):
        with self.lock:
            cur = self.db.execute(sql, args)
            self.db.commit()
            return cur

    # ---------- mvp72 (step 6): the stages of an import ----------
    def stage_put(self, import_id, handle, stage, **fields):
        """Sets fields of one stage's row (made if it is not there). Only the fields given change."""
        cols = ("status", "done", "total", "estimate_usd", "cost_usd", "seconds", "note", "started_at")
        vals = {k: v for k, v in fields.items() if k in cols}
        with self.lock:
            self.db.execute("INSERT OR IGNORE INTO import_stages(import_id,handle,stage,status) VALUES(?,?,?,?)",
                            (import_id, handle, stage, vals.get("status") or "pending"))
            if vals:
                self.db.execute(f"UPDATE import_stages SET {', '.join(k + '=?' for k in vals)} "
                                "WHERE import_id=? AND stage=?", (*vals.values(), import_id, stage))
            self.db.commit()

    def stages(self, import_id):
        return {r["stage"]: r for r in self.q("SELECT * FROM import_stages WHERE import_id=?", (import_id,))}

    def imports_of(self, handle, limit=5):
        return self.q("SELECT * FROM imports WHERE handle=? ORDER BY id DESC LIMIT ?", (handle, limit))

    def app_session_put(self, handle, ident, started_at, record):
        self.x("INSERT OR REPLACE INTO app_sessions(handle,id,started_at,record,at) VALUES(?,?,?,?,?)",
               (handle, ident, started_at, record, time.time()))

    def app_session(self, handle, ident):
        return self.one("SELECT * FROM app_sessions WHERE handle=? AND id=?", (handle, ident))

    def app_sessions(self, handle):
        return self.q("SELECT id, started_at FROM app_sessions WHERE handle=?", (handle,))

    def app_sessions_marks(self, handle):
        """-> {id: when it was last kept}, for the history's event stream (mvp75)."""
        return {r["id"]: r["at"] for r in self.q("SELECT id, at FROM app_sessions WHERE handle=?", (handle,))}

    # ---------- mvp78 (plan B4): a session that runs, ends once, and the chats tied to it ----------
    def app_session_state(self, handle, ident):
        return self.one("SELECT * FROM app_session_state WHERE handle=? AND id=?", (handle, ident))

    def app_session_states(self, handle):
        return {r["id"]: r for r in self.q("SELECT * FROM app_session_state WHERE handle=?", (handle,))}

    def app_session_active(self, handle, ident, at, known, started_at=None, record=None):
        """The session's items changed at `at`. Never moves one that has ended. With `record`, the session's row
        is written in the same step, so nothing reads the row without its notes."""
        with self.lock:
            if record is not None:
                self.db.execute("INSERT OR REPLACE INTO app_sessions(handle,id,started_at,record,at) "
                                "VALUES(?,?,?,?,?)", (handle, ident, started_at, record, time.time()))
            self.db.execute("INSERT OR IGNORE INTO app_session_state(handle,id,active_at) VALUES(?,?,?)",
                            (handle, ident, at))
            self.db.execute("UPDATE app_session_state SET active_at=?, known=? WHERE handle=? AND id=? "
                            "AND ended_at IS NULL", (at, known, handle, ident))
            self.db.commit()

    def app_sessions_end(self, before, handle=None):
        """Every running session whose items last changed at or before `before` ends now, once: its end is the
        time of that last change. -> the rows that ended in this call (no row is ever returned twice)."""
        with self.lock:
            # a session kept before this server took notes on them: its last write stands for its last change
            self.db.execute("INSERT OR IGNORE INTO app_session_state(handle,id,active_at) "
                            "SELECT handle, id, at FROM app_sessions" + (" WHERE handle=?" if handle else ""),
                            (handle,) if handle else ())
            sql = "SELECT handle, id, active_at FROM app_session_state WHERE ended_at IS NULL AND active_at<=?"
            args = [before]
            if handle is not None:
                sql, args = sql + " AND handle=?", args + [handle]
            rows = [dict(r) for r in self.db.execute(sql, args).fetchall()]
            for r in rows:
                self.db.execute("UPDATE app_session_state SET ended_at=active_at WHERE handle=? AND id=? "
                                "AND ended_at IS NULL", (r["handle"], r["id"]))
            self.db.commit()
            return rows

    def app_session_end_one(self, handle, ident, at, exact=False):
        """The app ended this session itself (A-043, the founder's answer of 3 Dec). -> True when it ended in this
        call; False when it had ended already or is not there. Its end is `at`, never earlier than its last change."""
        with self.lock:
            self.db.execute("INSERT OR IGNORE INTO app_session_state(handle,id,active_at) "
                            "SELECT handle, id, at FROM app_sessions WHERE handle=? AND id=?", (handle, ident))
            # exact (A-060): the app says when it went still, which is before the last thing it sent
            n = self.db.execute("UPDATE app_session_state SET ended_at=" + ("?" if exact else "MAX(active_at, ?)")
                                + " WHERE handle=? AND id=? AND ended_at IS NULL", (at, handle, ident)).rowcount
            self.db.commit()
            return n > 0

    def app_session_delete(self, handle, ident):
        with self.lock:
            n = self.db.execute("DELETE FROM app_sessions WHERE handle=? AND id=?", (handle, ident)).rowcount
            self.db.execute("DELETE FROM app_session_state WHERE handle=? AND id=?", (handle, ident))
            self.db.execute("DELETE FROM session_chats WHERE handle=? AND session_id=?", (handle, ident))
            self.db.commit()
            return n > 0

    def session_chats(self, handle, session_id=None):
        if session_id is None:
            return self.q("SELECT * FROM session_chats WHERE handle=? ORDER BY at, chat_id", (handle,))
        return self.q("SELECT * FROM session_chats WHERE handle=? AND session_id=? ORDER BY at, chat_id",
                      (handle, session_id))

    def session_chat_put(self, handle, session_id, chat_id, started_at):
        self.x("INSERT OR IGNORE INTO session_chats(handle,session_id,chat_id,started_at,at) VALUES(?,?,?,?,?)",
               (handle, session_id, chat_id, started_at, time.time()))

    def session_chat_delete(self, handle, session_id, chat_id):
        return self.x("DELETE FROM session_chats WHERE handle=? AND session_id=? AND chat_id=?",
                      (handle, session_id, chat_id)).rowcount > 0

    def session_chat_move(self, handle, old, chat_id, new):
        """A tie made under an estimated session's old id now names the session it follows."""
        with self.lock:
            self.db.execute("UPDATE OR IGNORE session_chats SET session_id=? WHERE handle=? AND session_id=? "
                            "AND chat_id=?", (new, handle, old, chat_id))
            self.db.execute("DELETE FROM session_chats WHERE handle=? AND session_id=? AND chat_id=?",
                            (handle, old, chat_id))
            self.db.commit()

    def session_chats_gone(self, handle, chats):
        for c in chats:
            self.x("DELETE FROM session_chats WHERE handle=? AND chat_id=?", (handle, c))

    def app_sessions_count(self, handle):
        return self.one("SELECT COUNT(*) AS n FROM app_sessions WHERE handle=?", (handle,))["n"]

    def q(self, sql, args=()):
        with self.lock:
            return [dict(r) for r in self.db.execute(sql, args).fetchall()]

    def one(self, sql, args=()):
        rows = self.q(sql, args)
        return rows[0] if rows else None

    # people
    def upsert_person(self, handle, name, library, tz):
        """The time zone is set once: after that the person changes it by text. A library switched by an import (slice
        5) is kept while people.json still names the library it replaced; a different library there wins."""
        self.x("INSERT INTO people(handle,name,library,timezone,created_at) VALUES(?,?,?,?,?) "
               "ON CONFLICT(handle) DO UPDATE SET name=excluded.name, library=CASE WHEN people.imported_from IS NOT "
               "NULL AND people.imported_from=excluded.library THEN people.library ELSE excluded.library END, "
               "imported_from=CASE WHEN people.imported_from=excluded.library THEN people.imported_from ELSE NULL END",
               (handle, name, library, tz, now_iso()))

    def switch_library(self, handle, library):
        """An import built a new library for the person: use it from now on (the old folder is kept)."""
        self.x("UPDATE people SET imported_from=COALESCE(imported_from, library), library=? WHERE handle=?",
               (library, handle))

    def person(self, handle):
        return self.one("SELECT * FROM people WHERE handle=?", (handle,))

    def set_consent(self, handle, version):
        self.x("UPDATE people SET consent_version=?, consent_at=? WHERE handle=?", (version, now_iso(), handle))

    def set_timezone(self, handle, tz, revert_to=None, revert_at=None):
        """A plain change clears any planned switch back; with revert_to and revert_at (UTC) the change is temporary."""
        self.x("UPDATE people SET timezone=?, tz_revert_to=?, tz_revert_at=? WHERE handle=?",
               (tz, revert_to, now_iso(revert_at) if revert_at else None, handle))

    def timezone_reverts_due(self, now):
        return self.q("SELECT * FROM people WHERE tz_revert_at IS NOT NULL AND tz_revert_at<=?", (now_iso(now),))

    def quiet(self, handle):
        """The person's quiet blocks as dicts ({start, end, days}); the default when none are set."""
        from .schema import quiet_blocks
        r = self.one("SELECT quiet FROM people WHERE handle=?", (handle,))
        raw = json.loads(r["quiet"]) if r and r["quiet"] else None
        return [b.model_dump(exclude_defaults=True) for b in quiet_blocks(raw)]

    def set_quiet(self, handle, blocks):
        """Up to 4 blocks, validated; None restores the default."""
        from .schema import quiet_blocks
        value = None if blocks is None else json.dumps([b.model_dump(exclude_defaults=True) for b in quiet_blocks(blocks)])
        self.x("UPDATE people SET quiet=? WHERE handle=?", (value, handle))

    def set_snooze(self, handle, until=None):
        """'I'm away until the 20th': timed sends before `until` (aware datetime) are skipped. None clears it."""
        self.x("UPDATE people SET snooze_until=? WHERE handle=?", (now_iso(until) if until else None, handle))

    # rules
    def add_rule(self, handle, text, spec, status, next_run_at, created_at=None):
        with self.lock:   # the next number for this person; a stopped or finished rule's number is never given again
            self._number_rules()
            top = self.db.execute("SELECT COALESCE(MAX(number), 0) FROM rules WHERE handle=?", (handle,)).fetchone()[0]
            cur = self.x("INSERT INTO rules(handle,text,spec,status,created_at,next_run_at,slot_at,number) "
                         "VALUES(?,?,?,?,?,?,?,?)", (handle, text, json.dumps(spec), status, created_at or now_iso(),
                                                     next_run_at, next_run_at, top + 1))
            return cur.lastrowid

    @staticmethod
    def _rule_row(r):
        r["spec"] = json.loads(r["spec"])
        r["skip_dates"] = json.loads(r.get("skip_dates") or "[]")
        r["skip_count"] = r.get("skip_count") or 0
        return r

    def rules(self, handle, statuses=("active", "paused")):
        marks = ",".join("?" * len(statuses))
        rows = self.q(f"SELECT * FROM rules WHERE handle=? AND status IN ({marks}) ORDER BY id", (handle, *statuses))
        if any(r.get("number") is None for r in rows):   # a row written without one
            self._number_rules()
            rows = self.q(f"SELECT * FROM rules WHERE handle=? AND status IN ({marks}) ORDER BY id", (handle, *statuses))
        return [self._rule_row(r) for r in rows]

    def rule_number(self, handle, rule_id):
        """The number the person knows a rule by (any status)."""
        r = self.one("SELECT number FROM rules WHERE id=? AND handle=?", (rule_id, handle))
        if r and r["number"] is None:
            self._number_rules()
            r = self.one("SELECT number FROM rules WHERE id=? AND handle=?", (rule_id, handle))
        return r["number"] if r else None

    def rule(self, rule_id):
        r = self.one("SELECT * FROM rules WHERE id=?", (rule_id,))
        return self._rule_row(r) if r else None

    def rule_runs(self, handle, rule_id, kinds, limit=20, before=None, skip=()):
        """mvp69: this person's runs of one rule, newest first; `before`: only runs older than this run id; `skip`:
        statuses that are not runs at all (a slot that passed while the rule was paused)."""
        marks = ",".join("?" * len(kinds))
        sql, args = f"SELECT * FROM runs WHERE handle=? AND rule_id=? AND kind IN ({marks})", [handle, rule_id, *kinds]
        if skip:
            sql += f" AND (status IS NULL OR status NOT IN ({','.join('?' * len(skip))}))"
            args += list(skip)
        if before is not None:
            sql, args = sql + " AND id<?", args + [before]
        return self.q(sql + " ORDER BY id DESC LIMIT ?", (*args, int(limit)))

    def run_of_rule(self, handle, rule_id, run_id):
        return self.one("SELECT * FROM runs WHERE id=? AND handle=? AND rule_id=?", (run_id, handle, rule_id))

    def update_rule(self, rule_id, **fields):
        if "spec" in fields:
            fields["spec"] = json.dumps(fields["spec"])
        sets = ", ".join(f"{k}=?" for k in fields)
        self.x(f"UPDATE rules SET {sets} WHERE id=?", (*fields.values(), rule_id))

    def set_slot(self, rule_id, next_run_at, status):
        """A rule's next real send time (or None). Retries and holds change next_run_at only, through update_rule."""
        self.x("UPDATE rules SET next_run_at=?, slot_at=?, status=? WHERE id=?", (next_run_at, next_run_at, status, rule_id))

    def due_rules(self, now):
        rows = self.q("SELECT * FROM rules WHERE status='active' AND next_run_at IS NOT NULL AND next_run_at<=? "
                      "ORDER BY next_run_at", (now_iso(now),))
        return [self._rule_row(r) for r in rows]

    def pause_rule(self, rule_id, until=None):
        """Paused; with `until` (aware datetime) the scheduler resumes it then."""
        self.x("UPDATE rules SET status='paused', paused_until=? WHERE id=?", (now_iso(until) if until else None, rule_id))

    def rules_to_resume(self, now):
        rows = self.q("SELECT * FROM rules WHERE status='paused' AND paused_until IS NOT NULL AND paused_until<=? "
                      "ORDER BY id", (now_iso(now),))
        return [self._rule_row(r) for r in rows]

    def skip(self, rule_id, count=0, dates=()):
        """'Skip the next two' adds to the count; 'not on the 26th' adds local dates. The scheduler consumes them."""
        with self.lock:
            r = self.rule(rule_id)
            if not r:
                return
            kept = sorted(set(r["skip_dates"]) | set(dates))
            self.x("UPDATE rules SET skip_count=?, skip_dates=? WHERE id=?",
                   ((r["skip_count"] or 0) + count, json.dumps(kept) if kept else None, rule_id))

    def consume_skip(self, rule_id, local_date):
        """At a due send: 'date' if its local date (YYYY-MM-DD) is skipped, else 'count' if a counted skip is left,
        else None. A skipped date covers every send on that day ("not on the 26th" with a rule that sends twice a
        day), so it is kept until the day has passed; a counted skip is used up."""
        with self.lock:
            r = self.rule(rule_id)
            if not r:
                return None
            dates = [d for d in r["skip_dates"] if d >= local_date]
            reason = None
            if local_date in dates:
                reason = "date"
            count = r["skip_count"]
            if reason is None and count > 0:
                count, reason = count - 1, "count"
            self.x("UPDATE rules SET skip_count=?, skip_dates=? WHERE id=?",
                   (count, json.dumps(dates) if dates else None, rule_id))
            return reason

    # runs and deliveries
    def add_run(self, **f):
        f.setdefault("at", now_iso())
        keys = ",".join(f)
        cur = self.x(f"INSERT INTO runs({keys}) VALUES({','.join('?' * len(f))})", tuple(
            json.dumps(v) if isinstance(v, (list, dict)) else v for v in f.values()))
        return cur.lastrowid

    def add_delivery(self, handle, rule_id, run_id, item_id, pick_number, at=None):
        self.x("INSERT INTO deliveries(handle,rule_id,run_id,item_id,pick_number,at) VALUES(?,?,?,?,?,?)",
               (handle, rule_id, run_id, item_id, pick_number, now_iso(at)))

    def delivered(self, rule_id):
        return {r["item_id"] for r in self.q("SELECT item_id FROM deliveries WHERE rule_id=?", (rule_id,))}

    def scheduled_today(self, handle, day_start_utc):
        r = self.one("SELECT COUNT(*) n FROM runs WHERE handle=? AND kind IN ('scheduled','todo') AND status IN "
                     "('sent','none_sent','sending','unknown') AND at>=?",
                     (handle, now_iso(day_start_utc)))
        return r["n"] if r else 0

    # feedback
    def add_feedback(self, handle, item_id, rule_id, kind):
        self.x("INSERT INTO feedback(handle,item_id,rule_id,kind,at) VALUES(?,?,?,?,?)",
               (handle, item_id, rule_id, kind, now_iso()))

    def disliked(self, handle):
        """Items never to be sent again: 👎, 'hide' and 'done' ("made it": slice 6); round 10, slice S: and a reel the
        person said had nothing to do with its caption (unless they later said it was fine)."""
        out = {r["item_id"] for r in self.q("SELECT item_id FROM feedback WHERE handle=? AND kind IN "
                                            "('down','hide','done')", (handle,))}
        said = {}
        for r in self.caption_feedback(handle):
            said[r["item_id"]] = r["kind"]
        return out | {i for i, k in said.items() if k == "mismatch"}

    def feedback_for_rule(self, rule_id):
        return self.q("SELECT item_id, kind FROM feedback WHERE rule_id=? ORDER BY id", (rule_id,))

    # conversation state
    def set_pending(self, handle, kind, payload, at=None):
        self.x("INSERT INTO pending(handle,kind,payload,at) VALUES(?,?,?,?) ON CONFLICT(handle) DO UPDATE SET "
               "kind=excluded.kind, payload=excluded.payload, at=excluded.at",
               (handle, kind, json.dumps(payload), now_iso(at)))

    def pending(self, handle):
        r = self.one("SELECT * FROM pending WHERE handle=?", (handle,))
        if r:
            r["payload"] = json.loads(r["payload"])
        return r

    def clear_pending(self, handle):
        self.x("DELETE FROM pending WHERE handle=?", (handle,))

    def set_last_answer(self, handle, run_id, rule_id, items, goal):
        self.x("INSERT INTO last_answer(handle,run_id,rule_id,items,goal,at) VALUES(?,?,?,?,?,?) ON CONFLICT(handle) "
               "DO UPDATE SET run_id=excluded.run_id, rule_id=excluded.rule_id, items=excluded.items, "
               "goal=excluded.goal, at=excluded.at", (handle, run_id, rule_id, json.dumps(items), goal, now_iso()))

    def put_back_last_answer(self, handle, row):
        """mvp89: the row as it was before a run nobody asked for in their chat (a task's): its own time kept."""
        if row is None:
            self.x("DELETE FROM last_answer WHERE handle=?", (handle,))
            return
        self.x("INSERT OR REPLACE INTO last_answer(handle,run_id,rule_id,items,goal,at) VALUES(?,?,?,?,?,?)",
               (handle, row["run_id"], row["rule_id"], json.dumps(row["items"]), row["goal"], row["at"]))

    def last_answer(self, handle):
        r = self.one("SELECT * FROM last_answer WHERE handle=?", (handle,))
        if r:
            r["items"] = json.loads(r["items"])
        return r

    def record_sent(self, channel_ref, handle, run_id, part=None):
        """Every message a reply was sent as (a text part, a link part) is recorded, so a reaction on any of them maps to
        the run."""
        if channel_ref:
            self.x("INSERT OR REPLACE INTO sent(channel_ref,handle,run_id,at,part) VALUES(?,?,?,?,?)",
                   (str(channel_ref), handle, run_id, now_iso(), part))

    def run_for_ref(self, channel_ref):
        r = self.one("SELECT run_id FROM sent WHERE channel_ref=?", (str(channel_ref),))
        return r["run_id"] if r else None

    def items_of_run(self, run_id):
        return self.q("SELECT item_id, rule_id, pick_number FROM deliveries WHERE run_id=? ORDER BY pick_number", (run_id,))

    # to-dos (DESIGN.md sections 2 and 11)
    def add_todo(self, handle, text, list_name="todo", item_id=None, url=None, due_at=None, at=None):
        cur = self.x("INSERT INTO todos(handle,text,item_id,url,due_at,created_at,list) VALUES(?,?,?,?,?,?,?)",
                     (handle, text[:200], item_id, url, now_iso(due_at) if due_at else None, now_iso(at), list_name or "todo"))
        return cur.lastrowid

    def todos(self, handle):
        """Open to-dos in the order they are numbered to the person: the default list first, then the others by name,
        oldest first within a list. One numbering across all lists, so "done 3" always means the same to-do."""
        return self.q("SELECT * FROM todos WHERE handle=? AND done_at IS NULL AND removed_at IS NULL "
                      "ORDER BY CASE WHEN COALESCE(list,'todo')='todo' THEN 0 ELSE 1 END, list, id", (handle,))

    def todo(self, todo_id):
        return self.one("SELECT * FROM todos WHERE id=?", (todo_id,))

    def update_todo(self, todo_id, **fields):
        sets = ", ".join(f"{k}=?" for k in fields)
        self.x(f"UPDATE todos SET {sets} WHERE id=?", (*fields.values(), todo_id))

    def overdue_todos(self, due_before, due_after):
        """Round 8: open to-dos due between `due_after` and `due_before` (UTC) that have had no overdue nudge."""
        return self.q("SELECT * FROM todos WHERE due_at IS NOT NULL AND due_at<=? AND due_at>=? AND overdue_at IS NULL "
                      "AND done_at IS NULL AND removed_at IS NULL ORDER BY due_at",
                      (now_iso(due_before), now_iso(due_after)))

    def due_todos(self, now):
        return self.q("SELECT * FROM todos WHERE due_at IS NOT NULL AND due_at<=? AND reminded_at IS NULL "
                      "AND done_at IS NULL AND removed_at IS NULL ORDER BY due_at", (now_iso(now),))

    # what the person said about themselves, kept for the profile (DESIGN.md sections 5 and 11)
    def add_profile_note(self, handle, text, at=None):
        self.x("INSERT INTO profile_notes(handle,text,at) VALUES(?,?,?)", (handle, text[:300], now_iso(at)))

    def profile_notes(self, handle, limit=10):
        rows = self.q("SELECT text FROM profile_notes WHERE handle=? ORDER BY id DESC LIMIT ?", (handle, limit))
        return [r["text"] for r in reversed(rows)]

    # the person's context for the composer and retrieval (DESIGN.md sections 5 and 11)
    def person_context(self, handle):
        """{"direction": str|None, "notes": [str], "prefs": dict}. The profile slice fills direction and prefs; what
        the person said about themselves (profile_notes) is used as it is until then."""
        r = self.one("SELECT direction, prefs FROM people WHERE handle=?", (handle,)) or {}
        try:
            prefs = json.loads(r.get("prefs") or "{}")
        except ValueError:
            prefs = {}
        return {"direction": r.get("direction"), "notes": self.profile_notes(handle),
                "prefs": prefs if isinstance(prefs, dict) else {}}

    def set_prefs(self, handle, **prefs):
        cur = self.person_context(handle)["prefs"]
        cur.update(prefs)
        self.x("UPDATE people SET prefs=? WHERE handle=?", (json.dumps(cur), handle))

    # the profile (slice 6, profile.py): interests, direction and prefs live on the people row
    def profile_data(self, handle):
        """{"interests": [...], ...} as stored; {} when nothing is stored (or the column holds something else)."""
        r = self.one("SELECT profile FROM people WHERE handle=?", (handle,)) or {}
        try:
            data = json.loads(r.get("profile") or "{}")
        except ValueError:
            data = {}
        return data if isinstance(data, dict) else {}

    def set_profile_data(self, handle, data):
        self.x("UPDATE people SET profile=? WHERE handle=?", (json.dumps(data), handle))

    def set_direction(self, handle, text):
        self.x("UPDATE people SET direction=? WHERE handle=?", (text, handle))

    def drop_profile_notes(self, handle, ids):
        for i in ids:
            self.x("DELETE FROM profile_notes WHERE handle=? AND id=?", (handle, i))

    def profile_note_rows(self, handle, limit=10):
        rows = self.q("SELECT id, text FROM profile_notes WHERE handle=? ORDER BY id DESC LIMIT ?", (handle, limit))
        return list(reversed(rows))

    # details found in an item's own text (DESIGN.md section 4): found once, reused always
    def facts_get(self, library, item_id, kinds, final_only=True, since=None, empty_source=None):
        """{kind: lines} for the kinds held. An empty result counts only after two attempts (final_only), and, with
        `empty_source`, only when it was read from that source (a title alone says nothing about a description). Rows
        from YouTube API text older than `since` are not used (that text is kept at most 30 days)."""
        marks = ",".join("?" * len(kinds))
        rows = self.q(f"SELECT kind, lines, attempts, source, at FROM facts WHERE library=? AND item_id=? AND kind IN ({marks})",
                      (library, item_id, *kinds))
        out = {}
        for r in rows:
            if since and r["source"] == "youtube_api" and (r["at"] or "") < since:
                continue
            lines = json.loads(r["lines"])
            if not lines and empty_source and r["source"] != empty_source:
                continue
            if lines or not final_only or (r["attempts"] or 0) >= 2:
                out[r["kind"]] = lines
        return out

    def facts_attempts(self, library, item_id, kind, source=None):
        """Empty attempts so far (from the same source, when given)."""
        r = self.one("SELECT attempts, lines, source FROM facts WHERE library=? AND item_id=? AND kind=?",
                     (library, item_id, kind))
        if not r or r["lines"] != "[]" or (source and r["source"] != source):
            return 0
        return r["attempts"] or 0

    def facts_put(self, library, item_id, kind, lines, prompt_version, attempts=1, source="caption", at=None):
        self.x("INSERT OR REPLACE INTO facts(library,item_id,kind,lines,prompt_version,at,attempts,source) "
               "VALUES(?,?,?,?,?,?,?,?)", (library, item_id, kind, json.dumps(lines), prompt_version, now_iso(at),
                                          attempts, source))

    def purge_youtube(self, before):
        """YouTube API data and anything derived from it, older than `before` (ISO), is deleted: the cache, the
        details lines read from descriptions, and their copies in each person's state and kept answers (fix pass,
        finding 24: facts:/lines:/linekinds: copies outlived the 30 days)."""
        gone = {}   # item -> the lines read from its description: also cut from the kept answer's text (checker)
        for r in self.q("SELECT item_id, lines FROM facts WHERE source='youtube_api' AND at<?", (before,)):
            try:
                gone.setdefault(r["item_id"], set()).update(str(x) for x in json.loads(r["lines"] or "[]")
                                                            if not isinstance(x, dict))
            except ValueError:
                gone.setdefault(r["item_id"], set())
        old = set(gone)
        self.x("DELETE FROM youtube_cache WHERE fetched_at<?", (before,))
        self.x("DELETE FROM facts WHERE source='youtube_api' AND at<?", (before,))
        # review fix PRIV-10: the composer's raw answers (they quote descriptions), the outside search results, and
        # every kept answer with a YouTube pick (its reason may quote the description, its length came from the API)
        self.x("DELETE FROM answer_cache WHERE at<?", (before,))
        self.x("DELETE FROM outside_cache WHERE at<?", (before,))
        self._expire_youtube_answers(before)
        if not old:
            return
        for row in self.q("SELECT key, value FROM state WHERE key LIKE 'facts:%' OR key LIKE 'lines:%' "
                          "OR key LIKE 'linekinds:%'"):
            try:
                val = json.loads(row["value"])
            except ValueError:
                continue
            if isinstance(val, dict) and old & set(val):
                self.set_state(row["key"], {k: v for k, v in val.items() if k not in old})
        for row in self.q("SELECT run_id, picks, parts FROM answers WHERE picks LIKE '%\"facts\"%'"):  # (and items)
            picks = json.loads(row["picks"] or "[]")
            cut = set()
            for p in picks:
                if p.get("item_id") in old and (p.get("facts") or p.get("lines") or p.get("items")):
                    cut |= gone.get(p["item_id"], set()) | {str(x) for x in p.get("lines") or []}
                    cut |= {str(x) for v in (p.get("facts") or {}).values() for x in (v or []) if not isinstance(x, dict)}
                    # round 7: the things an items answer showed from a video's description, as they were shown
                    cut |= {str(x.get("shown") or x.get("name")) for x in p.get("items") or [] if isinstance(x, dict)}
                    p["facts"], p["lines"], p["line_kinds"] = {}, [], None
                    p.pop("items", None)
            if cut:
                parts = _scrub_parts(json.loads(row["parts"] or "[]"), cut)
                self.x("UPDATE answers SET picks=?, parts=? WHERE run_id=?",
                       (json.dumps(picks), json.dumps(parts), row["run_id"]))

    def _expire_youtube_answers(self, before):
        """A kept answer older than `before` with a YouTube pick is rebuilt from its kept picks alone (title,
        creator, link and the details still kept: no reason, no length), and the emails written from it are removed
        from the outbox."""
        from .render import pick_parts
        for row in self.q("SELECT run_id, picks FROM answers WHERE at<? AND picks LIKE '%youtube%'", (before,)):
            picks = json.loads(row["picks"] or "[]")
            if not any(p.get("platform") == "youtube" for p in picks) or all(p.get("yt_expired") for p in picks):
                continue
            parts = []
            for p in picks:
                p["yt_expired"] = True
                if p.get("platform") == "youtube":   # a video's details can only have come from its description
                    p["facts"], p["lines"], p["line_kinds"] = {}, [], None
                    p.pop("items", None)
                parts += pick_parts(p)
            self.x("UPDATE answers SET picks=?, parts=? WHERE run_id=?", (json.dumps(picks), json.dumps(parts),
                                                                         row["run_id"]))
            for o in self.q("SELECT id, path FROM outbox WHERE run_id=? AND kind='email'", (row["run_id"],)):
                if o["path"]:
                    try:
                        os.remove(o["path"])
                    except OSError:
                        pass
                self.x("DELETE FROM outbox WHERE id=?", (o["id"],))

    def prune_answer_cache(self, hours, now=None):
        """review fix PRIV-10: composed answers are kept only as long as they can be reused."""
        cut = (now or datetime.now(timezone.utc)).astimezone(timezone.utc) - timedelta(hours=hours)
        self.x("DELETE FROM answer_cache WHERE at<?", (now_iso(cut),))

    # caches keyed by a hash (sections 4 and 11)
    def cache_get(self, table, key, since):
        col = "ids" if table == "ranked_cache" else "raw"
        r = self.one(f"SELECT {col} v, at FROM {table} WHERE key=?", (key,))
        if r and (r["at"] or "") >= since:
            return json.loads(r["v"])
        return None

    def cache_put(self, table, key, value, at=None, handle=None, library=None, mode=None):
        if table == "ranked_cache":
            self.x("INSERT OR REPLACE INTO ranked_cache(key,library,ids,mode,at) VALUES(?,?,?,?,?)",
                   (key, library, json.dumps(value), mode, now_iso(at)))
        else:
            self.x(f"INSERT OR REPLACE INTO {table}(key,handle,raw,at) VALUES(?,?,?,?)",
                   (key, handle, json.dumps(value), now_iso(at)))

    # outputs (DESIGN.md sections 6 and 11, slice 4)
    def set_email(self, handle, email, verified=False, at=None):
        """The person's own address; a new address is unconfirmed until they text back its code."""
        self.x("UPDATE people SET email=?, email_verified_at=? WHERE handle=?",
               (email, now_iso(at) if verified else None, handle))

    def email_of(self, handle):
        """(address, confirmed) or (None, False)."""
        r = self.one("SELECT email, email_verified_at FROM people WHERE handle=?", (handle,))
        return (r["email"], bool(r["email_verified_at"])) if r and r["email"] else (None, False)

    def put_answer(self, run_id, handle, rule_id, goal, kind, parts, picks, at=None, spec=None):
        """What a run showed, kept so it can be emailed, put on a calendar or sent again later: the rendered parts
        (without chat footers) and each pick's checked title, link and checked details; and (round 8) its spec."""
        self.x("INSERT OR REPLACE INTO answers(run_id,handle,rule_id,goal,kind,parts,picks,at,spec) "
               "VALUES(?,?,?,?,?,?,?,?,?)", (run_id, handle, rule_id, goal, kind, json.dumps(parts), json.dumps(picks),
                                            now_iso(at), json.dumps(spec) if spec is not None else None))

    def answer(self, run_id):
        r = self.one("SELECT * FROM answers WHERE run_id=?", (run_id,))
        if r:
            r["parts"], r["picks"] = json.loads(r["parts"] or "[]"), json.loads(r["picks"] or "[]")
        return r

    def log_action(self, handle, run_id, rule_id, action, status, ref=None, detail=None, slot=None, at=None):
        cur = self.x("INSERT INTO action_log(handle,run_id,rule_id,slot,action,status,ref,detail,at) "
                     "VALUES(?,?,?,?,?,?,?,?,?)", (handle, run_id, rule_id, slot, action, status,
                                                    None if ref is None else str(ref),
                                                    json.dumps(detail) if detail is not None else None, now_iso(at)))
        return cur.lastrowid

    def run_actions(self, handle, run_ids):
        """What each of these runs' actions came to: {run id: [{"action", "status"}]} (the app's run rows)."""
        out = {}
        if run_ids:
            marks = ",".join("?" * len(run_ids))
            for r in self.q(f"SELECT run_id, action, status FROM action_log WHERE handle=? AND run_id IN ({marks})",
                            (handle, *run_ids)):
                out.setdefault(r["run_id"], []).append({"action": r["action"], "status": r["status"]})
        return out

    def action_done(self, rule_id, slot, action):
        """The row of an action already performed for this rule's slot (a retried send does it only once)."""
        if not rule_id or not slot:
            return None
        r = self.one("SELECT * FROM action_log WHERE rule_id=? AND slot=? AND action=? AND status IN ('done','outbox',"
                     "'waiting') ORDER BY id DESC LIMIT 1", (rule_id, slot, action))
        if r and r.get("detail"):
            r["detail"] = json.loads(r["detail"])
        return r

    def actions_of_run(self, run_id):
        return self.q("SELECT action, status, ref FROM action_log WHERE run_id=? ORDER BY id", (run_id,))

    def add_outbox(self, handle, kind, subject, path, via, run_id=None, at=None):
        cur = self.x("INSERT INTO outbox(handle,kind,subject,path,via,run_id,at) VALUES(?,?,?,?,?,?,?)",
                     (handle, kind, subject, path, via, run_id, now_iso(at)))
        return cur.lastrowid

    def outbox(self, handle, limit=50):
        return self.q("SELECT id, kind, subject, path, via, run_id, at FROM outbox WHERE handle=? ORDER BY id DESC LIMIT ?",
                      (handle, limit))

    def all_todos(self, handle):
        """Open and done to-dos (not removed), for the test page's To-dos panel."""
        return self.q("SELECT * FROM todos WHERE handle=? AND removed_at IS NULL "
                      "ORDER BY CASE WHEN COALESCE(list,'todo')='todo' THEN 0 ELSE 1 END, list, id", (handle,))

    def log_request(self, handle, text, intent):
        self.x("INSERT INTO requests(handle,text,intent,at) VALUES(?,?,?,?)", (handle, text[:500], intent, now_iso()))

    # the inbound journal: one row per message received, with no text once it has been handled
    def inbound_add(self, channel, msg, at=None):
        """Returns the row id, or None when this channel reference was already received (a webhook retry, a restart)."""
        try:
            cur = self.x("INSERT INTO inbound(channel,ref,handle,text,tapback,tapback_ref,received_at,status) "
                         "VALUES(?,?,?,?,?,?,?,'received')",
                         (channel, msg.ref, msg.handle, msg.text or None, msg.tapback, msg.tapback_ref, now_iso(at)))
            return cur.lastrowid
        except sqlite3.IntegrityError:
            return None

    def inbound_duplicate(self, channel, msg, at=None):
        """Fix pass 3, finding 65: a message dropped because its reference was handled before still gets a journal
        row (status 'duplicate', no text, no reference of its own), so trace shows that it came and why no reply."""
        first = self.one("SELECT id FROM inbound WHERE channel=? AND ref=?", (channel, msg.ref))
        self.x("INSERT INTO inbound(channel,ref,handle,text,tapback,tapback_ref,received_at,status,error) "
               "VALUES(?,NULL,?,NULL,?,?,?,'duplicate',?)",
               (channel, msg.handle, msg.tapback, msg.tapback_ref, now_iso(at),
                f"same reference as message {first['id']}" if first else "same reference as an earlier message"))

    def inbound_done(self, inbound_id, status, intent=None, run_id=None, reply_ref=None, error=None, seconds=None):
        self.x("UPDATE inbound SET status=?, intent=?, run_id=?, reply_ref=?, error=?, seconds=?, text=NULL WHERE id=?",
               (status, intent, run_id, str(reply_ref) if reply_ref else None, error, seconds, inbound_id))

    def inbound_unfinished(self):
        return self.q("SELECT * FROM inbound WHERE status='received' ORDER BY id")

    def get_state(self, key, default=None):
        r = self.one("SELECT value FROM state WHERE key=?", (key,))
        return json.loads(r["value"]) if r else default

    def set_state(self, key, value):
        self.x("INSERT OR REPLACE INTO state(key,value) VALUES(?,?)", (key, json.dumps(value)))

    def del_state(self, key):
        self.x("DELETE FROM state WHERE key=?", (key,))

    @property
    def deletions_path(self):
        """review fix PRIV-3: one deletion list per store, beside it. The real store (mvp.sqlite) keeps
        deletions.jsonl; any other store (the test page's webtest.sqlite) has its own, so a deletion typed on the test
        page never marks a real person as deleted or asks a founder to remove a real library."""
        base = os.path.splitext(os.path.basename(self.path))[0]
        name = "deletions.jsonl" if base == "mvp" else f"deletions-{base}.jsonl"
        return os.path.join(os.path.dirname(self.path), name)

    def deleted_handles(self):
        if not os.path.exists(self.deletions_path):
            return set()
        with open(self.deletions_path, encoding="utf-8") as f:
            return {json.loads(line)["handle"] for line in f if line.strip()}

    def add_deletion(self, line):
        with self.lock, open(self.deletions_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(line) + "\n")

    def person_libraries(self, handle):
        """Every library folder this store connects to the person: the one in use, and each one an import built for
        them or switched them away from."""
        libs = [(self.one("SELECT library FROM people WHERE handle=?", (handle,)) or {}).get("library")]
        for r in self.q("SELECT library, old_library FROM imports WHERE handle=?", (handle,)):
            libs += [r.get("library"), r.get("old_library")]
        return list(dict.fromkeys(os.path.abspath(x) for x in libs if x))

    def delete_person_data(self, handle):
        """'delete my data': everything the MVP holds about the person except a deletion marker. Returns
        {"libraries": [...]}: every library folder that was theirs (review fix PRIV-5: the imports rows were the only
        record of the libraries built from their exports, so they are read before those rows go)."""
        # mvp62: what the app keeps for them beside this store (projects, chat turns, context files) goes first: if
        # that fails, the delete fails as a whole and says so, with nothing half done
        from .appstore.sqlite import forget_beside
        forget_beside(self.path, handle)
        from . import tracker                 # mvp80: the tracker's table of their history, held in memory
        tracker.forget()
        with self.lock:
            libraries = self.person_libraries(handle)
            rule_ids = [r["id"] for r in self.q("SELECT id FROM rules WHERE handle=?", (handle,))]
            for row in self.q("SELECT path FROM outbox WHERE handle=? AND path IS NOT NULL", (handle,)):
                try:   # the emails and calendar files written for them
                    os.remove(row["path"])
                except OSError:
                    pass
            for t in ("rules", "runs", "deliveries", "feedback", "pending", "last_answer", "sent", "requests", "inbound",
                      "todos", "profile_notes", "interp_cache", "answer_cache", "answers", "action_log", "outbox",
                      "outside_searches", "imports", "import_stages", "app_sessions", "app_session_state",
                      "session_chats",
                      "drafts"):   # round 9, slice A
                self.db.execute(f"DELETE FROM {t} WHERE handle=?", (handle,))
            self.db.execute("DELETE FROM cancellations WHERE handle=?", (handle,))   # round 9, slice B
            others = {os.path.abspath(r["library"]) for r in
                      self.q("SELECT library FROM people WHERE handle<>?", (handle,)) if r.get("library")}
            for lib in libraries:
                if lib in others:
                    continue
                # what was derived from their libraries (the profile guess, checked detail lines, ranked lists),
                # unless someone else uses the same library (slice 6; review fix PRIV-5)
                for t in ("profile_guess", "facts", "ranked_cache"):
                    for r in self.q(f"SELECT DISTINCT library FROM {t}"):
                        if r["library"] and os.path.abspath(r["library"]) == lib:
                            self.db.execute(f"DELETE FROM {t} WHERE library=?", (r["library"],))
            self.db.execute("DELETE FROM people WHERE handle=?", (handle,))
            for t in ("connections", "placements"):   # round 9, slice D (C3): what was made on the Mac stays there
                self.db.execute(f"DELETE FROM {t} WHERE handle=?", (handle,))
            self.db.execute("DELETE FROM grants WHERE handle=?", (handle,))   # round 10, slice K
            self.db.execute("DELETE FROM caption_feedback WHERE handle=?", (handle,))   # round 10, slice S
            for t in ("site_grants", "browser_runs"):   # round 10, slice V
                self.db.execute(f"DELETE FROM {t} WHERE handle=?", (handle,))
            for rid in rule_ids:   # a timed send's retry count and hold (review fix PRIV-5)
                for key in (f"retry:{rid}", f"hold:{rid}", f"cadence:{rid}", f"replaced:{rid}", f"deadline:{rid}"):
                    self.db.execute("DELETE FROM state WHERE key=?", (key,))
            # every other state key named after them ("<what>:<handle>"), e.g. outside_auto: with their topic words
            self.db.execute("DELETE FROM state WHERE substr(key, -?) = ?", (len(handle) + 1, ":" + handle))
            for key in (f"lines:{handle}", f"lastspec:{handle}", f"last_in:{handle}", f"cap_notice:{handle}", f"unknown:{handle}",
                        f"lastwrite:{handle}", f"linekinds:{handle}", f"facts:{handle}",
                        f"card:{handle}", f"emailcode:{handle}", f"emailcodes:{handle}", f"emailwait:{handle}",
                        f"emailask:{handle}", f"outside_shown:{handle}", f"export_reminders:{handle}",
                        f"onboard:{handle}", f"levelnote:{handle}", f"heldimport:{handle}", f"heldnotice:{handle}",
                        f"outside_auto:{handle}"):
                self.db.execute("DELETE FROM state WHERE key=?", (key,))
            self.db.commit()
        return {"libraries": libraries}

    # ---------- round 9, C1 (DESIGN.md section 16.D): the daily cap of an action, read from action_log ----------
    def actions_in(self, handle, actions, start, end):
        """How many action_log rows of these actions this person has between start and end (UTC datetimes), not
        counting the ones that were skipped or failed (what was really done or is waiting to be done)."""
        if not actions:
            return 0
        marks = ",".join("?" * len(actions))
        r = self.one(f"SELECT COUNT(*) AS n FROM action_log WHERE handle=? AND action IN ({marks}) AND at>=? AND at<? "
                     "AND status NOT IN ('skipped','failed')", (handle, *actions, now_iso(start), now_iso(end)))
        return int(r["n"]) if r else 0

    # ---------- round 9, slice A (DESIGN.md section 16.A): the email drafts the bot wrote for the person ----------
    def add_draft(self, handle, kind, route, to_addr, to_name, subject, parts, job=None, sources=None, at=None):
        cur = self.x("INSERT INTO drafts(handle,kind,route,to_addr,to_name,to_domain,subject,parts,version,status,"
                     "sources,created_at,job) VALUES(?,?,?,?,?,?,?,?,0,'open',?,?,?)",
                     (handle, kind, route, to_addr or None, to_name, _domain(to_addr), subject, json.dumps(parts),
                      json.dumps(sources) if sources is not None else None, now_iso(at), job))
        return cur.lastrowid

    def draft(self, draft_id):
        return self.one("SELECT * FROM drafts WHERE id=?", (draft_id,))

    def update_draft(self, draft_id, **fields):
        if "parts" in fields and not isinstance(fields["parts"], (str, type(None))):
            fields["parts"] = json.dumps(fields["parts"])
        if "to_addr" in fields:
            fields["to_domain"] = _domain(fields["to_addr"])
        cols = ", ".join(f"{k}=?" for k in fields)
        self.x(f"UPDATE drafts SET {cols} WHERE id=?", (*fields.values(), draft_id))

    def update_action(self, row_id, status, detail=None, action=None):
        """W4: a send logged before SMTP (action mailbox.attempt, status sending) gets its result after: its action
        and status (done, failed or unknown) and detail."""
        self.x("UPDATE action_log SET status=?, detail=COALESCE(?, detail), action=COALESCE(?, action) WHERE id=?",
               (status, json.dumps(detail) if detail is not None else None, action, row_id))

    def drafts_of(self, handle):
        return self.q("SELECT * FROM drafts WHERE handle=? ORDER BY id", (handle,))

    def clear_old_drafts(self, before):
        """The address, name, subject and words of drafts finished before `before` (the row keeps its domain and
        status)."""
        self.x("UPDATE drafts SET to_addr=NULL, to_name=NULL, subject=NULL, body=NULL, parts=NULL WHERE done_at IS NOT "
               "NULL AND done_at<? AND (to_addr IS NOT NULL OR body IS NOT NULL OR parts IS NOT NULL OR subject IS NOT "
               "NULL)", (now_iso(before),))

    # ---------- round 9, slice B (DESIGN.md section 16.B): the cancel helper's rows, and a message not kept ----------
    def add_cancellation(self, handle, merchant_key, route, status, at=None):
        cur = self.x("INSERT INTO cancellations(handle,merchant_key,route,status,created_at,updated_at) "
                     "VALUES(?,?,?,?,?,?)", (handle, merchant_key, route, status, now_iso(at), now_iso(at)))
        return cur.lastrowid

    def update_cancellation(self, cancel_id, at=None, **fields):
        fields = {k: v for k, v in fields.items() if k in ("route", "status", "check_rule_id", "draft_id")}
        sets = "".join(f"{k}=?, " for k in fields)
        self.x(f"UPDATE cancellations SET {sets}updated_at=? WHERE id=?", (*fields.values(), now_iso(at), cancel_id))

    def cancellations(self, handle, since=None):
        """The person's cancel rows; with `since` (an ISO time, on updated_at) the most recently updated first."""
        if since:
            return self.q("SELECT * FROM cancellations WHERE handle=? AND updated_at>=? "
                          "ORDER BY updated_at DESC, id DESC", (handle, since))
        return self.q("SELECT * FROM cancellations WHERE handle=? ORDER BY id", (handle,))

    def forget_last_inbound(self, handle):
        """W6: the person's message is not kept (it may hold a password). The text of their inbound rows not yet
        handled is cleared now, before anything else could read it."""
        self.x("UPDATE inbound SET text=NULL WHERE handle=? AND text IS NOT NULL", (handle,))

    # ---------- round 9, slice D (C3, DESIGN.md section 16.D): connections and placements ----------
    def connection(self, handle, connector):
        return self.one("SELECT * FROM connections WHERE handle=? AND connector=?", (handle, connector))

    def set_connection(self, handle, connector, status=None, fails=None, last_error=None, at=None, checked=False):
        """Creates or changes one connection row; a field left None keeps its value ("" clears last_error)."""
        with self.lock:
            row = self.connection(handle, connector)
            if row is None:
                self.x("INSERT INTO connections(handle,connector,status,fails,last_error,created_at,checked_at) "
                       "VALUES(?,?,?,?,?,?,?)", (handle, connector, status or "off", fails or 0, last_error or None,
                                                 now_iso(at), now_iso(at) if checked else None))
                return
            self.x("UPDATE connections SET status=?, fails=?, last_error=?, checked_at=? WHERE handle=? AND connector=?",
                   (status or row["status"], row["fails"] if fails is None else fails,
                    row["last_error"] if last_error is None else (last_error or None),
                    now_iso(at) if checked else row["checked_at"], handle, connector))

    def connections_of(self, handle):
        """Every connection row of this person (for "export my data")."""
        return self.q("SELECT * FROM connections WHERE handle=? ORDER BY connector", (handle,))

    def add_placement(self, handle, connector, action, remote_id, run_id=None, idem=None, at=None, route=None,
                      rule_id=None):
        """route, rule_id: round 10, slice K (NULL when not given, as in rows made before)."""
        cur = self.x("INSERT INTO placements(handle,connector,action,remote_id,run_id,idem,created_at,route,rule_id) "
                     "VALUES(?,?,?,?,?,?,?,?,?)", (handle, connector, action, str(remote_id), run_id, idem, now_iso(at),
                                                   route, rule_id))
        return cur.lastrowid

    def placements(self, handle, connector=None, since=None, ids=None, open_only=True):
        """Placement rows of this person, oldest first: of one connector, made since a UTC time, with these ids."""
        sql, args = "SELECT * FROM placements WHERE handle=?", [handle]
        if connector:
            sql, args = sql + " AND connector=?", args + [connector]
        if since is not None:
            sql, args = sql + " AND created_at>=?", args + [now_iso(since)]
        if ids is not None:
            if not ids:
                return []
            sql, args = sql + f" AND id IN ({','.join('?' * len(ids))})", args + [int(i) for i in ids]
        if open_only:
            sql += " AND removed_at IS NULL"
        return self.q(sql + " ORDER BY id", tuple(args))

    def placements_in(self, handle, action, start, end):
        """How many things of this action were made for this person between two UTC times (removed ones count: they
        were made)."""
        r = self.one("SELECT COUNT(*) AS n FROM placements WHERE handle=? AND action=? AND created_at>=? AND created_at<?",
                     (handle, action, now_iso(start), now_iso(end)))
        return int(r["n"]) if r else 0

    def placement_idem(self, handle, idem, since):
        """An open placement made with this idempotency key since a UTC time (the same thing asked again), or None."""
        return self.one("SELECT * FROM placements WHERE handle=? AND idem=? AND created_at>=? AND removed_at IS NULL "
                        "LIMIT 1", (handle, idem, now_iso(since)))

    def remove_placements(self, ids, at=None):
        for i in ids:
            self.x("UPDATE placements SET removed_at=? WHERE id=?", (now_iso(at), int(i)))

    # ---------- round 10, slice K (DESIGN.md section 17.K): grants, accessors only (the logic is slice G's) ----------
    def add_grant(self, handle, rule_id, connector, action, target, per_run, per_day, scope_hash, at=None):
        """A new active grant; returns its id."""
        cur = self.x("INSERT INTO grants(handle,rule_id,connector,action,target,per_run,per_day,scope_hash,status,fails,"
                     "created_at) VALUES(?,?,?,?,?,?,?,?,'active',0,?)",
                     (handle, int(rule_id), connector, action, target, int(per_run), int(per_day), scope_hash,
                      now_iso(at)))
        return cur.lastrowid

    def grant(self, grant_id):
        return self.one("SELECT * FROM grants WHERE id=?", (int(grant_id),))

    def grant_for(self, handle, rule_id, action):
        """The newest grant of this person's rule for this action that has not ended (active or paused), or None."""
        return self.one("SELECT * FROM grants WHERE handle=? AND rule_id=? AND action=? AND status<>'ended' "
                        "ORDER BY id DESC LIMIT 1", (handle, int(rule_id), action))

    def grants_of(self, handle, connector=None, active_only=True):
        """This person's grants, oldest first: of one connector; only active ones (else every row, ended ones too)."""
        sql, args = "SELECT * FROM grants WHERE handle=?", [handle]
        if connector:
            sql, args = sql + " AND connector=?", args + [connector]
        if active_only:
            sql += " AND status='active'"
        return self.q(sql + " ORDER BY id", tuple(args))

    def end_grants(self, handle, rule_id=None, connector=None, reason="ended", at=None):
        """Ends this person's grants that have not ended (of one rule, of one connector, or all); returns how many."""
        sql, args = "UPDATE grants SET status='ended', ended_at=?, end_reason=? WHERE handle=? AND status<>'ended'", \
            [now_iso(at), reason, handle]
        if rule_id is not None:
            sql, args = sql + " AND rule_id=?", args + [int(rule_id)]
        if connector:
            sql, args = sql + " AND connector=?", args + [connector]
        return self.x(sql, tuple(args)).rowcount

    def grant_failed(self, grant_id, pause_after=3):
        """One more failure in a row; at `pause_after` in a row an active grant becomes paused (None: never). Returns
        the row after."""
        with self.lock:
            self.x("UPDATE grants SET fails=COALESCE(fails,0)+1 WHERE id=?", (int(grant_id),))
            if pause_after:
                self.x("UPDATE grants SET status='paused' WHERE id=? AND status='active' AND fails>=?",
                       (int(grant_id), int(pause_after)))
            return self.grant(grant_id)

    def grant_worked(self, grant_id):
        """A run that did its work ends a run of failures (a paused grant stays paused until resume_grant)."""
        self.x("UPDATE grants SET fails=0 WHERE id=?", (int(grant_id),))

    def resume_grant(self, grant_id):
        """A paused grant is active again ("check my ticktick" worked); an ended one stays ended."""
        self.x("UPDATE grants SET status='active', fails=0 WHERE id=? AND status='paused'", (int(grant_id),))
    # ---------- end round 10, slice K ----------

    # ---------- round 10, slice S (DESIGN.md section 17.S): caption feedback, core data ----------
    def add_caption_feedback(self, handle, item_id, creator, fp, kind, source, at=None):
        assert kind in ("mismatch", "match_ok") and source in ("words", "thumbs")
        return self.x("INSERT INTO caption_feedback(handle,item_id,creator,fp,kind,source,at) VALUES(?,?,?,?,?,?,?)",
                      (handle, item_id, creator, fp, kind, source, now_iso(at))).lastrowid

    def caption_feedback(self, handle):
        """This person's rows, oldest first (captionmark.index reads them)."""
        return self.q("SELECT id, item_id, creator, fp, kind, source, at FROM caption_feedback WHERE handle=? "
                      "ORDER BY id", (handle,))
    # ---------- end round 10, slice S ----------
    # ---------- round 10, slice V (DESIGN.md section 17.V): site permissions and browser runs ----------
    def site_grant(self, handle, site_key):
        """The person's OK for this merchant's site that has not been revoked, or None."""
        return self.one("SELECT * FROM site_grants WHERE handle=? AND site_key=? AND revoked_at IS NULL "
                        "ORDER BY id DESC LIMIT 1", (handle, site_key))

    def add_site_grant(self, handle, site_key, warning_version, at=None):
        cur = self.x("INSERT INTO site_grants(handle,site_key,granted_at,warning_version) VALUES(?,?,?,?)",
                     (handle, site_key, now_iso(at), int(warning_version)))
        return cur.lastrowid

    def revoke_site_grants(self, handle, site_key=None, at=None):
        """Ends the person's OK for one site (or every site); returns how many ended."""
        sql, args = "UPDATE site_grants SET revoked_at=? WHERE handle=? AND revoked_at IS NULL", [now_iso(at), handle]
        if site_key:
            sql, args = sql + " AND site_key=?", args + [site_key]
        return self.x(sql, tuple(args)).rowcount

    def site_grants_of(self, handle):
        return self.q("SELECT * FROM site_grants WHERE handle=? ORDER BY id", (handle,))

    def add_browser_run(self, handle, site_key, cancellation_id, host, at=None):
        cur = self.x("INSERT INTO browser_runs(handle,site_key,cancellation_id,host,status,started_at) "
                     "VALUES(?,?,?,?,'opened',?)", (handle, site_key, cancellation_id, host, now_iso(at)))
        return cur.lastrowid

    _RUN_FIELDS = ("status", "presses", "refusals", "walls", "flags", "aborted", "seconds", "final_name", "final_hash",
                   "outcome_quote", "end_date", "ended_at")

    def update_browser_run(self, run_id, **fields):
        fields = {k: v for k, v in fields.items() if k in self._RUN_FIELDS}
        if "outcome_quote" in fields and fields["outcome_quote"] is not None:
            fields["outcome_quote"] = str(fields["outcome_quote"])[:200]
        if "final_name" in fields and fields["final_name"] is not None:
            fields["final_name"] = str(fields["final_name"])[:80]
        if not fields:
            return
        cols = ", ".join(f"{k}=?" for k in fields)
        self.x(f"UPDATE browser_runs SET {cols} WHERE id=?", (*fields.values(), int(run_id)))

    def end_browser_run(self, run_id, status, at=None, **fields):
        """A run's last status, its end time and its counts (a run that has ended keeps its first end)."""
        row = self.browser_run(run_id)
        if row is None:
            return
        if row.get("ended_at"):
            fields = {k: v for k, v in fields.items() if k in ("outcome_quote", "end_date") and v}
            if fields:
                self.update_browser_run(run_id, **fields)
            return
        self.update_browser_run(run_id, status=status, ended_at=now_iso(at),
                                **{k: v for k, v in fields.items() if v is not None})

    def browser_run(self, run_id):
        return self.one("SELECT * FROM browser_runs WHERE id=?", (int(run_id),))

    def browser_runs_of(self, handle):
        return self.q("SELECT * FROM browser_runs WHERE handle=? ORDER BY id", (handle,))

    def browser_runs_between(self, handle, start, end):
        """How many runs this person started between two UTC ISO times (the daily cap)."""
        r = self.one("SELECT COUNT(*) AS n FROM browser_runs WHERE handle=? AND started_at>=? AND started_at<?",
                     (handle, start, end))
        return int(r["n"]) if r else 0
    # ---------- end round 10, slice V ----------


def _domain(addr):
    return addr.rsplit("@", 1)[1].lower() if addr and "@" in addr else None
