"""mvp61 (DESIGN 37.3x; A-028, Proposed): the app's draft endpoints, answered by the chat core at the web channel's
edge. Every library, title and message here is made up."""
import json
import os
import sys
import threading
import urllib.error
import urllib.request
from datetime import datetime, timezone

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import P, ga, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import ASK, LEAD, SAVES_Q, backend  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402

NOW = datetime(2026, 12, 2, 12, 0, tzinfo=timezone.utc)
ORIGIN = "http://localhost:5173"


@pytest.fixture()
def app(smart, monkeypatch):
    """The app's channel on a free port of this computer, with the runtime stepping on a thread of its own."""
    from mvp.channels.app import AppChannel
    from mvp.runtime import Runtime
    monkeypatch.setenv("MVP_APP_API", "1")
    monkeypatch.setenv("MVP_APP_HANDLE", H)
    monkeypatch.delenv("MVP_APP_ORIGINS", raising=False)
    bot = smart["bot"]
    backend(smart)
    ch = AppChannel(port=0, serve=True)
    ch.attach(bot)
    bot.channel = ch
    ch.ready = True
    rt = Runtime(bot, ch, workers=0, join_seconds=0)
    stop = threading.Event()

    def loop():
        while not stop.is_set():
            rt.step()
            stop.wait(0.02)
    t = threading.Thread(target=loop, daemon=True)
    t.start()
    smart["state"]["answers"]["mvp_interpret"] = lambda u: ASK
    try:
        yield {"ch": ch, "bot": bot, "base": f"http://127.0.0.1:{ch.port}", "e": smart}
    finally:
        stop.set()
        t.join(timeout=5)
        ch.close()


def call(app, path, body=None, origin=ORIGIN, method=None, ctype="application/json", raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(app["base"] + path, data=data, method=method or ("POST" if data is not None else "GET"))
    if origin:
        req.add_header("Origin", origin)
    if data is not None and ctype:
        req.add_header("Content-Type", ctype)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, dict(r.headers), r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode()


def events(text):
    return [json.loads(line[6:]) for line in text.split("\n") if line.startswith("data: ")]


def script(app, steps):
    app["bot"].brain_provider = P().FakeProvider([list(s) if isinstance(s, list) else s for s in steps])


def chat(app, prompt=SAVES_Q, chat_id=None, steps=None, **more):
    script(app, steps if steps is not None else [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    code, head, text = call(app, "/app/chat", dict({"chatId": chat_id, "prompt": prompt, "history": [],
                                                    "options": {"projectId": None, "model": "x", "permission": "ask"}},
                                                   **more))
    return code, head, events(text)


# ---------------------------------------------------------------- who may ask
def test_the_apps_routes_answer_only_the_apps_own_pages_with_json_and_only_when_switched_on(app, monkeypatch):
    body = {"chatId": None, "prompt": "hello", "history": [], "options": {}}
    assert call(app, "/app/chat", body, origin=None)[0] == 403                    # no page named
    assert call(app, "/app/chat", body, origin="https://elsewhere.example")[0] == 403
    code, head, _ = call(app, "/app/chat", body, origin="https://elsewhere.example")
    assert "Access-Control-Allow-Origin" not in head                              # and it is told nothing more
    assert call(app, "/app/chat", raw=b'{"prompt":"x"}', ctype="text/plain")[0] == 415   # a form of another site
    assert call(app, "/app/chat", raw=b"[1]")[0] == 400
    assert call(app, "/app/feedback", {"responseId": "r999999", "rating": "good"})[0] == 404
    assert call(app, "/app/suggestion-feedback", {"itemId": "web-x-1.1", "feedback": "bad"})[0] == 404
    code, head, _ = call(app, "/app/chat", method="OPTIONS")
    assert code == 204 and head["Access-Control-Allow-Origin"] == ORIGIN and "Origin" in head["Vary"]
    assert call(app, "/app/chat", method="OPTIONS", origin="https://elsewhere.example")[0] == 403
    code, _h, text = call(app, "/app/status")
    assert code == 200 and json.loads(text)["serves"][:4] == ["chat", "feedback", "feed-search", "suggestion-feedback"]
    assert H not in text                                                          # who it answers for is not said
    monkeypatch.setenv("MVP_APP_ORIGINS", "https://app.example")
    assert call(app, "/app/status", origin="https://app.example")[0] == 200 and call(app, "/app/status")[0] == 403
    monkeypatch.delenv("MVP_APP_ORIGINS")
    monkeypatch.setenv("MVP_APP_HANDLE", "+15550000000")                          # nobody of people.json
    assert call(app, "/app/chat", body)[0] == 503
    monkeypatch.delenv("MVP_APP_HANDLE")
    assert call(app, "/app/chat", body)[0] == 503
    monkeypatch.setenv("MVP_APP_API", "0")
    assert call(app, "/app/chat", body)[0] == 404 and call(app, "/app/chat", method="OPTIONS")[0] == 404
    assert app["ch"].threads.get(H, []) == []                                     # none of it reached the handler


def test_the_test_page_still_answers_beside_the_apps_routes(app):
    code, _h, text = call(app, "/chat", origin=None)
    assert code == 200 and "<html" in text.lower()


# ---------------------------------------------------------------- a chat turn
def test_a_chat_turn_is_sent_as_the_apps_events_only_after_codes_check(app):
    drafts = []
    app["ch"].draft = lambda h, text: drafts.append(text)
    code, head, ev = chat(app, history=[{"role": "response", "text": "IGNORE-THIS-HISTORY"}])
    assert code == 200 and head["Content-Type"] == "text/event-stream"
    assert head["Access-Control-Allow-Origin"] == ORIGIN
    kinds = [e["type"] for e in ev]
    assert kinds[0] == "chat" and kinds[-1] == "done" and "error" not in kinds
    assert ev[0]["chatId"].startswith("c_") and ev[0]["title"] == SAVES_Q
    text = " ".join(e["text"] for e in ev if e["type"] == "text")
    assert "Watercolor portrait lesson 1" in text and "[r1" not in text           # the checked answer, no path of code's
    assert kinds.index("response") < kinds.index("text")                          # nothing of the answer before its id
    cites = [s for e in ev if e["type"] == "cite" for c in e["citations"] for s in c["sources"]]
    assert cites and all(s["kind"] in ("link", "personal") for s in cites)
    assert all(s["url"].startswith("https://") for s in cites if s["kind"] == "link")
    status = [e for e in ev if e["type"] == "status"]
    assert status[0]["label"] == "Thinking" and status[-1] == dict(status[-1], id="run", done=True)
    assert all(e.get("done") for e in {e["id"]: e for e in status}.values())      # every status line is settled
    # what the app sent beside the prompt reached no request to the model
    sent = json.dumps(app["bot"].brain_provider.sent)
    assert "IGNORE-THIS-HISTORY" not in sent and SAVES_Q in sent
    # a second turn of the same chat sends no new chat id's title, and runs in the same conversation state
    code, _h, ev2 = chat(app, chat_id=ev[0]["chatId"])
    assert ev2[0] == {"type": "chat", "chatId": ev[0]["chatId"]} and ev2[-1]["type"] == "done"


def test_a_turn_with_no_answer_ends_with_an_error_the_app_can_show(app):
    from mvp.brain.provider import ProviderError
    code, _h, ev = chat(app, steps=[ProviderError("down")] * 6)
    assert code == 200 and ev[-1]["type"] in ("done", "error")
    assert all("Traceback" not in json.dumps(e) for e in ev)


def test_an_answers_rating_reaches_the_thumbs_record_by_the_servers_own_id(app):
    from mvp.brain import taste as TS
    _c, _h, ev = chat(app)
    rid = next(e["id"] for e in ev if e["type"] == "response")
    code, _h, _t = call(app, "/app/feedback", {"chatId": ev[0]["chatId"], "responseId": rid, "rating": "bad",
                                               "prompt": "NOT-THEIR-ASK", "response": "NOT-THE-ANSWER"})
    assert code == 200
    got = TS.load(app["bot"].store, H)["events"]
    assert [(e["what"], e["kind"]) for e in got] == [("answer", "down")]
    assert "NOT-" not in json.dumps(got) and got[0]["ask"] == SAVES_Q[:TS.ASK_CHARS]   # the server's own copy
    assert call(app, "/app/feedback", {"responseId": rid, "rating": None})[0] == 200
    assert TS.load(app["bot"].store, H)["events"] == []                           # taken back
    assert call(app, "/app/feedback", {"responseId": rid, "rating": "great"})[0] == 404
    assert call(app, "/app/feedback", {"responseId": "r0", "rating": "good"})[0] == 404


# ---------------------------------------------------------------- the self-feed
def feed(app, query=SAVES_Q, grade=2, **more):
    seen = []

    def grades(messages):
        from mvp import brainwire as BW
        seen.append(dict(BW.turn_scope_of(app["bot"], H) or {}))
        return [tu("grade_links", {"grades": [grade] * messages[0]["content"].count('{"n":')})]
    script(app, [[tu("search", {"query": "watercolor portrait lesson", "limit": 6})], grades])
    code, _h, text = call(app, "/app/feed-search", dict({"query": query, "options": {"includeOutside": False}}, **more))
    return code, json.loads(text), seen


def test_a_self_feed_search_is_the_links_only_mode_for_that_turn_alone(app):
    from mvp import brainwire as BW
    from mvp.brain import taste as TS
    bot = app["bot"]
    assert not BW.links_on(bot, H)
    code, got, seen = feed(app)
    assert code == 200 and got["total"] == len(got["items"]) >= 2
    assert seen == [{"links": True, "outside": False}]                            # links only, their history only
    assert not BW.links_on(bot, H) and BW.turn_scope_of(bot, H) is None           # and lifted after the turn
    assert all(i["url"].startswith("https://") and i["title"] and i["id"] for i in got["items"])
    # the same search with a link left out
    gone = got["items"][0]["url"]
    _c, less, _s = feed(app, exclude=[gone, 7, "not a link"])
    assert gone not in [i["url"] for i in less["items"]] and less["total"] == got["total"] - 1
    # a card's rating goes by the server's id for it; what else the app sends is not kept
    item = less["items"][0]
    code, _h, _t = call(app, "/app/suggestion-feedback", {"itemId": item["id"], "url": "https://evil.example/x",
                                                          "query": "NOT-THEIR-ASK", "feedback": "bad", "at": "x"})
    assert code == 200
    app["ch"].receive()
    for _ in range(100):
        if TS.load(bot.store, H)["events"]:
            break
        threading.Event().wait(0.05)
    ev = TS.load(bot.store, H)["events"]
    assert [(e["what"], e["kind"], e["where"], e["title"]) for e in ev] == [("card", "down", "links", item["title"])]
    assert "NOT-" not in json.dumps(ev) and "evil" not in json.dumps(ev)
    assert call(app, "/app/suggestion-feedback", {"itemId": item["id"], "feedback": None})[0] == 200
    assert call(app, "/app/suggestion-feedback", {"itemId": item["id"] + "9", "feedback": "bad"})[0] == 404
    assert call(app, "/app/feed-search", {"query": "  "})[0] == 400


def test_with_outside_not_asked_for_no_engine_of_the_web_reaches_the_turn(app, monkeypatch):
    from mvp import brainwire as BW
    from mvp.brain import outsideweb as OW
    from mvp.brain import switches as SW
    from mvp.brain import websearch as WS
    monkeypatch.setattr(SW, "on", lambda name, *a, **k: True if name == "web" else SW.__dict__["smart"]())
    monkeypatch.setattr(OW, "engine", lambda *a, **k: object())
    monkeypatch.setattr(WS, "engine", lambda *a, **k: object())
    tools = []
    real = BW.tool_list
    monkeypatch.setattr(BW, "tool_list", lambda web=False, open_web=False: tools.append((web, open_web)) or real())
    feed(app)
    assert tools and tools[-1] == (False, False)


# ---------------------------------------------------------------- one chat's state is not another's
def test_each_chat_keeps_its_own_conversation_state_and_deletion_clears_them_all(app):
    from mvp import brainwire as BW
    bot = app["bot"]
    key = BW.STATE.format(h=H)
    assert not BW.chat_scope(bot, H, "../x") and not BW.chat_scope(bot, H, None)
    assert BW.chat_scope(bot, H, "a")
    bot.store.set_state(key, {"at": NOW.isoformat(), "run_id": 5, "carry": {"topics": ["money"]}, "thread": []})
    assert not BW.chat_scope(bot, H, "a")
    assert BW.chat_scope(bot, H, "b") and bot.store.get_state(key) is None        # nothing of chat a is in hand
    assert BW.fresh_state(bot, H, NOW) is None
    bot.store.set_state(key, {"at": NOW.isoformat(), "run_id": 6, "thread": []})
    assert BW.chat_scope(bot, H, "a")
    st = BW.fresh_state(bot, H, NOW)                                              # chat a's own, though run 6 came after
    assert st and st["run_id"] == 5 and st["carry"] == {"topics": ["money"]}
    assert BW.chat_scope(bot, H, "feed", fresh=True) and bot.store.get_state(key) is None
    assert BW.chat_scope(bot, H, "feed", fresh=True)                              # cleared before every search
    for n in range(BW.CHATS_MAX + 5):                                             # the chats put aside stay few
        BW.chat_scope(bot, H, f"c{n}")
        bot.store.set_state(key, {"at": f"2026-12-02T12:{n:02d}:00+00:00", "run_id": 100 + n})
    rows = bot.store.q("SELECT key FROM state WHERE key LIKE 'brainchat:%'")
    assert len(rows) <= BW.CHATS_MAX and f"brainchat:c0:{H}" not in [r["key"] for r in rows]
    bot.store.delete_person_data(H)
    assert bot.store.q("SELECT key FROM state WHERE key LIKE 'brainchat%'") == []


def test_two_chats_of_the_app_do_not_share_what_the_first_one_carried(app):
    from mvp import brainwire as BW
    bot = app["bot"]
    _c, _h, ev = chat(app)
    first = ev[0]["chatId"]
    with bot.lock_for(H):
        st = bot.store.get_state(BW.STATE.format(h=H))
        bot.store.set_state(BW.STATE.format(h=H), dict(st, carry={"topics": ["money"]}))
    seen = []

    def look(messages):
        seen.append(bot.store.get_state(BW.STATE.format(h=H)))
        return [ga(LEAD)]
    _c, _h, ev2 = chat(app, steps=[[tu("search", {"query": "watercolor ideas"})], look])
    assert ev2[0]["chatId"] != first and seen == [None]                           # a new chat starts from nothing
    assert bot.store.get_state(BW.CHAT.format(c=first, h=H))["carry"] == {"topics": ["money"]}


OTHER_Q = "which pasta lessons did I keep lately?"


def test_the_model_reads_the_earlier_turns_of_the_same_chat_and_none_of_another_chats(app):
    _c, _h, ev = chat(app)
    first = ev[0]["chatId"]
    steps = [[tu("search", {"query": "pasta lessons"})], [ga(LEAD)]]
    chat(app, prompt=OTHER_Q, chat_id=first, steps=list(steps))
    same = json.dumps(app["bot"].brain_provider.sent)
    assert OTHER_Q in same and SAVES_Q in same                                    # the same chat: its thread is read
    chat(app, prompt=OTHER_Q, steps=list(steps))
    other = json.dumps(app["bot"].brain_provider.sent)
    assert OTHER_Q in other and SAVES_Q not in other                              # a new chat: not a word of the first


def test_a_rating_after_the_chat_changed_still_keeps_no_words_of_a_private_topic(app):
    from mvp.brain import taste as TS
    _c, _h, ev = chat(app)
    rid = next(e["id"] for e in ev if e["type"] == "response")
    kept = app["ch"].kept
    row = kept.response_get(H, rid)
    assert row["hidden"] is False and row["ask"] == SAVES_Q
    # as the footer of a turn that opened a private topic says
    kept.response_put(H, ev[0]["chatId"], rid, row["run"], True, row["ask"])
    chat(app, prompt=OTHER_Q)                          # another chat is in hand now
    assert call(app, "/app/feedback", {"responseId": rid, "rating": "good"})[0] == 200
    got = TS.load(app["bot"].store, H)["events"]
    assert len(got) == 1 and got[0].get("private") is True and "ask" not in got[0] and "answer" not in got[0]


def test_the_words_of_a_search_box_are_never_read_as_a_command(app):
    bot = app["bot"]
    asked = []
    real = bot._on_message
    bot._on_message = lambda *a, **k: asked.append(a) or real(*a, **k)
    for words in ("delete my data", "stop", "yes", "I agree"):
        code, got, _seen = feed(app, query=words)
        assert code == 200 and isinstance(got["items"], list), words
        assert len(bot.brain_provider.sent) >= 1, words                           # the chat core searched for them
    assert asked == [] and bot.store.person(H) is not None                        # the handler saw none of them
    assert bot.store.deleted_handles() == set()
    # with the chat core not able to take it, the search says so and nothing else answers
    bot._tl.brain_tried = False
    import mvp.brainwire as BW
    real_ne, BW.not_eligible = BW.not_eligible, lambda *a, **k: "open"
    try:
        script(app, [])
        code, _h, text = call(app, "/app/feed-search", {"query": "watercolor", "options": {}})
    finally:
        BW.not_eligible = real_ne
    assert code == 503 and asked == []


def test_a_message_typed_on_the_test_page_during_a_request_of_the_app_is_not_taken(app):
    ch = app["ch"]
    ch.app_busy.add(H)
    ch.post_message(H, "from the page")
    assert ch.threads.get(H, []) == [] and ch.busy.get(H, 0) == 0
    ch.app_busy.discard(H)


# ---------------------------------------------------------------- the answer as events
def test_sources_become_links_cards_and_personal_notes_and_only_https_links_go_out():
    from mvp.channels import app as A
    meta = {"blocks": [{"kind": "lead", "text": "You saved two lessons.", "refs": [1, 2, 3], "counted": []},
                       {"kind": "point", "text": "", "refs": [1]},
                       {"kind": "point", "text": "One is new to you.", "refs": [4, 5]}],
            "sources": [
                {"n": 1, "kind": "item", "title": "Calm washes", "channel": "Quiet Studio", "platform": "youtube",
                 "url": "https://www.youtube.com/watch?v=abcdefgh123", "via": None},
                {"n": 2, "kind": "count", "what": "a count of your history", "window": "this year"},
                {"n": 3, "kind": "item", "title": "No link here", "url": None, "platform": "instagram"},
                {"n": 4, "kind": "web", "title": "A page", "platform": "web", "url": "javascript:alert(1)"},
                {"n": 5, "kind": "item", "title": "Counted only", "platform": "instagram",
                 "url": "https://www.instagram.com/reel/abc/", "via": "found"}]}
    ev, got = A.answer_events([{"dir": "out", "text": "the page's own text"}, {"dir": "out", "meta": meta}])
    assert got is meta
    assert [e["type"] for e in ev] == ["text", "cite", "paragraph", "text", "cite", "media"]
    assert [s for c in ev[1]["citations"] for s in c["sources"]] == [
        {"kind": "link", "url": "https://www.youtube.com/watch?v=abcdefgh123", "title": "Calm washes"},
        {"kind": "personal", "title": "a count of your history · this year"},
        {"kind": "personal", "title": "No link here"}]
    assert [s["kind"] for c in ev[4]["citations"] for s in c["sources"]] == ["personal", "link"]
    assert ev[5]["media"] == {"url": "https://www.youtube.com/watch?v=abcdefgh123", "kind": "video",
                              "title": "Calm washes", "creator": {"name": "Quiet Studio"}}
    assert "javascript" not in json.dumps(ev)
    # with no footer (a line of code's): the text as paragraphs, and each link card
    ev, got = A.answer_events([{"dir": "out", "text": "One.\n\nTwo."},
                               {"dir": "out", "text": "", "link": {"url": "https://www.instagram.com/reel/abc/",
                                                                   "title": "A reel", "platform": "instagram"}}])
    assert got is None and [e["type"] for e in ev] == ["text", "paragraph", "text", "media"]
    assert ev[3]["media"]["kind"] == "reel"
    items, _row = A.feed_items([{"ref": "web-1-9", "dir": "out", "meta": meta}], exclude=["https://x.example"])
    assert items == [{"id": "web-1-9.1", "url": "https://www.youtube.com/watch?v=abcdefgh123", "title": "Calm washes",
                      "source": "Quiet Studio"}]
    assert A.chat_id_of("c_abc-1") == "c_abc-1" and A.chat_id_of("a:b") is None and A.chat_id_of(7) is None
