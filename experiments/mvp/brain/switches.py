"""The switches of the chat core's second slice (DESIGN 36). Each part has its own, default off; MVP_BRAIN_NEXT=1 turns
on every part that is not set by its own name.

  search    MVP_BRAIN_SEARCH    the search of their own items, through today's engine (searchback.py)
  sources   MVP_BRAIN_SOURCES   every cited item goes out as a source, and the sources as data for a screen (sources.py)
  thread    MVP_BRAIN_THREAD    their own last messages and the items last shown go on the screen the model reads
  notes     MVP_BRAIN_NOTES     the personal context document (notes.py)
  steps     MVP_BRAIN_STEPS     code's step lines, sent to a channel that can draw them
  prompt    MVP_BRAIN_PROMPT5   the prompt written for the parts above (prompts/brain_v5.md), not yet measured
"""
import os

PARTS = ("search", "sources", "thread", "notes", "steps", "prompt")
ENV = {"prompt": "MVP_BRAIN_PROMPT5"}


def on(part, environ=None):
    env = os.environ if environ is None else environ
    own = env.get(ENV.get(part, "MVP_BRAIN_" + part.upper()))
    if own is not None:
        return own == "1"
    return env.get("MVP_BRAIN_NEXT", "0") == "1"
