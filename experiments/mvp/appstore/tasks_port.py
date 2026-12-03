"""mvp86 (A-045, stage 1; app-branch R-B5): scheduled tasks. A task is a prompt of the person's and a time. At that
time the chat core runs the prompt with its read tools alone and the answer is kept with the run, in the task's own
chat. Nothing is changed anywhere: no card is proposed, no word of the prompt is kept as something they said, no
integration is called (rule 6 holds). Stage 2 (one proposed action that waits for a yes) and stage 3 are not here.

Off unless MVP_TASKS=1: with it off a `kind: task` is refused with 422 as before, and nothing here runs.

Kept behind appstore (kind `task`): the record, its next time, and its newest runs. The words of each answer are kept
once, as a turn of the task's chat."""
import os
import re
import secrets
import zlib
from datetime import datetime, timedelta, timezone

from . import rules_port as RP

KIND = "task"
TASKS_MOST = 20                 # tasks a person may keep
RUNS_KEPT = 100                 # runs remembered for each task (the oldest go)
RUNS_A_DAY = 24                 # runs of all their tasks in 24 hours; past it a run is recorded as not run
STALE = timedelta(minutes=20)   # a run still "running" after this was cut off (the server stopped under it)
RETRY = timedelta(minutes=2)    # a run put off because a turn of theirs was being answered is tried again then
PUT_OFF_MOST = 5                # ... at most this many times; then it is recorded as not run
SHOWN = ("active", "paused", "completed")
WHY = {   # code's own words for a run that did not run or did not finish (never a model's)
    "paused": "It did not run: everything is paused.",
    "cap": "It did not run: today's budget for answers is used up.",
    "claude_cap": "It did not run: the budget for answers is used up.",
    "consent": "It did not run: the assistant has not been agreed to.",
    "switch": "It did not run: the assistant is switched off.",
    "no_key": "It did not run: the assistant is not set up on this server.",
    "busy": "It did not run: an answer of yours was still being written.",
    "many": "It did not run: your tasks have run as often as they may in a day.",
    "cut": "This run did not finish.",
    "none": "It ran, and had nothing it could stand behind to say.",
}
NOT_YET = {
    "permission": "A task on this server only reads for now. It asks nothing and changes nothing.",
    "model": "A task on this server has no model to choose yet.",
    "allowed": "A task on this server takes no actions yet.",
    "connectors": "A task on this server uses no connections yet.",
    "access": "A task on this server reads your history only.",
    "notify": "Notifications for a task are not built yet.",
}
_RUN = re.compile(r"^n(\d{1,9})$")


def on():
    return os.environ.get("MVP_TASKS", "").strip() == "1"


def _now_iso(now):
    return RP._iso(now.isoformat())


class Tasks:
    """What /app/rules answers for a record of `kind: task`. `bot`: the handler (its store and clock); `kept`:
    appstore's Service. `runner(person, id, kind)`: the channel's own way of running one (channels/app.task_run)."""

    def __init__(self, bot, kept):
        self.bot, self.kept, self.runner = bot, kept, None

    # ---------- kept ----------
    def row(self, h, ident):
        if not (isinstance(ident, str) and RP.ID.match(ident)):
            return None
        return self.kept.store.get(h, KIND, ident)

    def rows(self, h):
        return self.kept.store.rows(h, KIND)

    def _put(self, h, row):
        self.kept.store.write(h, [("put", KIND, "", row["id"], row, 0)])

    def has(self, h, ident):
        return self.row(h, ident) is not None

    # ---------- times ----------
    def _next(self, person, row, after):
        """-> the next time it runs after `after` (aware), ISO, or None (a one-off whose time has passed)."""
        from ..schedule import next_run
        from ..schema import When
        h = person["handle"]
        try:
            anchor = datetime.fromisoformat(str(row["createdAt"]).replace("Z", "+00:00"))
        except (KeyError, ValueError):
            anchor = after
        nxt = next_run(When.model_validate(row["engineWhen"]), person["timezone"], after, anchor=anchor,
                       seed=zlib.crc32(row["id"].encode()), quiet=self.bot.store.quiet(h))
        return _now_iso(nxt) if nxt else None

    def _when(self, person, trigger):
        """The page's trigger as the engine's `when`. A task runs at set or random times only."""
        t = trigger if isinstance(trigger, dict) else {}
        if t.get("type") not in ("once", "schedule", "random"):
            raise RP.Refused("A task runs at a set time, on a schedule, or at random times.", 422)
        return RP.when_of(t, person["timezone"])

    # ---------- the app's record ----------
    def record(self, person, row):
        when, _exact = RP.trigger_of(row["engineWhen"], person["timezone"], row.get("nextRunAt"), row.get("createdAt"))
        out = {"id": row["id"], "kind": "task", "title": row["title"], "text": row["text"],
               "when": when or row.get("when"), "status": row["status"], "source": "self",
               "projectId": row.get("projectId"), "unseen": sum(1 for r in row.get("runs") or [] if not r.get("seen")
                                                                and r["status"] != "running"),
               "createdBy": "user", "permission": "manual", "allowed": [], "connectors": [],
               "access": {"history": True, "outside": False, "shared": False},
               "notify": {"on": False, "push": True, "email": False},
               "createdAt": row["createdAt"], "updatedAt": row.get("updatedAt") or row["createdAt"]}
        if row.get("runsChatId"):
            out["runsChatId"] = row["runsChatId"]
        if row["status"] == "completed":
            out["statusNote"] = "It has run"
        if row.get("lastRunAt"):
            out["lastRunAt"] = row["lastRunAt"]
        if row["status"] == "active" and row.get("nextRunAt"):
            out["nextRunAt"] = row["nextRunAt"]
        return out

    def list(self, person):
        return [self.record(person, r) for r in self.rows(person["handle"]) if r.get("status") in SHOWN]

    def run_record(self, row, run):
        out = {"id": run["id"], "ruleId": row["id"], "firedAt": run["firedAt"], "status": run["status"],
               "seen": bool(run.get("seen"))}
        if run.get("turnId") and row.get("runsChatId"):
            out["chatId"], out["turnId"] = row["runsChatId"], run["turnId"]
        if run.get("error"):
            out["error"] = run["error"]
        if run["status"] == "succeeded":
            out["summary"] = "Answered"
        return out

    def runs(self, person, ident, cursor=None, limit=RP.RUNS_PAGE):
        row = self._need(person["handle"], ident)
        try:
            limit = max(1, min(RP.RUNS_MOST, int(limit)))
        except (TypeError, ValueError):
            limit = RP.RUNS_PAGE
        runs = list(reversed(row.get("runs") or []))          # newest first
        if cursor:
            m = _RUN.match(str(cursor))
            if not m:
                raise RP.Refused("That page of runs cannot be read.", 400)
            runs = [r for r in runs if int(r["id"][1:]) < int(m.group(1))]
        out = {"runs": [self.run_record(row, r) for r in runs[:limit]]}
        if len(runs) > limit:
            out["next"] = runs[limit - 1]["id"]
        return out

    def _need(self, h, ident):
        row = self.row(h, ident)
        if not row or row.get("status") not in SHOWN:
            raise RP.Refused("No such rule.", 404)
        return row

    # ---------- what the person does on the page ----------
    def _fields(self, person, body, row):
        """The checked fields of a new task or a change, laid over `row`. Nothing is written here."""
        h, out = person["handle"], dict(row)
        if "text" in body:
            text = body["text"]
            if not isinstance(text, str) or not text.strip() or len(text) > RP.TEXT_MOST:
                raise RP.Refused("Say what it should do, in up to 2,000 characters.", 400)
            out["text"] = text.strip()
        if "title" in body:
            t = body["title"]
            if not isinstance(t, str) or not t.strip() or len(t) > RP.TITLE_MOST:
                raise RP.Refused("A title is 1 to 120 characters.", 400)
            out["title"] = " ".join(t.split())
        if "projectId" in body:
            p = body["projectId"]
            if p is not None and not (isinstance(p, str) and RP.ID.match(p) and self.kept.store.get(h, "project", p)):
                raise RP.Refused("No such project.", 400)
            out["projectId"] = p
        if "when" in body:
            out["engineWhen"] = self._when(person, body["when"])
        for k in ("model", "allowed", "connectors"):
            if body.get(k):
                raise RP.Refused(NOT_YET[k], 422)
        if body.get("permission") not in (None, "manual"):
            raise RP.Refused(NOT_YET["permission"], 422)
        a = body.get("access")
        if isinstance(a, dict) and (a.get("outside") or a.get("shared")):
            raise RP.Refused(NOT_YET["access"], 422)      # (friends' posts are counts only: rule 8)
        n = body.get("notify")
        if isinstance(n, dict) and n.get("on"):
            raise RP.Refused(NOT_YET["notify"], 422)
        return out

    def create(self, person, body):
        """POST /rules with `kind: task`. The same id sent again answers the kept task."""
        h, ident = person["handle"], body.get("id")
        if not (isinstance(ident, str) and RP.ID.match(ident)) or ident == RP.DRAFT or RP.engine_id(ident) is not None:
            raise RP.Refused("That task has no usable id.", 400)
        have = self.row(h, ident)
        if have:
            return self.record(person, have)
        if len([r for r in self.rows(h) if r.get("status") in SHOWN]) >= TASKS_MOST:
            raise RP.Refused(f"You can keep {TASKS_MOST} tasks. Remove one first.", 409)
        if "text" not in body or "when" not in body:
            raise RP.Refused("A task needs what to do and when.", 400)
        now = self.bot.clock()
        row = self._fields(person, body, {"id": ident, "status": "active", "projectId": None,
                                          "createdAt": _now_iso(now), "runs": [], "seq": 0})
        row.setdefault("title", row["text"][:60])
        row["updatedAt"] = row["createdAt"]
        row["nextRunAt"] = self._next(person, row, now)
        if row["nextRunAt"] is None:
            raise RP.Refused("That time has passed. Pick a later one.", 422)
        self._put(h, row)
        return self.record(person, row)

    def change(self, person, ident, body):
        h = person["handle"]
        known = ("title", "text", "when", "status", "permission", "model", "allowed", "connectors", "access",
                 "notify", "projectId", "previewSeen")
        if not isinstance(body, dict) or not body or any(k not in known for k in body):
            raise RP.Refused("That is not something a task has.", 400)
        with self.bot.lock_for(h):                      # not beside a run of it
            old = self._need(h, ident)
            row = self._fields(person, body, old)
            now = self.bot.clock()
            status = body.get("status")
            if "status" in body and status not in ("active", "paused"):
                raise RP.Refused("A task can be paused or set going again here.", 422)
            if status:
                row["status"] = status
            if row["status"] == "active" and ("when" in body or old["status"] != "active"):
                row["nextRunAt"] = self._next(person, row, now)
                if row["nextRunAt"] is None:
                    if "when" in body:
                        raise RP.Refused("That time has passed. Pick a later one.", 422)
                    row["status"] = "completed"
            row["updatedAt"] = _now_iso(now)
            self._put(h, row)
            return self.record(person, row)

    def remove(self, person, ident):
        """DELETE /rules/{id}: the task and its runs go. Its chat stays: it is theirs to delete."""
        h = person["handle"]
        with self.bot.lock_for(h):
            self._need(h, ident)
            self.kept.store.write(h, [("del", KIND, "", ident)])

    def seen(self, person, ident):
        h = person["handle"]
        with self.bot.lock_for(h):
            row = self._need(h, ident)
            row["runs"] = [dict(r, seen=True) if r["status"] != "running" else r for r in row.get("runs") or []]
            self._put(h, row)

    def run_seen(self, person, ident, run):
        h = person["handle"]
        with self.bot.lock_for(h):
            row = self._need(h, ident)
            if not any(r["id"] == run for r in row.get("runs") or []):
                raise RP.Refused("No such run.", 404)
            row["runs"] = [dict(r, seen=True) if r["id"] == run else r for r in row["runs"]]
            self._put(h, row)

    def run_now(self, person, ident, key=None):
        """POST /rules/{id}/run: it runs now because they asked. Its times are not touched. The same `key` again
        answers the run it made."""
        h = person["handle"]
        row = self._need(h, ident)
        key = key if isinstance(key, str) and RP.ID.match(key) else None
        if key and row.get("runKey") == key:
            got = next((r for r in row.get("runs") or [] if r["id"] == row.get("runKeyRun")), None)
            if got:
                return {"run": self.run_record(row, got)}
        if self.runner is None:
            raise RP.Refused(RP.NOT_BUILT["task"], 422)
        run = self.runner(person, ident, "manual", key)
        if run is None:
            raise RP.Refused("An answer of yours is still being written. Try again in a moment.", 409)
        return {"run": self.run_record(self._need(h, ident), run)}

    # ---------- a run (called by the channel, with the person's lock held) ----------
    def due(self, now):
        """-> [(person, task id)] whose time has come, oldest first. A run cut off by a stop is closed here."""
        out = []
        for p in self.bot.store.q("SELECT handle FROM people"):
            h = p["handle"]
            for row in self.rows(h):
                cut = [r for r in row.get("runs") or [] if r["status"] == "running"
                       and self._at(r.get("firedAt")) is not None and now - self._at(r["firedAt"]) > STALE]
                lock = self.bot.lock_for(h)
                if cut and lock.acquire(blocking=False):     # never waited for: closed at a later tick otherwise
                    try:
                        row = self.row(h, row["id"]) or row
                        row["runs"] = [dict(r, status="failed", error=WHY["cut"]) if r in cut else r
                                       for r in row.get("runs") or []]
                        self._put(h, row)
                    finally:
                        lock.release()
                at = self._at(row.get("nextRunAt"))
                if row.get("status") == "active" and at is not None and at <= now:
                    out.append((at, h, row["id"]))
        return [(h, i) for _at, h, i in sorted(out)]

    @staticmethod
    def _at(value):
        try:
            return datetime.fromisoformat(str(value).replace("Z", "+00:00")).astimezone(timezone.utc)
        except (TypeError, ValueError):
            return None

    def put_off(self, person, ident, now):
        """A timed run found a turn of theirs being answered: tried again shortly, a few times, then recorded as
        not run and moved to its next time. Called with the person's lock held (never waited for)."""
        h = person["handle"]
        row = self.row(h, ident)
        if not row or row.get("status") != "active":
            return
        n = int(row.get("putOff") or 0) + 1
        if n <= PUT_OFF_MOST:
            self._put(h, dict(row, putOff=n, nextRunAt=_now_iso(now + RETRY)))
            return
        run = self.claim(person, ident, now, "scheduled")
        if run:
            self.finish(person, ident, run["id"], "failed", why="busy")

    def claim(self, person, ident, now, kind, key=None):
        """The run is written as running and the task moved to its next time BEFORE anything is asked of a model:
        a stop in the middle never runs it twice, and a missed stretch runs it once. -> the run, or None."""
        h = person["handle"]
        row = self.row(h, ident)
        if not row or row.get("status") not in SHOWN:
            return None
        seq = int(row.get("seq") or 0) + 1
        run = {"id": f"n{seq}", "firedAt": _now_iso(now), "status": "running", "kind": kind, "seen": False}
        row = dict(row, seq=seq, runs=(list(row.get("runs") or []) + [run])[-RUNS_KEPT:])
        row.pop("putOff", None)
        if kind == "scheduled":
            row["nextRunAt"] = self._next(person, row, now)
            if row["nextRunAt"] is None:
                row["status"] = "completed"
        if key:
            row["runKey"], row["runKeyRun"] = key, run["id"]
        self._put(h, row)
        return run

    def many(self, h, now):
        """True when their tasks have run as often as they may in 24 hours (the run in hand not counted)."""
        n = 0
        for row in self.rows(h):
            for r in row.get("runs") or []:
                at = self._at(r.get("firedAt"))
                if r["status"] != "running" and not r.get("notRun") and at is not None and \
                        now - at < timedelta(hours=24):
                    n += 1
        return n >= RUNS_A_DAY

    def chat(self, person, ident):
        """-> the id of the task's own chat, made the first time it is needed (and again if they deleted it)."""
        h = person["handle"]
        row = self.row(h, ident)
        if not row:
            return None
        have = row.get("runsChatId")
        if have and self.kept.store.get(h, "chat", have) is not None:
            return have
        project = row.get("projectId")
        if project is not None and self.kept.store.get(h, "project", project) is None:
            project = None
        cid = "tc_" + secrets.token_hex(8)
        self.kept.change(h, {"changeId": "change_" + secrets.token_hex(8), "at": _now_iso(self.bot.clock()),
                             "type": "chat.create", "chat": {"id": cid, "title": row["title"], "projectId": project}})
        self._put(h, dict(self.row(h, ident), runsChatId=cid))
        return cid

    def finish(self, person, ident, run_id, status, why=None, blocks=None, cost=None):
        """The run's end. `blocks`: its answer in the app's shape, kept as one turn of the task's chat (no prompt:
        nobody asked). `why`: a key of WHY, for a run that did not run or did not finish. -> the run as kept."""
        h, now = person["handle"], self.bot.clock()
        turn = None
        if status == "succeeded" and blocks:
            cid = self.chat(person, ident)
            t = {"id": "srv_" + secrets.token_hex(12), "prompt": "", "blocks": blocks, "status": "done",
                 "at": _now_iso(now), "ruleId": ident, "runId": run_id}
            if cid and self.kept.server_turn(h, cid, t):
                turn = t["id"]
            else:
                status, why = "failed", "cut"
        row = self.row(h, ident)
        if not row:
            return None
        done = None
        runs = []
        for r in row.get("runs") or []:
            if r["id"] == run_id:
                r = dict(r, status=status)
                if turn:
                    r["turnId"] = turn
                if why:
                    r["error"] = WHY.get(why, WHY["cut"])
                    if why not in ("cut", "none"):
                        r["notRun"] = True
                if cost is not None:
                    r["costUsd"] = round(float(cost), 6)
                done = r
            runs.append(r)
        row = dict(row, runs=runs)
        if status == "succeeded":
            row["lastRunAt"] = _now_iso(now)
        self._put(h, row)
        return done

    def flagged(self, h):
        return {r["runsChatId"] for r in self.rows(h) if r.get("runsChatId") and r.get("status") in SHOWN}
