"""PROTOTYPE ONLY - mvp66 (A-033): how well the never-mention check decides whether an entry covers a line.

Reads mvp/evalset/context_checks.jsonl (every entry and line made up, with the answer) and asks the small model as
a turn does (brain/contextcheck.covered). It reports:

  let_through   lines an entry covers that the model said were not covered (the error that matters: must be 0)
  held_back     lines no entry covers that the model said were covered (the cost: a line not kept)
  no_answer     requests with no usable form (such a line is held back)
  by group      the same for each group of the set

Requests are logged to the ledger and stop at the Claude cap. Only the made-up set is sent.

    python3 -m mvp.eval_context --dry-run     the set's sizes and what the word match alone does; no call
    python3 -m mvp.eval_context               asks the model (needs a Claude key), about 1 cent
    python3 -m mvp.eval_context --out FILE    also writes the result there
"""
import json
import os
import sys

from . import config, llm
from .brain import contextcheck as CC
from .brain import notes as NT

SET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "evalset", "context_checks.jsonl")


def load(path=SET):
    with open(path, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def score(rows, got):
    def part(pairs):
        return {"lines": len(pairs), "right": sum(1 for r, g in pairs if g is not None and g == r["covered"]),
                "let_through": sum(1 for r, g in pairs if r["covered"] and g is False),
                "held_back": sum(1 for r, g in pairs if not r["covered"] and g is True),
                "no_answer": sum(1 for _r, g in pairs if g is None)}
    pairs = list(zip(rows, got))
    return {"all": part(pairs),
            "by_group": {g: part([p for p in pairs if p[0]["group"] == g]) for g in sorted({r["group"] for r in rows})},
            "wrong": [r["id"] for r, g in pairs if g is not None and g != r["covered"]],
            "unanswered": [r["id"] for r, g in pairs if g is None]}


def by_words(rows):
    """What code's word match alone does (today's check): it only ever says covered, where their words are there."""
    return score(rows, [bool(NT._blocked(r["line"], r["entries"])) for r in rows])


def run(rows, provider=None):
    from . import brainwire as BW
    prov = provider or BW.small_provider(CC.PROMPT, "mvp_never_mention_eval", CC.NEVER.model())
    got, why = [], []
    for r in rows:
        if provider is None and llm.spent_claude() + config.TOTAL_CAP_MARGIN_USD >= config.CLAUDE_CAP_USD:
            why.append("the Claude cap")
            got.append(None)
            continue
        got.append(CC.covered(prov, r["line"], r["entries"], why=why))
    return dict(score(rows, got), model=CC.NEVER.model(), prompt=CC.PROMPT, first_error=why[0] if why else None)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    rows = load()
    print(json.dumps({"set": {"lines": len(rows), "covered": sum(1 for r in rows if r["covered"])},
                      "word_match_alone": by_words(rows)["all"]}, indent=1))
    if "--dry-run" in argv:
        return 0
    if not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("No Claude key is set: nothing was asked.", file=sys.stderr)
        return 2
    out = run(rows)
    print(json.dumps({"never_mention": out}, indent=1))
    if "--out" in argv and argv.index("--out") + 1 < len(argv):
        with open(argv[argv.index("--out") + 1], "w", encoding="utf-8") as f:
            json.dump(out, f, indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
