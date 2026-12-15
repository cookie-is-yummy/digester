"""mvp108 (A-060): the app ends a session that went still, at the moment it went still; the idle minutes it had
already sent are taken back; what is watched afterwards is a new session of the same scroll. Made up throughout."""
import json

from mvp.tests.test_mvp import env  # noqa: F401
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: F401
from mvp.tests.test_slice2 import H  # noqa: F401
from mvp.tests.test_brain_r75_events import change  # noqa: F401
from mvp.tests.test_brain_r78_live import MIN, SES, live, page, put  # noqa: F401
from mvp.tests.test_brain_r106_session_timed import timed


def test_an_ending_record_ends_the_session_where_it_went_still(live):
    put(live, timed("r1", 60))
    live["clock"][0] += 6 * MIN
    put(live, timed("r1", 400))                                  # the heartbeat sent idle minutes as they grew
    code, got = put(live, timed("r1", 70, ended=True, endedAt="2030-03-02T09:01:10Z"))
    s = got["session"]
    assert code == 200 and s["status"] == "ended" and s["endedAt"] == "2030-03-02T09:01:10Z"
    assert s["items"][0]["seconds"] == 70 and s["duration"]["minutes"] == 1.2 and s["duration"]["estimated"] is False
    assert "ended" not in s and page(live)[0]["status"] == "ended"
    # ended: it stays as it is
    assert put(live, timed("r1", 70, 30))[0] == 409


def test_only_this_page_loads_idle_minutes_are_taken_back(live):
    put(live, timed("r1", 100))
    put(live, timed("r2", 400, start="2030-03-02T09:05:00Z"))
    got = put(live, timed("r2", 50, start="2030-03-02T09:05:00Z", ended=True, endedAt="2030-03-02T09:06:00Z"))[1]
    assert got["session"]["items"][0]["seconds"] == 150


def test_the_end_is_never_before_the_start_nor_after_now(live):
    s = put(live, timed("r1", 30, ended=True, endedAt="2020-01-01T00:00:00Z"))[1]["session"]
    assert s["endedAt"] == "2030-03-02T09:00:00Z"
    b = dict(timed("r1", 30, ended=True, endedAt="2040-01-01T00:00:00Z"), id="s2")
    s = put(live, b)[1]["session"]
    assert s["endedAt"] == SES()._iso(live["clock"][0])
    b = dict(timed("r1", 30, ended=True, endedAt="not a time"), id="s3")
    assert put(live, b)[1]["session"]["status"] == "ended"       # no time of its own: it ended now


def test_ended_must_be_true_and_a_plain_record_never_ends_one(live):
    s = put(live, timed("r1", 30, ended="yes", endedAt="2030-03-02T09:00:20Z"))[1]["session"]
    assert s["status"] == "running" and "endedAt" not in s


def test_what_is_watched_after_is_a_new_session_of_the_same_scroll(live):
    put(live, timed("r1", 60, ended=True, endedAt="2030-03-02T09:01:00Z"))
    b = dict(timed("r1", 20, start="2030-03-02T09:30:00Z"), id="s1_p2")
    code, got = put(live, b)
    assert code == 200 and got["session"]["status"] == "running" and got["session"]["id"] == "s1_p2"
    ids = {s["id"]: s["status"] for s in page(live)}
    assert ids == {"s1": "ended", "s1_p2": "running"}


def test_a_later_part_reads_the_searches_of_its_scroll(live):
    S, kept = SES(), live["ch"].kept
    assert change(live, type="chat.create", chat={"id": "s1", "title": "Scroll", "kind": "scroll"})[0] == 200
    assert change(live, type="chat.create", chat={"id": "c9", "title": "A chat"})[0] == 200
    key = kept.search_open(H, "s1", "q1", "pasta", "2030-03-02T09:00:00.000Z")
    row = {"id": "q1", "query": "pasta", "options": {}, "at": "2030-03-02T09:00:00.000Z", "total": 1, "more": False,
           "items": [{"id": "k1", "url": "https://example.com/a0", "title": "The server's title", "source": "Chan"}],
           "server": {"srcs": {"k1": {"kind": "lib", "item_id": "it_made_up"}}}}
    assert kept.search_close(H, key, row) is True
    put(live, timed("r1", 60, ended=True, endedAt="2030-03-02T09:01:00Z"))
    got = put(live, dict(timed("r1", 20, start="2030-03-02T09:30:00Z"), id="s1_p2"))[1]["session"]
    assert got["items"][0]["title"] == "The server's title" and got["items"][0]["source"] == "Chan"
    assert json.loads(live["store"].app_session_state(H, "s1_p2")["known"]) == {"i0": "it_made_up"}
    assert S.scroll_of(kept, H, "s1_p2") == "s1" and S.scroll_of(kept, H, "s1_p12") == "s1"
    # not a part of a scroll of theirs: the id stands as it is
    assert S.scroll_of(kept, H, "other_p2") == "other_p2" and S.scroll_of(kept, H, "s1_p1") == "s1_p1"
    assert S.scroll_of(kept, H, "c9_p2") == "c9_p2" and S.scroll_of(None, H, "s1_p2") == "s1_p2"
    assert S.IDLE_MINUTES == 5


def test_without_the_ending_word_the_backends_own_gap_still_ends_it(live):
    put(live, timed("r1", 60))
    live["clock"][0] += 31 * MIN
    assert page(live)[0]["status"] == "ended"
