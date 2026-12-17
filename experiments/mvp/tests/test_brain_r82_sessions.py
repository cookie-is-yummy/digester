"""mvp82 (A-043 and A-046, the founder's answers of 3 Dec): a video seen twice is one item marked as replayed; the
app may end a session itself; a session the app scrolled counts its minutes by the flat figure a kind."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r75_events import Listen  # noqa: E402
from mvp.tests.test_brain_r78_live import MIN, SES, T0, live, page, put  # noqa: E402,F401
from mvp.tests.test_brain_r77_digest import wait_for  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402


def item(k, url, **more):
    return dict({"id": f"i{k}", "url": url, "title": f"T{k}", "seenAt": "2030-03-02T09:00:05Z", "seconds": 30}, **more)


def session(*items, ident="s1"):
    return {"id": ident, "startedAt": "2030-03-02T09:00:00Z", "items": list(items)}


def test_a_video_seen_twice_is_one_item_marked_as_replayed(live):
    v = "https://www.youtube.com/watch?v=aaaaaaaaaaa"
    code, got = put(live, session(item(0, v, progress=0.2), item(1, "https://example.com/a"),
                                  item(2, v + "/", progress=0.9), item(3, v)))
    items = got["session"]["items"]
    assert code == 200 and [i["id"] for i in items] == ["i0", "i1"]
    assert items[0]["replays"] == 2 and items[0]["seconds"] == 90 and items[0]["progress"] == 0.9
    assert "replays" not in items[1]
    # sent again as it grows, with the same repeats: the same folded items, so it is not a change
    live["clock"][0] = T0 + 25 * MIN
    put(live, session(item(0, v, progress=0.2), item(1, "https://example.com/a"), item(2, v + "/", progress=0.9),
                      item(3, v)))
    live["clock"][0] = T0 + 31 * MIN
    assert page(live)[0]["status"] == "ended"


def test_the_minutes_of_a_scrolled_session_are_the_flat_figure_a_kind_and_say_so(live):
    # a session whose items were not timed (A-057: one the app timed says its own minutes, test_brain_r106)
    b = session(
        item(0, "https://www.youtube.com/watch?v=aaaaaaaaaaa"), item(1, "https://www.youtube.com/shorts/bbbbbbbbbbb"),
        item(2, "https://www.instagram.com/reel/Cxyz/"), item(3, "https://www.instagram.com/p/Cabc/"),
        item(4, "https://example.com/read"), item(5, "https://www.youtube.com/watch?v=aaaaaaaaaaa"))
    for i in b["items"]:
        del i["seconds"]
    code, got = put(live, dict(b, duration={"minutes": 999, "estimated": False}))
    d = got["session"]["duration"]
    # video 7 twice (a replay counts again), two reels of 0.4, a post of 0.15, an article of 4
    assert code == 200 and d["minutes"] == round(7 * 2 + 0.4 * 2 + 0.15 + 4, 1) and d["estimated"] is True
    assert d["figures"] == {"video": 7, "reel": 0.4, "post": 0.15, "article": 4}
    assert "flat figure" in d["basis"] and "video 7 min" in d["basis"]
    assert page(live)[0]["duration"] == d


def test_the_app_can_end_a_session_itself_once_and_the_stream_says_so(live):
    put(live, session(item(0, "https://example.com/a")))
    ear = Listen(live, "/app/history/events")
    live["clock"][0] = T0 + 3 * MIN
    code, _h, raw = call(live, "/app/history/sessions/s1/end", {})
    got = json.loads(raw)["session"]
    assert code == 200 and got["status"] == "ended" and got["endedAt"] == SES()._iso(T0 + 3 * MIN)
    told = wait_for(lambda: [e for e in ear.got if e.get("type") == "session.ended"])
    assert told and told[0]["id"] == "s1"
    live["clock"][0] = T0 + 9 * MIN
    code, _h, raw = call(live, "/app/history/sessions/s1/end", {})          # again: nothing moves
    assert code == 200 and json.loads(raw)["session"]["endedAt"] == SES()._iso(T0 + 3 * MIN)
    ear.close()
    assert len([e for e in ear.got if e.get("type") == "session.ended"]) == 1
    assert put(live, session(item(0, "https://example.com/a"), item(1, "https://example.com/b")))[0] == 409
    assert SES().end_due(live["store"]) == []                                # the gap never ends it a second time


def test_only_a_session_the_app_sent_can_be_ended_and_only_with_the_switch(live, monkeypatch):
    assert call(live, "/app/history/sessions/nope/end", {})[0] == 404
    assert call(live, "/app/history/sessions/imp_000000000000/end", {})[0] == 404
    put(live, session(item(0, "https://example.com/a")))
    monkeypatch.delenv("MVP_SESSIONS_LIVE")
    assert call(live, "/app/history/sessions/s1/end", {})[0] == 405
