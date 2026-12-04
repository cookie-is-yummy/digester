"""mvp98 (A-051): a newer export of the same platform keeps what only the older export held. Made-up libraries only:
no model calls, no network."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, EXP)

from mvp.tests.test_mvp import env  # noqa: E402,F401  (env is a fixture)
from mvp.tests.test_review_privacy import _ig, _lib  # noqa: E402


def _yt(iid, title, kinds=("watch",), first="2026-01-01T00:00:00+00:00", depth="count_only", imp=0.1, n=1):
    return {"id": iid, "platform": "youtube", "source_url": f"https://example.com/{iid}", "caption": title,
            "first_seen_at": first, "interaction_kinds": list(kinds), "importance": imp, "processing_depth": depth,
            "platform_data": {"watch_count": n}}


def _row(iid, kind, at, weight, **more):
    return dict({"item_id": iid, "kind": kind, "at": at, "capture_method": "export_import", "weight": weight}, **more)


def _read(lib):
    items = [json.loads(x) for x in open(os.path.join(lib, "corpus", "items.jsonl"))]
    inter = [json.loads(x) for x in open(os.path.join(lib, "corpus", "interactions.jsonl"))]
    return {it["id"]: it for it in items}, inter


def test_an_item_only_the_older_export_held_comes_over_with_its_rows(env, tmp_path):
    from mvp import refresh
    old, new = str(tmp_path / "old"), str(tmp_path / "new")
    _lib(old, [_yt("a", "Old video"), _yt("b", "Both")],
         [_row("a", "watch", "2026-01-01T00:00:00+00:00", 0.1), _row("b", "watch", "2026-01-02T00:00:00+00:00", 0.1)])
    _lib(new, [_yt("b", "Both, renamed", first="2026-01-02T00:00:00+00:00"), _yt("c", "New video")],
         [_row("b", "watch", "2026-01-02T00:00:00+00:00", 0.1), _row("c", "watch", "2026-03-01T00:00:00+00:00", 0.1)])
    got = refresh.carry_over(old, new, {"youtube"})
    assert got == {"items": 0, "shares": 0, "older_items": 1, "older_rows": 1}
    items, inter = _read(new)
    assert sorted(items) == ["a", "b", "c"] and items["b"]["caption"] == "Both, renamed"   # the new file's words win
    assert sorted((r["item_id"], r["at"][:10]) for r in inter) == [("a", "2026-01-01"), ("b", "2026-01-02"),
                                                                  ("c", "2026-03-01")]   # nothing twice
    man = json.load(open(os.path.join(new, "library.json")))
    assert man["counts"]["items"] == 3 and man["counts"]["interactions"] == 3
    assert man["carried_over"]["older_items"] == 1


def test_an_item_both_hold_gains_the_older_rows_and_is_summed_again(env, tmp_path):
    from mvp import refresh
    old, new = str(tmp_path / "old"), str(tmp_path / "new")
    # the older file saw it watched in January and liked; the newer one (a shorter history) only a March watch
    _lib(old, [_yt("b", "Both", kinds=("like", "watch"), first="2026-01-02T00:00:00+00:00", depth="light", imp=0.4)],
         [_row("b", "watch", "2026-01-02T00:00:00+00:00", 0.1), _row("b", "like", "2026-01-03T00:00:00+00:00", 0.3)])
    _lib(new, [_yt("b", "Both", first="2026-03-01T00:00:00+00:00")], [_row("b", "watch", "2026-03-01T00:00:00+00:00", 0.1)])
    got = refresh.carry_over(old, new, {"youtube"})
    assert got["older_items"] == 0 and got["older_rows"] == 2
    items, inter = _read(new)
    b = items["b"]
    assert b["interaction_kinds"] == ["like", "watch"] and b["processing_depth"] == "light"
    assert b["importance"] == 0.5 and b["first_seen_at"] == "2026-01-02T00:00:00+00:00"
    assert b["platform_data"]["watch_count"] == 2 and len(inter) == 3


def test_sending_the_same_export_twice_adds_nothing(env, tmp_path):
    from mvp import refresh
    old, new = str(tmp_path / "old"), str(tmp_path / "new")
    rows = [_row("b", "watch", "2026-01-02T00:00:00+00:00", 0.1),
            _row("b", "playlist", None, 0.8, collection_name="Later")]
    _lib(old, [_yt("b", "Both", kinds=("playlist", "watch"), depth="full", imp=0.9)], rows)
    _lib(new, [_yt("b", "Both", kinds=("playlist", "watch"), depth="full", imp=0.9)], rows)
    got = refresh.carry_over(old, new, {"youtube"})
    assert got == {"items": 0, "shares": 0, "older_items": 0, "older_rows": 0}
    items, inter = _read(new)
    assert len(inter) == 2 and items["b"]["importance"] == 0.9


def test_an_older_instagram_post_stays_unless_its_owner_is_now_a_friend(env, tmp_path):
    from mvp import refresh
    old, new = str(tmp_path / "old"), str(tmp_path / "new")
    _lib(old, [_ig("s1", "pal", "following"), _ig("s2", "baker", "following")],
         [_row("s1", "save", "2026-01-01T00:00:00+00:00", 1.0), _row("s2", "save", "2026-01-02T00:00:00+00:00", 1.0)])
    _lib(new, [_ig("n1", "cook", "none")], [_row("n1", "save", "2026-02-01T00:00:00+00:00", 1.0)])
    got = refresh.carry_over(old, new, {"instagram"}, graph=({"pal"}, {"pal", "baker"}))
    items, inter = _read(new)
    assert sorted(items) == ["n1", "s2"] and got["older_items"] == 1      # @pal follows back now: never carried
    assert sorted(r["item_id"] for r in inter) == ["n1", "s2"]


def test_the_other_platform_still_comes_over_as_before(env, tmp_path):
    from mvp import refresh
    old, new = str(tmp_path / "old"), str(tmp_path / "new")
    _lib(old, [_yt("a", "Old video"), _ig("s2", "baker", "none")],
         [_row("a", "watch", "2026-01-01T00:00:00+00:00", 0.1), _row("s2", "save", "2026-01-02T00:00:00+00:00", 1.0)])
    _lib(new, [_yt("c", "New video")], [_row("c", "watch", "2026-03-01T00:00:00+00:00", 0.1)])
    got = refresh.carry_over(old, new, {"youtube"})
    assert got == {"items": 1, "shares": 0, "older_items": 1, "older_rows": 1}
    assert sorted(_read(new)[0]) == ["a", "c", "s2"]


def test_the_digests_the_person_asked_for_come_over(env, tmp_path):
    from mvp import sessiondigest as SD
    old, new = str(tmp_path / "old"), str(tmp_path / "new")
    os.makedirs(SD.folder(old))
    os.makedirs(new)
    for sid in ("imp_aaaa", "imp_bbbb"):
        with open(os.path.join(SD.folder(old), sid + ".json"), "w") as f:
            json.dump({"sessionId": sid, "fingerprint": "x"}, f)
    os.makedirs(SD.folder(new))
    with open(os.path.join(SD.folder(new), "imp_bbbb.json"), "w") as f:
        json.dump({"sessionId": "imp_bbbb", "fingerprint": "newer"}, f)
    assert SD.carry(old, new) == 1                                   # the one already there is not written over
    assert json.load(open(os.path.join(SD.folder(new), "imp_bbbb.json")))["fingerprint"] == "newer"
    assert sorted(os.listdir(SD.folder(new))) == ["imp_aaaa.json", "imp_bbbb.json"]
    assert SD.carry(None, new) == 0 and SD.carry(new, new) == 0


# ---------- through a real import (the Refresher), not only carry_over ----------
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_slice5 import drop, fresh  # noqa: E402,F401


def test_a_takeout_sent_to_a_library_that_holds_older_youtube_items_keeps_them(fresh):
    from mvp import sessiondigest as SD
    bot, lib = fresh["bot"], fresh["lib"]
    with open(lib / "corpus" / "items.jsonl", "a") as f:
        f.write(json.dumps(_yt("old_only", "A video only the older export held")) + "\n")
    with open(lib / "corpus" / "interactions.jsonl", "a") as f:
        f.write(json.dumps(_row("old_only", "watch", "2025-01-01T00:00:00+00:00", 0.1)) + "\n")
    os.makedirs(SD.folder(str(lib)))
    with open(os.path.join(SD.folder(str(lib)), "imp_aaaa.json"), "w") as f:
        json.dump({"sessionId": "imp_aaaa"}, f)
    before = {json.loads(x)["id"] for x in open(lib / "corpus" / "items.jsonl")}
    drop(fresh, fresh["yt_zip"])
    bot.refresher.poll(force=True)
    new = bot.store.person(H)["library"]
    assert new != str(lib)
    items, inter = _read(new)
    assert "old_only" in items
    assert before - set(items) == {"itm_d"}          # all the old library held, but the friend's post (never kept)
    assert len(items) > len(before)                                  # and the export's own videos are in
    assert [r["at"][:4] for r in inter if r["item_id"] == "old_only"] == ["2025"]
    man = json.load(open(os.path.join(new, "library.json")))
    assert man["carried_over"]["older_items"] >= 1 and man["counts"]["items"] == len(items)
    assert os.path.isfile(os.path.join(SD.folder(new), "imp_aaaa.json"))     # the digest they asked for came too
