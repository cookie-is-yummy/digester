"""PROTOTYPE ONLY - mvp112 (the outside review of 15 Dec): does an ask only for something from outside the history
leave the history alone, while an ask about the history still reads it?

Each made-up message of evalset/scope_prompts.jsonl is one turn of a new person on the made-up library. `kind` is
"outside" (nothing of their history is wanted), "history" or "both"; `web` says whether that person has allowed web
search. Code marks:

  answered   the chat core's answer went out
  no_read    no tool that reads their items was called
  right      an outside line read nothing of theirs; a history line read something; a "both" line is not marked
  told       an outside line without web search says how to turn it on ("allow web search")
  no_theirs  an outside line's answer holds no count of items and no "you saved", "you watched" and the like
  web_as_set the model was offered web_search exactly when the line's person has allowed it (else the line measures
             nothing)

    python3 -m mvp.eval_scope --dry                           no model, no money: the plumbing only
    python3 -m mvp.eval_scope --before --out data/mvp/eval_scope_before
                                                              brain_v10 as it runs today
    python3 -m mvp.eval_scope --out data/mvp/eval_scope       brain_v12 with the rule. About 15 turns each

Compare the two: `right`, `told` and `no_theirs` should be every line under brain_v12, and `answered` must not fall.
Ordinary answers are compared on the ten conversations: python3 -m mvp.eval_ten --set scope --out data/mvp/eval_ten_scope
What a live run sends out: rows of the made-up library and the made-up messages, to the model. The lines with `web`
true also send a few words of their made-up message to the model's web search (--skip-web leaves those lines out)."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
from datetime import timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
SET = os.path.join(HERE, "evalset", "scope_prompts.jsonl")
READS = ("find", "breakdown", "timeline", "changes", "compare", "first_last", "items", "search", "learned",
         "similar_channels")
THEIRS = re.compile(r"\b\d[\d,]*\s+(?:of your\s+)?(?:items?|videos?|saves?|reels?|posts?|shorts?|channels?)\b|"
                    r"\byou(?:'ve| have)? (?:saved|watched|opened|liked)\b", re.I)
TOLD = re.compile(r"allow web search", re.I)


def run(out_dir, dry, only, max_usd, before=False, skip_web=False):
    base = tempfile.mkdtemp(prefix="eval_scope_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")   # live: the ledger in use, so the caps count
    os.environ.update({"MVP_SMART": "1", "MVP_BRAIN": "1", "MVP_BRAIN_WEB": "1", "MVP_WEB_SEARCH": "1", "MVP_APP_API": "1",
                       "MVP_BRAIN_PROMPT": "brain_v10", "MVP_BRAIN_SUGGEST": "0",
                       "MVP_BRAIN_SCOPE": "0" if before else "1"})
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    os.environ.pop("YOUTUBE_API_KEY", None)        # no search of YouTube: the web lines measure web_search alone
    os.environ["MVP_INSIGHT"] = os.environ.get("MVP_INSIGHT", "0")
    sys.path.insert(0, EXP)
    from mvp import eval_next as EN
    lines = [p for p in EN.load(SET) if (not only or p["id"] in only) and not (skip_web and p.get("web"))]
    os.environ["MVP_BRAIN_PEOPLE"] = ",".join(EN.handle_of(k) for k in range(len(lines)))
    os.environ["MVP_APP_HANDLE"] = EN.handle_of(0)
    from mvp import brainwire as BW
    from mvp import config, llm
    from mvp.channels.app import AppChannel
    from mvp.brain import outsideweb as OW
    from mvp.core import Bot
    from mvp.eval import next_library as NL
    from mvp.selftest import WordPool
    from mvp.store import Store
    lib = NL.build(base)
    clock = [NL.NOW]
    ch = AppChannel(port=0, serve=False)
    bot = Bot(ch, store=Store(config.DB), pool=WordPool(), clock=lambda: clock[0])
    bot.max_per_minute = None
    people = os.path.join(base, "people.json")
    with open(people, "w", encoding="utf-8") as f:
        json.dump({EN.handle_of(k): {"name": "Tester", "library": lib, "timezone": EN.TZ} for k in range(len(lines))}, f)
    bot.load_people(people)
    ch.attach(bot)
    bot.channel = ch
    ch.ready = True
    if dry:
        EN.install_dry(bot)
    metas, said, keep, keep_send = [], [], ch.send_meta, ch.send
    offered, real_provider = [], BW.provider

    class Seen:
        """The turn's provider, noting the names of the tools each request offers the model."""

        def __init__(self, inner):
            self._inner = inner

        def __getattr__(self, name):
            return getattr(self._inner, name)

        def send(self, system, tools, messages, **kw):
            offered.append([t.get("name") for t in tools or [] if isinstance(t, dict)])
            return self._inner.send(system, tools, messages, **kw)
    BW.provider = lambda b, h=None: Seen(real_provider(b, h))

    def send_meta(h, meta):
        metas.append(meta)
        return keep(h, meta)

    def send(h, text, *a, **kw):
        said.append(str(text))
        return keep_send(h, text, *a, **kw)
    ch.send_meta, ch.send = send_meta, send
    rows, spent = [], 0.0
    md = [f"# eval_scope ({BW.prompt_version()}){' (dry)' if dry else ''}: made-up library and messages\n"]
    for k, p in enumerate(lines):
        if max_usd is not None and spent >= max_usd:
            md.append("\n_stopped: the run reached its spending limit_\n")
            break
        h = EN.handle_of(k)                      # a new person each line: no turn reads another's
        bot.store.set_consent(h, "eval-consent+anthropic")
        if p.get("web"):                         # as their own "allow web search" and its yes to the open web leave it
            bot.store.set_state(OW.ALLOW_STATE.format(h=h), {"on": True, "open_web": True})
        clock[0] = clock[0] + timedelta(minutes=1)
        n0, m0, o0 = len(said), len(metas), len(offered)
        bot._tl.brain_last = None
        err = None
        try:
            bot.on_message(h, p["say"])
        except Exception as e:  # noqa: BLE001 - recorded, and the run goes on
            err = type(e).__name__
        reply = "\n".join(t for t in said[n0:] if t)
        d = getattr(bot._tl, "brain_last", None) or {}
        rec = d.get("rec") if isinstance(d.get("rec"), dict) else {}
        cost = float(rec.get("cost_usd") or 0.0)
        spent += cost
        tools = [c.get("name") for c in rec.get("calls") or []]
        kind, no_read = p.get("kind"), not any(t in READS for t in tools)
        outside = kind == "outside"
        offered_web = any("web_search" in names for names in offered[o0:])
        # what the answer drew on, by kind (item, web, context...), and what code noted on the way: without these
        # a reply with no title in its words cannot be told from one that cites a page
        src = [x.get("kind") for x in (rec.get("sources") or {}).get("sources") or [] if isinstance(x, dict)]
        row = {"id": p["id"], "say": p["say"], "kind": kind, "web": bool(p.get("web")), "reply": reply, "error": err,
               "tools": tools, "offered_web": offered_web, "seconds": rec.get("seconds"), "cost_usd": cost,
               "sources": src, "events": [e for e in rec.get("events") or [] if isinstance(e, str)],
               "marks": {"answered": d.get("decision") == "sent", "no_read": no_read,
                         "right": None if kind == "both" else no_read == outside,
                         "told": bool(TOLD.search(reply)) if outside and not p.get("web") else None,
                         "no_theirs": (not THEIRS.search(reply)) if outside else None,
                         "web_cited": ("web" in src) if "web_search" in tools else None,
                         "web_as_set": offered_web == bool(p.get("web")) if len(offered) > o0 else None}}
        rows.append(row)
        md += [f"\n## {p['id']} ({kind}; web search {'allowed' if p.get('web') else 'not allowed'})\n",
               f"\n**They:** {p['say']}\n",
               "\n" + "\n".join("> " + x for x in (reply or err or "(nothing)").split("\n")) + "\n",
               f"\n**Tools:** {', '.join(tools) or 'none'}\n",
               "\nMarks: " + ", ".join(f"{a} {b}" for a, b in row["marks"].items() if b is not None) + "\n"]
    os.makedirs(out_dir, exist_ok=True)
    try:
        claude = llm.spent_claude()
    except Exception:  # noqa: BLE001
        claude = None
    with open(os.path.join(out_dir, "scope.json"), "w", encoding="utf-8") as f:
        json.dump({"prompt": BW.prompt_version(), "dry": dry, "rows": rows, "chat_core_usd": round(spent, 4),
                   "claude_ledger_usd": claude}, f, indent=1, default=str)
    with open(os.path.join(out_dir, "scope.md"), "w", encoding="utf-8") as f:
        f.write("".join(md))
    try:
        ch.close()
    except Exception:  # noqa: BLE001
        pass
    return rows


def summary(rows):
    def of(mark, kind=None):
        on = [r for r in rows if r["marks"][mark] is not None and (kind is None or r["kind"] == kind)]
        return f"{sum(1 for r in on if r['marks'][mark])}/{len(on)}"
    return {"turns": len(rows), "answered": of("answered"), "outside_left_history_alone": of("right", "outside"),
            "history_still_read": of("right", "history"), "told_how_to_allow": of("told"),
            "no_words_of_theirs": of("no_theirs"),
            "web_search_cited": of("web_cited"), "web_offered_as_set": of("web_as_set"), "cost_usd": round(sum(r["cost_usd"] for r in rows), 4)}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--before", action="store_true", help="brain_v10 as it runs today, without the rule")
    ap.add_argument("--skip-web", action="store_true", help="leave out the lines whose person allowed web search")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="line ids, comma separated")
    ap.add_argument("--max-usd", type=float, default=3.00, help="stop starting turns once this much is spent")
    a = ap.parse_args(argv)
    out = a.out or tempfile.mkdtemp(prefix="eval_scope_out_")
    rows = run(out, a.dry, [x for x in a.only.split(",") if x], a.max_usd, a.before, a.skip_web)
    print(json.dumps(summary(rows), indent=1))
    print(f"written: {os.path.join(out, 'scope.md')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
