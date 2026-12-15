"""mvp107 (A-058, Proposed): the chat may offer a task nobody asked for. The model names which of the person's own
words it is about; code checks them, writes the offer and the draft, and sets nothing up. A task may have a last
day. Everything here is made up."""
import json
import os
import sys
from datetime import date, datetime, timedelta, timezone

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, app, call, chat, ga, tu  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402,F401

GOAL = "I need to find inspiration for my upcoming final essay for philosophy, due on 18 December"
ABOUT = "inspiration for my upcoming final essay for philosophy"
TODAY = date(2026, 11, 22)
READ = [tu("search", {"query": "watercolor ideas"})]


def SG():
    from mvp.brain import suggest
    return suggest


def sug(**more):
    return dict({"kind": "repeat", "about": ABOUT, "every": "day", "on": None, "until": "2026-12-18"}, **more)


@pytest.fixture()
def offers(app, monkeypatch):
    monkeypatch.setenv("MVP_BRAIN_SUGGEST", "1")
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")       # the fixture's own is the one before it
    monkeypatch.setenv("MVP_TASKS", "1")
    return app


def kinds(ev):
    return [e["type"] for e in ev]


# ---------------------------------------------------------------- code's check
def test_the_offer_is_codes_words_around_their_own_and_the_draft_only_reads():
    offer, why = SG().offer_of(sug(), GOAL, TODAY)
    assert why is None and offer["kind"] == "repeat" and offer["about"] == ABOUT
    assert offer["label"] == f"Want a look through your history each day until 18 December for “{ABOUT}”?"
    d = offer["draft"]
    assert d["kind"] == "task" and d["when"] == {"type": "schedule", "cron": "0 9 * * *"} and d["until"] == "2026-12-18"
    assert ABOUT in d["text"] and d["title"].startswith("Inspiration for my upcoming")
    low = (offer["label"] + d["text"]).lower()
    assert not any(w in low for w in ("send", "email", "notify"))          # a task reads; it sends nothing
    week, _ = SG().offer_of(sug(every="week", until=None), GOAL, TODAY)
    assert week["draft"]["when"]["cron"] == "0 9 * * 0" and "until" not in week["draft"]   # 22 Nov 2026 is a Sunday
    assert week["label"] == f"Want a look through your history each week for “{ABOUT}”?"


def test_a_reminder_needs_a_day_of_theirs():
    one, why = SG().offer_of(sug(kind="remind", every="once", on="2026-12-15", until=None), GOAL, TODAY)
    assert why is None and one["draft"]["when"] == {"type": "once", "at": "2026-12-15T09:00:00+00:00"}
    ny, _ = SG().offer_of(sug(kind="remind", every="once", on="2026-12-15", until=None), GOAL, TODAY, "America/New_York")
    assert ny["draft"]["when"]["at"] == "2026-12-15T09:00:00-05:00"                 # nine, their time
    assert one["label"] == f"Want a reminder in the app on 15 December about “{ABOUT}”?"
    undated = "I need to find inspiration for my upcoming final essay for philosophy"
    assert SG().offer_of(sug(kind="remind", every="once", on="2026-12-15", until=None), undated, TODAY) == (None, "no_day")
    # a repeat with no day in their message is offered, without an end the model made up
    got, _ = SG().offer_of(sug(), undated, TODAY)
    assert "until" not in got["draft"] and "until" not in got["label"]


@pytest.mark.parametrize("raw,message,why", [
    (sug(about="a cheaper flight to Lisbon"), GOAL, "not_theirs"),            # words that are not in their message
    (sug(), "remind me to find " + ABOUT, "asked"),                           # they asked: that is a request
    (sug(), "send me " + ABOUT + " every day", "asked"),
    (sug(about="essay"), GOAL, "about"),                                      # one word names no goal
    (sug(about="see https://example.com/x for my essay"), "see https://example.com/x for my essay", "about"),
    (sug(kind="email"), GOAL, "shape"),
    ("yes", GOAL, "shape"),
])
def test_what_code_drops(raw, message, why):
    assert SG().offer_of(raw, message, TODAY) == (None, why)


def test_a_day_that_has_passed_or_is_far_off_is_left_out():
    got, _ = SG().offer_of(sug(until="2026-11-01"), GOAL, TODAY)
    assert "until" not in got["draft"]
    got, _ = SG().offer_of(sug(until="2029-01-01"), GOAL, TODAY)
    assert "until" not in got["draft"]
    assert SG().offer_of(sug(kind="remind", every="once", on="not a day", until=None), GOAL, TODAY) == (None, "no_day")


# ---------------------------------------------------------------- the switch
def test_without_the_switch_the_form_and_the_prompt_are_the_measured_ones(app, monkeypatch):
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")
    from mvp import brainwire as BW
    from mvp.brain import loop as BL
    assert "suggest" not in BL.give_answer_schema()["properties"] and BW.prompt_version() == "brain_v10"
    code, _h, ev = chat(app, prompt=GOAL, steps=[READ, [ga(LEAD, suggest=sug())]])
    assert code == 200 and "task.offer" not in kinds(ev) and kinds(ev)[-1] == "done"


def test_with_it_the_form_has_the_field_and_the_prompt_is_the_new_one(offers):
    from mvp import brainwire as BW
    from mvp.brain import loop as BL
    schema = BL.give_answer_schema()
    assert "suggest" in schema["properties"] and "suggest" in schema["required"]
    assert BW.prompt_version() == "brain_v11" and "suggest is an offer of a task" in BW.system_text()


# ---------------------------------------------------------------- through a turn
def test_an_offer_goes_under_the_answer_and_nothing_is_set_up(offers):
    code, _h, ev = chat(offers, prompt=GOAL, steps=[READ, [ga(LEAD, suggest=sug())]])
    k = kinds(ev)
    assert code == 200 and k.count("task.offer") == 1 and k[-1] == "done"
    assert k.index("task.offer") > max(n for n, x in enumerate(k) if x == "text")
    offer = ev[k.index("task.offer")]["offer"]
    assert offer["about"] == ABOUT and offer["draft"]["until"] == "2026-12-18"
    said = " ".join(e["text"] for e in ev if e["type"] == "text")
    assert "Want a" not in said and "Watercolor portrait lesson 1" in said    # the answer is the answer
    assert json.loads(req(offers, "GET", "/app/rules")[2])["rules"] == []     # nothing was made
    # the turn is kept with its offer, so the card is there when the chat is opened again
    turns = json.loads(req(offers, "GET", f"/app/workspace/chats/{ev[0]['chatId']}/turns")[2])["turns"]
    kept = [t for t in turns if t.get("offer")]
    assert len(kept) == 1 and kept[0]["offer"] == offer


def test_saving_the_draft_is_the_yes_and_the_task_ends_after_its_last_day(offers):
    _c, _h, ev = chat(offers, prompt=GOAL, steps=[READ, [ga(LEAD, suggest=sug())]])
    d = next(e for e in ev if e["type"] == "task.offer")["offer"]["draft"]
    body = dict(d, id="task_s1", permission="manual", projectId=None)
    code, _h, raw = req(offers, "POST", "/app/rules", body)
    made = json.loads(raw)["rule"]
    assert code == 200 and made["status"] == "active" and made["until"] == "2026-12-18" and made["text"] == d["text"]
    tasks, person = offers["ch"].rules.tasks, {"handle": H, "timezone": "UTC"}
    row = tasks.row(H, "task_s1")
    assert tasks._next(person, row, datetime(2026, 12, 17, 12, tzinfo=timezone.utc)).startswith("2026-12-18T")
    assert tasks._next(person, row, datetime(2026, 12, 18, 12, tzinfo=timezone.utc)) is None
    # a last day that has passed, or is no day, is refused; null takes it away
    assert req(offers, "PATCH", "/app/rules/task_s1", {"until": "2026-11-01"})[0] == 422
    assert req(offers, "PATCH", "/app/rules/task_s1", {"until": "2026-13-45"})[0] == 400
    code, _h, raw = req(offers, "PATCH", "/app/rules/task_s1", {"until": None})
    assert code == 200 and "until" not in json.loads(raw)["rule"]


def test_a_reminders_draft_is_a_task_the_server_takes_at_nine_their_time(offers):
    remind = sug(kind="remind", every="once", on="2026-12-15", until=None)
    _c, _h, ev = chat(offers, prompt=GOAL, steps=[READ, [ga(LEAD, suggest=remind)]])
    offer = next(e for e in ev if e["type"] == "task.offer")["offer"]
    assert offer["kind"] == "remind" and "until" not in offer["draft"]
    code, _h, raw = req(offers, "POST", "/app/rules", dict(offer["draft"], id="task_r1", permission="manual",
                                                           projectId=None))
    made = json.loads(raw)["rule"]
    tz = offers["bot"].store.person(H).get("timezone") or "UTC"
    from zoneinfo import ZoneInfo
    nxt = datetime.fromisoformat(made["nextRunAt"].replace("Z", "+00:00")).astimezone(ZoneInfo(tz))
    assert code == 200 and made["status"] == "active" and (nxt.date().isoformat(), nxt.hour) == ("2026-12-15", 9)


def test_a_last_day_is_refused_while_the_switch_is_off(app, monkeypatch):
    monkeypatch.setenv("MVP_TASKS", "1")
    body = {"id": "task_u1", "kind": "task", "title": "T", "text": "what did I save this week?",
            "when": {"type": "schedule", "cron": "0 9 * * *"}, "permission": "manual", "projectId": None}
    code, _h, raw = req(app, "POST", "/app/rules", dict(body, until="2026-12-18"))
    assert code == 422 and "no last day" in json.loads(raw)["error"]
    assert req(app, "POST", "/app/rules", body)[0] == 200


@pytest.mark.parametrize("prompt,raw", [
    (GOAL, sug(about="a cheaper flight to Lisbon")),                           # not their words
    ("any watercolor ideas in my saves? remind me about " + ABOUT, sug()),     # they asked for it
    (GOAL, None),                                                              # the model offered nothing
])
def test_no_offer_goes_out_when_code_drops_it(offers, prompt, raw):
    code, _h, ev = chat(offers, prompt=prompt, steps=[READ, [ga(LEAD, suggest=raw)]])
    assert code == 200 and "task.offer" not in kinds(ev) and kinds(ev)[-1] == "done"
    assert any(e["type"] == "text" for e in ev)                               # the answer still goes out


def test_no_offer_where_the_app_cannot_make_a_task(app, monkeypatch):
    monkeypatch.setenv("MVP_BRAIN_SUGGEST", "1")                              # MVP_TASKS is off
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")
    code, _h, ev = chat(app, prompt=GOAL, steps=[READ, [ga(LEAD, suggest=sug())]])
    assert code == 200 and "task.offer" not in kinds(ev)
