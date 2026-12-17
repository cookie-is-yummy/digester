"""PROTOTYPE ONLY - keeping the library fresh (DESIGN.md section 11 "Keeping the library fresh", which replaces the
routine in section 9; research note export_routine.md, "Corrected recommendation").

What is automatic and what is not. A fully automatic routine is not available to a US account today (Google's Data
Portability API is not offered in the US; Meta's repeating export to outside storage is documented for the EU only).
So the person still asks Instagram and Google for each export and puts the file in their inbox (the upload box on the
test page). From there everything happens without anyone typing a command:

- An inbox folder per person: <MVP_INBOX>/<person>/ (default data/inbox/, outside git). The scheduler looks at the
  inboxes every few minutes (MVP_INBOX_MINUTES). A file there that has not changed for a minute (or that the upload box
  finished writing) is taken: an Instagram export (JSON, a zip or a folder) or a Google Takeout zip (or folder) with
  YouTube in it. Anything else is refused with a plain message.
- It is imported by the demo's own importer (experiments/demo/ingest.create_library, called, not copied) into a new
  library folder beside the old one. Nothing in an export's messages folder is read: the Instagram input handed to the
  importer is a copy holding only the export's .json files outside any "messages" folder (the importer itself would
  open DM files to find shared posts). Send-to-self shares and the other platform's items already in the old library
  are carried over, since the new export cannot hold them.
- Building the library's search vectors calls the embedding model and costs money: the cost is estimated in code from
  the items' text, and an import above MVP_IMPORT_CAP_USD (default $1.50), or one the build budget has no room for,
  is refused with a plain message. The build runs the demo engine's `prepare` (embeddings only, no te pass) with that
  cap as its own hard budget; what it spent is written to the MVP ledger with the person's handle.
- Only when the build succeeded is the person's library switched to the new folder (the old one is kept); then they
  get one message with counts (new items, by source), and their new_items rules run once, on the new items only, with
  "nothing new matched" said at most once per import. A failed build leaves the old library in use and says so.
- library_status: when the last export came in, items by source, how old the newest item is, when the next export is
  due, and the export links.
- export_routine() / offer_export_routine(): the export steps per platform and the reminder rules (for the onboarding
  slice).

Counts only are logged; no captions, titles or names. Exports are raw personal data: a file is deleted once its
import is over, whether it was imported, refused or failed (the outside review of 15 Dec: a person told "import
refused" still had their whole archive kept). What is kept of a failure is its row in `imports`: the reason and the
counts. Only with MVP_KEEP_FAILED_EXPORTS=1, for a founder's own machine, is a refused or failed file moved to
<inbox>/<person>/.failed/ instead.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import zipfile
from collections import Counter
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from . import config, llm
from . import texts as T
from .schema import RuleSpec
from .store import now_iso

sys.path.insert(0, config.DEMO)
import ig_import  # noqa: E402
import ingest  # noqa: E402
import library as LIB  # noqa: E402

PREPARE_PURPOSES = ("demo_item_vectors_3l", "demo_key_check")   # the ledger rows of a library build
IG_JSON = [suf for suf, _, _ in ig_import.SOURCES] + [ig_import.COLLECTIONS]
IG_HTML = ("saved_posts.html", "liked_posts.html")
SHARE_KINDS = ("share_self", "share_friend")
PRICES = os.path.join(config.EXP, "lib", "ai_prices.json")
EMBED_MODEL = "text-embedding-3-large"
EXPORT_LINKS = {"instagram": "https://accountscenter.instagram.com/info_and_permissions/dyi",
                "youtube": "https://takeout.google.com"}
# the reminder rules' own words (source note); library_status finds them by these openings
REMINDER_OPENING = {"instagram": "Time for a fresh Instagram export", "youtube": "Time for a fresh YouTube export"}


# ---------- inboxes ----------
def inbox_name(handle):
    """One folder name per person: the handle's letters and digits ('+15551234567' -> '15551234567')."""
    return re.sub(r"[^A-Za-z0-9]+", "_", handle or "").strip("_").lower() or "person"


def inbox_dir(handle):
    return os.path.join(config.INBOX, inbox_name(handle))


def shared_inboxes(store):
    """Inbox folder names that two or more people map to ('a.b@x.com' and 'a_b@x.com'). Such a folder is never
    imported from and the upload box refuses it: an export there could be either person's."""
    names = Counter(inbox_name(p["handle"]) for p in store.q("SELECT handle FROM people"))
    return {n for n, k in names.items() if k > 1}


def forget_inbox(store, handle):
    """review fix PRIV-5: 'delete my data' removes the person's inbox folder with everything in it (a waiting export,
    the refused or failed ones in .failed, an import's .working copy). A folder two people map to is left alone (it
    could hold the other person's export) and its path is returned for the deletion list. Returns None when removed
    or absent. Call it before the person's row is deleted."""
    d = inbox_dir(handle)
    if not os.path.isdir(d):
        return None
    if inbox_name(handle) in shared_inboxes(store):
        return d
    shutil.rmtree(d, ignore_errors=True)
    return None


def safe_filename(name):
    base = os.path.basename((name or "").replace("\\", "/"))
    # no leading "." or "_": the inbox check skips such names (its own working folders), so the file would wait forever
    base = re.sub(r"[^A-Za-z0-9._ -]+", "_", base).lstrip("._ ").rstrip(" .")
    return base[:120] or "export.zip"


def save_upload(handle, filename, stream, length, chunk=1 << 20):
    """The test page's upload box: the file goes to the person's inbox, written as .part and renamed when complete,
    so the scheduler never takes half a file. Returns the final path."""
    d = inbox_dir(handle)
    os.makedirs(d, exist_ok=True)
    name = safe_filename(filename)
    stem, ext = os.path.splitext(name)
    final, k = os.path.join(d, name), 2
    while os.path.exists(final):
        final, k = os.path.join(d, f"{stem}-{k}{ext}"), k + 1
    part = final + ".part"
    left = length
    with open(part, "wb") as f:
        while left > 0:
            buf = stream.read(min(chunk, left))
            if not buf:
                break
            f.write(buf)
            left -= len(buf)
    if left:
        os.remove(part)
        raise ValueError("the upload was cut off")
    os.replace(part, final)
    return final


# ---------- what a file is ----------
def _member_names(path):
    """Posix paths of the files inside a zip or a folder (names only; no file is opened)."""
    if os.path.isdir(path):
        out = []
        for root, dirs, files in os.walk(path):
            dirs[:] = [d for d in dirs if not d.startswith(".")]
            out += [os.path.relpath(os.path.join(root, f), path).replace(os.sep, "/") for f in files]
        return out
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            return [n.replace("\\", "/") for n in z.namelist() if not n.endswith("/")]
    return None


def classify(path):
    """('instagram' | 'takeout' | None, why). Only member names are looked at."""
    names = _member_names(path)
    if names is None:
        return None, "not_export"
    norm = [n.lstrip("./") for n in names]
    if any(n == s or n.endswith("/" + s) for n in norm for s in IG_JSON) or \
            any(ig_import.FOLLOWERS.search(n) or ig_import.FOLLOWING.search(n) for n in norm):
        return "instagram", None
    if any(ingest.YT_KEEP.search(n) for n in norm):
        return "takeout", None
    if any(n.lower().endswith(IG_HTML) for n in norm):
        return None, "html"
    return None, "not_export"


def _in_messages(name):
    return "messages" in [p.lower() for p in name.split("/")[:-1]]


def _unsafe(name):
    return name.startswith("/") or ".." in name.split("/")


def instagram_input(src, dest):
    """A zip for the importer with only the export's .json files outside any messages folder: DM files are never
    opened, and media are never copied. Returns {"files": n, "messages_left_out": m}."""
    kept = skipped = 0
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as out:
        if os.path.isdir(src):
            for root, dirs, files in os.walk(src):
                rel_root = os.path.relpath(root, src).replace(os.sep, "/")
                for d in list(dirs):
                    if d.lower() == "messages" or d.startswith("."):
                        dirs.remove(d)
                        skipped += d.lower() == "messages"
                for f in files:
                    name = f if rel_root == "." else f"{rel_root}/{f}"
                    if f.lower().endswith(".json"):
                        out.write(os.path.join(root, f), name)
                        kept += 1
        else:
            with zipfile.ZipFile(src) as z:
                for info in z.infolist():
                    name = info.filename.replace("\\", "/")
                    if name.endswith("/") or _unsafe(name):
                        continue
                    if _in_messages(name):
                        skipped += 1
                        continue
                    if name.lower().endswith(".json"):
                        out.writestr(name, z.read(info))
                        kept += 1
    return {"files": kept, "messages_left_out": skipped}


def takeout_input(src, dest):
    """A Takeout zip is passed as it is (the importer extracts only the YouTube history, playlists, subscriptions and
    My Activity files). A Takeout folder is zipped with only those files."""
    if not os.path.isdir(src):
        return src
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as out:
        for name in _member_names(src):
            if ingest.YT_KEEP.search(name) and not _unsafe(name):
                out.write(os.path.join(src, *name.split("/")), name)
    return dest


# ---------- the library's files ----------
def _jsonl(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def _write_jsonl(path, rows):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    os.replace(tmp, path)


def kept_counts(lib):
    """{platform: items} of a library, friends' posts left out, and the set of ids."""
    ids, counts = set(), Counter()
    for it in _jsonl(LIB.p(lib, "corpus", "items.jsonl")):
        if LIB.is_friend(it):
            continue
        ids.add(it["id"])
        counts[it.get("platform") or "other"] += 1
    return dict(counts), ids


def social_graph(ig_zips):
    """(mutual, following): the handles in the new Instagram export's followers and following lists (the importer's
    own reading of them; nothing else in the export is opened). None when the export has neither list."""
    ex = ig_import.Export(list(ig_zips))
    try:
        fz, gz = ex.matching(ig_import.FOLLOWERS), ex.matching(ig_import.FOLLOWING)
        if not (fz or gz):
            return None
        followers = set().union(*[ig_import.handles(ex.load(x)) for x in fz]) if fz else set()
        following = set().union(*[ig_import.handles(ex.load(x)) for x in gz]) if gz else set()
        return followers & following, following
    finally:
        ex.close()


def _relation_now(it, graph, new_rel):
    """review fix PRIV-1: an Instagram item carried over gets its owner's relation from the NEW export (someone who
    follows back is now a friend), never the relation the old library had."""
    pd = it.get("platform_data") or {}
    h = (pd.get("owner_handle") or "").lower()
    if graph is not None:
        mutual, following = graph
        return "mutual" if h in mutual else "following" if h in following else "none"
    return new_rel.get(h, pd.get("owner_relation"))


_DEPTH_RANK = {"count_only": 1, "light": 2, "full": 3}


def _row_key(r):
    """One thing the person did, as an export tells it: the item, what was done, when, and to which collection."""
    return (r.get("item_id"), r.get("kind"), r.get("at"), r.get("collection_name"))


def _resum(item, older, rows):
    """An item both exports hold, after the older file's rows joined it: the fields each importer works out from an
    item's rows are worked out again from all of them (demo/ig_import.py, youtube/takeout_import.py)."""
    item["interaction_kinds"] = sorted({r["kind"] for r in rows if r.get("kind")})
    item["importance"] = round(min(1.0, sum(float(r.get("weight") or 0) for r in rows)), 4)
    depths = [d for d in (item.get("processing_depth"), older.get("processing_depth")) if d in _DEPTH_RANK]
    if depths:
        item["processing_depth"] = max(depths, key=_DEPTH_RANK.get)
    firsts = [t for t in (item.get("first_seen_at"), older.get("first_seen_at")) if t]
    if firsts:
        item["first_seen_at"] = min(firsts)
    pd = item.get("platform_data")
    if isinstance(pd, dict) and item.get("platform") == "youtube":
        n = sum(1 for r in rows if r.get("kind") == "watch")
        if n:
            pd["watch_count"] = n
    old_pd = older.get("platform_data") or {}
    if isinstance(pd, dict) and isinstance(old_pd.get("collections"), list):
        pd["collections"] = sorted(set(pd.get("collections") or []) | set(old_pd["collections"]))


def carry_over(old_lib, new_lib, imported, graph=None):
    """Items the new export cannot hold come over from the old library: every item of a platform this import did not
    bring (a YouTube-only Takeout keeps the Instagram items, and the other way round), and, when Instagram was
    imported, the send-to-self and sent-to-someone shares (the export's messages are never read). Friends' posts never
    come over: a share's owner relation is set again from the new export (`graph`: its (mutual, following) handles,
    else the relation its own items give that owner), so an owner who is now a friend leaves the library. Returns
    counts."""
    if not old_lib or not os.path.isfile(LIB.p(old_lib, "corpus", "items.jsonl")):
        return {"items": 0, "shares": 0, "older_items": 0, "older_rows": 0}
    items = _jsonl(LIB.p(new_lib, "corpus", "items.jsonl"))
    inter = _jsonl(LIB.p(new_lib, "corpus", "interactions.jsonl"))
    by_id = {it["id"]: it for it in items}
    new_rel = {}
    for it in items:
        pd = it.get("platform_data") or {}
        if it.get("platform") == "instagram" and pd.get("owner_handle"):
            rel = pd.get("owner_relation")
            if new_rel.get(pd["owner_handle"].lower()) not in LIB.FRIEND_RELATIONS:
                new_rel[pd["owner_handle"].lower()] = rel
    old_items = {it["id"]: it for it in _jsonl(LIB.p(old_lib, "corpus", "items.jsonl")) if not LIB.is_friend(it)}
    if "instagram" in imported:
        for iid in list(old_items):
            it = old_items[iid]
            if it.get("platform") != "instagram":
                continue
            rel = _relation_now(it, graph, new_rel)
            if rel in LIB.FRIEND_RELATIONS:
                del old_items[iid]   # a friend now: their post is never used again
                continue
            if rel != (it.get("platform_data") or {}).get("owner_relation"):
                it = dict(it, platform_data=dict(it.get("platform_data") or {}, owner_relation=rel))
                old_items[iid] = it
    old_inter = _jsonl(LIB.p(old_lib, "corpus", "interactions.jsonl"))
    moved, shares = set(), 0
    for iid, it in old_items.items():
        if it.get("platform") not in imported and iid not in by_id:
            items.append(it)
            by_id[iid] = it
            moved.add(iid)
    # mvp98 (A-051): a newer export of the same platform no longer drops what only the older one held. An item the
    # new file lacks comes over whole; one both hold keeps the new file's words and gains the older file's rows.
    kept_older, older_rows, gained = set(), 0, set()
    have = {_row_key(r) for r in inter}
    for r in old_inter:
        iid = r.get("item_id")
        if iid in moved:
            inter.append(r)
        elif "instagram" in imported and r.get("kind") in SHARE_KINDS and iid in old_items \
                and old_items[iid].get("platform") == "instagram":
            if iid not in by_id:
                items.append(dict(old_items[iid]))
                by_id[iid] = items[-1]
            it = by_id[iid]
            it["interaction_kinds"] = sorted(set(it.get("interaction_kinds") or []) | {r["kind"]})
            inter.append(r)
            shares += 1
        elif iid in old_items and old_items[iid].get("platform") in imported:
            if iid not in by_id:
                items.append(old_items[iid])
                by_id[iid] = old_items[iid]
                kept_older.add(iid)
            if _row_key(r) not in have:
                have.add(_row_key(r))
                inter.append(r)
                older_rows += 1
                if iid not in kept_older:
                    gained.add(iid)
    for iid, it in old_items.items():          # an older item with no row of its own still comes over
        if it.get("platform") in imported and iid not in by_id:
            items.append(it)
            by_id[iid] = it
            kept_older.add(iid)
    if gained:
        rows_of = {}
        for r in inter:
            if r.get("item_id") in gained:
                rows_of.setdefault(r["item_id"], []).append(r)
        for iid in gained:
            _resum(by_id[iid], old_items[iid], rows_of[iid])
    if moved or shares or gained or kept_older:
        _write_jsonl(LIB.p(new_lib, "corpus", "items.jsonl"), items)
        _write_jsonl(LIB.p(new_lib, "corpus", "interactions.jsonl"), inter)
    man = LIB.read_json(LIB.p(new_lib, "library.json"), {}) or {}
    plat = Counter(it.get("platform") for it in items)
    man["counts"] = {"items": len(items), "instagram": plat.get("instagram", 0), "youtube": plat.get("youtube", 0),
                     "interactions": len(inter)}
    man["carried_over"] = {"items": len(moved), "shares": shares, "older_items": len(kept_older),
                           "older_rows": older_rows}
    LIB.write_json(LIB.p(new_lib, "library.json"), man)
    return dict(man["carried_over"])


# ---------- cost ----------
def _price_per_m():
    with open(PRICES, encoding="utf-8") as f:
        return json.load(f)["models"][EMBED_MODEL]["input_per_m"]


def estimate_usd(lib):
    """What embedding every item of the library would cost, worked out in code: the text the engine embeds is the
    caption, the creator, hashtags and collections (at most 6,000 characters an item, about 4 characters a token), at
    the verified price of text-embedding-3-large, with half again as a margin, plus the key check."""
    chars = 0
    for it in _jsonl(LIB.p(lib, "corpus", "items.jsonl")):
        pd = it.get("platform_data") or {}
        text = " ".join(str(x) for x in [it.get("caption") or "", pd.get("owner_handle") or "", pd.get("owner_name") or "",
                                         " ".join(pd.get("hashtags") or []), " ".join(pd.get("collections") or [])])
        chars += min(len(text) + 40, 6000)
    return round(chars / 4 / 1e6 * _price_per_m() * 1.5 + 0.0005, 4)


# A-061: a library of both platforms no longer needs the router file, so the first reason is not given by today's
# engine. It stays for a build whose status file an older engine wrote.
_WHY = (("router.npz", "no platform router: a library with both Instagram and YouTube needs r7/router.npz, "
                       "and no library on this server has one"),
        ("OPENAI_API_KEY", "OPENAI_API_KEY is not set in this terminal, so the items could not be embedded"),
        ("no API key", "OPENAI_API_KEY is not set in this terminal, so the items could not be embedded"),
        ("key rejected", "OpenAI refused the key"),
        ("budget", "the build's own OpenAI budget ran out"),
        ("network error", "OpenAI could not be reached"),
        ("no item has any text", "no item of the export has any text to embed"))


def _why_failed(error):
    """mvp100: the server's own log says why a build did not finish. Never the export's content or a provider's
    reply: the engine's message is matched against the causes it names itself, and beyond those only an error's
    type name, an HTTP status or the build's exit code is passed on. Anything else is left unsaid."""
    e = str(error or "")
    for mark, why in _WHY:
        if mark in e:
            return f" ({why})"
    if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*|HTTP \d{3}|prepare ended \((-?\d+|timeout)\)", e):
        return f" ({e})"
    return ""


def library_spend(lib):
    return round(sum(r.get("cost_usd") or 0.0 for r in _jsonl(os.path.join(lib, "ai_runs.jsonl"))), 6)


def prepare_library(lib, cap_usd, timeout=3600):
    """The demo engine's prepare (3-large item vectors; no te pass), in its own process, with `cap_usd` as its hard
    budget (its ledger is the new library's own, so it starts at zero). Its output is not kept: it can hold errors
    only. Returns {"ok": bool, "message": str}."""
    env = os.environ.copy()
    env.pop("DIGESTER_DATA", None)
    env["DIGESTER_OPENAI_BUDGET_USD"] = f"{cap_usd:.4f}"
    try:
        p = subprocess.run([sys.executable, config.ENGINE, "prepare", lib, "--te", "0", "--workers", "2"], env=env,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=timeout)
        code = p.returncode
    except subprocess.TimeoutExpired:
        code = "timeout"
    st = LIB.read_json(LIB.p(lib, "prepare_status.json"), {}) or {}
    ok = code == 0 and st.get("state") == "done"
    return {"ok": ok, "message": "" if ok else str(st.get("message") or f"prepare ended ({code})")[:200]}


ROUTER_ASSETS = os.path.join(config.REPO, "experiments", "demo", "assets")   # holds r7/router.npz, if kept in git


PART = re.compile(r"^(.+?)-(\d{3})\.zip$", re.I)


def export_hash(paths):
    """review fix X2: one fingerprint of what the files hold, so the same export dropped again is not built again. A
    zip is read from its own directory (each member's name, size and CRC, which the zip stores for its content), so a
    copy or a re-zip of the same content gives the same fingerprint; a folder's files are read in full."""
    import hashlib
    parts = []
    for path in paths:
        h = hashlib.sha256()
        if os.path.isdir(path):
            for name in sorted(_member_names(path) or []):
                h.update(name.encode() + b"\0")
                with open(os.path.join(path, *name.split("/")), "rb") as f:
                    for buf in iter(lambda: f.read(1 << 20), b""):
                        h.update(buf)
        elif zipfile.is_zipfile(path):
            with zipfile.ZipFile(path) as z:
                for info in sorted(z.infolist(), key=lambda i: i.filename):
                    if not info.filename.endswith("/"):
                        h.update(f"{info.filename}\0{info.file_size}\0{info.CRC}\n".encode())
        else:
            with open(path, "rb") as f:
                for buf in iter(lambda: f.read(1 << 20), b""):
                    h.update(buf)
        parts.append(h.hexdigest())
    return hashlib.sha256("\n".join(sorted(parts)).encode()).hexdigest()


def _builds_today(store, handle):
    """review fix X2: the library builds started for this person in the last 24 hours (real time, never the test
    page's clock)."""
    cutoff = time.time() - 86400
    return [t for t in (store.get_state(f"importbuilds:{handle}") or []) if t > cutoff]


def prune_old_library(store, old_lib, new_lib):
    """review fix X2: after a successful switch, the library an earlier import built is removed (derived data; a
    whole library's vectors each time otherwise). Never the library the founders set up (it has no mvp_import mark),
    never one someone still uses, never the new one. Returns True when removed."""
    if not old_lib or not os.path.isdir(old_lib) or os.path.abspath(old_lib) == os.path.abspath(new_lib):
        return False
    man = LIB.read_json(LIB.p(old_lib, "library.json"), {}) or {}
    if not man.get("mvp_import"):
        return False
    # only a library this store's own imports built (the test page and the real bot share the library folder's root)
    if not any(os.path.abspath(r["library"] or "") == os.path.abspath(old_lib)
               for r in store.q("SELECT library FROM imports WHERE status IN ('done', 'trimmed')")):   # mvp103: or a delete by date
        return False
    used ={os.path.abspath(p["library"]) for p in store.q("SELECT library FROM people") if p.get("library")}
    used |= {os.path.abspath(p["imported_from"]) for p in store.q("SELECT imported_from FROM people")
             if p.get("imported_from")}
    if os.path.abspath(old_lib) in used:
        return False
    shutil.rmtree(old_lib, ignore_errors=True)
    return True


# mvp72: why an import's unfinished stages ended, in fixed words (the import's status -> a stage's note)
IJ_WHY = {"refused": "the file was not an export this can read", "same": "this export was already imported",
          "too_many": "too many imports today", "too_costly": "over the cost cap for one import",
          "over_budget": "the budget has no room for it", "failed": "the import did not finish",
          "deleted": "the person asked for their data to be deleted"}


# ---------- the import ----------
class Refresher:
    """Looks at the inboxes (poll), imports what it finds (import_files), switches the library, tells the person and
    runs their new_items rules. `prepare` and `estimate` are replaced in tests; `background=False` runs an import in
    the calling thread."""

    def __init__(self, bot, prepare=None, estimate=None, background=True, settle_seconds=None, stages="default"):
        from . import importjob as IJ
        self.bot = bot
        # mvp72 (step 6): the stages after the switch (importjob.py). A refresher given its own build (a test) runs
        # none unless it is given them: the real ones call YouTube and the models.
        if stages == "default":
            stages = IJ.default_stages() if prepare is None and IJ.later_on() else {}
        self.stages = dict(stages or {})
        self.prepare = prepare or prepare_library
        self.estimate = estimate or estimate_usd
        self.background = background
        self.settle = config.INBOX_SETTLE_SECONDS if settle_seconds is None else settle_seconds
        self.lock = threading.Lock()
        self.busy = set()         # handles with an import running
        self.ready = set()        # files the upload box finished writing (no need to wait for them to settle)
        self.last_poll = 0.0
        self.threads = []
        self.recovered = False    # recover() runs at the first look
        self.warned = set()

    def nudge(self, path=None):
        """The upload box wrote a whole file: look at the inboxes at the next scheduler turn."""
        if path:
            self.ready.add(os.path.abspath(path))
        self.last_poll = 0.0

    def waiting(self, handle):
        d = inbox_dir(handle)
        if not os.path.isdir(d):
            return []
        out = []
        for name in sorted(os.listdir(d)):
            path = os.path.join(d, name)
            if name.startswith((".", "_")) or name.endswith((".part", ".tmp")):
                continue
            if not (os.path.isfile(path) or os.path.isdir(path)):
                continue
            if os.path.abspath(path) not in self.ready and time.time() - _mtime(path) < self.settle:
                continue   # still being copied in
            out.append(path)
        # fix pass, finding 31: a Takeout export in parts (-001.zip, -002.zip) is imported in one go, once no new part
        # of it has come for MVP_INBOX_PARTS_MINUTES; otherwise a second import would replace the first part's items
        groups = {}
        for path in out:
            m = PART.match(os.path.basename(path))
            if m:
                groups.setdefault(m.group(1).lower(), []).append(path)
        wait = config.INBOX_PARTS_MINUTES * 60
        for name in os.listdir(d):   # parts still being copied count as new parts too
            m = PART.match(name) or PART.match(re.sub(r"\.(part|tmp)$", "", name))
            if m and m.group(1).lower() in groups:
                p = os.path.join(d, name)
                if time.time() - _mtime(p) < wait:
                    out = [x for x in out if x not in groups[m.group(1).lower()]]
        return out

    def poll(self, now=None, force=False):
        """Every MVP_INBOX_MINUTES (real time): start an import for each person with a new file. Returns the number
        started."""
        if not force and time.time() - self.last_poll < config.INBOX_MINUTES * 60:
            return 0
        self.last_poll = time.time()
        if not self.recovered:
            self.recovered = True
            self.recover()
        if not os.path.isdir(config.INBOX):
            return 0
        started = 0
        shared = shared_inboxes(self.bot.store)
        for p in self.bot.store.q("SELECT handle FROM people WHERE consent_version IS NOT NULL AND paused=0"):
            h = p["handle"]
            if inbox_name(h) in shared:   # two people, one folder: whose export it is can't be told, so nobody's
                if h not in self.warned:
                    self.warned.add(h)
                    print("inbox check: two people share one inbox folder; it is left alone", file=sys.stderr)
                continue
            with self.lock:
                if h in self.busy:
                    continue
                files = self.waiting(h)
                if not files:
                    continue
                self.busy.add(h)
            started += 1
            if self.background:
                t = threading.Thread(target=self._job, args=(h, files), daemon=True, name=f"import-{inbox_name(h)}")
                self.threads.append(t)
                t.start()
            else:
                self._job(h, files)
        return started

    def _job(self, handle, files):
        try:
            self.import_files(handle, files)
        except Exception as e:  # noqa: BLE001 - the type only; never the file's content
            print(f"import error: {type(e).__name__}", file=sys.stderr)
        finally:
            with self.lock:
                self.busy.discard(handle)

    def import_files(self, handle, files, now=None):
        """One import of the files given (moved out of the inbox first). Returns the imports row as a dict."""
        bot, store = self.bot, self.bot.store
        t0 = time.time()
        person = store.person(handle)
        if person is None:
            return None
        old_lib = person["library"]
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        work = os.path.join(inbox_dir(handle), ".working", stamp)
        os.makedirs(os.path.join(work, "in"), exist_ok=True)
        claimed = []
        for f in files:   # taken out of the inbox at once, so no second look picks them up
            dest = os.path.join(work, os.path.basename(f))
            os.replace(f, dest)
            self.ready.discard(os.path.abspath(f))
            claimed.append(dest)
        # recorded at once as "running", with its working folder: a restart in the middle finds it (recover())
        row = {"handle": handle, "at": now_iso(now or bot.clock()), "old_library": old_lib, "status": "running",
               "work": work}
        row["id"] = _add_import(store, row)
        from . import importjob as IJ
        job = IJ.Job(store, row["id"], handle)      # mvp72 (step 6): its stages, each with progress, cost and time
        job.plan(later=bool(self.stages))
        job.begin("upload", total=len(claimed))
        job.end("upload", done=len(claimed))

        def finish(status, message, error=None):
            with bot.lock_for(handle):   # a deletion of this person waits for it, and it sees one that came first
                return _finish(status, message, error)

        def _finish(status, message, error=None):
            # review fix PRIV-6: the person asked for their data to be deleted while this import ran: nothing is kept
            # or moved to .failed (their export, its copy and the new library are removed) and nothing is sent or
            # recorded about them
            gone = store.person(handle) is None
            if gone:
                status, message = "deleted", None
            row.update(status=status, error=error, seconds=round(time.time() - t0, 1))
            if status != "done":
                why = IJ_WHY.get(status, "the import did not finish")
                if message == T.IMPORT_NO_FOLLOWERS:   # mvp101: the card says which refusal it was
                    why = "the Instagram export has no followers and following file"
                elif message == T.IMPORT_HTML:
                    why = "the export is in HTML; JSON is needed"
                job.close(why)
            new_lib = row.get("library")
            if new_lib and status != "done" and os.path.isdir(new_lib) and \
                    os.path.abspath(new_lib) != os.path.abspath(old_lib):
                shutil.rmtree(new_lib, ignore_errors=True)   # a failed build is derived data: removed, old kept
            if gone:
                for f in claimed:
                    _remove(f)
                shutil.rmtree(work, ignore_errors=True)
                print("import: stopped, the person asked for their data to be deleted", file=sys.stderr)
                return None
            row["id"] = _add_import(store, row)
            for f in claimed:
                if status in ("done", "same") or not keep_failed():
                    _remove(f)   # raw export: not kept, whether it was imported, imported before, refused or failed
                else:
                    failed = os.path.join(inbox_dir(handle), ".failed")
                    os.makedirs(failed, exist_ok=True)
                    os.replace(f, os.path.join(failed, f"{stamp}-{os.path.basename(f)}"))
            shutil.rmtree(work, ignore_errors=True)
            if message is not None:
                if status in RETRY_LATER and not keep_failed():
                    message += T.IMPORT_NOT_KEPT     # they will have to send it again: said, not left to find out
                bot.send(handle, message)
            why = _why_failed(error) if status == "failed" else ""
            if status == "refused":   # which of the three refusals it was (the texts are the code's own)
                why = {T.IMPORT_NO_FOLLOWERS: " (the Instagram export has no followers and following file)",
                       T.IMPORT_HTML: " (the export is in HTML; JSON is needed)"}.get(message, " (not an export this reads)")
            print(f"import: {status}{why}, {row.get('n_new', 0)} new items, {row['seconds']} s", file=sys.stderr)
            return row

        try:
            got = self._import_claimed(handle, claimed, work, row, old_lib, t0, finish, job)
            if got and got.get("status") == "done" and self.stages:
                IJ.run_later(bot, job, handle, got["library"], self.stages)
            return got
        except Exception as e:  # noqa: BLE001 - any crash of the importer or the build: the type only, never content
            if row.get("status") == "done":   # switched already: the new library stays; the imported files go
                row["error"] = type(e).__name__
                _add_import(store, row)
                for f in claimed:
                    _remove(f)
                shutil.rmtree(work, ignore_errors=True)
                print(f"import: done, then {type(e).__name__}", file=sys.stderr)
                return row
            return finish("failed", T.IMPORT_FAILED, error=type(e).__name__)

    def recover(self):
        """At the first look after a start: an import this store recorded as running was cut off by a stop. Its
        half-built library is removed (the person never switched to it) and its files go back into the inbox, so the
        import starts again; the row says "interrupted". Only folders named in this store's rows are touched, so a
        second process sharing the inbox keeps its own imports."""
        n = 0
        for r in self.bot.store.q("SELECT * FROM imports WHERE status='running'"):
            if r["handle"] in self.busy:
                continue
            person = self.bot.store.person(r["handle"])
            lib = r.get("library")
            if lib and os.path.isdir(lib) and (person is None or os.path.abspath(lib) != os.path.abspath(
                    person["library"])) and os.path.abspath(lib) != os.path.abspath(r.get("old_library") or ""):
                shutil.rmtree(lib, ignore_errors=True)
            work = r.get("work")
            if work and os.path.isdir(work) and person is not None:
                d = inbox_dir(r["handle"])
                for name in os.listdir(work):
                    if name == "in":
                        continue
                    dest, k = os.path.join(d, name), 2
                    while os.path.exists(dest):
                        dest, k = os.path.join(d, f"{k}-{name}"), k + 1
                    os.replace(os.path.join(work, name), dest)
                    self.ready.add(os.path.abspath(dest))
                    n += 1
            if work:
                shutil.rmtree(work, ignore_errors=True)
            self.bot.store.x("UPDATE imports SET status='interrupted' WHERE id=?", (r["id"],))
        # mvp72: a later stage a stop cut off is marked so (resume() runs what is left; each skips what is done)
        # (at the first look nothing of this process is running, so a stage still waiting was cut off too)
        self.bot.store.x("UPDATE import_stages SET status='interrupted', note='the server stopped' "
                         "WHERE status IN ('running', 'pending')")
        return n

    def resume(self, handle, only=None):
        """mvp72 (step 6): runs the later stages again for the person's library, on the row of the import that built
        it (or their last one). Each stage skips what it already did. Returns the import's id, or None: no import,
        one running, or no stage set up."""
        from . import importjob as IJ
        store = self.bot.store
        person = store.person(handle)
        if person is None or not self.stages:
            return None
        rows = [r for r in store.imports_of(handle, 20) if r["status"] == "done"
                and os.path.abspath(r.get("library") or "") == os.path.abspath(person["library"] or "")]
        if not rows:
            return None
        with self.lock:
            if handle in self.busy:
                return None
            self.busy.add(handle)
        job = IJ.Job(store, rows[0]["id"], handle)

        def work():
            try:
                IJ.run_later(self.bot, job, handle, person["library"], self.stages, only=only)
            finally:
                with self.lock:
                    self.busy.discard(handle)

        if self.background:
            t = threading.Thread(target=work, daemon=True, name=f"import-later-{inbox_name(handle)}")
            self.threads.append(t)
            t.start()
        else:
            work()
        return rows[0]["id"]

    def _import_claimed(self, handle, claimed, work, row, old_lib, t0, finish, job):
        bot, store = self.bot, self.bot.store
        # mvp90 (app-branch P-B2): whose files these are is kept before anything is read, so a job that is still
        # running shows on its source's page
        first = [classify(f)[0] for f in claimed]
        row["sources"] = json.dumps({"instagram": first.count("instagram"), "youtube": first.count("takeout"),
                                     "refused": sum(1 for k in first if k not in ("instagram", "takeout"))})
        _add_import(store, row)
        job.begin("read", total=len(claimed))
        ig, yt, refused, html = [], [], 0, False
        for i, f in enumerate(claimed):
            kind, why = classify(f)
            if kind == "instagram":
                dest = os.path.join(work, "in", f"instagram-{i}.zip")
                info = instagram_input(f, dest)
                row.setdefault("messages_left_out", 0)
                row["messages_left_out"] += info["messages_left_out"]
                ig.append(dest)
            elif kind == "takeout":
                yt.append(takeout_input(f, os.path.join(work, "in", f"takeout-{i}.zip")))
            else:
                refused += 1
                html = html or why == "html"
        sources = (["instagram"] if ig else []) + (["youtube"] if yt else [])
        row["sources"] = json.dumps({"instagram": len(ig), "youtube": len(yt), "refused": refused})
        if not sources:
            return finish("refused", T.IMPORT_HTML if html else T.IMPORT_NOT_EXPORT)
        # review fix X2: the same export again is never built again (a build embeds every item and is paid for), and
        # a person gets at most IMPORTS_PER_DAY builds a day, whatever they spent otherwise
        fingerprint = export_hash([f for f in claimed if classify(f)[0]])
        # mvp95 (app-branch H-B5): the accounts the person named as their own are not taken for friends. They are
        # part of what an Instagram export reads as, so the same export with another list is not "the same"
        from .appstore import own_port as OWN
        own = OWN.handles(store, handle) if ig else []
        if own:
            fingerprint = f"{fingerprint}+own:{','.join(own)}"
        if fingerprint == store.get_state(f"importhash:{handle}"):
            return finish("same", T.IMPORT_SAME)
        builds = _builds_today(store, handle)
        if len(builds) >= config.IMPORTS_PER_DAY:
            return finish("too_many", T.import_too_many(len(builds)))
        root = config.LIBRARY_ROOT or os.path.dirname(os.path.abspath(old_lib))
        # mvp115: a desktop start borrows no router file: not the checkout's, not another library's (A-061 then
        # builds and searches without one, and the library's status says which prior ran)
        borrow = not config.desktop()
        routers = [old_lib] + ([os.path.join(config.REPO, "data", "all")] if borrow else [])
        # mvp100: a first export with both platforms starts from an empty library, which has no platform router.
        # The file reads a search's vector only and is the same file in every library, so any listed one serves.
        if borrow:
            routers += [p["library"] for p in store.q("SELECT library FROM people") if p["library"] not in routers]
        # mvp102: last, the copy kept in the repo (experiments/demo/assets/r7/router.npz), when a founder has put it
        # there: with it a new computer imports both platforms with no private file at hand
        if borrow:
            routers.append(ROUTER_ASSETS)
        try:
            new_lib = ingest.create_library(root, f"{inbox_name(handle)}-{datetime.now().strftime('%Y%m%d')}",
                                            ig, yt, own_names=tuple(own), router_from=routers)
        except ValueError as e:
            return finish("refused", T.IMPORT_HTML if "HTML" in str(e) else T.IMPORT_NOT_EXPORT, error="ValueError")
        row["library"] = new_lib
        _add_import(store, row)   # recorded now: a stop during the build leaves a folder recover() must remove
        man = LIB.read_json(LIB.p(new_lib, "library.json"), {}) or {}
        if ig and any("followers" in str(w).lower() for w in man.get("warnings") or []):
            if not yt:
                return finish("refused", T.IMPORT_NO_FOLLOWERS)
            # mvp101: the YouTube export sent with it is still read. Before, one Instagram export without its
            # followers file refused both. The Instagram one is left out whole and the person is told why.
            shutil.rmtree(new_lib, ignore_errors=True)
            ig, own, sources = [], [], ["youtube"]
            fingerprint = fingerprint.split("+own:")[0]
            row["sources"] = json.dumps({"instagram": 0, "youtube": len(yt), "refused": refused + 1})
            try:
                new_lib = ingest.create_library(root, f"{inbox_name(handle)}-{datetime.now().strftime('%Y%m%d')}",
                                                ig, yt, own_names=(), router_from=routers)
            except ValueError:
                return finish("refused", T.IMPORT_NO_FOLLOWERS)
            row["library"] = new_lib
            _add_import(store, row)
            man = LIB.read_json(LIB.p(new_lib, "library.json"), {}) or {}
            bot.send(handle, T.IMPORT_NO_FOLLOWERS_REST)
        man["mvp_import"] = True   # its build rows are mirrored in the MVP ledger (llm.py counts them once)
        LIB.write_json(LIB.p(new_lib, "library.json"), man)
        graph = social_graph(ig) if ig else None
        if graph is not None and own:
            graph = (graph[0] - set(own), graph[1])
        carried = carry_over(old_lib, new_lib, set(sources), graph=graph)
        row["carried"] = carried
        try:   # mvp60: what the small model read of the old library's items comes over (privacyread)
            from . import privacyread as PR
            PR.carry(old_lib, new_lib)
        except Exception:  # noqa: BLE001 - then the items are hidden until the job is run again
            pass
        try:   # mvp98 (A-051): the session digests the person asked for come over too
            from . import sessiondigest as SD
            carried["digests"] = SD.carry(old_lib, new_lib)
        except Exception:  # noqa: BLE001 - then a digest is asked for again; the import goes on
            pass
        est = self.estimate(new_lib)
        row["estimate_usd"] = est
        n_items = (man.get("counts") or {}).get("items")
        job.end("read", done=n_items, total=n_items)
        job.begin("vectors", total=n_items, estimate=est)
        if est > config.IMPORT_CAP_USD:
            return finish("too_costly", T.import_too_costly(est, config.IMPORT_CAP_USD))
        libs = [p["library"] for p in store.q("SELECT library FROM people")]
        if llm.spent_total(libs) + est > config.TOTAL_CAP_USD:
            return finish("over_budget", T.import_over_budget())
        store.set_state(f"importbuilds:{handle}", builds + [time.time()])
        try:
            res = self.prepare(new_lib, config.IMPORT_CAP_USD)
        except Exception as e:  # noqa: BLE001
            res = {"ok": False, "message": type(e).__name__}
        cost = library_spend(new_lib)
        row["cost_usd"] = cost
        if cost:
            # review fix X4: the build's tokens ride on its one row, since a failed build's own ledger is removed
            rows = _jsonl(os.path.join(new_lib, "ai_runs.jsonl"))
            llm.log_spend(handle, "mvp_import", cost, model=EMBED_MODEL, n=man.get("counts", {}).get("items"),
                          in_tokens=sum(int(r.get("in_tokens") or 0) for r in rows), calls=len(rows))
        if not res.get("ok"):
            job.end("vectors", "failed", note="the build did not finish", cost=cost)
            return finish("failed", T.IMPORT_FAILED, error=(res.get("message") or "")[:200])
        job.end("vectors", cost=cost, done=n_items)
        job.begin("switch")
        # ---------- round 10, slice S: the new library's caption marks, before the person is switched to it ----------
        try:
            from . import captionmark
            captionmark.ensure_lib(new_lib)
        except Exception as e:  # noqa: BLE001 - without the file no item is marked (today's answers); never a failed import
            print(f"import: caption marks not built ({type(e).__name__})", file=sys.stderr)
        # ---------- end round 10, slice S ----------
        totals, new_ids = kept_counts(new_lib)
        _, old_ids = kept_counts(old_lib)
        fresh = new_ids - old_ids
        by_source = Counter()
        for it in _jsonl(LIB.p(new_lib, "corpus", "items.jsonl")):
            if it["id"] in fresh:
                by_source[it.get("platform") or "other"] += 1
        row.update(counts=json.dumps(totals), new_counts=json.dumps(dict(by_source)), n_new=len(fresh))
        with bot.lock_for(handle):
            if store.person(handle) is None:   # deleted during the build (PRIV-6): removed, nothing sent
                return finish("deleted", None)
            store.switch_library(handle, new_lib)
            if ig:   # which of their own accounts this library was built with (own_port's listing says so)
                OWN.mark_applied(store, handle, own)
            row.update(status="done", seconds=round(time.time() - t0, 1))
            row["id"] = _add_import(store, row)
            job.end("switch", done=len(fresh))
            store.set_state(f"importhash:{handle}", fingerprint)
            try:
                prune_old_library(store, old_lib, new_lib)   # review fix X2: the library the last import built
            except OSError:
                pass
            person = store.person(handle)
            held = {"fresh": sorted(fresh), "by_source": dict(by_source), "totals": totals, "refused": refused}
            now = bot.clock()
            if bot._held_now(person, now):
                # fix pass, finding 32: in quiet hours or a snooze, the import's message and its new_items answers
                # wait; the scheduler sends them when the quiet block (and the snooze) ends
                prev = store.get_state(f"heldimport:{handle}") or {}
                if prev:   # two imports in one night: one message, with every new item
                    held["fresh"] = sorted(set(prev.get("fresh") or []) | set(held["fresh"]))
                    for k, v in (prev.get("by_source") or {}).items():
                        held["by_source"][k] = held["by_source"].get(k, 0) + v
                    held["refused"] += prev.get("refused") or 0
                store.set_state(f"heldimport:{handle}", held)
            else:
                announce_import(bot, person, held, now)
        for f in claimed:
            _remove(f)
        shutil.rmtree(work, ignore_errors=True)
        print(f"import: done, {len(fresh)} new items, {row['seconds']} s, "
              f"{len(new_ids) / max(row['seconds'], 1e-9):.0f} items/s", file=sys.stderr)
        return row


def _mtime(path):
    if os.path.isdir(path):
        times = [os.path.getmtime(path)]
        for root, _, files in os.walk(path):
            times += [os.path.getmtime(os.path.join(root, f)) for f in files]
        return max(times)
    return os.path.getmtime(path)


RETRY_LATER = ("failed", "too_many")    # nothing wrong with the file: the same one can be sent again


def keep_failed():
    return os.environ.get("MVP_KEEP_FAILED_EXPORTS") == "1"


def _remove(path):
    if os.path.isdir(path):
        shutil.rmtree(path, ignore_errors=True)
    elif os.path.exists(path):
        os.remove(path)


IMPORT_COLS = ("handle", "at", "status", "sources", "library", "old_library", "counts", "new_counts", "estimate_usd",
               "cost_usd", "error", "seconds", "work")


def _add_import(store, row):
    vals = {k: row.get(k) for k in IMPORT_COLS}
    if row.get("id"):
        sets = ", ".join(f"{k}=?" for k in vals)
        store.x(f"UPDATE imports SET {sets} WHERE id=?", (*vals.values(), row["id"]))
        return row["id"]
    return store.x(f"INSERT INTO imports({','.join(vals)}) VALUES({','.join('?' * len(vals))})",
                   tuple(vals.values())).lastrowid


def announce_import(bot, person, held, now):
    """The import's one message (counts) and the new_items answers on the items it added."""
    h = person["handle"]
    capped = []
    answers, nothing, ended = run_new_items(bot, person, set(held.get("fresh") or []), now, capped=capped)
    msg = T.import_done(dict(held.get("by_source") or {}), held.get("totals") or {}, refused=held.get("refused") or 0)
    if nothing:   # at most once per import
        msg += "\n" + T.nothing_new_matched(nothing)
    if ended:
        msg += "\n" + T.new_items_ended(ended)
    if capped:
        # review fix X3: a rule held for the budget is said, and it runs on these items once the cap allows
        msg += "\n" + T.new_items_over_cap([g for _, g in capped])
        prev = bot.store.get_state(f"heldnew:{h}") or {}
        bot.store.set_state(f"heldnew:{h}", {
            "fresh": sorted(set(prev.get("fresh") or []) | set(held.get("fresh") or [])),
            "rules": sorted(set(prev.get("rules") or []) | {rid for rid, _ in capped})})
    bot.send(h, msg)
    for r, spec, m, run_id, after in answers:
        _deliver_new(bot, person, r, spec, m, run_id, after)


def release_new_items(bot, person, held, now):
    """review fix X3: the new_items rules an import held for the budget run now, on the items it added. Returns False
    while the person is still over a cap (nothing is run)."""
    if bot._over_cap(person):
        return False
    capped = []
    answers, nothing, _ = run_new_items(bot, person, set(held.get("fresh") or []), now, capped=capped,
                                        only_rules=set(held.get("rules") or []))
    if capped:   # over the cap again part way: those wait for the next release
        bot.store.set_state(f"heldnew:{person['handle']}", dict(held, rules=sorted({rid for rid, _ in capped})))
    if nothing:
        bot.send(person["handle"], T.nothing_new_matched(nothing))
    for r, spec, m, run_id, after in answers:
        _deliver_new(bot, person, r, spec, m, run_id, after)
    return True


# ---------- new_items rules ----------
def run_new_items(bot, person, new_ids, now, capped=None, only_rules=None):
    """Each active new_items rule of the person runs once, on the items the import added. Returns (answers to send,
    goals of the rules where nothing new matched, goals of the rules that ended because their end date passed). Snooze
    and the budget are respected and recorded. `capped` (a list) gets (rule id, goal) of each rule held because the
    person is over a spending cap (review fix X3); `only_rules` limits the run to those rule ids (their release)."""
    from .texts import LAST_SEND
    h = person["handle"]
    answers, nothing, ended = [], [], []
    if person.get("paused"):
        return answers, nothing, ended
    for r in bot.store.rules(h, statuses=("active",)):
        spec = RuleSpec.model_validate(r["spec"])
        if spec.when.type != "new_items" or spec.content.source not in ("library", "recent", "trends"):
            continue
        if only_rules is not None and r["id"] not in only_rules:
            continue
        if spec.when.until and now.astimezone(ZoneInfo(person["timezone"])).date().isoformat() > spec.when.until:
            bot.store.set_slot(r["id"], None, "done")
            ended.append(spec.content.goal)   # the import message says so
            continue
        snooze = person.get("snooze_until")
        if snooze and now < datetime.fromisoformat(snooze):
            bot.store.add_run(handle=h, rule_id=r["id"], kind="scheduled", status="snoozed", at=now_iso(now))
            continue
        if not new_ids:
            if spec.content.source != "trends":   # round 8 (BN3): nothing new, so the counts have not changed
                nothing.append(spec.content.goal)
            continue
        if spec.content.source != "trends" and bot._over_cap(person):   # round 8: trends cost nothing
            bot.store.add_run(handle=h, rule_id=r["id"], kind="scheduled", status="over_cap", at=now_iso(now))
            if capped is not None:
                capped.append((r["id"], spec.content.goal))
            continue
        msg, run_id, n = bot.run(person, spec, "scheduled", rule_id=r["id"], request_text=r.get("text"),
                                 only_ids=set(new_ids))
        bot.store.update_rule(r["id"], last_run_at=now_iso(now))
        if bot._run_failed(run_id):
            continue
        if not n:
            bot.store.x("UPDATE runs SET status='none' WHERE id=?", (run_id,))
            if spec.content.source != "trends":   # round 8 (BN3): no topics to count is not "nothing new matched"
                nothing.append(spec.content.goal)
            continue
        after = ""
        if spec.when.max_sends:
            sent = bot.store.one("SELECT COUNT(*) n FROM runs WHERE rule_id=? AND kind='scheduled' AND status IN "
                                 "('sent','none_sent','unknown')", (r["id"],))["n"] + 1
            if sent >= spec.when.max_sends:
                bot.store.set_slot(r["id"], None, "done")
                after = "\n" + LAST_SEND
        answers.append((r, spec, msg, run_id, after))
    return answers, nothing, ended


def _deliver_new(bot, person, r, spec, msg, run_id, after):
    try:
        bot.deliver(person, spec, msg, run_id, kind="scheduled", rule_id=r["id"], slot=now_iso(bot.clock()),
                    request_text=r.get("text"), after=after)
    except Exception as e:  # noqa: BLE001
        bot.store.x("DELETE FROM deliveries WHERE run_id=?", (run_id,))
        bot.store.x("UPDATE runs SET status='send_failed', error=? WHERE id=?", (type(e).__name__, run_id))
        return
    bot.store.x("UPDATE runs SET status='sent' WHERE id=?", (run_id,))


# ---------- library_status ----------
def _day(dt, tz):
    return dt.astimezone(ZoneInfo(tz)).strftime("%A %-d %B")


def _ago(days):
    return "today" if days == 0 else "yesterday" if days == 1 else f"{days} days ago" if days > 0 else \
        f"in {-days} days"


def library_status(bot, person, now, steps=False):
    """The reply to "did my export come in?": when the last export came in, items by source, how old the newest item
    is, when the next export is due (the reminder rule, else the last import plus the platform's interval), and the
    export links. Code works out every number."""
    h, tz = person["handle"], person["timezone"]
    today = now.astimezone(ZoneInfo(tz)).date()
    imp = bot.store.one("SELECT * FROM imports WHERE handle=? AND status='done' ORDER BY id DESC LIMIT 1", (h,))
    last = None
    last_at = None
    if imp:
        last_at = datetime.fromisoformat(imp["at"])
        new = json.loads(imp["new_counts"] or "{}")
        n = sum(new.values())
        days = (today - last_at.astimezone(ZoneInfo(tz)).date()).days
        last = (f"Your last export came in on {_day(last_at, tz)} ({_ago(days)}), with {n} new "
                f"{'item' if n == 1 else 'items'}.")
    view = bot.view(person["library"])
    counts = Counter(it.platform for it in view.items.values())
    counts = {p: counts[p] for p in ("instagram", "youtube") if counts.get(p)}
    dates = [max(it.dates.values())[:10] for it in view.items.values() if it.dates]
    newest = None
    if dates:
        d = datetime.fromisoformat(max(dates)).date()
        newest = f"The newest thing in it is from {d.strftime('%-d %B %Y')} ({_ago((today - d).days)})."
    due = _export_due(bot.store, h, tz, today, counts, last_at, dates)
    next_due = (T.cap_first("; ".join(due)) + ".") if due else "Send me a new export whenever you like."
    links = [(p, EXPORT_LINKS[p]) for p in counts]
    msg = T.library_status_message(last, counts, newest, next_due, links)
    if steps:   # "how do I export?", "how do I get my new saves in?" (findings 43 and 60)
        msg += "\n\n" + routine_text(export_routine(tuple(counts) or ("instagram", "youtube")))
    return msg


def export_due(bot, person, now):
    """Round 8 (BN5, the recap): the "next export is due" phrases library_status says, one per platform."""
    h, tz = person["handle"], person["timezone"]
    today = now.astimezone(ZoneInfo(tz)).date()
    imp = bot.store.one("SELECT at FROM imports WHERE handle=? AND status='done' ORDER BY id DESC LIMIT 1", (h,))
    view = bot.view(person["library"])
    counts = Counter(it.platform for it in view.items.values())
    counts = {p: counts[p] for p in ("instagram", "youtube") if counts.get(p)}
    dates = [max(it.dates.values())[:10] for it in view.items.values() if it.dates]
    return _export_due(bot.store, h, tz, today, counts, datetime.fromisoformat(imp["at"]) if imp else None, dates)


def _export_due(store, h, tz, today, counts, last_at, dates):
    """Per platform: the reminder rule's next send, else the last import (or the newest item) plus its interval."""
    due = []
    for platform in counts:
        rule = next((r for r in store.rules(h, statuses=("active",))
                     if (r["spec"].get("content") or {}).get("source") == "note"
                     and str((r["spec"].get("content") or {}).get("text") or "").startswith(REMINDER_OPENING[platform])),
                    None)
        if rule and rule.get("next_run_at"):
            at = datetime.fromisoformat(rule["next_run_at"])
            due.append(f"your next {T.PLATFORM_NAMES[platform]} export is due {_day(at, tz)}, and I'll remind you")
            continue
        base = last_at.astimezone(ZoneInfo(tz)).date() if last_at else \
            (datetime.fromisoformat(max(dates)).date() if dates else today)
        when = base + timedelta(days=config.EXPORT_EVERY_DAYS[platform])
        word = "was due" if when < today else "is due"
        due.append(f"your next {T.PLATFORM_NAMES[platform]} export {word} around {when.strftime('%A %-d %B')}")
    return due


# ---------- the export routine (for onboarding) ----------
def export_routine(platforms=("instagram", "youtube"), tester=False):
    """The export steps, per platform, for the person to follow once and then whenever they are reminded.

    Returns {platform: {"name", "link", "steps": [str], "tick": [str], "never": [str], "where": str, "every": str,
    "every_days": int, "automatic": str, "not_automatic": str}}. Official links only (Instagram's Accounts Center
    export page, Google Takeout); the choices to tick, never Messages; where the file must go: the upload box on the test
    page, or for a real tester (tester=True) the route the research note recommends, a Google Drive folder shared with
    the bot's inbox account, which a founder still moves into the inbox by hand. No step needs a password from us, no
    logged-in automation. Some menu labels come from community guides, not Google's or Meta's own pages."""
    inbox = config.INBOX_EMAIL or "the bot's inbox account (the founders give you the address)"
    upload = "Put the zip in the upload box on the test page. I add it by myself within a few minutes."
    drive = (f"Share that Google Drive folder with {inbox} as a Viewer. Picking files up from Drive isn't automatic "
             "yet: a founder moves each new file into your inbox, and I add it from there.")
    automatic = ("Once the file is in your inbox, I add it, switch to your updated library, tell you what's new and run "
                 "your \"when I save something new\" rules. Nobody types a command.")
    out = {}
    if "instagram" in platforms:
        out["instagram"] = {
            "name": "Instagram", "link": EXPORT_LINKS["instagram"],
            "tick": ["Saved", "Likes", "Followers and following", "Ads and topics"],
            "never": ["Messages"],
            "steps": [
                f"Open {EXPORT_LINKS['instagram']} (Instagram's own export page, in Accounts Center).",
                "Choose to download your information, pick your Instagram account, and choose only some of it.",
                "Tick Saved, Likes, Followers and following, and Ads and topics. Leave Messages unticked.",
                ("Choose Google Drive as where it goes, " if tester else "Choose to download it to your device, ")
                + "with date range All time, format JSON (not HTML) and media quality Low.",
                "Submit. Instagram tells you when the file is ready; it can take a while."
                + ("" if tester else " Then download the zip."),
            ],
            "where": drive if tester else upload,
            "every": "every 4 weeks", "every_days": config.EXPORT_EVERY_DAYS["instagram"],
            "automatic": automatic,
            "not_automatic": ("Asking Instagram for the export and putting the file in your inbox. A repeating "
                              "Instagram export isn't confirmed for US accounts, so I remind you every 4 weeks."),
        }
    if "youtube" in platforms:
        out["youtube"] = {
            "name": "YouTube", "link": EXPORT_LINKS["youtube"],
            "tick": ["YouTube and YouTube Music: history, playlists and subscriptions", "history as JSON"],
            "never": ["every other Google product"],
            "steps": [
                "Check that YouTube watch history is on for the Google account you watch on: without it the export "
                "is empty.",
                f"On a computer, open {EXPORT_LINKS['youtube']} (Google Takeout).",
                "Click Deselect all, then tick YouTube and YouTube Music.",
                "Under All YouTube data included, keep only history, playlists and subscriptions. Under Multiple "
                "formats, set history to JSON.",
                ("Next step: choose Add to Drive, " if tester else "Next step: choose to get a download link by email, ")
                + "Export every 2 months for 1 year, file type .zip, and the largest size.",
                "Create the export. Google emails you when it's ready" + ("." if tester else "; download the zip."),
            ],
            "where": drive if tester else upload,
            "every": "every 2 months", "every_days": config.EXPORT_EVERY_DAYS["youtube"],
            "automatic": automatic,
            "not_automatic": ("Google repeats the export every 2 months for a year, but the file still has to reach "
                              "your inbox, so I remind you when each one is due."),
        }
    return out


def routine_text(routine):
    """The routine as one message: per platform its steps, where the file goes, then what is automatic and what not."""
    lines = []
    for p in ("instagram", "youtube"):
        r = routine.get(p)
        if not r:
            continue
        lines.append(f"{r['name']}, {r['every']}:")
        lines += [f"{i}. {s}" for i, s in enumerate(r["steps"], 1)]
        lines.append(f"{len(r['steps']) + 1}. {r['where']}")
        lines.append("")
    any_r = next(iter(routine.values()), None)
    if any_r:
        low = lambda x: x[0].lower() + x[1:]   # noqa: E731
        lines.append("What happens by itself: " + low(any_r["automatic"]))
        lines.append("What doesn't: " + " ".join(low(r["not_automatic"]) if i == 0 else r["not_automatic"]
                                                 for i, r in enumerate(routine.values())))
    return "\n".join(lines).strip()


def reminder_spec(platform, now, tz, tester=False):
    """A repeating plain reminder (source note) for one platform: every 4 weeks for Instagram (on today's weekday),
    every 2 months for YouTube (on today's day of the month, 28 at most), at 10am, the first one an interval from now."""
    local = now.astimezone(ZoneInfo(tz)).date()
    where = "put it in the Drive folder you shared" if tester else "put the zip in the upload box"
    if platform == "instagram":
        text = (f"{REMINDER_OPENING['instagram']}: open {EXPORT_LINKS['instagram']}, ask for Saved, Likes, Followers "
                f"and following, and Ads and topics as JSON, all time, no Messages. Then {where}.")
        when = {"type": "schedule", "days": [local.strftime("%a").upper()[:3]], "every_weeks": 4, "times": ["10:00"],
                "start": (local + timedelta(days=28)).isoformat()}
    else:
        text = (f"{REMINDER_OPENING['youtube']}: open {EXPORT_LINKS['youtube']} on a computer, pick only YouTube "
                f"(history, playlists, subscriptions; history as JSON) and make a .zip. Then {where}.")
        day = min(local.day, 28)
        y, m = (local.year, local.month + 2) if local.month <= 10 else (local.year + 1, local.month - 10)
        when = {"type": "schedule", "every_months": 2, "month_days": [day], "times": ["10:00"],
                "start": local.replace(year=y, month=m, day=day).isoformat()}
    return RuleSpec.model_validate({"when": when, "content": {"source": "note", "text": text}})


def offer_export_routine(bot, handle, platforms=None, tester=False, now=None):
    """For onboarding: the export steps for the person's platforms (default: the ones in their library) and an offer
    of the reminder rules, which they confirm like any rule (a pending preview; "yes" starts them all, "no" none).
    Returns the message text; the caller sends it. Nothing starts until they say yes."""
    person = bot.store.person(handle)
    now = now or bot.clock()
    if platforms is None:
        platforms = sorted(bot.view(person["library"]).platforms() & {"instagram", "youtube"})
    platforms = [p for p in (platforms or ()) if p in EXPORT_LINKS] or ["instagram", "youtube"]   # only these two
    routine = export_routine(platforms, tester=tester)
    specs = [(p, reminder_spec(p, now, person["timezone"], tester=tester)) for p in ("instagram", "youtube")
             if p in routine]
    first, *more = specs
    bot.store.set_pending(handle, "confirm_rule", {
        "text": f"export reminders ({first[0]})", "spec": first[1].stored(), "run_id": None,
        "more": [{"text": f"export reminders ({p})", "spec": s.stored()} for p, s in more]}, at=now)
    # fix pass 2, finding 43: at setup one line; the steps go out with each reminder (reminder_message) and on
    # request (library_status with steps)
    return T.export_offer([p for p, _ in specs])


REMINDER_NAME = {"instagram": "Instagram export reminder", "youtube": "YouTube export reminder"}


def reminder_name(text):
    """Fix pass 4, finding 83 (and 75): the short name of an export reminder ("YouTube export reminder"), for "my rules"
    and for the interpreter's list of rules; its steps go out with the reminder itself. None for any other text."""
    for p, opening in REMINDER_OPENING.items():
        if str(text or "").startswith(opening):
            return REMINDER_NAME[p]
    return None


def reminder_message(text, tester=False):
    """The send of an export reminder: its opening line, then that platform's steps (finding 43). None for any other
    reminder."""
    for p, opening in REMINDER_OPENING.items():
        if str(text or "").startswith(opening):
            return f"{opening}. Here's how:\n\n" + routine_text(export_routine((p,), tester=tester))
    return None


# ---------- round 10, slice W (W3, design B3): regular exports asked for in plain words, read by code ----------
# "how do i send you a new export", "where do i upload my new export": the steps (library_status with steps)
EXPORT_HOW = re.compile(
    r"\bwhere\s+(?:do|should|can)\s+i\s+(?:upload|put|send|drop)\s+(?:my|the|a)\s+(?:new\s+)?(?:instagram\s+|youtube\s+)?"
    r"(?:export|takeout|zip|file)\b"
    r"|\bhow\s+(?:do|can|should)\s+i\s+(?:send|give|get|upload)\s+(?:you\s+)?(?:my|a|the)\s+(?:new\s+)?"
    r"(?:instagram\s+|youtube\s+)?(?:export|takeout)\b(?:\s+(?:to\s+you|in))?\W*$"
    r"|^\W*(?:i\s+want\s+to\s+|let\s+me\s+|can\s+i\s+)?send\s+you\s+(?:a|my)\s+new\s+(?:instagram\s+|youtube\s+)?export\W*$",
    re.I)
# "remind me every month to send my youtube takeout": an export reminder at the interval named
EXPORT_REMIND = re.compile(
    r"\bremind\s+me\s+(?:(?P<every>every\s+(?:(?P<n>\d+|two|three|four|six)\s+)?(?P<unit>weeks?|months?))\s+)?"
    r"to\s+(?:send|export|download|get|do)\s+(?:you\s+)?(?:my|an?)\s+(?:new\s+|fresh\s+)?"
    r"(?P<what>(?:youtube\s+|instagram\s+)?(?:takeout|export|data)|instagram|youtube)\b", re.I)
# "export to you regularly", "sync my saves", "set it up so my youtube export comes by itself"
_EXPORT_SUBJECT = r"(?=.*\b(?:instagram|youtube|takeout|saves|library|data|to you|send you|get you|give you|to u)\b)"
EXPORT_REGULAR = re.compile(
    rf"\bexports?\b(?=.*\b(?:regularly|automatically|every|each|by itself|on (?:its|their) own|on a schedule|"
    rf"keep coming)\b){_EXPORT_SUBJECT}"
    r"|\b(?:sync|keep)\s+my\s+(?:saves|library|instagram|youtube)\b(?:\s+\w+){0,2}?\s*(?:up to date|synced|in sync)\b"
    r"|\bmy\s+(?:saves|library)\s+(?:to\s+)?(?:sync|stay synced|update)\s+(?:automatically|by itself|on (?:its|their) own)"
    r"|^\W*(?:can you\s+|please\s+)?sync\s+my\s+(?:saves|library|instagram|youtube)\W*$"
    r"|\bset\s+(?:it|this|that)\s+up\s+so\s+(?:that\s+)?(?:my\s+)?(?:youtube|instagram)(?:\s+and\s+(?:youtube|instagram))?"
    r"\s+exports?\b"
    # checks of round 10 (reading): Spanish ("cómo te mando mis guardados de instagram cada mes")
    r"|\b(?:te\s+)?(?:mando|env[ií]o|paso|mandar|enviar|pasar)(?:te)?\s+(?:mis\s+)?(?:guardados|exportaci[oó]n(?:es)?|"
    r"datos|likes)\b(?=.*\b(?:cada\s+(?:semana|mes|d[ií]a)|todas\s+las\s+semanas|todos\s+los\s+meses|"
    r"autom[aá]ticamente|regularmente|seguido)\b)"
    # checks of round 10 (reading): "help me send you my exports regularly" (the person's words before the export)
    r"|^(?=.*\b(?:send|get|give)\s+(?:you|u)\b)(?=.*\bexports?\b)(?=.*\b(?:regularly|automatically|every|each|weekly|"
    r"monthly|by\s+itself)\b)"
    # checks of round 10 (reading): "how can i get my instagram saves to you every week", "can u pull my youtube likes
    # automatically": the same facts (no app pulls Instagram saves; YouTube by its own sign-in)
    r"|\b(?:get|send|give|bring)\s+(?:you\s+|u\s+)?(?:all\s+)?my\s+(?:new\s+)?(?:instagram|insta|ig|youtube|yt)\s+"
    r"(?:saves|saved\s+posts|likes|history|data|stuff)\s+(?:to\s+(?:you|u)\s+)?(?:every\s+(?:week|month|day)|each\s+"
    r"(?:week|month)|weekly|monthly|regularly|automatically|by\s+itself|on\s+(?:its|their)\s+own)\b"
    r"|\b(?:pull|import|fetch|grab|sync|get)\s+(?:in\s+)?(?:all\s+)?my\s+(?:new\s+)?(?:instagram|insta|ig|youtube|yt)\s+"
    r"(?:saves|saved\s+posts|likes|history|data|stuff)\s+(?:automatically|by\s+itself|on\s+(?:its|their)\s+own|"
    r"regularly|every\s+(?:week|month|day)|each\s+(?:week|month)|weekly|monthly)\b", re.I)
# "steps" right after the export reply said to say it (state exportsteps:<handle>, a day)
EXPORT_STEPS = re.compile(r"^\W*(?:(?:ok|okay|yes|sure)[\s,]+)?(?:(?:send|give|show)\s+(?:me\s+)?)?(?:the\s+)?steps"
                          r"(?:\s+please)?\W*$", re.I)
_NUM = {"two": 2, "three": 3, "four": 4, "six": 6}


def export_kind(text):
    """'how' | 'remind' | 'regular' | None, from the person's words."""
    t = " ".join((text or "").split())
    if not t or len(t) > 400:
        return None
    if EXPORT_REMIND.search(t):
        return "remind"
    if EXPORT_HOW.search(t):
        return "how"
    if EXPORT_REGULAR.search(t):
        # "how do i set it up so my exports come by themselves?": the steps
        return "how" if re.search(r"^\W*how\s+(?:do|can|should|would)\s+i\b|^\W*how\s+to\b", t, re.I) else "regular"
    return None


def export_platforms(bot, person, text=""):
    """The platforms the words name (takeout is YouTube), else the ones in the person's library, else both."""
    named = [p for p, w in (("instagram", r"\binstagram\b"), ("youtube", r"\b(?:youtube|takeout)\b"))
             if re.search(w, text or "", re.I)]
    if named:
        return named
    try:
        have = sorted(bot.view(person["library"]).platforms() & {"instagram", "youtube"})
    except Exception:  # noqa: BLE001 - no library yet: both
        have = []
    return have or ["instagram", "youtube"]


def reminders_on(store, handle):
    """{platform: next send (aware datetime)} for the person's active export reminders."""
    out = {}
    for r in store.rules(handle, statuses=("active",)):
        c = r["spec"].get("content") or {}
        for p, opening in REMINDER_OPENING.items():
            if c.get("source") == "note" and str(c.get("text") or "").startswith(opening) and r.get("next_run_at") \
                    and p not in out:
                out[p] = datetime.fromisoformat(r["next_run_at"])
    return out


def _nexts(store, handle, tz, platforms=("instagram", "youtube")):
    on = reminders_on(store, handle)
    return [(p, on[p].astimezone(ZoneInfo(tz))) for p in ("instagram", "youtube") if p in on and p in platforms]


def upload_where(bot):
    return T.UPLOAD_HERE if getattr(bot.channel, "name", "") == "web" else T.UPLOAD_TEST_PAGE


def _yt_connect(bot, h):
    from . import yt_auth   # slice Y: the YouTube bullet gains its line once YouTube can be connected
    try:
        return bool(yt_auth.connectable(bot.store, h)) and not yt_auth.connected(bot.store, h)
    except Exception:  # noqa: BLE001
        return False


def export_offer_waiting(bot, h, now):
    """The setup's export reminder offer, when it waits for a yes (a pending confirm_rule), else None."""
    from .handler import EXPORT_REMINDER
    pending = bot._live_pending(h, now)
    if pending and pending["kind"] == "confirm_rule" and EXPORT_REMINDER.match(str(pending["payload"].get("text") or "")):
        return pending
    return None


def _steps_offered(bot, h, now):
    bot.store.set_state(f"exportsteps:{h}", {"at": now_iso(now),
                                             "run_id": (bot.store.last_answer(h) or {}).get("run_id")})


def _remind_spec(platform, m, now, tz):
    """The export reminder at the interval the words name ("every month"), else the usual one."""
    spec = reminder_spec(platform, now, tz)
    if not m.group("every"):
        return spec, None
    n = m.group("n")
    n = int(n) if n and n.isdigit() else _NUM.get((n or "").lower(), 1)
    local = now.astimezone(ZoneInfo(tz)).date()
    stored = spec.stored()
    if m.group("unit").lower().startswith("week"):
        n = max(1, min(n, 8))
        stored["when"] = {"type": "schedule", "days": [local.strftime("%a").upper()[:3]], "times": ["10:00"],
                          **({"every_weeks": n} if n > 1 else {}),
                          "start": (local + timedelta(days=7 * n)).isoformat()}
        every = "every week" if n == 1 else f"every {n} weeks"
    else:
        n = max(1, min(n, 12))
        day = min(local.day, 28)
        mo = local.month - 1 + n
        start = local.replace(year=local.year + mo // 12, month=mo % 12 + 1, day=day)
        stored["when"] = {"type": "schedule", "every_months": n, "month_days": [day], "times": ["10:00"],
                          "start": start.isoformat()}
        every = "every month" if n == 1 else f"every {n} months"
    return RuleSpec.model_validate(stored), every


IG_REPEAT = re.compile(r"\b(?:instagram|insta|ig)\b(?=.*\bexport)(?=.*\b(?:repeat\w*|regular(?:ly)?|every\s+week|weekly|"
                       r"automatic(?:ally)?|on\s+its\s+own|by\s+itself|schedul\w*)\b)(?!.*\bremind)", re.I)


def export_text(bot, person, text, now, kind=None):
    """The reply to an export request, built by code (dates from the reminders' own schedule). While the setup's offer
    of export reminders waits, the request is the yes to it and starts them. None when the words are not an export
    request. Sends nothing."""
    from .schedule import next_run
    h, tz = person["handle"], person["timezone"]
    kind = kind or export_kind(text)
    # second merge of round 10 (seam d): "make my instagram export repeat" gets slice Y's weekly-export link (the
    # verdict's Y5: export_reads sends it), the same line hook 5b gives, whichever read takes the message
    if kind in (None, "how") and IG_REPEAT.search(" ".join((text or "").split())):
        return T.ig_schedule()
    if kind is None:
        return None
    if kind == "how":
        return library_status(bot, person, now, steps=True)
    platforms = export_platforms(bot, person, text)
    if kind == "remind":
        m = EXPORT_REMIND.search(" ".join(text.split()))
        what = m.group("what").lower()
        p = "instagram" if "instagram" in what else "youtube" if re.search(r"youtube|takeout", what) else platforms[0]
        on = _nexts(bot.store, h, tz, (p,))
        if on:
            _steps_offered(bot, h, now)
            return T.export_on(on)
        spec, every = _remind_spec(p, m, now, tz)
        first = next_run(spec.when, tz, now, anchor=now, quiet=bot.store.quiet(h))
        if first is None:
            return None
        bot.store.set_pending(h, "confirm_rule", {"text": f"export reminders ({p})", "spec": spec.stored(),
                                                  "run_id": None, "more": []}, at=now)
        return T.export_remind_offer(p, every or ("every 4 weeks" if p == "instagram" else "every 2 months"),
                                     first.astimezone(ZoneInfo(tz)))
    facts = T.export_facts(platforms, upload_where(bot), yt_connect=_yt_connect(bot, h))
    _steps_offered(bot, h, now)
    pending = export_offer_waiting(bot, h, now)
    if pending is not None:   # the offer the setup made is waiting: this request is the yes to it
        bot.store.clear_pending(h)
        bot._tl.join_write = True
        try:
            bot._start_export_reminders(person, [pending["payload"]] + list(pending["payload"].get("more") or []),
                                        say=False)
        finally:
            bot._tl.join_write = False
        nexts = _nexts(bot.store, h, tz)
        return facts + ("\n\n" + T.export_setup_done(nexts) if nexts else "")
    on = _nexts(bot.store, h, tz)
    if on:
        return T.export_on(on)
    offer_export_routine(bot, h, platforms=platforms, now=now)   # one yes starts them (a pending confirm_rule)
    return facts + "\n\n" + T.EXPORT_OFFER_TAIL


def export_steps_asked(bot, person, text, now):
    """'steps' within a day of the export reply that said to say it, with no newer answer: the steps."""
    h = person["handle"]
    if not EXPORT_STEPS.match(text or ""):
        return None
    st = bot.store.get_state(f"exportsteps:{h}")
    if not st or now - datetime.fromisoformat(st["at"]) > timedelta(hours=24) \
            or (bot.store.last_answer(h) or {}).get("run_id") != st.get("run_id"):
        return None
    return library_status(bot, person, now, steps=True)


def export_reads(bot, person, text, now):
    """Hook 5a (answer_normally, after _rule_reads): an export request read by code, no model call. Returns the
    reply's reference, or None when the message is not one."""
    msg = export_steps_asked(bot, person, text, now) or export_text(bot, person, text, now)
    if msg is None:
        return None
    bot.note(intent="library_status")
    return bot.send(person["handle"], msg)
# ---------- end round 10, slice W ----------
