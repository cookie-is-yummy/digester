"""The small models, in one list (step 3 of the 2 Dec plan, DESIGN 37.3z4).

Each request a small model answers has one entry: its name, its prompt version, the form it fills, the model, its
deadline, the ledger purpose, its eval set and its cap. The prompt's text and the form stay in the module that owns
what the answer is used for (links, taste, the privacy reading, the message reader); the entry points at them.

A small model here only fills a form. Code reads the form and code acts (AGENTS rule 6). None has a tool that
does anything, and every text it is shown is data.

    python -m mvp.brain.small        the list, as a table
"""
from dataclasses import dataclass, field
from typing import Callable, Optional


@dataclass(frozen=True)
class Cap:
    per_message: Optional[int] = None    # requests for one message at most
    per_run_usd: Optional[float] = None  # a batch run's own money cap
    note: str = ""                       # what else bounds it, in words


@dataclass(frozen=True)
class Entry:
    name: str
    prompt: str                 # the prompt version, as the ledger row carries it
    purpose: str                # the ledger's purpose
    system: str
    tool: dict                  # the form: one tool the model must call once
    max_tokens: int
    seconds: float              # the request's own deadline
    model: Callable[[], str]    # the model's name now (an environment setting may change it)
    cap: Cap
    eval_set: Optional[str] = None   # the set and its runner, or None: there is none yet
    fakes: tuple = ()           # the bot attributes a test's fake may stand on, first found first
    size: str = "small"         # "small": the smallest Claude model; "turn": the turn's own model at low effort
    does: str = ""              # one line, for the table
    extra: dict = field(default_factory=dict, compare=False)

    @property
    def form(self):
        return self.tool["name"]


REGISTRY = {}


def register(entry):
    if entry.name in REGISTRY and REGISTRY[entry.name] != entry:
        raise ValueError("two small models are named " + entry.name)
    REGISTRY[entry.name] = entry
    return entry


def load():
    """Every module that owns an entry, imported (each registers its own as it loads)."""
    from . import contextcheck, links, reader, taste, webneed   # noqa: F401
    from .. import boardagents, memorytidy, privacyread, sessiondigest   # noqa: F401
    return REGISTRY


def get(name):
    if name not in REGISTRY:
        load()
    return REGISTRY[name]


def entries():
    return [e for _, e in sorted(load().items())]


def ask(entry, provider, content, timeout=None, max_tokens=None, system=None):
    """One request of an entry: its system text, its one form, `content` as the user's turn.
    -> (the form as the model filled it, or None when it did not call the form; the reply). A failed request
    raises what the provider raises: each caller decides what no answer means for it."""
    r = provider.send(system or entry.system, [entry.tool], [{"role": "user", "content": content}],
                      max_tokens=max_tokens or entry.max_tokens,
                      timeout=entry.seconds if timeout is None else timeout)
    use = next((u for u in r.tool_uses() if u.get("name") == entry.form), None)
    got = (use or {}).get("input")
    return (got if isinstance(got, dict) else None), r


def cost_of(reply):
    return float(getattr(reply, "cost_usd", 0) or 0)


def table():
    rows = [("name", "prompt", "form", "model", "seconds", "cap", "eval set")]
    for e in entries():
        cap = "; ".join(x for x in (f"{e.cap.per_message} a message" if e.cap.per_message else "",
                                    f"${e.cap.per_run_usd:.2f} a run" if e.cap.per_run_usd else "",
                                    e.cap.note) if x)
        rows.append((e.name, e.prompt, e.form, e.model() if e.size == "small" else "the turn's own",
                     f"{e.seconds:g}", cap, e.eval_set or "none yet"))
    return rows


if __name__ == "__main__":
    from mvp.brain import small as _listed   # the module the entries registered with, not this script's copy
    for row in _listed.table():
        print(" | ".join(str(c) for c in row))
