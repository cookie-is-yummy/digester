"""mvp105 (A-055, A-056): the board's change helper may rewrite, rename, move, recolour and remove, within limits
code keeps; and a proposal not yet accepted can be adjusted by a follow-up. Made-up boards and a fake model."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app  # noqa: E402,F401
from mvp.tests.test_brain_r81_board_routes import BA, PROPOSE, boards, model, post  # noqa: E402,F401


def board(d):
    return {"board": "Trip", "focus": [], "more": 0, "groups": [["e4", "e5"]], "ties": [{"from": "e4", "to": "e5"}],
            "items": [{"ref": "e1", "kind": "frame", "by": "user", "name": "Maybe", "holds": 2},
                      {"ref": "e2", "kind": "media", "by": "user", "title": d["mine"], "source": "youtube", "in": "e1"},
                      {"ref": "e3", "kind": "text", "by": "user", "text": "Pack light", "in": "e1"},
                      {"ref": "e4", "kind": "media", "by": "user", "title": d["mine"], "source": "youtube"},
                      {"ref": "e5", "kind": "text", "by": "user", "text": "Budget: keep it under 400"},
                      {"ref": "e6", "kind": "collection", "by": "user", "name": "Reels", "holds": 14}]}


def test_the_new_steps_are_checked_step_by_step(boards):
    model(boards, "brain_board_change", "propose", {"summary": "Does five things.", "steps": [
        {"do": "rewrite", "item": "e5", "text": "Budget: keep it under 600"},
        {"do": "rewrite", "item": "e4", "text": "a media has no words to rewrite"},
        {"do": "rename", "item": "e1", "name": "Later"},
        {"do": "rename", "item": "e5", "name": "a note has no name"},
        {"do": "move", "items": ["e4", "e1"], "into": "e1"},
        {"do": "move", "items": ["e5"], "beside": "e4"},
        {"do": "move", "items": ["e5"], "into": "e6"},
        {"do": "move", "items": ["e5"], "x": 10, "y": 20},
        {"do": "recolour", "items": ["e5", "e4"], "colour": "Mint"},
        {"do": "recolour", "items": ["e5"], "colour": "#ff0000"},
        {"do": "remove", "items": ["e3", "e99"], "ties": [{"from": "e5", "to": "e4"}, {"from": "e1", "to": "e5"}]},
        {"do": "resize", "items": ["e5"]}]})
    code, got = post(boards, PROPOSE, {"request": "several things", "reading": board(boards)})
    assert code == 200 and got["steps"] == [
        {"do": "rewrite", "item": "e5", "text": "Budget: keep it under 600"},
        {"do": "rename", "item": "e1", "name": "Later"},
        {"do": "move", "items": ["e4"], "into": "e1"},
        {"do": "move", "items": ["e5"], "beside": "e4"},
        {"do": "recolour", "items": ["e5"], "colour": "mint"},
        {"do": "remove", "items": ["e3"], "ties": [{"from": "e5", "to": "e4"}]}]


def test_a_removal_counts_what_a_thing_holds_and_never_takes_the_whole_board(boards):
    B = BA()
    # the frame goes with the two things it holds: three in all
    assert B.taken_with(B.clean_reading(board(boards), B.Owned([])), ["e1"])[1] == 3
    # a collection of 14, none of them read, is over the limit by itself: said in code's words, no second try
    prov = model(boards, "brain_board_change", "propose",
                 {"summary": "Removes the reels.", "steps": [{"do": "remove", "items": ["e6"]}]})
    code, got = post(boards, PROPOSE, {"request": "remove the Reels collection", "reading": board(boards)})
    assert code == 422 and got["error"] == B.TOO_MANY and len(prov.sent) == 1
    # everything that was read: refused, whatever the count
    small = dict(board(boards), items=board(boards)["items"][3:5])
    prov = model(boards, "brain_board_change", "propose",
                 {"summary": "Clears it.", "steps": [{"do": "remove", "items": ["e4", "e5"]}]})
    code, got = post(boards, PROPOSE, {"request": "clear the board", "reading": small})
    assert code == 422 and got["error"] == B.NOT_ALL and len(prov.sent) == 1
    # a step over a limit is left out; the steps beside it stay
    model(boards, "brain_board_change", "propose", {"summary": "Two things.", "steps": [
        {"do": "remove", "items": ["e6"]}, {"do": "rename", "item": "e1", "name": "Later"}]})
    code, got = post(boards, PROPOSE, {"request": "x", "reading": board(boards)})
    assert code == 200 and [s["do"] for s in got["steps"]] == ["rename"]
    # resize and the like are still not changes it can make
    model(boards, "brain_board_change", "propose", {"summary": "", "cannot": True, "steps": []})
    code, got = post(boards, PROPOSE, {"request": "make the note bigger", "reading": board(boards)})
    assert code == 422 and got["error"] == B.CANNOT and "never removes" not in got["error"]


def test_a_rewrite_with_a_link_or_a_barred_word_is_dropped(boards):
    model(boards, "brain_board_change", "propose", {"summary": "Rewrites.", "steps": [
        {"do": "rewrite", "item": "e5", "text": "see https://example.com"},
        {"do": "rename", "item": "e1", "name": "Later"}]})
    code, got = post(boards, PROPOSE, {"request": "x", "reading": board(boards)})
    assert code == 200 and got["steps"] == [{"do": "rename", "item": "e1", "name": "Later"}]


def test_a_follow_up_sends_the_proposal_on_screen_checked_first(boards):
    earlier = {"summary": "Frames them.", "steps": [
        {"do": "frame", "name": "Night shots", "items": ["e4", "e5", "e77"]},
        {"do": "explode", "items": ["e4"]}]}
    prov = model(boards, "brain_board_change", "propose", {"summary": "Frames them as After dark.", "steps": [
        {"do": "frame", "name": "After dark", "items": ["e4", "e5"]}]})
    code, got = post(boards, PROPOSE, {"request": "keep the frame but call it After dark", "reading": board(boards),
                                       "earlier": earlier})
    assert code == 200 and got["steps"] == [{"do": "frame", "name": "After dark", "items": ["e4", "e5"]}]
    sent = json.dumps(prov.sent, ensure_ascii=False)
    assert "<proposed>" in sent and "Night shots" in sent and "e77" not in sent and "explode" not in sent
    # an earlier proposal that fits nothing on the board now: no model is asked
    prov = model(boards, "brain_board_change", "propose", {"summary": "x", "steps": []})
    code, got = post(boards, PROPOSE, {"request": "rename it", "reading": board(boards),
                                       "earlier": {"summary": "x", "steps": [{"do": "label", "item": "e50",
                                                                             "label": "a"}]}})
    assert code == 409 and prov.sent == []


def test_the_prompt_before_stays_selectable_and_only_adds(boards, monkeypatch):
    B = BA()
    monkeypatch.setenv("MVP_BOARD_CHANGE_PROMPT", "board_change_v1")
    assert B.change_entry() is B.CHANGE_V1 and "remove" not in json.dumps(B.CHANGE_TOOL_V1)
    prov = model(boards, "brain_board_change", "propose", {"summary": "Both.", "steps": [
        {"do": "remove", "items": ["e3"]}, {"do": "label", "item": "e5", "label": "money"}]})
    code, got = post(boards, PROPOSE, {"request": "x", "reading": board(boards),
                                       "earlier": {"summary": "x", "steps": [{"do": "label", "item": "e5",
                                                                             "label": "a"}]}})
    assert code == 200 and got["steps"] == [{"do": "label", "item": "e5", "label": "money"}]
    assert "<proposed>" not in json.dumps(prov.sent) and "You cannot remove" in json.dumps(prov.sent)
    monkeypatch.delenv("MVP_BOARD_CHANGE_PROMPT")
    assert B.change_entry() is B.CHANGE and B.CHANGE.prompt == "board_change_v2"
