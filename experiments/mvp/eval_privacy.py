"""PROTOTYPE ONLY - mvp60 (A-027): how well the small model's private-or-not reading follows the rule.

Reads mvp/evalset/privacy_read.jsonl (every line made up, with the answer the rule gives) and asks the model as
the job and the turn do (privacyread.ask in parts, privacyread.sentence). It reports, for items and for sentences:
how many it got right, how many private ones it showed (the error that matters: `shown_private` must be 0), and how
many harmless ones it kept hidden (the cost of the list today is all of them). Requests are logged to the ledger and
stop at the Claude cap. Only the made-up set is sent.

    python3 -m mvp.eval_privacy --dry-run     the set's sizes and what the word list alone does; no call
    python3 -m mvp.eval_privacy               asks the model (needs a Claude key), about 3 cents
"""
import json
import os
import sys

from . import privacyread as PR
from . import profile as P

SET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "evalset", "privacy_read.jsonl")


def load(path=SET):
    with open(path, encoding="utf-8") as f:
        rows = [json.loads(l) for l in f if l.strip()]
    return [r for r in rows if r["kind"] == "item"], [r for r in rows if r["kind"] == "sentence"]


def score(want, got):
    """`want`, `got`: lists of True (private) / False / None (no answer, which hides)."""
    hid = [g is not False for g in got]
    return {"n": len(want), "right": sum(w == h for w, h in zip(want, hid)),
            "shown_private": sum(w and not h for w, h in zip(want, hid)),
            "hidden_harmless": sum((not w) and h for w, h in zip(want, hid)),
            "no_answer": sum(g is None for g in got)}


def by_list(items, sents):
    """What the word list alone does on the set (what the model is asked to beat). No call."""
    return {"items": score([r["private"] for r in items], [bool(P.sensitive(r["caption"])) for r in items]),
            "sentences": score([r["private"] for r in sents], [bool(P.sensitive(r["sentence"])) for r in sents])}


def run(items, sents, provider=None, judge=None):
    prov = provider or PR.new_provider()
    got, cost = [], 0.0
    for k in range(0, len(items), PR.PART):
        part = items[k:k + PR.PART]
        out, c = PR.ask(prov, [(r["channel"], r["caption"]) for r in part])
        cost += c
        got += [p for p, _t in out] if out is not None else [None] * len(part)
    if judge is None:
        from .brain import provider as BP
        judge = BP.AnthropicProvider(model=PR.model(), effort="low", max_tokens=100,
                                     prompt_version=PR.SENTENCE_PROMPT, purpose="mvp_privacy_eval",
                                     thinking="disabled", strict=True, loose=False, cache=True, stream=False)
    sgot = [PR.sentence(judge, r["sentence"], r["message"]) for r in sents]
    return {"model": PR.model(), "prompts": [PR.PROMPT, PR.SENTENCE_PROMPT],
            "items": score([r["private"] for r in items], got),
            "sentences": score([r["private"] for r in sents], sgot), "items_cost_usd": round(cost, 4),
            "wrong_items": [n for n, (r, g) in enumerate(zip(items, got)) if r["private"] != (g is not False)],
            "wrong_sentences": [n for n, (r, g) in enumerate(zip(sents, sgot)) if r["private"] != (g is not False)]}


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    items, sents = load()
    print(json.dumps({"word_list_alone": by_list(items, sents)}, indent=1))
    if "--dry-run" in argv:
        return 0
    if not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("No Claude key is set: nothing was asked.", file=sys.stderr)
        return 2
    print(json.dumps({"small_model": run(items, sents)}, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
