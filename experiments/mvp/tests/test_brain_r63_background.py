"""mvp63a (DESIGN 37.3z; A-029, Proposed): an answer is finished and kept by this server when the person has left
its chat before it came. Every library, title and message here is made up."""
import json
import os
import socket
import sys
import threading
import time

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import ga, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import LEAD, SAVES_Q  # noqa: E402
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call, chat, script  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import kept, req  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

P = "+15550001111"
AT = "2026-12-02T10:00:00.000Z"
SEARCH = tu("search", {"query": "watercolor ideas"})


# ---------------------------------------------------------------- the answer is drawn as the app draws it
def test_the_answer_is_built_here_block_for_block_as_the_apps_own_code_builds_it():
    """blocks_golden.json is the app's protocol.ts run under node on made-up events (make_blocks_golden.mjs)."""
    from mvp.appstore import blocks as B
    streams = json.load(open(os.path.join(HERE, "fixtures", "blocks_golden.json")))["streams"]
    assert len(streams) == 4
    for s in streams:
        b = []
        for step in s["steps"]:
            before = json.dumps(b)
            b = B.apply(b, step["event"], step["now"])
            assert b == step["blocks"], step["event"]
            assert json.dumps(step["blocks"]) != before or step["event"]["type"] in ("chat", "response", "done", "error")
        assert B.settle(b, s["settleAt"]) == s["settled"]


# ---------------------------------------------------------------- the store's part
def turn(tid, prompt="q", status="done", at=AT, **more):
    return dict({"id": tid, "prompt": prompt, "blocks": [], "status": status, "at": at}, **more)


def put(sv, chat_id, t):
    sv.turn_put(P, chat_id, t["id"], t, 100)


def test_a_turn_this_server_finished_is_among_the_chats_turns_until_the_app_keeps_its_own(kept):
    sv = kept["sv"]
    k = sv.turn_open(P, "c1", "q", AT)
    assert sv.running(P, "c1") == [{"prompt": "q", "at": AT}] and sv.turns(P, "c1") is None
    assert sv.turn_close(P, k, turn("srv_1", responseId="r7"), ("r7", 7, False, "q")) is True
    assert sv.running(P, "c1") == [] and [t["id"] for t in sv.turns(P, "c1")] == ["srv_1"]
    assert sv.response_get(P, "r7")["run"] == 7
    put(sv, "c1", turn("turn_a", responseId="r7"))                    # the app was there after all: its copy stays
    assert [t["id"] for t in sv.turns(P, "c1")] == ["turn_a"]
    assert kept["dev"].rows(P, "server_turn", "c1") == []
    # the app opens the chat later, shows this server's turn and keeps it again with a rating: one turn, the app's
    k = sv.turn_open(P, "c1", "q2", "2026-12-02T10:01:00.000Z")
    sv.turn_close(P, k, turn("srv_2", "q2", at="2026-12-02T10:01:00.000Z", responseId="r8"), ("r8", 8, False, "q2"))
    put(sv, "c1", turn("srv_2", "q2", at="2026-12-02T10:01:00.000Z", responseId="r8", feedback="good"))
    got = sv.turns(P, "c1")
    assert [t["id"] for t in got] == ["turn_a", "srv_2"] and got[1]["feedback"] == "good"
    assert kept["dev"].rows(P, "server_turn", "c1") == []


def test_a_turn_the_person_stopped_or_that_failed_in_the_app_keeps_its_answer(kept):
    """mvp73 (A-039): the app's unfinished copy goes when the answer comes, so the answer is not lost."""
    sv = kept["sv"]
    left = sv.turn_open(P, "c1", "same words", AT)                    # they left: the app keeps nothing of it
    stopped = sv.turn_open(P, "c1", "same words", "2026-12-02T10:02:00.000Z")
    put(sv, "c1", turn("turn_s", "same words", "stopped", at="2026-12-02T10:02:00.000Z"))
    assert sv.running(P, "c1") == [{"prompt": "same words", "at": AT}]            # the newest is the one stopped
    assert [t["id"] for t in sv.turns(P, "c1")] == ["turn_s"]                     # shown as stopped meanwhile
    assert sv.turn_close(P, stopped, turn("srv_s", "same words", at="2026-12-02T10:02:00.000Z")) is True
    assert sv.turn_close(P, left, turn("srv_l", "same words")) is True
    got = sv.turns(P, "c1")
    assert [(t["id"], t["status"]) for t in got] == [("srv_l", "done"), ("srv_s", "done")]
    assert all("replaces" not in t for t in got)                                  # this server's own note stays here
    put(sv, "c1", turn("turn_s", "same words", "stopped", at="2026-12-02T10:02:00.000Z"))   # sent again: not kept
    assert [t["id"] for t in sv.turns(P, "c1")] == ["srv_l", "srv_s"]
    # asked again with the very same words, answered and kept by the app: the earlier turns are still shown
    put(sv, "c1", turn("turn_again", "same words", at="2026-12-02T10:03:00.000Z", responseId="r9"))
    assert [t["id"] for t in sv.turns(P, "c1")] == ["srv_l", "srv_s", "turn_again"]
    # the connection failed after the answer was kept here: the app's failed copy does not stand beside it
    k = sv.turn_open(P, "c4", "late", AT)
    assert sv.turn_close(P, k, turn("srv_late", "late", responseId="r4"), ("r4", 4, False, "late")) is True
    put(sv, "c4", turn("turn_err", "late", "error"))
    put(sv, "c4", turn("turn_err", "late", "error"))
    assert [t["id"] for t in sv.turns(P, "c4")] == ["srv_late"]
    put(sv, "c4", turn("turn_err2", "late", "error", at="2026-12-02T10:05:00.000Z"))   # a second failure of its own
    assert [t["id"] for t in sv.turns(P, "c4")] == ["srv_late", "turn_err2"]
    # the stream was cut after the answer's id came: the whole answer stands, not the app's cut copy
    k = sv.turn_open(P, "c6", "cut", AT)
    assert sv.turn_close(P, k, turn("srv_cut", "cut", responseId="r6"), ("r6", 6, False, "cut")) is True
    put(sv, "c6", turn("turn_cut", "cut", "error", responseId="r6"))
    assert [t["id"] for t in sv.turns(P, "c6")] == ["srv_cut"]
    # the same words failed on another day: an older answer does not stand for it
    put(sv, "c6", turn("turn_day", "cut", "error", at="2026-12-09T10:00:00.000Z"))
    assert [t["id"] for t in sv.turns(P, "c6")] == ["srv_cut", "turn_day"]
    # a failed turn whose answer never came keeps the app's copy
    k = sv.turn_open(P, "c5", "none", AT)
    put(sv, "c5", turn("turn_n", "none", "error"))
    assert sv.turn_close(P, k) is False and [t["id"] for t in sv.turns(P, "c5")] == ["turn_n"]
    # an answer with no id (a line of code's): the app's own copy takes this server's by its words
    k = sv.turn_open(P, "c2", "help", AT)
    sv.turn_close(P, k, turn("srv_h", "help"))
    put(sv, "c2", turn("turn_h", "help"))
    assert [t["id"] for t in sv.turns(P, "c2")] == ["turn_h"]
    # a turn that ended with no answer keeps nothing
    k = sv.turn_open(P, "c3", "x", AT)
    assert sv.turn_close(P, k) is False and sv.turns(P, "c3") is None and sv.running(P, "c3") == []


def test_nothing_of_a_turn_is_written_after_its_chat_was_deleted(kept):
    sv, dev = kept["sv"], kept["dev"]
    from mvp.tests.test_brain_r62_appstore import ch
    sv.change(P, ch(type="chat.create", chat={"id": "c1", "title": "T", "kind": "chat"}))
    k1 = sv.turn_open(P, "c1", "q", AT)
    sv.change(P, ch(type="chat.delete", id="c1"))
    assert sv.turn_close(P, k1, turn("srv_1", responseId="r1"), ("r1", 1, False, "q")) is False
    k2 = sv.turn_open(P, "c2", "q", AT)
    sv.turns_delete(P, "c2")
    assert sv.turn_close(P, k2, turn("srv_2", responseId="r2"), ("r2", 2, False, "q")) is False
    k3 = sv.turn_open(P, "c3", "q", AT)
    sv.forget(P)
    assert sv.turn_close(P, k3, turn("srv_3", responseId="r3"), ("r3", 3, False, "q")) is False
    for kind in ("server_turn", "response", "chat_turn"):
        assert dev.rows(P, kind) == [], kind
    # and a kept one goes with its chat, and with the person
    k = sv.turn_open(P, "c4", "q", AT)
    sv.turn_close(P, k, turn("srv_4", responseId="r4"), ("r4", 4, False, "q"))
    assert sv.turns_delete(P, "c4") is True and dev.rows(P, "server_turn") == [] and dev.rows(P, "response") == []
    k = sv.turn_open(P, "c5", "q", AT)
    sv.turn_close(P, k, turn("srv_5"))
    sv.forget(P)
    assert dev.rows(P, "server_turn") == []


def test_a_turn_this_server_kept_is_there_when_the_file_is_opened_again_and_never_goes_to_a_cloud(kept):
    from mvp.appstore import kinds, port, service, sqlite
    sv = kept["sv"]
    k = sv.turn_open(P, "c1", "q", AT)
    sv.turn_close(P, k, turn("srv_1", responseId="r1"), ("r1", 1, True, "q"))
    kept["dev"].close()
    dev = sqlite.SqliteAdapter(kept["path"])
    again = service.Service(port.Router(dev))
    assert [t["id"] for t in again.turns(P, "c1")] == ["srv_1"] and again.running(P, "c1") == []
    kept["dev"] = dev
    assert kinds.place("server_turn") == kinds.DEVICE and "server_turn" in kinds.held_here()


# ---------------------------------------------------------------- over HTTP: the person leaves
def leave(app, body, gate):
    """Sends a chat request as the app does, reads its first event and closes the connection (they left the chat)."""
    data = json.dumps(body).encode()
    s = socket.create_connection(("127.0.0.1", app["ch"].port), timeout=30)
    s.sendall((f"POST /app/chat HTTP/1.1\r\nHost: 127.0.0.1:{app['ch'].port}\r\nOrigin: {ORIGIN}\r\n"
               f"Content-Type: application/json\r\nContent-Length: {len(data)}\r\n\r\n").encode() + data)
    got = b""
    while b'"type": "chat"' not in got:
        got += s.recv(4096)
    chat_id = json.loads(got.split(b"data: ")[1].split(b"\n")[0])["chatId"]
    s.close()
    return chat_id


def wait(fn, seconds=30):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        got = fn()
        if got:
            return got
        time.sleep(0.05)
    raise AssertionError("it never came")


def body_of(prompt=SAVES_Q, chat_id=None):
    return {"chatId": chat_id, "prompt": prompt, "history": [],
            "options": {"projectId": None, "model": "x", "permission": "ask"}}


def turns_of(app, chat_id):
    code, _h, raw = req(app, "GET", f"/app/workspace/chats/{chat_id}/turns")
    return code, (json.loads(raw) if code == 200 else None)


def test_an_answer_still_comes_and_is_kept_when_the_person_left_the_chat_before_it(app):
    from mvp.brain import taste as TS
    gate = threading.Event()

    def slow(messages):
        gate.wait(30)
        return [SEARCH]
    script(app, [slow, [ga(LEAD)]])
    c = leave(app, body_of(), gate)
    code, got = turns_of(app, c)                       # they look again while it is still being answered
    assert code == 200 and got["turns"] == [] and [r["prompt"] for r in got["running"]] == [SAVES_Q]
    assert got["running"][0]["state"] == "running" and isinstance(got["running"][0]["steps"], list)
    gate.set()
    got = wait(lambda: (turns_of(app, c)[1] or {}).get("turns"))
    assert len(got) == 1 and turns_of(app, c)[1]["running"] == []
    t = got[0]
    assert t["id"].startswith("srv_") and t["prompt"] == SAVES_Q and t["status"] == "done" and t["at"].endswith("Z")
    kinds = [b["type"] for b in t["blocks"]]
    assert kinds[0] == "status" and "paragraph" in kinds and "media" in kinds
    assert all(b["done"] for b in t["blocks"] if b["type"] == "status")
    words = " ".join(i["text"] for b in t["blocks"] if b["type"] == "paragraph" for i in b["inlines"] if i["type"] == "text")
    assert "Watercolor portrait lesson 1" in words
    # the app's own check of a kept turn passes (readStoredTurns: id, prompt, blocks, a settled status, at)
    assert all(isinstance(t[k], str) for k in ("id", "prompt", "status", "at")) and isinstance(t["blocks"], list)
    # it is rated by its id as any answer is, and the app's copy with the rating takes this server's place
    assert call(app, "/app/feedback", {"chatId": c, "responseId": t["responseId"], "rating": "good"})[0] == 200
    assert [(e["what"], e["kind"]) for e in TS.load(app["bot"].store, H)["events"]] == [("answer", "up")]
    assert req(app, "PUT", f"/app/workspace/chats/{c}/turns/{t['id']}", dict(t, feedback="good"))[0] == 200
    assert [x.get("feedback") for x in turns_of(app, c)[1]["turns"]] == ["good"]
    assert app["ch"].kept.store.rows(H, "server_turn") == []
    # the chat goes on from that answer: the next request of the model holds the question they left
    script(app, [[ga(LEAD)]])
    code, _h, ev = chat(app, "and the second one?", chat_id=c, steps=[[ga(LEAD)]])
    assert code == 200 and SAVES_Q in json.dumps(app["bot"].brain_provider.sent[0][2])


def test_an_answer_the_app_was_there_for_is_kept_once(app):
    _c, head, ev = chat(app)
    assert head.get("Connection") == "close"           # the stream ends with the answer: the app sees it finished
    c = ev[0]["chatId"]
    rid = next(e["id"] for e in ev if e["type"] == "response")
    got = turns_of(app, c)[1]["turns"]                 # before the app has kept its own copy: this server's
    assert [t["responseId"] for t in got] == [rid]
    mine = {"id": "turn_1", "prompt": SAVES_Q, "blocks": got[0]["blocks"], "status": "done", "responseId": rid,
            "at": got[0]["at"]}
    assert req(app, "PUT", f"/app/workspace/chats/{c}/turns/turn_1", mine)[0] == 200
    assert [t["id"] for t in turns_of(app, c)[1]["turns"]] == ["turn_1"]


def test_a_chat_deleted_while_its_answer_was_on_the_way_leaves_nothing_behind(app):
    gate = threading.Event()

    def slow(messages):
        gate.wait(30)
        return [SEARCH]
    script(app, [slow, [ga(LEAD)]])
    c = leave(app, body_of(), gate)
    wait(lambda: turns_of(app, c)[1])
    assert req(app, "DELETE", f"/app/workspace/chats/{c}/turns")[0] == 200
    gate.set()
    wait(lambda: not app["ch"].app_busy and not app["ch"].busy.get(H, 0))
    time.sleep(0.3)
    store = app["ch"].kept.store
    assert turns_of(app, c)[0] == 404
    from mvp import brainwire as BW
    state = app["bot"].store.q("SELECT key FROM state WHERE key LIKE 'brain%'")
    assert [r["key"] for r in state] == [], "the deleted chat's conversation state was written again"
    assert app["ch"].app_gone == {} and not app["ch"].app_asked.get(H)
    assert store.rows(H, "server_turn") == [] and store.rows(H, "response") == [] and store.rows(H, "chat_turn") == []


def test_the_sources_of_one_site_share_a_chip_and_each_source_is_named_once():
    from mvp.channels import app as A
    link = lambda u: {"kind": "link", "url": u, "title": u}          # noqa: E731
    chips = A.chips_of([link("https://www.youtube.com/watch?v=a"), link("https://example.com/1"),
                        link("https://youtu.be/b"), {"kind": "personal", "title": "About me"},
                        link("https://m.youtube.com/watch?v=c"), link("https://www.youtube.com/watch?v=a"),
                        {"kind": "personal", "title": "Right now"}, link("https://news.example.co.uk/x"),
                        link("https://example.co.uk/y")])
    assert [[c.get("url") or c["title"] for c in chip["sources"]] for chip in chips] == [
        ["https://www.youtube.com/watch?v=a", "https://youtu.be/b", "https://m.youtube.com/watch?v=c"],
        ["https://example.com/1"], ["About me", "Right now"],
        ["https://news.example.co.uk/x", "https://example.co.uk/y"]]
    many = A.chips_of([link(f"https://site{n}.example.org/{n}") for n in range(40)])
    assert len(many) == 1 and len(many[0]["sources"]) == A.CHIP_SOURCES_MOST
    assert len(A.chips_of([link(f"https://site{n}.test/") for n in range(20)])) == A.CHIPS_MOST


def test_a_request_waiting_behind_another_says_so(app):
    ch = app["ch"]
    rows = [{"prompt": "first"}, {"prompt": "second"}]
    assert [r["state"] for r in ch.app_progress("nobody", "c1", rows)] == ["running", "waiting"]   # just starting
    ch.app_busy.add("nobody")
    assert ch.app_in_hand("nobody") == {"id": None, "kind": "chat", "steps": []}
    ch.app_now["nobody"] = "c1"
    ch.steps["nobody"] = [{"text": "Searching what you saved"}]
    got = ch.app_progress("nobody", "c1", rows)
    assert [(r["state"], r["steps"]) for r in got] == [("running", ["Searching what you saved"]), ("waiting", [])]
    assert [r["state"] for r in ch.app_progress("nobody", "c2", rows)] == ["waiting", "waiting"]
    assert ch.app_in_hand("nobody")["steps"] == ["Searching what you saved"]
    ch.app_now.pop("nobody"), ch.steps.pop("nobody"), ch.app_busy.discard("nobody")
    assert ch.app_in_hand("nobody") is None
