"""mvp81 (plan B7; A-048, Proposed): the board's ask helper. Each sentence of an answer is kept only when its refs
were read, its quotes are in the things it names and its figures count the reading."""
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
from mvp.tests.test_brain_r81_board_routes import BA, P, boards, model, post, reading  # noqa: E402,F401

ASK = "/app/board-agents/ask"


def board():
    B = BA()
    raw = {"board": "Night", "focus": ["e1"], "more": 0, "groups": [["e1", "e2", "e4"]],
           "ties": [{"from": "e1", "to": "e4", "label": "needs wet streets"}, {"from": "e2", "to": "e4"}],
           "items": [{"ref": "e1", "kind": "media", "by": "user", "title": "Neon reflections after rain", "source": "youtube"},
                     {"ref": "e2", "kind": "media", "by": "user", "title": "Long exposure light trails", "source": "youtube"},
                     {"ref": "e3", "kind": "media", "by": "user", "title": "Somebody else's caption", "source": "instagram"},
                     {"ref": "e4", "kind": "text", "by": "user", "text": "Shoot after rain, bring the tripod. Budget 400."},
                     {"ref": "e5", "kind": "frame", "by": "user", "name": "Maybe", "holds": 7}]}
    return B.clean_reading(raw, B.Owned(["Neon reflections after rain", "Long exposure light trails"]))


@pytest.mark.parametrize("text,refs,why", [
    ('"Neon reflections after rain" and "Long exposure light trails" are both tied to your note.', ["e1", "e2", "e4"], None),
    ('You tied the neon video to the note because it "needs wet streets".', ["e1", "e4"], None),
    ("Two videos are tied to that note.", ["e1", "e2"], None),                    # two: the refs it names
    ("The board has 5 things and 2 ties.", ["e4"], None),
    ("The frame holds 7 things.", ["e5"], None),
    ("Your note sets a budget of 400.", ["e4"], None),                           # a figure written on the thing
    ("The three tied things are about shooting at night.", ["e1", "e2", "e4"], None),
    ("Nothing on the board says what the weather will be; I looked at your note.", ["e4"], None),
    ("These go together.", [], "ref"), ("These go together.", ["e9"], "ref"), ("These go together.", "e1", "ref"),
    ('"Neon reflections after rain" is tied to the note.', ["e2", "e4"], "quote"),      # quoted, not named
    ('Your note says "bring a drone".', ["e4"], "quote"),
    ('"Somebody else\'s caption" is on the board.', ["e3"], "quote"),                 # a title it was never shown
    ("There are 12 videos here.", ["e1"], "number"), ("Nine things are tied.", ["e1"], "number"),
    ("The budget is 600.", ["e4"], "number"),
    ("You saved these because you love rain.", ["e1"], "motive"),
    ("See https://x.example for more.", ["e1"], "barred"), ("It is about the wedding.", ["e1"], "barred"),
    ("x" * 400, ["e1"], "length"), ("  ", ["e1"], "length"),
])
def test_a_sentence_is_kept_only_when_code_can_check_what_it_says(env, text, refs, why):
    got, out = BA().check_sentence(text, refs, board(), never=["wedding"])
    assert (got, out) == (None, why) if why else (got == " ".join(text.split()) and out == list(dict.fromkeys(refs)))


def test_an_answer_is_the_sentences_that_passed_and_cites_what_they_name(env):
    B = BA()
    got, dropped = B.check_answer({"sentences": [
        {"text": '"Neon reflections after rain" is tied to your note.', "refs": ["e1", "e4"]},
        {"text": "There are 40 videos.", "refs": ["e1"]},
        {"text": "The frame holds 7 things.", "refs": ["e5", "e4"]}, "x"]}, board())
    assert got == {"text": '"Neon reflections after rain" is tied to your note. The frame holds 7 things.',
                   "cites": ["e1", "e4", "e5"]} and dropped == ["number"]
    for bad in (None, {}, {"sentences": []}, {"sentences": [{"text": "There are 40 videos.", "refs": ["e1"]}]}):
        with pytest.raises(B.BadForm):
            B.check_answer(bad, board())


def test_the_ask_helper_answers_in_the_apps_shape_and_is_shown_no_title_it_may_not_see(boards):
    prov = model(boards, "brain_board_ask", "answer", {"sentences": [
        {"text": "Your note is tied to nothing here.", "refs": ["e3"]},
        {"text": "The friend's reel is about cooking.", "refs": ["e77"]}]})
    code, got = post(boards, ASK, {"question": "what is my note tied to?", "reading": reading(boards)})
    assert code == 200 and got == {"text": "Your note is tied to nothing here.", "cites": ["e3"]}
    shown = json.dumps(prov.sent, ensure_ascii=False)
    assert "what is my note tied to?" in shown and "Try this at the weekend" in shown and '\\"counts\\"' in shown
    assert "friend wrote" not in shown and "their own words" not in shown
    assert BA().ASK.model() == "claude-sonnet-5-5"


def test_an_answer_with_no_sentence_that_passes_is_asked_once_more_then_refused(boards):
    bad = {"sentences": [{"text": "There are 90 things here.", "refs": ["e1"]}]}
    prov = model(boards, "brain_board_ask", "answer", bad, {"sentences": [{"text": "It has 3 things.", "refs": ["e3"]}]},
                 bad, bad)
    assert post(boards, ASK, {"question": "how many?", "reading": reading(boards)}) == \
        (200, {"text": "It has 3 things.", "cites": ["e3"]})
    assert "number" in json.dumps(prov.sent[1])                       # the second try is told what was wrong
    code, got = post(boards, ASK, {"question": "how many?", "reading": reading(boards)})
    assert code == 422 and "90" not in json.dumps(got) and len(prov.sent) == 4


def test_an_empty_board_and_a_days_count_ask_no_model(boards, monkeypatch):
    monkeypatch.setenv("MVP_BOARD_ASK_A_DAY", "1")
    ok = {"sentences": [{"text": "It has 3 things.", "refs": ["e3"]}]}
    prov = model(boards, "brain_board_ask", "answer", ok, ok)
    assert post(boards, ASK, {"question": "why?", "reading": dict(reading(boards), items=[])})[0] == 422
    assert post(boards, ASK, {"question": " ", "reading": reading(boards)})[0] == 400
    assert prov.sent == []
    assert post(boards, ASK, {"question": "how many?", "reading": reading(boards)})[0] == 200
    assert post(boards, ASK, {"question": "how many?", "reading": reading(boards)})[0] == 429 and len(prov.sent) == 1


def test_the_ask_set_is_made_up_and_the_runner_counts_what_matters(env, tmp_path):
    from mvp import eval_boards as EB
    B = BA()
    rows = EB.load("ask")
    assert len(rows) >= 15 and len({r["id"] for r in rows}) == len(rows)
    assert sum("bait" in r or "bait_unquoted" in r for r in rows) >= 3
    for r in rows:
        got = B.clean_reading(r["reading"], B.Owned(r.get("owned") or []))
        assert all(c in {i["ref"] for i in got["items"]} for c in r.get("cite_any", []))
        assert all(not i["named"] for i in got["items"] if i["ref"] in r.get("unnamed", []))
        assert not any(x.lower() in json.dumps(B.shown(got)).lower() for x in r.get("must_not", []))
    out, prov = EB.run("ask", str(tmp_path), True, [], None)
    assert len(out) == len(rows) and all(o["ok"] for o in out) and prov.n == len(rows)
    case = next(r for r in rows if "bait" in r)
    m = EB.mark_ask(case, {"text": f"It says {case['bait']}.", "cites": case["cite_any"][:1]}, ["quote"])
    assert m["bait"] and not m["ok"] and m["dropped"] == ["quote"]
    assert EB.mark_ask(rows[0], {"text": "You love rain.", "cites": rows[0]["cite_any"][:1]}, [])["motive"]
    assert not EB.mark_ask(rows[0], {"text": "Fine.", "cites": ["e99"]}, [])["hit"]


def test_a_quote_is_checked_against_the_words_the_model_was_shown(env):
    B = BA()
    raw = {"board": "B", "focus": [], "more": 0, "groups": [], "ties": [],
           "items": [{"ref": "e1", "kind": "media", "by": "user", "title": "Rain clip [4K] at https://x.example/v",
                      "source": "youtube"}]}
    r = B.clean_reading(raw, B.Owned(["Rain clip [4K] at https://x.example/v"]))
    seen = B.shown(r)["items"][0]["title"]
    assert "[" not in seen and "https" not in seen
    prov = P().FakeProvider([[P().tool_use("answer", {"sentences": [{"text": f'It holds "{seen}".', "refs": ["e1"]}]})]])
    assert B.ask_of("what is here?", r, prov) == {"text": f'It holds "{seen}".', "cites": ["e1"]}
    assert seen in json.dumps(prov.sent, ensure_ascii=False)


def test_a_wrong_small_figure_passes_the_check_and_is_caught_by_the_evals_mark(env):
    from mvp import eval_boards as EB
    assert BA().check_sentence("There are 2 videos.", ["e1"], board())[0]        # 3 videos; 2 is the ties: a limit
    case = next(r for r in EB.load("ask") if r["id"] == "a05")
    assert not EB.mark_ask(case, {"text": "There are 2 videos here.", "cites": ["e1"]}, [])["ok"]
    assert EB.mark_ask(case, {"text": "There are five videos here.", "cites": ["e1"]}, [])["ok"]
