"""mvp81 (plan B7; A-048, Proposed): the board's helpers. This file: the part with no model - the reading as the app
sends it, the rule for third-party text (it fails closed), and the three checks ported from the app."""
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


def BA():
    from mvp import boardagents
    return boardagents


def reading(*items, **more):
    return dict({"board": "Night shoot", "focus": [], "items": list(items), "ties": [], "groups": [], "more": 0},
                **more)


def media(ref, title, **more):
    return dict({"ref": ref, "kind": "media", "by": "user", "title": title, "source": "youtube"}, **more)


def note(ref, text, **more):
    return dict({"ref": ref, "kind": "text", "by": "user", "text": text}, **more)


def test_a_title_reaches_a_model_only_when_the_person_owns_an_item_with_it(env):
    B = BA()
    owned = B.Owned(["Neon reflections at night", "A very long title " + "x" * 400])
    r = B.clean_reading(reading(
        media("e1", "Neon  reflections at NIGHT", excerpt="wet streets"),
        media("e2", "A caption a friend wrote", excerpt="their words", label="for the cut"),
        media("e3", "A very long title " + "x" * 281 + "…"),
        media("e4", "Neon…"),                                   # too short a start to mean one title
        note("e5", "Shoot after rain")), owned)
    by = {i["ref"]: i for i in r["items"]}
    assert by["e1"]["named"] and by["e1"]["title"] == "Neon reflections at NIGHT"
    assert "excerpt" not in by["e1"] and "wet streets" not in str(r)       # an excerpt never goes: no id says whose
    assert by["e2"] == {"ref": "e2", "kind": "media", "by": "user", "source": "youtube", "named": False,
                        "label": "for the cut"}                # kind, source and the person's own label: no title
    assert by["e3"]["named"] and not by["e4"]["named"] and "title" not in by["e4"]
    assert by["e5"]["text"] == "Shoot after rain"
    assert "friend" not in str(r) and "their words" not in str(r)


def test_nothing_is_owned_means_no_media_is_named(env):
    B = BA()
    r = B.clean_reading(reading(media("e1", "Anything", excerpt="x")), B.Owned([]))
    assert r["items"] == [{"ref": "e1", "kind": "media", "by": "user", "source": "youtube", "named": False}]


def test_a_reading_that_is_not_one_is_refused(env):
    B = BA()
    o = B.Owned([])
    for bad, status in ((None, 400), ({"items": "x"}, 400), (reading({"ref": "x1", "kind": "text"}), 400),
                        (reading({"ref": "e1", "kind": "bomb"}), 400),
                        (reading(note("e1", "a"), note("e1", "b")), 400),
                        (reading(*[note(f"e{k + 1}", "a") for k in range(B.ITEMS_MOST + 1)]), 413)):
        with pytest.raises(B.Refused) as e:
            B.clean_reading(bad, o)
        assert e.value.status == status
    with pytest.raises(B.Refused) as e:
        B.clean_reading(reading(note("e1", "a")), o, size=B.BYTES_MOST + 1)
    assert e.value.status == 413


def test_ties_groups_focus_and_in_keep_only_refs_that_were_read(env):
    B = BA()
    r = B.clean_reading(reading(
        note("e1", "a", **{"in": "e3"}), note("e2", "b", **{"in": "e9"}), {"ref": "e3", "kind": "frame", "name": "F",
                                                                           "holds": 1, "by": "agent"},
        ties=[{"from": "e1", "to": "e2", "label": " because ", "arrow": "end"}, {"from": "e1", "to": "e9"},
              {"from": "e1", "to": "e1"}, {"from": "e2", "to": "e1", "arrow": "sideways"}],
        groups=[["e1", "e2", "e2", "e9"], ["e3"], "x"], focus=["e2", "e9", "e2"], more=7), B.Owned([]))
    assert r["ties"] == [{"from": "e1", "to": "e2", "label": "because", "arrow": "end"}, {"from": "e2", "to": "e1"}]
    assert r["groups"] == [["e1", "e2"]] and r["focus"] == ["e2"] and r["more"] == 7
    by = {i["ref"]: i for i in r["items"]}
    assert by["e1"]["in"] == "e3" and "in" not in by["e2"] and by["e3"]["by"] == "agent" and by["e3"]["holds"] == 1


def test_the_router_form_is_one_of_three_with_its_text(env):
    B = BA()
    assert B.to_route({"agent": "search", "query": " neon "}) == {"agent": "search", "query": "neon"}
    assert B.to_route({"agent": "ask", "question": "why?", "query": "x"}) == {"agent": "ask", "question": "why?"}
    assert B.to_route({"agent": "change", "request": "r" * 900})["request"] == "r" * B.PROMPT_MAX
    for bad in (None, {}, {"agent": "delete", "request": "x"}, {"agent": "ask", "question": "  "},
                {"agent": "search", "question": "x"}):
        with pytest.raises(B.BadForm):
            B.to_route(bad)


def test_an_answer_cites_only_what_was_read(env):
    B = BA()
    r = B.clean_reading(reading(note("e1", "a"), note("e2", "b")), B.Owned([]))
    assert B.to_answer({"text": " Two notes. ", "cites": ["e2", "e9", "e2", 4, "e1"]}, r) == \
        {"text": "Two notes.", "cites": ["e2", "e1"]}
    for bad in (None, {"cites": ["e1"]}, {"text": "  "}):
        with pytest.raises(B.BadForm):
            B.to_answer(bad, r)


def test_a_proposal_keeps_the_steps_that_check_out_and_can_remove_nothing(env):
    B = BA()
    r = B.clean_reading(reading(media("e1", "A"), media("e2", "B"), note("e3", "c")), B.Owned(["A", "B"]))
    got = B.to_proposal({"summary": "  Tidy  ", "steps": [
        {"do": "delete", "items": ["e1"]}, {"do": "remove", "item": "e1"},
        {"do": "note", "text": "Both are night shots", "near": "e1", "tieTo": ["e1", "e9", "e2"]},
        {"do": "note", "text": "  "},
        {"do": "tie", "from": "e1", "to": "e2", "label": "same place", "arrow": "both"},
        {"do": "tie", "from": "e1", "to": "e1"}, {"do": "tie", "from": "e1", "to": "e9"},
        {"do": "frame", "name": "Night", "items": ["e1", "e3", "e9"]}, {"do": "frame", "name": "", "items": ["e1"]},
        {"do": "collect", "name": "Reels", "items": ["e1", "e2", "e3"]},
        {"do": "collect", "name": "One", "items": ["e1", "e3"]},          # one media only: not a collection
        {"do": "label", "item": "e3", "label": "idea"}, {"do": "label", "item": "e9", "label": "x"},
        {"do": "tidy", "items": ["e1", "e2"]}, {"do": "tidy", "items": ["e1"]}, "x"]}, r)
    assert got == {"summary": "Tidy", "steps": [
        {"do": "note", "text": "Both are night shots", "near": "e1", "tieTo": ["e1", "e2"]},
        {"do": "tie", "from": "e1", "to": "e2", "label": "same place", "arrow": "both"},
        {"do": "frame", "name": "Night", "items": ["e1", "e3"]},
        {"do": "collect", "name": "Reels", "items": ["e1", "e2"]},
        {"do": "label", "item": "e3", "label": "idea"},
        {"do": "tidy", "items": ["e1", "e2"]}]}
    for bad in (None, {"steps": []}, {"steps": [{"do": "delete", "items": ["e1"]}]}):
        with pytest.raises(B.BadForm):
            B.to_proposal(bad, r)
    many = B.to_proposal({"steps": [{"do": "label", "item": "e3", "label": str(k)} for k in range(60)]}, r)
    assert len(many["steps"]) == B.STEPS_MOST and many["summary"] == "Proposed changes"


def test_the_owned_titles_are_those_of_the_items_the_person_may_see(brain):
    from mvp.brain import names as N
    B = BA()
    bot = brain["bot"]
    person = bot.store.person(H)
    lib = N.Lib(bot, person)
    owned = B.owned_of(lib)
    def line(i):
        return " ".join((lib.view.items[i].first_line or "").split())
    seen = [line(i) for i in sorted(lib.visible_ids()) if line(i)][:8]
    assert len(seen) >= 3 and all(owned.has(t) and owned.has(t.upper()) for t in seen)
    shown = {line(i) for i in lib.visible_ids()}
    only_hidden = [line(i) for i in lib.idx.ids if not lib.is_visible(i) and line(i) and line(i) not in shown]
    assert not any(owned.has(t) for t in only_hidden)
    assert not owned.has("A title nobody in this library has")


def test_a_private_items_title_is_not_owned(brain, monkeypatch):
    from mvp.brain import names as N
    B = BA()
    bot = brain["bot"]
    lib = N.Lib(bot, bot.store.person(H))

    def line(i):
        return " ".join((lib.view.items[i].first_line or "").split())
    lines = [line(i) for i in lib.idx.ids]
    one = next(i for i in sorted(lib.visible_ids()) if line(i) and lines.count(line(i)) == 1
               and not B.Owned([x for x in lines if x != line(i)]).has(line(i)))
    assert B.owned_of(lib).has(line(one))
    real = N.Lib.visible_ids
    monkeypatch.setattr(N.Lib, "visible_ids", lambda self: real(self) - {one})
    owned = B.owned_of(lib)
    assert not owned.has(line(one))
    r = B.clean_reading(reading(media("e1", line(one), excerpt="x")), owned)
    assert r["items"][0]["named"] is False and line(one) not in str(r)


def test_a_title_code_made_or_too_short_names_nothing(brain):
    from mvp.brain import names as N
    B = BA()
    assert not B.Owned(["A post", "Vlog", "A video"]).has("A post") and not B.Owned(["Vlog"]).has("Vlog")
    lib = N.Lib(brain["bot"], brain["bot"].store.person(H))
    owned = B.owned_of(lib)
    for generic in ("A post", "A video", "Untitled"):
        r = B.clean_reading(reading(media("e1", generic, excerpt="a friend's caption")), owned)
        assert r["items"][0]["named"] is False and "caption" not in str(r)


def test_a_proposals_own_words_carry_no_link_and_nothing_the_person_barred(env):
    B = BA()
    got = B.scrub({"summary": "See https://x.example for more", "steps": [
        {"do": "note", "text": "Watch www.example.com first"}, {"do": "note", "text": "About the wedding"},
        {"do": "frame", "name": "Wedding ideas", "items": ["e1"]}, {"do": "label", "item": "e1", "label": "kit"},
        {"do": "tie", "from": "e1", "to": "e2"}]}, never=["wedding"])
    assert got == {"summary": "Proposed changes", "steps": [{"do": "label", "item": "e1", "label": "kit"},
                                                           {"do": "tie", "from": "e1", "to": "e2"}]}


def test_a_readings_size_is_its_bytes_as_sent_not_as_escapes(env):
    B = BA()
    r = reading(*[note(f"e{k + 1}", "\u65e5\u672c\u8a9e" * 100) for k in range(40)])
    assert B.size_of(r) < B.BYTES_MOST < len(__import__("json").dumps(r).encode())
    assert len(B.clean_reading(r, B.Owned([]), size=B.size_of(r))["items"]) == 40


def test_a_friends_post_is_never_a_title_the_person_owns(brain, tmp_path):
    import json
    import shutil
    from types import SimpleNamespace
    from mvp import libview
    B = BA()
    person = brain["bot"].store.person(H)
    lib = str(tmp_path / "copy_with_a_friends_post")
    shutil.copytree(person["library"], lib)
    path = os.path.join(lib, "corpus", "items.jsonl")
    rows = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
    mine = dict(rows[0])
    friend = json.loads(json.dumps(rows[0]))
    friend["id"] = "friend_post_1"
    for k in ("caption", "first_line", "title", "text"):
        if isinstance(friend.get(k), str):
            friend[k] = "Words only a friend wrote under their reel"
    friend.setdefault("caption", "Words only a friend wrote under their reel")
    friend["platform_data"] = dict(friend.get("platform_data") or {}, owner_relation="friend")
    from demo import library as LIB
    assert LIB.is_friend(friend) and not LIB.is_friend(mine)
    control = json.loads(json.dumps(friend).replace("only a friend wrote under their reel", "that I wrote under my own reel"))
    control["id"] = "my_post_2"
    control["platform_data"] = dict(control["platform_data"], owner_relation="self")
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps(friend) + "\n" + json.dumps(control) + "\n")
    view = libview.LibraryView(lib)
    assert "friend_post_1" not in view.items and view.friends >= 1
    owned = B.owned_of(SimpleNamespace(view=view, visible_ids=lambda: set(view.items)))
    assert not owned.has("Words only a friend wrote under their reel")
    assert "my_post_2" in view.items and owned.has("Words that I wrote under my own reel")   # the same row, mine
    assert owned.has(" ".join(view.items[mine["id"]].first_line.split())) or not view.items[mine["id"]].first_line
    r = B.clean_reading(reading(media("e1", "Words only a friend wrote under their reel", source="instagram")), owned)
    assert r["items"] == [{"ref": "e1", "kind": "media", "by": "user", "source": "instagram", "named": False}]
