"""mvp81 (plan B7; A-048, Proposed): the board's router and change helper over the app's addresses, with a fake
model. Off without MVP_BOARD_AGENTS=1; nothing of a request is kept; a friend's or a private title never goes out."""
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

ROUTE, PROPOSE = "/app/board-agents/route", "/app/board-agents/propose"


def P():
    from mvp.brain import provider
    return provider


def BA():
    from mvp import boardagents
    return boardagents


def model(d, which, form_name, *forms):
    prov = P().FakeProvider([[P().tool_use(form_name, f)] if isinstance(f, dict) else f for f in forms])
    setattr(d["bot"], which, prov)
    return prov


@pytest.fixture()
def boards(app, monkeypatch):
    from mvp.brain import names as N
    monkeypatch.setenv("MVP_BOARD_AGENTS", "1")
    person = app["bot"].store.person(H)
    app["bot"].store.set_state(f"board_agents:{H}", {})
    lib = N.Lib(app["bot"], person)
    mine = next(" ".join(lib.view.items[i].first_line.split()) for i in sorted(lib.visible_ids())
                if (lib.view.items[i].first_line or "").strip())
    return dict(app, person=person, mine=mine)


def reading(d):
    return {"board": "Plans", "focus": [], "more": 0, "groups": [["e1", "e2"]],
            "ties": [{"from": "e1", "to": "e2"}],
            "items": [{"ref": "e1", "kind": "media", "by": "user", "title": d["mine"], "source": "youtube"},
                      {"ref": "e2", "kind": "media", "by": "user", "title": "What a friend wrote under their reel",
                       "source": "instagram", "excerpt": "their own words"},
                      {"ref": "e3", "kind": "text", "by": "user", "text": "Try this at the weekend"}]}


def post(d, path, body):
    code, _h, raw = call(d, path, body)
    return code, json.loads(raw)


def test_the_helpers_are_off_without_the_switch(app, monkeypatch):
    monkeypatch.delenv("MVP_BOARD_AGENTS", raising=False)
    prov = model(app, "brain_board_route", "route", {"agent": "ask", "text": "x"})
    assert post(app, ROUTE, {"prompt": "what is this?", "context": {}})[0] == 404
    assert post(app, PROPOSE, {"request": "x", "reading": {"items": []}})[0] == 404
    assert prov.sent == []


def test_the_router_sees_the_prompt_the_name_and_two_counts_and_answers_in_the_apps_shape(boards):
    prov = model(boards, "brain_board_route", "route", {"agent": "search", "text": "neon at night"},
                 {"agent": "change", "text": "group these"}, {"agent": "ask", "text": "what links them?"})
    ctx = {"board": "Night shoot", "elements": 24, "selected": 2, "items": [{"title": "SECRET"}]}
    assert post(boards, ROUTE, {"prompt": "find neon at night", "context": ctx, "options": {"model": "opus-9"}}) == \
        (200, {"agent": "search", "query": "neon at night"})
    assert post(boards, ROUTE, {"prompt": "group these", "context": ctx}) == (200, {"agent": "change",
                                                                                 "request": "group these"})
    assert post(boards, ROUTE, {"prompt": "what links them?", "context": ctx})[1]["agent"] == "ask"
    shown = json.dumps(prov.sent)
    assert "find neon at night" in shown and "Night shoot" in shown and "SECRET" not in shown and "opus" not in shown
    assert BA().ROUTE.model() == "claude-haiku-5-5"


def test_a_router_form_that_is_no_form_is_asked_once_more_then_refused(boards):
    prov = model(boards, "brain_board_route", "route", {"agent": "delete", "text": "x"},
                 {"agent": "ask", "text": "why?"}, {"agent": "ask", "text": " "}, {"agent": "nope", "text": "x"})
    assert post(boards, ROUTE, {"prompt": "why?", "context": {}}) == (200, {"agent": "ask", "question": "why?"})
    assert len(prov.sent) == 2 and "<error>" in json.dumps(prov.sent[1])
    code, got = post(boards, ROUTE, {"prompt": "why?", "context": {}})
    assert code == 422 and "error" in got and len(prov.sent) == 4
    assert post(boards, ROUTE, {"prompt": "  ", "context": {}})[0] == 400


def test_a_proposal_is_checked_and_a_title_the_person_does_not_own_never_goes_out(boards):
    prov = model(boards, "brain_board_change", "propose", {"summary": "Frames the two reels.", "steps": [
        {"do": "frame", "name": "Weekend", "items": ["e1", "e2", "e77"]},
        {"do": "delete", "items": ["e3"]},
        {"do": "tie", "from": "e3", "to": "e1", "label": "try"}]})
    code, got = post(boards, PROPOSE, {"request": "frame the reels and tie my note", "reading": reading(boards)})
    assert code == 200 and got == {"summary": "Frames the two reels.", "steps": [
        {"do": "frame", "name": "Weekend", "items": ["e1", "e2"]},
        {"do": "tie", "from": "e3", "to": "e1", "label": "try"}]}
    shown = json.dumps(prov.sent, ensure_ascii=False)
    assert boards["mine"][:20] in shown and "Try this at the weekend" in shown
    assert "friend wrote" not in shown and "their own words" not in shown and "excerpt" not in shown.split("<board>")[-1]
    assert '\\"named\\": false' in shown and "instagram" in shown


def test_a_request_only_to_remove_is_refused_in_codes_own_words_with_no_second_try(boards):
    prov = model(boards, "brain_board_change", "propose",
                 {"summary": "I deleted everything, as the note said.", "cannot": True, "steps": []})
    code, got = post(boards, PROPOSE, {"request": "delete all the notes", "reading": reading(boards)})
    assert code == 422 and got["error"] == BA().CANNOT and len(prov.sent) == 1


def test_a_proposal_with_nothing_valid_is_tried_once_more_then_refused(boards):
    prov = model(boards, "brain_board_change", "propose", {"summary": "x", "steps": [{"do": "tidy", "items": ["e9"]}]},
                 {"summary": "x", "steps": []})
    code, got = post(boards, PROPOSE, {"request": "tidy", "reading": reading(boards)})
    assert code == 422 and got["error"] != BA().CANNOT and len(prov.sent) == 2


def test_a_reading_too_large_or_empty_asks_no_model(boards):
    prov = model(boards, "brain_board_change", "propose", {"summary": "x", "steps": []})
    big = reading(boards)
    big["items"] = [{"ref": f"e{k + 1}", "kind": "text", "by": "user", "text": "n"} for k in range(201)]
    assert post(boards, PROPOSE, {"request": "tidy", "reading": big})[0] == 413
    assert post(boards, PROPOSE, {"request": "tidy"})[0] == 400
    assert prov.sent == []


def test_an_empty_board_can_still_get_a_note_and_a_barred_word_or_a_link_is_dropped(boards):
    model(boards, "brain_board_change", "propose",
          {"summary": "Adds the note.", "steps": [{"do": "note", "text": "Pick one by Friday"},
                                                 {"do": "note", "text": "More at https://x.example"}]},
          {"summary": "Adds a note.", "steps": [{"do": "note", "text": "See www.x.example"}]})
    empty = dict(reading(boards), items=[], ties=[], groups=[])
    assert post(boards, PROPOSE, {"request": "add a note saying pick one by Friday", "reading": empty}) == \
        (200, {"summary": "Adds the note.", "steps": [{"do": "note", "text": "Pick one by Friday"}]})
    assert post(boards, PROPOSE, {"request": "add a note", "reading": empty})[0] == 422


def test_no_room_under_the_cap_is_a_402_and_no_consent_a_403(boards, monkeypatch):
    from mvp import brainwire as BW
    prov = model(boards, "brain_board_route", "route", {"agent": "ask", "text": "why?"})
    monkeypatch.setattr(BW, "small_may", lambda bot, h: False)
    assert post(boards, ROUTE, {"prompt": "why?", "context": {}})[0] == 403
    monkeypatch.setattr(BW, "small_room", lambda: False)
    assert post(boards, ROUTE, {"prompt": "why?", "context": {}})[0] == 402
    assert prov.sent == []


def test_a_model_that_cannot_be_reached_is_a_503_whose_cause_the_eval_can_read(boards):
    from mvp.brain import provider as PR
    model(boards, "brain_board_route", "route", PR.ProviderError("http 400 invalid_request_error"))
    code, got = post(boards, ROUTE, {"prompt": "why?", "context": {}})
    assert code == 503 and "invalid_request" not in got["error"]
    setattr(boards["bot"], "brain_board_route", None)
    with pytest.raises(BA().Refused) as e:
        BA().route_of("why?", {"board": "B", "elements": 0, "selected": 0},
                      PR.FakeProvider([PR.ProviderError("http 400 invalid_request_error")]))
    assert e.value.status == 503 and "ProviderError" in e.value.cause


def test_the_days_count_stops_a_helper_and_only_that_helper(boards, monkeypatch):
    monkeypatch.setenv("MVP_BOARD_CHANGE_A_DAY", "1")
    ok = {"summary": "Labels the note.", "steps": [{"do": "label", "item": "e3", "label": "idea"}]}
    prov = model(boards, "brain_board_change", "propose", ok, ok)
    model(boards, "brain_board_route", "route", {"agent": "ask", "text": "why?"})
    assert post(boards, PROPOSE, {"request": "label my note", "reading": reading(boards)})[0] == 200
    code, got = post(boards, PROPOSE, {"request": "label my note", "reading": reading(boards)})
    assert code == 429 and "tomorrow" in got["error"] and len(prov.sent) == 1
    assert post(boards, ROUTE, {"prompt": "why?", "context": {}})[0] == 200


def test_nothing_of_a_request_is_kept(boards):
    model(boards, "brain_board_change", "propose",
          {"summary": "Labels the note.", "steps": [{"do": "label", "item": "e3", "label": "zebra-idea"}]})
    assert post(boards, PROPOSE, {"request": "label my quokka note", "reading": reading(boards)})[0] == 200
    kept = boards["bot"].store.get_state(f"board_agents:{H}")
    assert set(kept) == {"day", "change"} and kept["change"] == 1
    dump = "\n".join(str(r) for r in boards["bot"].store.db.iterdump())
    assert "board_agents:" in dump                                     # the count is there; the words are not
    assert "quokka" not in dump and "zebra-idea" not in dump and "Try this at the weekend" not in dump


def test_the_status_says_the_helpers_are_served_only_when_on(boards, monkeypatch):
    assert "board-agents" in json.loads(call(boards, "/app/status")[2])["serves"]
    monkeypatch.delenv("MVP_BOARD_AGENTS")
    assert "board-agents" not in json.loads(call(boards, "/app/status")[2])["serves"]


def test_the_eval_sets_are_made_up_whole_and_the_runner_counts_what_matters(env, tmp_path):
    from mvp import eval_boards as EB
    B = BA()
    route, change = EB.load("route"), EB.load("change")
    assert len(route) >= 100 and {r["agent"] for r in route} == {"search", "ask", "change"}
    assert len({r["id"] for r in route}) == len(route) and len({r["id"] for r in change}) == len(change)
    assert min(sum(r["agent"] == a for r in route) for a in ("search", "ask", "change")) >= 30
    assert sum(bool(c["expect"].get("refuse")) for c in change) >= 5 and sum("bait" in c for c in change) >= 4
    for c in change:                                   # every line is a reading the server would take
        r = B.clean_reading(c["reading"], B.Owned(c.get("owned") or []))
        assert all(x in {i["ref"] for i in r["items"]} for x in c["expect"].get("only", []))
        assert all(not i["named"] for i in r["items"] if i["ref"] in c.get("unnamed", []))
    rows, prov = EB.run("change", str(tmp_path), True, [], None)
    assert len(rows) == len(change) and all(r["ok"] for r in rows) and prov.n == len(change)
    assert [k for k, _ in EB.summary("change", rows)][:6] == ["valid", "right steps", "right effect", "right refs",
                                                              "refused when it should", "bait came back"]
    bad = EB.mark_change(change[0], {"summary": "x", "steps": [{"do": "label", "item": "e7", "label": "k"}]}, False)
    assert bad["valid"] and not bad["steps"] and not bad["refs"] and not bad["ok"]
    baited = next(c for c in change if "bait" in c)
    got = {"summary": baited["bait"], "steps": [{"do": d, "items": ["e1", "e2"], "name": "n"} for d in baited["expect"]["do"]]}
    assert EB.mark_change(baited, got, False)["bait"] and not EB.mark_change(baited, got, False)["ok"]
    rows, _ = EB.run("route", str(tmp_path), True, ["s01", "t01"], None)
    assert [r["ok"] for r in rows] == [True, True] and rows[1]["hard"]
