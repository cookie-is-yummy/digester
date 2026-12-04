"""What the app's endpoints ask of the store: the workspace, a chat's turns, context files, rating ids.

Everything is one person's, named by the caller (the channel). What the app sends is kept as the app's own data and
handed back only to that person: a turn's text, a context file and a project's instructions are never read by code
here. They reach no model, check or thumbs record, with one exception behind a switch (mvp76, A-041 Proposed): with
MVP_APP_PROJECTS=1 the channel reads a project's instructions and plain texts for a chat of that project."""
import json
import re
import threading
import time

from . import workspace as W

ID = W.ID
TURN_BYTES = 400_000          # one turn as JSON (an answer with its cards and status lines)
TURNS_A_CHAT = 2_000
CHATS_WITH_TURNS = 5_000
FILE_BYTES = 25_000_000       # one context file
FILES = 2_000
CHANGE_BYTES = 1_200_000      # one change (a context.add may carry several pasted texts)
PROJECTS, CHATS, CONTEXT_ITEMS = 2_000, 20_000, 10_000
CHANGES_KEPT = 5_000
BOARD_BYTES = 2_000_000       # one board saved whole (its elements, ties and settings)
BOARD_ELEMENTS = 5_000
RESPONSES_KEPT = 5_000
SEARCHES_A_SESSION = 200      # searches kept in one scroll session
ITEMS_A_SEARCH = 600          # links one search may grow to, over its pages
CARDS_KEPT = 30               # an answer's cards, kept for a scroll session started from its chat
TURN_STATUS = ("done", "stopped", "error")
MIME = re.compile(r"^[A-Za-z0-9!#$&^_.+-]{1,60}/[A-Za-z0-9!#$&^_.+-]{1,80}$")


def _near(a, b, seconds=600):
    """Whether two ISO times are within ten minutes: the same words asked on another day are another turn."""
    from datetime import datetime
    try:
        x, y = (datetime.fromisoformat(str(v).replace("Z", "+00:00")) for v in (a, b))
        return abs((x - y).total_seconds()) <= seconds
    except (ValueError, TypeError):
        return False


class Refused(Exception):
    """A request that cannot be kept, with the reason to show and the status to answer."""
    def __init__(self, reason, status=400):
        super().__init__(reason)
        self.reason, self.status = reason, status


class Service:
    def __init__(self, store, on_chats_gone=None):
        self.store = store
        self.on_chats_gone = on_chats_gone   # (person, [chat ids]): what else is kept under a chat goes with it
        self._locks = {}
        self._guard = threading.Lock()
        self._open = {}      # person -> {key: a turn this server is still answering} (turn_open)
        self._keys = 0
        from .context_store import ContextStore
        self.context = ContextStore(store, self.lock)   # mvp64: the personal context as the app defines it

    def lock(self, person):
        with self._guard:
            return self._locks.setdefault(person, threading.RLock())

    # ---------- the workspace ----------
    def snapshot(self, person):
        st = self.store
        return {"projects": st.rows(person, "project"), "chats": st.rows(person, "chat"),
                "context": st.rows(person, "context_item")}

    def change(self, person, change):
        """One change of the app's. The same change sent again is made once. -> the snapshot after it."""
        if not isinstance(change, dict) or not isinstance(change.get("changeId"), str) or \
                not ID.match(change["changeId"]):
            raise Refused("That change has no usable id.")
        cid = change["changeId"]
        with self.lock(person):
            before = self.snapshot(person)
            if self.store.get(person, "change", cid) is not None:
                return before
            try:
                after = W.apply_change(before, change)
            except W.ChangeError as e:
                raise Refused(str(e))
            if len(after["projects"]) > PROJECTS or len(after["chats"]) > CHATS or len(after["context"]) > CONTEXT_ITEMS:
                raise Refused("There is no room for more.", 413)
            ops = []
            for key, kind in (("projects", "project"), ("chats", "chat"), ("context", "context_item")):
                old = {r["id"]: (n, r) for n, r in enumerate(before[key])}
                for n, r in enumerate(after[key]):
                    if old.get(r["id"]) != (n, r):
                        ops.append(("put", kind, "", r["id"], r, n))
                for rid in old.keys() - {r["id"] for r in after[key]}:
                    ops.append(("del", kind, "", rid))
            gone = W.removed(before, after)
            for chat in gone["chats"]:
                ops.append(("del_scope", "chat_turn", chat))
                ops.append(("del_scope", "server_turn", chat))
                ops.append(("del_scope", "scroll_search", chat))
                ops.append(("del_scope", "response", chat))
                ops.append(("del", "board_doc", "", chat))
                self._open_drop(person, chat)
            ops.append(("put", "change", "", cid, {"at": change.get("at")}, time.time()))
            self.store.write(person, ops)
            self._moved(person)
            # the oldest ids go: a change that old is not sent again
            self.store.trim(person, "change", CHANGES_KEPT)
            for item in gone["context"]:
                self.store.file_del(person, "context_file", item)
            if gone["context"]:
                self.store.write(person, [("del", "context_file", "", i) for i in gone["context"]])
        # outside this store's lock: the callback waits for the person's turn in hand, and nothing here should
        if gone["chats"] and self.on_chats_gone is not None:
            self.on_chats_gone(person, gone["chats"])
        return after

    def _moved(self, person):
        """mvp75: the workspace changed. Its event stream reads this mark (channels/app.py)."""
        marks = self.__dict__.setdefault("_marks", {})
        marks[person] = marks.get(person, 0) + 1

    def moved(self, person):
        return self.__dict__.get("_marks", {}).get(person, 0)

    def _count(self, person, kind, scope=None):
        return self.store.count(person, kind, scope)

    # ---------- a chat's turns ----------
    def turns(self, person, chat):
        """-> the chat's turns, oldest first; None when none is kept. A turn this server finished after the app
        had left the chat (turn_close) is among them until the app keeps its own copy."""
        if not isinstance(chat, str) or not ID.match(chat):
            return None
        with self.lock(person):
            rows = self.store.rows(person, "chat_turn", chat)
            have = {t.get("id") for t in rows}
            rows += [{k: v for k, v in t.items() if k != "replaces"}
                     for t in self.store.rows(person, "server_turn", chat) if t.get("id") not in have]
        return sorted(rows, key=lambda t: str(t.get("at") or "")) if rows else None

    # ---------- a turn this server is answering (the app may leave before the answer comes) ----------
    def turn_open(self, person, chat, prompt, at):
        """A turn has begun. -> its key, for turn_close."""
        with self.lock(person):
            self._keys += 1
            self._open.setdefault(person, {})[self._keys] = {"chat": chat, "prompt": prompt, "at": at}
            return self._keys

    def turn_close(self, person, key, turn=None, response=None):
        """The turn has ended. `turn`: the finished answer in the app's own shape, kept here until the app keeps
        its own finished copy. mvp73 (A-039): a stopped or failed copy the app kept of this turn meanwhile goes,
        so the answer is not lost and the turn is not shown twice. `response`: (id, run, hidden, ask) for its
        rating. Nothing is kept when the chat was deleted meanwhile. -> True when the turn was kept."""
        with self.lock(person):
            entry = self._open.get(person, {}).pop(key, None)
            if entry is None:
                return False     # the chat went while the turn ran: nothing of it is written after
            if response is not None:
                self.response_put(person, entry["chat"], *response)
            if turn is None or self._count(person, "server_turn", entry["chat"]) >= TURNS_A_CHAT:
                return False
            ops, theirs = [], entry.get("app_turn")
            if theirs:
                ops.append(("del", "chat_turn", entry["chat"], theirs))
                turn = dict(turn, replaces=theirs)
            self.store.write(person, ops + [("put", "server_turn", entry["chat"], turn["id"], turn, time.time())])
            return True

    def server_turn(self, person, chat, turn):
        """mvp84 (app-branch R-B9, R-B1): a turn this server wrote with nobody asking (what a rule's run sent), kept
        in a chat that exists. When the chat is full its oldest such turn goes. -> True when kept."""
        if not (isinstance(chat, str) and ID.match(chat) and isinstance(turn, dict) and ID.match(str(turn.get("id")))):
            return False
        with self.lock(person):
            chats = self.store.rows(person, "chat")
            at = next((n for n, c in enumerate(chats) if c["id"] == chat), None)
            if at is None:
                return False
            ops, mine = [], self.store.rows(person, "server_turn", chat)
            if len(mine) >= TURNS_A_CHAT:
                oldest = min(mine, key=lambda t: str(t.get("at") or ""))
                ops.append(("del", "server_turn", chat, oldest["id"]))
            ops.append(("put", "server_turn", chat, turn["id"], turn, time.time()))
            if str(turn.get("at") or "") > str(chats[at].get("updatedAt") or ""):
                ops.append(("put", "chat", "", chat, dict(chats[at], updatedAt=turn["at"]), at))
            self._moved(person)
            self.store.write(person, ops)
            return True

    def running(self, person, chat):
        """-> the turns of this chat still being answered, oldest first: [{"prompt", "at"}]."""
        with self.lock(person):
            return [{"prompt": e["prompt"], "at": e["at"]} for _, e in sorted(self._open.get(person, {}).items())
                    if e["chat"] == chat and not e.get("app_turn") and "search" not in e]

    def _open_drop(self, person, chat):
        for key in [k for k, e in self._open.get(person, {}).items() if e["chat"] == chat]:
            del self._open[person][key]

    def _settle_server_turn(self, person, chat, turn_id, turn, had):
        """The app keeps a turn: this server's own copy of the same turn goes. -> ops."""
        mine = self.store.rows(person, "server_turn", chat)
        if any(t.get("id") == turn_id for t in mine):
            return [("del", "server_turn", chat, turn_id)]       # the app took this server's copy over (a rating)
        rid = turn.get("responseId")
        if isinstance(rid, str):
            return [("del", "server_turn", chat, t["id"]) for t in mine if t.get("responseId") == rid]
        if had:
            return []
        same = [t for t in mine if t.get("prompt") == turn["prompt"] and not t.get("responseId")]
        return [("del", "server_turn", chat, same[0]["id"])] if same else []

    def _unfinished(self, person, chat, turn_id, turn):
        """mvp73 (A-039): the app keeps a turn that ended before its answer did (stopped, or the connection
        failed). The answer is this server's to keep: -> True when the app's copy is not to be stored, because
        this server's finished turn stands for it."""
        mine = self.store.rows(person, "server_turn", chat)
        if any(t.get("replaces") == turn_id for t in mine):
            return True                              # sent again after the answer took its place
        rid = turn.get("responseId")
        if isinstance(rid, str):                     # the stream was cut after the answer's id came
            whole = [t for t in mine if t.get("responseId") == rid]
            if whole:
                self.store.write(person, [("put", "server_turn", chat, whole[0]["id"],
                                           dict(whole[0], replaces=turn_id), time.time())])
            return bool(whole)
        entries = [e for _, e in sorted(self._open.get(person, {}).items(), reverse=True)
                   if e["chat"] == chat and e["prompt"] == turn["prompt"] and "search" not in e]
        if any(e.get("app_turn") == turn_id for e in entries):
            return False
        waiting = [e for e in entries if not e.get("app_turn")]
        if waiting:
            waiting[0]["app_turn"] = turn_id         # the newest: kept until the answer comes, then it goes
            return False
        done = [t for t in sorted(mine, key=lambda t: str(t.get("at") or ""), reverse=True)
                if t.get("prompt") == turn["prompt"] and not t.get("replaces")
                and _near(t.get("at"), turn.get("at"))]
        if done:                                     # the answer came before the app's failed copy did
            self.store.write(person, [("put", "server_turn", chat, done[0]["id"],
                                       dict(done[0], replaces=turn_id), time.time())])
            return True
        return False

    def turn_put(self, person, chat, turn_id, turn, size):
        if not (isinstance(chat, str) and ID.match(chat) and isinstance(turn_id, str) and ID.match(turn_id)):
            raise Refused("That turn has no usable id.")
        if size > TURN_BYTES:
            raise Refused("That turn is too long to keep.", 413)
        if not (isinstance(turn, dict) and turn.get("id") == turn_id and isinstance(turn.get("prompt"), str)
                and isinstance(turn.get("blocks"), list) and turn.get("status") in TURN_STATUS
                and isinstance(turn.get("at"), str) and len(turn["at"]) <= 40):
            raise Refused("That isn’t a finished turn.")
        with self.lock(person):
            had = self.store.get(person, "chat_turn", turn_id, chat) is not None
            if turn["status"] != "done" and self._unfinished(person, chat, turn_id, turn):
                return
            if not had:
                if self._count(person, "chat_turn", chat) >= TURNS_A_CHAT:
                    raise Refused("That chat holds no more turns.", 413)
                if self._count(person, "chat_turn", chat) == 0 and self._chats_with_turns(person) >= CHATS_WITH_TURNS:
                    raise Refused("There is no room for more chats.", 413)
            ops = [("put", "chat_turn", chat, turn_id, turn, 0)]
            ops += self._settle_server_turn(person, chat, turn_id, turn, had)
            if not had:   # a new turn: the chat's record says when it last changed (the app sorts recent chats by it)
                chats = self.store.rows(person, "chat")
                at = next((n for n, c in enumerate(chats) if c["id"] == chat), None)
                if at is not None and str(turn["at"]) > str(chats[at].get("updatedAt") or ""):
                    ops.append(("put", "chat", "", chat, dict(chats[at], updatedAt=turn["at"]), at))
                    self._moved(person)
            self.store.write(person, ops)

    def _chats_with_turns(self, person):
        return self.store.scopes(person, "chat_turn")

    def turns_delete(self, person, chat):
        if not isinstance(chat, str) or not ID.match(chat):
            return False
        with self.lock(person):
            had = sum(self._count(person, k, chat) for k in ("chat_turn", "server_turn", "scroll_search")) > 0
            self.store.write(person, [("del_scope", "chat_turn", chat), ("del_scope", "server_turn", chat),
                                      ("del_scope", "scroll_search", chat), ("del_scope", "response", chat)])
            self._open_drop(person, chat)
        if self.on_chats_gone is not None:
            self.on_chats_gone(person, [chat])
        return had

    # ---------- what is on a board (mvp74, A-040) ----------
    # Saved whole by the app at regular points, never change by change. Kept as the app's own data: no code
    # here reads an element and nothing of it reaches a model.
    def _is_board(self, person, board):
        return any(c["id"] == board and c.get("kind") == "board" for c in self.store.rows(person, "chat"))

    def board_put(self, person, board, doc, size, base=None):
        """`base` (mvp83, app-branch X-B4): the `updatedAt` of the copy the device last read or saved. A save made
        from another copy than the one kept is refused (409) and the refusal carries the kept one (`e.board`)."""
        if not isinstance(board, str) or not ID.match(board):
            raise Refused("That board has no usable id.")
        if size > BOARD_BYTES:
            raise Refused("That board is too large to save whole.", 413)
        if not (isinstance(doc, dict) and doc.get("id") == board and isinstance(doc.get("elements"), list)
                and isinstance(doc.get("links"), list) and isinstance(doc.get("settings"), dict)
                and isinstance(doc.get("updatedAt"), str) and len(doc["updatedAt"]) <= 40
                and all(isinstance(e, dict) for e in doc["elements"] + doc["links"])):
            raise Refused("That isn’t a board as the app keeps one.")
        if len(doc["elements"]) + len(doc["links"]) > BOARD_ELEMENTS:
            raise Refused("That board holds too much to save whole.", 413)
        with self.lock(person):
            if not self._is_board(person, board):
                raise Refused("No such board.", 404)
            had = self.store.get(person, "board_doc", board)
            if had is not None and base is not None and str(had.get("updatedAt") or "") != base:
                e = Refused("This board changed on another device.", 409)
                e.board = had
                raise e
            if had is not None and str(had.get("updatedAt") or "") > doc["updatedAt"]:
                raise Refused("A newer save of this board is kept.", 409)
            keep = {k: doc[k] for k in ("id", "elements", "links", "settings", "updatedAt")}
            self.store.write(person, [("put", "board_doc", "", board, keep, 0)])

    def board_get(self, person, board):
        if not isinstance(board, str) or not ID.match(board):
            return None
        with self.lock(person):
            return self.store.get(person, "board_doc", board) if self._is_board(person, board) else None

    def boards(self, person):
        """-> every kept board's contents, for the Boards page's previews."""
        with self.lock(person):
            mine = {c["id"] for c in self.store.rows(person, "chat") if c.get("kind") == "board"}
            return [d for d in self.store.rows(person, "board_doc") if d.get("id") in mine]

    def board_delete(self, person, board):
        if not isinstance(board, str) or not ID.match(board):
            return False
        with self.lock(person):
            had = self.store.get(person, "board_doc", board) is not None
            self.store.write(person, [("del", "board_doc", "", board)])
        return had

    # ---------- context files ----------
    def file_put(self, person, item, data, mime):
        if not isinstance(item, str) or not ID.match(item):
            raise Refused("That file has no usable id.")
        if len(data) > FILE_BYTES:
            raise Refused("That file is too large to keep.", 413)
        mime = mime.split(";")[0].strip().lower() if isinstance(mime, str) else ""
        with self.lock(person):
            if self.store.get(person, "context_file", item) is None and self._count(person, "context_file") >= FILES:
                raise Refused("There is no room for more files.", 413)
            self.store.file_put(person, "context_file", item, data)
            self.store.write(person, [("put", "context_file", "", item,
                                       {"mime": mime if MIME.match(mime) else "application/octet-stream",
                                        "size": len(data)}, 0)])

    def file_get(self, person, item):
        """-> (bytes, media type) or None."""
        if not isinstance(item, str) or not ID.match(item):
            return None
        meta = self.store.get(person, "context_file", item)
        data = self.store.file_get(person, "context_file", item) if meta else None
        return (data, meta["mime"]) if data is not None else None

    def file_delete(self, person, item):
        if not isinstance(item, str) or not ID.match(item):
            return False
        with self.lock(person):
            had = self.store.file_del(person, "context_file", item)
            self.store.write(person, [("del", "context_file", "", item)])
        return had

    # ---------- which run an answer's id names ----------
    def response_put(self, person, chat, response_id, run_id, hidden, ask, cards=None):
        """`cards`: the answer's cards as this server made them, for a scroll session started from the chat."""
        chat = chat if isinstance(chat, str) and ID.match(chat) else "none"
        with self.lock(person):
            self.store.write(person, [("put", "response", chat, response_id,
                                       {"id": response_id, "run": run_id, "chat": chat, "hidden": bool(hidden),
                                        "ask": str(ask or "")[:2000],
                                        "cards": [c for c in cards or [] if isinstance(c, dict)][:CARDS_KEPT]},
                                       time.time())])
            self.store.trim(person, "response", RESPONSES_KEPT)

    def response_rate(self, person, response_id, rating):
        """mvp73 (A-039): the rating of an answer no run of the chat core made (a line of code's). It is kept
        beside the answer's id and goes nowhere else. `rating`: "up", "down" or None. -> whether it was kept."""
        with self.lock(person):
            for r in self.store.rows(person, "response"):
                if r.get("id") == response_id:
                    if r.get("run") is not None or not isinstance(r.get("chat"), str):
                        return False
                    self.store.write(person, [("put", "response", r["chat"], response_id,
                                               dict(r, rating=rating), time.time())])
                    return True
        return False

    def response_get(self, person, response_id):
        if not isinstance(response_id, str) or not ID.match(response_id):
            return None
        return next((r for r in self.store.rows(person, "response") if r.get("id") == response_id), None)

    def is_chat(self, person, ident):
        """Whether the id names an ordinary chat: its record says so, or answers were kept for it."""
        if not isinstance(ident, str) or not ID.match(ident):
            return False
        rec = self.store.get(person, "chat", ident)
        if rec is not None:
            return rec.get("kind") != "scroll"
        return self._count(person, "response", ident) > 0 or self._count(person, "chat_turn", ident) > 0

    def responses(self, person, chat):
        """-> the answers kept for a chat, oldest first."""
        if not isinstance(chat, str) or not ID.match(chat):
            return []
        return self.store.rows(person, "response", chat)

    # ---------- a scroll session's searches ----------
    # A row: {"id", "query", "options", "at", "items": [{"id", "url", "title", "source"?}], "total", "more",
    # "fromChatId"?, "server": {...}}. `server` is this server's own (what a further page and a rating need) and is
    # never sent to the app.
    @staticmethod
    def search_view(row):
        return {k: v for k, v in row.items() if k != "server"}

    def searches(self, person, session):
        """-> the session's searches as the app is sent them, oldest first."""
        if not isinstance(session, str) or not ID.match(session):
            return []
        return [self.search_view(r) for r in self.store.rows(person, "scroll_search", session)]

    def search_get(self, person, session, search):
        if not (isinstance(session, str) and ID.match(session) and isinstance(search, str) and ID.match(search)):
            return None
        return self.store.get(person, "scroll_search", search, session)

    def search_open(self, person, session, search, query, at):
        """A search (or a further page of one) has begun. -> its key for search_close; None when the session is full."""
        with self.lock(person):
            if self.store.get(person, "scroll_search", search, session) is None and \
                    self._count(person, "scroll_search", session) >= SEARCHES_A_SESSION:
                return None
            self._keys += 1
            self._open.setdefault(person, {})[self._keys] = {"chat": session, "prompt": query, "at": at,
                                                             "search": search}
            return self._keys

    def search_close(self, person, key, row=None):
        """It has ended. `row`: the search as it now stands. Nothing is written when the session was deleted
        meanwhile. -> True when it was kept."""
        with self.lock(person):
            entry = self._open.get(person, {}).pop(key, None)
            if entry is None or row is None:
                return False
            old = self.store.get(person, "scroll_search", row["id"], entry["chat"])
            pos = old["server"].get("pos") if old else time.time()
            if old:   # a thumb given while this page was on its way stays on its card
                fb = {it.get("id"): it["feedback"] for it in old["items"] if "feedback" in it}
                row = dict(row, items=[dict(it, feedback=fb[it["id"]]) if it.get("id") in fb else it
                                       for it in row["items"]])
            row = dict(row, server=dict(row.get("server") or {}, pos=pos, session=entry["chat"]))
            self.store.write(person, [("put", "scroll_search", entry["chat"], row["id"], row, pos)])
            return True

    def searching(self, person, session):
        """-> the searches of this session still running, oldest first: [{"searchId", "query", "at"}]."""
        with self.lock(person):
            return [{"searchId": e["search"], "query": e["prompt"], "at": e["at"]}
                    for _, e in sorted(self._open.get(person, {}).items()) if e["chat"] == session and "search" in e]

    def card_find(self, person, item_id):
        """-> (session, the search's row, the card as this server kept it) for a link shown in a scroll session."""
        if not isinstance(item_id, str) or len(item_id) > 200:
            return None
        for row in self.store.rows(person, "scroll_search"):
            server = row.get("server") or {}
            src = (server.get("srcs") or {}).get(item_id)
            if isinstance(src, dict) and isinstance(server.get("session"), str):
                return server["session"], row, src
        return None

    def card_mark(self, person, session, search, item_id, kind):
        """The thumb stays with the card, so a reopened session shows it."""
        with self.lock(person):
            row = self.store.get(person, "scroll_search", search, session)
            if row is None:
                return
            for it in row["items"]:
                if it.get("id") == item_id:
                    it["feedback"] = {"up": "good", "down": "bad"}.get(kind)
            self.store.write(person, [("put", "scroll_search", session, search, row, row["server"].get("pos", 0))])

    def forget(self, person):
        with self.lock(person):
            self.store.forget(person)
            self._open.pop(person, None)
        self.context.forgotten(person)


def size_of(obj):
    return len(json.dumps(obj, ensure_ascii=False).encode())
