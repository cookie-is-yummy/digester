"""mvp103 (A-054, off by default): a person deletes what they kept between two days. Every library here is a
throwaway one the test importer built from the made-up exports; nothing shared is written to."""
import json
import os
import sys
from collections import Counter

import numpy as np
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_slice5 import drop, fresh  # noqa: E402,F401
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call, chat  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402


def rows_of(lib, name):
    with open(os.path.join(lib, "corpus", name), encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


@pytest.fixture()
def lib(fresh):
    """A person whose library came from one import of both made-up exports, with vectors and readings beside it."""
    bot = fresh["bot"]
    drop(fresh, fresh["ig_zip"], fresh["yt_zip"])
    assert bot.refresher.poll(force=True) == 1
    path = bot.store.person(H)["library"]
    ids = [it["id"] for it in rows_of(path, "items.jsonl")]
    d = os.path.join(path, "corpus", "emb", "oai3l_1024_q8")
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "ids.json"), "w") as f:
        json.dump(ids, f)
    np.save(os.path.join(d, "q8.npy"), np.arange(len(ids) * 4, dtype=np.int8).reshape(len(ids), 4))
    np.save(os.path.join(d, "scale.npy"), np.ones(4, dtype=np.float32))
    os.makedirs(os.path.join(path, "privacy-ai-v1"), exist_ok=True)
    with open(os.path.join(path, "privacy-ai-v1", "rows.jsonl"), "w") as f:
        for i in ids:
            f.write(json.dumps({"item": i, "private": False}) + "\n")
    fresh["path"], fresh["ids"] = path, ids
    return fresh


def busiest_day(path):
    """A day that holds dated rows, with at least one dated row on another day (so something stays)."""
    from mvp import historydelete as HD
    days = Counter(str(HD.day_of(r.get("at"), "UTC")) for r in rows_of(path, "interactions.jsonl") if r.get("at"))
    assert len(days) >= 2
    return days.most_common(1)[0][0]


def test_off_by_default_and_days_are_checked(lib):
    from mvp import historydelete as HD
    assert HD.on() is False and HD.on({"MVP_HISTORY_DELETE": "1"}) is True
    person = lib["bot"].store.person(H)
    for a, b in (("2026-13-01", "2026-12-01"), ("yesterday", "today"), ("2026-12-02", "2026-12-01"), (None, None),
                 ("2026-1-1", "2026-12-01")):
        with pytest.raises(HD.Refused):
            HD.count(lib["bot"], person, a, b)


def test_the_count_changes_nothing_and_the_delete_needs_the_count_shown(lib):
    from mvp import historydelete as HD
    bot, path = lib["bot"], lib["path"]
    day = busiest_day(path)
    person = bot.store.person(H)
    before = (rows_of(path, "items.jsonl"), rows_of(path, "interactions.jsonl"))
    got = HD.count(bot, person, day, day)
    assert set(got) == {"from", "to", "items", "rows", "undated"} and got["rows"] >= 1     # numbers only
    assert (rows_of(path, "items.jsonl"), rows_of(path, "interactions.jsonl")) == before
    for bad in (None, {}, {"items": got["items"]}, {"items": got["items"] + 1, "rows": got["rows"]},
                {"items": True, "rows": got["rows"]}):
        with pytest.raises(HD.Refused):
            HD.delete(bot, person, day, day, bad)
    assert bot.store.person(H)["library"] == path
    # a range that holds nothing deletes nothing and writes no library
    none = HD.count(bot, person, "1990-01-01", "1990-01-02")
    assert (none["items"], none["rows"]) == (0, 0)
    assert HD.delete(bot, person, "1990-01-01", "1990-01-02", none)["deleted"] is False
    assert bot.store.person(H)["library"] == path


def test_a_delete_removes_the_rows_and_everything_made_from_them_and_stays_gone(lib):
    from mvp import historydelete as HD
    bot, path = lib["bot"], lib["path"]
    day = busiest_day(path)
    person = bot.store.person(H)
    shown = HD.count(bot, person, day, day)
    old_rows = rows_of(path, "interactions.jsonl")
    inside = [r for r in old_rows if r.get("at") and str(HD.day_of(r["at"], "UTC")) == day]
    from mvp import themes as TH
    build = TH._path_folder(path)                         # a themes build of the library, as an import leaves one
    assert build.startswith(str(lib["lib"].parent))       # this test's own derived folder, never the real one
    os.makedirs(build)
    with open(os.path.join(build, "build.json"), "w") as f:
        json.dump({"items_fingerprint": TH.fingerprint(path)}, f)
    got = HD.delete(bot, person, day, day, shown, themes=False)
    assert got["deleted"] is True and (got["items"], got["rows"]) == (shown["items"], shown["rows"])
    assert not os.path.exists(build)                      # it told of what went: removed, never matched again
    new = bot.store.person(H)["library"]
    assert new != path and os.path.isdir(new)
    assert not os.path.exists(path)                       # the library the import built is removed
    items, rows = rows_of(new, "items.jsonl"), rows_of(new, "interactions.jsonl")
    ids = {it["id"] for it in items}
    assert len(items) == len(lib["ids"]) - shown["items"] and len(rows) == len(old_rows) - shown["rows"]
    assert not [r for r in rows if r.get("at") and str(HD.day_of(r["at"], "UTC")) == day]
    assert all(r["item_id"] in ids for r in rows)         # no row of an item that went
    gone = set(lib["ids"]) - ids
    assert len(gone) == shown["items"] and gone <= {r["item_id"] for r in inside}
    # an item with rows on other days stays, with the fields worked out from the rows it has left
    for it in items:
        mine = [r for r in rows if r["item_id"] == it["id"]]
        if it["id"] in {r["item_id"] for r in inside}:
            assert it["interaction_kinds"] == sorted({r["kind"] for r in mine})
    # the vectors and the readings of what went are cut, in step with the ids; the per-dimension scale is as it was
    d = os.path.join(new, "corpus", "emb", "oai3l_1024_q8")
    kept_ids = json.load(open(os.path.join(d, "ids.json")))
    q = np.load(os.path.join(d, "q8.npy"))
    assert set(kept_ids) == ids and q.shape == (len(ids), 4) and np.load(os.path.join(d, "scale.npy")).shape == (4,)
    was = {i: k for k, i in enumerate(lib["ids"])}
    assert all(int(q[k][0]) == np.int8(was[i] * 4) for k, i in enumerate(kept_ids))
    assert {r["item"] for r in rows_of(new, os.path.join("..", "privacy-ai-v1", "rows.jsonl"))} == ids
    # the sessions are worked out again from what is left
    with open(os.path.join(new, "sessions-v1", "sessions.jsonl")) as f:
        events = [e for line in f for e in json.loads(line)["events"]]
    assert all(e[0] is None or e[0] in ids for e in events)
    # nothing brings them back: a check of the empty inbox, and the count of the same range again
    assert bot.refresher.poll(force=True) == 0
    again = HD.count(bot, bot.store.person(H), day, day)
    assert (again["items"], again["rows"]) == (0, 0) and bot.store.person(H)["library"] == new
    # no list of what went is kept anywhere in the library
    man = json.load(open(os.path.join(new, "library.json")))
    assert day not in json.dumps(man) and not any(g in json.dumps(man) for g in gone)
    # the app's list of imports does not show it as one
    from mvp import importjob as IJ
    assert all(r.get("status") != "trimmed" for r in IJ.view(bot.store, H, 10))


def test_the_same_export_sent_again_brings_them_back(lib):
    from mvp import historydelete as HD
    bot, path = lib["bot"], lib["path"]
    day = busiest_day(path)
    person = bot.store.person(H)
    shown = HD.count(bot, person, day, day)
    assert shown["items"] >= 1
    HD.delete(bot, person, day, day, shown, themes=False)
    cut = bot.store.person(H)["library"]
    assert len(rows_of(cut, "items.jsonl")) == len(lib["ids"]) - shown["items"]
    drop(lib, lib["ig_zip"], lib["yt_zip"])               # the very files of the first import
    assert bot.refresher.poll(force=True) == 1
    back = bot.store.person(H)["library"]
    assert back != cut and {it["id"] for it in rows_of(back, "items.jsonl")} == set(lib["ids"])
    assert not os.path.exists(cut)                        # and the cut library is removed in its turn


def test_no_delete_beside_a_running_import(lib):
    from mvp import historydelete as HD
    bot = lib["bot"]
    day = busiest_day(lib["path"])
    person = bot.store.person(H)
    shown = HD.count(bot, person, day, day)
    bot.refresher.busy.add(H)
    with pytest.raises(HD.Refused) as e:
        HD.delete(bot, person, day, day, shown)
    assert e.value.status == 409 and bot.store.person(H)["library"] == lib["path"]
    assert H in bot.refresher.busy                        # the import's own mark is left alone


def test_over_http_it_is_off_unless_switched_on_and_the_count_holds_numbers_only(app, monkeypatch):
    body = {"from": "2026-10-01", "to": "2026-10-31"}
    assert req(app, "POST", "/app/history/delete-count", body)[0] == 404
    assert req(app, "POST", "/app/history/delete", dict(body, count={"items": 0, "rows": 0}))[0] == 404
    monkeypatch.setenv("MVP_HISTORY_DELETE", "1")
    code, _h, raw = req(app, "POST", "/app/history/delete-count", body)
    got = json.loads(raw)
    assert code == 200 and set(got) == {"from", "to", "items", "rows", "undated"}
    assert all(isinstance(got[k], int) for k in ("items", "rows", "undated"))
    assert req(app, "POST", "/app/history/delete-count", {"from": "x", "to": "y"})[0] == 400
    # a delete whose count is not the one shown is refused, and the (shared) library is left as it is
    lib = app["bot"].store.person(H)["library"]
    code, _h, raw = req(app, "POST", "/app/history/delete", dict(body, count={"items": got["items"] + 1, "rows": 0}))
    assert code == 409 and app["bot"].store.person(H)["library"] == lib


def test_other_stores_in_the_folder_lose_the_items_too_and_a_bad_copy_changes_nothing(lib, monkeypatch):
    """A founder-set library holds stores this server did not write (enrichments, a row an item). The copy is read
    back before the switch: no file of it names an item that went."""
    from mvp import historydelete as HD
    from mvp import themes as TH
    bot, path = lib["bot"], lib["path"]
    day = busiest_day(path)
    os.makedirs(os.path.join(path, "enrich"), exist_ok=True)
    with open(os.path.join(path, "enrich", "made_up.jsonl"), "w") as f:
        for i in lib["ids"]:
            f.write(json.dumps({"id": i, "summary": "x"}) + "\n")
    with open(os.path.join(path, "enrich", "text_made_up.json"), "w") as f:
        json.dump({i: "x" for i in lib["ids"]}, f)
    build = TH._path_folder(path)
    os.makedirs(build)
    with open(os.path.join(build, "build.json"), "w") as f:
        json.dump({"items_fingerprint": TH.fingerprint(path)}, f)
    person = bot.store.person(H)
    shown = HD.count(bot, person, day, day)
    # a copy that does not check out: refused, the person stays where they were, themes and all
    real = HD._cut_vectors
    monkeypatch.setattr(HD, "_cut_vectors", lambda *a: None)
    with pytest.raises(HD.Refused) as e:
        HD.delete(bot, person, day, day, shown, themes=False)
    assert e.value.status == 500 and bot.store.person(H)["library"] == path and os.path.isdir(build)
    assert [n for n in os.listdir(os.path.dirname(path)) if "-cut" in n] == []
    monkeypatch.setattr(HD, "_cut_vectors", real)
    assert HD.delete(bot, person, day, day, shown, themes=False)["deleted"] is True
    new = bot.store.person(H)["library"]
    ids = {it["id"] for it in rows_of(new, "items.jsonl")}
    gone = set(lib["ids"]) - ids
    assert gone
    assert {r["id"] for r in rows_of(new, os.path.join("..", "enrich", "made_up.jsonl"))} == ids
    assert set(json.load(open(os.path.join(new, "enrich", "text_made_up.json")))) == ids
    for root, _d, names in os.walk(new):
        for n in names:
            if n.endswith((".json", ".jsonl")):
                with open(os.path.join(root, n), encoding="utf-8") as f:
                    text = f.read()
                assert not any(f'"{g}"' in text for g in gone), n
