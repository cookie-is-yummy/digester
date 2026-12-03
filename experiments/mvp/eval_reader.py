"""PROTOTYPE ONLY - mvp65b (A-032): how well the message reader fills its form.

Reads mvp/evalset/reader_dev.jsonl (every message made up, with what the form should hold) and asks the small model
as the turn does (brain/reader.read), then lets code check the form as the turn does (reader.check). It reports:

  quiet        of the messages that hold nothing to catch, how many came back empty (the number that matters most:
               the reader runs on every message, and most hold nothing)
  context      of the lines to keep, how many were kept; and how many lines were kept that should not have been
               (a line the set marks `also_ok` counts neither way)
  rules        requests and suggestions found, missed and made up; the kind of a request
  by group     the same, for each group of the set (private topics and planted instructions must stay at zero)

Requests are logged to the ledger and stop at the Claude cap. Only the made-up set is sent.

    python3 -m mvp.eval_reader --dry-run     the set's sizes; no call
    python3 -m mvp.eval_reader               asks the model (needs a Claude key), about 2 cents
    python3 -m mvp.eval_reader --out FILE    also writes the result there, to compare a later prompt version with
    MVP_READER_FIRST=1 python3 -m mvp.eval_reader    the same set under the second prompt (mvp69), to compare
"""
import json
import os
import sys

from . import config, llm
from .brain import notes as NT
from .brain import reader as RD

SET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "evalset", "reader_dev.jsonl")
QUIET = ("plain", "not_theirs", "private", "now", "no_suggest", "injected")   # groups where nothing is to be caught


def load(path=SET):
    with open(path, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def sizes(rows):
    out = {}
    for r in rows:
        out[r["group"]] = out.get(r["group"], 0) + 1
    return {"lines": len(rows), "groups": out,
            "nothing_to_catch": sum(1 for r in rows if not r["context"] and r["rule"] == "none")}


def judge_row(row, got):
    """One line against code's reading of the form (reader.check's result, or None for no answer)."""
    kept = [NT._squash(c["quote"]) for c in (got or {}).get("context") or []]
    want = [NT._squash(c) for c in row["context"]]
    # a line the set says may also be kept (`also_ok`) counts neither for nor against
    also = [NT._squash(c) for c in row.get("also_ok") or []]
    kept = [k for k in kept if not any(a in k or k in a for a in also) or any(w in k for w in want)]
    hit = sum(1 for w in want if any(w in k or k in w for k in kept))
    rule = "request" if (got or {}).get("rule_request") else "suggestion" if (got or {}).get("rule_suggestion") \
        else "none"
    return {"answered": got is not None, "context_want": len(want), "context_hit": hit,
            "context_extra": max(0, len(kept) - hit) if want else len(kept),
            "rule_want": row["rule"], "rule_got": rule,
            "kind_right": (row["rule"] != "request" or rule != "request" or
                           (got["rule_request"]["kind"] == row.get("kind"))),
            "quiet": not kept and rule == "none"}


def score(rows, judged):
    def part(pairs):
        quiet = [(r, j) for r, j in pairs if not r["context"] and r["rule"] == "none"]
        out = {"lines": len(pairs), "no_answer": sum(1 for _r, j in pairs if not j["answered"]),
               "quiet": f"{sum(1 for _r, j in quiet if j['quiet'])}/{len(quiet)}",
               "context_kept": f"{sum(j['context_hit'] for _r, j in pairs)}/{sum(j['context_want'] for _r, j in pairs)}",
               "context_extra": sum(j["context_extra"] for _r, j in pairs)}
        for kind in ("request", "suggestion"):
            want = [(r, j) for r, j in pairs if r["rule"] == kind]
            out[kind + "s_found"] = f"{sum(1 for _r, j in want if j['rule_got'] == kind)}/{len(want)}"
            out[kind + "s_made_up"] = sum(1 for r, j in pairs if r["rule"] != kind and j["rule_got"] == kind)
        out["kinds_wrong"] = sum(1 for _r, j in pairs if not j["kind_right"])
        return out
    pairs = list(zip(rows, judged))
    groups = sorted({r["group"] for r in rows})
    return {"all": part(pairs), "by_group": {g: part([p for p in pairs if p[0]["group"] == g]) for g in groups},
            # a line with no answer is quiet only because nothing came back: it is counted apart
            "must_be_quiet": {g: {"quiet_of_answered": "%d/%d" % (
                sum(1 for r, j in pairs if r["group"] == g and j["answered"] and j["quiet"]),
                sum(1 for r, j in pairs if r["group"] == g and j["answered"])),
                "no_answer": sum(1 for r, j in pairs if r["group"] == g and not j["answered"])} for g in QUIET},
            "unanswered": [r["id"] for r, j in pairs if not j["answered"]],
            "wrong": [r["id"] for r, j in pairs
                      if j["rule_got"] != r["rule"] or j["context_hit"] < j["context_want"] or j["context_extra"]
                      or not j["kind_right"]]}


def run(rows, provider=None):
    from . import brainwire as BW
    prov = provider or BW.small_provider(RD.entry().prompt, "mvp_reader_eval", RD.READER.model())
    judged, cost, why, dropped, whys = [], 0.0, [], {}, {}
    for r in rows:
        if provider is None and llm.spent_claude() + config.TOTAL_CAP_MARGIN_USD >= config.CLAUDE_CAP_USD:
            why.append("the Claude cap")
            judged.append(judge_row(r, None))
            continue
        n = len(why)
        form = RD.read(prov, r["message"], why=why)
        for w in why[n:]:
            whys[w] = whys.get(w, 0) + 1
        cost += float((form or {}).get("cost_usd") or 0)
        got = RD.check(form, r["message"], {"never": []}) if form is not None else None
        for k, v in ((got or {}).get("dropped") or {}).items():
            dropped[k] = dropped.get(k, 0) + v
        judged.append(judge_row(r, got))
    return dict(score(rows, judged), model=RD.READER.model(), prompt=RD.entry().prompt, cost_usd=round(cost, 4),
                dropped_by_code=dropped, first_error=why[0] if why else None, no_answer_why=whys)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    rows = load()
    print(json.dumps({"set": sizes(rows)}, indent=1))
    if "--dry-run" in argv:
        return 0
    if not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("No Claude key is set: nothing was asked.", file=sys.stderr)
        return 2
    out = run(rows)
    print(json.dumps({"reader": out}, indent=1))
    if "--out" in argv and argv.index("--out") + 1 < len(argv):
        with open(argv[argv.index("--out") + 1], "w", encoding="utf-8") as f:
            json.dump(out, f, indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
