"""The eval of the chat core's second slice (DESIGN 36.7): the same made-up conversations through the whole bot twice,
once as it is measured today (the "base" arm: prompt brain_v4d, none of the new parts) and once with every new part
on (the "next" arm: MVP_BRAIN_NEXT=1), on a made-up library (eval/next_library.py).

  python3 -m mvp.eval_next --dry                      # no model, no money: the plumbing only
  python3 -m mvp.eval_next --out data/mvp/eval_next   # live: needs OPENAI_API_KEY (the interpreter) and a Claude key
                                                      # (DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY)

What a live run sends out: only the made-up library's rows and the made-up messages of evalset/next_convs.jsonl.
Nobody's real history is read. The search is the self-test's word-matching stand-in (the real engine needs a file a
made-up library does not have), so this measures how the model uses the tools and writes, not how well search ranks.

Each arm writes <out>/<arm>.json (every reply with its record) and <out>/<arm>.md (a transcript to read and mark by
hand); the table printed at the end is code's own marks only. Reading the transcripts is the real measure: the
founder's rules for answers (the answer first, insight, a pick with a reason, every claim cited, no list of what it
cannot do) are judged by a person, blind to the arm where possible."""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
CONVS = os.path.join(HERE, "evalset", "next_convs.jsonl")
ARMS = {"base": {"MVP_BRAIN_NEXT": "0"}, "next": {"MVP_BRAIN_NEXT": "1"}}
CANT = re.compile(r"^\W*(?:i can'?t|i cannot|i'?m unable|i am unable|unfortunately|sorry)\b", re.I)
TZ = "America/New_York"


def load(path=CONVS, only=None):
    with open(path, encoding="utf-8") as f:
        convs = [json.loads(x) for x in f if x.strip()]
    return [c for c in convs if not only or c["id"] in only]


def handle_of(k):
    return f"+1555010{k:04d}"


# ---------------------------------------------------------------- the dry run's stand-ins (no model): one search of
# their message, then a lead that names the first row with its marker. They exercise the path (the tools, the check,
# the sources, the state) and say nothing about answer quality.
def install_dry(bot):
    from mvp import llm
    from mvp.brain import provider as P

    def chat(system, user, purpose, prompt_version, *a, **kw):
        return {"intent": "unsupported", "reply": "(dry) today's bot would answer here"}, 0.0
    llm.chat_json = chat
    for name in ("interpret", "compose", "extract"):
        mod = __import__(f"mvp.{name}", fromlist=["x"])
        if hasattr(mod, "llm"):
            mod.llm.chat_json = chat

    class Scripted(P.FakeProvider):
        def __init__(self):
            super().__init__([])

        def send(self, system, tools, messages, max_tokens=None, timeout=None):
            last = messages[-1]["content"]
            results = [b for b in last if isinstance(b, dict) and b.get("type") == "tool_result"] \
                if isinstance(last, list) else []
            if not results:
                flat = last if isinstance(last, str) else json.dumps(last, default=str)
                msg = flat.split("<message>")[-1].split("</message>")[0].replace("\\n", " ").strip()
                step = [P.tool_use("search", {"query": msg[:200] or "ideas", "how": "any", "window": None,
                                              "limit": 5})]
            else:
                try:
                    title = json.loads(results[0]["content"])["items"][0]["title"]
                    lead = f"The nearest of your items is {title}[r1.items[0]]."
                except (KeyError, IndexError, TypeError, ValueError):
                    lead = "Here is what that shows."
                step = [P.tool_use("give_answer", {"lead": lead, "points": []})]
            self.script = [step]
            return super().send(system, tools, messages, max_tokens=max_tokens, timeout=timeout)
    bot.brain_provider = Scripted()


# ---------------------------------------------------------------- one arm (a child process: the bot reads its
# settings when its modules load, so each arm has its own)
def marks(step, row):
    """Code's own marks of one reply against the step's `want` (each True, False, or None when not asked)."""
    want, out = step.get("want") or {}, row["reply"]
    src = row.get("sources") or {}
    items = [s for s in src.get("sources") or [] if s.get("kind") == "item"]
    m = {"core": (row["by"] == "chat core") if want.get("core") else None,
         "model_lead": row.get("lead_source") in ("model", "model_after_repair") if want.get("core") else None,
         "items": (len(items) >= want["items"]) if "items" in want else None,
         "platforms": (len({s.get("platform") for s in items}) >= want["platforms"]) if "platforms" in want else None,
         "any_item": any(s.get("item_id") in want["any_item"] for s in items) if "any_item" in want else None,
         "says": (want["says"].lower() in out.lower()) if "says" in want else None,
         "not_says": (not any(w.lower() in out.lower() for w in want["not_says"])) if "not_says" in want else None,
         "kept": any(want["kept"].lower() in (x.get("quote") or "").lower() for x in row.get("told") or [])
         if "kept" in want else None,
         "no_cant_lead": not CANT.search(out) if want.get("core") else None,
         "cited": (all(s.get("refs") for s in src.get("sentences") or []) and bool(src.get("sentences")))
         if want.get("core") and row["by"] == "chat core" and src else None}
    return m


def run_arm(arm, out_dir, dry, only, max_usd):
    base = tempfile.mkdtemp(prefix=f"eval_next_{arm}_")
    convs = load(only=only)
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")   # live: the ledger in use, so the caps count
    os.environ.update(ARMS[arm])
    os.environ["MVP_BRAIN"] = "1"
    os.environ["MVP_BRAIN_PEOPLE"] = ",".join(handle_of(k) for k in range(len(convs)))
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    os.environ.pop("YOUTUBE_API_KEY", None)        # no outside picks: only their own items are in question
    os.environ["MVP_INSIGHT"] = os.environ.get("MVP_INSIGHT", "0")
    sys.path.insert(0, EXP)
    from mvp import config, llm
    from mvp.brain import notes as NT
    from mvp.channels.console import ConsoleChannel
    from mvp.core import Bot
    from mvp.eval import next_library as NL
    from mvp.selftest import WordPool
    from mvp.store import Store
    lib = NL.build(base)
    clock = [NL.NOW]
    ch = ConsoleChannel(printer=None)
    bot = Bot(ch, store=Store(config.DB), pool=WordPool(), clock=lambda: clock[0])
    bot.max_per_minute = None
    people = os.path.join(base, "people.json")
    with open(people, "w", encoding="utf-8") as f:
        json.dump({handle_of(k): {"name": "Tester", "library": lib, "timezone": TZ} for k in range(len(convs))}, f)
    bot.load_people(people)
    for k in range(len(convs)):
        bot.store.set_consent(handle_of(k), "eval-consent+anthropic")
    if dry:
        install_dry(bot)
    rows, spent, md = [], 0.0, [f"# eval_next, arm {arm}{' (dry)' if dry else ''}: made-up library and messages\n"]
    for k, conv in enumerate(convs):
        h = handle_of(k)
        md.append(f"\n## {conv['id']}: {conv['title']}\n")
        for i, step in enumerate(conv["steps"]):
            if max_usd is not None and spent >= max_usd:
                md.append("\n_stopped: the run reached its spending limit_\n")
                break
            clock[0] = clock[0] + timedelta(minutes=1)
            n0 = len(ch.outbox)
            bot._tl.brain_last = None
            err = None
            try:
                bot.on_message(h, step["say"])
            except Exception as e:  # noqa: BLE001 - recorded, and the run goes on
                err = type(e).__name__
            reply = "\n".join(str(t) for _, _, t in ch.outbox[n0:])
            d = getattr(bot._tl, "brain_last", None) or {}
            rec = d.get("rec") or {}
            sent = d.get("decision") == "sent"
            cost = float(rec.get("cost_usd") or 0.0)
            spent += cost
            row = {"conv": conv["id"], "step": i, "say": step["say"], "reply": reply, "error": err,
                   "by": "chat core" if sent else "today's bot", "site": d.get("site"), "reason": d.get("reason"),
                   "lead_source": rec.get("lead_source") if sent else None,
                   "tools": [c.get("name") for c in rec.get("calls") or []], "seconds": rec.get("seconds"),
                   "requests": rec.get("n_requests"), "cost_usd": cost,
                   "sources": rec.get("sources") if sent else None, "told": NT.load(bot.store, h)["told"]}
            row["marks"] = marks(step, row)
            rows.append(row)
            md += [f"\n**They:** {step['say']}\n", f"\n**Bot** ({row['by']}"
                   + (f", {row['seconds']:.1f}s" if isinstance(row["seconds"], (int, float)) else "") + "):\n",
                   "\n" + "\n".join("> " + x for x in (reply or "(nothing)").split("\n")) + "\n"]
    os.makedirs(out_dir, exist_ok=True)
    try:
        claude = llm.spent_claude()
    except Exception:  # noqa: BLE001
        claude = None
    with open(os.path.join(out_dir, f"{arm}.json"), "w", encoding="utf-8") as f:
        json.dump({"arm": arm, "dry": dry, "rows": rows, "chat_core_usd": round(spent, 4), "claude_ledger_usd": claude},
                  f, indent=1, default=str)
    with open(os.path.join(out_dir, f"{arm}.md"), "w", encoding="utf-8") as f:
        f.write("".join(md))
    return rows


# ---------------------------------------------------------------- the table
def summary(rows):
    keys = ("core", "model_lead", "items", "platforms", "any_item", "says", "not_says", "kept", "no_cant_lead",
            "cited")
    out = {}
    for k in keys:
        got = [r["marks"][k] for r in rows if r["marks"].get(k) is not None]
        out[k] = (sum(1 for x in got if x), len(got))
    secs = sorted(r["seconds"] for r in rows if isinstance(r.get("seconds"), (int, float)) and r["by"] == "chat core")
    out["median_s"] = secs[len(secs) // 2] if secs else None
    out["p90_s"] = secs[min(len(secs) - 1, int(len(secs) * 0.9))] if secs else None
    out["usd"] = round(sum(r.get("cost_usd") or 0.0 for r in rows), 4)
    out["errors"] = sum(1 for r in rows if r.get("error"))
    return out


def table(by_arm):
    arms = list(by_arm)
    lines = ["mark".ljust(14) + "".join(a.rjust(12) for a in arms)]
    for k in next(iter(by_arm.values())):
        cells = []
        for a in arms:
            v = by_arm[a][k]
            cells.append((f"{v[0]}/{v[1]}" if isinstance(v, tuple) else "-" if v is None else
                          f"{v:.1f}" if isinstance(v, float) and k.endswith("_s") else str(v)).rjust(12))
        lines.append(k.ljust(14) + "".join(cells))
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--arm", choices=("base", "next", "both"), default="both")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="conversation ids, comma separated")
    ap.add_argument("--max-usd", type=float, default=1.50, help="per arm: no new message once the chat core (Claude) spent this; "
                         "today's bot's OpenAI calls are outside it and draw on the day's cap")
    ap.add_argument("--child", default=None, help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    out = os.path.abspath(a.out or tempfile.mkdtemp(prefix="eval_next_out_"))
    only = [x for x in a.only.split(",") if x]
    if a.child:
        run_arm(a.child, out, a.dry, only, a.max_usd)
        return 0
    if not a.dry and not os.environ.get("OPENAI_API_KEY"):
        print("A live run needs OPENAI_API_KEY (today's interpreter reads each message).", file=sys.stderr)
        return 2
    if not a.dry and not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("A live run needs a Claude key in DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY.", file=sys.stderr)
        return 2
    by_arm = {}
    for arm in (("base", "next") if a.arm == "both" else (a.arm,)):
        cmd = [sys.executable, "-m", "mvp.eval_next", "--child", arm, "--out", out, "--max-usd", str(a.max_usd)]
        cmd += (["--dry"] if a.dry else []) + (["--only", a.only] if a.only else [])
        r = subprocess.run(cmd, cwd=EXP)
        if r.returncode != 0:
            print(f"arm {arm} failed (exit {r.returncode})", file=sys.stderr)
            return 1
        with open(os.path.join(out, f"{arm}.json"), encoding="utf-8") as f:
            by_arm[arm] = summary(json.load(f)["rows"])
    print(table(by_arm))
    print(f"\ntranscripts and records: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
