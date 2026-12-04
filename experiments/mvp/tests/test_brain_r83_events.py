"""mvp83 (app-branch C-B6, C-B9): the stream's context note and rule card; a source in the person's own words."""
import json
import os
import sys
from types import SimpleNamespace

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, app, call, chat, ga, tu  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r69_rules import ONCE, rules, turn  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402


def test_what_an_answer_changed_in_the_context_is_an_event_after_the_answer_with_the_lines_id(app):
    edits = [tu("update_context", {"action": "add", "text": "Is planning a watercolor series", "section": "direction"}),
             tu("search", {"query": "watercolor ideas"})]
    code, _h, ev = chat(app, steps=[edits, [ga(LEAD)]])
    kinds = [e["type"] for e in ev]
    assert kinds[-1] == "done" and kinds.count("context") == 1 and "rule.confirm" not in kinds
    assert kinds.index("context") > max(n for n, k in enumerate(kinds) if k == "text")
    line = json.loads(call(app, "/app/context")[2])["lines"][0]
    (note,) = ev[kinds.index("context")]["changes"]
    assert note == {"action": "added", "text": "Is planning a watercolor series", "lineId": line["id"]}
    code, _h, ev2 = chat(app, chat_id=ev[0]["chatId"])                   # a turn that changes nothing has no note
    assert "context" not in [e["type"] for e in ev2]


def test_a_rule_left_waiting_by_a_turn_is_a_card_whose_start_is_the_yes(app):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ONCE
    out = turn(app, "remind me in 2 hrs to take the laundry out", "manual")
    kinds = [e["type"] for e in out]
    assert kinds[-1] == "done" and kinds.count("rule.confirm") == 1
    card = out[kinds.index("rule.confirm")]["rule"]
    (d,) = rules(app)
    assert card["id"] == d["id"] and card["title"] == d["title"] and card["when"] == d["when"]
    assert "take the laundry out" in card["preview"]
    assert app["bot"].store.rules(H) == []                               # nothing runs before the yes
    from mvp.tests.test_brain_r61_app_api import ASK
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ASK
    out2 = turn(app, "what did I save about watercolor?", "manual", chat_id="chat_2")
    assert "rule.confirm" not in [e["type"] for e in out2]               # the same waiting rule is no new card
    assert any(e["type"] == "text" for e in out2)                        # the chat answered, as usual
    (d2,) = rules(app)
    assert d2["id"] == card["id"] and d2["status"] == "draft"            # "Not now": it still waits
    code, _h, raw = req(app, "PATCH", f"/app/rules/{card['id']}", {"status": "active"})
    assert code == 200, raw
    assert json.loads(raw)["rule"]["id"] == card["id"] and len(app["bot"].store.rules(H)) == 1


def test_a_source_is_marked_as_their_words_only_when_every_cited_line_is_theirs():
    from mvp.brain import sources as S
    from mvp.channels.app import cite_of, context_notes
    sheet = {"about": [{"text": "Cooks on weeknights", "source": "said"}, {"text": "Likes pasta", "source": "assistant"}],
             "from_history": [{"text": "Watches cooking"}]}
    led = {"r0": SimpleNamespace(sheet=sheet)}
    assert S._own_words(led, "r0", "r0.about[0].text") is True
    assert S._own_words(led, "r0", "r0.about[1].text") is False
    assert S._own_words(led, "r0", "r0.from_history[0].text") is False
    assert S._own_words(led, "r0", "r0.about[9].text") is False
    old = {"r0": SimpleNamespace(sheet={"about": [{"text": "x", "by": "you"}, {"text": "y", "by": "assistant"}]})}
    assert S._own_words(old, "r0", "r0.about[0].text") and not S._own_words(old, "r0", "r0.about[1].text")
    src = {"kind": "context", "what": "your personal context"}
    assert "verbatim" not in cite_of(src)
    assert cite_of(dict(src, verbatim=True)) == {"kind": "personal", "title": "your personal context", "verbatim": True}
    assert "verbatim" not in cite_of({"kind": "count", "what": "your history", "verbatim": True})
    assert context_notes([{"action": "added", "text": "a", "section": "About", "lineId": "ln_1"}, {"action": "x", "text": "b"},
                          {"action": "changed", "text": "c", "to": "d"}, "junk"]) == [
        {"action": "added", "text": "a", "lineId": "ln_1"}, {"action": "changed", "text": "c", "to": "d"}]


def test_their_words_reach_the_apps_chip_through_a_real_turn_and_the_assistants_line_does_not(smart):
    from mvp.brain import notes as NT
    from mvp.channels.app import answer_events
    from mvp.tests.test_brain_r36_wire import OCT, OCT_Q, TRUE_LEAD, send
    from mvp.tests.test_brain_tools import NOW
    NT.set_text(smart["bot"].store, H, "I am learning to cook and want quick dinners.\nI prefer short videos.", None, NOW)
    got = []
    smart["ch"].send_meta = lambda h, meta: got.append(meta)
    point = 'You wrote that you "prefer short videos"[r0.about[1].text], so start with the shortest ones.'
    _o, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], [ga(TRUE_LEAD, [point])]])
    assert d["decision"] == "sent", d["reason"]
    ev, _m = answer_events([{"dir": "out", "text": "", "meta": got[0]}])
    chips = [s for e in ev if e["type"] == "cite" for c in e["citations"] for s in c["sources"]]
    assert [s for s in chips if s.get("verbatim")] == [{"kind": "personal", "title": "your personal context",
                                                        "verbatim": True}]
    # a second answer that also rests on a line the assistant wrote there: not their words alone
    note = "Mostly watches cooking channels"
    assert NT.ai_apply(smart["bot"].store, H, [{"action": "add", "text": note, "section": "about"}], NOW)
    sheet = NT.context_sheet(smart["bot"], {"handle": H})
    k = next(n for n, x in enumerate(sheet["about"]) if x["by"] == "assistant")
    point2 = f'Your context says you mostly watch cooking channels[r0.about[{k}].text].'
    got.clear()
    _o, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], [ga(TRUE_LEAD, [point, point2])]])
    assert d["decision"] == "sent", d["reason"]
    ev, _m = answer_events([{"dir": "out", "text": "", "meta": got[0]}])
    assert not [s for e in ev if e["type"] == "cite" for c in e["citations"] for s in c["sources"] if s.get("verbatim")]
