"""mvp100: a first export with both platforms finds the platform router in any library this server lists, and the
server's log says why a build did not finish."""
import os

from mvp.tests.test_mvp import compose_picks, env  # noqa: F401
from mvp.tests.test_slice2 import H
from mvp.tests.test_slice5 import drop, fresh  # noqa: F401


def test_the_router_comes_from_another_listed_library_when_the_persons_own_has_none(fresh, tmp_path):
    bot, lib = fresh["bot"], fresh["lib"]
    os.remove(lib / "r7" / "router.npz")                       # as the empty library a new person starts from
    other = tmp_path / "another-library"
    (other / "r7").mkdir(parents=True)
    (other / "r7" / "router.npz").write_bytes(b"synthetic-other")
    bot.store.upsert_person("+15550009999", "Another", str(other), "UTC")
    drop(fresh, fresh["ig_zip"], fresh["yt_zip"])
    assert bot.refresher.poll(force=True) == 1
    new = bot.store.person(H)["library"]
    assert new != str(lib)
    with open(os.path.join(new, "r7", "router.npz"), "rb") as f:
        assert f.read() == b"synthetic-other"


def test_the_persons_own_router_is_still_the_first_choice(fresh, tmp_path):
    bot = fresh["bot"]
    other = tmp_path / "another-library"
    (other / "r7").mkdir(parents=True)
    (other / "r7" / "router.npz").write_bytes(b"synthetic-other")
    bot.store.upsert_person("+15550009999", "Another", str(other), "UTC")
    drop(fresh, fresh["ig_zip"], fresh["yt_zip"])
    assert bot.refresher.poll(force=True) == 1
    with open(os.path.join(bot.store.person(H)["library"], "r7", "router.npz"), "rb") as f:
        assert f.read() == b"synthetic"


def test_the_log_says_why_a_build_did_not_finish_and_nothing_else(env):
    from mvp import refresh
    assert "no platform router" in refresh._why_failed("router.npz missing (copy r7/router.npz from the preloaded library)")
    assert "OPENAI_API_KEY is not set" in refresh._why_failed("OPENAI_API_KEY is not set")
    assert refresh._why_failed("HTTP 401 (key rejected)") == " (OpenAI refused the key)"
    assert refresh._why_failed("ModuleNotFoundError") == " (ModuleNotFoundError)"       # a crash: its type only
    assert refresh._why_failed("prepare ended (1)") == " (prepare ended (1))" and refresh._why_failed("HTTP 500") == " (HTTP 500)"
    assert refresh._why_failed("a caption someone wrote") == "" and refresh._why_failed(None) == ""


def test_the_copy_kept_in_the_repo_is_the_last_place_looked(fresh, tmp_path, monkeypatch):
    """mvp102: with no router in the person's library or any listed one, the repo's own copy is used."""
    from mvp import refresh
    bot, lib = fresh["bot"], fresh["lib"]
    os.remove(lib / "r7" / "router.npz")
    assets = tmp_path / "assets"
    (assets / "r7").mkdir(parents=True)
    (assets / "r7" / "router.npz").write_bytes(b"synthetic-repo")
    monkeypatch.setattr(refresh, "ROUTER_ASSETS", str(assets))
    seen = {}
    real = refresh.ingest.create_library

    def spy(root, name, ig_zips=(), yt_zips=(), own_names=(), router_from=()):
        seen["from"] = list(router_from)
        return real(root, name, ig_zips, yt_zips, own_names, router_from)
    monkeypatch.setattr(refresh.ingest, "create_library", spy)
    drop(fresh, fresh["ig_zip"], fresh["yt_zip"])
    assert bot.refresher.poll(force=True) == 1
    assert seen["from"][-1] == str(assets) and seen["from"][0] == str(lib)
    with open(os.path.join(bot.store.person(H)["library"], "r7", "router.npz"), "rb") as f:
        assert f.read() == b"synthetic-repo"
