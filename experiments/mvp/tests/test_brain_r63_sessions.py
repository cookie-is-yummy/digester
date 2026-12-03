"""mvp63b (DESIGN 37.3z2; A-030, Proposed): a scroll session is kept: each of its searches with the links it
showed, further pages with no link twice, a session started from a chat, and a rating after a restart. Every
library, title and message here is made up."""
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
from mvp.tests.test_brain_tools import brain, built, no_real_keys, turn as tool_turn  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import ga, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import LEAD, SAVES_Q  # noqa: E402
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call, chat, script  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import ch as change, req  # noqa: E402,F401
from mvp.tests.test_brain_r63_background import wait  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402

WORD = "atercolor"
SEARCH = tu("search", {"query": "watercolor", "how": "any"})


def grader(sent=None, good=WORD):
    """Grades 2 every item whose line holds `good`, 0 the rest; notes each request's list."""
    def grades(messages):
        lines = [ln for ln in messages[0]["content"].split("\n") if ln.startswith('{"n":')]
        if sent is not None:
            sent.append(lines)
        return [tu("grade_links", {"grades": [2 if good in ln else 0 for ln in lines]})]
    return grades


def search(app, session="s1", sid="q1", query="watercolor videos", steps=None, **more):
    if steps is not None:
        script(app, steps)
    body = dict({"sessionId": session, "searchId": sid, "options": {"includeOutside": False}}, **more)
    if query is not None:
        body["query"] = query
    code, _h, text = call(app, "/app/feed-search", body)
    return code, json.loads(text)


def kept_of(app, session="s1"):
    code, _h, text = call(app, f"/app/feed-search?sessionId={session}")
    return code, (json.loads(text) if code == 200 else None)


def keys(app, session="s1", sid="q1"):
    from mvp.channels.app import card_key
    row = app["ch"].kept.search_get(H, session, sid)
    return [card_key(row["server"]["srcs"][i["id"]]) for i in row["items"]]


def every_match(app):
    """Every item of the made-up library that holds the word and that they may be shown, read from the library
    itself (not through a search, which keeps only so many rows)."""
    t = tool_turn(app["e"], "watercolor videos")
    return {iid for iid, it in t.lib.view.items.items()
            if WORD in (it.caption or "") and t.lib.is_visible(iid) and t.lib.rec.events.get(iid)}


# ---------------------------------------------------------------- pages: every match once, the model asked once
def test_a_search_is_paged_until_it_runs_dry_and_every_match_is_shown_exactly_once(app):
    want = every_match(app)
    assert len(want) > 60                     # more than one search keeps (50 rows), so paging has to reach past it
    graded = []
    code, first = search(app, steps=[[SEARCH], grader(graded)])
    assert code == 200 and first["searchId"] == "q1" and first["more"] is True and 0 < len(first["items"]) <= 60
    pages, asked = [first["items"]], []
    for _ in range(40):
        script(app, [grader(graded)])         # a further page asks the model nothing: only the grades are asked for
        code, got = search(app, query=None, more=True)
        assert code == 200
        asked.append([t["name"] for _s, tools, _m in app["bot"].brain_provider.sent for t in tools or []])
        if not got["more"]:
            assert got["items"] == []
            break
        pages.append(got["items"])
        assert got["total"] == sum(len(p) for p in pages)
    else:
        raise AssertionError("it never ran dry")
    assert all(a == ["grade_links"] for a in asked) and len(pages) >= 2
    shown = keys(app)
    assert len(shown) == len(set(shown)) and set(shown) == want                   # each once, none missing
    urls = [i["url"] for p in pages for i in p]
    assert len(urls) == len(set(urls)) == len(want)
    lines = [ln.split('"title"')[1][:60] for req_ in graded for ln in req_]
    assert len(lines) == len(set(lines))                                          # no item was graded twice either
    # dry stays dry, and asks nothing
    script(app, [])
    code, dry = search(app, query=None, more=True)
    assert code == 200 and isinstance(dry.pop("query"), str)      # (mvp88, S-B6: the search's own words, as kept)
    assert dry == {"searchId": "q1", "total": len(want), "items": [], "more": False, "exact": True,
                   "message": "No more good matches were found."}
    assert search(app, sid="nope", query=None, more=True)[0] == 404


# ---------------------------------------------------------------- one session, several searches, opened again
def test_a_session_keeps_each_of_its_searches_and_one_asked_again_is_not_run_again(app, monkeypatch):
    from mvp.brain import links as LK
    from mvp.appstore import port, service, sqlite
    from mvp.brain import taste as TS
    monkeypatch.setattr(LK, "SEARCH_LIMIT", 6)
    code, a = search(app, steps=[[SEARCH], grader()])
    assert code == 200 and a["items"]
    code, b = search(app, sid="q2", query="more like this", steps=[[SEARCH], grader()],
                     exclude=[i["url"] for i in a["items"]])
    assert code == 200 and b["items"]
    # the session is one conversation: the model's request for the second search holds the first one's words
    assert "watercolor videos" in json.dumps(app["bot"].brain_provider.sent[0][2])
    # what the app says is on screen was left out before the row limit: new links came, none of them shown before
    assert not {i["url"] for i in a["items"]} & {i["url"] for i in b["items"]}
    assert not set(keys(app, sid="q1")) & set(keys(app, sid="q2"))
    script(app, [])                                                               # any request now fails the fake
    assert search(app) == (200, dict(a))                                          # the same search id: as kept
    code, got = kept_of(app)
    assert code == 200 and got["running"] == [] and [s["id"] for s in got["searches"]] == ["q1", "q2"]
    assert got["searches"][0]["items"] == a["items"] and got["searches"][1]["query"] == "more like this"
    assert "server" not in json.dumps(got) and "item_id" not in json.dumps(got)   # this server's part stays here
    assert kept_of(app, "other")[0] == 404
    # the server starts again: the session is as it was, a thumb finds its card, a further page still comes
    path = app["ch"].kept.store.device.path
    app["ch"].kept.store.device.close()
    app["ch"].threads.clear()                                                     # nothing of it is left in memory
    app["ch"].kept = service.Service(port.Router(sqlite.SqliteAdapter(path)), on_chats_gone=app["ch"].kept.on_chats_gone)
    assert kept_of(app)[1]["searches"] == got["searches"]
    item = a["items"][0]
    assert call(app, "/app/suggestion-feedback", {"itemId": item["id"], "feedback": "bad", "query": "NOT-THEIRS"})[0] == 200
    ev = TS.load(app["bot"].store, H)["events"]
    assert [(e["what"], e["kind"], e["where"], e["title"], e["ask"]) for e in ev] == \
        [("card", "down", "links", item["title"].replace("#", ""), "watercolor videos")]
    assert "NOT-THEIRS" not in json.dumps(ev)
    assert kept_of(app)[1]["searches"][0]["items"][0]["feedback"] == "bad"
    assert call(app, "/app/suggestion-feedback", {"itemId": item["id"], "feedback": None})[0] == 200
    assert kept_of(app)[1]["searches"][0]["items"][0]["feedback"] is None
    assert call(app, "/app/suggestion-feedback", {"itemId": item["id"] + "x", "feedback": "bad"})[0] == 404
    code, more = search(app, query=None, more=True, steps=[grader()])
    assert code == 200 and more["items"] and not {i["url"] for i in more["items"]} & {i["url"] for i in a["items"]}
    assert search(app, sid="q3", query="")[0] == 400


def test_a_further_page_is_no_new_message_of_the_session(app, monkeypatch):
    from mvp.brain import links as LK
    monkeypatch.setattr(LK, "SEARCH_LIMIT", 6)
    search(app, steps=[[SEARCH], grader()])
    search(app, query=None, more=True, steps=[grader()])
    search(app, sid="q2", query="and trees?", steps=[[SEARCH], grader()])
    said = json.dumps(app["bot"].brain_provider.sent[0][2])
    assert said.count("watercolor videos") == 1                                   # the page did not say it again


# ---------------------------------------------------------------- the person leaves; the session is deleted
def test_a_search_still_ends_and_is_kept_when_the_person_left_and_nothing_is_kept_of_a_deleted_session(app):
    gate = threading.Event()

    def slow(messages):
        gate.wait(30)
        return [SEARCH]

    def post(session):
        data = json.dumps({"sessionId": session, "searchId": "q1", "query": "watercolor videos", "options": {}}).encode()
        s = socket.create_connection(("127.0.0.1", app["ch"].port), timeout=30)
        s.sendall((f"POST /app/feed-search HTTP/1.1\r\nHost: 127.0.0.1:{app['ch'].port}\r\nOrigin: {ORIGIN}\r\n"
                   f"Content-Type: application/json\r\nContent-Length: {len(data)}\r\n\r\n").encode() + data)
        wait(lambda: (kept_of(app, session)[1] or {}).get("running"))
        s.close()                                                                 # they left the session
    script(app, [slow, grader()])
    post("s1")
    assert kept_of(app)[1]["searches"] == [] and kept_of(app)[1]["running"][0]["query"] == "watercolor videos"
    now = kept_of(app)[1]["running"][0]              # where it stands, for the app to show while the links load
    assert now["state"] == "running" and isinstance(now["steps"], list)
    gate.set()
    got = wait(lambda: (kept_of(app)[1] or {}).get("searches"))
    assert got[0]["items"] and kept_of(app)[1]["running"] == []
    # deleted while its search runs: nothing of it is written after, and its conversation is forgotten
    gate.clear()
    script(app, [slow, grader()])
    post("s2")
    assert req(app, "DELETE", "/app/workspace/chats/s2/turns")[0] == 200
    gate.set()
    wait(lambda: not app["ch"].app_asked.get(H))
    time.sleep(0.2)
    assert kept_of(app, "s2")[0] == 404 and app["ch"].kept.store.rows(H, "scroll_search", "s2") == []
    assert not app["bot"].store.q("SELECT key FROM state WHERE key LIKE 'brainchat:s2:%'")
    # a kept session goes with its record, and with the person
    kept = app["ch"].kept
    kept.change(H, change(type="chat.create", chat={"id": "s1", "title": "T", "kind": "scroll"}))
    kept.change(H, change(type="chat.delete", id="s1"))
    assert kept.store.rows(H, "scroll_search") == [] and kept_of(app)[0] == 404
    search(app, session="s3", steps=[[SEARCH], grader()])
    app["bot"].store.delete_person_data(H)
    assert kept.store.rows(H, "scroll_search") == []


# ---------------------------------------------------------------- a session started from a chat
def test_a_session_started_from_a_chat_begins_with_the_cards_this_server_sent_for_it(app, monkeypatch):
    from mvp.brain import links as LK
    monkeypatch.setattr(LK, "SEARCH_LIMIT", 6)
    _c, _h, ev = chat(app)
    c = ev[0]["chatId"]
    cards = [e["media"]["url"] for e in ev if e["type"] == "media"]
    assert cards
    # a turn the app kept for that chat, with a card of its own making: never read for this
    fake = {"id": "turn_x", "prompt": "NOT-THE-ASK", "status": "done", "at": "2026-12-02T10:00:00.000Z",
            "blocks": [{"type": "media", "id": "m9", "media": {"url": "https://evil.example/x", "title": "X"}}]}
    assert req(app, "PUT", f"/app/workspace/chats/{c}/turns/turn_x", fake)[0] == 200
    script(app, [])                                                               # starting it asks the model nothing
    code, got = search(app, session="s9", query=None, fromChatId=c)
    assert code == 200 and [i["url"] for i in got["items"]] == cards and got["more"] is True
    row = kept_of(app, "s9")[1]["searches"][0]
    assert row["fromChatId"] == c and row["query"] == SAVES_Q and "evil" not in json.dumps(row)
    # more: now the model writes the searches for the chat's question, and the chat's cards do not come again
    code, more = search(app, session="s9", query=None, more=True, steps=[[SEARCH], grader()])
    assert code == 200 and more["items"] and not set(cards) & {i["url"] for i in more["items"]}
    assert SAVES_Q in json.dumps(app["bot"].brain_provider.sent[0][2])
    # and the page after that is the searches again by code
    code, again = search(app, session="s9", query=None, more=True, steps=[grader()])
    assert code == 200 and not {i["url"] for i in again["items"]} & ({i["url"] for i in more["items"]} | set(cards))
    assert search(app, session="s8", query=None, fromChatId="c_none")[0] == 404
    assert search(app, session="s8", query=None)[0] == 400


def test_a_follow_up_in_the_chat_does_not_leave_the_session_searching_for_filler_words(app, monkeypatch):
    from mvp.brain import links as LK
    monkeypatch.setattr(LK, "SEARCH_LIMIT", 6)
    _c, _h, ev = chat(app)
    c = ev[0]["chatId"]
    chat(app, "and the second one?", chat_id=c)
    code, got = search(app, session="s9", query=None, fromChatId=c, steps=[])
    assert code == 200 and kept_of(app, "s9")[1]["searches"][0]["query"] == "and the second one?"
    code, more = search(app, session="s9", query=None, more=True, steps=[[SEARCH], grader()])
    assert code == 200
    said = json.dumps(app["bot"].brain_provider.sent[0][2])
    assert SAVES_Q in said and "and the second one?" in said                      # the subject is in what is searched by


def test_a_search_that_did_not_run_is_not_kept_as_an_empty_one(app, monkeypatch):
    from mvp.brain import links as LK
    from mvp.brain import provider as PV
    monkeypatch.setattr(LK, "SEARCH_LIMIT", 6)
    # the links were never built (here: the building fails; a cap's line is the same to the channel): nothing is
    # kept, and the same search asked again runs
    from mvp import brainwire as BW
    real = BW.links_render
    monkeypatch.setattr(BW, "links_render", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("no links")))
    code, got = search(app, steps=[[SEARCH], grader()])
    assert code in (500, 503) and kept_of(app)[0] == 404 and app["ch"].kept.searching(H, "s1") == []
    monkeypatch.setattr(BW, "links_render", real)
    code, first = search(app, steps=[[SEARCH], grader()])
    assert code == 200 and first["items"] and first["more"] is True
    # a further page whose grades do not come: not shown ungraded, and the search is not marked dry
    code, got = search(app, query=None, more=True, steps=[PV.ProviderError("down"), PV.ProviderError("down")])
    assert code == 503
    row = kept_of(app)[1]["searches"][0]
    assert row["more"] is True and row["items"] == first["items"]
    code, more = search(app, query=None, more=True, steps=[grader()])
    assert code == 200 and more["items"]


def test_a_thumb_given_while_a_further_page_is_on_its_way_stays_on_its_card(app, monkeypatch):
    from mvp.brain import links as LK
    monkeypatch.setattr(LK, "SEARCH_LIMIT", 6)
    _c, first = search(app, steps=[[SEARCH], grader()])
    kept, item = app["ch"].kept, first["items"][0]
    stale = kept.search_get(H, "s1", "q1")                       # the row as a further page read it when it began
    key = kept.search_open(H, "s1", "q1", "watercolor videos", stale["at"])
    kept.card_mark(H, "s1", "q1", item["id"], "up")              # the thumb lands while the page is on its way
    assert kept.search_close(H, key, dict(stale, total=stale["total"])) is True
    assert kept_of(app)[1]["searches"][0]["items"][0]["feedback"] == "good"


def test_a_search_never_runs_inside_a_chats_conversation(app):
    _c, _h, ev = chat(app)
    c = ev[0]["chatId"]
    script(app, [])
    assert search(app, session=c)[0] == 400                                       # answers were kept for that id
    kept = app["ch"].kept
    kept.change(H, change(type="chat.create", chat={"id": "c_plain", "title": "T"}))
    kept.change(H, change(type="chat.create", chat={"id": "s_scroll", "title": "T", "kind": "scroll"}))
    assert search(app, session="c_plain")[0] == 400
    assert search(app, session="s_scroll", steps=[[SEARCH], grader()])[0] == 200


def test_the_new_kind_is_kept_on_the_device_only(app):
    from mvp.appstore import kinds
    assert kinds.place("scroll_search") == kinds.DEVICE and "scroll_search" in kinds.held_here()


def test_a_search_under_way_says_which_step_it_is_at_for_the_app_to_show(app):
    gate, at_grading = threading.Event(), threading.Event()

    def slow_grades(messages):
        at_grading.set()
        gate.wait(30)
        return grader()(messages)
    script(app, [[SEARCH], slow_grades])
    got = {}
    t = threading.Thread(target=lambda: got.update(r=search(app)))
    t.start()
    assert at_grading.wait(30)
    row = kept_of(app)[1]["running"][0]
    assert row["state"] == "running" and row["steps"] and all(isinstance(x, str) and x for x in row["steps"])
    now = json.loads(call(app, "/app/status")[2])["now"]
    assert now == {"id": "s1", "kind": "session", "steps": row["steps"]}       # the same, for a search with no session
    gate.set()
    t.join(30)
    assert got["r"][0] == 200 and kept_of(app)[1]["running"] == []
    assert json.loads(call(app, "/app/status")[2])["now"] is None
