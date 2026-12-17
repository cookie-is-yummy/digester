"""mvp110 (the outside review of 15 Dec, fix 2): an export whose import was refused or failed is not kept. What is
kept is the import's row: its status, its reason, its counts. Synthetic exports and a fake build only."""
import os

from mvp.tests.test_mvp import env, last  # noqa: F401
from mvp.tests.test_slice2 import H
from mvp.tests.test_slice5 import drop, fake_prepare, fresh  # noqa: F401


def files_under(root):
    return [os.path.join(d, f) for d, _dirs, fs in os.walk(root) for f in fs]


def test_a_failed_import_leaves_no_file_of_theirs_on_disk(fresh):
    from mvp import texts as T
    bot = fresh["bot"]
    bot.refresher.prepare = fake_prepare(cost=0.004, ok=False)
    drop(fresh, fresh["ig_zip"])
    bot.refresher.poll(force=True)
    assert files_under(fresh["inbox"]) == []                       # not in the inbox, .working or .failed
    imp = bot.store.one("SELECT * FROM imports")
    assert imp["status"] == "failed" and imp["cost_usd"] == 0.004  # the reason and the spend are what is kept
    assert last(fresh["ch"]) == T.IMPORT_FAILED + T.IMPORT_NOT_KEPT


def test_a_refused_file_is_not_kept_either_and_is_not_asked_for_again(fresh, tmp_path):
    from mvp import texts as T
    bot = fresh["bot"]
    bad = tmp_path / "holiday.zip"
    import zipfile
    with zipfile.ZipFile(bad, "w") as z:
        z.writestr("photos/readme.txt", "not an export")
    drop(fresh, str(bad))
    bot.refresher.poll(force=True)
    assert files_under(fresh["inbox"]) == []
    assert T.IMPORT_NOT_KEPT not in last(fresh["ch"])              # sending the same file again would not help


def test_a_founders_machine_can_keep_them_with_the_switch(fresh, monkeypatch):
    from mvp import texts as T
    monkeypatch.setenv("MVP_KEEP_FAILED_EXPORTS", "1")
    bot = fresh["bot"]
    bot.refresher.prepare = fake_prepare(ok=False)
    drop(fresh, fresh["ig_zip"])
    bot.refresher.poll(force=True)
    assert os.listdir(os.path.join(fresh["inbox"], ".failed"))
    assert last(fresh["ch"]) == T.IMPORT_FAILED


def test_any_other_value_of_the_switch_keeps_nothing(fresh, monkeypatch):
    monkeypatch.setenv("MVP_KEEP_FAILED_EXPORTS", "true")
    bot = fresh["bot"]
    bot.refresher.prepare = fake_prepare(ok=False)
    drop(fresh, fresh["ig_zip"])
    bot.refresher.poll(force=True)
    assert files_under(fresh["inbox"]) == []
