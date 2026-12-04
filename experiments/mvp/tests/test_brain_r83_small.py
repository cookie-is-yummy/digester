"""mvp83 (app-branch X-B4, P-B8, R-B6): a board's save names the copy it was made from; the yes that names Google
from the import's card; a few rules to start from. Everything here is made up."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402


def doc(at, text="MADE-UP NOTE", **more):
    return dict({"id": "b1", "elements": [{"id": "e1", "kind": "note", "text": text}], "links": [],
                 "settings": {}, "updatedAt": at}, **more)


def test_a_board_saved_from_an_older_copy_is_refused_with_the_copy_that_is_kept(app):
    from mvp.tests.test_brain_r62_appstore import ch
    made = ch(type="chat.create", chat={"id": "b1", "title": "Plans", "kind": "board"})
    code, _h, raw = req(app, "POST", "/app/workspace/changes", made)
    assert code == 200, raw
    t1, t2, t3, t4 = (f"2026-12-03T10:0{n}:00.000Z" for n in range(1, 5))
    assert req(app, "PUT", "/app/boards/b1", doc(t1, baseUpdatedAt=None))[0] == 200           # the first save
    assert req(app, "PUT", "/app/boards/b1", doc(t2, "from the phone", baseUpdatedAt=t1))[0] == 200
    # the laptop still holds the first copy: its save is later by the clock, and is refused all the same
    code, _h, raw = req(app, "PUT", "/app/boards/b1", doc(t3, "from the laptop", baseUpdatedAt=t1))
    got = json.loads(raw)
    assert code == 409 and got["error"] and got["board"]["updatedAt"] == t2
    assert got["board"]["elements"][0]["text"] == "from the phone" and "baseUpdatedAt" not in got["board"]
    # "Keep mine": the same save, made from the copy the refusal sent
    assert req(app, "PUT", "/app/boards/b1", doc(t3, "from the laptop", baseUpdatedAt=t2))[0] == 200
    kept = json.loads(req(app, "GET", "/app/boards/b1")[2])["board"]
    assert kept["elements"][0]["text"] == "from the laptop" and "baseUpdatedAt" not in kept
    # a save that names no copy is judged by its date alone, as before
    assert req(app, "PUT", "/app/boards/b1", doc(t4))[0] == 200
    code, _h, raw = req(app, "PUT", "/app/boards/b1", doc(t1))
    assert code == 409 and "board" not in json.loads(raw)


def test_the_yes_that_names_google_is_kept_and_only_the_stages_that_wanted_it_run_again(app):
    from mvp import importjob as IJ
    bot = app["bot"]
    person = bot.store.person(H)
    bot.store.x("INSERT INTO imports(handle,status,library,at) VALUES(?,?,?,?)",
                (H, "done", person["library"], "2026-12-03T09:00:00+00:00"))
    iid = bot.store.imports_of(H, 1)[0]["id"]
    job = IJ.Job(bot.store, iid, H)
    job.plan()
    for name in IJ.LATER_STAGES:
        job.begin(name)
        google = name in ("video_info", "video_text")
        job.end(name, "skipped" if google else "done", note=IJ.NO_GOOGLE if google else None)
    ran = []

    class Fake:
        def resume(self, handle, only=None):
            ran.append((handle, only))
    bot.refresher = Fake()
    bot.store.set_state(f"consent_video:{H}", None)
    for bad in ({"google": False}, {"google": True, "more": 1}, {}, []):
        assert req(app, "POST", "/app/imports/consent", bad)[0] == 400
    assert ran == [] and not bot.store.get_state(f"consent_video:{H}")
    code, _h, raw = req(app, "POST", "/app/imports/consent", {"google": True})
    assert code == 202 and json.loads(raw)["imports"][0]["id"] == f"i{iid}"
    assert bot.store.get_state(f"consent_video:{H}") and ran == [(H, {"video_info", "video_text"})]
    bot.store.x("UPDATE people SET consent_version=NULL WHERE handle=?", (H,))
    assert req(app, "POST", "/app/imports/consent", {"google": True})[0] == 409      # no consent at all yet
    assert len(ran) == 1


def test_the_templates_are_rules_this_engine_runs_in_the_persons_own_timezone(app):
    app["bot"].store.x("UPDATE people SET timezone=? WHERE handle=?", ("Asia/Tokyo", H))
    tpl = json.loads(req(app, "GET", "/app/rule-templates")[2])["templates"]
    assert len({t["id"] for t in tpl}) == len(tpl) >= 3
    assert all(t["when"].get("timezone", "Asia/Tokyo") == "Asia/Tokyo" and t["title"] and t["text"] for t in tpl)


def test_a_refusal_for_size_says_the_limit_and_a_list_record_says_how_a_source_is_reached(app):
    from mvp.channels.app import CHAT_BODY, size_words
    assert (size_words(2048 * 2 ** 20), size_words(1_200_000), size_words(200_000), size_words(12)) == \
        ("2 GB", "1.2 MB", "200 KB", "12 bytes")
    code, _h, raw = req(app, "POST", "/app/chat", raw=b"x" * (CHAT_BODY + 1), ctype="application/json")
    assert code == 413 and "at most 1 MB" in json.loads(raw)["error"]
    plugins = json.loads(req(app, "GET", "/app/plugins")[2])["plugins"]
    assert plugins and all(p["authorization"] == ("export" if p["kind"] == "social" else "none") for p in plugins)


def test_two_bars_never_read_the_same():
    from mvp import tracker as TR
    bars = [{"label": "Pasta"}, {"label": "Bread"}, {"label": "Pasta"}, {"label": "Pasta"}]
    TR._tell_apart(bars)
    assert [b["label"] for b in bars] == ["Pasta", "Bread", "Pasta (2)", "Pasta (3)"]
