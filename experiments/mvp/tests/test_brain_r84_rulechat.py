"""mvp84 (app-branch R-B9, R-B1; the founder on A-044): a chat for every rule, where what it sends lands."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import ch, req  # noqa: E402
from mvp.tests.test_brain_r69_rules import REMIND, rules, say  # noqa: E402
from mvp.tests.test_brain_r79_runnow import out, run  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402


def chats(app):
    return json.loads(req(app, "GET", "/app/workspace")[2])["chats"]


def turns(app, chat):
    code, _h, raw = req(app, "GET", f"/app/workspace/chats/{chat}/turns")
    return json.loads(raw)["turns"] if code == 200 else None


def words(turn):
    return json.dumps(turn["blocks"]).lower()


def test_what_a_run_sent_is_a_turn_of_the_rules_own_chat_and_the_run_names_it(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    before = {c["id"] for c in chats(app)}
    assert "runsChatId" not in rules(app)[0]                              # no chat until it has sent something
    n = len(out(app))
    code, got = run(app)
    assert code == 200 and len(out(app)) == n + 1                         # the send itself is as before
    (r,) = rules(app)
    cid = r["runsChatId"]
    (made,) = [c for c in chats(app) if c["id"] not in before]
    assert made["id"] == cid and made["title"] == r["title"] and made["flags"] == ["rule"]
    (t,) = turns(app, cid)
    assert t["prompt"] == "" and t["status"] == "done" and t["ruleId"] == "r1" and t["runId"] == got["run"]["id"]
    assert "water the cactus" in words(t)
    assert got["run"]["chatId"] == cid and got["run"]["turnId"] == t["id"]
    # the same key again: the same run, and no second turn
    assert run(app)[1] == got and len(turns(app, cid)) == 1
    code, again = run(app, key="k2")
    assert [x["runId"] for x in turns(app, cid)] == [got["run"]["id"], again["run"]["id"]]
    page = json.loads(req(app, "GET", "/app/rules/r1/runs")[2])["runs"]
    assert [(x["id"], x["turnId"]) for x in page] == [(again["run"]["id"], again["run"]["turnId"]),
                                                      (got["run"]["id"], t["id"])]


def test_a_deleted_rule_chat_is_made_again_by_the_next_send_and_a_stopped_rule_leaves_its_chat(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    run(app)
    cid = rules(app)[0]["runsChatId"]
    assert req(app, "POST", "/app/workspace/changes", ch(type="chat.delete", id=cid))[0] == 200
    assert turns(app, cid) is None and cid not in {c["id"] for c in chats(app)}
    code, got = run(app, key="k2")
    new = rules(app)[0]["runsChatId"]
    assert code == 200 and new != cid and got["run"]["chatId"] == new and len(turns(app, new)) == 1
    app["bot"].store.update_rule(1, status="stopped")                     # they ended it: its record stays theirs
    (kept,) = [c for c in chats(app) if c["id"] == new]
    assert "flags" not in kept and len(turns(app, new)) == 1


def test_a_copy_that_fails_never_fails_the_send_and_deleting_their_data_takes_the_chat(app, monkeypatch):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)

    def boom(*a, **k):
        raise RuntimeError("no")
    monkeypatch.setattr(app["ch"].rules, "sent", boom)
    n = len(out(app))
    code, got = run(app)
    assert code == 200 and got["run"]["status"] == "succeeded" and len(out(app)) == n + 1
    assert "turnId" not in got["run"]
    monkeypatch.setattr(app["ch"].rules, "sent", type(app["ch"].rules).sent.__get__(app["ch"].rules))   # as it was
    run(app, key="k2")
    cid = rules(app)[0]["runsChatId"]
    assert turns(app, cid)
    app["bot"].store.delete_person_data(H)
    assert app["ch"].kept.store.rows(H, "server_turn", cid) == [] and app["ch"].kept.store.rows(H, "rule_app") == []
