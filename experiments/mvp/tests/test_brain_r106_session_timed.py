"""mvp106 (A-057): a session the app timed says the time it measured, not the flat figure a kind; each page load
counts from nothing, and the loads of one session add up. Everything here is made up."""
import json

from mvp.tests.test_mvp import env  # noqa: F401
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: F401
from mvp.tests.test_slice2 import H  # noqa: F401
from mvp.tests.test_brain_r78_live import MIN, SES, live, page, put  # noqa: F401


def timed(run, *secs, start="2030-03-02T09:00:00Z", **more):
    items = [{"id": f"i{k}", "url": f"https://example.com/a{k}", "title": f"Thing {k}",
              "seenAt": "2030-03-02T09:00:05Z", "seconds": s} for k, s in enumerate(secs) if s is not None]
    return dict({"id": "s1", "startedAt": start, "items": items}, **({"run": run} if run else {}), **more)


def test_a_timed_session_says_the_time_measured_and_not_an_estimate(live):
    code, got = put(live, timed("r1", 90, 30, duration={"minutes": 999, "estimated": True}))
    d = got["session"]["duration"]
    assert code == 200 and d == {"minutes": 2.0, "estimated": False, "basis": SES().MEASURED_BASIS}
    assert "figures" not in d and "in front" in d["basis"]
    assert page(live)[0]["duration"] == d
    # which page load measured it is this server's note: never served
    assert "run" not in got["session"] and all("by" not in i for i in got["session"]["items"])


def test_a_session_with_an_item_that_was_not_timed_keeps_the_flat_figure(live):
    b = timed("r1", 90, 30)
    del b["items"][1]["seconds"]
    d = put(live, b)[1]["session"]["duration"]
    assert d["estimated"] is True and d["minutes"] == 8 and "flat figure" in d["basis"]


def test_the_same_page_load_sent_again_counts_once_and_a_reload_adds(live):
    put(live, timed("r1", 30, 10))
    assert put(live, timed("r1", 45, 10))[1]["session"]["duration"]["minutes"] == round(55 / 60, 1)
    # the page is loaded again: it counts from nothing, under a later start
    got = put(live, timed("r2", 20, None, 15, start="2030-03-02T09:05:00Z"))[1]["session"]
    secs = {i["id"]: i["seconds"] for i in got["items"]}
    assert secs == {"i0": 65, "i1": 10, "i2": 15} and got["startedAt"] == "2030-03-02T09:00:00Z"
    assert got["duration"] == {"minutes": 1.5, "estimated": False, "basis": SES().MEASURED_BASIS}
    # the first tab, still open, sends its longer count: only its own part grows
    got = put(live, timed("r1", 50, 10))[1]["session"]
    assert {i["id"]: i["seconds"] for i in got["items"]} == {"i0": 70, "i1": 10, "i2": 15}


def test_a_record_without_a_page_load_never_adds_twice(live):
    put(live, timed(None, 30))
    got = put(live, timed(None, 20, start="2030-03-02T09:05:00Z"))[1]["session"]
    assert got["items"][0]["seconds"] == 30                                   # as before A-057: the longer count
    assert put(live, timed("no good!", 40))[1]["session"]["items"][0]["seconds"] == 40


def test_page_loads_beyond_the_most_kept_fold_into_the_smallest(live):
    for k in range(SES().RUNS_MOST + 3):
        got = put(live, timed(f"r{k}", 10))[1]["session"]
    assert got["items"][0]["seconds"] == 10 * SES().RUNS_MOST
    row = json.loads(live["store"].app_session(H, "s1")["record"])
    assert len(row["items"][0]["by"]) == SES().RUNS_MOST
