"""mvp103 (A-054; off unless MVP_HISTORY_DELETE=1): a person deletes what they kept between two dates.

The amendment is accepted by one founder; the other's yes is owed, so nothing here runs by default.

How it works, and why it is built this way:
- A library is never edited in place. A copy is written without the rows in the range, and the person is switched
  to it, as an import switches them. Every cache keyed on the library's path then starts again by itself.
- The range is two days in the person's time zone, both included. A row goes when its day is inside. An item goes
  when it had a dated row and none is left; its undated rows (a collection it sits in) go with it. An item that
  never had a date is not touched, and is counted apart.
- Nothing remembers what was deleted (the founder's choice). An export that holds the items brings them back, the
  same file included: the mark that refuses a file sent twice is cleared.
- No paid request is made: the kept vectors and readings are cut down, not built again. Themes are the exception:
  the old build is removed and a new one is written in the background, which names themes with a model.
- The counts say numbers only. No title or name is in any answer (friends' posts are counts only: rule 8).
"""
import json
import os
import shutil
import sys
import threading
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

VERSION = "history-delete-v1"


class Refused(Exception):
    def __init__(self, text, status=400):
        super().__init__(text)
        self.text, self.status = text, status


def on(environ=None):
    return (os.environ if environ is None else environ).get("MVP_HISTORY_DELETE", "0") == "1"


def _zone(tz):
    try:
        return ZoneInfo(tz or "UTC")
    except Exception:  # noqa: BLE001 - an unknown zone reads as UTC, as the rest of the server does
        return timezone.utc


def day_of(at, tz):
    """The person's own day of a row's time, or None for a row with no usable time."""
    if not at:
        return None
    try:
        d = datetime.fromisoformat(str(at).replace("Z", "+00:00"))
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(_zone(tz)).date()


def span(start, end):
    """The two days asked for, checked. -> (date, date)."""
    try:
        a, b = date.fromisoformat(str(start)), date.fromisoformat(str(end))
    except (TypeError, ValueError):
        raise Refused("Give two days as YYYY-MM-DD.") from None
    if not (isinstance(start, str) and isinstance(end, str) and len(start) == 10 and len(end) == 10):
        raise Refused("Give two days as YYYY-MM-DD.")
    if a > b:
        raise Refused("The first day is after the last.")
    return a, b


def _jsonl(path):
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                yield json.loads(line)
            except ValueError:
                continue


def plan(lib, tz, a, b):
    """What a delete of [a, b] would remove from this library. -> {"rows": set of row indexes that go,
    "items": set of item ids that go, "touched": ids that stay with fewer rows, "undated": items with no date}."""
    inside, outside, undated_rows = {}, set(), {}
    for k, r in enumerate(_jsonl(os.path.join(lib, "corpus", "interactions.jsonl"))):
        iid = r.get("item_id")
        d = day_of(r.get("at"), tz)
        if d is None:
            undated_rows.setdefault(iid, []).append(k)
        elif a <= d <= b:
            inside.setdefault(iid, []).append(k)
        else:
            outside.add(iid)
    gone = {i for i in inside if i not in outside}
    rows = {k for ks in inside.values() for k in ks}
    rows |= {k for i in gone for k in undated_rows.get(i, [])}
    ids = {it.get("id") for it in _jsonl(os.path.join(lib, "corpus", "items.jsonl"))}
    dated = set(inside) | outside
    return {"rows": rows, "items": gone & ids, "touched": (set(inside) - gone) & ids,
            "undated": len(ids - dated)}


def _figures(p, a, b):
    return {"from": a.isoformat(), "to": b.isoformat(), "items": len(p["items"]), "rows": len(p["rows"]),
            "undated": p["undated"]}


def count(bot, person, start, end):
    """What would go, in numbers only. Nothing is changed."""
    a, b = span(start, end)
    lib = person.get("library")
    if not lib or not os.path.isdir(lib):
        raise Refused("There is no library to delete from yet.", 409)
    return _figures(plan(lib, person.get("timezone"), a, b), a, b)


def _write_jsonl(path, rows):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    os.replace(tmp, path)


def _cut_vectors(lib, gone):
    """Every vector set of the library loses the rows of the items that went. Nothing is embedded again."""
    import numpy as np
    root = os.path.join(lib, "corpus", "emb")
    if not os.path.isdir(root):
        return
    for name in sorted(os.listdir(root)):
        d = os.path.join(root, name)
        ids_path = os.path.join(d, "ids.json")
        if not os.path.isfile(ids_path):
            continue
        shutil.rmtree(os.path.join(d, "parts"), ignore_errors=True)     # an unfinished build's pieces
        with open(ids_path, encoding="utf-8") as f:
            ids = json.load(f)
        keep = [k for k, i in enumerate(ids) if str(i) not in gone]
        if len(keep) == len(ids):
            continue
        for fn in sorted(os.listdir(d)):
            if not fn.endswith(".npy"):
                continue
            if fn == "scale.npy":
                continue            # one number a dimension, not a row an item (c85_lib.QMat): it stays as it is
            m = np.load(os.path.join(d, fn))
            if m.ndim >= 1 and m.shape[0] == len(ids):
                np.save(os.path.join(d, fn), np.ascontiguousarray(m[keep]))
        with open(ids_path + ".tmp", "w", encoding="utf-8") as f:
            json.dump([ids[k] for k in keep], f)
        os.replace(ids_path + ".tmp", ids_path)


def _cut_readings(lib, gone):
    from . import privacyread as PR
    path = os.path.join(PR.folder(lib), "rows.jsonl")
    if os.path.isfile(path):
        _write_jsonl(path, [r for r in _jsonl(path) if not (isinstance(r, dict) and r.get("item") in gone)])


def _session_rows(lib):
    from . import sessions as SES
    return {r.get("id"): r.get("events") for r in _jsonl(os.path.join(SES.folder(lib), "sessions.jsonl"))}


def _cut_digests(lib, before, after):
    """A digest of an estimated session that changed, or is no more, is removed: it told of items that went."""
    from . import sessiondigest as SD
    d = SD.folder(lib)
    if not os.path.isdir(d):
        return 0
    n = 0
    for name in sorted(os.listdir(d)):
        sid = name[:-5] if name.endswith(".json") else None
        if sid and sid.startswith("imp_") and before.get(sid) != after.get(sid):
            os.remove(os.path.join(d, name))
            n += 1
    return n


def _new_folder(old_lib):
    root, base = os.path.dirname(os.path.abspath(old_lib)), os.path.basename(os.path.abspath(old_lib))
    base = base.split("-cut")[0]
    for k in range(1, 1000):
        path = os.path.join(root, f"{base}-cut{k}")
        if not os.path.exists(path):
            return path
    raise Refused("The library could not be written.", 500)


def build(old_lib, tz, p):
    """The library without what `p` names, in a new folder beside the old one. -> its path."""
    from . import captionmark, refresh
    from . import sessions as SES
    LIB = refresh.LIB
    new_lib = _new_folder(old_lib)
    before = _session_rows(old_lib)
    shutil.copytree(old_lib, new_lib, ignore=shutil.ignore_patterns("sessions-v1", "marks", "*.tmp", "parts"))
    try:
        inter = os.path.join(new_lib, "corpus", "interactions.jsonl")
        kept_rows, by_item = [], {}
        for k, r in enumerate(_jsonl(os.path.join(old_lib, "corpus", "interactions.jsonl"))):
            if k not in p["rows"]:
                kept_rows.append(r)
                by_item.setdefault(r.get("item_id"), []).append(r)
        _write_jsonl(inter, kept_rows)
        items = []
        for it in _jsonl(os.path.join(old_lib, "corpus", "items.jsonl")):
            if it.get("id") in p["items"]:
                continue
            if it.get("id") in p["touched"]:
                refresh._resum(it, {}, by_item.get(it.get("id"), []))   # what the importers work out from its rows
            items.append(it)
        _write_jsonl(os.path.join(new_lib, "corpus", "items.jsonl"), items)
        _cut_vectors(new_lib, p["items"])
        _cut_readings(new_lib, p["items"])
        SES.build(new_lib, tz or "UTC")
        _cut_digests(new_lib, before, _session_rows(new_lib))
        try:
            captionmark.ensure_lib(new_lib)
        except Exception as e:  # noqa: BLE001 - as an import: without the file no item is marked
            print(f"history delete: caption marks not built ({type(e).__name__})", file=sys.stderr)
        man = LIB.read_json(LIB.p(new_lib, "library.json"), {}) or {}
        totals, _ids = refresh.kept_counts(new_lib)
        if isinstance(man.get("counts"), dict):
            man["counts"] = dict(man["counts"], items=len(items), interactions=len(kept_rows))
        man["mvp_import"] = True          # a library this server wrote: the next import may remove it
        man.pop("carried_over", None)
        LIB.write_json(LIB.p(new_lib, "library.json"), man)
        return new_lib, totals
    except Exception:
        shutil.rmtree(new_lib, ignore_errors=True)
        raise


def _drop_themes(lib):
    """The themes found for the old library held the items that went: the build is removed, never matched again."""
    from . import themes as TH
    folder, how = TH.find(lib)
    if how and os.path.isdir(folder) and os.path.realpath(folder).startswith(os.path.realpath(TH.derived_home())):
        shutil.rmtree(folder, ignore_errors=True)
        return True
    return False


def _themes_again(bot, handle, lib):
    def run():
        from . import themes as TH
        try:
            TH.build(lib, person=handle, log=lambda *a, **k: None)
        except Exception as e:  # noqa: BLE001 - themes are absent until the next import builds them
            print(f"history delete: themes not rebuilt ({type(e).__name__})", file=sys.stderr)
    t = threading.Thread(target=run, daemon=True, name="themes-after-delete")
    t.start()
    return t


def delete(bot, person, start, end, expect, themes=True):
    """Deletes the range. `expect`: the {"items", "rows"} the person was shown; a library that changed since is
    refused (409) with nothing done. -> the figures of what went, and whether an older copy stays on disk."""
    from . import refresh
    a, b = span(start, end)
    h = person["handle"]
    if not isinstance(expect, dict) or not all(isinstance(expect.get(k), int) and not isinstance(expect.get(k), bool)
                                               for k in ("items", "rows")):
        raise Refused("Send the count you were shown.")
    ref = bot.refresher
    with ref.lock:
        if h in ref.busy:
            raise Refused("An import is running. Try again when it is done.", 409)
        ref.busy.add(h)                 # no import starts beside it
    try:
        with bot.lock_for(h):
            person = bot.store.person(h)
            old_lib = person and person.get("library")
            if not old_lib or not os.path.isdir(old_lib):
                raise Refused("There is no library to delete from yet.", 409)
            p = plan(old_lib, person.get("timezone"), a, b)
            out = _figures(p, a, b)
            if (out["items"], out["rows"]) != (expect["items"], expect["rows"]):
                raise Refused("Your library changed since the count. Count again.", 409)
            if not p["rows"]:
                return dict(out, deleted=False, olderCopyKept=False)
            had_themes = _drop_themes(old_lib)
            new_lib, totals = build(old_lib, person.get("timezone"), p)
            store = bot.store
            store.switch_library(h, new_lib)
            # recorded as the imports are: the only record of a library this server wrote for them
            refresh._add_import(store, {"handle": h, "at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                                        "status": "trimmed", "sources": "{}", "library": new_lib,
                                        "old_library": old_lib, "counts": json.dumps(totals), "new_counts": "{}",
                                        "seconds": 0})
            store.del_state(f"importhash:{h}")             # the same export sent again is read again
            for t in ("profile_guess", "facts", "ranked_cache"):
                store.x(f"DELETE FROM {t} WHERE library=?", (old_lib,))
            with bot._views_lock:
                for key in [k for k in bot.views if (k[0] if isinstance(k, tuple) else k) in
                            (old_lib, os.path.abspath(old_lib))]:
                    bot.views.pop(key, None)
            try:
                pruned = refresh.prune_old_library(store, old_lib, new_lib)
            except OSError:
                pruned = False
            print(f"history delete: {out['items']} items, {out['rows']} rows", file=sys.stderr)
        if themes and had_themes:
            _themes_again(bot, h, new_lib)
        first = person.get("imported_from")
        older = not pruned or bool(first and os.path.isdir(first)
                                   and os.path.abspath(first) != os.path.abspath(new_lib))
        return dict(out, deleted=True, olderCopyKept=older)
    finally:
        with ref.lock:
            ref.busy.discard(h)
