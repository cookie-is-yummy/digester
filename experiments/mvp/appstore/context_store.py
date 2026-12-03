"""The personal context, kept: the snapshot the app defines, its change history and its backups.

The rules are appstore/context.py (a port of the app's). This is the keeping around them, as the app's own local
store does it (app/src/context/stores.ts): a change sent twice is made once, a new never-mention entry takes out the
AI's lines it covers, the history follows the person's settings, a backup is taken once a day and before a restore.

Everything here is the person's own and stays on their computer (kinds.py). A line's text reaches a model only through
brain/notes.py, which reads it as data."""
import threading
import time

from . import context as CX
from . import workspace as W

LINES_MOST = 1_000            # lines one person's context may hold
NEVER_MOST = 200
SUGGESTIONS_MOST = 200
CHANGE_PARTS = 400            # parts of one change (an editor's save; a restore is made here, not sent)
MADE_KEPT = 200               # change ids remembered
HISTORY_MOST = 5_000          # history entries kept at most, whatever the settings say
BACKUPS_MOST = 400
POSITION_MOST = 80
DAY_MS = 86_400_000
ROW = "snapshot"


class Refused(Exception):
    def __init__(self, reason, status=400):
        super().__init__(reason)
        self.reason, self.status = reason, status


def _ms(iso):
    from datetime import datetime
    try:
        return datetime.fromisoformat(str(iso).replace("Z", "+00:00")).timestamp() * 1000
    except ValueError:
        return 0.0


class ContextStore:
    def __init__(self, store, lock_for, clock=time.time):
        self.store, self.lock_for, self.clock = store, lock_for, clock
        self.seed = None           # (person) -> a snapshot to start from, or None (what was kept the older way)
        self._seq = 0
        self._guard = threading.Condition()
        self._version = {}         # person -> how many times their context changed (for the event stream)

    # ---------- reading ----------
    def _read(self, person):
        row = self.store.get(person, "context", ROW)
        if row is not None:
            return CX.to_snapshot(row)
        start = self.seed(person) if self.seed is not None else None
        snap = CX.to_snapshot(start) if start is not None else CX.empty()
        if start is not None:
            self._write(person, snap, [], False)
        return snap

    def snapshot(self, person):
        """The context now. A read also does the day's keeping (a backup a day, old history and backups gone)."""
        with self.lock_for(person):
            snap = self._read(person)
            self._keep(person, snap)
            return snap

    def peek(self, person):
        """The context now, with no keeping done (for the chat core's read on every message)."""
        with self.lock_for(person):
            return self._read(person)

    def history(self, person, limit=50, before=None):
        with self.lock_for(person):
            entries = list(reversed(self.store.rows(person, "context_history")))
        limit = max(1, min(int(limit or 50), 200))
        start = next((n + 1 for n, e in enumerate(entries) if e["id"] == before), 0) if before else 0
        page = entries[start:start + limit]
        out = {"entries": page}
        if start + limit < len(entries) and page:
            out["next"] = page[-1]["id"]
        return out

    def backups(self, person):
        with self.lock_for(person):
            rows = self.store.rows(person, "context_backup")
        return [{k: v for k, v in b.items() if k != "snapshot"} for b in reversed(rows)]

    # ---------- keeping ----------
    def _next(self):
        self._seq += 1
        return self.clock() * 1000 + self._seq / 1000

    def _write(self, person, snap, entries, erase, made=None):
        """-> the snapshot as it is kept (and as a later read gives it)."""
        snap = CX.to_snapshot(snap)
        ops = [("put", "context", "", ROW, snap, 0)]
        if erase or not snap["settings"]["history"]["on"]:
            if erase:
                ops += [("del", "context_history", "", e["id"]) for e in self.store.rows(person, "context_history")]
        else:
            for e in entries:
                e = dict(e, id=CX.new_id("ccg"))
                ops.append(("put", "context_history", "", e["id"], e, self._next()))
        if made:
            ops.append(("put", "context_change", "", made, {"id": made}, self._next()))
        self.store.write(person, ops)
        if made:
            self.store.trim(person, "context_change", MADE_KEPT)
        self._keep(person, snap)
        with self._guard:
            self._version[person] = self._version.get(person, 0) + 1
            self._guard.notify_all()
        return snap

    def _keep(self, person, snap):
        """Within the person's settings: history pruned, a backup a day, old backups gone."""
        now = self.clock() * 1000
        settings, ops = snap["settings"], []
        hist = list(reversed(self.store.rows(person, "context_history")))
        keep = {e["id"] for e in CX.prune_history(hist, settings, now)[:HISTORY_MOST]}
        ops += [("del", "context_history", "", e["id"]) for e in hist if e["id"] not in keep]
        days = settings["backups"]["keepDays"]
        backs = self.store.rows(person, "context_backup")
        live = [b for b in backs if days > 0 and now - _ms(b["at"]) < days * DAY_MS][-BACKUPS_MOST:]
        ops += [("del", "context_backup", "", b["id"]) for b in backs if b not in live]
        daily = [b for b in live if not b.get("label")]
        if days > 0 and (not daily or now - _ms(daily[-1]["at"]) >= DAY_MS):
            b = {"id": CX.new_id("bak"), "at": CX.iso_of(now), "lines": len(snap["lines"]), "snapshot": snap}
            ops.append(("put", "context_backup", "", b["id"], b, self._next()))
        if ops:
            self.store.write(person, ops)

    # ---------- the person's changes ----------
    @staticmethod
    def _check(change):
        if not isinstance(change, dict) or not isinstance(change.get("changeId"), str) or \
                not W.ID.match(change["changeId"]):
            raise Refused("That change has no usable id.")
        if not isinstance(change.get("at"), str) or not _ms(change["at"]) or len(change["at"]) > 40:
            raise Refused("That change has no usable time.")
        parts = change.get("changes")
        if not isinstance(parts, list) or len(parts) > CHANGE_PARTS:
            raise Refused("That change has too many parts.", 413)
        for body in parts:
            if not isinstance(body, dict):
                raise Refused("That change is missing a part.")
            ln = body.get("line") if isinstance(body.get("line"), dict) else {}
            entry = body.get("entry") if isinstance(body.get("entry"), dict) else {}
            for v in (body.get("id"), body.get("newId"), ln.get("id"), entry.get("id"), ln.get("replaces")):
                if v is not None and (not isinstance(v, str) or not W.ID.match(v)):
                    raise Refused("That change has no usable id.")
            for v in (body.get("position"), ln.get("position")):
                if v is not None and (not isinstance(v, str) or not 0 < len(v) <= POSITION_MOST):
                    raise Refused("That line has no usable place.")
            for v in (body.get("projectId"), ln.get("projectId"), ln.get("goalId"), ln.get("themeId")):
                if v is not None and (not isinstance(v, str) or not W.ID.match(v)):
                    raise Refused("That change has no usable id.")
            if body.get("type") == "line.restore":
                # a line put back is checked as a new one is: its text within the limit, on one line
                if not isinstance(ln.get("text"), str) or CX.js_len(ln["text"]) > CX.MAX_LINE_LENGTH or \
                        not ln["text"].strip() or "\n" in ln["text"]:
                    raise Refused("That line can’t be put back.")
                if ln.get("expiresAt") is not None and not _ms(ln.get("expiresAt")):
                    raise Refused("That line can’t be put back.")

    def change(self, person, change):
        """One change of the person's, all of it or none. The same change sent again is made once.
        -> the snapshot after it."""
        self._check(change)
        with self.lock_for(person):
            before = self._read(person)
            if self.store.get(person, "context_change", change["changeId"]) is not None:
                return before
            try:
                snap, history = CX.apply_change(before, change)
            except CX.ChangeError as e:
                raise Refused(str(e))
            # a new never-mention entry takes out the AI's lines it covers
            for body in change["changes"]:
                if body.get("type") != "never.add":
                    continue
                entry = next((n for n in snap["neverMention"] if n["id"] == body["entry"]["id"]), None)
                for ln in CX.covered_lines(snap, entry) if entry else []:
                    snap = dict(snap, lines=[x for x in snap["lines"] if x["id"] != ln["id"]],
                                suggestions=[s for s in snap["suggestions"]
                                             if ln["id"] not in (s["lineId"], s.get("sameAs"))])
                    history.append({"op": "remove", "lineId": ln["id"], "section": ln["section"],
                                    "before": ln["text"], "by": "task", "at": change["at"]})
            if len(snap["lines"]) > LINES_MOST or len(snap["neverMention"]) > NEVER_MOST:
                raise Refused("There is no room for more.", 413)
            erase = any(b.get("type") == "history.clear" for b in change["changes"])
            # newest first within one change, as the app keeps it
            return self._write(person, snap, history, erase, made=change["changeId"])

    def restore(self, person, backup_id):
        """Puts a backup back, as ordinary changes (so it shows in the history). What is there now is kept first."""
        with self.lock_for(person):
            backup = self.store.get(person, "context_backup", backup_id) if W.ID.match(str(backup_id)) else None
            if backup is None:
                raise Refused("That backup is no longer kept.", 404)
            now = CX.iso_of(self.clock() * 1000)
            current = self._read(person)
            b = {"id": CX.new_id("bak"), "at": now, "lines": len(current["lines"]), "label": "Before restoring",
                 "snapshot": current}
            self.store.write(person, [("put", "context_backup", "", b["id"], b, self._next())])
            target = CX.to_snapshot(backup["snapshot"])
            try:
                snap, history = CX.apply_change(current, {"at": now, "changes": CX.changes_to_match(current, target)})
            except CX.ChangeError as e:
                raise Refused(str(e))
            return self._write(person, snap, history, False)

    # ---------- the AI's changes ----------
    def propose(self, person, proposals, by="chat", at=None, prompt_version=None, ai_run=None):
        """The AI's changes, each checked (context.apply_proposals). -> (the snapshot after them, the outcomes)."""
        with self.lock_for(person):
            before = self._read(person)
            at = at or CX.iso_of(self.clock() * 1000)
            snap, outcomes, history = CX.apply_proposals(before, proposals, by, at, prompt_version, ai_run)
            if len(snap["lines"]) > LINES_MOST or len(snap["suggestions"]) > SUGGESTIONS_MOST:
                return before, [{"proposal": p, "result": "dropped", "reason": "There is no room for more."}
                                for p in proposals]
            if snap != before:
                snap = self._write(person, snap, history, False)
            return snap, outcomes

    def suggest_same(self, person, pairs, at=None):
        """mvp96 (W-B6): suggestions to remove a line because another says the same. Each pair names the two
        lines and the versions they were read at; a pair whose lines changed since is left out. Nothing is
        removed here, whoever wrote the line. -> the suggestions made."""
        with self.lock_for(person):
            before = self._read(person)
            at = at or CX.iso_of(self.clock() * 1000)
            by_id = {x["id"]: x for x in before["lines"]}
            keep = list(before["suggestions"])
            made = []
            for p in pairs:
                line, same = by_id.get(p.get("lineId")), by_id.get(p.get("sameAs"))
                if line is None or same is None or line is same or line["version"] != p.get("baseVersion") \
                        or same["version"] != p.get("sameVersion"):
                    continue
                if any(m["lineId"] == same["id"] or m["sameAs"] == line["id"] for m in made):
                    continue             # never a chain: a line kept for one pair is not removed by another
                s = {"id": CX.new_id("sug"), "lineId": line["id"], "op": "remove", "sameAs": same["id"],
                     "lineVersion": line["version"], "sameVersion": same["version"],
                     "evidence": [], "by": "task", "at": at}
                keep = [x for x in keep if x["lineId"] != line["id"]] + [s]
                made.append(s)
            if len(keep) > SUGGESTIONS_MOST:
                return []
            if made:
                self._write(person, dict(before, suggestions=keep), [], False)
            return made

    # ---------- the event stream ----------
    def version(self, person):
        with self._guard:
            return self._version.get(person, 0)

    def wait(self, person, seen, seconds):
        """Waits until the person's context has changed since `seen` (or the time is up). -> the version now."""
        with self._guard:
            self._guard.wait_for(lambda: self._version.get(person, 0) != seen, seconds)
            return self._version.get(person, 0)

    def forgotten(self, person):
        with self._guard:
            self._version[person] = self._version.get(person, 0) + 1
            self._guard.notify_all()
