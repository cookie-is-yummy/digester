"""mvp87 (app-branch X-B2, R-B2, R-B7): what is on a board is searched and listed as a board; the rules stream
tells a run; what the editor chose and a rule cannot keep is refused in words. Everything here is made up."""
import json
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r70_page import PASTA, new, reads  # noqa: E402
from mvp.tests.test_brain_r75_events import Listen  # noqa: E402
from mvp.tests.test_brain_r79_runnow import REMIND, run, say  # noqa: E402


def hits(app, q, kind=None):
    path = f"/app/search?q={q}" + (f"&kind={kind}" if kind else "")
    return json.loads(req(app, "GET", path)[2])["hits"]


def test_what_is_on_a_board_is_searched_and_listed_as_a_board(app):
    from mvp.tests.test_brain_r62_appstore import ch
    made = ch(type="chat.create", chat={"id": "b1", "title": "Plans", "kind": "board"})
    assert req(app, "POST", "/app/workspace/changes", made)[0] == 200
    doc = {"id": "b1", "settings": {}, "updatedAt": "2026-12-03T10:01:00.000Z",
           "elements": [{"id": "e1", "kind": "note", "text": "Try the MADEUP glaze on Sunday"},
                        {"id": "e2", "kind": "media", "title": "Kiln basics for MADEUP beginners"},
                        {"id": "e3", "kind": "frame", "name": "Pottery corner"}],
           "links": [{"id": "l1", "from": "e1", "to": "e2", "label": "needs this first"}]}
    assert req(app, "PUT", "/app/boards/b1", doc)[0] == 200
    got = hits(app, "glaze")
    assert [(x["kind"], x["id"]) for x in got] == [("board", "b1")] and "glaze" in got[0]["snippet"]["text"]
    assert [x["kind"] for x in hits(app, "Kiln")] == ["board"]                   # a media's title on it
    assert [x["kind"] for x in hits(app, "needs%20this")] == ["board"]           # a link's label
    assert [x["id"] for x in hits(app, "corner", "board")] == ["b1"]
    assert hits(app, "glaze", "chat") == [] and hits(app, "Plans") == []         # a title match is the app's own


def test_the_rules_stream_tells_a_run_as_its_own_event(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    s = Listen(app, "/app/rules/events")
    try:
        time.sleep(0.2)
        assert run(app)[0] == 200
        end = time.monotonic() + 8
        # mvp109: a run is marked as being sent while its send is under way, so the stream may tell it as running
        # first; what the test reads is the event of its end
        def ended():
            return [e for e in s.got if e["type"] == "run" and e["run"]["status"] != "running"]
        while not ended() and time.monotonic() < end:
            time.sleep(0.05)
        (ev,) = ended()
        assert len({e["run"]["id"] for e in s.got if e["type"] == "run"}) == 1    # one run, told at most twice
        assert ev["run"]["status"] == "succeeded" and ev["run"]["ruleId"] and ev["run"]["id"].startswith("n")
        assert all(" " not in e["rule"]["id"] for e in s.got if e["type"] == "rule")   # the stream's own key is no rule
    finally:
        s.close()


def test_what_the_editor_chose_and_a_rule_cannot_keep_is_refused_in_words(app):
    reads(app, PASTA)
    for more in ({"permission": "auto"}, {"notify": {"on": True, "push": True, "email": False}},
                 {"access": {"history": True, "outside": True, "shared": False}}):
        code, _h, raw = req(app, "POST", "/app/rules", new(**more))
        assert code == 422 and json.loads(raw)["error"], raw
        assert app["bot"].store.pending(app["e"]["bot"].store.q("SELECT handle FROM people")[0]["handle"]) is None
    code, _h, raw = req(app, "POST", "/app/rules", new(notify={"on": False, "push": True, "email": False},
                                                       access={"history": True, "outside": False, "shared": False}))
    assert code == 200 and json.loads(raw)["rule"]["status"] == "draft", raw


def test_a_hit_with_the_words_together_is_listed_before_one_with_them_apart(app):
    """mvp93 (app-branch X-B3): every word of the query must be there; together first, then the newer."""
    from mvp.tests.test_brain_r62_appstore import ch
    for ident, text in (("b3", "one MADEUP kiln, nothing else"),              # the oldest, with the words together
                        ("b1", "MADEUP glaze for the Sunday kiln"),
                        ("b2", "the kiln needs a MADEUP glaze")):
        made = ch(type="chat.create", chat={"id": ident, "title": "Plans " + ident, "kind": "board"})
        assert req(app, "POST", "/app/workspace/changes", made)[0] == 200
        doc = {"id": ident, "settings": {}, "updatedAt": "2026-12-03T10:01:00.000Z", "links": [],
               "elements": [{"id": "e1", "kind": "note", "text": text}]}
        assert req(app, "PUT", f"/app/boards/{ident}", doc)[0] == 200
    got = hits(app, "MADEUP%20kiln")
    assert got[0]["id"] == "b3" and {x["id"] for x in got[1:]} == {"b1", "b2"}   # together first, though the oldest
    assert all(x["snippet"]["text"] for x in got)
    assert {x["id"] for x in hits(app, "kiln%20glaze")} == {"b1", "b2"}       # b3 lacks a word
    assert [x["id"] for x in hits(app, "Sunday%20kiln")] == ["b1"]            # as before: the words as typed
    assert [x["id"] for x in hits(app, "needs%20a%20MADEUP")] == ["b2"]
    assert hits(app, "kiln%20nowhere") == []
