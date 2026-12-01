"""PROTOTYPE ONLY - the links-only mode (mvp48, DESIGN 37.3i): as many of their items as fit, as links, no text.

The model writes the searches; code does the rest. Every row a search of this turn found gets a match score from
what the row already holds (nothing is stored): how well it fits the words asked, where the engine ranked it, how many
of the turn's searches found it, and how the video was received. Rows under the floor are left out, the rest are
ranked, cut to LINKS_MAX, and then shuffled for showing, so a long list does not read as getting worse on the way down.
"""
import hashlib
import random
import re

LINKS_MAX = 30        # links in one answer
SEARCH_LIMIT = 30     # rows a search keeps in this mode (8 at most otherwise)
FLOOR = 0.5           # the least match score a link may have
W_FIT, W_QUALITY = 0.7, 0.3
FIT = {"clear": 1.0, "close": 0.7, "weak": 0.25}
RANK_DROP = 0.4       # the last row of a search keeps this much less of its fit than the first
AGAIN = 0.1           # for each further search of the turn that found the same item (twice at most)
NEUTRAL = 0.5         # an item with no public counts (every Instagram post) is neither helped nor hurt
BANDS = ((0.75, "Strong match"), (0.6, "Good match"), (0.0, "Fair match"))
NOTE = ("They switched on links only: they want as many fitting items of their own as there are, as links, with no "
        "text. Call search now and nothing else: one search, or two in one response when what they asked has two "
        "angles, with the window and the kind (saved, opened) they named. A row is matched on the item's own words, "
        "so write each search as the words such videos carry in their titles, captions and descriptions: the "
        "subject, its usual names and close words, not only the few words they typed. Do not call give_answer: "
        "code scores the rows, leaves out the weak ones and shows the links.")
NONE_LINE = "Nothing in your history fits that well enough to link. Try other words?"
_REF = re.compile(r"^(r\d+)\.items\[(\d+)\]$")


def quality(row):
    """0..1 from the video's public counts (videoinfo.reception), NEUTRAL where there are none."""
    try:
        from .. import videoinfo as VI
        s = VI.reception(row.get("video_views"), row.get("video_likes"))[0]
    except Exception:  # noqa: BLE001 - no counts on this computer
        s = None
    return NEUTRAL if s is None else float(s)


def band(score):
    return next(word for least, word in BANDS if score >= least)


def rows_of(rec, ledger):
    """[(row, place 0..1 down a full search)] for every row of this turn's searches of their own items."""
    out = []
    for c in rec.get("calls") or []:
        env = c.get("result") or {}
        if c.get("name") != "search" or env.get("is_error") or not env.get("rid"):
            continue
        r = ledger.get(env["rid"])
        rows = (r.sheet.get("items") or []) if r is not None and isinstance(r.sheet, dict) else []
        rows = [x for x in rows if isinstance(x, dict) and x.get("item_id") and _REF.match(str(x.get("ref") or ""))]
        for k, x in enumerate(rows):
            # the place is against a full search, so the last row of a short one is not marked down for being last
            out.append((x, min(1.0, k / (SEARCH_LIMIT - 1))))
    return out


def pick(found, floor=FLOOR, most=LINKS_MAX):
    """The links, best first: [{"ref", "item_id", "score", "fit", "quality", "match"}], and how many rows were read."""
    best, times = {}, {}
    for row, place in found:
        iid = row["item_id"]
        fit = FIT.get(row.get("fit"), FIT["weak"]) * (1.0 - RANK_DROP * place)
        times[iid] = times.get(iid, 0) + 1
        if iid not in best or fit > best[iid][0]:
            best[iid] = (fit, row)
    out = []
    for iid, (fit, row) in best.items():
        fit = min(1.0, fit + AGAIN * min(times[iid] - 1, 2))
        q = quality(row)
        score = round(W_FIT * fit + W_QUALITY * q, 3)
        if score >= floor:
            out.append({"ref": row["ref"], "item_id": iid, "score": score, "fit": round(fit, 3),
                        "quality": round(q, 3), "match": band(score)})
    out.sort(key=lambda x: (-x["score"], x["ref"]))
    return out[:most], len(best)


def by_platform(found, picks):
    """{"platform": {"read", "linked", "weak"}}: counts only, so a platform whose rows never pass shows up."""
    rows, out = {}, {}
    for row, _place in found:
        rows.setdefault(row["item_id"], row)
    linked = {p["item_id"] for p in picks}
    for iid, row in rows.items():
        d = out.setdefault(str(row.get("platform") or "other"), {"read": 0, "linked": 0, "weak": 0})
        d["read"] += 1
        d["linked"] += iid in linked
        d["weak"] += row.get("fit") not in ("clear", "close")
    return out


def shown_order(picks, seed):
    """The picks in the order shown: shuffled, the same way for the same seed (the ranked order stays on the record)."""
    out = list(picks)
    random.Random(int(hashlib.sha256(str(seed).encode()).hexdigest()[:16], 16)).shuffle(out)
    return out
