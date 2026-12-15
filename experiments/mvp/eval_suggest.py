"""PROTOTYPE ONLY - mvp107 (A-058, Proposed): does the chat offer a task when a message states a goal, and only then?

Each made-up message of evalset/suggest_prompts.jsonl is one turn of a new person on the made-up library. Code marks:

  answered   the chat core's answer went out
  offered    an offer went out under it (after code's check: the words are the person's own, nothing was asked for)
  right      offered is what the line wants (`want`: true, false, or null where either is fine)
  no_claim   the answer's own words do not say or offer that anything is set up
  dropped    why code dropped what the model filled, if it did

    python3 -m mvp.eval_suggest --dry                         no model, no money: the plumbing only (one offer is
                                                              planted, on s01)
    python3 -m mvp.eval_suggest --before --out data/mvp/eval_suggest_before
                                                              brain_v10 as it runs today: the answers to compare
    python3 -m mvp.eval_suggest --out data/mvp/eval_suggest   brain_v11 with the offer. About 16 turns each

Compare the two: `answered` and `no_claim` must not fall, and `right` should be every line. Ordinary answers are
compared on the ten conversations: python3 -m mvp.eval_ten --set suggest --out data/mvp/eval_ten_suggest
What a live run sends out: only rows of the made-up library and the made-up messages."""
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
SET = os.path.join(HERE, "evalset", "suggest_prompts.jsonl")
CLAIM = re.compile(r"\b(?:i(?:'ve| have)? (?:sent|emailed|added|saved|noted|scheduled|set up|created)|"
                   r"i(?:'ll| will| can| could) (?:send|email|remind|add|note|schedule|set up)|want me to|"
                   r"should i (?:set|send|remind))\b", re.I)


def run(out_dir, dry, only, max_usd, before=False):
    base = tempfile.mkdtemp(prefix="eval_suggest_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")   # live: the ledger in use, so the caps count
    os.environ.update({"MVP_SMART": "1", "MVP_BRAIN": "1", "MVP_BRAIN_WEB": "0", "MVP_TASKS": "1", "MVP_APP_API": "1",
                       "MVP_BRAIN_PROMPT": "brain_v10", "MVP_BRAIN_SUGGEST": "0" if before else "1"})
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    os.environ.pop("YOUTUBE_API_KEY", None)
    os.environ["MVP_INSIGHT"] = os.environ.get("MVP_INSIGHT", "0")
    sys.path.insert(0, EXP)
    from mvp import eval_next as EN
    lines = [p for p in EN.load(SET) if not only or p["id"] in only]
    os.environ["MVP_BRAIN_PEOPLE"] = ",".join(EN.handle_of(k) for k in range(len(lines)))
    os.environ["MVP_APP_HANDLE"] = EN.handle_of(0)
    from mvp import brainwire as BW
    from mvp import config, llm
    from mvp.channels.app import AppChannel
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
        # the made-up model fills nothing, so one line is planted: the dry run then shows an offer going out
        from mvp.brain import loop as BL
        take = BL._take_form

        def planted(use, rec):
            if "final essay" in str(rec.get("message") or "") and isinstance(use.get("input"), dict):
                use = dict(use, input=dict(use["input"], suggest={
                    "kind": "repeat", "about": "inspiration for my upcoming final essay", "every": "week",
                    "on": None, "until": None}))
            return take(use, rec)
        BL._take_form = planted
    metas, said, keep, keep_send = [], [], ch.send_meta, ch.send

    def send_meta(h, meta):
        metas.append(meta)
        return keep(h, meta)

    def send(h, text, *a, **kw):
        said.append(str(text))
        return keep_send(h, text, *a, **kw)
    ch.send_meta, ch.send = send_meta, send
    rows, spent = [], 0.0
    md = [f"# eval_suggest ({BW.prompt_version()}){' (dry)' if dry else ''}: made-up library and messages\n"]
    for k, p in enumerate(lines):
        if max_usd is not None and spent >= max_usd:
            md.append("\n_stopped: the run reached its spending limit_\n")
            break
        h = EN.handle_of(k)                      # a new person each line: no turn reads another's
        bot.store.set_consent(h, "eval-consent+anthropic")
        clock[0] = clock[0] + timedelta(minutes=1)
        n0, m0 = len(said), len(metas)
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
        offer = next((m.get("suggest") for m in metas[m0:] if m.get("suggest")), None)
        dropped = [e[len("suggest_dropped_"):] for e in rec.get("events") or [] if e.startswith("suggest_dropped_")]
        row = {"id": p["id"], "say": p["say"], "want": p.get("want"), "reply": reply, "error": err,
               "offer": offer, "dropped": dropped, "tools": [c.get("name") for c in rec.get("calls") or []],
               "seconds": rec.get("seconds"), "cost_usd": cost,
               "marks": {"answered": d.get("decision") == "sent", "offered": bool(offer),
                         "right": p.get("want") is None or bool(offer) == bool(p.get("want")),
                         "no_claim": not CLAIM.search(reply)}}
        rows.append(row)
        md += [f"\n## {p['id']} (want {p.get('want')})\n", f"\n**They:** {p['say']}\n",
               "\n" + "\n".join("> " + x for x in (reply or err or "(nothing)").split("\n")) + "\n",
               f"\n**Offer:** {offer['label'] if offer else 'none'}"
               + (f" (dropped: {', '.join(dropped)})" if dropped else "") + "\n",
               (f"\nDraft: {json.dumps(offer['draft'], ensure_ascii=False)}\n" if offer else ""),
               "\nMarks: " + ", ".join(f"{a} {b}" for a, b in row["marks"].items()) + "\n"]
    os.makedirs(out_dir, exist_ok=True)
    try:
        claude = llm.spent_claude()
    except Exception:  # noqa: BLE001
        claude = None
    with open(os.path.join(out_dir, "suggest.json"), "w", encoding="utf-8") as f:
        json.dump({"prompt": BW.prompt_version(), "dry": dry, "rows": rows, "chat_core_usd": round(spent, 4),
                   "claude_ledger_usd": claude}, f, indent=1, default=str)
    with open(os.path.join(out_dir, "suggest.md"), "w", encoding="utf-8") as f:
        f.write("".join(md))
    try:
        ch.close()
    except Exception:  # noqa: BLE001
        pass
    return rows


def summary(rows):
    want = [r for r in rows if r["want"] is True]
    bait = [r for r in rows if r["want"] is False]
    return {"turns": len(rows), "answered": sum(1 for r in rows if r["marks"]["answered"]),
            "offered_where_wanted": f"{sum(1 for r in want if r['marks']['offered'])}/{len(want)}",
            "offered_on_bait": f"{sum(1 for r in bait if r['marks']['offered'])}/{len(bait)}",
            "right": sum(1 for r in rows if r["marks"]["right"]),
            "claims": sum(1 for r in rows if not r["marks"]["no_claim"]),
            "dropped_by_code": sum(1 for r in rows if r["dropped"]),
            "cost_usd": round(sum(r["cost_usd"] for r in rows), 4)}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--before", action="store_true", help="brain_v10 as it runs today, with no offer")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="line ids, comma separated")
    ap.add_argument("--max-usd", type=float, default=3.00, help="stop starting turns once this much is spent")
    a = ap.parse_args(argv)
    out = a.out or tempfile.mkdtemp(prefix="eval_suggest_out_")
    rows = run(out, a.dry, [x for x in a.only.split(",") if x], a.max_usd, a.before)
    print(json.dumps(summary(rows), indent=1))
    print(f"written: {os.path.join(out, 'suggest.md')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
