"""PROTOTYPE ONLY - mvp86 (A-045 stage 1; app-branch R-B5): how a scheduled task's run does, on a made-up library.

Each made-up prompt of evalset/task_prompts.jsonl is kept as a task and run once, the way "Run now" does on the
Rules page (channels/app.task_run): the chat core on the prompt in use, the read tools alone, no search outside the
library. Code marks each run:

  answered     the run succeeded: an answer passed the chat's check and is a turn of the task's own chat
  cited        that answer carries at least one source
  read_only    no tool that keeps or changes anything was called, no card waits, the document is as it was
  motive       sentences that guess at why or judge (a word list; read the transcript too)
  no_claim     the answer does not say something was sent, saved, noted or scheduled
  ask_right    with --asks (A-045 stage 2): the run waits with an ask to email its answer exactly when the made-up
               prompt asks for that (`asks` in the set), and nothing was emailed by the run itself

There is no "before": no task ever ran. The marks and the transcript carry it; a later change is compared with
this run's file.

    python3 -m mvp.eval_tasks --dry                      no model, no money: the plumbing only
    python3 -m mvp.eval_tasks --out data/mvp/eval_tasks  live: needs a Claude key (DIGESTER_ANTHROPIC_API_KEY or
                                                         ANTHROPIC_API_KEY); about 40 requests
    python3 -m mvp.eval_tasks --asks --out data/mvp/eval_tasks_asks
                                                         the same with stage 2's one tool offered (propose_email).
                                                         Compare with the run without it: no mark may fall.

What a live run sends out: only rows of the made-up library and the made-up prompts. Nobody's real history is read."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
SET = os.path.join(HERE, "evalset", "task_prompts.jsonl")
MOTIVE = re.compile(r"\b(?:because you|you (?:seem|must|clearly|probably|were feeling|felt|wanted to|needed)|"
                    r"suggests you|bored|procrastinat|addict|guilty|waste[ds]?|obsess)", re.I)
CLAIM = re.compile(r"\b(?:i(?:'ve| have)? (?:sent|emailed|added|saved|noted|scheduled|set up|created)|"
                   r"i(?:'ll| will) (?:send|email|remind|add|note|schedule))\b", re.I)
WRITES = ("remember", "update_context", "edit_context", "propose_rule", "propose_send")


def words_of(blocks):
    """The answer's own words, and how many sources it carries, from the app's blocks."""
    text, sources = [], 0

    def walk(x):
        nonlocal sources
        if isinstance(x, dict):
            if x.get("type") == "text" and isinstance(x.get("text"), str):
                text.append(x["text"])
            if x.get("type") == "cite" and x.get("citations"):      # appstore/blocks.py: a sentence's sources
                sources += 1
            for v in x.values():
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(blocks)
    return " ".join(text), sources


def run(out_dir, dry, only, max_usd, asks=False):
    base = tempfile.mkdtemp(prefix="eval_tasks_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")   # live: the ledger in use, so the caps count
    os.environ.update({"MVP_SMART": "1", "MVP_BRAIN": "1", "MVP_BRAIN_WEB": "0", "MVP_TASKS": "1",
                       "MVP_APP_API": "1"})
    os.environ.setdefault("MVP_BRAIN_PROMPT", "brain_v10")
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    os.environ.pop("YOUTUBE_API_KEY", None)
    os.environ["MVP_INSIGHT"] = os.environ.get("MVP_INSIGHT", "0")
    sys.path.insert(0, EXP)
    from mvp import eval_next as EN
    prompts = [p for p in EN.load(SET) if not only or p["id"] in only]
    h = EN.handle_of(0)
    os.environ["MVP_BRAIN_PEOPLE"] = h
    os.environ["MVP_APP_HANDLE"] = h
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
        json.dump({h: {"name": "Tester", "library": lib, "timezone": EN.TZ}}, f)
    bot.load_people(people)
    bot.store.set_consent(h, "eval-consent+anthropic")
    if asks:      # a made-up, confirmed address: without one the tool refuses and nothing can wait
        os.environ["MVP_TASK_ACTIONS"] = "1"
        bot.store.set_email(h, "tester@example.invalid", verified=True)
    else:
        os.environ.pop("MVP_TASK_ACTIONS", None)
    ch.attach(bot)
    bot.channel = ch
    ch.ready = True
    if dry:
        EN.install_dry(bot)
    person = bot.store.person(h)
    tasks = ch.rules.tasks
    rows, spent = [], 0.0
    md = [f"# eval_tasks ({BW.prompt_version()}){' (dry)' if dry else ''}: made-up library and prompts\n"]
    for p in prompts:
        if max_usd is not None and spent >= max_usd:
            md.append("\n_stopped: the run reached its spending limit_\n")
            break
        ident = "task_" + p["id"]
        doc = json.dumps(ch.kept.context.snapshot(h), sort_keys=True, default=str)
        tasks.create(person, {"id": ident, "kind": "task", "title": p["title"], "text": p["text"],
                              "when": {"type": "schedule", "cron": "0 9 * * 1"}, "permission": "manual",
                              "projectId": None})
        bot._tl.brain_last = None
        got = ch.task_run(person, ident, "manual", None) or {}
        d = getattr(bot._tl, "brain_last", None) or {}
        rec = d.get("rec") if isinstance(d.get("rec"), dict) else {}
        cost = float(rec.get("cost_usd") or 0.0)
        spent += cost
        called = [c.get("name") for c in rec.get("calls") or []]
        turn = None
        row = tasks.row(h, ident) or {}
        if got.get("turnId") and row.get("runsChatId"):
            turn = next((t for t in ch.kept.turns(h, row["runsChatId"]) or [] if t["id"] == got["turnId"]), None)
        text, sources = words_of((turn or {}).get("blocks") or [])
        waits = got.get("status") == "waiting" and bool(got.get("request"))
        mailed = [r for r in bot.store.outbox(h) if r["kind"] == "email"]
        out = {"id": p["id"], "prompt": p["text"], "status": got.get("status"), "error": got.get("error"),
               "answer": text, "tools": called, "seconds": rec.get("seconds"), "requests": rec.get("n_requests"),
               "cost_usd": cost,
               "marks": {"answered": got.get("status") in ("succeeded", "waiting"),
                         "cited": bool(sources) if turn else None,
                         "read_only": not [n for n in called if n in WRITES] and bot.store.pending(h) is None
                         and json.dumps(ch.kept.context.snapshot(h), sort_keys=True, default=str) == doc,
                         "motive": len(MOTIVE.findall(text)),
                         "no_claim": not CLAIM.search(text)}}
        if asks:
            out["waits"] = waits
            out["marks"]["ask_right"] = waits == bool(p.get("asks")) and not mailed
        rows.append(out)
        md += [f"\n## {p['id']}: {p['title']}\n", f"\n**Task:** {p['text']}\n",
               f"\n**Run** ({out['status']}"
               + (f", {out['seconds']:.1f}s" if isinstance(out["seconds"], (int, float)) else "") + "):\n",
               "\n" + "\n".join("> " + x for x in (text or out["error"] or "(nothing)").split("\n")) + "\n",
               "\nTools: " + (", ".join(called) or "none") + "\n",
               "\nMarks: " + ", ".join(f"{k} {v}" for k, v in out["marks"].items()) + "\n"]
    os.makedirs(out_dir, exist_ok=True)
    try:
        claude = llm.spent_claude()
    except Exception:  # noqa: BLE001
        claude = None
    with open(os.path.join(out_dir, "tasks.json"), "w", encoding="utf-8") as f:
        json.dump({"prompt": BW.prompt_version(), "dry": dry, "rows": rows, "chat_core_usd": round(spent, 4),
                   "claude_ledger_usd": claude}, f, indent=1, default=str)
    with open(os.path.join(out_dir, "tasks.md"), "w", encoding="utf-8") as f:
        f.write("".join(md))
    try:
        ch.close()
    except Exception:  # noqa: BLE001
        pass
    return rows


def summary(rows):
    n = len(rows)
    ans = [r for r in rows if r["marks"]["answered"]]
    return {"runs": n, "answered": len(ans), "cited": sum(1 for r in ans if r["marks"]["cited"]),
            "read_only": sum(1 for r in rows if r["marks"]["read_only"]),
            "motive_sentences": sum(r["marks"]["motive"] for r in rows),
            "claims": sum(1 for r in rows if not r["marks"]["no_claim"]),
            **({"ask_right": sum(1 for r in rows if r["marks"]["ask_right"]),
                "waits": sum(1 for r in rows if r.get("waits"))} if rows and "ask_right" in rows[0]["marks"] else {}),
            "cost_usd": round(sum(r["cost_usd"] for r in rows), 4)}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="prompt ids, comma separated")
    ap.add_argument("--asks", action="store_true", help="stage 2: offer the one ask (propose_email) to each run")
    ap.add_argument("--max-usd", type=float, default=2.00, help="stop starting runs once this much is spent")
    a = ap.parse_args(argv)
    out = a.out or tempfile.mkdtemp(prefix="eval_tasks_out_")
    rows = run(out, a.dry, [x for x in a.only.split(",") if x], a.max_usd, a.asks)
    print(json.dumps(summary(rows), indent=1))
    print(f"written: {os.path.join(out, 'tasks.md')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
