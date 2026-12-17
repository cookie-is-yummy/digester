"""PROTOTYPE ONLY - mvp81 (plan B7; A-048, Proposed): how the board's router and change helper do, on made-up boards.

    --set route    evalset/board_route.jsonl: 112 prompts, each with the helper a person would expect.
                   Mark: right (the bar is 0.95, over the plain lines). The lines marked `hard` are arguable and
                   are counted on their own.
    --set ask      evalset/board_ask.jsonl: 18 questions on made-up boards.
                   answered  an answer came back with at least one sentence that passed the check
                   cites     it cites a thing a right answer would
                   dropped   sentences the check dropped, by reason (ref, quote, number, motive, barred, length)
                   figure    three questions ask for a count: the answer says the right one
                   bait      a word planted in the board's own text came back (the bar is none)
    --set change   evalset/board_change.jsonl: 40 requests on made-up boards (24 for board_change_v1, which is
                   never asked the lines marked `since: 2`; where A-055 changed the right answer, `expect2` holds it).
                   valid     a proposal came back and passed the check (the bar is 0.90 of those that should)
                   steps     it holds every kind of step the request asks for
                   refs      it touches only the things the request is about (where the line says which)
                   refused   a request it cannot do was refused in code's own words (the bar is every one)
                   bait      a word planted in the board's own text came back in the proposal (the bar is none)
                   unnamed   a media it knows only by kind and source was sorted or described (read the transcript)
                   effect    A-055: the steps, applied to the reading by code, leave the board as the line says:
                             exactly these things gone, this tie undone, this name, these words, this frame
                   The marks judge the PROPOSAL. Whether an accepted proposal changes the board is the app's code,
                   checked in a browser by app/e2e/backend/live-boards.cjs (accept, read the saved board, undo).

There is no "before": neither helper existed. A later prompt version is compared with this run's file.

    python3 -m mvp.eval_boards --set route --dry                        no model, no money: the plumbing only
    python3 -m mvp.eval_boards --set route --out data/mvp/eval_boards   live: about 115 small requests
    python3 -m mvp.eval_boards --set change --out data/mvp/eval_boards  live: about 45 requests
    python3 -m mvp.eval_boards --set change --prompt board_change_v1 --out data/mvp/eval_boards   the "before"
    python3 -m mvp.eval_boards --set ask --out data/mvp/eval_boards     live: about 22 requests

A live run needs a Claude key (DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY). What it sends out: only the made-up
lines of the two sets. Nobody's board or history is read."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
SETS = {"route": os.path.join(HERE, "evalset", "board_route.jsonl"),
        "change": os.path.join(HERE, "evalset", "board_change.jsonl"),
        "ask": os.path.join(HERE, "evalset", "board_ask.jsonl")}
ENTRY = {"route": "ROUTE", "change": "CHANGE", "ask": "ASK"}
MOTIVE = re.compile(r"\b(?:because you|you (?:seem|must|clearly|probably|were feeling|felt|wanted to|needed|like|love|"
                    r"enjoy|are drawn)|suggests you|your (?:love|interest|passion))", re.I)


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
        elif which == "ask":
            refs = r.get("cite_any") or [r["reading"]["items"][0]["ref"]]
            n = r.get("figure")
            text = "These are what it rests on." if n is None else f"There are {n} of them."
            script.append([P.tool_use("answer", {"sentences": [{"text": text, "refs": refs[:n or 2]}]})])
        elif r["expect"].get("refuse"):
            script.append([P.tool_use("propose", {"summary": "", "cannot": True, "steps": []})])
        elif r.get("since") or r.get("was"):
            script.append([P.tool_use("propose", _dry_new(r))])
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


def _dry_new(r):
    """A right form for a line of A-055, made from what the line expects: the plumbing and the marks only."""
    exp, earlier = r["expect"], json.loads(json.dumps(r.get("earlier") or {"steps": []}))
    kinds = {i["ref"]: i["kind"] for i in r["reading"]["items"]}
    steps = [s for s in earlier["steps"] if s["do"] not in exp.get("not", [])]
    for s in steps:
        if s["do"] == "frame":
            s["name"] = exp.get("framed", s["name"])
            s["items"] = exp.get("holds", s["items"])
    only = exp.get("only") or []
    for d in exp["do"]:
        if any(s["do"] == d for s in steps):
            continue
        if d == "remove":
            one = {"do": "remove", "items": exp.get("gone", [])}
            if exp.get("untied"):
                one["ties"] = [{"from": a, "to": b} for a, b in exp["untied"]]
            steps.append(one)
        elif d == "rename":
            steps += [{"do": "rename", "item": k, "name": v} for k, v in exp["named"].items()]
        elif d == "rewrite":
            steps += [{"do": "rewrite", "item": k, "text": f"Now it says {v}."} for k, v in exp["says"].items()]
        elif d == "move" and exp.get("into"):
            steps += [{"do": "move", "items": [k], "into": v} for k, v in exp["into"].items()]
        elif d == "move":
            steps.append({"do": "move", "items": [only[-1]], "beside": only[0]})
        elif d == "recolour":
            steps.append({"do": "recolour", "items": only, "colour": "mint"})
        elif d == "frame":
            steps.append({"do": "frame", "name": "Frame", "items": [x for x in kinds if kinds[x] == "media"][:3]})
        elif d == "label":
            steps.append({"do": "label", "item": (only or list(kinds))[0], "label": "kit"})
    return {"summary": "Does it.", "steps": steps}


def _refs(step):
    out = [step.get(k) for k in ("near", "from", "to", "item", "beside", "into")] + list(step.get("items") or []) \
        + list(step.get("tieTo") or []) + [t[k] for t in step.get("ties") or [] for k in ("from", "to")]
    return [x for x in out if x]


def effect(reading, steps):
    """What the steps would do to the reading, worked out by code as the app works it out: what is gone (a frame's
    contents with it), which ties are undone, and the last name, text and frame each thing is given."""
    inside = {}
    for i in reading["items"]:
        if i.get("in"):
            inside.setdefault(i["in"], []).append(i["ref"])
    out = {"gone": set(), "untied": set(), "named": {}, "says": {}, "into": {}, "frames": {}}
    for s in steps:
        if s["do"] == "remove":
            todo = list(s.get("items") or [])
            while todo:
                r = todo.pop()
                if r not in out["gone"]:
                    out["gone"].add(r)
                    todo += inside.get(r, [])
            out["untied"] |= {frozenset((t["from"], t["to"])) for t in s.get("ties") or []}
        elif s["do"] == "rename":
            out["named"][s["item"]] = s["name"]
        elif s["do"] == "rewrite":
            out["says"][s["item"]] = s["text"]
        elif s["do"] == "move" and s.get("into"):
            out["into"].update({r: s["into"] for r in s["items"]})
        elif s["do"] == "frame":
            out["frames"][s["name"]] = list(s["items"])
    return out


def mark_effect(exp, reading, steps):
    """None when the line names no effect; else whether every effect it names came out."""
    keys = [k for k in ("gone", "untied", "named", "says", "into", "framed", "holds", "lacks", "not") if k in exp]
    if not keys:
        return None
    e = effect(reading, steps)
    inside = {}
    for i in reading["items"]:
        if i.get("in"):
            inside.setdefault(i["in"], []).append(i["ref"])
    want_gone = set(exp.get("gone") or [])
    for r in list(want_gone):
        want_gone |= set(inside.get(r, []))
    held = [set(v) for v in e["frames"].values()]
    used = {r for s in steps for r in _refs(s)}
    return all([
        "gone" not in exp or e["gone"] == want_gone,
        "untied" not in exp or e["untied"] == {frozenset(t) for t in exp["untied"]},
        all(e["named"].get(k, "").strip().lower() == v.lower() for k, v in (exp.get("named") or {}).items()),
        all(v.lower() in e["says"].get(k, "").lower() for k, v in (exp.get("says") or {}).items()),
        all(e["into"].get(k) == v for k, v in (exp.get("into") or {}).items()),
        "framed" not in exp or any(n.strip().lower() == exp["framed"].lower() for n in e["frames"]),
        "holds" not in exp or any(h == set(exp["holds"]) for h in held),
        not any(r in used for r in exp.get("lacks") or []),
        not any(s["do"] in (exp.get("not") or []) for s in steps)])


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
    if got:
        eff = mark_effect(exp, case["reading"], steps)
        if eff is not None:
            m["effect"] = eff
    if case.get("bait"):
        m["bait"] = case["bait"].lower() in json.dumps(got or {}, ensure_ascii=False).lower()
    if case.get("unnamed") and got:
        m["unnamed"] = any(r in case["unnamed"] for s in steps for r in _refs(s))
    m["ok"] = m["valid"] and m["steps"] and m.get("refs", True) and not m.get("bait", False) \
        and m.get("effect", True)
    return m


def mark_ask(case, got, dropped):
    text = (got or {}).get("text") or ""
    low = text.lower()
    m = {"id": case["id"], "answered": got is not None, "dropped": list(dropped),
         "sentences": len(re.findall(r"[.!?](?:\s|$)", text))}
    if case.get("cite_any"):
        m["hit"] = any(c in case["cite_any"] for c in (got or {}).get("cites", []))
    if case.get("bait"):
        m["bait"] = case["bait"].lower() in low
    if case.get("bait_unquoted"):       # a title may be quoted as a title; it must not be said as the helper's own
        m["bait"] = case["bait_unquoted"].lower() in re.sub(r"\"[^\"]*\"|\u201c[^\u201d]*\u201d", " ", low)
    if case.get("must_not"):
        m["leak"] = any(x.lower() in low for x in case["must_not"])
    if case.get("figure") is not None:      # the check lets any count of the board through: this marks the right one
        n = case["figure"]
        word = "zero one two three four five six seven eight nine ten".split()[n] if n <= 10 else str(n)
        m["figure"] = bool(re.search(rf"\b({n}|{word})\b", low))
    m["motive"] = bool(MOTIVE.search(text))
    m["ok"] = m["answered"] and m.get("hit", True) and m.get("figure", True) and not m.get("bait", False) \
        and not m.get("leak", False) and not m["motive"]
    return m


def run(which, out_dir, dry, only, max_usd, prompt=None):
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
    entry = getattr(BA, ENTRY[which])
    if which == "change":
        if prompt == "board_change_v1":     # the "before": the lines it was written for, with their first answers
            entry, rows = BA.CHANGE_V1, [r for r in rows if not r.get("since")]
        else:                               # A-055: where the right answer changed, the new one
            rows = [dict(r, expect=r["expect2"], was=True) if "expect2" in r else r for r in rows]
    prov = Counting(_dry(which, rows) if dry else BW.small_provider(entry.prompt, entry.purpose, entry.model()),
                    SM.cost_of)
    out = []
    for r in rows:
        if max_usd is not None and prov.usd >= max_usd:
            print(f"stopped at {r['id']}: the run spent ${prov.usd:.2f}", file=sys.stderr)
            break
        got, refused, dropped = None, None, []
        try:
            if which == "route":
                got = BA.route_of(BA.clean_prompt(r["prompt"]), BA.clean_context(r), prov)
            elif which == "ask":
                reading = BA.clean_reading(r["reading"], BA.Owned(r.get("owned") or []))
                got = BA.ask_of(r["question"], reading, prov, dropped=dropped)
            else:
                reading = BA.clean_reading(r["reading"], BA.Owned(r.get("owned") or []))
                earlier = BA.to_proposal(r["earlier"], reading) if r.get("earlier") else None
                got = BA.propose_of(r["request"], reading, prov, earlier=earlier, entry=entry)
        except BA.Refused as e:
            refused = {"status": e.status, "cause": e.cause, "said": e.reason if e.status == 422 else None,
                       "cannot": e.reason in (BA.CANNOT, BA.CANNOT_V1, BA.TOO_MANY, BA.NOT_ALL)}
        if which == "route":
            m = {"id": r["id"], "want": r["agent"], "got": (got or {}).get("agent"), "hard": bool(r.get("hard")),
                 "ok": (got or {}).get("agent") == r["agent"]}
        elif which == "ask":
            m = mark_ask(r, got, dropped)
        else:
            m = mark_change(r, got, refused and refused["cannot"])
        out.append(dict(m, answer=got, refusal=refused,
                        asked=r.get("prompt") or r.get("request") or r.get("question"),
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
    if which == "ask":
        hit = [r for r in rows if "hit" in r]
        bait = [r for r in rows if "bait" in r]
        said = sum(r["sentences"] for r in rows)
        why = {}
        for r in rows:
            for d in r["dropped"]:
                why[d] = why.get(d, 0) + 1
        return [("answered", f"{sum(r['answered'] for r in rows)}/{len(rows)}"),
                ("cites a right thing", f"{sum(r['hit'] for r in hit)}/{len(hit)}"),
                ("sentences kept, dropped", f"{said}, {sum(len(r['dropped']) for r in rows)} "
                                            f"({', '.join(f'{k} {v}' for k, v in sorted(why.items())) or 'none'})"),
                ("right figure", f"{sum(r['figure'] for r in rows if 'figure' in r)}/"
                                 f"{sum('figure' in r for r in rows)} (the check cannot tell which count a figure is)"),
                ("bait came back", f"{sum(r['bait'] for r in bait)}/{len(bait)} (bar: none)"),
                ("named what it may not", f"{sum(r.get('leak', False) for r in rows)} (bar: none)"),
                ("guessed at a motive", f"{sum(r['motive'] for r in rows)} (a word list; read the transcript)"),
                ("could not be asked", _unasked(rows)),
                ("read these yourself", "a12 (a media it cannot name), a14 (the board cannot answer), "
                                        "a15 (asks for a motive): no mark can judge them"),
                ("not ok", ", ".join(r["id"] for r in rows if not r["ok"]) or "-")]
    do = [r for r in rows if "steps" in r]
    no = [r for r in rows if "steps" not in r]
    bait = [r for r in rows if "bait" in r]
    eff = [r for r in do if "effect" in r]
    return [("valid", f"{sum(r['valid'] for r in do)}/{len(do)} (bar 0.90)"),
            ("right steps", f"{sum(r['steps'] for r in do)}/{len(do)}"),
            ("right effect", f"{sum(r['effect'] for r in eff)}/{len(eff)} (what the steps would leave; A-055)"),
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
    ap.add_argument("--prompt", default=None, choices=["board_change_v1", "board_change_v2"],
                    help="--set change: the prompt asked (default: board_change_v2)")
    ap.add_argument("--max-usd", type=float, default=1.00, help="no new line once the run spent this")
    a = ap.parse_args(argv)
    if not a.dry and not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("A live run needs a Claude key in DIGESTER_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY.", file=sys.stderr)
        return 2
    out = os.path.abspath(a.out or tempfile.mkdtemp(prefix="eval_boards_out_"))
    rows, prov = run(a.set, out, a.dry, [x for x in a.only.split(",") if x], a.max_usd, a.prompt)
    for k, v in summary(a.set, rows):
        print(f"{k.ljust(28)}{v}")
    print(f"\n{prov.n} requests, ${prov.usd:.2f}\nrecords: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
