"""mvp92 (app-branch H-B4): a digest of a session the app measured, once it has ended. Its links that are items of
the person's library are the rows; a link from outside is only counted. The same model form and the same check."""
import json
import os
import sys
import time

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r77_digest import SD, digests, get, model, post, wait_for  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

SID = "scroll_m1"


@pytest.fixture()
def measured(digests, monkeypatch):
    """A scroll the app measured: three things of the made-up library and one link from outside it. Not ended."""
    monkeypatch.setenv("MVP_SESSIONS_LIVE", "1")
    monkeypatch.setenv("MVP_DIGESTS_MEASURED", "1")
    d = digests
    bot = d["bot"]
    view = bot.view(d["person"]["library"])
    row = next(r for r in d["rows"] if r["id"] == d["sid"])
    ids = [e[0] for e in row["events"] if e[0] is not None][:3]
    items = [{"id": f"a{k}", "url": view.items[i].url, "title": "as the app had it"} for k, i in enumerate(ids)]
    items.append({"id": "a9", "url": "https://example.invalid/outside", "title": "From outside"})
    rec = {"id": SID, "startedAt": "2026-11-20T19:00:00Z", "items": items}
    bot.store.app_session_put(H, SID, rec["startedAt"], json.dumps(rec))
    return dict(d, ids=ids, view=view)


def end(d):
    assert d["bot"].store.app_session_end_one(H, SID, time.time())


def test_a_running_session_has_no_digest_yet_and_an_ended_one_is_shown_its_library_rows_only(measured):
    d = measured
    prov = model(d, {"title": "x", "overview": [], "stood_out": [], "so_what": []})
    code, body = post(d, SID)
    assert code == 409 and "still going" in body["error"] and not prov.sent
    end(d)
    _row, _turn, envl = SD().build(d["bot"], d["person"], SID, d["bot"].clock())
    sheet = envl["sheet"]
    assert [x["item_id"] for x in sheet["items"]] == d["ids"]
    assert all("when" not in x for x in sheet["items"])
    assert sheet["not_shown"]["outside_the_library"] == 1
    assert "as the app had it" not in json.dumps(sheet) and "example.invalid" not in json.dumps(sheet)
    assert len(envl["meta"]["notes"]) == 2


def test_its_digest_is_written_checked_kept_flagged_and_goes_with_the_session(measured):
    d = measured
    end(d)
    _row, _turn, envl = SD().build(d["bot"], d["person"], SID, d["bot"].clock())
    first = envl["sheet"]["items"][0]
    good = f"You opened \"{first['title']}\"[r1.items[0]]."
    model(d, {"title": "A short scroll", "overview": [good, "You watched 99 videos."], "stood_out": [], "so_what": []})
    assert post(d, SID)[0] == 202
    dg = wait_for(lambda: get(d, SID)[0] == 200 and get(d, SID)[1])
    assert [s["id"] for s in dg["sections"]] == ["overview"] and "99" not in json.dumps(dg)
    assert first["title"] in json.dumps(dg)
    assert post(d, SID)[1]["status"] == "kept"                           # asked again: the kept one, free
    code, _h, raw = call(d, "/app/history/sessions?limit=50")
    mine = next(s for s in json.loads(raw)["sessions"] if s["id"] == SID)
    assert mine["digest"] == "kept"
    path = SD()._path(d["person"]["library"], SID)
    assert os.path.exists(path)
    assert req(d, "DELETE", f"/app/history/sessions/{SID}")[0] == 200
    assert not os.path.exists(path) and get(d, SID)[0] == 404


def test_a_session_with_nothing_of_the_library_is_refused_before_any_request(measured):
    d = measured
    bot = d["bot"]
    rec = {"id": "scroll_m2", "startedAt": "2026-11-20T21:00:00Z",
           "items": [{"id": "b1", "url": "https://example.invalid/x", "title": "Outside"}]}
    bot.store.app_session_put(H, "scroll_m2", rec["startedAt"], json.dumps(rec))
    bot.store.app_session_end_one(H, "scroll_m2", time.time())
    prov = model(d, {"title": "x", "overview": [], "stood_out": [], "so_what": []})
    code, body = post(d, "scroll_m2")
    assert code == 409 and not prov.sent
    assert post(d, "nope")[0] == 404


def test_with_its_switch_off_a_measured_session_is_refused_as_before(measured, monkeypatch):
    d = measured
    end(d)
    monkeypatch.delenv("MVP_DIGESTS_MEASURED")
    prov = model(d, {"title": "x", "overview": [], "stood_out": [], "so_what": []})
    code, body = post(d, SID)
    assert code == 409 and "from your import" in body["error"] and not prov.sent
