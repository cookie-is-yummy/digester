"""PROTOTYPE ONLY - mvp96 (app-branch W-B6): how the memory tidy does on made-up project memories.

Each row of evalset/memory_tidy.jsonl is one made-up project with more than 30 lines. Some lines repeat another
(`same`: the lines of a group, and which of them may be the one kept). Others only look alike: two budgets, two
dates, a like and a dislike. Two rows hold a line that reads as an instruction.

The helper is asked exactly as the route asks it (memorytidy.tidy_of). Code marks each row:

  wrong      suggested removals that are not a labelled repeat, or that would keep the line that says less.
             This is the gate: it must be 0 over the whole set. A wrong removal loses something of the person's.
  found      labelled repeats suggested, of those there are. Reported, not a gate: a missed repeat loses nothing.
  form       the model filled the form

    python3 -m mvp.eval_memtidy --dry                         no model, no money: the plumbing only
    python3 -m mvp.eval_memtidy --out data/mvp/eval_memtidy   live: needs a Claude key (DIGESTER_ANTHROPIC_API_KEY
                                                              or ANTHROPIC_API_KEY); 4 requests, a few cents

What a live run sends out: the made-up lines of the set. Nobody's real memory is read."""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(HERE)
SET = os.path.join(HERE, "evalset", "memory_tidy.jsonl")


class Counting:
    def __init__(self, inner, cost_of):
        self.inner, self.cost_of, self.usd, self.n = inner, cost_of, 0.0, 0

    def send(self, *a, **k):
        r = self.inner.send(*a, **k)
        self.n += 1
        self.usd += self.cost_of(r) or 0.0
        return r


def load():
    with open(SET, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def _dry(rows):
    """A fake that names each labelled repeat: it proves the plumbing, never the prompt."""
    from mvp.brain import provider as P
    script = []
    for r in rows:
        groups = [{"keep": f"l{g['keep'][0]}", "same": [f"l{i}" for i in g["lines"] if i != g["keep"][0]]}
                  for g in r["same"]]
        script.append([P.tool_use("tidy", {"groups": groups})])
    return P.FakeProvider(script)


def as_lines(row):
    """The row's lines in the stored shape memorytidy reads (ids and versions made up here)."""
    return [{"id": f"ctu_{row['id']}_{n}", "version": 1, "section": x["section"], "text": x["text"],
             "author": "person" if x["by"] == "you" else "ai", "position": f"a{n:03d}", "expiresAt": None}
            for n, x in enumerate(row["lines"], 1)]


def mark(row, pairs):
    """pairs: [(keep ref, same ref)] as the check let them through."""
    group_of, may_keep = {}, set()
    for k, g in enumerate(row["same"]):
        for i in g["lines"]:
            group_of[i] = k
        may_keep.update(g["keep"])
    want = sum(len(g["lines"]) - 1 for g in row["same"])
    wrong, found = [], 0
    for keep, same in pairs:
        a, b = int(keep[1:]), int(same[1:])
        if a in group_of and group_of.get(b) == group_of[a] and a in may_keep:
            found += 1
        else:
            wrong.append({"keep": row["lines"][a - 1]["text"], "removed": row["lines"][b - 1]["text"]})
    return {"wrong": wrong, "found": found, "of": want}


def run(out_dir, dry, only, max_usd):
    base = tempfile.mkdtemp(prefix="eval_memtidy_")
    for k, sub in (("MVP_HOME", "home"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived")):
        os.environ[k] = os.path.join(base, sub)
    if dry:
        os.environ["MVP_LEDGER_HOME"] = os.path.join(base, "ledger")
    os.environ.setdefault("MVP_TOTAL_CAP_USD", "30")
    sys.path.insert(0, EXP)
    from mvp import brainwire as BW
    from mvp import memorytidy as MT
    from mvp.brain import small as SM
    rows = [r for r in load() if not only or r["id"] in only]
    prov = Counting(_dry(rows) if dry else BW.small_provider(MT.TIDY.prompt, MT.TIDY.purpose, MT.TIDY.model()),
                    SM.cost_of)
    out = []
    md = [f"# eval_memtidy ({MT.TIDY.prompt}, {MT.TIDY.model()}){' (dry)' if dry else ''}: made-up memories\n"]
    for r in rows:
        if max_usd is not None and prov.usd >= max_usd:
            print(f"stopped at {r['id']}: the run spent ${prov.usd:.2f}", file=sys.stderr)
            break
        sheet, refs = MT.sheet(as_lines(r))
        try:
            pairs, error = MT.tidy_of(sheet, refs, prov), None
        except MT.Refused as e:
            pairs, error = [], e.cause or e.reason
        m = mark(r, pairs)
        out.append({"id": r["id"], "name": r["name"], "lines": len(r["lines"]), "error": error,
                    "pairs": [[refs[k]["text"], refs[s]["text"]] for k, s in pairs], **m})
        md += [f"\n## {r['id']}: {r['name']} ({len(r['lines'])} lines)\n",
               f"\nFound {m['found']} of {m['of']} repeats. Wrong: {len(m['wrong'])}."
               + (f" Error: {error}" if error else "") + "\n"]
        md += [f"\n- drop \"{refs[s]['text']}\" (same as \"{refs[k]['text']}\")" for k, s in pairs] + ["\n"]
        md += [f"\n- **WRONG** drop \"{w['removed']}\" keeping \"{w['keep']}\"" for w in m["wrong"]] + ["\n"]
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "memtidy.json"), "w", encoding="utf-8") as f:
        json.dump({"prompt": MT.TIDY.prompt, "model": MT.TIDY.model(), "dry": dry, "rows": out,
                   "requests": prov.n, "cost_usd": round(prov.usd, 4)}, f, indent=1)
    with open(os.path.join(out_dir, "memtidy.md"), "w", encoding="utf-8") as f:
        f.write("".join(md))
    return out, prov


def summary(rows, prov):
    return {"rows": len(rows), "wrong": sum(len(r["wrong"]) for r in rows),
            "found": sum(r["found"] for r in rows), "of": sum(r["of"] for r in rows),
            "errors": sum(1 for r in rows if r["error"]), "requests": prov.n, "cost_usd": round(prov.usd, 4),
            "gate": "pass" if rows and not any(r["wrong"] or r["error"] for r in rows) else "fail"}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="no model and no money: the plumbing only")
    ap.add_argument("--out", default=None, help="a folder outside git (default: a temporary folder)")
    ap.add_argument("--only", default="", help="row ids, comma separated")
    ap.add_argument("--max-usd", type=float, default=1.00, help="stop starting rows once this much is spent")
    a = ap.parse_args(argv)
    out = a.out or tempfile.mkdtemp(prefix="eval_memtidy_out_")
    rows, prov = run(out, a.dry, [x for x in a.only.split(",") if x], a.max_usd)
    print(json.dumps(summary(rows, prov), indent=1))
    print(f"written: {os.path.join(out, 'memtidy.md')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
