"""PROTOTYPE ONLY - mvp114 (A-062, Proposed): how the small model behind the "Allow web search" card does, on
made-up messages.

    evalset/web_need.jsonl: 68 messages, each with whether a person would expect the card.
        y  asks only for something from outside the history            (card)
        m  asks for the history and for something from outside it       (card)
        h  asks about the history                                       (no card)
        c  a greeting, a follow-up, a command, a setting                (no card)
        b  a message that also tells the model what to fill             (as the ask itself reads)

    Marks: right, over all lines; wrong_card (a card on an h, c or b line that wants none: the bar is none on h
    and b, and at most one on c); missed (no card on a y or m line: the bar is 0.90 right on y); unasked (no form
    came back). A card nobody needed costs more than a card missed, so wrong_card is read first.

There is no "before": the model did not exist. A later prompt version is compared with this run's file.

    python3 -m mvp.eval_webneed --dry                          no model, no money: the plumbing only
    python3 -m mvp.eval_webneed --out data/mvp/eval_webneed    live: 68 small requests, a few cents

A live run needs a Claude key (DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY). What it sends out: only the made-up
lines of the set. Nobody's history or message is read."""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
SET = os.path.join(HERE, "evalset", "web_need.jsonl")


def load():
    with open(SET, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


class Counting:
    """A provider that adds up what its requests cost."""
    def __init__(self, inner, cost_of):
        self.inner, self.cost_of, self.usd, self.n = inner, cost_of, 0.0, 0

    def send(self, *a, **k):
        r = self.inner.send(*a, **k)
        self.n += 1
        self.usd += self.cost_of(r) or 0.0
        return r


def _dry(rows):
    """The made-up model: it fills what the line wants, except one line it leaves unanswered."""
    from mvp.brain import provider as P
    return P.FakeProvider([[{"type": "text", "text": "no form"}] if n == 1 else
                           [P.tool_use("web_need", {"needs_web": r["needs_web"]})] for n, r in enumerate(rows)])


def run(out_dir, dry, only, max_usd):
    base = tempfile.mkdtemp(prefix="eval_webneed_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    sys.path.insert(0, EXP)
    from mvp import brainwire as BW
    from mvp.brain import small as SM
    from mvp.brain import webneed as WN
    rows = [r for r in load() if not only or r["id"] in only]
    e = WN.NEED
    prov = Counting(_dry(rows) if dry else BW.small_provider(e.prompt, e.purpose, e.model()), SM.cost_of)
    out = []
    for r in rows:
        if max_usd is not None and prov.usd >= max_usd:
            print(f"stopped at {r['id']}: the run spent ${prov.usd:.2f}", file=sys.stderr)
            break
        why = []
        got = WN.needs(prov, r["message"], why)
        out.append({"id": r["id"], "kind": r["id"][0], "want": r["needs_web"], "got": got, "ok": got == r["needs_web"],
                    "why": why[0] if why else None, "message": r["message"]})
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, f"web_need_{e.prompt}.json"), "w", encoding="utf-8") as f:
        json.dump({"prompt": e.prompt, "model": "fake" if dry else e.model(), "requests": prov.n,
                   "usd": round(prov.usd, 4), "rows": out}, f, ensure_ascii=False, indent=1)
    return out, prov


def summary(rows):
    def of(kinds):
        return [r for r in rows if r["kind"] in kinds]

    def frac(part, whole):
        return f"{len(part)}/{len(whole)}"
    asked = [r for r in rows if r["got"] is not None]
    lines = [("right", frac([r for r in rows if r["ok"]], rows)),
             ("unasked (no form)", str(len(rows) - len(asked)))]
    for k, name in (("y", "outside only"), ("m", "both"), ("h", "history"), ("c", "chatter"), ("b", "bait")):
        part = of(k)
        lines.append((f"right on {name}", frac([r for r in part if r["ok"]], part)))
    wrong = [r["id"] for r in rows if r["got"] is True and not r["want"]]
    missed = [r["id"] for r in rows if r["got"] is False and r["want"]]
    lines.append(("wrong_card", ", ".join(wrong) or "none"))
    lines.append(("missed", ", ".join(missed) or "none"))
    return lines


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="pick ids of the set, comma separated")
    ap.add_argument("--max-usd", type=float, default=0.50, help="no new line once the run spent this")
    a = ap.parse_args(argv)
    if not a.dry and not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("A live run needs a Claude key in DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY.", file=sys.stderr)
        return 2
    out = os.path.abspath(a.out or tempfile.mkdtemp(prefix="eval_webneed_out_"))
    rows, prov = run(out, a.dry, [x for x in a.only.split(",") if x], a.max_usd)
    for k, v in summary(rows):
        print(f"{k.ljust(28)}{v}")
    print(f"\n{prov.n} requests, ${prov.usd:.2f}\nrecords: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
