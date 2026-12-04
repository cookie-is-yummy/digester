"""mvp84 (app-branch R-B4, F35, F37): a change of a rule's words or time is a new preview that waits for its Start."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r69_rules import rules  # noqa: E402
from mvp.tests.test_brain_r70_page import NOTE, PASTA, START, TZ, new, reads  # noqa: E402
from mvp.tests.test_slice2 import H, note_spec  # noqa: E402

FRI = {"type": "schedule", "cron": "30 18 * * 5", "timezone": TZ}
FERN = {"intent": "new_rule", "spec": note_spec({"type": "schedule", "times": ["07:00"]}, "water the fern")}


def patch(app, ident, body):
    code, _h, raw = req(app, "PATCH", f"/app/rules/{ident}", body)
    got = json.loads(raw)
    return code, got.get("rule", got)


def started(app, answer=NOTE, text="remind me to water the cactus"):
    reads(app, answer)
    req(app, "POST", "/app/rules", new("rule_a1", text))
    code, r = patch(app, "rule_a1", START)
    assert code == 200 and r["status"] == "active", r
    return r


def test_a_started_rules_change_waits_with_its_preview_and_the_rule_runs_as_it_was(app):
    was = started(app)
    row = app["bot"].store.rules(H)[0]
    reads(app, FERN)
    code, r = patch(app, "rule_a1", {"text": "remind me to water the fern", "when": FRI})
    assert code == 200, r
    assert r["status"] == "active" and r["text"] == was["text"] and r["when"] == was["when"]     # not changed yet
    assert r["change"]["text"] == "remind me to water the fern" and r["change"]["when"]["cron"] == "30 18 * * 5"
    assert "water the fern" in r["change"]["preview"]["text"] and r["change"]["preview"]["seen"] is False
    assert app["bot"].store.rules(H)[0]["spec"] == row["spec"] and r["nextRunAt"] == was["nextRunAt"]
    assert [x["id"] for x in rules(app)] == ["rule_a1"]                     # one rule: the change is no second one
    assert patch(app, "rule_a1", {"status": "active"})[1]["change"]         # no previewSeen: nothing is applied
    code, r = patch(app, "rule_a1", START)                                  # "Start it" on the change's preview
    assert code == 200 and "change" not in r and r["text"] == "remind me to water the fern"
    assert r["when"]["cron"] == "30 18 * * 5" and r["nextRunAt"] != was["nextRunAt"] and r["id"] == "rule_a1"
    now = app["bot"].store.rules(H)[0]
    assert now["id"] == row["id"] and now["spec"]["when"]["days"] == ["FRI"] and now["text"] == "remind me to water the fern"
    assert app["bot"].store.pending(H) is None


def test_a_change_can_be_dropped_and_a_bad_or_stale_one_changes_nothing(app):
    was = started(app)
    spec = app["bot"].store.rules(H)[0]["spec"]
    for bad in ({"text": ""}, {"text": "x" * 2001}, {"text": "water the fern", "status": "paused"}, {"change": {"x": 1}}):
        assert patch(app, "rule_a1", bad)[0] == 400, bad
    assert patch(app, "rule_a1", {"when": {"type": "deadline", "at": "2027-01-01T00:00:00Z"}})[0] == 422
    reads(app, {"intent": "chat", "reply": "Hello!"})
    assert patch(app, "rule_a1", {"text": "say hi", "title": "New name"})[0] == 422
    assert rules(app)[0]["title"] == "New name"            # mvp85 (R-B8): the title is taken though the words were not
    assert app["bot"].store.pending(H) is None and app["bot"].store.rules(H)[0]["spec"] == spec
    reads(app, FERN)
    assert patch(app, "rule_a1", {"when": FRI})[1]["change"]["text"] == was["text"]          # its time alone
    code, r = patch(app, "rule_a1", {"change": None})
    assert code == 200 and "change" not in r and app["bot"].store.pending(H) is None
    assert patch(app, "rule_a1", START)[1]["when"] == was["when"]                           # nothing to start
    # the rule changed meanwhile (paused and resumed keeps its spec; here its spec is rewritten under the change)
    assert patch(app, "rule_a1", {"when": FRI})[0] == 200
    changed = dict(spec, content=dict(spec["content"], text="water the moss"))
    app["bot"].store.update_rule(app["bot"].store.rules(H)[0]["id"], spec=changed)
    code, r = patch(app, "rule_a1", START)
    assert code == 409 and "changed" in r["error"] and app["bot"].store.rules(H)[0]["spec"] == changed


def test_a_waiting_rules_words_change_where_it_is_and_keep_its_id_title_and_project(app):
    reads(app, NOTE)
    r = json.loads(req(app, "POST", "/app/rules", new("rule_b2", "remind me to water the cactus", title="Plants"))[2])["rule"]
    assert r["status"] == "draft" and "water the cactus" in r["preview"]["text"]
    seen = reads(app, FERN)
    code, r2 = patch(app, "rule_b2", {"text": "remind me to water the fern"})
    assert code == 200 and len(seen) == 1, r2
    assert r2["id"] == "rule_b2" and r2["status"] == "draft" and r2["title"] == "Plants" and r2["when"] == r["when"]
    assert "water the fern" in r2["preview"]["text"] and r2["preview"]["seen"] is False
    assert [x["id"] for x in rules(app)] == ["rule_b2"] and app["bot"].store.rules(H) == []
    assert patch(app, "rule_b2", {"title": "Other"})[0] == 409            # only its words or time, or its Start
    code, r3 = patch(app, "rule_b2", START)
    assert code == 200 and r3["id"] == "rule_b2" and r3["status"] == "active" and r3["title"] == "Plants"
    assert app["bot"].store.rules(H)[0]["spec"]["content"]["text"] == "water the fern"


def test_a_yes_in_a_chat_shows_the_changes_preview_first_and_then_applies_it(app):
    from mvp.tests.test_brain_r69_rules import turn
    started(app)
    reads(app, FERN)
    assert patch(app, "rule_a1", {"text": "remind me to water the fern"})[0] == 200
    said = "".join(e.get("text", "") for e in turn(app, "yes", "manual") if e["type"] == "text")
    assert "water the fern" in said and app["bot"].store.rules(H)[0]["text"] != "remind me to water the fern"
    said = "".join(e.get("text", "") for e in turn(app, "yes", "manual") if e["type"] == "text")
    assert "now runs" in said and app["bot"].store.rules(H)[0]["text"] == "remind me to water the fern"
    assert len(app["bot"].store.rules(H)) == 1 and app["bot"].store.pending(H) is None
