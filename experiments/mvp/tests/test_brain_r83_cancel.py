"""mvp83 (app-branch C-B1, S-B1, X-B1): the app stops the turn in hand; a rule waiting on the Rules page holds no turn."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, SAVES_Q, app, call, chat, events, feed, ga, script, tu  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r70_page import PASTA, new, reads  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402


def body(app, prompt=SAVES_Q, chat_id=None):
    return {"chatId": chat_id, "prompt": prompt, "history": [],
            "options": {"projectId": None, "model": "x", "permission": "ask"}}


def test_a_stop_asked_during_a_turn_ends_it_before_its_next_request_and_the_next_turn_runs(app):
    code, _h, ev = chat(app)                                             # a chat to have an id for
    cid = ev[0]["chatId"]
    asked = []

    def first(messages):
        asked.append(call(app, "/app/chat/c_other/cancel", {}))          # another chat's id stops nothing
        asked.append(call(app, f"/app/chat/{cid}/cancel", {}))
        return [tu("search", {"query": "watercolor ideas"})]
    script(app, [first, [ga(LEAD)]])
    outbox = len(getattr(app["ch"], "outbox", []))
    code, _h, text = call(app, "/app/chat", body(app, chat_id=cid))
    ev = events(text)
    assert [json.loads(a[2]) for a in asked] == [{"cancelled": False}, {"cancelled": True}]
    assert ev[-1] == {"type": "error", "message": "Stopped."} and not [e for e in ev if e["type"] == "text"]
    assert len(app["bot"].brain_provider.sent) == 1                      # the second request was never made
    assert len(getattr(app["ch"], "outbox", [])) == outbox
    assert json.loads(call(app, f"/app/chat/{cid}/cancel", {})[2]) == {"cancelled": False}     # late: nothing in hand
    from mvp import brainwire as BW
    assert not BW.cancel_asked(app["bot"], H)                            # the ask ended with its request
    code, _h, ev = chat(app, chat_id=cid)                                # and the next turn is whole
    assert ev[-1]["type"] == "done" and any(e["type"] == "text" for e in ev)


def test_a_search_can_be_stopped_too_and_the_one_after_it_answers(app):
    asked = []

    def first(messages):
        asked.append(call(app, "/app/feed-search/cancel", {}))
        return [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    script(app, [first, [tu("grade_links", {"grades": []})]])
    code, _h, text = call(app, "/app/feed-search", {"query": SAVES_Q, "options": {"includeOutside": False}})
    assert json.loads(asked[0][2]) == {"cancelled": True}
    assert len(app["bot"].brain_provider.sent) <= 2            # the read and the judge beside it: no grading
    assert not (json.loads(text).get("items") or [])
    assert json.loads(call(app, "/app/feed-search/cancel", {})[2]) == {"cancelled": False}
    code, got, _seen = feed(app)
    assert code == 200 and got["items"]


def test_a_rule_waiting_on_the_rules_page_holds_no_turn(app):
    from mvp import brainwire as BW
    reads(app, PASTA)
    code, _h, raw = req(app, "POST", "/app/rules", new())
    assert code == 200, raw
    p = app["bot"].store.pending(H)
    assert p["kind"] == "confirm_rule" and p["payload"]["page"] is True and not BW.holds_turn(p)
    code, _h, ev = chat(app)
    assert ev[-1]["type"] == "done" and any(e["type"] == "text" for e in ev)       # the chat answers
    code, got, _seen = feed(app)
    assert code == 200 and got["items"]                                          # and so does a search
    assert app["bot"].store.pending(H)["payload"]["run_id"] == p["payload"]["run_id"]   # the draft still waits
    assert BW.holds_turn({"kind": "confirm_rule", "payload": {}})                  # one made in a chat still holds
