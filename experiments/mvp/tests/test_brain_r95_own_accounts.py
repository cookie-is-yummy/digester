"""mvp95 (app-branch H-B5, H-B9; first slice): the accounts a person says are their own. Named by handle, kept as
confirmed, and used by the next import: their posts are no longer taken for a friend's."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_slice5 import drop, fresh  # noqa: E402,F401

BASE = "/app/history/own-accounts"


def js(got):
    return got[0], json.loads(got[2])


def test_an_account_is_named_listed_and_removed_and_only_a_handle_is_taken(app):
    code, got = js(req(app, "GET", BASE))
    assert code == 200 and got == {"accounts": [], "most": 5}
    for bad in ({"handle": "not a handle!"}, {"handle": ""}, {"name": "x"}, ["x"]):
        assert req(app, "POST", BASE, bad)[0] == 400
    assert req(app, "POST", BASE, {"platform": "youtube", "handle": "mine"})[0] == 422
    code, got = js(req(app, "POST", BASE, {"handle": "@My.Second_Account"}))
    assert code == 200 and len(got["accounts"]) == 1
    one = got["accounts"][0]
    assert one["handle"] == "my.second_account" and one["status"] == "confirmed" and one["platform"] == "instagram"
    assert one["id"].startswith("oac_") and one["applied"] is False and one["counts"] == {"posts": 0}
    assert "next import" in one["note"]
    # the same one again, written as a link, is not a second row
    code, got = js(req(app, "POST", BASE, {"handle": "https://www.instagram.com/my.second_account/"}))
    assert code == 200 and len(got["accounts"]) == 1
    assert req(app, "PUT", f"{BASE}/{one['id']}", {"status": "maybe"})[0] == 400
    assert js(req(app, "PUT", f"{BASE}/{one['id']}", {"status": "confirmed"}))[1]["accounts"][0]["id"] == one["id"]
    assert req(app, "DELETE", f"{BASE}/oac_nope")[0] == 404
    code, got = js(req(app, "DELETE", f"{BASE}/{one['id']}"))
    assert code == 200 and got["accounts"] == []


def test_no_more_than_five_and_a_rejected_one_is_gone(app):
    for k in range(5):
        assert req(app, "POST", BASE, {"handle": f"mine{k}"})[0] == 200
    code, got = js(req(app, "POST", BASE, {"handle": "mine5"}))
    assert code == 409 and "5" in got["error"]
    first = js(req(app, "GET", BASE))[1]["accounts"][0]
    code, got = js(req(app, "PUT", f"{BASE}/{first['id']}", {"status": "rejected"}))
    assert code == 200 and [a["handle"] for a in got["accounts"]] == [f"mine{k}" for k in range(1, 5)]


def corpus(lib):
    with open(os.path.join(lib, "corpus", "items.jsonl"), encoding="utf-8") as f:
        return f.read()


def test_the_next_import_keeps_the_posts_of_an_account_they_named_and_says_it_was_used(fresh, monkeypatch):
    from mvp import config
    from mvp.appstore import own_port as OWN
    monkeypatch.setattr(config, "IMPORTS_PER_DAY", 10)
    bot = fresh["bot"]
    st = bot.store
    drop(fresh, fresh["ig_zip"])
    assert bot.refresher.poll(force=True) == 1
    first = st.person(H)["library"]
    assert "SYNTHreel009" not in corpus(first)                     # a mutual follow's post: a friend's, left out
    assert OWN.applied(st, H) == set()
    person = st.person(H)
    got = OWN.add(bot, person, {"handle": "Sample_Pal"})
    assert got["accounts"][0]["applied"] is False and got["accounts"][0]["counts"] == {"posts": 0}
    # named and removed again with no import between: the same export is still the same, and nothing is built
    OWN.remove(bot, st.person(H), got["accounts"][0]["id"])
    drop(fresh, fresh["ig_zip"])
    bot.refresher.poll(force=True)
    assert st.person(H)["library"] == first
    OWN.add(bot, st.person(H), {"handle": "sample_pal"})
    drop(fresh, fresh["ig_zip"])                                    # the same export again: it now reads differently
    assert bot.refresher.poll(force=True) == 1
    second = st.person(H)["library"]
    assert second != first and "SYNTHreel009" in corpus(second)
    row = next(json.loads(x) for x in corpus(second).splitlines() if "SYNTHreel009" in x)
    assert row["platform_data"]["owner_relation"] == "following"   # no new value in the contract's list
    assert "SYNTHETIC-DM-TEXT" not in corpus(second)               # the messages are still never opened
    assert OWN.applied(st, H) == {"sample_pal"}
    got = OWN.listing(bot, st.person(H))
    assert got["accounts"][0]["applied"] is True and "note" not in got["accounts"][0]
    # removed: said at once, undone by the next import
    got = OWN.remove(bot, st.person(H), got["accounts"][0]["id"])
    assert got["accounts"] == [] and "friend" in got["note"]
    drop(fresh, fresh["ig_zip"])
    assert bot.refresher.poll(force=True) == 1
    third = st.person(H)["library"]
    assert "SYNTHreel009" not in corpus(third) and OWN.applied(st, H) == set()
    assert "note" not in OWN.listing(bot, st.person(H))


def test_deleting_their_data_removes_the_accounts_they_named(app):
    st = app["bot"].store
    assert req(app, "POST", BASE, {"handle": "mine"})[0] == 200
    assert st.get_state(f"own_accounts:{H}")
    st.delete_person_data(H)
    assert st.get_state(f"own_accounts:{H}") is None and st.get_state(f"own_applied:{H}") is None
