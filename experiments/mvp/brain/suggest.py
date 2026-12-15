"""PROTOTYPE ONLY - a task the chat offers without being asked (A-058, Proposed; off unless MVP_BRAIN_SUGGEST=1).

The person states a goal ("I need to find inspiration for my final essay") and asks for nothing to be done. The
model may fill `suggest` on give_answer: which of their own words name the goal, and how often. Code does the rest:

  - `about` must be words of this message, as they wrote them. A title or a caption cannot start an offer.
  - Code writes the offer's label and the task's prompt, from fixed words around `about`. No sentence of the model's
    is kept or shown, so the check of a model's sentences for promises (brainwire) has nothing to read here.
  - Nothing is set up. The app shows the offer under the answer; "Set it up" opens the task editor with the draft,
    and saving it there is the person's yes (rule 6). This server writes nothing for an offer.
  - A task only reads their history (A-045 stage 1), so the words say "look through your history", never "send".
"""
import re
from datetime import date, datetime, timedelta

KINDS = ("remind", "repeat")
EVERY = ("once", "day", "week")
ABOUT_MOST = 120
DAYS_MOST = 366
HOUR = 9                                  # a draft runs at nine in the morning, their time; the editor changes it

SCHEMA = {"anyOf": [{"type": "null"}, {
    "type": "object", "additionalProperties": False,
    "properties": {"kind": {"type": "string", "enum": list(KINDS)},
                   "about": {"type": "string"},
                   "every": {"type": "string", "enum": list(EVERY)},
                   "on": {"anyOf": [{"type": "string"}, {"type": "null"}]},
                   "until": {"anyOf": [{"type": "string"}, {"type": "null"}]}},
    "required": ["kind", "about", "every", "on", "until"]}]}

_DATEISH = re.compile(
    r"\d|\b(?:tomorrow|tonight|today|weekend|next|this|coming|end of|by|due|until|till|deadline|"
    r"mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b", re.I)
_URL = re.compile(r"https?://|www\.", re.I)
# they asked for it themselves: that is a request (hand_back, a rule card), not something to offer
_ASKED = re.compile(r"\b(?:remind(?:er|ers)?|schedule|every (?:day|week|month|morning|evening|night)|daily|weekly|"
                    r"send me|email me|notify me|set (?:up|me) a)\b", re.I)


def _plain(text):
    return " ".join(str(text or "").replace("’", "'").split())


def _day(text, today):
    """A date the model gave, if it is a day after today and within a year."""
    try:
        d = date.fromisoformat(str(text)[:10])
    except (TypeError, ValueError):
        return None
    return d if today < d <= today + timedelta(days=DAYS_MOST) else None


def _said(d):
    return f"{d.day} {d.strftime('%B')}"


def _at(day, tz):
    """Nine in the morning of `day` in the person's own zone, as the task editor's `once` wants it (with its
    offset: a time with none is refused)."""
    try:
        from zoneinfo import ZoneInfo
        zone = ZoneInfo(tz or "UTC")
    except Exception:  # noqa: BLE001 - an unknown zone: UTC
        from datetime import timezone
        zone = timezone.utc
    return datetime(day.year, day.month, day.day, HOUR, tzinfo=zone).isoformat()


def offer_of(raw, message, today, tz="UTC"):
    """The model's `suggest` -> (the offer the app is sent, None) or (None, why it was dropped). `today`: the
    person's own date, `tz` their zone. The reasons are code's own names, never a word of the message."""
    if raw is None:
        return None, None
    if not isinstance(raw, dict) or raw.get("kind") not in KINDS or raw.get("every") not in EVERY:
        return None, "shape"
    said, about = _plain(message), _plain(raw.get("about")).strip(" .,;:!?\"'")
    if _ASKED.search(said):
        return None, "asked"
    if not (2 <= len(about.split()) and 8 <= len(about) <= ABOUT_MOST) or _URL.search(about):
        return None, "about"
    at = said.casefold().find(about.casefold())
    if at < 0:
        return None, "not_theirs"
    about = said[at:at + len(about)]                         # as they wrote it, capitals and all
    dated = bool(_DATEISH.search(said))
    on = _day(raw.get("on"), today) if dated else None
    until = _day(raw.get("until"), today) if dated else None
    every = raw["every"]
    if raw["kind"] == "remind" or every == "once":
        if on is None:
            return None, "no_day"                            # a reminder with no day of theirs is a guess
        label = f"Want a reminder in the app on {_said(on)} about “{about}”?"
        text = f"Remind me about this: {about}. Then show what in my history could help with it."
        when = {"type": "once", "at": _at(on, tz)}
        kind, until = "remind", None
    else:
        each = "day" if every == "day" else "week"
        end = f" until {_said(until)}" if until else ""
        label = f"Want a look through your history each {each}{end} for “{about}”?"
        text = (f"Look through my history for things that help with this: {about}. Pick up to five and say in a "
                "line why each fits. Leave out what an earlier run already picked where you can.")
        cron = f"0 {HOUR} * * *" if every == "day" else f"0 {HOUR} * * {(today.weekday() + 1) % 7}"
        when = {"type": "schedule", "cron": cron}
        kind = "repeat"
    draft = {"kind": "task", "title": about[:1].upper() + about[1:60], "text": text, "when": when}
    if until:
        draft["until"] = until.isoformat()
    return {"kind": kind, "label": label, "about": about, "draft": draft}, None
