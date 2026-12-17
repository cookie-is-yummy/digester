"""The switches of the chat core's second slice (DESIGN 36). Each part has its own, default off; MVP_BRAIN_NEXT=1 turns
on every part that is not set by its own name.

  search    MVP_BRAIN_SEARCH    the search of their own items, through today's engine (searchback.py)
  sources   MVP_BRAIN_SOURCES   every cited item goes out as a source, and the sources as data for a screen (sources.py)
  thread    MVP_BRAIN_THREAD    their own last messages and the items last shown go on the screen the model reads
  notes     MVP_BRAIN_NOTES     the personal context document (notes.py)
  steps     MVP_BRAIN_STEPS     code's step lines, sent to a channel that can draw them
  prompt    MVP_BRAIN_PROMPT5   the prompt written for the parts above (prompts/brain_v5.md), not yet measured

mvp40 (A-023, Proposed), each only by its own name (MVP_BRAIN_NEXT turns neither on):
  context   MVP_BRAIN_CONTEXT   the document as a result the model cites (r0), their own text, the assistant's lines
  web       MVP_BRAIN_WEB       the outside search tool (YouTube's API; Instagram's when a token is set); a person must
                                also say "allow web search"

mvp41: MVP_SMART=1 is the whole version in one switch: the chat core for everyone in people.json (or the people
MVP_BRAIN_PEOPLE lists), every part above, and the larger model unless MVP_BRAIN_MODEL names one. A part's own
switch set to 0 still turns that part off.

mvp67 (step 4 of the 2 Dec plan): the prompt brain_v10, where the context part is on.
mvp68: it is the default there (the founders, 3 Dec, after the before/after run); MVP_BRAIN_PROMPT=brain_v9 picks
the one before it by name (next10 below).
"""
import os

PARTS = ("search", "sources", "thread", "notes", "steps", "prompt")
ENV = {"prompt": "MVP_BRAIN_PROMPT5"}
ALONE = ("context", "web")


def on(part, environ=None):
    env = os.environ if environ is None else environ
    own = env.get(ENV.get(part, "MVP_BRAIN_" + part.upper()))
    if own is not None:
        return own == "1"
    if env.get("MVP_SMART", "0") == "1":   # mvp41: one switch for the whole version (A-023)
        return True
    if part in ALONE:
        return False
    return env.get("MVP_BRAIN_NEXT", "0") == "1"


def smart(environ=None):
    return (os.environ if environ is None else environ).get("MVP_SMART", "0") == "1"


NEXT12 = "brain_v12"
NEXT11 = "brain_v11"
NEXT10 = "brain_v10"
BEFORE10 = "brain_v9"


def next10(environ=None):
    """mvp67: the prompt prompts/brain_v10.md, only with the context part on: the document read in the app's own
    sections, no `remember` tool, `edit_context` in place of `update_context`. mvp68: the default there; the one
    before it runs when it is asked for by name."""
    env = os.environ if environ is None else environ
    return env.get("MVP_BRAIN_PROMPT") != BEFORE10 and on("context", env)


def suggest(environ=None):
    """A-058 (accepted 16 Dec; off until measured): the chat may offer a task nobody asked for, as a draft the person opens and saves
    themselves (brain/suggest.py). Only by its own name; not measured. Where brain_v10 would run, the prompt is
    prompts/brain_v11.md, which is the only one that tells the model of the field (brainwire.prompt_version)."""
    env = os.environ if environ is None else environ
    return env.get("MVP_BRAIN_SUGGEST", "0") == "1"


def scope(environ=None):
    """mvp112 (the outside review of 15 Dec): an ask only for something from outside their history leaves the
    history alone. Only by its own name; not measured (eval_scope). Where brain_v10 would run, the prompt is
    prompts/brain_v12.md: brain_v10 plus that rule. With the offer of a task on (brain_v11) it has no effect."""
    env = os.environ if environ is None else environ
    return env.get("MVP_BRAIN_SCOPE", "0") == "1"
