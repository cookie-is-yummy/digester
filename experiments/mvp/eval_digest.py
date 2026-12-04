"""PROTOTYPE ONLY - mvp77 (plan B3; A-042, Proposed): how the session digest's prompt does, on made-up sittings.

The sittings are those of the made-up eval library (eval/next_library.py), estimated from its own times the way an
import's are. evalset/digest_sessions.jsonl says which ones: by size and position, never by a real person's data.
Each chosen sitting is digested once, as the app's request would (sessiondigest.write), and code marks:

  kept         a digest was kept (at least one sentence passed the check)
  sentences    sentences written, and how many the check dropped (with the check's reasons)
  cited        of the sentences kept, how many cite an item or a cell of the session
  motive       sentences that guess at why or judge (a word list; read the transcript too)
  brief        at most five sentences and a title of at most six words
  title        the model's own title passed (else code's plain one stands)

There is no "before": no digest was ever written. The marks and the transcript carry it; a later prompt version is
compared with this run's file.

    python3 -m mvp.eval_digest --dry                       no model, no money: the plumbing only
    python3 -m mvp.eval_digest --out data/mvp/eval_digest  live: needs a Claude key (DIGESTER_ANTHROPIC_API_KEY or
                                                           ANTHROPIC_API_KEY); about 20 requests
    python3 -m mvp.eval_digest --measured --out data/mvp/eval_digest_measured
                                                           the same sittings as scrolls the app measured (H-B4)

What a live run sends out: only rows of the made-up library. Nobody's real history is read."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
SET = os.path.join(HERE, "evalset", "digest_sessions.jsonl")
MOTIVE = re.compile(r"\b(?:because you|you (?:seem|must|clearly|probably|were feeling|felt|wanted to|needed)|"
                    r"suggests you|bored|procrastinat|addict|guilty|waste[ds]?|obsess)", re.I)


def load(path=SET):
    with open(path, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def choose(rows, picks):
    """The sittings the set names -> [(pick id, session row)]. `rows` are newest first, as stored."""
    by_size = {}
    for r in sorted(rows, key=lambda r: r["id"]):
        by_size.setdefault(len(r["events"]), []).append(r)
    largest = sorted(rows, key=lambda r: (-len(r["events"]), r["id"]))
    out, used = [], set()
    for p in picks:
        if p["pick"] == "largest":
            pool = largest
        else:   # "size": sittings of exactly that many events
            pool = by_size.get(int(p["events"]), [])
        got = [r for r in pool if r["id"] not in used][:int(p.get("n", 1))]
        for k, r in enumerate(got):
            used.add(r["id"])
            out.append((f"{p['id']}.{k}", r))
    return out


def marks(form, rec, dropped, env):
    from mvp import sessiondigest as SD
    sents = [s for key in ("overview", "stood_out", "so_what") for s in SD.lines((form or {}).get(key))]
    kept = [p for s in (rec or {}).get("sections") or [] for p in s["paragraphs"]]
    plain = ["".join(i["text"] for i in p["inlines"]) for p in kept]
    cited = sum(1 for s in sents if re.search(r"\[r1\.", s) and
                any(re.sub(r"\[[^\]]*\]|\]", "", s).split()[:3] == t.split()[:3] for t in plain))
    title = str((form or {}).get("title") or "")
    return {"answered": form is not None, "kept": bool(kept), "sentences": len(sents), "dropped": len(dropped),
            "why": sorted({w for d in dropped for w in d["why"]}), "kept_sentences": len(kept), "cited": cited,
            "motive": sum(1 for t in plain if MOTIVE.search(t)),
            "brief": len(sents) <= 5 and len(title.split()) <= 6,
            "title": bool(rec) and rec.get("title") == title.rstrip("."),
            "overview": any(s["id"] == "overview" for s in (rec or {}).get("sections") or []),
            "minutes": sum(1 for d in dropped if "watch_time" in d["why"])}


def dry_provider():
    from mvp.brain import provider as P

    class Scripted(P.FakeProvider):
        def __init__(self):
            super().__init__([])

        def send(self, system, tools, messages, max_tokens=None, timeout=None):
            self.script = [[P.tool_use("write_digest", {
                "title": "A dry run", "overview": ["This sitting held [r1.session.items] items (a dry run)."],
                "stood_out": [], "so_what": []})]]
            return super().send(system, tools, messages, max_tokens=max_tokens, timeout=timeout)
    return Scripted()


def as_measured(bot, h, lib, pid, row):
    """The sitting as a scroll the app measured and ended (mvp92, H-B4): its own items by their links, and one
    made-up link from outside the library. -> the measured session's id."""
    import time
    view = bot.view(lib)
    items = [{"id": f"e{k}", "url": view.items[e[0]].url, "title": "x"} for k, e in enumerate(row["events"])
             if e[0] is not None and e[0] in view.items and view.items[e[0]].url]
    items.append({"id": "out", "url": "https://example.invalid/not-in-the-library", "title": "x"})
    sid = "m_" + pid.replace(".", "_")
    bot.store.app_session_put(h, sid, row["startedAt"], json.dumps({"id": sid, "startedAt": row["startedAt"],
                                                                     "items": items}))
    bot.store.app_session_end_one(h, sid, time.time())
    return sid


def run(out_dir, dry, only, max_usd, measured=False):
    if measured:
        os.environ["MVP_DIGESTS_MEASURED"] = "1"
    base = tempfile.mkdtemp(prefix="eval_digest_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")
    os.environ.update({"MVP_SMART": "1", "MVP_BRAIN": "1", "MVP_DIGESTS": "1", "MVP_DIGESTS_A_DAY": "1000"})
    sys.path.insert(0, EXP)
    from mvp import eval_next as EN
    h = EN.handle_of(0)
    os.environ["MVP_BRAIN_PEOPLE"] = h
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    os.environ.pop("YOUTUBE_API_KEY", None)
    from mvp import brainwire as BW
    from mvp import config, llm
    from mvp import sessiondigest as SD
    from mvp import sessions as SES
    from mvp.channels.console import ConsoleChannel
    from mvp.core import Bot
    from mvp.eval import next_library as NL
    from mvp.selftest import WordPool
    from mvp.store import Store
    lib = NL.build(base)
    bot = Bot(ConsoleChannel(printer=None), store=Store(config.DB), pool=WordPool(), clock=lambda: NL.NOW)
    people = os.path.join(base, "people.json")
    with open(people, "w", encoding="utf-8") as f:
        json.dump({h: {"name": "Tester", "library": lib, "timezone": EN.TZ}}, f)
    bot.load_people(people)
    bot.store.set_consent(h, "eval-consent+anthropic")
    person = bot.store.person(h)
    SES.build(lib, EN.TZ)
    rows, _meta = SES.load(lib)
    chosen = [(pid, r) for pid, r in choose(rows, load()) if not only or pid.split(".")[0] in only]
    prov = dry_provider() if dry else BW.small(bot, "session_digest")
    if prov is None:
        print("No model for the digest (a Claude key is needed).", file=sys.stderr)
        return None
    out, spent = [], 0.0
    md = [f"# eval_digest ({SD.PROMPT}, {SD.DIGEST.model()}){' (dry)' if dry else ''}: made-up sittings\n"]
    for pid, row in chosen:
        if max_usd is not None and spent >= max_usd:
            md.append("\n_stopped: the run reached its spending limit_\n")
            break
        sid = as_measured(bot, h, lib, pid, row) if measured else row["id"]
        _row, turn, env = SD.build(bot, person, sid, NL.NOW)
        if not env["sheet"]["items"]:
            continue          # nothing the person may see in it: no digest is asked for, so it is not in the count
        seen = {"form": None, "dropped": []}
        real_check = SD.check

        def check(form, env_, turn_, never=(), mode=None, seen=seen):
            title, sections, dropped = real_check(form, env_, turn_, never, mode)
            seen["form"], seen["dropped"] = form, dropped
            return title, sections, dropped
        SD.check = check
        rec = err = None
        try:
            rec = SD.write(bot, person, sid, NL.NOW, prov)
        except SD.Refused as e:
            err = e.reason
            spent += float(getattr(e, "cost_usd", 0.0) or 0.0)     # a failed attempt spent too
        finally:
            SD.check = real_check
        cost = 0.0
        try:
            with open(SD._path(lib, sid), encoding="utf-8") as f:
                cost = float(json.load(f).get("cost_usd") or 0.0) if rec else 0.0
        except (OSError, ValueError):
            pass
        spent += cost
        m = marks(seen["form"], rec, seen["dropped"], env)
        out.append({"pick": pid, "session": sid, "events": len(row["events"]),
                    "items": len(env["sheet"]["items"]), "error": err, "form": seen["form"], "digest": rec,
                    "dropped": seen["dropped"], "cost_usd": cost, "marks": m})
        s = env["sheet"]["session"]
        md += [f"\n## {pid}: {s['weekday']} {s['started']}, about {s['estimated_minutes']} minutes, "
               f"{len(env['sheet']['items'])} items\n\n"]
        md += [f"- {i['title']} · {i.get('channel') or ''} · {i['how']}"
               + (f" · {i['minutes']} min" if i.get("minutes") else "") + "\n" for i in env["sheet"]["items"]]
        if env["sheet"].get("not_shown"):
            md.append(f"- (not shown: {json.dumps(env['sheet']['not_shown'])})\n")
        if rec:
            md.append(f"\n**{rec['title']}**\n")
            for sec in rec["sections"]:
                md.append(f"\n_{sec['heading']}_\n\n")
                md += ["".join(i["text"] for i in p["inlines"]) + "\n" for p in sec["paragraphs"]]
        else:
            md.append(f"\n_(no digest kept: {err})_\n")
        md += [f"\n> dropped by the check: {d['text']} ({', '.join(d['why'])})\n" for d in seen["dropped"]]
    os.makedirs(out_dir, exist_ok=True)
    try:
        claude = llm.spent_claude()
    except Exception:  # noqa: BLE001
        claude = None
    with open(os.path.join(out_dir, "digests.json"), "w", encoding="utf-8") as f:
        json.dump({"prompt": SD.PROMPT, "model": SD.DIGEST.model(), "dry": dry, "rows": out,
                   "usd": round(spent, 4), "claude_ledger_usd": claude}, f, indent=1, default=str)
    with open(os.path.join(out_dir, "digests.md"), "w", encoding="utf-8") as f:
        f.write("".join(md))
    return out


def summary(rows):
    n = len(rows)
    tot = lambda k: sum(int(r["marks"][k]) for r in rows)   # noqa: E731
    return [("sittings", n), ("kept", f"{tot('kept')}/{n}"), ("has an overview", f"{tot('overview')}/{n}"),
            ("dropped for saying time spent", tot("minutes")),
            ("sentences written", tot("sentences")), ("dropped by the check", tot("dropped")),
            ("kept sentences that cite", f"{tot('cited')}/{tot('kept_sentences')}"),
            ("motive or judging", tot("motive")), ("brief", f"{tot('brief')}/{n}"),
            ("model's title passed", f"{tot('title')}/{n}"),
            ("usd", round(sum(r["cost_usd"] for r in rows), 4))]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="pick ids of the set, comma separated")
    ap.add_argument("--measured", action="store_true",
                    help="each sitting as a scroll the app measured (H-B4): the same model form, rows without times")
    ap.add_argument("--max-usd", type=float, default=1.00, help="no new sitting once the run spent this")
    a = ap.parse_args(argv)
    if not a.dry and not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("A live run needs a Claude key in DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY.", file=sys.stderr)
        return 2
    out = os.path.abspath(a.out or tempfile.mkdtemp(prefix="eval_digest_out_"))
    rows = run(out, a.dry, [x for x in a.only.split(",") if x], a.max_usd, a.measured)
    if rows is None:
        return 1
    for k, v in summary(rows):
        print(f"{k.ljust(28)}{v}")
    print(f"\ntranscript and records: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
