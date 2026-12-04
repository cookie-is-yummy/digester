"""mvp62 (DESIGN 37.3y; A-029, Proposed): what the app keeps for each person, behind one interface, and the
endpoints that serve it. Every name, title and file here is made up."""
import json
import os
import sys
import urllib.error
import urllib.request

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call, chat, events  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

P = "+15550001111"
AT = "2026-12-02T10:00:00Z"
_n = [0]


def ch(**body):
    _n[0] += 1
    return dict(body, changeId=f"change_t{_n[0]}", at=AT)


@pytest.fixture()
def kept(tmp_path):
    from mvp.appstore import port, service, sqlite
    gone = []
    dev = sqlite.SqliteAdapter(str(tmp_path / "app.sqlite"))
    sv = service.Service(port.Router(dev), on_chats_gone=lambda p, chats: gone.append((p, list(chats))))
    yield {"sv": sv, "dev": dev, "gone": gone, "path": str(tmp_path / "app.sqlite")}
    dev.close()


# ---------------------------------------------------------------- the rules are the app's own
def test_every_change_does_what_the_apps_own_reducer_does():
    """workspace_golden.json is the app's changes.ts run under node on a made-up list (make_workspace_golden.mjs)."""
    from mvp.appstore import workspace as W
    steps = json.load(open(os.path.join(HERE, "fixtures", "workspace_golden.json")))["steps"]
    assert len(steps) >= 50 and sum(1 for s in steps if "error" in s) >= 15
    assert {s["change"]["type"] for s in steps} == {
        "project.create", "project.rename", "project.describe", "project.instruct", "project.accountMemory",
        "project.pin", "project.reorder", "project.archive", "project.move", "project.delete", "chat.create",
        "chat.rename", "chat.move", "chat.delete", "context.add", "context.remove"}
    snap = W.EMPTY
    for n, s in enumerate(steps):
        try:
            snap = W.apply_change(snap, s["change"])
            got = {"after": snap}
        except W.ChangeError as e:
            got = {"error": str(e)}
        assert got == {k: s[k] for k in ("after", "error") if k in s}, (n, s["change"])


def test_a_change_from_outside_is_checked_field_by_field():
    from mvp.appstore import workspace as W
    for bad in (None, [], {"type": 7}, {"type": "project.nope", "at": AT}, {"type": "project.create", "at": AT},
                {"type": "project.create", "at": AT, "project": {"id": "../x", "name": "A"}},
                {"type": "project.create", "at": "", "project": {"id": "p", "name": "A"}},
                {"type": "project.rename", "at": AT, "id": {"a": 1}, "name": "x"},
                {"type": "context.add", "at": AT, "projectId": "p", "items": [{"id": "c", "kind": "exe", "name": "x"}]}):
        with pytest.raises(W.ChangeError):
            W.apply_change({"projects": [{"id": "p", "name": "P", "pinned": False, "archivedAt": None}], "chats": [],
                            "context": []}, bad)


# ---------------------------------------------------------------- where each kind may be kept
class FakeCloud:
    def __init__(self):
        self.seen = []

    def __getattr__(self, name):
        def call(person, *a, **k):
            kind = a[0][0][1] if name == "write" else (a[0] if a else None)
            self.seen.append((name, kind))
            return [] if name == "rows" else 0 if name in ("count", "scopes") else None
        return call


def test_a_kind_kept_on_the_device_only_is_never_handed_to_the_cloud(tmp_path):
    from mvp.appstore import kinds as K
    from mvp.appstore import port, sqlite
    assert all(v["place"] in (K.DEVICE, K.SYNC) and v["what"] and v["held"] for v in K.KINDS.values())
    for kind in ("chat_turn", "context_file", "context_item", "response", "chat_state", "taste", "context_doc",
                 "library", "platform_login"):
        assert K.place(kind) == K.DEVICE, kind
    dev, cloud = sqlite.SqliteAdapter(str(tmp_path / "d.sqlite")), FakeCloud()
    r = port.Router(dev, cloud)
    for kind in K.KINDS:
        r.rows(P, kind)
        r.get(P, kind, "x")
        r.count(P, kind)
        r.write(P, [("put", kind, "", "x", {"id": "x"}, 0)])
        r.file_put(P, kind, "x", b"data")
        r.file_get(P, kind, "x")
        r.file_del(P, kind, "x")
        r.trim(P, kind, 10)
    assert cloud.seen and {k for _m, k in cloud.seen} == {k for k in K.KINDS if K.place(k) == K.SYNC}
    # a write that spans both places is split by kind
    cloud.seen.clear()
    r.write(P, [("put", "project", "", "p", {"id": "p"}, 0), ("put", "chat_turn", "c", "t", {"id": "t"}, 0)])
    assert cloud.seen == [("write", "project")] and dev.get(P, "chat_turn", "t", "c") == {"id": "t"}
    with pytest.raises(KeyError):
        r.rows(P, "not_a_kind")
    dev.close()


# ---------------------------------------------------------------- the service
def test_the_workspace_is_kept_row_by_row_in_the_persons_order_and_a_change_sent_twice_is_made_once(kept):
    sv = kept["sv"]
    one = ch(type="project.create", project={"id": "p_a", "name": "Alpha", "pinned": True})
    assert sv.change(P, one)["projects"][0]["name"] == "Alpha"
    assert sv.change(P, one) == sv.snapshot(P)                       # again: no "already exists", nothing new
    sv.change(P, ch(type="project.create", project={"id": "p_b", "name": "Beta", "parentId": "p_a"}))
    sv.change(P, ch(type="project.create", project={"id": "p_c", "name": "Gamma"}))
    sv.change(P, ch(type="project.pin", id="p_c", pinned=True))
    sv.change(P, ch(type="project.reorder", ids=["p_c", "p_a"]))
    assert [p["id"] for p in sv.snapshot(P)["projects"]] == ["p_c", "p_b", "p_a"]
    assert sv.snapshot(P)["projects"][1]["parentId"] == "p_a"
    from mvp.appstore import service as SV
    with pytest.raises(SV.Refused) as e:
        sv.change(P, ch(type="project.move", id="p_a", parentId="p_b"))
    assert "inside itself" in e.value.reason and e.value.status == 400
    with pytest.raises(SV.Refused):
        sv.change(P, {"type": "project.rename", "id": "p_a", "name": "x", "at": AT})    # no change id
    assert sv.snapshot("+15550002222") == {"projects": [], "chats": [], "context": []}   # another person's is theirs


def test_what_hangs_under_a_deleted_chat_or_project_goes_with_it(kept):
    sv, gone = kept["sv"], kept["gone"]
    sv.change(P, ch(type="project.create", project={"id": "p_a", "name": "Alpha"}))
    for c in ("chat_1", "chat_2", "chat_3"):
        sv.change(P, ch(type="chat.create", chat={"id": c, "title": c, "projectId": "p_a"}))
        sv.turn_put(P, c, "turn_1", {"id": "turn_1", "prompt": "hello", "blocks": [], "status": "done", "at": AT}, 80)
        sv.response_put(P, c, f"r_{c}", 7, False, "hello")
    sv.change(P, ch(type="context.add", projectId="p_a", items=[
        {"id": "ctx_f", "parentId": None, "kind": "folder", "name": "Refs", "size": 0},
        {"id": "ctx_1", "parentId": "ctx_f", "kind": "file", "name": "a.pdf", "size": 4}]))
    sv.file_put(P, "ctx_1", b"%PDF", "application/pdf")
    assert sv.file_get(P, "ctx_1") == (b"%PDF", "application/pdf")
    sv.change(P, ch(type="chat.delete", id="chat_1"))
    assert sv.turns(P, "chat_1") is None and sv.response_get(P, "r_chat_1") is None and gone == [(P, ["chat_1"])]
    assert sv.turns(P, "chat_2") and sv.response_get(P, "r_chat_2")["run"] == 7
    sv.change(P, ch(type="context.remove", projectId="p_a", ids=["ctx_f"]))              # the folder, and what is in it
    assert sv.file_get(P, "ctx_1") is None
    sv.change(P, ch(type="project.delete", id="p_a", chats="delete"))
    assert sv.snapshot(P) == {"projects": [], "chats": [], "context": []}
    assert sv.turns(P, "chat_2") is None and sv.turns(P, "chat_3") is None and gone[-1] == (P, ["chat_2", "chat_3"])
    assert kept["dev"].rows(P, "chat_turn") == [] and kept["dev"].rows(P, "response") == []


def test_the_store_never_waits_on_the_bots_turn_and_a_new_turn_moves_its_chat_up(kept):
    import threading
    sv = kept["sv"]
    held, release = threading.Event(), threading.Event()

    def slow(person, chats):          # as the channel's callback waits for the turn in hand
        held.set()
        release.wait(10)
    sv.on_chats_gone = slow
    sv.change(P, ch(type="chat.create", chat={"id": "chat_1", "title": "One"}))
    sv.change(P, ch(type="chat.create", chat={"id": "chat_2", "title": "Two"}))
    t = threading.Thread(target=lambda: sv.change(P, ch(type="chat.delete", id="chat_1")), daemon=True)
    t.start()
    assert held.wait(5)
    done = threading.Event()

    def write():
        sv.turn_put(P, "chat_2", "turn_1", {"id": "turn_1", "prompt": "x", "blocks": [], "status": "done",
                                            "at": "2026-12-02T11:00:00Z"}, 60)
        done.set()
    threading.Thread(target=write, daemon=True).start()
    assert done.wait(5), "a write waited on the callback"
    release.set()
    t.join(5)
    assert sv.snapshot(P)["chats"] == [{"id": "chat_2", "title": "Two", "projectId": None, "createdAt": AT,
                                        "updatedAt": "2026-12-02T11:00:00Z"}]
    # the context file's row goes with its bytes
    sv.on_chats_gone = None
    sv.change(P, ch(type="project.create", project={"id": "p_a", "name": "Alpha"}))
    sv.change(P, ch(type="context.add", projectId="p_a", items=[{"id": "ctx_1", "parentId": None, "kind": "file",
                                                                 "name": "a.txt", "size": 1}]))
    sv.file_put(P, "ctx_1", b"x", "text/plain")
    sv.change(P, ch(type="context.remove", projectId="p_a", ids=["ctx_1"]))
    assert kept["dev"].rows(P, "context_file") == []


def test_delete_my_data_clears_the_apps_records_whatever_channel_the_bot_runs_with(env):
    from mvp.appstore import port, service, sqlite
    bot = env["bot"]                                   # a bot on the console channel: the app's routes are not on
    path = sqlite.beside(bot.store.path)
    dev = sqlite.SqliteAdapter(path)
    sv = service.Service(port.Router(dev))
    for who in (H, "+15550002222"):
        sv.change(who, ch(type="project.create", project={"id": "p_a", "name": "Alpha"}))
        sv.file_put(who, "ctx_1", b"mine", "text/plain")
    bot.store.delete_person_data(H)
    assert sv.snapshot(H)["projects"] == [] and sv.file_get(H, "ctx_1") is None
    assert sv.snapshot("+15550002222")["projects"] and sv.file_get("+15550002222", "ctx_1")
    dev.close()


def test_a_turn_is_kept_whole_only_when_it_is_a_finished_turn_of_a_fair_size(kept):
    from mvp.appstore import service as SV
    sv = kept["sv"]
    turn = {"id": "turn_a", "prompt": "which lessons?", "blocks": [{"type": "text", "text": "Two."}],
            "status": "done", "responseId": "r1", "feedback": None, "at": "2026-12-02T10:00:02Z"}
    sv.turn_put(P, "chat_1", "turn_a", turn, 200)
    sv.turn_put(P, "chat_1", "turn_0", dict(turn, id="turn_0", at="2026-12-02T10:00:01Z"), 200)
    sv.turn_put(P, "chat_1", "turn_a", dict(turn, feedback="good"), 200)             # a new rating replaces it
    assert [(t["id"], t.get("feedback")) for t in sv.turns(P, "chat_1")] == [("turn_0", None), ("turn_a", "good")]
    for bad_id, bad_turn, size in (("turn_b", dict(turn, id="turn_x"), 200), ("turn_b", dict(turn, id="turn_b", status="streaming"), 200),
                                   ("turn_b", "text", 10), ("../b", dict(turn, id="../b"), 200),
                                   ("turn_b", dict(turn, id="turn_b"), SV.TURN_BYTES + 1)):
        with pytest.raises(SV.Refused):
            sv.turn_put(P, "chat_1", bad_id, bad_turn, size)
    assert sv.turns(P, "chat_none") is None and sv.turns(P, "../x") is None
    assert sv.turns_delete(P, "chat_1") and sv.turns(P, "chat_1") is None and not sv.turns_delete(P, "chat_1")
    with pytest.raises(SV.Refused):
        sv.file_put(P, "ctx_big", b"x" * (SV.FILE_BYTES + 1), "text/plain")
    sv.file_put(P, "ctx_odd", b"x", "text/html; charset=utf-8\r\nX-Evil: 1")
    assert sv.file_get(P, "ctx_odd")[1] == "text/html"                                 # only a plain media type is kept
    sv.file_put(P, "ctx_odd2", b"x", "not a type")
    assert sv.file_get(P, "ctx_odd2")[1] == "application/octet-stream"
    assert not os.path.exists(os.path.join(kept["dev"].files_dir, "ctx_odd"))          # under a hash of the person


def test_forgetting_a_person_clears_their_rows_and_files_and_no_one_elses(kept):
    sv = kept["sv"]
    for who in (P, "+15550002222"):
        sv.change(who, ch(type="project.create", project={"id": "p_a", "name": "Alpha"}))
        sv.file_put(who, "ctx_1", b"mine", "text/plain")
        sv.turn_put(who, "chat_1", "turn_1", {"id": "turn_1", "prompt": "x", "blocks": [], "status": "done", "at": AT}, 60)
    sv.forget(P)
    assert sv.snapshot(P)["projects"] == [] and sv.file_get(P, "ctx_1") is None and sv.turns(P, "chat_1") is None
    assert kept["dev"].db.execute("SELECT COUNT(*) FROM app_rows WHERE handle=?", (P,)).fetchone()[0] == 0
    assert sv.snapshot("+15550002222")["projects"] and sv.file_get("+15550002222", "ctx_1")[0] == b"mine"


def test_what_is_kept_is_still_there_when_the_file_is_opened_again(kept):
    from mvp.appstore import port, service, sqlite
    sv = kept["sv"]
    sv.change(P, ch(type="project.create", project={"id": "p_a", "name": "Alpha", "pinned": True}))
    sv.response_put(P, "chat_1", "r9", 9, True, "ask")
    again = sqlite.SqliteAdapter(kept["path"])
    sv2 = service.Service(port.Router(again))
    assert sv2.snapshot(P)["projects"][0]["pinned"] is True and sv2.response_get(P, "r9")["hidden"] is True
    again.close()


# ---------------------------------------------------------------- over HTTP, as the app asks
def req(app, method, path, body=None, raw=None, ctype="application/json", origin=ORIGIN):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(app["base"] + path, data=data, method=method)
    if origin:
        r.add_header("Origin", origin)
    if data is not None and ctype:
        r.add_header("Content-Type", ctype)
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            return x.status, dict(x.headers), x.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def test_the_app_reads_and_changes_its_workspace_over_http(app):
    assert json.loads(req(app, "GET", "/app/workspace")[2]) == {"projects": [], "chats": [], "context": []}
    code, _h, body = req(app, "POST", "/app/workspace/changes",
                         ch(type="project.create", project={"id": "p_a", "name": "Alpha", "pinned": True}))
    assert code == 200 and json.loads(body)["projects"][0]["pinned"] is True
    code, _h, body = req(app, "POST", "/app/workspace/changes", ch(type="project.rename", id="p_zz", name="x"))
    assert code == 400 and json.loads(body) == {"error": "That project is no longer there."}
    big = ch(type="context.add", projectId="p_a", items=[{"id": "ctx_t", "parentId": None, "kind": "text",
                                                           "name": "Pasted", "size": 250000, "text": "w" * 250000}])
    code, _h, body = req(app, "POST", "/app/workspace/changes", big)                  # over the chat's own limit
    assert code == 200 and len(json.loads(body)["context"][0]["text"]) == 200000
    code, head, _b = req(app, "OPTIONS", "/app/workspace/chats/chat_1/turns/turn_1")
    assert code == 204 and "PUT" in head["Access-Control-Allow-Methods"] and "DELETE" in head["Access-Control-Allow-Methods"]
    for method, path in (("GET", "/app/workspace"), ("POST", "/app/workspace/changes"),
                         ("PUT", "/app/workspace/context/ctx_1/file"), ("DELETE", "/app/workspace/chats/chat_1/turns")):
        assert req(app, method, path, {} if method != "GET" else None, origin="https://elsewhere.example")[0] == 403
        assert req(app, method, path, {} if method != "GET" else None, origin=None)[0] == 403
    assert req(app, "GET", "/app/workspace/chats/..%2Fx/turns")[0] == 404
    assert req(app, "PUT", "/app/workspace/context/a.b/file", raw=b"x", ctype="text/plain")[0] == 404
    assert req(app, "DELETE", "/app/workspace")[0] == 405


def test_a_chats_turns_and_a_context_file_go_in_and_come_back_whole(app):
    turn = {"id": "turn_a", "prompt": "which lessons?", "blocks": [{"type": "paragraph", "text": "Two."}],
            "status": "done", "responseId": "r1", "at": AT}
    assert req(app, "GET", "/app/workspace/chats/chat_1/turns")[0] == 404
    assert req(app, "PUT", "/app/workspace/chats/chat_1/turns/turn_a", turn)[0] == 200
    assert req(app, "PUT", "/app/workspace/chats/chat_1/turns/turn_b", turn)[0] == 400       # not the turn it names
    assert req(app, "PUT", "/app/workspace/chats/chat_1/turns/turn_a", raw=b"x", ctype="text/plain")[0] == 400
    code, _h, body = req(app, "GET", "/app/workspace/chats/chat_1/turns")
    assert code == 200 and json.loads(body) == {"turns": [turn], "running": []}
    assert req(app, "DELETE", "/app/workspace/chats/chat_1/turns")[0] == 200
    assert req(app, "GET", "/app/workspace/chats/chat_1/turns")[0] == 404
    data = b"<script>alert(1)</script>"
    assert req(app, "PUT", "/app/workspace/context/ctx_1/file", raw=data, ctype="text/html")[0] == 200
    code, head, body = req(app, "GET", "/app/workspace/context/ctx_1/file")
    assert code == 200 and body == data and head["X-Content-Type-Options"] == "nosniff"
    assert head["Content-Disposition"] == "attachment" and "sandbox" in head["Content-Security-Policy"]
    assert req(app, "DELETE", "/app/workspace/context/ctx_1/file")[0] == 200
    assert req(app, "GET", "/app/workspace/context/ctx_1/file")[0] == 404


def test_a_deleted_chat_takes_its_conversation_state_and_the_persons_delete_takes_everything(app):
    from mvp import brainwire as BW
    bot, kept = app["bot"], app["ch"].kept
    req(app, "POST", "/app/workspace/changes", ch(type="chat.create", chat={"id": "chat_a", "title": "A"}))
    req(app, "POST", "/app/workspace/changes", ch(type="chat.create", chat={"id": "chat_b", "title": "B"}))
    _c, _h, ev = chat(app, chat_id="chat_a")
    rid = next(e["id"] for e in ev if e["type"] == "response")
    assert kept.response_get(H, rid)["run"] and bot.store.get_state(BW.STATE.format(h=H))
    chat(app, chat_id="chat_b")
    assert bot.store.get_state(BW.CHAT.format(c="chat_a", h=H))                       # put aside, still there
    assert req(app, "POST", "/app/workspace/changes", ch(type="chat.delete", id="chat_a"))[0] == 200
    assert bot.store.get_state(BW.CHAT.format(c="chat_a", h=H)) is None and kept.response_get(H, rid) is None
    assert call(app, "/app/feedback", {"responseId": rid, "rating": "good"})[0] == 404
    assert bot.store.get_state(BW.STATE.format(h=H))                                  # chat b's, in hand, untouched
    assert req(app, "POST", "/app/workspace/changes", ch(type="chat.delete", id="chat_b"))[0] == 200
    assert bot.store.get_state(BW.STATE.format(h=H)) is None                          # the one in hand goes too
    req(app, "PUT", "/app/workspace/context/ctx_1/file", raw=b"mine", ctype="text/plain")
    bot.store.delete_person_data(H)
    assert kept.store.device.db.execute("SELECT COUNT(*) FROM app_rows").fetchone()[0] == 0
    assert kept.file_get(H, "ctx_1") is None


def test_a_rating_still_finds_its_answer_after_the_server_starts_again(app):
    from mvp.appstore import port, service, sqlite
    from mvp.brain import taste as TS
    _c, _h, ev = chat(app)
    rid = next(e["id"] for e in ev if e["type"] == "response")
    path = app["ch"].kept.store.device.path
    app["ch"].kept.store.device.close()
    app["ch"].kept = service.Service(port.Router(sqlite.SqliteAdapter(path)))         # as a new process opens it
    assert call(app, "/app/feedback", {"responseId": rid, "rating": "good"})[0] == 200
    assert [(e["what"], e["kind"]) for e in TS.load(app["bot"].store, H)["events"]] == [("answer", "up")]
