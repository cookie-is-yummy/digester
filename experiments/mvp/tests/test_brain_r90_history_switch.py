"""mvp90 (app-branch P-B7): a source's history can be switched off and on again. Off sets aside what its exports
brought in for every reader of the library (they all read the one view), and deletes nothing."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r80_tracker import TR, stats, tr  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


def switch(app, ident, on):
    code, _h, raw = req(app, "PATCH", f"/app/plugins/{ident}/history", {"enabled": on})
    return code, json.loads(raw)


def imported(app, ident="youtube"):
    """A finished import of this source, as the plugins page reads it."""
    st = app["bot"].store
    st.x("INSERT INTO imports(handle, at, status, sources) VALUES(?,?,?,?)",
         (H, "2026-11-01T10:00:00Z", "done", json.dumps({ident: 1})))


def test_the_switch_is_served_only_for_a_source_that_was_brought_in_and_off_deletes_nothing(app):
    bot = app["bot"]
    lib = bot.store.person(H)["library"]
    size = os.path.getsize(os.path.join(lib, "corpus", "items.jsonl"))
    detail = json.loads(req(app, "GET", "/app/plugins/youtube")[2])["detail"]
    assert "history" not in detail and switch(app, "youtube", False)[0] == 409
    imported(app)
    assert json.loads(req(app, "GET", "/app/plugins/youtube")[2])["detail"]["history"] == {"enabled": True}
    assert switch(app, "youtube", "no")[0] == 400 and switch(app, "nope", False)[0] == 404
    before = bot.view(lib)
    n_yt = sum(1 for it in before.items.values() if it.platform == "youtube")
    assert n_yt and len(before.items) > n_yt
    code, got = switch(app, "youtube", False)
    assert code == 200 and got["detail"]["history"] == {"enabled": False}
    assert "Nothing was deleted" in json.dumps(got["detail"]["connection"])
    off = bot.view(lib)
    assert off is not before and {it.platform for it in off.items.values()} == {"instagram"}
    assert len(off.items) == len(before.items) - n_yt
    assert os.path.getsize(os.path.join(lib, "corpus", "items.jsonl")) == size      # nothing was deleted
    assert json.loads(req(app, "GET", "/app/plugins/instagram")[2])["detail"].get("history") is None
    code, got = switch(app, "youtube", True)
    assert code == 200 and got["detail"]["history"] == {"enabled": True}
    assert bot.view(lib) is before                                                   # the whole view again


def test_the_chats_tools_read_nothing_of_a_source_that_is_off(app):
    from mvp.brain import names as N
    bot = app["bot"]
    person = bot.store.person(H)
    imported(app)
    whole = N.Lib(bot, person)
    assert {whole.view.items[i].platform for i in whole.visible_ids()} == {"youtube", "instagram"}
    switch(app, "youtube", False)
    lib = N.Lib(bot, person)
    assert lib.visible_ids() and {lib.view.items[i].platform for i in lib.idx.ids} == {"instagram"}
    assert not any(c for c in lib.idx.creators if c in {it.creator for it in whole.view.items.values()
                                                       if it.platform == "youtube"}
                   and c not in {it.creator for it in lib.view.items.values()})


def test_the_tracker_and_the_sessions_list_leave_it_out(tr):
    imported(tr)
    whole = stats(tr)
    code, _h, raw = call(tr, "/app/history/sessions?limit=50")
    n_sessions = len(json.loads(raw)["sessions"])
    assert whole["headline"]["total"] and n_sessions
    switch(tr, "youtube", False)
    left = stats(tr)
    assert 0 < left["headline"]["total"] < whole["headline"]["total"]
    assert left["headline"]["total"] == stats(tr, filters={"platform": "instagram"})["headline"]["total"]
    code, _h, raw = call(tr, "/app/history/sessions?limit=50")
    sessions = json.loads(raw)["sessions"]
    assert code == 200 and len(sessions) <= n_sessions
    assert "youtube" not in json.dumps(sessions).lower()
    switch(tr, "youtube", True)
    assert stats(tr)["headline"]["total"] == whole["headline"]["total"]


def test_the_older_bots_answer_is_offered_nothing_from_it(env):
    from mvp.tests.test_mvp import last, pasta_spec
    bot, st = env["bot"], env["state"]
    lib = bot.store.person(H)["library"]
    gone = [it.first_line for it in bot.view(lib).items.values() if it.platform == "youtube" and it.first_line]
    stay = [it for it in bot.view(lib).items.values() if it.platform != "youtube"]
    assert gone and stay
    bot.set_history(H, "youtube", False)
    seen = []
    st["answers"]["mvp_interpret"] = lambda u: {"intent": "ask", "spec": pasta_spec({"type": "now"})}

    def compose_answer(user):
        seen.append(user)
        return {"picks": [], "intro": "Nothing fits."}
    st["answers"]["mvp_compose"] = compose_answer
    bot.on_message("+15550001", "pasta ideas?")
    assert last(env["ch"])                                            # it answered; nothing broke
    assert not any(t in u for u in seen for t in gone)
    ids = [r["item_id"] for r in bot.store.q("SELECT item_id FROM deliveries WHERE handle=?", (H,))]
    assert all(bot.view(lib).get(i) is not None for i in ids)


def test_a_new_library_after_an_import_keeps_the_switch(app):
    """The switch is the person's, not the folder's: the view of whatever library is theirs leaves the source out."""
    import shutil
    bot = app["bot"]
    person = bot.store.person(H)
    imported(app)
    switch(app, "youtube", False)
    new = person["library"].rstrip("/") + "-next"
    shutil.copytree(person["library"], new)
    assert "youtube" in {it.platform for it in bot.view(new).items.values()}        # nobody's library yet
    bot.store.x("UPDATE people SET library=? WHERE handle=?", (new, H))
    assert {it.platform for it in bot.view(new).items.values()} == {"instagram"}
