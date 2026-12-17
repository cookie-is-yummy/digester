"""mvp91 (A-047; app-branch P-B6): the three integrations that come with the app are listed with the actions this
server really runs, under the agreed ids. Nothing can be switched: what cannot be done is refused in words."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402


def get(app, path):
    code, _h, raw = req(app, "GET", path)
    return code, json.loads(raw)


def test_the_three_are_listed_with_their_real_actions_under_the_agreed_ids(app):
    from mvp.actions import REGISTRY
    from mvp.appstore import plugins_port as PP
    code, got = get(app, "/app/plugins")
    by = {p["id"]: p for p in got["plugins"]}
    assert code == 200 and list(by) == ["youtube", "instagram", "email", "calendar_link", "todo"]
    for i in ("email", "calendar_link", "todo"):
        assert by[i]["kind"] == "integration" and by[i]["included"] and by[i]["authorization"] == "none"
    cat = get(app, "/app/plugins/catalog")[1]
    assert {i for s in cat["sections"] for i in s["pluginIds"]} == set(by)
    assert {c for p in by.values() for c in p["categories"]} <= {c["id"] for c in cat["categories"]}
    ids = {}
    for i in ("email", "calendar_link", "todo"):
        d = get(app, f"/app/plugins/{i}")[1]["detail"]
        assert d["authorization"] == "none" and "history" not in d and d["actionGroups"]
        for g in d["actionGroups"]:
            for a in g["actions"]:
                assert a["permission"] == "allow" and a["label"] and a["description"] and "runs" not in a
                ids[a["id"]] = i
    assert ids == {"email.send": "email", "email.open_draft": "email",
                   "calendar_link.offer_event": "calendar_link", "todo.add_item": "todo"}
    # every listed action is one the registry runs for anyone; an operator's helper is never listed
    for p in PP.INTEGRATIONS.values():
        for g in p["groups"]:
            for a in g["actions"]:
                assert REGISTRY[a["runs"]].who == "anyone"
    assert not {"mailbox.send", "mac.reminder", "webhook.post", "ticktick.add"} & set(ids)


def test_email_says_whether_an_address_is_confirmed_and_never_shows_it(app):
    d = get(app, "/app/plugins/email")[1]["detail"]
    assert d["connection"]["status"] == "not_connected"
    app["bot"].store.set_email(H, "me@example.invalid", verified=True)
    d = get(app, "/app/plugins/email")[1]["detail"]
    assert d["connection"]["status"] == "connected" and "example.invalid" not in json.dumps(d)


def test_what_cannot_be_changed_is_refused_in_words(app):
    for method, path, body in (("DELETE", "/app/plugins/email/install", None),
                               ("PATCH", "/app/plugins/email", {"enabled": False}),
                               ("POST", "/app/plugins/todo/connect", None),
                               ("DELETE", "/app/plugins/todo/connection", None),
                               ("PATCH", "/app/plugins/email/permissions", {"actions": {"email.send": "blocked"}}),
                               ("PATCH", "/app/plugins/email/history", {"enabled": False})):
        code, _h, raw = req(app, method, path, body)
        assert code == 422 and json.loads(raw)["error"], (method, path)
    assert req(app, "PATCH", "/app/plugins/email", {"enabled": True})[0] == 200
    assert req(app, "POST", "/app/plugins/calendar_link/install")[0] == 200


def test_a_tasks_request_names_a_listed_plugin_and_action():
    from mvp.appstore import plugins_port as PP
    from mvp.appstore import tasks_port as TP
    for integration, action, _detail in TP.REQUEST.values():
        acts = [a["id"] for g in PP.INTEGRATIONS[integration]["groups"] for a in g["actions"]]
        assert action in acts
