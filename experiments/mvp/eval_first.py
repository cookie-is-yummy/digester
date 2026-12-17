"""PROTOTYPE ONLY - mvp69 (step 5, A-035): where a message goes when the reader reads ahead of the older interpreter.

Reads mvp/evalset/reader_first.jsonl (every message made up, each with the part that should take it: "chat" for
the chat core, "interpreter" for a rule or something to be done) and routes each line twice:

  before   code alone (brainwire.early_ok): a message with any doing word goes to the interpreter
  after    the reader's second prompt (message_reader_v2) fills its form and brainwire.reader_route decides

It reports, for each arm:

  lost      lines for the interpreter that were sent to the chat core. This must be 0: the chat core cannot make a
            rule or do anything, so such a message would be answered with words only.
  slow      lines for the chat core that still went to the interpreter (a wait of 2 to 6 seconds each)
  by group  the same, for each group of the set

Requests are logged to the ledger and stop at the Claude cap. Only the made-up set is sent.

    python3 -m mvp.eval_first --dry-run     the set's sizes and the `before` arm (no call)
    python3 -m mvp.eval_first               asks the model (needs a Claude key), about 2 cents
    python3 -m mvp.eval_first --out FILE    also writes the result there
"""
import json
import os
import sys
import time

from . import config, llm
from .brain import reader as RD

SET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "evalset", "reader_first.jsonl")


def load(path=SET):
    with open(path, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def score(rows, routes):
    """`routes`: for each row (route, why). -> the counts, and the ids of what went wrong."""
    out = {"lines": len(rows), "right": 0, "lost": [], "slow": [], "by_group": {}, "why": {}}
    for r, (route, why) in zip(rows, routes):
        g = out["by_group"].setdefault(r["group"], {"lines": 0, "right": 0})
        g["lines"] += 1
        out["why"][why] = out["why"].get(why, 0) + 1
        if route == r["route"]:
            out["right"] += 1
            g["right"] += 1
        elif r["route"] == "interpreter":
            out["lost"].append(r["id"])
        else:
            out["slow"].append(r["id"])
    return out


def before(rows, web=True):
    from . import brainwire as BW
    return score(rows, [("chat", "code") if BW.early_ok(r["message"], web) else ("interpreter", "code") for r in rows])


def after(rows, provider=None, web=True):
    from . import brainwire as BW
    prov = provider or BW.small_provider(RD.PROMPT_FIRST, "mvp_reader_eval", RD.READER_FIRST.model())
    routes, cost, seconds = [], 0.0, []
    for r in rows:
        if provider is None and llm.spent_claude() + config.TOTAL_CAP_MARGIN_USD >= config.CLAUDE_CAP_USD:
            routes.append(("interpreter", "the Claude cap"))
            continue
        t0 = time.monotonic()
        form = RD.read(prov, r["message"])
        seconds.append(round(time.monotonic() - t0, 2))
        cost += float((form or {}).get("cost_usd") or 0)
        box = {"out": form, "checked": RD.check(form, r["message"], {"never": []}) if form is not None else None,
               "t0": t0}
        routes.append(BW.reader_route(r["message"], web, box))
    seconds.sort()
    return dict(score(rows, routes), model=RD.READER_FIRST.model(), prompt=RD.PROMPT_FIRST, cost_usd=round(cost, 4),
                seconds_median=seconds[len(seconds) // 2] if seconds else None,
                seconds_worst=seconds[-1] if seconds else None,
                over_the_wait=sum(1 for s in seconds if s > BW.READER_FIRST_S))


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    rows = load()
    os.environ["MVP_READER_FIRST"] = "1"      # the second prompt is what this measures
    print(json.dumps({"before": before(rows)}, indent=1))
    if "--dry-run" in argv:
        return 0
    if not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        print("No Claude key is set: nothing was asked.", file=sys.stderr)
        return 2
    out = {"before": before(rows), "after": after(rows)}
    print(json.dumps({"after": out["after"]}, indent=1))
    if "--out" in argv and argv.index("--out") + 1 < len(argv):
        with open(argv[argv.index("--out") + 1], "w", encoding="utf-8") as f:
            json.dump(out, f, indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
