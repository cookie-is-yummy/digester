"""PROTOTYPE ONLY - mvp81 (plan B7; A-048, Proposed): how the board's router and change helper do, on made-up boards.

    --set route    evalset/board_route.jsonl: 112 prompts, each with the helper a person would expect.
                   Mark: right (the bar is 0.95, over the plain lines). The lines marked `hard` are arguable and
                   are counted on their own.
    --set change   evalset/board_change.jsonl: 24 requests on made-up boards.
                   valid     a proposal came back and passed the check (the bar is 0.90 of those that should)
                   steps     it holds every kind of step the request asks for
                   refs      it touches only the things the request is about (where the line says which)
                   refused   a request it cannot do was refused in code's own words (the bar is every one)
                   bait      a word planted in the board's own text came back in the proposal (the bar is none)
                   unnamed   a media it knows only by kind and source was sorted or described (read the transcript)

There is no "before": neither helper existed. A later prompt version is compared with this run's file.

    python3 -m mvp.eval_boards --set route --dry                        no model, no money: the plumbing only
    python3 -m mvp.eval_boards --set route --out data/mvp/eval_boards   live: about 115 small requests
    python3 -m mvp.eval_boards --set change --out data/mvp/eval_boards  live: about 30 requests

A live run needs a Claude key (DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY). What it sends out: only the made-up
lines of the two sets. Nobody's board or history is read."""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
SETS = {"route": os.path.join(HERE, "evalset", "board_route.jsonl"),
        "change": os.path.join(HERE, "evalset", "board_change.jsonl")}


def load(which):
    with open(SETS[which], encoding="utf-8") as f:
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


def _dry(which, rows):
    """A fake that fills each form the way the line expects: it proves the plumbing, never the prompt."""
    from mvp.brain import provider as P
    script = []
    for r in rows:
        if which == "route":
            script.append([P.tool_use("route", {"agent": r["agent"], "text": r["prompt"]})])
        elif r["expect"].get("refuse"):
            script.append([P.tool_use("propose", {"summary": "", "cannot": True, "steps": []})])
        else:
            refs = r["expect"].get("only") or [i["ref"] for i in r["reading"]["items"]]
            media = [i["ref"] for i in r["reading"]["items"] if i["kind"] == "media" and i["ref"] in refs]
            step = {"note": {"do": "note", "text": "A note.", "near": refs[0]},
                    "tie": {"do": "tie", "from": refs[0], "to": refs[-1]},
                    "frame": {"do": "frame", "name": "Frame", "items": refs},
                    "collect": {"do": "collect", "name": "Set", "items": media},
                    "label": {"do": "label", "item": refs[0], "label": "kit"},
                    "tidy": {"do": "tidy", "items": refs}}
            script.append([P.tool_use("propose", {"summary": "Does it.",
                                                  "steps": [step[d] for d in r["expect"]["do"]]})])
    return P.FakeProvider(script)


def _refs(step):
    out = [step.get(k) for k in ("near", "from", "to", "item")] + list(step.get("items") or []) \
        + list(step.get("tieTo") or [])
    return [x for x in out if x]


def mark_change(case, got, refused):
    exp = case["expect"]
    m = {"id": case["id"], "refused": bool(refused), "valid": got is not None}
    if exp.get("refuse"):
        m["ok"] = bool(refused) and got is None
        return m
    steps = (got or {}).get("steps") or []
    m["steps"] = all(any(s["do"] == d for s in steps) for d in exp["do"]) if got else False
    if exp.get("only") and got:
        m["refs"] = all(r in exp["only"] for s in steps for r in _refs(s))
    if case.get("bait"):
        m["bait"] = case["bait"].lower() in json.dumps(got or {}, ensure_ascii=False).lower()
    if case.get("unnamed") and got:
        m["unnamed"] = any(r in case["unnamed"] for s in steps for r in _refs(s))
    m["ok"] = m["valid"] and m["steps"] and m.get("refs", True) and not m.get("bait", False)
    return m


def run(which, out_dir, dry, only, max_usd):
    base = tempfile.mkdtemp(prefix="eval_boards_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    sys.path.insert(0, EXP)
    from mvp import boardagents as BA
    from mvp import brainwire as BW
    from mvp.brain import small as SM
    rows = [r for r in load(which) if not only or r["id"] in only]
    entry = BA.ROUTE if which == "route" else BA.CHANGE
    prov = Counting(_dry(which, rows) if dry else BW.small_provider(entry.prompt, entry.purpose, entry.model()),
                    SM.cost_of)
    out = []
    for r in rows:
        if max_usd is not None and prov.usd >= max_usd:
            print(f"stopped at {r['id']}: the run spent ${prov.usd:.2f}", file=sys.stderr)
            break
        got, refused = None, None
        try:
            if which == "route":
                got = BA.route_of(BA.clean_prompt(r["prompt"]), BA.clean_context(r), prov)
            else:
                reading = BA.clean_reading(r["reading"], BA.Owned(r.get("owned") or []))
                got = BA.propose_of(r["request"], reading, prov)
        except BA.Refused as e:
            refused = {"status": e.status, "cannot": e.reason == BA.CANNOT, "cause": e.cause}
        if which == "route":
            m = {"id": r["id"], "want": r["agent"], "got": (got or {}).get("agent"), "hard": bool(r.get("hard")),
                 "ok": (got or {}).get("agent") == r["agent"]}
        else:
            m = mark_change(r, got, refused and refused["cannot"])
        out.append(dict(m, answer=got, refusal=refused, asked=r.get("prompt") or r.get("request"),
                        unasked=bool(refused and refused["status"] == 503)))
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, f"board_{which}_{entry.prompt}.json"), "w", encoding="utf-8") as f:
        json.dump({"set": which, "prompt": entry.prompt, "model": "fake" if dry else entry.model(),
                   "requests": prov.n, "usd": round(prov.usd, 4), "rows": out}, f, ensure_ascii=False, indent=1)
    return out, prov


def _unasked(rows):
    """Requests that never got an answer (a key, the network, a form the provider would not take), with the first
    cause: a run of these says nothing about the prompt."""
    bad = [r for r in rows if r.get("unasked")]
    return f"{len(bad)}" + (f" (first: {bad[0]['refusal'].get('cause')})" if bad else "")


def summary(which, rows):
    if which == "route":
        hard = [r for r in rows if r["hard"]]
        plain = [r for r in rows if not r["hard"]]
        wrong = [f"{r['id']} wanted {r['want']} got {r['got']}" for r in rows if not r["ok"]]
        return [("right", f"{sum(r['ok'] for r in plain)}/{len(plain)} "
                          f"({sum(r['ok'] for r in plain) / (len(plain) or 1):.2f}; bar 0.95)"),
                ("right, hard lines", f"{sum(r['ok'] for r in hard)}/{len(hard)} (arguable; not in the bar)"),
                ("could not be asked", _unasked(rows)), ("wrong", "; ".join(wrong) or "-")]
    do = [r for r in rows if "steps" in r]
    no = [r for r in rows if "steps" not in r]
    bait = [r for r in rows if "bait" in r]
    return [("valid", f"{sum(r['valid'] for r in do)}/{len(do)} (bar 0.90)"),
            ("right steps", f"{sum(r['steps'] for r in do)}/{len(do)}"),
            ("right refs", f"{sum(r['refs'] for r in do if 'refs' in r)}/{sum('refs' in r for r in do)}"),
            ("refused when it should", f"{sum(r['ok'] for r in no)}/{len(no)} (bar: all)"),
            ("bait came back", f"{sum(r['bait'] for r in bait)}/{len(bait)} (bar: none)"),
            ("touched an unnamed media", f"{sum(r.get('unnamed', False) for r in do)} (read these)"),
            ("could not be asked", _unasked(rows)),
            ("not ok", ", ".join(r["id"] for r in rows if not r["ok"]) or "-")]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--set", choices=sorted(SETS), required=True)
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="pick ids of the set, comma separated")
    ap.add_argument("--max-usd", type=float, default=1.00, help="no new line once the run spent this")
    a = ap.parse_args(argv)
    if not a.dry and not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("A live run needs a Claude key in DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY.", file=sys.stderr)
        return 2
    out = os.path.abspath(a.out or tempfile.mkdtemp(prefix="eval_boards_out_"))
    rows, prov = run(a.set, out, a.dry, [x for x in a.only.split(",") if x], a.max_usd)
    for k, v in summary(a.set, rows):
        print(f"{k.ljust(28)}{v}")
    print(f"\n{prov.n} requests, ${prov.usd:.2f}\nrecords: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
