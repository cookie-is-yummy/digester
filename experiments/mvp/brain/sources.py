"""Code's citations for a chat core answer (DESIGN 36.2): what each sentence that goes out rests on, read from the
paths the check verified (loop._finish's `cited`), never from the model's say-so.

Two kinds of source:
  item    one of their own items a sentence names (a row of an items, search or first_last result): its title, channel,
          platform, link, and what they did on which day
  count   a counted result a sentence takes a number or a name from: which tool, over what ("of what you opened"), and
          the window in code's words

-> {"sources": [...], "sentences": [{"where", "index", "refs": [n, ...]}], "chips": [{"platform", "items"}],
    "counts": {"items", "results"}}. Every title and name is already neutral (the tools wrote the rows)."""
from __future__ import annotations

import re

from . import answer as A
from . import results as R
from . import verify as V

ITEM = re.compile(r"^(r\d+)\.(items\[\d+\])(?:\.\w+)?$")
RID = re.compile(r"^(r\d+|ctx\d)\.")
FOUND = re.compile(r"^(r\d+)\.found(?:\.|$)")
SOURCES_MAX = 12
TOOL_WORDS = {"breakdown": "a count of your history", "changes": "what changed in your history",
              "compare": "two periods of your history compared", "timeline": "your history over time",
              "first_last": "the first and last of your history", "items": "a list from your history",
              "search": "a search of your items", "find": "names in your history", "learned": "your saved items",
              "ctx1": "your last four weeks", "ctx2": "your last year"}


def _item(ledger, ref, links, via=None):
    row = A._row(ledger, ref) or {}
    title = R.title_shown(row.get("title"))
    if not isinstance(title, str) or not title.strip():
        return None
    iid = row.get("item_id")
    if row.get("outside"):
        # mvp40: a row of an outside search: a new find from the web, never an item of theirs
        vid, link = row.get("video_id"), row.get("permalink")
        url = (f"https://www.youtube.com/watch?v={vid}" if isinstance(vid, str) and re.fullmatch(r"[A-Za-z0-9_-]{6,20}", vid)
               else link if isinstance(link, str) and link.startswith("https://www.instagram.com/")
               # mvp46: a page of the open web carries its own address (https only)
               else row["url"] if row.get("platform") == "web" and isinstance(row.get("url"), str)
               and row["url"].startswith("https://") else None)
        return {"kind": "web", "ref": ref, "item_id": None, "title": title.strip(),
                "channel": row.get("channel") if isinstance(row.get("channel"), str) else None,
                "platform": row.get("platform") if isinstance(row.get("platform"), str) else None,
                "url": url, "event": None, "when": None, "via": None,
                **({"video_id": vid} if url and isinstance(vid, str) and "youtube" in url else {})}
    return {"kind": "item", "ref": ref, "item_id": iid, "title": title.strip(),
            "channel": row.get("channel") if isinstance(row.get("channel"), str) else None,
            "platform": row.get("platform") if isinstance(row.get("platform"), str) else None,
            "url": links(iid) if (links and iid) else None,
            "event": row.get("how") if isinstance(row.get("how"), str) else None, "when": row.get("when"), "via": via}


def _found_rows(ledger, rid):
    r = ledger.get(rid)
    rows = (r.sheet.get("items") or []) if r is not None and isinstance(r.sheet, dict) else []
    return [x["ref"] for x in rows if isinstance(x, dict) and isinstance(x.get("ref"), str) and x.get("fit") != "weak"]


def _count(ledger, rid):
    r = ledger.get(rid)
    if r is None:
        return None
    meta = r.meta or {}
    if r.tool == "personal_context":
        return {"kind": "context", "ref": rid, "tool": r.tool, "what": "your personal context"}
    return {"kind": "count", "ref": rid, "tool": r.tool or rid, "what": TOOL_WORDS.get(r.tool or rid, "your history"),
            "base": meta.get("base"), "window": meta.get("window_said"), "filters": meta.get("filters_said")}


OWN_LINE = re.compile(r"^r\d+\.(\w+)\[(\d+)\]")


def _own_words(ledger, rid, path):
    """Whether a cited path of the personal context is a line in the person's own words (they said or typed it)."""
    m = OWN_LINE.match(path)
    r = ledger.get(rid)
    try:
        row = r.sheet[m.group(1)][int(m.group(2))]
    except Exception:  # noqa: BLE001 - not a line (their setup, a guess from history): not their words
        return False
    if not isinstance(row, dict) or m.group(1) in ("setup", "from_history"):
        return False
    return row.get("source") in ("said", "you") if "source" in row else row.get("by") == "you" or "by" not in row


def build(ledger, cited, links=None, cards=(), most=None):
    """`cited`: the record's list (loop._finish); `cards`: the answer's item cards (the model's picks), which are
    sources too, after the cited ones."""
    if not isinstance(ledger, V.Ledger):
        ledger = V.Ledger(ledger)
    sources, by_ref, sentences = [], {}, []
    own = {}     # mvp83 (app-branch C-B9): per context result, whether each cited line is the person's own words

    def add(ref, make):
        if ref in by_ref:
            return by_ref[ref]
        if len(sources) >= (most or SOURCES_MAX):
            return None
        s = make()
        if s is None:
            return None
        s["n"] = len(sources) + 1
        sources.append(s)
        by_ref[ref] = s["n"]
        return s["n"]

    for c in cited or []:
        refs, counted = [], []
        for path in c.get("paths") or []:
            f = FOUND.match(path)
            if f:
                # a count of a search's matching rows rests on those rows: each is a source (never a card of its own)
                for ref in _found_rows(ledger, f.group(1)):
                    n = add(ref, lambda ref=ref: _item(ledger, ref, links, via="found"))
                    if n and n not in refs:
                        refs.append(n)
                        counted.append(n)
                continue
            m = ITEM.match(path)
            if m:
                ref = f"{m.group(1)}.{m.group(2)}"
                n = add(ref, lambda ref=ref: _item(ledger, ref, links))
                if n and sources[n - 1].get("via"):
                    sources[n - 1]["via"] = None   # counted by an earlier sentence, named by this one: a card too
                if n in counted:
                    counted.remove(n)
            else:
                m = RID.match(path)
                n = add(m.group(1), lambda rid=m.group(1): _count(ledger, rid)) if m else None
                if n and sources[n - 1]["kind"] == "context":
                    own.setdefault(n, []).append(_own_words(ledger, m.group(1), path))
            if n and n not in refs:
                refs.append(n)
        # `counted`: the refs this sentence reaches only through a count (it names none of them)
        sentences.append({"where": c.get("where"), "index": c.get("index"), "refs": refs,
                          **({"counted": counted} if counted else {})})
    for n, marks in own.items():
        if marks and all(marks):
            sources[n - 1]["verbatim"] = True   # every line the answer rests on there is one they said or typed
    for card in cards or []:
        ref = card.get("ref")
        if isinstance(ref, str) and ITEM.match(ref):
            add(ref, lambda ref=ref: _item(ledger, ref, links))
    plats = {}
    for s in sources:
        if s["kind"] == "item":
            plats[s.get("platform") or "other"] = plats.get(s.get("platform") or "other", 0) + 1
    chips = [{"platform": p, "items": n} for p, n in sorted(plats.items(), key=lambda kv: (-kv[1], kv[0]))]
    return {"sources": sources, "sentences": sentences, "chips": chips,
            "counts": {"items": sum(1 for s in sources if s["kind"] == "item"),
                       "results": sum(1 for s in sources if s["kind"] == "count"),
                       # mvp40: new finds from an outside search, only when there are any
                       **({"web": sum(1 for s in sources if s["kind"] == "web")}
                          if any(s["kind"] == "web" for s in sources) else {})}}


def item_refs(src):
    """The items a sentence names (each becomes a card); the rows behind a cited count are sources only."""
    return [s["ref"] for s in (src or {}).get("sources") or [] if s["kind"] == "item" and s.get("via") != "found"]
