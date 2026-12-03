"""mvp77 (plan B3; A-042, Proposed): a digest of one session, written when the person asks for it. A made-up
library and a fake model: no request leaves the tests."""
import json
import os
import sys
import time

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r64_notes import chg  # noqa: E402
from mvp.tests.test_brain_r75_events import Listen  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402

OVERVIEW = ("This sitting ran about 5[r1.session.minutes] minutes over 4[r1.session.items] videos on gaming, "
            "cooking and drawing.")
STOOD = "You opened \"Digital drawing hands #80\"[r1.items[2]] from Pixel Pencil[r1.items[2].channel]."
SO = "\"Weeknight cooking pasta #60\"[r1.items[1]] is one part of a series, so its next part is a place to pick up."
GOOD = {"title": "Games, pasta and drawing", "overview": [OVERVIEW], "stood_out": [STOOD], "so_what": [SO]}


def P():
    from mvp.brain import provider
    return provider


def SD():
    from mvp import sessiondigest
    return sessiondigest


def model(app, *forms):
    """The digest's fake model: one form a request. -> the provider (its `sent` holds what it was shown)."""
    prov = P().FakeProvider([[P().tool_use("write_digest", f)] if isinstance(f, dict) else f for f in forms])
    app["bot"].brain_digest = prov
    return prov


@pytest.fixture()
def digests(app, monkeypatch):
    """The switch on, the sessions of the made-up library built, and its four-video sitting in hand."""
    from mvp import sessions as SES
    monkeypatch.setenv("MVP_DIGESTS", "1")
    person = app["bot"].store.person(H)
    SES.build(person["library"], person.get("timezone") or "UTC")
    import shutil
    shutil.rmtree(SD().folder(person["library"]), ignore_errors=True)   # the library is shared by the tests
    rows, _meta = SES.load(person["library"])
    big = max(rows, key=lambda r: len(r["events"]))
    assert len(big["events"]) == 4
    other = next(r for r in rows if r["id"] != big["id"])
    return dict(app, person=person, sid=big["id"], other=other["id"], rows=rows)


def wait_for(fn, seconds=10):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        got = fn()
        if got:
            return got
        time.sleep(0.02)
    return fn()


def get(d, sid=None):
    code, _h, raw = call(d, f"/app/history/sessions/{sid or d['sid']}/digest")
    return code, json.loads(raw)


def post(d, sid=None):
    code, _h, raw = call(d, f"/app/history/sessions/{sid or d['sid']}/digest", {})
    return code, json.loads(raw)


def view(d):
    return json.loads(call(d, "/app/history/digests")[2])


def test_nothing_is_written_or_asked_while_the_switch_is_off(app):
    from mvp import sessions as SES
    person = app["bot"].store.person(H)
    SES.build(person["library"], person.get("timezone") or "UTC")
    sid = SES.load(person["library"])[0][0]["id"]
    prov = model(app, GOOD)
    assert call(app, f"/app/history/sessions/{sid}/digest", {})[0] == 404
    assert call(app, f"/app/history/sessions/{sid}/digest")[0] == 404
    assert prov.sent == [] and "digests" not in json.loads(call(app, "/app/status")[2])["serves"]


def test_a_digest_is_written_on_request_checked_kept_and_told_on_the_stream(digests):
    d = digests
    prov = model(d, GOOD)
    assert get(d)[0] == 404 and prov.sent == []                       # reading never writes one
    ear = Listen(d, "/app/history/events")
    code, body = post(d)
    assert code == 202 and body["status"] == "writing"
    got = wait_for(lambda: [e for e in ear.got if e.get("type") == "digest"])
    ear.close()
    assert got and got[0]["digest"]["sessionId"] == d["sid"]
    code, dg = get(d)
    assert code == 200 and dg == got[0]["digest"]
    assert dg["title"] == "Games, pasta and drawing" and dg["processorVersion"] == SD().version()
    assert [s["heading"] for s in dg["sections"]] == ["What it was about", "What stood out", "So what"]
    paras = ["".join(i["text"] for i in p["inlines"]) for s in dg["sections"] for p in s["paragraphs"]]
    assert paras == ["This sitting ran about 5 minutes over 4 videos on gaming, cooking and drawing.",
                     'You opened "Digital drawing hands #80" from Pixel Pencil.',
                     '"Weeknight cooking pasta #60" is one part of a series, so its next part is a place to pick up.']
    # a named item is a citation of that item, by the id the session's own record gives it
    page = json.loads(call(d, "/app/history/sessions?limit=50")[2])
    ids = {i["id"]: i["title"] for s in page["sessions"] if s["id"] == d["sid"] for i in s["items"]}
    cites = [i for s in dg["sections"] for p in s["paragraphs"] for i in p["inlines"] if i["type"] == "cite"]
    assert {c["text"] for c in cites} >= {'"Digital drawing hands #80"', '"Weeknight cooking pasta #60"'}
    assert all(c["ref"]["kind"] == "item" and c["ref"]["itemId"] in ids for c in cites)
    assert ids[cites[0]["ref"]["itemId"]] == "Digital drawing hands #80"
    # what the model was shown: one request, the session's rows, and none of code's side list
    assert len(prov.sent) == 1
    shown = json.dumps(prov.sent[0][2])
    assert "Gaming clutch moment #36" in shown and "_rows" not in shown and "_app_id" not in shown
    # asked again: the kept one, free
    code, body = post(d)
    assert code == 200 and body["digest"] == dg and len(prov.sent) == 1
    assert view(d)["quota"]["used"] == 1 and view(d)["writing"] == []


def test_a_sentence_that_fails_the_check_is_dropped_and_a_digest_with_nothing_left_is_not_kept(digests):
    d = digests
    bad = dict(GOOD, title="99 videos of Secret Topic",
               stood_out=["You watched 99 videos about Secret Topic.", STOOD],
               so_what=["See https://example.com/more for the rest."])
    model(d, bad)
    assert post(d)[0] == 202
    dg = wait_for(lambda: get(d)[0] == 200 and get(d)[1])
    words = json.dumps(dg)
    assert "Secret Topic" not in words and "99" not in words and "example.com" not in words
    assert [s["id"] for s in dg["sections"]] == ["overview", "stood_out"]
    assert dg["title"] == "Saturday 17 October"                       # code's own title: the model's did not pass
    # nothing passes: nothing kept, said in words, and the attempt still counts
    model(d, {"title": "x", "overview": ["You watched 99 videos."], "stood_out": [], "so_what": []})
    ear = Listen(d, "/app/history/events")
    assert post(d, d["other"])[0] == 202
    got = wait_for(lambda: [e for e in ear.got if e.get("type") == "digest.failed"])
    ear.close()
    assert got and got[0]["sessionId"] == d["other"] and "did not pass the check" in got[0]["error"]
    assert get(d, d["other"])[0] == 404 and view(d)["quota"]["used"] == 2
    assert d["other"] in view(d)["failed"]


def test_the_quota_counts_attempts_by_the_persons_day_and_is_said_in_words(digests, monkeypatch):
    d = digests
    monkeypatch.setenv("MVP_DIGESTS_A_DAY", "1")
    prov = model(d, GOOD, GOOD)
    assert post(d)[0] == 202 and wait_for(lambda: get(d)[0] == 200)
    code, body = post(d, d["other"])
    assert code == 429 and "today's 1 digests" in body["error"] and body["quota"]["left"] == 0
    assert len(prov.sent) == 1
    for _ in range(3):                                               # reading costs nothing
        assert get(d)[0] == 200
    assert view(d)["quota"] == dict(view(d)["quota"], limit=1, used=1, left=0)


def test_only_an_imported_session_that_exists_can_have_one(digests):
    d = digests
    prov = model(d, GOOD)
    assert post(d, "imp_000000000000")[0] == 404
    code, body = post(d, "s_app1")
    assert code == 409 and "from your import" in body["error"]
    assert prov.sent == [] and view(d)["quota"]["used"] == 0


def test_a_friends_post_and_a_private_item_are_counts_only(digests):
    from mvp.brain import tools as TL
    d = digests
    bot, person = d["bot"], d["person"]
    row, meta, after = SD().find(person, d["sid"])
    row = dict(row, events=row["events"] + [[None, 200, "share_friend", "instagram", "reel"]])
    turn = TL.Turn(bot, person, bot.clock(), message="")
    hidden = row["events"][0][0]
    real = turn.lib.is_visible
    turn.lib.is_visible = lambda i: i != hidden and real(i)
    env = SD().session_result(turn, row, meta, after)
    sent = SD().user_text(env)
    assert env["sheet"]["not_shown"] == {"private": 1, "friends_posts": 1, "beyond_the_cap": 0}
    assert len(env["sheet"]["items"]) == 3 and env["sheet"]["session"]["items"] == 3
    assert "Gaming clutch moment #36" not in sent and hidden not in sent and "_rows" not in sent
    assert len(env["_rows"]) == 3


def test_a_digest_stands_for_the_session_as_it_was_and_a_barred_word_drops_its_sentence(digests):
    d = digests
    d["ch"].kept.context.change(H, chg({"type": "never.add", "entry": {"id": "nvm_1", "text": "pasta"}}))
    model(d, GOOD)
    assert post(d)[0] == 202
    dg = wait_for(lambda: get(d)[0] == 200 and get(d)[1])
    assert "pasta" not in json.dumps(dg).lower() and [s["id"] for s in dg["sections"]] == ["overview", "stood_out"]
    # the session's events change (a rebuild found one more): the kept digest is no longer this session's
    lib = d["person"]["library"]
    path = os.path.join(SD().folder(lib), d["sid"] + ".json")
    rec = json.load(open(path))
    rec["fingerprint"] = "0" * 16
    json.dump(rec, open(path, "w"))
    assert get(d)[0] == 404
