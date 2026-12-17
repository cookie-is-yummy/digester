"""mvp64: the chat core's personal context document reads and writes the app's context (appstore/notes_port.py).
Made-up lines only; no model call."""
import json
import os
import sys
from datetime import date, datetime, timedelta, timezone

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, call, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r36_wire import OCT, OCT_Q, TRUE_LEAD, ga, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import DOC, smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import call as http  # noqa: E402
from mvp.tests.test_brain_r61_app_api import chat as app_chat  # noqa: E402
from mvp.tests.test_brain_r62_appstore import kept  # noqa: E402,F401

T = date(2026, 11, 30)
NOON = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)
EV = [{"kind": "chat", "id": "chat_7"}]
_n = [0]


def chg(*parts):
    _n[0] += 1
    return {"changeId": f"change_n{_n[0]}", "at": "2026-11-30T12:00:00.000Z", "changes": list(parts)}


def add(lid, text, section="about", position="a0", project=None):
    return {"type": "line.add", "line": {"id": lid, "section": section, "text": text, "position": position,
                                         "projectId": project}}


@pytest.fixture()
def ported(brain, kept):
    """The chat core's bot with the app's context as its document's one copy."""
    from mvp.appstore import notes_port
    ctx = kept["sv"].context
    clock = [NOON.timestamp()]
    ctx.clock = lambda: clock[0]
    st = brain["bot"].store
    ctx.seed = notes_port.seed_from(st, ctx.clock)   # the test's day, not the real one
    port = notes_port.NotesPort(ctx, lambda h: EV)
    return {"brain": brain, "bot": brain["bot"], "st": st, "ctx": ctx, "port": port, "clock": clock,
            "on": lambda: setattr(st, "context_port", port)}


def sheet(p, now=NOON):
    from mvp.brain import notes as NT
    got = NT.context_sheet(p["bot"], {"handle": H}, now)
    return {k: got[k] for k in NT.SECTIONS}


def test_a_document_kept_the_older_way_reads_the_same_once_it_is_the_apps(ported):
    """Stands in for the before/after eval a prompt change would need: what the model is shown does not change."""
    from mvp.brain import notes as NT
    p, st = ported, ported["st"]
    NT.set_text(st, H, DOC, None, T)
    NT.ai_apply(st, H, [{"action": "add", "text": "Likes quick dinners on weeknights", "section": "about"},
                        {"action": "add", "text": "Is looking for a new pan", "section": "recent"},
                        {"action": "add", "text": "Has a recital", "section": "coming_up", "until": "2026-12-07"},
                        {"action": "add", "text": "Collects fountain pens", "section": "about"}], T)
    NT.never(st, H, "fountain pens")
    before, words, never = sheet(p), sorted(NT.own_words(p["bot"], {"handle": H})), NT.load(st, H)["never"]
    assert before["recent"] and before["coming_up"] and before["about"] and before["direction"]
    p["on"]()
    assert sheet(p) == before
    assert sorted(NT.own_words(p["bot"], {"handle": H})) == words and NT.load(st, H)["never"] == never
    snap = p["ctx"].snapshot(H)
    assert {(x["author"], x["section"]) for x in snap["lines"]} == {
        ("person", "about"), ("person", "working_toward"), ("person", "right_now"), ("ai", "about"),
        ("ai", "right_now")}
    assert all(x["projectId"] is None and x["evidence"] == [] for x in snap["lines"])
    assert not {"A thing that is over", "An old mood"} & {x["text"] for x in snap["lines"]}   # past their time: left
    # a week later the two read the same too: the recent lines and the dated ones have gone from both
    later = NOON + timedelta(days=9)
    p["clock"][0] = later.timestamp()
    after = sheet(p, later)
    del st.context_port
    assert sheet(p, later) == after and after["recent"] == [] and after["coming_up"] == []


def test_their_own_words_kept_from_chat_are_a_stated_line_with_the_chat_as_evidence(ported):
    from mvp.brain import notes as NT
    p, st = ported, ported["st"]
    p["on"]()
    assert NT.person_line(st, H, "I am training for a half marathon", T, "goal") == "I am training for a half marathon"
    assert NT.person_line(st, H, "i am training for a half marathon!", T, "goal") is None       # once
    NT.person_line(st, H, "my knee hurts this week", T, "situation")
    NT.person_line(st, H, "I like short answers", T, "preference")
    lines = {x["text"]: x for x in p["ctx"].snapshot(H)["lines"]}
    goal = lines["I am training for a half marathon"]
    assert (goal["author"], goal["provenance"], goal["writtenBy"], goal["section"]) == (
        "ai", "stated", "chat", "working_toward")           # the AI wrote it down; it never mints a line as theirs
    assert goal["evidence"] == [{"kind": "chat", "id": "chat_7", "verbatim": True}]
    assert lines["I like short answers"]["section"] == "preferences"
    assert lines["my knee hurts this week"]["expiresAt"] == "2026-12-08T00:00:00.001Z"
    got = sheet(p)
    assert got["direction"] == [{"text": "I am training for a half marathon", "by": "you"}]   # word for word theirs
    assert [(x["text"], x["by"], x["age"]) for x in got["recent"]] == [("my knee hurts this week", "you", "today")]
    assert "I like short answers" in NT.own_words(p["bot"], {"handle": H})


def test_the_assistants_lines_are_proposals_and_an_edit_of_the_persons_line_is_only_suggested(ported):
    from mvp.brain import notes as NT
    p, st = ported, ported["st"]
    p["on"]()
    p["ctx"].change(H, chg(add("ctu_a", "Lives in Lisbon"), add("ctu_b", "Vegetarian", "preferences")))
    got = NT.ai_apply(st, H, [
        {"action": "add", "text": "Is learning to bake bread", "section": "direction"},
        {"action": "add", "text": "Has a recital", "section": "coming_up", "until": "2026-12-07"},
        {"action": "add", "text": "Is looking for a new pan"}], T)
    assert [(c["action"], c["section"]) for c in got] == [("added", "Overall direction"), ("added", "Coming up"),
                                                          ("added", "Recent memory")]
    snap = p["ctx"].snapshot(H)
    made = [x for x in snap["lines"] if x["author"] == "ai"]
    assert [(x["section"], x["provenance"], x["expiresAt"], x["evidence"]) for x in made] == [
        ("working_toward", "inferred", None, EV), ("right_now", "inferred", "2026-12-08T00:00:00.000Z", EV),
        ("right_now", "inferred", "2026-12-08T00:00:00.001Z", EV)]
    # a dated line that ends when a recent one would is still read as dated
    assert sheet(p)["coming_up"] == [{"text": "Has a recital", "by": "assistant", "until": "2026-12-07"}]
    assert [x["text"] for x in sheet(p)["recent"]] == ["Is looking for a new pan"]
    # its own line: changed in place; moved to another section: taken out and added there
    got = NT.ai_apply(st, H, [{"action": "replace", "old": "Is learning to bake bread",
                               "text": "Is learning to bake sourdough"},
                              {"action": "replace", "old": "Is looking for a new pan", "text": "Cooks on cast iron",
                               "section": "about"}], T)
    assert [(c["action"], c["to"]) for c in got] == [("changed", "Is learning to bake sourdough"),
                                                    ("changed", "Cooks on cast iron")]
    assert [(x["text"], x["by"]) for x in sheet(p)["about"]] == [
        ("Lives in Lisbon", "you"), ("Cooks on cast iron", "assistant"), ("Vegetarian", "you")]
    # the person's own lines: never changed and never removed by the assistant; they are shown a suggestion
    got = NT.ai_apply(st, H, [{"action": "replace", "old": "Lives in Lisbon", "text": "Lives in Porto"},
                              {"action": "remove", "old": "Vegetarian"}], T)
    assert [{k: v for k, v in c.items() if k != "lineId"} for c in got] == [
        {"action": "suggested", "text": "Lives in Lisbon", "to": "Lives in Porto"},
        {"action": "suggested", "text": "Vegetarian", "to": None}]
    assert all(c["lineId"] for c in got)                              # mvp83: the line each is about
    snap = p["ctx"].snapshot(H)
    assert {"Lives in Lisbon", "Vegetarian"} <= {x["text"] for x in snap["lines"]}
    assert [(s["lineId"], s["op"], s.get("text")) for s in snap["suggestions"]] == [
        ("ctu_a", "update", "Lives in Porto"), ("ctu_b", "remove", None)]
    # the older page's whole-text save and its one undo are refused: the app's context page edits line by line
    assert NT.set_text(st, H, "## About me\n- Replaced\n", None, T) is False and NT.undo(st, H) is False
    assert {"Lives in Lisbon"} <= {x["text"] for x in p["ctx"].snapshot(H)["lines"]}


def test_what_the_app_holds_reaches_the_sheet_as_the_chat_core_reads_it(ported):
    from mvp.brain import notes as NT
    p, st = ported, ported["st"]
    p["on"]()
    p["ctx"].change(H, chg(
        add("ctu_a", "Studies design"), add("ctu_b", "Into film photography", "interests"),
        add("ctu_c", "Building a portfolio", "working_toward"), add("ctu_d", "Moving flats", "right_now"),
        add("ctu_e", "Only about one project", "about", "a1", project="p_1"),
        {"type": "input.set", "markdown": "I answer best to short replies\n\n- Call me by my first name"}))
    p["ctx"].propose(H, [{"op": "add", "section": "right_now", "text": "Has a trip", "provenance": "inferred",
                          "evidence": EV, "expiresAt": "2026-12-03T09:30:00.000Z"},
                         {"op": "add", "section": "right_now", "text": "Already over", "provenance": "inferred",
                          "evidence": EV, "expiresAt": "2026-11-30T09:00:00.000Z"}])
    got = sheet(p)
    assert [(x["text"], x["by"]) for x in got["about"]] == [
        ("Studies design", "you"), ("Into film photography", "you"), ("I answer best to short replies", "you"),
        ("Call me by my first name", "you")]
    assert got["direction"] == [{"text": "Building a portfolio", "by": "you"}]
    assert got["coming_up"] == [{"text": "Has a trip", "by": "assistant", "until": "2026-12-03"}]
    assert [x["text"] for x in got["recent"]] == ["Moving flats"]
    # a line of theirs with no end stays until they end it; the dated one goes on its day
    later = NOON + timedelta(days=40)
    p["clock"][0] = later.timestamp()
    got = sheet(p, later)
    assert [x["text"] for x in got["recent"]] == ["Moving flats"] and got["coming_up"] == []
    # their own text is theirs alone: the assistant's change of it is dropped, not even suggested
    assert NT.ai_apply(st, H, [{"action": "remove", "old": "Call me by my first name"},
                               {"action": "replace", "old": "I answer best to short replies",
                                "text": "Likes long replies"}], later.date()) == []
    snap = p["ctx"].snapshot(H)
    assert snap["userInput"]["markdown"].startswith("I answer best") and snap["suggestions"] == []


def test_never_mention_only_gets_stricter_and_forget_takes_the_whole_document(ported):
    from mvp.brain import notes as NT
    p, st = ported, ported["st"]
    p["on"]()
    p["ctx"].change(H, chg(add("ctu_a", "Went through a breakup with my ex"), add("ctu_b", "Likes the band Exes"),
                           add("ctu_p", "Only about one project", "about", "a3", project="p_1")))
    NT.ai_apply(st, H, [{"action": "add", "text": "Talks about an ex often", "section": "about"}], T)
    assert NT.never(st, H, "my ex") is True and NT.never(st, H, "My  Ex") is True
    snap = p["ctx"].snapshot(H)
    assert [n["text"] for n in snap["neverMention"]] == ["my ex"]
    assert [x["text"] for x in snap["lines"]] == [
        "Went through a breakup with my ex", "Likes the band Exes", "Only about one project",
        "Talks about an ex often"]                                    # theirs stay; "an ex" is not "my ex"
    assert [x["text"] for x in sheet(p)["about"]] == ["Likes the band Exes", "Talks about an ex often"]
    # the app's word match is wider than this module's own (word order, plurals): either one hides a line
    p["ctx"].change(H, chg({"type": "never.add", "entry": {"id": "nvm_2", "text": "band exes"}}))
    assert [x["text"] for x in sheet(p)["about"]] == ["Talks about an ex often"]
    assert NT.ai_apply(st, H, [{"action": "add", "text": "Saw the Exes band live", "section": "about"}], T) == []
    assert NT.person_line(st, H, "my ex and I still talk", T, "situation") is None
    assert NT.never(st, H, "my ex", allow=True) is True and NT.never(st, H, "my ex", allow=True) is False
    said = NT.command(p["bot"], {"handle": H}, "my notes", NOON)
    assert "Talks about an ex often" in said and "Context page" in said and "forget note" not in said
    assert "Only about one project" not in said
    # "forget my notes" takes what the chat core reads; a line about one project stays for its project
    assert NT.forget(st, H) == 3 and NT.forget(st, H, 1) == 0
    assert [x["text"] for x in p["ctx"].snapshot(H)["lines"]] == ["Only about one project"]
    assert [e["by"] for e in p["ctx"].history(H)["entries"][:3]] == ["person"] * 3


def test_without_the_apps_context_the_document_is_kept_as_before(brain):
    from mvp.brain import notes as NT
    st = brain["bot"].store
    assert NT._port(st) is None
    NT.set_text(st, H, DOC, None, T)
    NT.ai_apply(st, H, [{"action": "replace", "old": "I cook most nights", "text": "Cooks most nights"}], T)
    assert [x["by"] for x in NT.lines_of(st, H) if x["text"] == "Cooks most nights"] == ["assistant"]
    assert NT.undo(st, H) is True and st.get_state(NT.STATE.format(h=H))["lines"]


def test_a_chat_of_the_apps_writes_the_context_the_app_reads(app):
    from mvp.brain import notes as NT
    edits = [tu("update_context", {"action": "add", "text": "Is planning a watercolor series",
                                   "section": "direction"}),
             tu("search", {"query": "watercolor ideas"})]
    from mvp.tests.test_brain_r61_app_api import LEAD
    code, _h, ev = app_chat(app, steps=[edits, [ga(LEAD)]])
    assert code == 200 and ev[-1]["type"] == "done"
    chat = ev[0]["chatId"]
    snap = json.loads(http(app, "/app/context")[2])
    assert [(x["text"], x["section"], x["author"], x["evidence"]) for x in snap["lines"]] == [
        ("Is planning a watercolor series", "working_toward", "ai", [{"kind": "chat", "id": chat}])]
    # the person takes it over on the context page; the chat core then reads it as theirs
    line = snap["lines"][0]
    http(app, "/app/context/changes", chg({"type": "line.confirm", "id": line["id"], "newId": "ctu_mine"}))
    got = NT.context_sheet(app["bot"], {"handle": H})
    assert got["direction"] == [{"text": "Is planning a watercolor series", "by": "you"}]


def test_the_tool_tells_the_model_when_its_change_is_only_a_suggestion_or_not_its_to_make(ported):
    p = ported
    p["on"]()
    p["ctx"].change(H, chg(add("ctu_a", "Lives in Lisbon"), {"type": "input.set", "markdown": "Call me by my first name"}))
    p["ctx"].propose(H, [{"op": "add", "section": "about", "text": "Cooks on cast iron", "provenance": "inferred",
                          "evidence": EV}])
    brain = p["brain"]
    r, t = call(brain, "update_context", {"action": "replace", "old": "Lives in Lisbon", "text": "Lives in Porto"})
    assert not r.get("is_error") and "suggestion" in r["note"] and "not changed" in r["note"]
    r, t2 = call(brain, "update_context", {"action": "replace", "old": "Cooks on cast iron", "text": "Cooks on steel"})
    assert not r.get("is_error") and "suggestion" not in r["note"]
    r, t3 = call(brain, "update_context", {"action": "remove", "old": "Call me by my first name"})
    assert r.get("is_error") and "only they change it" in r["error"] and not getattr(t3, "context_edits", None)


def test_the_port_is_only_there_when_the_apps_routes_are_on(smart, monkeypatch):
    from mvp.brain import notes as NT
    from mvp.channels.app import AppChannel
    monkeypatch.delenv("MVP_APP_API", raising=False)
    ch = AppChannel(port=0, serve=False)
    ch.attach(smart["bot"])
    try:
        assert NT._port(smart["bot"].store) is None and ch.kept.context.seed is None
    finally:
        ch.close()
