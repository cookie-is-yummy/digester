"""mvp69 (step 5): the app's Rules page and search answered from the one rules engine; the permission mode."""
import json
import os
import sys
from datetime import datetime, timezone

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.appstore import rules_port as RP  # noqa: E402
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call, events  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_slice2 import H, note_spec  # noqa: E402

UTC = timezone.utc


# ---------------------------------------------------------------- the engine's `when` in the app's shapes
def test_a_schedule_cron_can_say_is_sent_as_cron_and_any_other_is_not_made_to_fit():
    assert RP.cron_of({"type": "schedule", "times": ["09:00"]}) == "0 9 * * *"
    assert RP.cron_of({"type": "schedule", "times": ["08:30", "20:30"], "days": ["MON", "THU"]}) == "30 8,20 * * 1,4"
    assert RP.cron_of({"type": "schedule", "times": ["18:00"], "days": ["SUN"]}) == "0 18 * * 0"
    assert RP.cron_of({"type": "schedule", "times": ["07:15"], "month_days": [1]}) == "15 7 1 * *"
    for cannot in ({"type": "schedule", "times": ["09:00"], "every_days": 10},
                   {"type": "schedule", "times": ["09:00"], "days": ["MON"], "every_weeks": 2},
                   {"type": "schedule", "times": ["09:00", "09:30"]},
                   {"type": "schedule", "window": ["09:00", "17:00"]},
                   {"type": "schedule", "times": ["09:00"], "month_days": [-1]},
                   {"type": "schedule", "times": ["09:00"], "month_weeks": [1], "days": ["MON"]}):
        assert RP.cron_of(cannot) is None


def test_each_kind_of_when_has_a_trigger_the_app_reads_or_says_it_is_not_exact():
    tz = "Europe/London"
    assert RP.trigger_of({"type": "once", "date": "2026-12-05", "times": ["15:00"]}, tz) == \
        ({"type": "once", "at": "2026-12-05T15:00:00Z"}, True)
    assert RP.trigger_of({"type": "schedule", "times": ["09:00"], "days": ["MON"]}, tz) == \
        ({"type": "schedule", "cron": "0 9 * * 1", "timezone": tz}, True)
    assert RP.trigger_of({"type": "schedule", "times": ["09:00"], "tz": "America/New_York"}, tz)[0]["timezone"] == \
        "America/New_York"
    assert RP.trigger_of({"type": "random", "per": "week", "count": 3}, tz) == ({"type": "random", "perWeek": 3}, True)
    assert RP.trigger_of({"type": "random", "per": "day", "count": 2}, tz)[0] == {"type": "random", "perWeek": 14}
    assert RP.trigger_of({"type": "new_items"}, tz) == ({"type": "input_event", "event": "item.saved"}, True)
    got, exact = RP.trigger_of({"type": "schedule", "times": ["09:00"], "every_days": 10}, tz,
                               next_run_at="2026-12-04T09:00:00+00:00")
    assert got == {"type": "once", "at": "2026-12-04T09:00:00Z"} and exact is False
    assert RP.trigger_of({"type": "on_request"}, tz) == (None, False)      # no shape for it: left off the page


def test_a_title_is_what_the_rule_is_for_and_carries_the_schedule_when_the_trigger_cannot():
    assert RP.title_of({"content": {"source": "note", "text": "water the cactus"}}, "x") == "Water the cactus"
    assert RP.title_of({"content": {"goal": "quick dinners"}}, "x", "every 10 days at 9am") == \
        "Quick dinners (every 10 days at 9am)"
    assert len(RP.title_of({"content": {"goal": "g" * 190}}, "x")) == RP.TITLE_MOST


# ---------------------------------------------------------------- the search's snippets
def test_a_snippet_is_cut_at_words_and_its_match_is_counted_as_the_app_slices_strings():
    s = RP.snippet("We talked about a quick pasta for weeknights and then about bread", "PASTA")
    assert s["text"][s["match"]["start"]:s["match"]["end"]] == "pasta" and s["text"].startswith("…")
    # an emoji before the match is two units of a JavaScript string: the place is counted that way
    s = RP.snippet("🍝 pasta night", "pasta")
    assert s["match"] == {"start": 3, "end": 8}
    assert s["text"].encode("utf-16-le")[2 * 3:2 * 8].decode("utf-16-le") == "pasta"
    assert RP.snippet("nothing here", "pasta") is None and RP.snippet("pasta", "  ") is None


# ---------------------------------------------------------------- the page, over HTTP
def say(app, text, answer):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: answer
    app["bot"].on_message(H, text)


def rules(app):
    code, _h, body = req(app, "GET", "/app/rules")
    assert code == 200
    return json.loads(body)["rules"]


REMIND = {"intent": "new_rule", "spec": note_spec({"type": "schedule", "times": ["09:00"], "days": ["MON"]},
                                                  "water the cactus")}


def test_a_rule_made_in_a_chat_is_on_the_page_in_the_apps_shape(app):
    assert rules(app) == []
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    (r,) = rules(app)
    assert r["id"] == "r1" and r["kind"] == "rule" and r["status"] == "active" and r["title"] == "Water the cactus"
    assert r["text"] == "every monday at 9 remind me to water the cactus"
    assert r["when"]["type"] == "schedule" and r["when"]["cron"] == "0 9 * * 1" and r["when"]["timezone"]
    assert r["permission"] == "manual" and r["allowed"] == [] and r["connectors"] == [] and r["unseen"] == 0
    assert r["access"] == {"history": False, "outside": False, "shared": False}     # a reminder reads nothing
    assert r["source"] == "chat" and r["createdBy"] == "user" and r["projectId"] is None
    for k in ("createdAt", "updatedAt", "nextRunAt"):
        assert datetime.fromisoformat(r[k].replace("Z", "+00:00")).tzinfo is not None
    tpl = json.loads(req(app, "GET", "/app/rule-templates")[2])["templates"]          # mvp83 (R-B6): a few to start from
    assert tpl and all(set(t) == {"id", "kind", "title", "description", "text", "when", "icon"} and t["kind"] == "rule"
                       and t["when"]["type"] in ("schedule", "random") for t in tpl)


def test_pausing_renaming_and_filing_a_rule_are_kept_and_what_the_engine_cannot_do_is_refused(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot = app["bot"]
    code, _h, body = req(app, "PATCH", "/app/rules/r1", {"status": "paused", "title": "  Cactus   water "})
    r = json.loads(body)["rule"]
    assert code == 200 and r["status"] == "paused" and r["title"] == "Cactus water" and "nextRunAt" not in r
    assert bot.store.rule(1)["status"] == "paused"
    r = json.loads(req(app, "PATCH", "/app/rules/r1", {"status": "active"})[2])["rule"]
    assert r["status"] == "active" and r["nextRunAt"] and bot.store.rule(1)["status"] == "active"
    assert req(app, "PATCH", "/app/rules/r1", {"projectId": "p_none"})[0] == 400       # no such project
    # (mvp84: its words or time change alone, as a preview that waits; never beside another field)
    for change, code in (({"when": {"type": "once", "at": "2027-01-01T09:00:00Z"}}, 400), ({"text": "x"}, 400),
                         ({"permission": "auto"}, 422), ({"access": {"outside": True}}, 422),
                         ({"notify": {"on": True}}, 422), ({"status": "completed"}, 422), ({"colour": "red"}, 400),
                         ({"title": ""}, 400)):
        got, _h, body = req(app, "PATCH", "/app/rules/r1", dict({"title": "Changed"}, **change))
        assert got == code and json.loads(body)["error"], change
    assert rules(app)[0]["title"] == "Cactus water"                # a change refused in part changed nothing
    assert req(app, "PATCH", "/app/rules/r9", {"status": "paused"})[0] == 404
    assert req(app, "PATCH", "/app/rules/nope", {"status": "paused"})[0] == 404


def test_a_task_made_on_the_page_is_refused_in_plain_words_and_nothing_is_made(app):
    new = {"id": "rule_x", "kind": "task", "title": "T", "text": "each morning, plan my day",
           "when": {"type": "schedule", "cron": "0 9 * * *"}, "permission": "manual", "projectId": None}
    code, _h, body = req(app, "POST", "/app/rules", new)
    assert code == 422 and "not built" in json.loads(body)["error"]
    assert rules(app) == [] and app["bot"].store.rules(H) == []
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    assert req(app, "POST", "/app/rules/r1/runs/n1/answer", {"requestId": "q", "answer": "deny"})[0] == 404
    assert req(app, "DELETE", "/app/rules/r1/allowed/a1")[0] == 404


def test_runs_are_listed_newest_first_a_page_at_a_time_and_opening_them_clears_the_count(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    st = app["bot"].store
    ids = [st.add_run(handle=H, rule_id=1, kind="scheduled", status="sent", n_picks=0,
                      at=f"2026-12-0{d}T09:00:00+00:00") for d in (1, 2, 3)]
    st.add_run(handle=H, rule_id=1, kind="scheduled", status="error", error="TimeoutError",
               at="2026-12-04T09:00:00+00:00")
    st.add_run(handle=H, rule_id=1, kind="preview", status="picked")           # a preview is not a run of the rule
    assert rules(app)[0]["unseen"] == 4
    page = json.loads(req(app, "GET", "/app/rules/r1/runs?limit=3")[2])
    assert [r["status"] for r in page["runs"]] == ["failed", "succeeded", "succeeded"] and page["next"]
    assert page["runs"][0]["error"] == "This run did not finish." and "TimeoutError" not in json.dumps(page)
    assert all(r["ruleId"] == "r1" and r["seen"] is False for r in page["runs"])
    rest = json.loads(req(app, "GET", f"/app/rules/r1/runs?limit=3&cursor={page['next']}")[2])
    assert [r["id"] for r in rest["runs"]] == [f"n{ids[0]}"] and "next" not in rest
    assert req(app, "POST", f"/app/rules/r1/runs/n{ids[0]}/seen")[0] == 200 and rules(app)[0]["unseen"] == 3
    assert req(app, "POST", "/app/rules/r1/runs/n999/seen")[0] == 404
    assert req(app, "POST", "/app/rules/r1/seen")[0] == 200 and rules(app)[0]["unseen"] == 0
    assert all(r["seen"] for r in json.loads(req(app, "GET", "/app/rules/r1/runs")[2])["runs"])
    assert req(app, "GET", "/app/rules/r1/runs?cursor=zzz")[0] == 400


def test_another_persons_rule_is_never_read_or_changed_from_the_page(app):
    st = app["bot"].store
    st.upsert_person("+15550009999", "Other", st.person(H)["library"], "Europe/London")
    other = st.add_rule("+15550009999", "theirs", REMIND["spec"], "active", None)
    assert rules(app) == [] and req(app, "PATCH", f"/app/rules/r{other}", {"status": "paused"})[0] == 404
    assert req(app, "GET", f"/app/rules/r{other}/runs")[0] == 404 and st.rule(other)["status"] == "active"


# ---------------------------------------------------------------- the permission mode
def turn(app, prompt, permission, chat_id="chat_1"):
    code, _h, text = call(app, "/app/chat", {"chatId": chat_id, "prompt": prompt, "history": [],
                                             "options": {"projectId": None, "model": "x", "permission": permission}})
    assert code == 200
    return events(text)


ONCE = {"intent": "new_rule", "spec": note_spec({"type": "once", "in_minutes": 120}, "take the laundry out")}


def test_in_manual_mode_a_reminder_waits_for_a_yes_and_the_page_shows_it_on_hold(app):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ONCE
    out = turn(app, "remind me in 2 hrs to take the laundry out", "manual")
    said = "".join(e.get("text", "") for e in out if e["type"] == "text")
    assert "Reply YES to start it" in said and "take the laundry out" in said
    assert app["bot"].store.rules(H) == []                          # nothing was made
    (d,) = rules(app)
    did = d["id"]                                   # mvp70: its own id from the start, kept once it starts
    assert did.startswith("d_") and d["status"] == "draft" and d["statusNote"] and d["chatId"] == "chat_1"
    assert d["when"]["type"] == "once" and d["title"] == "Take the laundry out"
    assert json.loads(req(app, "GET", f"/app/rules/{did}/runs")[2]) == {"runs": []}
    assert req(app, "PATCH", f"/app/rules/{did}", {"title": "Mine"})[0] == 409     # start it, or change it in chat
    code, _h, body = req(app, "PATCH", f"/app/rules/{did}", {"status": "active"})  # the page's YES
    r = json.loads(body)["rule"]
    assert code == 200 and r["id"] == did and r["status"] == "active" and r["chatId"] == "chat_1"
    assert app["bot"].store.pending(H) is None and [x["id"] for x in rules(app)] == [did]
    assert app["bot"].store.rule(1)["status"] == "active"
    assert req(app, "PATCH", "/app/rules/draft", {"status": "active"})[0] == 404   # there is none any more
    r = json.loads(req(app, "PATCH", f"/app/rules/{did}", {"status": "paused"})[2])["rule"]   # the same id, after
    assert r["id"] == did and r["status"] == "paused" and app["bot"].store.rule(1)["status"] == "paused"
    assert req(app, "GET", f"/app/rules/{did}/runs")[0] == 200 and req(app, "POST", f"/app/rules/{did}/seen")[0] == 200


def test_a_yes_in_the_chat_starts_the_held_rule_and_auto_mode_starts_a_reminder_at_once(app):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ONCE
    turn(app, "remind me in 2 hrs to take the laundry out", "manual")
    out = turn(app, "yes", "manual")
    assert "remind you" in "".join(e.get("text", "") for e in out if e["type"] == "text")
    (r,) = rules(app)
    assert r["id"].startswith("d_") and r["status"] == "active" and r["chatId"] == "chat_1"
    out = turn(app, "remind me in 2 hrs to take the laundry out", "auto", chat_id="chat_2")
    assert "Reply YES" not in "".join(e.get("text", "") for e in out if e["type"] == "text")
    assert [x["id"] for x in rules(app)] == [r["id"], "r2"] and rules(app)[1]["chatId"] == "chat_2"


def test_a_declined_draft_leaves_nothing_for_the_next_rule_to_inherit(app):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ONCE
    turn(app, "remind me in 2 hrs to take the laundry out", "manual", chat_id="chat_1")
    turn(app, "no", "manual", chat_id="chat_1")
    assert app["bot"].store.pending(H) is None and rules(app) == []
    turn(app, "remind me in 2 hrs to take the laundry out", "auto", chat_id="chat_2")
    (r,) = rules(app)
    assert r["chatId"] == "chat_2"                                   # not the chat of the draft they declined


def test_a_slot_that_passed_while_paused_is_not_listed_as_a_run(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    st = app["bot"].store
    st.add_run(handle=H, rule_id=1, kind="scheduled", status="paused_quiet", at="2026-12-01T09:00:00+00:00")
    st.add_run(handle=H, rule_id=1, kind="scheduled", status="missed", at="2026-12-02T09:00:00+00:00")
    assert rules(app)[0]["unseen"] == 1
    (run,) = json.loads(req(app, "GET", "/app/rules/r1/runs")[2])["runs"]
    assert run["status"] == "failed" and run["error"] == "This run was missed."


def test_outside_the_app_a_reminder_starts_at_once_as_before(env):
    from mvp.tests.test_slice2 import say as say2
    msg = say2(env, "remind me in 2 hrs to take the laundry out", ONCE)
    assert "Reply YES" not in msg and len(env["bot"].store.rules(H)) == 1


# ---------------------------------------------------------------- the search
def test_the_search_finds_words_in_chats_projects_and_rules_and_leaves_titles_to_the_app(app):
    at = "2026-12-03T10:00:00.000Z"
    ch = app["ch"]
    code, _h, body = req(app, "POST", "/app/workspace/changes",
                         {"changeId": "chg_1", "at": at, "type": "project.create",
                          "project": {"id": "p_a", "name": "Cooking", "description": "weeknight pasta ideas"}})
    assert code == 200, body
    req(app, "POST", "/app/workspace/changes",
        {"changeId": "chg_2", "at": at, "type": "chat.create", "chat": {"id": "chat_a", "title": "Dinner", "projectId": "p_a"}})
    req(app, "POST", "/app/workspace/changes",
        {"changeId": "chg_3", "at": at, "type": "chat.create", "chat": {"id": "chat_b", "title": "Pasta night", "projectId": None}})
    ch.kept.turn_put(H, "chat_a", "turn_1", {
        "id": "turn_1", "prompt": "what should I cook?", "status": "done", "at": at,
        "blocks": [{"type": "paragraph", "inlines": [{"text": "A quick 🍝 pasta would fit."}]}]}, 200)
    ch.kept.turn_put(H, "chat_b", "turn_1", {"id": "turn_1", "prompt": "pasta again", "blocks": [], "status": "done",
                                             "at": at}, 80)
    say(app, "every monday at 9 remind me to buy flour for pasta", {"intent": "new_rule", "spec": note_spec(
        {"type": "schedule", "times": ["09:00"], "days": ["MON"]}, "buy flour")})
    assert rules(app)[0]["title"] == "Buy flour"
    code, _h, body = req(app, "GET", "/app/search?q=Pasta")
    hits = json.loads(body)["hits"]
    assert code == 200 and {(h["kind"], h["id"]) for h in hits} == {("chat", "chat_a"), ("project", "p_a"), ("rule", "r1")}
    for h in hits:                        # "Pasta night" matched in its title: the app shows that one itself
        s = h["snippet"]
        cut = s["text"].encode("utf-16-le")[2 * s["match"]["start"]:2 * s["match"]["end"]].decode("utf-16-le")
        assert cut.lower() == "pasta"
    assert [h["kind"] for h in json.loads(req(app, "GET", "/app/search?q=pasta&kind=rule")[2])["hits"]] == ["rule"]
    assert json.loads(req(app, "GET", "/app/search?q=pasta&limit=1")[2])["hits"].__len__() == 1
    assert json.loads(req(app, "GET", "/app/search?q=")[2]) == {"hits": []}
    assert json.loads(req(app, "GET", "/app/search?q=zebra")[2]) == {"hits": []}
    assert req(app, "GET", "/app/search?q=pasta", origin="https://elsewhere.example")[0] == 403
