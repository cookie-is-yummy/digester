"""mvp69 (step 5): the app's Rules page and its search, answered from what this server already keeps.

One engine. A rule is a row of the bot's `rules` table (store.py) and runs by the scheduler, as before. This module
only reads those rows in the app's shapes (app/src/rules/types.ts on the app branch) and passes on the few changes the
engine can honour. What is only the app's (a title the person gave, the project it is filed under, the chat it was made
in, which runs they opened) is kept behind appstore's interface as one `rule_app` row for each rule.

What the engine cannot do is refused in plain words, never kept as if it worked: a scheduled task (an agent run on a
schedule), a rule made on the page (it needs its preview, which is shown in a chat), a new time, wider access.

A rule waiting for its YES (the bot's `pending` row, kind confirm_rule) is one record with status "draft", which the
app shows as "On hold". Setting it to "active" from the page is the YES."""
import re
import secrets
from datetime import datetime, timezone

from .service import ID, Refused

DRAFT = "draft"                       # the id of the one rule waiting for its YES
TITLE_MOST = 120
TEXT_MOST = 2000
RUNS_PAGE, RUNS_MOST = 20, 100
SEEN_MOST = 300                       # runs remembered as opened one by one (older ones are under `seenThrough`)
RUN_TURNS = 300                       # runs whose turn is remembered (older runs stay as counts)
UNSEEN_LOOK = 200                     # the newest runs counted for "N new"
DAYS = {"SUN": 0, "MON": 1, "TUE": 2, "WED": 3, "THU": 4, "FRI": 5, "SAT": 6}
SHOWN = ("active", "paused", "done")  # a stopped rule is one they ended: it is not on the page
RUN_KINDS = ("scheduled", "manual")
# a slot that passed while it was paused, they were silent, or they had snoozed it: nothing ran
NOT_RUNS = ("paused", "paused_quiet", "snoozed")
FAILED = {"error": "This run did not finish.", "send_failed": "Its message could not be sent.",
          "missed": "This run was missed.", "over_cap": "It did not run: the budget for answers was used up."}
# What a run's own status says to the app. A run counts as done only on a status that says so (the review of
# 15 Dec: anything not known to have failed used to read "succeeded", an uncertain send among them).
DONE = {"sent", "none_sent", "empty_quiet", "none"}
DONE_MANUAL = {"picked"}                # a manual run is put back to this once its send came through
UNCONFIRMED = "Delivery unconfirmed: it may have gone out. It was not sent again."
UNFINISHED = "This run did not finish."
DRAFT_NOTE = "Waiting for you to confirm its preview"
CHANGE_NOTE = "A change is waiting for you to confirm its preview"
OVER_DAY = "Today's budget for answers is used up. It can run again tomorrow."
OVER_TOTAL = "The budget for answers is used up, so it cannot run now."
NOT_BUILT = {
    "task": "Scheduled tasks are not built on this server yet.",
    "text": "A rule's request cannot be rewritten here yet. Ask for the change in a chat.",
    "when": "A rule's time cannot be changed here yet. Ask for the change in a chat.",
    "permission": "Rules on this server ask before every action that is not already allowed.",
    "model": "A rule on this server has no model to choose.",
    "allowed": "Allowed actions are changed in a chat for now.",
    "connectors": "A rule's connections are changed in a chat for now.",
    "access": "What a rule may read is set when it is made. Ask for the change in a chat.",
    "notify": "Notifications for a rule are not built yet.",
    "trigger": "A rule cannot run on that yet: only at set times, at random times, or when you save something.",
}


def rid(rule_id):
    return f"r{int(rule_id)}"


def engine_id(ident):
    m = re.fullmatch(r"r(\d{1,12})", ident or "")
    return int(m.group(1)) if m else None


def _iso(value):
    """A stored time as the app reads it (ISO 8601 with a zone), or None."""
    if not value:
        return None
    try:
        at = datetime.fromisoformat(str(value))
    except ValueError:
        return None
    if at.tzinfo is None:
        at = at.replace(tzinfo=timezone.utc)
    return at.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def cron_of(when):
    """The app's cron (one minute, one or more hours, days of the week or one date) for a stored `when`, or None when
    this schedule is not one that cron can say: every other week, every third day, a window, two different minutes."""
    if when.get("type") != "schedule":
        return None
    if any(when.get(k) for k in ("every_days", "every_hours", "window", "month_weeks")):
        return None
    if (when.get("every_weeks") or 1) != 1 or (when.get("every_months") or 1) != 1:
        return None
    times = list(when.get("times") or ([when["time"]] if when.get("time") else []))
    try:
        pairs = sorted({(int(t[:2]), int(t[3:5])) for t in times})
    except (ValueError, TypeError):
        return None
    if not pairs or len({m for _, m in pairs}) != 1:
        return None
    minute, hours = pairs[0][1], ",".join(str(h) for h, _ in pairs)
    days, dates = list(when.get("days") or []), list(when.get("month_days") or [])
    if dates:
        if days or len(dates) != 1 or not 1 <= dates[0] <= 31:
            return None
        return f"{minute} {hours} {dates[0]} * *"
    if days:
        if any(d not in DAYS for d in days):
            return None
        nums = sorted({DAYS[d] for d in days})
        return f"{minute} {hours} * * {','.join(str(n) for n in nums)}" if len(nums) < 7 else f"{minute} {hours} * * *"
    return f"{minute} {hours} * * *"


def trigger_of(when, tz, next_run_at=None, fallback_at=None):
    """-> (the app's RuleTrigger, exact). `exact` False: the app's shapes cannot say this schedule, so the record
    carries its next send as a one-off and the schedule's own words go into the title (title_of)."""
    kind = when.get("type")
    zone = when.get("tz") or tz
    if kind == "once":
        at = None
        if when.get("date") and (when.get("times") or when.get("time")):
            try:
                from zoneinfo import ZoneInfo
                hhmm = (when.get("times") or [when.get("time")])[0]
                local = datetime.fromisoformat(f"{when['date']}T{hhmm}:00").replace(tzinfo=ZoneInfo(zone))
                at = _iso(local.isoformat())
            except Exception:  # noqa: BLE001 - a date this cannot read: the stored next send stands in
                at = None
        at = at or _iso(next_run_at) or _iso(fallback_at)
        return ({"type": "once", "at": at}, True) if at else (None, False)
    if kind == "schedule":
        cron = cron_of(when)
        if cron:
            return {"type": "schedule", "cron": cron, "timezone": zone}, True
    if kind == "random":
        per, count = when.get("per") or "week", int(when.get("count") or 1)
        if per == "week":
            return {"type": "random", "perWeek": max(1, min(100, count))}, True
        if per == "day":
            n = count * (len(when.get("days") or []) or 7)
            return {"type": "random", "perWeek": max(1, min(100, n))}, True
    if kind == "new_items":
        return {"type": "input_event", "event": "item.saved"}, True
    at = _iso(next_run_at) or _iso(fallback_at)
    return ({"type": "once", "at": at}, False) if at else (None, False)


def when_of(trigger, tz):
    """The page's trigger as a stored `when` the engine runs, or Refused (422) for one it cannot: an event other
    than a save, a deadline, a cron line outside the editor's shapes."""
    t = trigger if isinstance(trigger, dict) else {}
    kind = t.get("type")
    try:
        if kind == "once":
            from zoneinfo import ZoneInfo
            at = datetime.fromisoformat(str(t.get("at")).replace("Z", "+00:00"))
            if at.tzinfo is None:
                raise ValueError
            local = at.astimezone(ZoneInfo(tz))
            return {"type": "once", "date": local.date().isoformat(), "times": [local.strftime("%H:%M")]}
        if kind == "schedule":
            f = str(t.get("cron") or "").split()
            if len(f) != 5 or f[3] != "*" or (f[2] != "*" and f[4] != "*"):
                raise ValueError
            minute = int(f[0])
            hours = sorted({int(x) for x in f[1].split(",")})
            if not 0 <= minute <= 59 or not hours or len(hours) > 4 or not all(0 <= x <= 23 for x in hours):
                raise ValueError
            out = {"type": "schedule", "times": [f"{x:02d}:{minute:02d}" for x in hours]}
            if f[2] != "*":
                date = int(f[2])
                if not 1 <= date <= 31:
                    raise ValueError
                out["month_days"] = [date]
            elif f[4] != "*":
                nums = set()
                for part in f[4].split(","):
                    a, _, b = part.partition("-")
                    lo, hi = int(a), int(b or a)
                    if not 0 <= lo <= hi <= 7:
                        raise ValueError
                    nums.update(n % 7 for n in range(lo, hi + 1))
                names = {v: k for k, v in DAYS.items()}
                if len(nums) < 7:
                    out["days"] = [names[n] for n in sorted(nums, key=lambda n: (n - 1) % 7)]
            zone = t.get("timezone")
            if isinstance(zone, str) and zone and zone != tz:
                from zoneinfo import ZoneInfo
                ZoneInfo(zone)
                out["tz"] = zone
            return out
        if kind == "random":
            n = int(t.get("perWeek"))
            if not 1 <= n <= 30:
                raise ValueError
            return {"type": "random", "per": "week", "count": n}
        if kind == "input_event" and t.get("event") == "item.saved":
            return {"type": "new_items"}
    except Exception:  # noqa: BLE001 - any trigger this cannot read is one it cannot run
        raise Refused("That time cannot be read. Pick it again in the editor.", 422) from None
    raise Refused(NOT_BUILT["trigger"], 422)


def title_of(spec, text, words=None):
    """A short name for a rule that has none of the person's: what it is for. `words`: its schedule in the engine's
    own words, added when the app's trigger cannot say it."""
    c = spec.get("content") or {}
    base = (c.get("text") if c.get("source") == "note" else None) or c.get("goal") or \
        {"todos": "My to-dos", "recap": "Weekly recap", "trends": "What I have been into"}.get(c.get("source")) or \
        (text or "").strip() or "Rule"
    base = " ".join(str(base).split())
    base = base[:1].upper() + base[1:]
    if words:
        base = f"{base} ({words})"
    return base if len(base) <= TITLE_MOST else base[:TITLE_MOST - 1].rstrip() + "…"


def access_of(spec):
    """What the rule reads, as the engine runs it (not a wish kept beside it)."""
    c = spec.get("content") or {}
    return {"history": c.get("source") not in ("note",), "outside": (c.get("outside") or "none") != "none",
            "shared": False}


def run_record(row, ident, seen, app=None, acts=None):
    """`app` (mvp84, app-branch R-B1): the rule's own row of the app; a run whose sends were kept names the chat
    and the turn that hold them. The words are kept once, there."""
    was = row.get("status")
    if was in FAILED:
        status, error = "failed", FAILED[was]
    elif was in DONE or (was in DONE_MANUAL and row.get("kind") == "manual"):
        status, error = "succeeded", None
    elif was == "sending":
        status, error = "running", None
    elif was == "picked":                # a timed run that chose its picks and never got to sending them
        status, error = "failed", UNFINISHED
    else:                                # "unknown", or a status this page was never told of: never "succeeded"
        status, error = "unconfirmed", UNCONFIRMED
    out = {"id": f"n{row['id']}", "ruleId": ident, "firedAt": _iso(row.get("at")) or _iso(datetime.now(timezone.utc)),
           "status": status, "seen": bool(seen)}
    turn = ((app or {}).get("runTurns") or {}).get(str(row["id"]))
    if turn and (app or {}).get("runsChatId"):
        out["chatId"], out["turnId"] = app["runsChatId"], turn
    if error:
        out["error"] = error
    elif status == "succeeded" and row.get("n_picks") and was not in ("none", "none_sent", "empty_quiet"):
        n = int(row["n_picks"])
        picks = f"{n} pick{'s' if n != 1 else ''}"
        # what the actions of this run say happened to an email, where it had one (actions/email.py)
        mail = {a["status"] for a in acts or () if a.get("action") == "email.send"}
        if "outbox" in mail:
            out["summary"] = f"Sent {picks} here. The email was saved as a file on this computer, not sent"
        elif "done" in mail:
            out["summary"] = f"Sent {picks}. The email was handed to the mail provider"
        else:
            out["summary"] = f"Sent {picks}"
    return out


def utf16(text):
    """How long a JavaScript string of this text is: the app cuts its strings by these units."""
    return len(text.encode("utf-16-le")) // 2


SMALL_WORDS = frozenset("the and for with from that this what when how are was you your about into not but".split())


def find(text, query):
    """Where `query` first is in `text`, ignoring case, as the app's own matcher: (start, end) in characters."""
    q = query.strip()
    if not q:
        return None
    low = text.lower()
    at = low.find(q.lower()) if len(low) == len(text) and len(q.lower()) == len(q) else text.find(q)
    return None if at < 0 else (at, at + len(q))


def snippet(text, query, width=40):
    """A little of `text` around the match, on one line, cut at words, with "…" where it is cut (the app's
    snippetAround). The match's place is counted in UTF-16 units, since that is how the app slices."""
    line = " ".join(text.split())
    m = find(line, query)
    if not m:
        return None
    room = max(0, width - (m[1] - m[0]))
    start = max(0, m[0] - room // 4)
    end = min(len(line), start + width)
    start = max(0, min(start, end - width))
    if start > 0:
        space = line.find(" ", start)
        if 0 < space < m[0]:
            start = space + 1
    stop = end
    if end < len(line):
        space = line.rfind(" ", 0, end + 1)
        if space > m[1]:
            stop = space
    lead = "…" if start > 0 else ""
    cut = lead + line[start:stop] + ("…" if stop < len(line) else "")
    before = lead + line[start:m[0]]
    return {"text": cut, "match": {"start": utf16(before), "end": utf16(before) + utf16(line[m[0]:m[1]])}}


BOARD_WORDS = ("text", "title", "name", "label", "query", "note")


def board_text(doc):
    """The words on a board, in the order it holds them: each element's own strings and each link's label."""
    if not isinstance(doc, dict):
        return ""
    out = []
    for group in ("elements", "links"):
        for e in doc.get(group) or []:
            if isinstance(e, dict):
                out += [" ".join(e[k].split()) for k in BOARD_WORDS if isinstance(e.get(k), str) and e[k].strip()]
    return " \n ".join(out)[:200_000]


def turns_text(turns):
    """A chat's kept turns as the app reads them for its search: what was asked and the answer's text (never a
    citation or a card)."""
    parts = []
    for t in turns or []:
        if isinstance(t.get("prompt"), str):
            parts.append(t["prompt"])
        for b in t.get("blocks") or []:
            for i in (b.get("inlines") if isinstance(b, dict) else None) or []:
                if isinstance(i, dict) and isinstance(i.get("text"), str):
                    parts.append(i["text"])
    return " ".join(parts)


# mvp83 (app-branch R-B6): a few rules to start from. Each is words the person can change before saving: it is
# made like any rule of the page (interpreted, previewed, started by them). Only kinds this engine runs.
TEMPLATES = (
    {"id": "tpl_weekly_saves", "title": "A weekly pick from what I saved",
     "description": "Three things you saved this week, sent on Sunday evening.",
     "text": "send me 3 things I saved this week", "cron": "0 18 * * 0", "icon": "digest"},
    {"id": "tpl_old_saves", "title": "Something I saved and forgot",
     "description": "One thing you saved a while ago, a few times a week at a time you will not expect.",
     "text": "send me one thing I saved more than a month ago", "random": 3, "icon": "trend"},
    {"id": "tpl_reminder", "title": "A reminder that repeats",
     "description": "A line of your own, sent each Monday morning. Change the words and the time.",
     "text": "remind me to look through what I saved", "cron": "0 9 * * 1", "icon": "bell"},
)


def templates(person):
    tz = person.get("timezone") or "UTC"
    out = []
    for t in TEMPLATES:
        when = {"type": "random", "perWeek": t["random"]} if t.get("random") else \
            {"type": "schedule", "cron": t["cron"], "timezone": tz}
        out.append({"id": t["id"], "kind": "rule", "title": t["title"], "description": t["description"],
                    "text": t["text"], "when": when, "icon": t["icon"]})
    return out


class Rules:
    """What /app/rules and /app/search answer. `bot`: the handler (its store and clock); `kept`: appstore's Service."""

    def __init__(self, bot, kept):
        from . import tasks_port
        self.bot, self.kept = bot, kept
        self.tasks = tasks_port.Tasks(bot, kept)     # mvp86 (A-045 stage 1): records of `kind: task`

    def _task(self, h, ident):
        """mvp86: the tasks module when this id is a task's and tasks are on, else None."""
        from . import tasks_port
        return self.tasks if tasks_port.on() and self.tasks.has(h, ident) else None

    # ---------- the app's own part of a rule ----------
    def _app(self, h, ident):
        return self.kept.store.get(h, "rule_app", ident) or {}

    def _app_put(self, h, ident, row):
        self.kept.store.write(h, [("put", "rule_app", "", ident, dict(row, id=ident), 0)])

    def made_in(self, h, key, chat):
        """A rule was made in this chat of the app."""
        if isinstance(chat, str) and ID.match(chat) and not self._app(h, key).get("chatId"):
            self._app_put(h, key, dict(self._app(h, key), chatId=chat))

    def draft_row(self, h, chat, at):
        """A rule waits for its YES: its own id from now on, the chat it was asked in, and its pending row's
        moment (so this row is only ever handed to the rule this very draft becomes)."""
        self.forget_draft(h)
        row = {"appId": "d_" + secrets.token_hex(6), "at": at}
        if isinstance(chat, str) and ID.match(chat):
            row["chatId"] = chat
        self._app_put(h, DRAFT, row)

    def _key(self, h, ident):
        """The key a rule's app row is kept under (`draft`, or r<number>) for an id the app names: that key itself,
        or the id the rule was given while it waited or on the page."""
        if ident == DRAFT or engine_id(ident) is not None:
            return ident
        for row in self.kept.store.rows(h, "rule_app"):
            if row.get("appId") == ident:
                return row["id"]
        return None

    def forget_draft(self, h):
        if self._app(h, DRAFT):
            self.kept.store.write(h, [("del", "rule_app", "", DRAFT)])

    def draft_became(self, h, rule_id, at):
        """The draft was started: what the app knew of it goes to the rule it became. A row left by an earlier
        draft (declined, expired, replaced) is not this one's: it goes, and nothing is handed on."""
        row = self._app(h, DRAFT)
        if row:
            self.kept.store.write(h, [("del", "rule_app", "", DRAFT)])
            if at and row.get("at") == at:
                self._app_put(h, rid(rule_id), {k: v for k, v in row.items() if k not in ("id", "at")})

    # ---------- mvp84 (app-branch R-B9, R-B1): the rule's own chat, where what it sends lands ----------
    def runs_chat(self, person, rule_id):
        """-> the id of the rule's own chat, made the first time it is needed (and again if the person deleted
        it), through the workspace's own change, so every listening app hears of it. None: the rule is gone."""
        h, key = person["handle"], rid(rule_id)
        row = self.bot.store.rule(rule_id)
        if not row or row["handle"] != h:
            return None
        app = dict(self._app(h, key))
        have = app.get("runsChatId")
        if have and self.kept.store.get(h, "chat", have) is not None:
            return have
        rec = self._record(person, row) or {}
        project = rec.get("projectId")
        if project is not None and self.kept.store.get(h, "project", project) is None:
            project = None
        cid = "rc_" + secrets.token_hex(8)
        self.kept.change(h, {"changeId": "change_" + secrets.token_hex(8), "at": _iso(self.bot.clock()),
                             "type": "chat.create",
                             "chat": {"id": cid, "title": rec.get("title") or "Rule", "projectId": project}})
        self._app_put(h, key, dict(self._app(h, key), runsChatId=cid))
        return cid

    def sent(self, person, rule_id, run_id, blocks):
        """What a run of the rule sent, as one turn of the rule's chat (no prompt: nobody asked). The run's record
        then names the turn. -> the turn's id, or None."""
        h, key = person["handle"], rid(rule_id)
        cid = self.runs_chat(person, rule_id)
        if cid is None or not blocks:
            return None
        app = self._app(h, key)
        turn = {"id": "srv_" + secrets.token_hex(12), "prompt": "", "blocks": blocks, "status": "done",
                "at": _iso(self.bot.clock()), "ruleId": app.get("appId") or key}
        if run_id is not None:
            turn["runId"] = f"n{run_id}"
        if not self.kept.server_turn(h, cid, turn):
            return None
        if run_id is not None:
            turns = dict(app.get("runTurns") or {})
            turns[str(run_id)] = turn["id"]
            for old in sorted(turns, key=int)[:-RUN_TURNS]:
                turns.pop(old)
            self._app_put(h, key, dict(self._app(h, key), runTurns=turns))
        return turn["id"]

    def flagged(self, h):
        """The chats a rule hangs off (the one it was set up in, and its own): the sidebar's rule icon."""
        out = set()
        for row in self.kept.store.rows(h, "rule_app"):
            n = engine_id(row.get("id") or "")
            if n is not None:
                r = self.bot.store.rule(n)
                if not r or r["handle"] != h or r["status"] not in SHOWN:
                    continue
            out.update(c for c in (row.get("chatId"), row.get("runsChatId")) if c)
        from . import tasks_port
        if tasks_port.on():
            out |= self.tasks.flagged(h)
        return out

    # ---------- reading ----------
    def _pending(self, h):
        p = self.bot._live_pending(h, self.bot.clock())
        if p and p["kind"] == "confirm_rule" and not p["payload"].get("change_of") and p["payload"].get("spec"):
            return p
        return None

    def _change(self, h, rule_id):
        """The change of this started rule that waits for its Start (made on its page), or None."""
        p = self.bot._live_pending(h, self.bot.clock())
        pl = (p or {}).get("payload") or {}
        if p and p["kind"] == "confirm_rule" and pl.get("page") and pl.get("change_of") == rule_id and pl.get("spec"):
            return p
        return None

    def _unseen(self, h, rule_id, app):
        through, opened = int(app.get("seenThrough") or 0), set(app.get("seenRuns") or [])
        rows = self.bot.store.rule_runs(h, rule_id, RUN_KINDS, limit=UNSEEN_LOOK, skip=NOT_RUNS)
        return sum(1 for r in rows if r["id"] > through and r["id"] not in opened)

    def _record(self, person, row):
        from ..schedule import describe
        from ..schema import RuleSpec
        h, spec = person["handle"], row["spec"]
        app = self._app(h, rid(row["id"]))
        ident = app.get("appId") or rid(row["id"])
        when, exact = trigger_of(spec.get("when") or {}, person["timezone"], row.get("next_run_at"),
                                 row.get("last_run_at") or row.get("created_at"))
        if when is None:
            return None       # run when asked (a saved request): the page has no shape for it
        words = None
        if not exact:
            try:
                words = describe(RuleSpec.model_validate(spec).when)
            except Exception:  # noqa: BLE001
                words = None
        created = _iso(row.get("created_at")) or _iso(self.bot.clock())
        out = {"id": ident, "kind": "rule",
               "title": app.get("title") or title_of(spec, row.get("text"), words),
               "text": row.get("text") or "", "when": when,
               "status": {"done": "completed"}.get(row["status"], row["status"]),
               "source": "self" if app.get("page") else "chat", "projectId": app.get("projectId"), "unseen": self._unseen(h, row["id"], app),
               "createdBy": "user", "permission": "manual", "allowed": [], "connectors": [],
               "access": access_of(spec), "notify": {"on": False, "push": True, "email": False},
               "createdAt": created, "updatedAt": _iso(app.get("updatedAt")) or created}
        if app.get("chatId"):
            out["chatId"] = app["chatId"]
        if app.get("runsChatId"):
            out["runsChatId"] = app["runsChatId"]     # mvp84 (R-B9): the rule's own chat, where its sends land
        ch = self._change(h, row["id"])
        if ch:
            # mvp84 (R-B4): a change of its words or time waits for its Start; the rule runs as it was until then
            cw, _x = trigger_of(ch["payload"]["spec"].get("when") or {}, person["timezone"], None, ch.get("at"))
            out["change"] = {"text": ch["payload"].get("text") or "", "when": cw,
                             "preview": {"text": ch["payload"].get("preview") or "",
                                         "seen": bool(ch["payload"].get("seen"))}}
            out["statusNote"] = CHANGE_NOTE
        if row["status"] == "done":
            out["statusNote"] = "It has run"
        # its last timed send, or a run the person started themselves since (A-044), whichever is later
        asked = self.bot.store.rule_runs(row["handle"], row["id"], ("manual",), limit=1, skip=NOT_RUNS + tuple(FAILED))
        last = max([t for t in (_iso(row.get("last_run_at")), _iso(asked[0].get("at")) if asked else None) if t],
                   default=None)
        if last:
            out["lastRunAt"] = last
        if row["status"] == "active" and _iso(row.get("next_run_at")):
            out["nextRunAt"] = _iso(row["next_run_at"])
        return out

    def _draft(self, person, p):
        h, spec = person["handle"], p["payload"]["spec"]
        app = self._app(h, DRAFT)
        if app.get("at") != p.get("at"):
            app = {}          # a row an earlier draft left: not this one's
        at = _iso(p.get("at")) or _iso(self.bot.clock())
        when, exact = trigger_of(spec.get("when") or {}, person["timezone"], None, p.get("at"))
        if when is None:
            return None
        out = {"id": app.get("appId") or DRAFT, "kind": "rule",
               "title": app.get("title") or title_of(spec, p["payload"].get("text")),
               "text": p["payload"].get("text") or "", "when": when, "status": "draft", "statusNote": DRAFT_NOTE,
               "source": "self" if p["payload"].get("page") else "chat", "projectId": app.get("projectId"),
               "unseen": 0, "createdBy": "user",
               "permission": "manual", "allowed": [], "connectors": [], "access": access_of(spec),
               "notify": {"on": False, "push": True, "email": False}, "createdAt": at, "updatedAt": at}
        if app.get("chatId"):
            out["chatId"] = app["chatId"]
        if p["payload"].get("page") and p["payload"].get("preview"):
            # made on the page: its preview has been shown to nobody yet. The app must show this before its Start
            # button (A-036). Not a field of the app's record today.
            out["preview"] = {"text": p["payload"]["preview"], "seen": bool(p["payload"].get("seen"))}
        return out

    def list(self, person):
        h = person["handle"]
        out = [r for r in (self._record(person, row) for row in self.bot.store.rules(h, statuses=SHOWN)) if r]
        p = self._pending(h)
        if p:
            d = self._draft(person, p)
            if d:
                out.append(d)
        from . import tasks_port
        if tasks_port.on():
            out += self.tasks.list(person)
        return out

    def _row(self, h, ident):
        n = engine_id(self._key(h, ident) or "")
        row = self.bot.store.rule(n) if n is not None else None
        if not row or row["handle"] != h or row["status"] not in SHOWN:
            raise Refused("No such rule.", 404)
        return row

    def runs(self, person, ident, cursor=None, limit=RUNS_PAGE):
        h = person["handle"]
        if self._task(h, ident):
            return self.tasks.runs(person, ident, cursor, limit)
        if self._key(h, ident) == DRAFT:
            p = self._pending(h)
            if not p:
                raise Refused("No such rule.", 404)
            return {"runs": []}        # its preview is not a run of a rule
        row = self._row(h, ident)
        try:
            limit = max(1, min(RUNS_MOST, int(limit)))
        except (TypeError, ValueError):
            limit = RUNS_PAGE
        before = None
        if cursor:
            m = re.fullmatch(r"n(\d{1,12})", str(cursor))
            if not m:
                raise Refused("That page of runs cannot be read.", 400)
            before = int(m.group(1))
        rows = self.bot.store.rule_runs(h, row["id"], RUN_KINDS, limit=limit + 1, before=before, skip=NOT_RUNS)
        app = self._app(h, rid(row["id"]))
        through, opened = int(app.get("seenThrough") or 0), set(app.get("seenRuns") or [])
        acts = self.bot.store.run_actions(h, [r["id"] for r in rows[:limit]])
        out = {"runs": [run_record(r, ident, r["id"] <= through or r["id"] in opened, app, acts.get(r["id"]))
                        for r in rows[:limit]]}
        if len(rows) > limit:
            out["next"] = f"n{rows[limit - 1]['id']}"
        return out

    # ---------- what the person does on the page ----------
    def seen(self, person, ident):
        h = person["handle"]
        if self._task(h, ident):
            return self.tasks.seen(person, ident)
        if self._key(h, ident) == DRAFT:
            return
        row = self._row(h, ident)
        ident = rid(row["id"])
        newest = self.bot.store.rule_runs(h, row["id"], RUN_KINDS, limit=1, skip=NOT_RUNS)
        app = dict(self._app(h, ident))
        app["seenThrough"], app["seenRuns"] = max(int(app.get("seenThrough") or 0), newest[0]["id"] if newest else 0), []
        self._app_put(h, ident, app)

    def run_seen(self, person, ident, run):
        h = person["handle"]
        if self._task(h, ident):
            return self.tasks.run_seen(person, ident, run)
        row = self._row(h, ident)
        m = re.fullmatch(r"n(\d{1,12})", run or "")
        got = self.bot.store.run_of_rule(h, row["id"], int(m.group(1))) if m else None
        if not got:
            raise Refused("No such run.", 404)
        ident = rid(row["id"])
        app = dict(self._app(h, ident))
        opened = [n for n in (app.get("seenRuns") or []) if n != got["id"]] + [got["id"]]
        app["seenRuns"] = opened[-SEEN_MOST:]
        self._app_put(h, ident, app)

    def run_now(self, person, ident, key=None):
        """POST /rules/{id}/run (A-044): the rule runs now because the person asked, as "run 1" does in a chat. Its
        times and its count of sends are not touched. The answer goes where its timed sends go; what comes back is
        the run's record, once it is over. The same `key` again answers the run it made, and runs nothing."""
        from ..channels.base import SendUncertain
        from ..schema import RuleSpec
        h, bot = person["handle"], self.bot
        if self._task(h, ident):
            return self.tasks.run_now(person, ident, key)
        if self._key(h, ident) == DRAFT:
            raise Refused("It is waiting for its YES. Start it first.", 409)
        name = rid(self._row(h, ident)["id"])
        key = key if isinstance(key, str) and ID.match(key) else None
        with bot.lock_for(h):                       # not while a message of theirs is handled, nor beside its tick
            row = self._row(h, ident)
            if row["status"] not in ("active", "paused"):
                raise Refused("It has run. Ask for a new one in a chat.", 409)
            app = dict(self._app(h, name))
            if key and app.get("runKey") == key:
                got = bot.store.run_of_rule(h, row["id"], int(app.get("runId") or 0))
                if got:
                    return {"run": run_record(got, ident, False, self._app(h, name),
                                              bot.store.run_actions(h, [got["id"]]).get(got["id"]))}
            person = bot.store.person(h)
            spec = RuleSpec.model_validate(row["spec"])
            if spec.content.source in ("library", "recent"):
                over = bot._over_cap(person)        # checked before any paid call; said here, never in the thread
                if over:
                    raise Refused(OVER_TOTAL if over == "total" else OVER_DAY, 429)
            bot._tl.lang = None                     # written in English, as its timed sends are
            before = (bot.store.last_answer(h), bot.store.get_state(f"lines:{h}"),
                      bot.store.get_state(f"linekinds:{h}"), bot.store.get_state(f"facts:{h}"))
            msg, run_id, _n = bot.run(person, spec, "manual", rule_id=row["id"])
            if key:                                 # kept before anything is sent: a retry never sends twice
                self._app_put(h, name, dict(self._app(h, name), runKey=key, runId=run_id))
            if not bot._run_failed(run_id):         # a failed run sends nothing: an error text would be unprompted
                # marked before the send, as a timed run is: a stop from here on reads "unconfirmed", never "sent"
                picked = bot.store.run_of_rule(h, row["id"], run_id)["status"]
                bot.store.x("UPDATE runs SET status='sending' WHERE id=?", (run_id,))
                try:
                    bot.deliver(person, spec, msg, run_id, kind="manual", rule_id=row["id"],
                                request_text=row.get("text"))
                    bot.store.x("UPDATE runs SET status=? WHERE id=? AND status='sending'", (picked, run_id))
                except SendUncertain:               # it may have gone out: its deliveries are kept
                    bot.store.x("UPDATE runs SET status='unknown', error='SendUncertain' WHERE id=?", (run_id,))
                except Exception as e:  # noqa: BLE001 - a clear failure: nothing went out
                    bot.store.x("UPDATE runs SET status='send_failed', error=? WHERE id=?",
                                (type(e).__name__, run_id))
                    bot._unrecord(h, run_id, before)
            return {"run": run_record(bot.store.run_of_rule(h, row["id"], run_id), ident, False, self._app(h, name),
                                      bot.store.run_actions(h, [run_id]).get(run_id))}

    def create(self, person, body):
        """POST /rules (A-036): a rule made on the page. It is compiled, held with its preview, and answered as a
        draft under the id the app gave it; that id stays its id once it starts. A scheduled task is refused: no
        part of this server runs a stored prompt. The same id sent again answers the kept rule, unpaid."""
        h = person["handle"]
        if not isinstance(body, dict):
            raise Refused("Send a rule.", 400)
        if body.get("kind") == "task":
            from . import tasks_port
            if not tasks_port.on():
                raise Refused(NOT_BUILT["task"], 422)
            return self.tasks.create(person, body)      # mvp86 (A-045 stage 1)
        ident, text = body.get("id"), body.get("text")
        if not (isinstance(ident, str) and ID.match(ident)) or ident == DRAFT or engine_id(ident) is not None:
            raise Refused("That rule has no usable id.", 400)
        key = self._key(h, ident)
        if key == DRAFT and self._pending(h) and self._app(h, DRAFT).get("at") == self._pending(h).get("at"):
            return self._draft(person, self._pending(h))
        if key and key != DRAFT:
            row = self.bot.store.rule(engine_id(key))
            if row and row["handle"] == h and row["status"] in SHOWN:
                return self._record(person, row)
        if not isinstance(text, str) or not text.strip() or len(text) > TEXT_MOST:
            raise Refused("Say what it should send you, in up to 2,000 characters.", 400)
        title, project = body.get("title"), body.get("projectId")
        if title is not None and not (isinstance(title, str) and len(title) <= TITLE_MOST):
            raise Refused("A title is 1 to 120 characters.", 400)
        if project is not None and not (isinstance(project, str) and ID.match(project)
                                        and self.kept.store.get(h, "project", project)):
            raise Refused("No such project.", 400)
        # mvp87 (app-branch R-B7): what the editor chose and a rule cannot keep is refused in words, not dropped
        if body.get("permission") not in (None, "manual"):
            raise Refused(NOT_BUILT["permission"], 422)
        if isinstance(body.get("notify"), dict) and body["notify"].get("on"):
            raise Refused(NOT_BUILT["notify"], 422)
        acc = body.get("access")
        if isinstance(acc, dict) and (acc.get("outside") or acc.get("shared")):
            raise Refused(NOT_BUILT["access"], 422)
        when = when_of(body.get("when"), person["timezone"])
        with self.bot.lock_for(h):
            got = self.bot.rule_from_page(person, " ".join(text.split()), when)
            if got.get("error"):
                raise Refused(got["error"], got.get("status") or 422)
            p = self._pending(h)
            row = dict(self._app(h, DRAFT), appId=ident, page=True, at=p.get("at"))   # (the draft's own row)
            if title and title.strip():
                row["title"] = " ".join(title.split())
            if project:
                row["projectId"] = project
            self._app_put(h, DRAFT, row)
            return self._draft(person, p)

    def change(self, person, ident, body):
        """PATCH: the rule as kept afterwards. Every field of the change is checked before anything is written."""
        h = person["handle"]
        if not isinstance(body, dict) or not body:
            raise Refused("Send what to change.", 400)
        if self._task(h, ident):
            return self.tasks.change(person, ident, body)
        known = ("title", "text", "when", "status", "permission", "model", "allowed", "connectors", "access",
                 "notify", "projectId", "previewSeen", "change")
        if any(k not in known for k in body):
            raise Refused("That is not something a rule has.", 400)
        if self._key(h, ident) == DRAFT:
            return self._change_draft(person, body)
        seen = body.get("previewSeen") is True
        body = {k: v for k, v in body.items() if k != "previewSeen"}   # (a Start sent again, once it has started)
        if not body:
            raise Refused("Send what to change.", 400)
        row = self._row(h, ident)
        ident = rid(row["id"])
        if "text" in body or "when" in body or "change" in body:
            # mvp85 (app-branch R-B8): a new title or project sent with new words is taken on its own first, so it
            # is not lost when the words or time are refused
            side = {k: body[k] for k in ("title", "projectId") if k in body}
            if side and "change" not in body:
                self.change(person, ident, side)
                body = {k: v for k, v in body.items() if k not in side}
            return self._change_started(person, row, body)      # mvp84 (R-B4)
        if body.get("status") == "active" and seen and self._change(h, row["id"]):
            with self.bot.lock_for(h):                          # "Start it" on the change's preview: its yes
                ch = self._change(h, row["id"])
                why = self.bot.page_change_yes(person, ch["payload"]) if ch else None
                if why:
                    raise Refused(why, 409)
                self._app_put(h, ident, dict(self._app(h, ident), updatedAt=self.bot.clock().isoformat()))
            row = self._row(h, ident)
        for k in ("model", "allowed", "connectors", "access", "notify"):
            if k in body:
                raise Refused(NOT_BUILT[k], 422)
        if "permission" in body and body["permission"] != "manual":
            raise Refused(NOT_BUILT["permission"], 422)
        app, touched = dict(self._app(h, ident)), False
        if "title" in body:
            t = body["title"]
            if not isinstance(t, str) or not t.strip() or len(t) > TITLE_MOST:
                raise Refused("A title is 1 to 120 characters.", 400)
            app["title"], touched = " ".join(t.split()), True
        if "projectId" in body:
            p = body["projectId"]
            if p is not None and not (isinstance(p, str) and ID.match(p) and self.kept.store.get(h, "project", p)):
                raise Refused("No such project.", 400)
            app["projectId"], touched = p, True
        status = body.get("status")
        if "status" in body:
            if status not in ("active", "paused"):
                raise Refused("A rule can be paused or set going again here.", 422)
            if row["status"] == "done":
                raise Refused("It has run. Ask for a new one in a chat.", 409)
        now = self.bot.clock()
        with self.bot.lock_for(h):
            if status == "paused" and row["status"] == "active":
                self.bot.store.pause_rule(row["id"])
            elif status == "active" and row["status"] == "paused":
                from ..schema import RuleSpec
                state, nxt = self.bot._next_for(RuleSpec.model_validate(row["spec"]), person, now, row)
                self.bot.store.set_slot(row["id"], nxt, state)
                self.bot.store.update_rule(row["id"], paused_until=None)
            if touched or status:
                app["updatedAt"] = now.isoformat()
                self._app_put(h, ident, app)
        return self._record(person, self.bot.store.rule(row["id"]))

    def _words_and_time(self, person, body, text, when):
        """What a change of `text` and/or `when` asks for, checked: (the words, the stored when)."""
        if "text" in body:
            text = body["text"]
            if not isinstance(text, str) or not text.strip() or len(text) > TEXT_MOST:
                raise Refused("Say what it should send you, in up to 2,000 characters.", 400)
            text = " ".join(text.split())
        if "when" in body:
            when = when_of(body["when"], person["timezone"])
        return text, when

    def _change_started(self, person, row, body):
        """mvp84 (app-branch R-B4, F35): a started rule's words or time. Nothing of the rule changes here: the
        change is read and previewed like a new rule, and waits for "Start it" (`status: active` with
        `previewSeen: true`). `change: null` drops a waiting change. The rule runs as it was meanwhile."""
        h = person["handle"]
        if "change" in body:
            if body["change"] is not None or set(body) != {"change"}:
                raise Refused("Send \"change\": null alone to drop a waiting change.", 400)
            with self.bot.lock_for(h):
                if self._change(h, row["id"]):
                    self.bot.store.clear_pending(h)
            return self._record(person, self.bot.store.rule(row["id"]))
        if not set(body) <= {"text", "when"}:
            raise Refused("Change its words or its time alone, then start the change.", 400)
        if row["status"] not in ("active", "paused"):
            raise Refused("It has run. Ask for a new one in a chat.", 409)
        text, when = self._words_and_time(person, body, row.get("text") or "", (row["spec"] or {}).get("when"))
        with self.bot.lock_for(h):
            got = self.bot.rule_from_page(person, text, when, change_of=row["id"])
            if got.get("error"):
                raise Refused(got["error"], got.get("status") or 422)
        return self._record(person, self.bot.store.rule(row["id"]))

    def _change_draft(self, person, body):
        h = person["handle"]
        if set(body) & {"text", "when"} and set(body) <= {"text", "when"}:
            # mvp84 (app-branch R-B4, F37): the waiting rule's words or time change where it is: a new preview
            # under the same id, title and project, which waits for its Start again
            with self.bot.lock_for(h):
                p = self._pending(h)
                if not p:
                    raise Refused("No such rule.", 404)
                keep = dict(self._app(h, DRAFT)) if self._app(h, DRAFT).get("at") == p.get("at") else {}
                text, when = self._words_and_time(person, body, p["payload"].get("text") or "",
                                                  p["payload"]["spec"].get("when"))
                got = self.bot.rule_from_page(person, text, when)
                if got.get("error"):
                    raise Refused(got["error"], got.get("status") or 422)
                p = self._pending(h)
                row = dict(self._app(h, DRAFT), page=True, at=p.get("at"),
                           **{k: keep[k] for k in ("appId", "title", "projectId", "chatId") if keep.get(k)})
                self._app_put(h, DRAFT, row)
                return self._draft(person, p)
        if not {"status"} <= set(body) <= {"status", "previewSeen"} or body["status"] != "active":
            raise Refused("It is waiting for its YES: start it here, or change its words or time.", 409)
        with self.bot.lock_for(h):
            p = self._pending(h)
            if not p:
                raise Refused("No such rule.", 404)
            if p["payload"].get("page") and not p["payload"].get("seen"):
                # made on the page: no recurring rule starts on a preview nobody saw (06 > Safety limits)
                if body.get("previewSeen") is not True:
                    raise Refused("Show its preview first, then start it.", 409)
                p = dict(p, payload=dict(p["payload"], seen=True))
                self.bot.store.set_pending(h, "confirm_rule", p["payload"], at=datetime.fromisoformat(p["at"]))
            before = {r["id"] for r in self.bot.store.rules(h, statuses=SHOWN)}
            self.bot._confirm(person, p)      # the same YES as in the chat: its start line goes to the thread
            made = [r for r in self.bot.store.rules(h, statuses=SHOWN) if r["id"] not in before]
            if not made:
                raise Refused("It could not be started: its time may have passed. Ask again in a chat.", 409)
            return self._record(person, made[0])   # (handler._app_rule moved the draft's row to it)

    # ---------- the search (⌘K): bodies only; the app matches titles itself ----------
    def remove(self, person, ident):
        """mvp86: DELETE /rules/{id}. A task goes with its runs. A rule is ended in a chat, as before."""
        if self._task(person["handle"], ident):
            return self.tasks.remove(person, ident)
        self._row(person["handle"], ident)
        raise Refused("A rule is ended in a chat: ask for it to stop.", 422)

    def search(self, person, query, kind=None, limit=60):
        h = person["handle"]
        q = (query or "").strip()
        if not q or len(q) > 200:
            return []
        try:
            limit = max(1, min(100, int(limit)))
        except (TypeError, ValueError):
            limit = 60
        snap, hits = self.kept.snapshot(h), []
        words = [w for w in dict.fromkeys(q.lower().split()) if len(w) >= 3 and w not in SMALL_WORDS]

        def add(k, ident, title, body, at):
            if kind not in (None, k) or find(str(title or ""), q):
                return        # a match in the title is the app's own to show
            s, together = snippet(body or "", q), True
            if not s and len(words) > 1 and all(find(body or "", w) for w in words):
                # mvp93 (app-branch X-B3): every word is there, apart. Listed after the hits that hold them together.
                s, together = snippet(body or "", max(words, key=len)), False
            if s:
                hits.append(((together, str(at or "")), {"kind": k, "id": ident, "snippet": s}))

        docs = {d.get("id"): d for d in self.kept.boards(h)} if kind in (None, "board") else {}
        for c in snap["chats"]:
            if c.get("kind") == "board":
                # mvp87 (app-branch X-B2): what is on a board (its text, notes, names, labels and the titles of its
                # media, as the app saved them), listed as a board. It has no turns to search.
                add("board", c["id"], c.get("title"), board_text(docs.get(c["id"])), c.get("updatedAt"))
            elif c.get("kind") == "scroll":
                body = " ".join(str(s.get("query") or "") for s in self.kept.searches(h, c["id"]))
                add("scroll", c["id"], c.get("title"), body, c.get("updatedAt"))
            else:
                add("chat", c["id"], c.get("title"), turns_text(self.kept.turns(h, c["id"])), c.get("updatedAt"))
        for p in snap["projects"]:
            add("project", p["id"], p.get("name"), " ".join(str(p.get(k) or "") for k in ("description", "instructions")),
                p.get("updatedAt"))
        if kind in (None, "rule"):
            for r in self.list(person):
                add("rule", r["id"], r["title"], r["text"], r["updatedAt"])
        hits.sort(key=lambda x: x[0], reverse=True)
        return [x[1] for x in hits[:limit]]

