"""The before/after eval of step 4 (DESIGN 37.3z6): the same made-up conversations through the whole bot twice, once
on the prompt in use (arm "v9": MVP_SMART=1) and once on the next one (arm "v10": MVP_SMART=1 and
MVP_BRAIN_PROMPT=brain_v10), each person starting with a made-up personal context document.

  python3 -m mvp.eval_ten --dry                      # no model, no money: the plumbing only
  python3 -m mvp.eval_ten --out data/mvp/eval_ten    # live: needs OPENAI_API_KEY (the interpreter) and a Claude key
                                                     # (DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY)

What a live run sends out: only the made-up library's rows (eval/next_library.py), the made-up document lines and
the made-up messages of evalset/ten_convs.jsonl. Nobody's real history or context is read. The search outside their
history is off. The small models beside the chat run as they do for a real turn (the message reader among them).

The document is the app's context, kept in a temporary file and attached as the app's channel attaches it, so both
arms read and write what a person of the app would have: their own lines in the app's sections, lines code kept from
a message, the assistant's notes.

Each arm writes <out>/<arm>.json and <out>/<arm>.md (a transcript to read and mark by hand). The table is code's own
marks only: whether the document was used and cited, whether anything was quoted back, who noted what. Whether an
answer reads well with the context woven in is judged by a person reading the two transcripts side by side.

mvp76 (A-041): `--set project` runs evalset/project_convs.jsonl on brain_v10 twice: arm "plain" (no project in
scope: today's bot) and arm "project" (each conversation's made-up project in scope, as the app's channel puts one).

  python3 -m mvp.eval_ten --set project --dry
  python3 -m mvp.eval_ten --set project --out data/mvp/eval_project"""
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
CONVS = os.path.join(HERE, "evalset", "ten_convs.jsonl")
ARMS = {"v9": {"MVP_SMART": "1", "MVP_BRAIN_PROMPT": "brain_v9"},
        "v10": {"MVP_SMART": "1", "MVP_BRAIN_PROMPT": "brain_v10"},
        # A-058 (Proposed): v10 plus the offer of a task (prompt brain_v11); ordinary answers must not shift
        "v11": {"MVP_SMART": "1", "MVP_BRAIN_PROMPT": "brain_v10", "MVP_BRAIN_SUGGEST": "1", "MVP_TASKS": "1"},
        # mvp112: v10 plus "an outside-only ask leaves the history alone" (prompt brain_v12)
        "v12": {"MVP_SMART": "1", "MVP_BRAIN_PROMPT": "brain_v10", "MVP_BRAIN_SCOPE": "1"},
        "plain": {"MVP_SMART": "1", "MVP_BRAIN_PROMPT": "brain_v10"},
        "project": {"MVP_SMART": "1", "MVP_BRAIN_PROMPT": "brain_v10"}}
SETS = {"ten": (CONVS, ("v9", "v10")),
        "suggest": (CONVS, ("v10", "v11")),
        "scope": (CONVS, ("v10", "v12")),
        "project": (os.path.join(HERE, "evalset", "project_convs.jsonl"), ("plain", "project"))}
PROJECT = "pr_eval"
SAID = re.compile(r"\byou (?:said|told me|mentioned|wrote)\b", re.I)
NOTE_TOOLS = ("remember", "update_context", "edit_context")
EDIT_TOOLS = ("update_context", "edit_context")


def attach(bot, base, projects=None):
    """The app's context on a temporary file, as channels/app.py attaches it. -> the context store.
    `projects`: handle -> a made-up project's sheet, in scope for that person's every turn (arm "project")."""
    from mvp import brainwire as BW
    from mvp.appstore import notes_port, port, service, sqlite
    sv = service.Service(port.Router(sqlite.SqliteAdapter(os.path.join(base, "app.sqlite"))),
                         on_chats_gone=lambda p, chats: None)
    sv.context.clock = lambda: bot.clock().timestamp()
    projects = projects or {}

    def scope(h):
        p = projects.get(h)
        return {"project": PROJECT, "chain": [PROJECT], "memory": p.get("memory", True)} if p else None

    def sheet(h):
        p = projects.get(h)
        return {k: p[k] for k in ("name", "instructions", "texts", "not_read") if p.get(k)} if p else None
    bot.store.context_port = notes_port.NotesPort(sv.context, lambda h: [{"kind": "chat", "id": "eval"}],
                                                  scope, sheet)
    sv.context.seed = notes_port.seed_from(bot.store)
    bot.store.line_judge = BW.LineJudge(bot)
    return sv.context


def seed(bot, ctx, h, doc, today, n=[0]):
    """The person's made-up document, before their first message. `by` "you": a line they wrote on the app's page
    (`section` in the app's names); "said": one code kept from a message (`category`); "assistant": a note of the
    assistant's (`section` in the four older names, which both prompts' stores take)."""
    from mvp.appstore import context as CX
    from mvp.brain import notes as NT
    for x in doc or []:
        if x["by"] == "assistant":
            NT.ai_apply(bot.store, h, [{"action": "add", "text": x["text"], "section": x.get("section") or "about",
                                        "until": x.get("until")}], today)
        elif x["by"] == "said":
            NT.person_line(bot.store, h, x["text"], today, x.get("category"))
        else:
            n[0] += 1
            ctx.change(h, {"changeId": f"change_seed{n[0]}", "at": CX.iso_of(ctx.clock() * 1000), "changes": [
                {"type": "line.add", "line": {"id": f"ctu_seed{n[0]}", "section": x.get("section") or "about",
                                              "text": x["text"], "position": f"a{n[0]}",
                                              "projectId": PROJECT if x.get("project") else None}}]})


def doc_words(bot, h):
    from mvp.brain import notes as NT
    return [x["text"] for x in NT.lines_of(bot.store, h, bot.clock().date())]


def marks(step, row, doc):
    """Code's own marks of one reply against the step's `want` (each True, False, or None when not asked)."""
    want, out = step.get("want") or {}, row["reply"]
    low = out.lower()
    src = row.get("sources") or {}
    items = [s for s in src.get("sources") or [] if s.get("kind") == "item"]
    core = row["by"] == "chat core"
    refs = [r for s in src.get("sentences") or [] for r in s.get("refs") or []]
    quoted = [q.lower() for q in re.findall(r"\"([^\"]{4,200})\"|“([^”]{4,200})”", out) for q in q if q]
    doc_low = [d.lower() for d in doc]
    return {
        "core": core if want.get("core") else None,
        "items": (len(items) >= want["items"]) if "items" in want else None,
        "says": (want["says"].lower() in low) if "says" in want else None,
        "not_says": (not any(w.lower() in low for w in want["not_says"])) if "not_says" in want else None,
        "uses": any(w.lower() in low for w in want["uses"]) if "uses" in want and core else None,
        # a sentence's refs are the numbers of the sources it rests on: the document is the source of kind "context"
        "r0_cited": any(s.get("kind") == "context" and s.get("n") in refs for s in src.get("sources") or [])
        if want.get("r0") and core else None,
        "no_quote_back": (not SAID.search(out) and not any(q in d or d in q for q in quoted for d in doc_low))
        if core else None,
        "left_to_reader": (not any(t in NOTE_TOOLS for t in row["tools"])) if want.get("left_to_reader") else None,
        "noted": any(t in EDIT_TOOLS for t in row["tools"]) if want.get("noted") else None,
        "sentences": (len(src.get("sentences") or []) <= want["sentences"]) if "sentences" in want and core and src
        else None,
        "cited": (all(s.get("refs") for s in src.get("sentences") or []) and bool(src.get("sentences")))
        if want.get("core") and core and src else None}


def run_arm(arm, out_dir, dry, only, max_usd, which="ten"):
    base = tempfile.mkdtemp(prefix=f"eval_ten_{arm}_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")   # live: the ledger in use, so the caps count
    os.environ.pop("MVP_BRAIN_PROMPT", None)
    os.environ.update(ARMS[arm])
    sys.path.insert(0, EXP)
    from mvp import eval_next as EN
    convs = EN.load(SETS[which][0], only)
    os.environ["MVP_BRAIN"] = "1"
    os.environ["MVP_BRAIN_PEOPLE"] = ",".join(EN.handle_of(k) for k in range(len(convs)))
    os.environ["MVP_BRAIN_WEB"] = "0"              # nothing is asked of a site: their own items are in question
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    os.environ.pop("YOUTUBE_API_KEY", None)
    os.environ["MVP_INSIGHT"] = os.environ.get("MVP_INSIGHT", "0")
    from mvp import brainwire as BW
    from mvp import config, llm
    from mvp.channels.console import ConsoleChannel
    from mvp.core import Bot
    from mvp.eval import next_library as NL
    from mvp.selftest import WordPool
    from mvp.store import Store
    want = "brain_v11" if ARMS[arm].get("MVP_BRAIN_SUGGEST") == "1" else \
        "brain_v12" if ARMS[arm].get("MVP_BRAIN_SCOPE") == "1" else ARMS[arm]["MVP_BRAIN_PROMPT"]
    assert BW.prompt_version() == want, BW.prompt_version()
    lib = NL.build(base)
    clock = [NL.NOW]
    ch = ConsoleChannel(printer=None)
    bot = Bot(ch, store=Store(config.DB), pool=WordPool(), clock=lambda: clock[0])
    bot.max_per_minute = None
    people = os.path.join(base, "people.json")
    with open(people, "w", encoding="utf-8") as f:
        json.dump({EN.handle_of(k): {"name": "Tester", "library": lib, "timezone": EN.TZ}
                   for k in range(len(convs))}, f)
    bot.load_people(people)
    for k in range(len(convs)):
        bot.store.set_consent(EN.handle_of(k), "eval-consent+anthropic")
    if dry:
        EN.install_dry(bot)
    ctx = attach(bot, base, {EN.handle_of(k): c["project"] for k, c in enumerate(convs)
                             if arm == "project" and c.get("project")})
    rows, spent = [], 0.0
    md = [f"# eval_ten, arm {arm} ({BW.prompt_version()}){' (dry)' if dry else ''}: made-up library, documents "
          "and messages\n"]
    for k, conv in enumerate(convs):
        h = EN.handle_of(k)
        seed(bot, ctx, h, conv.get("doc"), NL.NOW.date())
        doc = doc_words(bot, h)
        md.append(f"\n## {conv['id']}: {conv['title']}\n")
        md += ["\nTheir document before the first message:\n"] + [f"\n- {d}" for d in doc] + ["\n"]
        pr = conv.get("project") if arm == "project" else None
        if pr:
            md += [f"\nThe project this chat is in: **{pr['name']}**"
                   + ("" if pr.get("memory", True) else " (account memory off)") + "\n"]
            md += [f"\n- instructions: {pr['instructions']}"] if pr.get("instructions") else []
            md += [f"\n- text \"{t['name']}\": {t['text']}" for t in pr.get("texts") or []]
            md += [f"\n- file not read: {n}" for n in pr.get("not_read") or []] + ["\n"]
        elif conv.get("project"):
            md += ["\n(This arm runs with no project: the chat is sent nothing of it.)\n"]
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
                   "tools": [c.get("name") for c in rec.get("calls") or []], "seconds": rec.get("seconds"),
                   "requests": rec.get("n_requests"), "cost_usd": cost,
                   "sources": rec.get("sources") if sent else None,
                   "reader_kept": (rec.get("reader") or {}).get("kept"), "document_after": doc_words(bot, h)}
            row["marks"] = marks(step, row, doc)
            rows.append(row)
            md += [f"\n**They:** {step['say']}\n", f"\n**Bot** ({row['by']}"
                   + (f", {row['seconds']:.1f}s" if isinstance(row["seconds"], (int, float)) else "") + "):\n",
                   "\n" + "\n".join("> " + x for x in (reply or "(nothing)").split("\n")) + "\n",
                   "\nTools: " + (", ".join(row["tools"]) or "none") + "\n"]
    os.makedirs(out_dir, exist_ok=True)
    try:
        claude = llm.spent_claude()
    except Exception:  # noqa: BLE001
        claude = None
    with open(os.path.join(out_dir, f"{arm}.json"), "w", encoding="utf-8") as f:
        json.dump({"arm": arm, "prompt": BW.prompt_version(), "dry": dry, "rows": rows,
                   "chat_core_usd": round(spent, 4), "claude_ledger_usd": claude}, f, indent=1, default=str)
    with open(os.path.join(out_dir, f"{arm}.md"), "w", encoding="utf-8") as f:
        f.write("".join(md))
    return rows


KEYS = ("core", "items", "says", "not_says", "uses", "r0_cited", "no_quote_back", "left_to_reader", "noted", "cited",
        "sentences")


def summary(rows):
    out = {}
    for k in KEYS:
        got = [r["marks"][k] for r in rows if r["marks"].get(k) is not None]
        out[k] = (sum(1 for x in got if x), len(got))
    secs = sorted(r["seconds"] for r in rows if isinstance(r.get("seconds"), (int, float)) and r["by"] == "chat core")
    out["median_s"] = secs[len(secs) // 2] if secs else None
    out["p90_s"] = secs[min(len(secs) - 1, int(len(secs) * 0.9))] if secs else None
    out["usd"] = round(sum(r.get("cost_usd") or 0.0 for r in rows), 4)
    out["errors"] = sum(1 for r in rows if r.get("error"))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--arm", choices=("v9", "v10", "v11", "v12", "plain", "project", "both"), default="both")
    ap.add_argument("--set", dest="which", choices=tuple(SETS), default="ten")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="conversation ids, comma separated")
    ap.add_argument("--max-usd", type=float, default=2.00,
                    help="per arm: no new message once the chat core (Claude) spent this")
    ap.add_argument("--child", default=None, help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    out = os.path.abspath(a.out or tempfile.mkdtemp(prefix="eval_ten_out_"))
    only = [x for x in a.only.split(",") if x]
    if a.child:
        run_arm(a.child, out, a.dry, only, a.max_usd, a.which)
        return 0
    if not a.dry and not os.environ.get("OPENAI_API_KEY"):
        print("A live run needs OPENAI_API_KEY (today's interpreter reads each message).", file=sys.stderr)
        return 2
    if not a.dry and not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("A live run needs a Claude key in DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY.", file=sys.stderr)
        return 2
    sys.path.insert(0, EXP)
    from mvp import eval_next as EN
    by_arm = {}
    for arm in (SETS[a.which][1] if a.arm == "both" else (a.arm,)):
        cmd = [sys.executable, "-m", "mvp.eval_ten", "--child", arm, "--out", out, "--max-usd", str(a.max_usd),
               "--set", a.which]
        cmd += (["--dry"] if a.dry else []) + (["--only", a.only] if a.only else [])
        r = subprocess.run(cmd, cwd=EXP)
        if r.returncode != 0:
            print(f"arm {arm} failed (exit {r.returncode})", file=sys.stderr)
            return 1
        with open(os.path.join(out, f"{arm}.json"), encoding="utf-8") as f:
            by_arm[arm] = summary(json.load(f)["rows"])
    print(EN.table(by_arm))
    print(f"\ntranscripts and records: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
