"""mvp104 (A-043): a running session only grows. The app measures in the page, so a reload or a second tab sends a
record that starts again; what this server kept before must stay. A made-up library."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app  # noqa: E402,F401
from mvp.tests.test_brain_r78_live import MIN, live, put  # noqa: E402,F401


def item(k, at, secs):
    return {"id": f"i{k}", "url": f"https://example.com/{k}", "title": f"T{k}", "seenAt": at, "seconds": secs}


def rec(start, items, minutes):
    return {"id": "s1", "startedAt": start, "items": items, "duration": {"minutes": minutes}, "source": "app"}


def test_a_record_that_starts_again_adds_to_the_running_session(live):
    first = rec("2030-03-02T09:00:00Z", [item(0, "2030-03-02T09:00:05Z", 40), item(1, "2030-03-02T09:01:00Z", 30)], 2)
    assert put(live, first)[0] == 200
    # the page was loaded again: a later start, one item seen before (for less time) and one new
    again = rec("2030-03-02T09:03:00Z", [item(1, "2030-03-02T09:03:01Z", 5), item(2, "2030-03-02T09:03:10Z", 20)], 1)
    code, got = put(live, again)
    s = got["session"]
    assert code == 200 and s["startedAt"] == "2030-03-02T09:00:00Z"
    assert [i["id"] for i in s["items"]] == ["i0", "i1", "i2"]
    one = s["items"][1]
    assert one["seconds"] == 30 and one["seenAt"] == "2030-03-02T09:01:00Z"


def test_the_same_record_again_changes_nothing_and_an_ended_session_still_refuses(live):
    first = rec("2030-03-02T09:00:00Z", [item(0, "2030-03-02T09:00:05Z", 40)], 1)
    assert put(live, first)[0] == 200
    code, got = put(live, first)
    assert code == 200 and len(got["session"]["items"]) == 1 and got["session"]["items"][0]["seconds"] == 40
    live["clock"][0] += 31 * MIN
    again = rec("2030-03-02T09:40:00Z", [item(3, "2030-03-02T09:40:01Z", 9)], 1)
    assert put(live, again)[0] == 409
