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
        for iid in r.get("ids") or []:
            it = view.items.get(iid)
            if it is None:
                continue
            if not any(k in kinds and (start is None or d >= start) and (end is None or d <= end)
                       for d, k in rec.events.get(iid, [])):
                continue
            items.append({"item_id": iid, "fit": fit_of(it.caption, words), "why": None})
            if len(items) >= limit * OVER:
                break
        return {"items": items, "cost_usd": r.get("cost_usd") or 0.0, "mode": r.get("mode")}

    search.opens = True    # tools.run_search adds `never_opened` and `last_opened` to each row (mvp38)
    return search
