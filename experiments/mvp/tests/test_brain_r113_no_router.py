"""mvp113 (A-061): an Instagram export and a YouTube export come in together where no platform router file exists
anywhere. The import goes through, the new library says which prior ranks it, and the same files a second time add
nothing. Every export here is the made-up one of the fixtures."""
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_slice5 import drop, fresh, last  # noqa: E402,F401


def no_router_anywhere(fresh, monkeypatch, tmp_path):
    """Nothing the import may copy a router from: not the old library, not the repo's data, not the assets folder."""
    from mvp import config, refresh
    shutil.rmtree(fresh["lib"] / "r7")
    empty = tmp_path / "nothing-here"
    empty.mkdir()
    monkeypatch.setattr(config, "REPO", str(empty))               # so <repo>/data/all is not this computer's
    monkeypatch.setattr(refresh, "ROUTER_ASSETS", str(empty / "assets"))
    seen = {}
    real = refresh.ingest.create_library

    def spy(root, name, ig_zips=(), yt_zips=(), own_names=(), router_from=()):
        seen["routers"] = list(router_from)
        return real(root, name, ig_zips, yt_zips, own_names, router_from)
    monkeypatch.setattr(refresh.ingest, "create_library", spy)
    return seen


def test_both_exports_are_imported_with_no_router_file_and_the_library_names_its_prior(fresh, monkeypatch, tmp_path):
    bot, ch = fresh["bot"], fresh["ch"]
    seen = no_router_anywhere(fresh, monkeypatch, tmp_path)
    old = bot.store.person(H)["library"]
    drop(fresh, fresh["ig_zip"], fresh["yt_zip"])
    assert bot.refresher.poll(force=True) == 1
    assert not any(os.path.isfile(os.path.join(r, "r7", "router.npz")) for r in seen["routers"])   # truly none
    new = bot.store.person(H)["library"]
    msg = last(ch)
    assert new != old and msg.startswith("Your new export is in: ") and "router" not in msg.lower()
    assert "from Instagram" in msg and "from YouTube" in msg
    assert not os.path.exists(os.path.join(new, "r7"))
    from demo import library as LIB
    st = LIB.status(new)
    assert st["has_router"] is False and st["prior"] == "prior-p1-notext"
    items = [json.loads(x) for x in open(os.path.join(new, "corpus", "items.jsonl"), encoding="utf-8")]
    assert {it["platform"] for it in items} == {"instagram", "youtube"}
    assert len({it["source_url"] for it in items}) == len(items)                  # no item twice
    assert bot.store.one("SELECT status FROM imports WHERE handle=?", (H,))["status"] == "done"
    # the same two files again: nothing new, and the library stays the one just built
    drop(fresh, fresh["ig_zip"], fresh["yt_zip"])
    bot.refresher.poll(force=True)
    assert bot.store.person(H)["library"] == new
    assert [r["status"] for r in bot.store.q("SELECT status FROM imports WHERE handle=? ORDER BY id", (H,))] == \
        ["done", "same"]


def test_a_library_that_has_the_file_still_hands_it_on(fresh):
    bot = fresh["bot"]
    drop(fresh, fresh["ig_zip"], fresh["yt_zip"])
    assert bot.refresher.poll(force=True) == 1
    new = bot.store.person(H)["library"]
    from demo import library as LIB
    assert os.path.isfile(os.path.join(new, "r7", "router.npz")) and LIB.status(new)["prior"] == "prior-p1"
