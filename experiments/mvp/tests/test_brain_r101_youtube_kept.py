"""mvp101: a YouTube export sent together with an Instagram export that lacks its followers file is still read."""
import json
import zipfile

from mvp.tests.test_mvp import compose_picks, env  # noqa: F401
from mvp.tests.test_slice2 import H
from mvp.tests.test_slice5 import drop, fresh  # noqa: F401


def _no_followers(fresh, tmp_path):
    bare = str(tmp_path / "instagram-no-followers.zip")
    with zipfile.ZipFile(fresh["ig_zip"]) as zin, zipfile.ZipFile(bare, "w") as zout:
        for n in zin.namelist():
            if "followers_and_following" not in n:
                zout.writestr(n, zin.read(n))
    return bare


def test_the_youtube_export_is_read_and_the_instagram_one_left_out(fresh, tmp_path):
    from mvp import texts as T
    bot = fresh["bot"]
    old = bot.store.person(H)["library"]
    drop(fresh, _no_followers(fresh, tmp_path), fresh["yt_zip"])
    assert bot.refresher.poll(force=True) == 1
    new = bot.store.person(H)["library"]
    assert new != old
    row = bot.store.q("SELECT status, sources FROM imports ORDER BY id DESC LIMIT 1")[0]
    assert row["status"] == "done" and json.loads(row["sources"]) == {"instagram": 0, "youtube": 1, "refused": 1}
    sent = [m[2] for m in fresh["ch"].outbox]
    assert T.IMPORT_NO_FOLLOWERS_REST in sent and T.IMPORT_NO_FOLLOWERS not in sent
    plats = {json.loads(x)["platform"] for x in open(f"{new}/corpus/items.jsonl")}
    assert "youtube" in plats
    # the Instagram items the library already held stay as they were (A-051); nothing new came from the bare export
    old_ig = {json.loads(x)["id"] for x in open(f"{old}/corpus/items.jsonl") if json.loads(x)["platform"] == "instagram"}
    new_ig = {json.loads(x)["id"] for x in open(f"{new}/corpus/items.jsonl") if json.loads(x)["platform"] == "instagram"}
    assert new_ig <= old_ig


def test_alone_it_is_still_refused_and_the_card_says_which_refusal(fresh, tmp_path):
    from mvp import importjob as IJ
    from mvp import texts as T
    bot = fresh["bot"]
    old = bot.store.person(H)["library"]
    drop(fresh, _no_followers(fresh, tmp_path))
    bot.refresher.poll(force=True)
    assert bot.store.person(H)["library"] == old
    assert [m[2] for m in fresh["ch"].outbox][-1] == T.IMPORT_NO_FOLLOWERS
    notes = {st.get("note") for st in IJ.view(bot.store, H, 1)[0]["stages"]}
    assert "the Instagram export has no followers and following file" in notes
    assert "the file was not an export this can read" not in notes
