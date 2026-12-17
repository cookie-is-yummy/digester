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

OVERVIEW = ("This sitting ran about 5[r1.session.estimated_minutes] minutes over 4[r1.session.items] videos on gaming, "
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
    # nothing passes: nothing kept, said in words, and the attempt is given back (it failed on our side)
    model(d, {"title": "x", "overview": ["You watched 99 videos."], "stood_out": [], "so_what": []})
    ear = Listen(d, "/app/history/events")
    assert post(d, d["other"])[0] == 202
    got = wait_for(lambda: [e for e in ear.got if e.get("type") == "digest.failed"])
    ear.close()
    assert got and got[0]["sessionId"] == d["other"] and "did not pass the check" in got[0]["error"]
    assert get(d, d["other"])[0] == 404 and view(d)["quota"]["used"] == 1
    assert d["other"] in view(d)["failed"]
    # what failed is in the store, so it is still said after a restart; asking again clears it
    d["bot"].channel.__dict__.pop("app_digest_failed", None)
    assert d["other"] in view(d)["failed"] and SD().failed(d["bot"].store, d["person"], d["bot"].clock())
    SD()._count(d["bot"].store, d["person"], d["bot"].clock(), d["other"])
    assert d["other"] not in view(d)["failed"]


def test_failures_on_our_side_have_a_ceiling_of_their_own(digests, monkeypatch):
    d = digests
    monkeypatch.setenv("MVP_DIGESTS_A_DAY", "1")
    nothing = {"title": "x", "overview": ["You watched 99 videos."], "stood_out": [], "so_what": []}
    prov = model(d, nothing, nothing, nothing)
    for k in range(2):                                   # twice the quota: each given back, each counted as a fail
        assert post(d)[0] == 202
        assert wait_for(lambda k=k: SD()._state(d["bot"].store, d["person"], d["bot"].clock())["fails"] == k + 1)
        assert view(d)["quota"]["used"] == 0
    code, body = post(d)
    assert code == 429 and "several times today" in body["error"] and len(prov.sent) == 2


def test_each_session_says_whether_it_has_a_digest(digests):
    d = digests
    def flags():
        page = json.loads(call(d, "/app/history/sessions?limit=50")[2])
        return {s["id"]: s.get("digest") for s in page["sessions"]}
    assert set(flags().values()) == {"none"}
    model(d, GOOD)
    assert post(d)[0] == 202 and wait_for(lambda: get(d)[0] == 200)
    got = flags()
    assert got[d["sid"]] == "kept" and got[d["other"]] == "none"


def test_the_model_is_not_shown_the_sittings_minutes_and_is_told_not_to_say_them(digests):
    d = digests
    prov = model(d, GOOD)
    assert post(d)[0] == 202 and wait_for(lambda: get(d)[0] == 200)
    system, _tools, messages = prov.sent[0]
    assert "estimated_minutes" not in json.dumps(messages) and "estimated_minutes" not in system
    assert "how long the sitting lasted" in system and SD().PROMPT == "session_digest_v2"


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


def test_only_a_session_that_exists_can_have_one(digests):
    d = digests
    prov = model(d, GOOD)
    assert post(d, "imp_000000000000")[0] == 404
    code, body = post(d, "s_app1")
    assert code == 409 and "from your import" in body["error"]     # measured ones: off unless their switch is on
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
    assert sorted(env["_rows"]) == sorted(x["item_id"] for x in env["sheet"]["items"])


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


def test_a_sentence_with_no_marker_is_dropped_however_harmless_it_reads(digests):
    d = digests
    model(d, dict(GOOD, stood_out=["You were clearly winding down after a long day."], so_what=[]))
    assert post(d)[0] == 202
    dg = wait_for(lambda: get(d)[0] == 200 and get(d)[1])
    assert [s["id"] for s in dg["sections"]] == ["overview"] and "winding down" not in json.dumps(dg)


def long_row(d, n):
    """A made-up sitting of `n` different items the person may see, two minutes apart."""
    from mvp.brain import tools as TL
    bot, person = d["bot"], d["person"]
    turn = TL.Turn(bot, person, bot.clock(), message="")
    ids = [i for r in d["rows"] for (i, *_rest) in r["events"] if i and turn.lib.is_visible(i)]
    ids = list(dict.fromkeys(ids))[:n]
    assert len(ids) == n
    row, meta, _after = SD().find(person, d["sid"])
    events = [[i, 120 * k, "watch", turn.lib.view.items[i].platform, "video"] for k, i in enumerate(ids)]
    return turn, dict(row, events=events), meta


def test_a_long_sitting_is_capped_and_its_counts_and_citations_are_of_the_rows_sent(digests):
    d = digests
    turn, row, meta = long_row(d, 75)
    env = SD().session_result(turn, row, meta, None)
    sheet = env["sheet"]
    n = len(sheet["items"])
    assert 40 < n <= SD().ITEMS_MOST and sheet["session"]["items"] == n       # by the row cap or the size cap
    assert sheet["not_shown"]["beyond_the_cap"] == 75 - n and len(env["_rows"]) == n
    assert sum(p["items"] for p in sheet["platforms"]) == n and not env["meta"].get("truncated")
    assert len(SD().user_text(env)) < 40000
    for c in sheet["channels"]:
        assert c["items"] == sum(1 for x in sheet["items"] if x["channel"] == c["name"]) >= 2
    # a citation of row 40 is the app's id of that very event; the forms the prompt teaches all pass the check
    it, ch = sheet["items"][40], sheet["channels"][0]
    k = next(i for i, e in enumerate(row["events"]) if e[0] == it["item_id"])
    day = __import__("datetime").datetime.strptime(it["when"][:10], "%Y-%m-%d")
    said = f"{day.day} {day.strftime('%B %Y')}"
    form = {"title": "A long one", "so_what": [],
            "overview": [f"On {said}[r1.items[40].when] you opened \"{it['title']}\"[r1.items[40]].",
                         f"{ch['items']}[r1.channels[0].items] of the {n}[r1.session.items] came from "
                         f"{ch['name']}[r1.channels[0].name]."],
            "stood_out": []}
    title, sections, dropped = SD().check(form, env, turn)
    assert dropped == [] and len(sections[0]["paragraphs"]) == 2, dropped
    cite = [i for i in sections[0]["paragraphs"][0]["inlines"] if i["type"] == "cite"]
    assert cite == [{"type": "cite", "text": f'"{it["title"]}"', "ref": {"kind": "item", "itemId": f"{row['id']}-{k}"}}]
    # a wrong day, and a count that is not the cell's, are dropped
    bad = dict(form, overview=[f"On 1 January 2020[r1.items[40].when] you opened \"{it['title']}\"[r1.items[40]].",
                               f"{ch['items'] + 7}[r1.channels[0].items] came from {ch['name']}[r1.channels[0].name]."])
    assert len(SD().check(bad, env, turn)[2]) == 2


def test_a_word_barred_later_is_left_out_when_the_digest_is_read(digests):
    d = digests
    model(d, GOOD)
    assert post(d)[0] == 202
    dg = wait_for(lambda: get(d)[0] == 200 and get(d)[1])
    assert "pasta" in json.dumps(dg).lower()
    d["ch"].kept.context.change(H, chg({"type": "never.add", "entry": {"id": "nvm_1", "text": "pasta"}}))
    code, later = get(d)
    assert code == 200 and "pasta" not in json.dumps(later).lower()
    assert later["title"] == "Saturday 17 October" and [s["id"] for s in later["sections"]] == ["overview", "stood_out"]


def test_deleting_their_data_takes_the_quota_and_the_list_names_the_digest_model(digests):
    from mvp.brain import small as SM
    d = digests
    model(d, GOOD)
    assert post(d)[0] == 202 and wait_for(lambda: get(d)[0] == 200)
    store = d["bot"].store
    assert store.get_state(f"digests:{H}")["n"] == 1
    assert os.path.isdir(SD().folder(d["person"]["library"]))        # in the library's folder: removed with it
    store.delete_person_data(H)
    assert store.get_state(f"digests:{H}") is None
    assert any(row[0] == "session_digest" for row in SM.table())


def test_a_part_handed_as_one_string_is_read_as_its_sentences(digests):
    """The form asks for lists. A model sometimes hands a string, or a list's text with broken quotes (eval, 3 Dec)."""
    from mvp import sessiondigest as SD
    assert SD.lines([OVERVIEW, 3]) == [OVERVIEW] and SD.lines("") == [] and SD.lines(None) == [] and SD.lines({}) == []
    assert SD.lines(OVERVIEW) == [OVERVIEW]
    assert SD.lines(json.dumps([STOOD, SO])) == [STOOD, SO]
    assert SD.lines('["' + STOOD + '", "' + SO + '"]') == [STOOD, SO]          # inner quotes not escaped
    long = OVERVIEW + " " + STOOD + " " + SO
    assert len(long) > SD.SENT_MAX and SD.lines(long) == [OVERVIEW, STOOD, SO]
    d = digests
    model(d, dict(GOOD, overview=OVERVIEW, stood_out='["' + STOOD + '"]', so_what=""))
    assert post(d)[0] == 202
    dg = wait_for(lambda: get(d)[0] == 200 and get(d)[1])
    assert [s["id"] for s in dg["sections"]] == ["overview", "stood_out"]
    assert [len(s["paragraphs"]) for s in dg["sections"]] == [1, 1]
