"""mvp88 (app-branch H-B7): a scroll the app measured is listed once when the export that holds the same views
comes in. The estimated session stays built; it is only left out of the list. Everything here is made up."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r78_live import SES, live, page, put  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


def estimated(d, least=2):
    """An estimated session with at least `least` items of the person's own -> (row, their links)."""
    bot = d["bot"]
    person = bot.store.person(H)
    SES().build(person["library"])
    rows = SES().load(person["library"])[0]
    view = bot.view(person["library"])
    for r in rows:
        own = list(dict.fromkeys(e[0] for e in r["events"] if e[0] is not None and view.items[e[0]].url))
        if len(own) >= least:
            return r, [view.items[i].url for i in own]
    raise AssertionError("the made-up library has no session of that size")


def measured(ident, start, links):
    return {"id": ident, "startedAt": start,
            "items": [{"id": f"i{k}", "url": u, "title": f"T{k}"} for k, u in enumerate(links)]}


def test_an_estimated_session_the_app_measured_is_listed_once_and_stays_built(live):
    row, links = estimated(live)
    before = [s["id"] for s in page(live)]
    assert row["id"] in before
    assert put(live, measured("s_app", row["startedAt"], links))[0] == 200
    got = page(live)
    assert row["id"] not in [s["id"] for s in got]                       # left out: the measured one stands for it
    assert [s["source"] for s in got if s["id"] == "s_app"] == ["app"]
    assert [i for i in before if i != row["id"]][:10] == [s["id"] for s in got if s["id"] != "s_app"][:10]
    person = live["bot"].store.person(H)
    assert row["id"] in [r["id"] for r in SES().load(person["library"])[0]]      # nothing was deleted
    # the measured session removed: the estimated one is listed again
    assert call(live, "/app/history/sessions/s_app", method="DELETE")[0] == 200
    assert row["id"] in [s["id"] for s in page(live)]


def test_a_measured_session_at_another_time_or_with_other_links_folds_nothing(live):
    row, links = estimated(live)
    assert put(live, measured("s_far", "2031-01-01T09:00:00Z", links))[0] == 200           # the same links, a year on
    assert put(live, measured("s_other", row["startedAt"], ["https://example.com/made-up-a",
                                                            "https://example.com/made-up-b"]))[0] == 200
    got = [s["id"] for s in page(live)]
    assert row["id"] in got and "s_other" in got
    # fewer than half of its items: watched mostly elsewhere, so both stay
    if len(links) >= 3:
        assert put(live, measured("s_few", row["startedAt"], links[:1]))[0] == 200
        assert row["id"] in [s["id"] for s in page(live)]
