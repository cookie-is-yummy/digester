"""The chat core's search of their own items, through the engine today's bot already uses (retrieve.ranked: the same
pool, the same cache of ranked lists, the same failure rules). No second engine and no new model call.

The engine ranks ids and gives no score, so `fit` is read by code from the item's own text (a judgment, to be
measured against marks before it is trusted):

  clear   every content word of the query is in the item's own text
  close   some content word is
  weak    none is: the engine ranked it near by meaning only (the model is told to judge such a row by its title and
          matched line, and to leave it out when it is not about what they asked)

tools.run_search still keeps only what they may see, of the kind and window asked, and writes the why-line from the
item's own text. A ranking that failed raises (the tool's error result, never "nothing found")."""
from __future__ import annotations

import re

from .. import history as Hm
from .. import retrieve
from .. import videoinfo as VI

OVER = 4            # rows handed to the tool per row asked (it drops hidden items and same-title copies)
HOW = {"opened": "watched", "liked": "liked", "saved": "saved", "any": "any"}


def on(environ=None):
    from . import switches
    return switches.on("search", environ)


def words_of(query):
    return [w for w in re.findall(r"[a-z0-9]+", (query or "").lower()) if w not in Hm.STOP and len(w) > 2]


def fit_of(text, words):
    held = sum(1 for w in words if Hm.holds(text or "", w))
    if words and held == len(words):
        return "clear"
    return "close" if held else "weak"


RECALL = 40   # items brought in by their stored description alone, at most (a judgment; not measured)


def info_rows():
    """mvp45 (A-024 step 1): the stored description, tags and topics of their YouTube videos, in the one-switch
    version and when the videoinfo job has run; else {} and the search is as before."""
    from . import switches as SW
    if not SW.smart():
        return {}
    try:
        return VI.load()
    except Exception:  # noqa: BLE001
        return {}


def enough(held, n):
    """Whether `held` of a query's `n` words is a match by a description: every word of a short query, else at
    least half and never fewer than two (one common word in 600 characters is no match)."""
    return held >= (n if n <= 2 else max(2, -(-n // 2)))


def described_fit(fit, text, words):
    """The fit of a row once its stored description is read too: clear with every word, close with enough of them,
    else what the title alone gave."""
    held = sum(1 for w in words if Hm.holds(text, w))
    if words and held == len(words):
        return "clear"
    return "close" if enough(held, len(words)) else fit


def with_described(ids, view, info, words, in_scope=None):
    """The engine's order, with items woven in whose title and stored description, tags or topics together hold
    enough of the query's words (`enough`), most words first, then the better received: one after every two of the
    engine's. Only items of the window and kind asked (`in_scope`). The engine reads titles; a description can say
    what a title does not. Not measured: a retrieval stage with no eval yet."""
    ids = list(ids)
    if not info or not words:
        return ids
    have = set(ids)
    extra = []
    for iid, it in view.items.items():
        row = info.get(it.video_id) if it.video_id else None
        if row is None or iid in have:
            continue
        text = f"{it.caption} {VI.text_of(row)}"
        held = sum(1 for w in words if Hm.holds(text, w))
        if enough(held, len(words)) and (in_scope is None or in_scope(iid)):
            extra.append((-held, -(VI.reception(row.get("views"), row.get("likes"))[0] or 0.0), iid))
    extra = [i for _h, _s, i in sorted(extra)[:RECALL]]
    out = []
    while ids or extra:
        out += ids[:2]
        ids = ids[2:]
        if extra:
            out.append(extra.pop(0))
    return out


def engine_search(bot):
    """The callable a Turn takes as `search`: (turn, query, how, start, end, limit) -> {"items", "cost_usd", "mode"}."""

    def search(turn, query, how, start, end, limit):
        lib = turn.person["library"]
        view, rec = turn.lib.view, turn.lib.rec
        if not view.items:
            return {"items": [], "cost_usd": 0.0, "mode": "empty"}
        r = retrieve.ranked(bot.pool, lib, query, store=getattr(bot, "store", None), now=turn.now)
        kinds = set(Hm.HOW_KINDS[HOW.get(how, "any")])
        words = words_of(query)
        items = []
        info = info_rows()
        def in_scope(iid):
            return any(k in kinds and (start is None or d >= start) and (end is None or d <= end)
                       for d, k in rec.events.get(iid, []))
        for iid in with_described(r.get("ids") or [], view, info, words, in_scope):
            it = view.items.get(iid)
            if it is None:
                continue
            if not in_scope(iid):
                continue
            row = info.get(it.video_id) if info and it.video_id else None
            fit = fit_of(it.caption, words)
            if row is not None and fit != "clear":
                fit = described_fit(fit, f"{it.caption} {VI.text_of(row)}", words)
            items.append({"item_id": iid, "fit": fit, "why": None})
            if len(items) >= limit * OVER:
                break
        return {"items": items, "cost_usd": r.get("cost_usd") or 0.0, "mode": r.get("mode")}

    search.opens = True    # tools.run_search adds `never_opened` and `last_opened` to each row (mvp38)
    return search
