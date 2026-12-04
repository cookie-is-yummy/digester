"""PROTOTYPE ONLY - turn checked picks into what the person reads (render v2, DESIGN.md section 3).

The shape: a first line; one recommended pick with its reason in a sentence and where it came from in plain words;
its link as a part of its own (a channel that shows link previews sends it as its own message); its details; then
"Alternatively, try these:" with one line each, and for an ask "Or here's a wider selection:". When nothing is a clear
fit, the closest is shown as the closest. Every count and the "top N" line are computed here, from the checked lines.
No "Why:" label.

A reply is a list of parts: {"type": "text", "text"} and {"type": "link", "url", "title", "platform", "video_id"}.
`Reply` joins with plain strings (`head + reply + tail`), so callers that add a line keep working.
"""
import re
from datetime import datetime

from . import lang as L

LABEL = {"ingredients": "Ingredients", "steps": "Steps", "key_points": "Key points"}
KIND_PLURAL = {"ingredients": "The ingredients", "steps": "The steps", "key_points": "The key points"}
# a clause that can follow "because": it starts with a subject (finding 8); anything else follows a colon
SUBJECT = re.compile(r"^(?:it|it's|it’s|its|you|you'll|you're|you’re|your|the|this|these|there|they|all|both|each|"
                     r"every|he|she|we)\b", re.I)   # not "one": "one pot and 15 minutes" is not a clause
_ENDED = re.compile(r"[.!?…][\"'”’)\]]*$")
HOW = {"save": "saved", "collection": "put in a collection", "share_self": "sent to yourself",
       "playlist": "added to a playlist", "like": "liked", "watch": "watched", "view": "viewed"}
HOW_ORDER = ["share_self", "save", "collection", "playlist", "like", "watch", "view"]
IN_VIDEO = {"ingredients": "The recipe is in the video, not written in the post.",
            "steps": "The steps are in the video, not written in the post.",
            "key_points": "The tips are in the video, not written in the post."}


class Reply:
    """A message made of parts. str(reply) and reply.text() join them for channels without link previews."""

    def __init__(self, parts=None):
        self.parts = [dict(p) for p in (parts or []) if p.get("type") == "link" or (p.get("text") or "").strip()]

    @staticmethod
    def of(x):
        return x if isinstance(x, Reply) else Reply([{"type": "text", "text": str(x)}])

    def __add__(self, other):
        if isinstance(other, Reply):
            return Reply(self.parts + other.parts)
        other = str(other)
        if not other:
            return Reply(self.parts)
        parts = [dict(p) for p in self.parts]
        if parts and parts[-1]["type"] == "text":
            parts[-1]["text"] += other
        else:
            parts.append({"type": "text", "text": other})
        return Reply(parts)

    def __radd__(self, other):
        other = str(other)
        if not other:
            return Reply(self.parts)
        parts = [dict(p) for p in self.parts]
        if parts and parts[0]["type"] == "text":
            parts[0]["text"] = other + parts[0]["text"]
        else:
            parts.insert(0, {"type": "text", "text": other})
        return Reply(parts)

    def split(self):
        """The parts as separate messages: text parts trimmed, empty ones left out, each link as its bare URL."""
        out = []
        for p in self.parts:
            if p["type"] == "link":
                out.append(p)
            elif p["text"].strip():
                out.append({"type": "text", "text": p["text"].strip(), **({"card_alt": True} if p.get("card_alt")
                                                                           else {})})
        return out

    def text(self):
        return "\n".join(p["url"] if p["type"] == "link" else p["text"] for p in self.split())

    def links(self):
        return [p for p in self.parts if p["type"] == "link"]

    def __str__(self):
        return self.text()

    def __contains__(self, s):
        return s in self.text()

    def __eq__(self, other):
        return self.text() == (other.text() if isinstance(other, Reply) else other)

    def __hash__(self):
        return hash(self.text())

    def strip(self):
        return self.text().strip()


def joined(x):
    return x.text() if isinstance(x, Reply) else str(x)


# ---------- words ----------
def when_kept(it, now=None, lang=None):
    """'which you sent to yourself in July', 'which you saved in March 2025': the strongest way they kept it."""
    t = L.table(lang)
    kind = next((k for k in HOW_ORDER if k in it.kinds), None)
    if not kind:
        return ""
    day = it.dates.get(kind) or it.kept_on()
    try:
        d = datetime.fromisoformat(str(day)[:10])
    except (TypeError, ValueError):
        return t["kept_plain"].format(how=t["how"][kind])
    this_year = (now or datetime.now()).year == d.year
    return t["kept"].format(how=t["how"][kind], when=L.month(d, lang, not this_year))


def by(it, lang=None, title=None):
    """' by @creator'. Round 9, slice U2 (point 6): '' when the title already ends with the creator (the neutral
    title "A post from @x"), so the creator is said once, never "A post from @x by @x"."""
    if not it.creator or names_creator(title, it.creator):
        return ""
    return L.table(lang)["by"].format(creator=it.creator)


def names_creator(title, creator):
    return bool(title and creator) and bool(re.search(r"(?:^|\s)(?:from|by|de)\s+" + re.escape(creator) + r"$",
                                                      title.strip(), re.I))


def link_part(it, title):
    return {"type": "link", "url": it.url, "title": title, "platform": it.platform,
            "video_id": getattr(it, "video_id", None)}


def in_video(pick, extract):
    """The kind to say "is in the video" about, or None. Said only for Instagram, only when the details step read the
    post and found none of it, and never when the post's text looks like it holds a list (then the step missed it, and
    saying "not written in the post" would be wrong)."""
    it, facts = pick["item"], pick.get("facts") or {}
    if not extract or it.platform != "instagram":
        return None
    asked = [k for k in ("ingredients", "steps", "key_points") if k in extract]
    if not asked or any(facts.get(k) for k in facts) or not all(k in facts for k in asked + [k for k in ("items",)
                                                                                           if k in extract]):
        return None
    from .extract import list_like
    if list_like(getattr(it, "raw_caption", "") or it.caption):
        return None
    return asked[0]


def end_sentence(s):
    """A full stop unless the sentence already ends with one (also before a closing quote: finding 9)."""
    s = s.rstrip()
    return s if _ENDED.search(s) else s + "."


def untitled(line, title):
    """First full live self-test (c16): a key point that starts with the pick's own title ("Accessible component
    libraries: React Aria and Radix." under that title) is shown without it; any other line as it is."""
    t = " ".join((title or "").split()).rstrip(" .:")
    if not t or not line:
        return line
    m = re.match(re.escape(t) + r"\s*(?::|\s[-–—])\s*(?P<rest>\S.*)$", line.strip(), re.I)
    return m.group("rest") if m else line


def kind_lines(kind, lines, label=True, lang=None, pick=None):
    out = [f"{L.table(lang)['label'][kind]} ({len(lines)}):"] if label else []
    if kind == "steps":
        out.extend(f"{i}. {line}" for i, line in enumerate(lines, 1))
    elif kind == "key_points" and pick:
        out.extend(f"• {stale_suffix(pick, untitled(line, pick.get('title')), lang)}" for line in lines)
    else:
        out.extend(f"• {line}" for line in lines)
    return out


def details_lines(pick, extract, asked=None, lang=None):
    """The checked lines under their labels, counted here; for Instagram with nothing written, one plain line; for
    YouTube with nothing written, nothing (the video may well show it). Ingredients only for a food request, and a
    line is never shown under two labels (finding 12). A kind the person asked for that the post does not write out
    while another kind is: one honest line (finding 16)."""
    t = L.table(lang)
    out = []
    facts = pick.get("facts") or {}
    food = "ingredients" in (extract or [])
    shown, seen = False, set()
    from .brain import switches as SW
    for kind in [k for k in ("ingredients", "steps", "key_points") if k in facts or k in (extract or [])]:
        if kind == "ingredients" and not food:
            continue
        if kind == "key_points" and SW.smart():   # mvp41: caption sentences passed off as "key points": not shown
            continue
        lines = [x for x in facts.get(kind) or [] if x not in seen]
        seen.update(lines)
        if not lines:
            continue
        shown = True
        out.extend(kind_lines(kind, lines, lang=lang, pick=pick))
    if not shown and pick.get("lines"):   # lines found before (a follow-up), kind unknown
        out.append(f"{t['label']['details']} ({len(pick['lines'])}):")
        out.extend(f"• {line}" for line in pick["lines"])
        shown = True
    kind = None if shown else in_video(pick, extract)
    if kind and list(extract or []) == ["items", "key_points"]:
        # round 7: the default details for a request that asks for things: the plain line only then (a request that
        # asks for nothing in particular keeps the answer it had)
        kind = "items" if pick.get("things") else None
    if kind:
        out.append(t["in_video"][kind])
    elif shown and pick["item"].platform == "instagram":
        for k in asked or []:
            if k in facts and not facts.get(k) and (k != "ingredients" or food):
                out.append(t["not_written"][k])
    return out


def stale_suffix(pick, line, lang=None):
    """Round 7, finding 91: a line that speaks of now ("applications are open") from a post older than 60 days gets
    the post's month after it, so it never reads as true today."""
    from .dates import STALE_DAYS, days_old, month_year, STALE
    today = pick.get("today")
    if not today or not pick.get("age_from") or L.code(lang):
        return line
    n = days_old(pick["age_from"], today)
    if n is None or n <= STALE_DAYS or not STALE.search(line or ""):
        return line
    return f"{line.rstrip()} (as of {month_year(pick['age_from'])})"


def alt_note(pick, extract, lang=None):
    """The one line after an alternative: what is written out (counted from checked lines), else its reason. Round 7:
    with the default details (items, then key points) an alternative says what is in it, its first key point."""
    t = L.table(lang)
    facts = pick.get("facts") or {}
    ing, steps, keys = facts.get("ingredients") or [], facts.get("steps") or [], facts.get("key_points") or []
    if keys and list(extract or []) == ["items", "key_points"]:
        return stale_suffix(pick, untitled(keys[0], pick.get("title")), lang)
    if ing and "ingredients" in (extract or []):
        amounts = sum(any(ch.isdigit() for ch in line) for line in ing) * 2 >= len(ing)
        return (t["alt_ing_steps"] if steps else t["alt_ing"]) + (t["amounts"] if amounts else "")
    if steps:
        return t["alt_steps"]
    if keys:
        return t["alt_keys"]
    shown_in = in_video(pick, extract)
    if shown_in == "ingredients":
        return t["alt_video"]
    if shown_in == "steps":   # a tutorial or a workout: its steps, never "the recipe"
        return t["alt_video_steps"]
    return pick["because"] if pick.get("because_backed") and pick.get("because") else ""


def code_reason(pick, extract, lang=None):
    """Fix pass 5, finding 84 (5): a reason code can stand behind, from what it read in the pick's own text and shows
    under it ("the ingredients are written out, with amounts"); '' when no details are shown."""
    p = dict(pick, because=None, because_backed=False)
    note = alt_note(p, extract, lang)
    t = L.table(lang)
    return note if note and note not in (t["alt_video"], t["alt_video_steps"]) else ""


def pick_sentence(lead, p, now=None, lang=None, colon=False):
    """'I recommend One Pot Pasta by @chef (9 minutes), which you saved in March, because it takes 15 minutes.' The
    reason only when it is backed (finding 10); after "because" only a full clause, else after a colon (finding 8)."""
    t = L.table(lang)
    it = p["item"]
    kept = when_kept(it, now, lang)
    length = L.length(p.get("length_text"), lang)
    title = p["title"]
    from .compose import NEUTRAL_TITLES
    if title.startswith(NEUTRAL_TITLES):   # first full live self-test (c08): "The only match I found is a reel from @x"
        title = title[:1].lower() + title[1:]
    s = f"{lead} {title}{by(it, lang, p['title'])}" + (f" ({length})" if length else "")
    if kept:
        s += f", {kept}"
    b = p["because"] if p.get("because_backed") and p.get("because") else None
    fit = p.get("fit") if not colon else None   # finding 54: the person's kit or level, backed by the pick's text
    if fit:
        b = f"{b}, and {fit}" if b else fit
    if b:
        subject = SUBJECT.match(b) or L.code(lang) is not None   # the subject words are English ones
        if colon:   # a follow-up names a pick already shown: "It's X, which you saved in May: it has no cream."
            subject = False
        s += ((f", {t['because']} " if kept else f" {t['because']} ") + b) if subject else (": " + b)
    return end_sentence(s)


def criterion_phrase(cr, lang=None, no=False):
    """A must-have as it reads in a sentence about the picks (finding 11)."""
    t = L.table(lang)
    low = cr.lower()
    if re.search(r"\b(dish|eat|meal|recipe)\b", low) and re.search(r"finish|end|whole|full|complete", low):
        return t["ph_recipe"]
    if re.search(r"\b(routine|workout)\b", low) and re.search(r"finish|end|whole|full|complete", low):
        return t["ph_routine"]
    if re.search(r"start to finish|finished|ends? with|whole project|complete project", low):
        return t["ph_project"]
    m = re.match(r"suits (?:an? )?(beginner|kids|intermediate level|advanced level)$", low)
    if m and not L.code(lang):   # finding 58: the level must-have, in a sentence
        return {"beginner": "is made for a beginner", "kids": "is made for kids",
                "intermediate level": "is made for an intermediate level",
                "advanced level": "is made for an advanced level"}[m.group(1)]
    m = re.match(r"under (\d+) minutes$", low)
    if m:
        return t["ph_under"].format(n=m.group(1))
    return t["ph_fits_no" if no else "ph_fits"].format(cr=cr)


INTRO_GOAL_WORDS = 6   # round 7, rule 7: a longer goal is never echoed in the opening line code builds


def intro_line(result, spec, lang=None):
    """The opening line: the composer's, when it passed the checks, else one built here (finding 37). A changed
    request's line is built by code from the merged request (round 7, finding 92). A goal longer than a few words is
    not echoed back (round 7): "Here's what I found in your saves."."""
    t = L.table(lang)
    if result.get("intro_code"):
        return end_sentence(result["intro_code"])
    if result.get("intro"):
        return end_sentence(result["intro"])
    goal = (spec.content.goal or "").strip()
    if len(goal.split()) > INTRO_GOAL_WORDS:
        return t["intro_plain"]
    if re.match(r"^(a|an|some)\s", goal, re.I):
        return t["intro_a"].format(goal=goal)
    return t["intro_plain"] if not goal else t["intro_for"].format(goal=goal)


def date_words(p, result, lang=None):
    """Round 7, finding 91: the few words about a pick's date for a time-sensitive request ("its deadline, 14
    February 2025, has passed"), worked out by code; '' otherwise (and in a language without these phrases)."""
    if not result.get("ts") or L.code(lang) or not result.get("today"):
        return ""
    from .dates import date_note
    return date_note(p.get("date_state"), result["today"])


def date_sentence(p, result, lang=None):
    w = date_words(p, result, lang)
    if not w:
        return ""
    if w.startswith("its "):
        return end_sentence("I" + w[1:])
    if w.startswith("from "):
        return end_sentence("It's " + w)
    return end_sentence(w[0].upper() + w[1:])


def _item_line(x, lang=None):
    """'3. Name: what the post says about it (deadline 1 December (in 17 days)).'"""
    s = f"{x['n']}. {x['name']}"
    about = x.get("about") or ""
    if about and x.get("stale_from") and not L.code(lang):
        about = f"{about.rstrip()} (as of {x['stale_from']})"
    if about:
        s += f": {about}"
    # checker: inside the item's own brackets, "deadline 1 December, in 19 days" (never brackets in brackets)
    when = re.sub(r" \(((?:in |about )[^()]+|today|tomorrow)\)$", r", \1", x.get("note") or "")
    if not when and x.get("when") and not (about and x["when"] in about):
        when = x["when"]
    if when:
        s += f" ({when})"
    if x.get("also_in"):   # round 9, slice U2 (point 4): a thing another shown post names too, shown once
        s += L.table(lang)["also_in"].format(title=x["also_in"])
    return s


def renew_note(x, today):
    """Checker, round 8: a thing kept with an answer and sent again later says how far its date is from the day of
    the send, never from the day of the answer ("deadline 30 November, in 3 days", not "in 16 days"). Only a note
    code made from a date ("deadline ..." / "date ..." / "its deadline, ..., has passed") is made again."""
    from datetime import date as _date
    from . import dates as D
    note = x.get("note") or ""
    if not note or not x.get("date") or not re.match(r"(?:deadline|date|its deadline|its date)\b", note):
        return x
    try:
        day = _date.fromisoformat(str(x["date"])[:10])
    except ValueError:
        return x
    deadline = note.startswith(("deadline", "its deadline"))
    x = dict(x, state="open" if day >= today else "passed")
    x["note"] = D.date_note({"state": x["state"], "date": day, "deadline": deadline}, today)
    if x.get("n"):
        x["shown"] = _item_line(x)[len(f"{x['n']}. "):]
    return x


def source_head(p, now=None, lang=None):
    """'From "Best design systems" by @creator (posted May 2024, saved July 2023):'."""
    t = L.table(lang)
    it = p["item"]
    when = []
    if p.get("posted"):
        try:
            d = datetime.fromisoformat(str(p["posted"])[:10])
            when.append(t["posted"].format(when=L.month(d, lang, True)))
        except ValueError:
            pass
    kind = next((k for k in HOW_ORDER if k in it.kinds), None)
    day = (it.dates.get(kind) if kind else None) or it.kept_on()
    if kind and day:
        try:
            d = datetime.fromisoformat(str(day)[:10])
            when.append(t["kept_head"].format(how=t["how"][kind], when=L.month(d, lang, True)))
        except ValueError:
            pass
    return t["items_from"].format(title=p["title"], by=by(it, lang, p["title"])) + \
        (f" ({', '.join(when)})" if when else "") + ":"


FOUND_NOUN_WORDS = 4   # round 8, finding 94: the goal's noun phrase in "I found 9 UI/UX libraries named in ..."
# live fix pass, round 8 (finding 98): run-together spellings of a few common words, as they read in a sentence
SPELLINGS = [(re.compile(r"(?<![\w/])ui\s*[/\-&+]?\s*ux(?![\w/])", re.I), "UI/UX"),
             (re.compile(r"(?<![\w/])ux\s*[/\-&+]?\s*ui(?![\w/])", re.I), "UX/UI")]


def spelled(text):
    """'uiux libraries', 'ui ux libraries', 'UI-UX libraries': 'UI/UX libraries'. Nothing else is changed."""
    for rx, word in SPELLINGS:
        text = rx.sub(word, text or "")
    return text


def one_of(noun):
    """The singular of the noun phrase's last word, for a count of 1 ('UI/UX libraries': 'UI/UX library'). Check of
    slice U: each kind in 'places or cafes' ('place or cafe', never 'places or cafe')."""
    from .extract import THINGS
    parts = re.split(r"(\s+(?:or|and|&)\s+)", noun or "", flags=re.I)
    if len(parts) > 1:   # a part before the last one changes only when it ends in a kind word ("rice and beans")
        return "".join(p if i % 2 else _one_word_of(p) if i == len(parts) - 1 or
                       THINGS.fullmatch(p.rpartition(" ")[2]) else p for i, p in enumerate(parts))
    return _one_word_of(noun or "")


def _one_word_of(noun):
    head, _, last = (noun or "").rpartition(" ")
    if re.search(r"[^aeiou]ies$", last, re.I):
        last = last[:-3] + "y"
    elif re.search(r"(?:ss|sh|ch|x)es$", last, re.I):
        last = last[:-2]
    elif re.search(r"[^s]s$", last, re.I):
        last = last[:-1]
    return f"{head} {last}".strip()


def found_noun(goal, grammar=True):
    """The goal's noun phrase up to its kind of thing, when it is short ("UI/UX libraries for my next project": "UI/UX
    libraries"; "opportunities to pursue soon": "opportunities"); None otherwise (then "things"). Round 9, slice U2
    (point 5): a kind the word list does not hold is read from the goal's grammar ("games to play with friends":
    "games"; extract.grammar_kind), unless `grammar` is False."""
    from .extract import THINGS, grammar_kind
    # checker, round 8: every leading word that only grades or counts ("the best tools", "any other ui libraries")
    g = re.sub(r"^\s*(?:(?:some|a few|any|the|good|great|other|more|best|top|cool|useful|nice|\d+)\s+)+", "",
               (goal or "").strip(), flags=re.I)
    g = spelled(g)
    ends = [m for m in THINGS.finditer(g) if m.group(0).lower().endswith("s") and " " not in m.group(0)]
    if not ends:
        kind = grammar_kind(g) if grammar else None
        return spelled(kind) if kind and len(kind.split()) <= FOUND_NOUN_WORDS else None
    phrase = g[:ends[-1].end()].strip()
    if len(phrase.split()) > FOUND_NOUN_WORDS or re.search(r"[^\w\s/&'-]", phrase):
        return None
    return phrase


def items_intro(result, spec, lang=None):
    """Round 8, finding 94: 'I found 9 UI/UX libraries named in 3 of your saves.', counted by code; a changed
    request keeps its own line (round 7)."""
    from .answers import is_clear_source
    t = L.table(lang)
    srcs = result["items_answer"]
    clear = [s for s in srcs if is_clear_source(s[0])]
    if not clear:   # live fix pass, round 8 (finding 98): nothing clear: the closest wording, never "I found N ..."
        # (checker: a request for deadlines with no date ahead in what is shown says that, as the picks answer does)
        head = t["no_deadline"] if no_deadline_shown(result) else no_clear_line(result, spec, lang)
        return head + "\n" + t["items_closest_head"]
    if result.get("intro_code"):
        return end_sentence(result["intro_code"])
    n, k = sum(len(its) for _, its, _ in clear), len(clear)
    noun = (kind_noun(result, spec) if not L.code(lang) else None) or t["items_things"]
    if n == 1:
        noun = one_of(noun)
    m = len(srcs) - len(clear)
    if not m:
        return t["items_found_one" if k == 1 else "items_found"].format(n=n, noun=noun, k=k)
    # live fix pass, round 8 (finding 98): only the clear posts' things are counted as the kind asked for
    head = t["items_found_c_one" if k == 1 else "items_found_c"].format(n=n, noun=noun, k=k)
    return head + (t["and_close_one"] if m == 1 else t["and_close"].format(m=m))


def kind_noun(result, spec):
    """The kind counted in "I found 2 websites ..." and named in 'Nothing I found is a clear fit for "websites".'.
    Check of round 9, slice U2: the goal's own word-list phrase first (as before), then the kind the posts were read
    and judged against (result["kind"], extract.kind_phrase), and only then the goal's grammar: "what websites have
    free textures for my renders" said "I found 2 free textures" while its things were judged as websites, and a goal
    of only "anime shows" said "I found 4 things"."""
    goal = " ".join((spec.content.goal or "").split())
    kind = " ".join(str(result.get("kind") or "").split())
    return found_noun(goal, grammar=False) or (kind if kind and len(kind.split()) <= FOUND_NOUN_WORDS else None) or \
        found_noun(goal)


def no_deadline_shown(result):
    """Checker of the live fix pass, round 8 (finding 100): a request for deadlines (Executor._deadline_fit) whose
    items answer shows no thing and no post with a date ahead that code reads."""
    if not result.get("deadline_none"):
        return False
    srcs = result.get("items_answer") or []
    return not any(x.get("state") == "open" for _, its, _ in srcs for x in its) and \
        not any((p.get("date_state") or {}).get("state") == "open" for p, _, _ in srcs)


def no_clear_line(result, spec, lang=None):
    """'Nothing I found is a clear fit for "UI/UX libraries".' Live fix pass, round 8 (finding 101): a changed request
    says the merged request, built by code ('... for basic blender tutorials, leaving out anything about donut.')."""
    t = L.table(lang)
    if result.get("change_what") and not L.code(lang):
        return f"Nothing I found is a clear fit for {result['change_what']}."
    goal = " ".join((spec.content.goal or "").split())
    what = (kind_noun(result, spec) if not L.code(lang) else None) or (
        goal if goal and len(goal.split()) <= INTRO_GOAL_WORDS else None)
    return t["no_clear"].format(goal=what) if what else t["no_clear_any"]


def negated(phrase):
    """'is under 10 minutes long': "isn't under 10 minutes long"; 'walks you through ...': "doesn't walk you through
    ..."; 'clearly fits "x"': "doesn't fit "x"". English only."""
    p = re.sub(r"^clearly\s+", "", phrase or "")
    if p.startswith("is "):
        return "isn't " + p[3:]
    first, _, rest = p.partition(" ")
    if first.endswith("s") and len(first) > 2:
        return f"doesn't {first[:-1]} {rest}".strip()
    return "doesn't meet this: " + p


def close_note(p, spec, lang=None):
    """Live fix pass, round 8 (finding 98): what a close source misses, from the composer's answers to the request's
    must-haves (the first one it did not answer "yes"); '' when it gave none (a post read only for its list)."""
    t = L.table(lang)
    for cr, ans in zip(spec.content.criteria, p.get("criteria") or []):
        if ans == "yes":
            continue
        phrase = criterion_phrase(cr, lang)
        if ans == "no":
            return t["close_no"].format(phrase=phrase if L.code(lang) else negated(phrase))
        return t["close_unknown"].format(phrase=phrase)
    return ""


def items_message(result, spec, footer=None, now=None, lang=None):
    """Round 7, finding 90: the answer is the things the posts name, each under the post it came from, with that
    post's link alone after its list. Up to 3 posts, up to 6 things each ("and 2 more in the post"). Picks with no
    named things follow in one line each. Round 8 (findings 93 and 94): the opening line says what was found, with
    counts; the next posts with things are named under "More in your saves:"; a pick whose title promises a list its
    text does not hold says the names are in its slides."""
    from .answers import is_clear_source
    t = L.table(lang)
    srcs = result["items_answer"]
    any_clear = any(is_clear_source(p) for p, _, _ in srcs)
    parts, text = [], ([] if result.get("no_intro") else [items_intro(result, spec, lang)])
    if result.get("no_intro") and not any_clear:   # a part of a message: its label, then what comes closest
        if no_deadline_shown(result):   # (checker: a deadlines part says it has no date ahead, as for picks)
            text.append(t["no_deadline"])
        text.append(t["items_closest_head"])
    if result.get("level_note"):
        text.append(result["level_note"])
    used = set()
    text = source_blocks(srcs, spec, parts, text, used, now, lang, label=t["items_close_head"] if any_clear else None,
                         result=result)
    rest = [p for p in result["picks"] if id(p) not in used]
    if rest:
        text.append("")
        text.append(t["items_also"])
        for p in rest:
            if p.get("things") and promises_slides(p):
                # (checker of the live fix pass: a reel or a video has no slides; its names are in the video)
                where = t["in_its_video" if is_video(p["item"]) else "in_slides"]
                text.append(f"• {p['title']}{by(p['item'], lang, p['title'])}: {where}" +
                            (f" {p['item'].url}" if p["item"].url else ""))
                continue
            note = alt_note(p, result.get("extract"), lang)
            dn = date_words(p, result, lang)
            if dn:
                note = f"{note.rstrip(' .')}; {dn}" if note else dn
            text.append(f"• {p['title']}{by(p['item'], lang, p['title'])}" + (f": {end_sentence(note)}" if note else "") +
                        (f" {p['item'].url}" if p["item"].url else ""))
    if footer:
        text.append("")
        text.append(footer)
    if text:
        parts.append({"type": "text", "text": "\n".join(text).strip("\n")})
    return Reply(parts)


def source_blocks(srcs, spec, parts, text, used, now=None, lang=None, label=None, more=None, result=None):
    """The sources of an items answer, each as its head, its numbered things and its link alone, then the "More in
    your saves:" lines (result["items_more"]); `label` comes before the first source that is not clear (round 8,
    finding 98: things from a close post are never presented as the kind asked for), or before all of them when no
    source is clear (round 9, slice U). Adds to `parts` and `used` (ids); returns the text not yet flushed."""
    from .answers import is_clear_source
    t = L.table(lang)
    labelled = False
    for p, its, n_more in srcs:
        used.add(id(p))
        text.append("")
        if label and not is_clear_source(p) and not labelled:
            text.append(label)
            labelled = True
        text.append(source_head(p, now, lang))
        text.extend(_item_line(x, lang) for x in its)
        if n_more:
            text.append(t["and_more"].format(n=n_more))
        note = close_note(p, spec, lang) if not is_clear_source(p) else ""
        if note:
            text.append(note)
        parts.append({"type": "text", "text": "\n".join(text).strip("\n")})
        text = []
        if p["item"].url:
            parts.append(link_part(p["item"], p["title"]))
    if more is None:
        more = (result or {}).get("items_more") or []
    if more:
        text.append("")
        text.append(t["items_more"])
        for p, n in more:
            used.add(id(p))
            line = t["items_more_line_one" if n == 1 else "items_more_line"].format(title=p["title"],
                                                                                    by=by(p["item"], lang, p["title"]),
                                                                                    n=n)
            text.append(f"• {line}" + (f" {p['item'].url}" if p["item"].url else ""))
    return text


def names_elsewhere(p, lang=None):
    """Round 9, slice U: 'The names are in its slides, not its text.' (its video, for a reel or a video) for a clear
    pick the details step read for things and that shows none, when its title or first line promises a list
    (promises_slides, as the "Also in your saves" line says it); '' otherwise: nothing is claimed about a post that
    promises no list."""
    if not promises_slides(p) or (p.get("facts") or {}).get("items"):
        return ""
    return L.table(lang)["names_in_video" if is_video(p["item"]) else "names_in_slides"]


def is_video(it):
    """A reel, an Instagram TV link or a YouTube video: it has no slides."""
    return getattr(it, "platform", None) == "youtube" or bool(re.search(r"instagram\.com/(?:reels?|tv)/",
                                                                        getattr(it, "url", "") or ""))


def promises_slides(p):
    """Round 8, finding 93 (rule 5): the post's title or first line promises a list ("4 free programs for students",
    "best design systems") and the details step read it and no named thing of it is shown."""
    from .extract import promises_list
    facts = p.get("facts") or {}
    return "items" in facts and not p.get("shown_items") and \
        promises_list(p.get("title") or "", getattr(p["item"], "first_line", "") or "")


def picks_message(result, spec, footer=None, now=None, extract=None, lang=None, follow_up=False):
    """The answer. `lang`: the person's language when the phrase table holds it (lang.py); else English.
    follow_up: an answer to a question about picks already shown ("is the second one vegetarian?"): never "I
    recommend", and no opening line built from the question; the composer's own line when it passed the checks."""
    t = L.table(lang)
    lang = lang if L.supported(lang) else None
    if result.get("items_answer") and not follow_up:
        return items_message(result, spec, footer=footer, now=now, lang=lang)
    c = spec.content
    extract = list(c.extract if extract is None else extract)
    picks, wider = result["picks"], result.get("wider") or []
    parts = []
    text = []

    def flush():
        if text:
            parts.append({"type": "text", "text": "\n".join(text).strip("\n")})
            text.clear()

    first = picks[0]
    it = first["item"]
    unknown = list(result.get("unknown_criteria") or [])
    if result.get("closest"):
        missing = result.get("missing") or []
        if result.get("deadline_none"):   # live fix pass, round 8 (finding 100)
            text.append(t["no_deadline"])
            text.append("")
            text.append(pick_sentence(t["closest"], first, now, lang))
            if first.get("mentions_deadline") and (first.get("date_state") or {}).get("state") != "passed":
                text.append(t["no_date"])
        elif missing:
            cr, ans = missing[0] if isinstance(missing[0], (list, tuple)) else (missing[0], "unknown")
            if cr in unknown:   # said once, here
                unknown.remove(cr)
            if result.get("change_what"):   # live fix pass, round 8 (finding 101): the merged request first
                text.append(no_clear_line(result, spec, lang))
                text.append("")
            phrase = criterion_phrase(cr, lang, no=(ans == "no"))
            lead = t["lead_no" if ans == "no" else "lead_unknown"].format(phrase=phrase)
            text.append(pick_sentence(lead, first, now, lang))
        else:
            # live fix pass, round 8 (finding 101): a changed request says the merged request, built by code
            text.append(no_clear_line(result, spec, lang) if result.get("change_what") else
                        t["no_clear"].format(goal=c.goal))
            text.append("")
            text.append(pick_sentence(t["closest"], first, now, lang))
    elif follow_up:
        if result.get("intro"):
            text.append(end_sentence(result["intro"]))
            text.append("")
        text.append(pick_sentence(t["its"], first, now, lang, colon=True))
    else:
        if not result.get("no_intro"):   # round 8, finding 95: a part of a message has its own label instead
            # first full live self-test (c07b, c08): when every fit's caption may not match its video, the opening
            # never says "I found a pasta recipe" either (the composer's line claims what the doubt line doubts)
            text.append(L.table(lang)["intro_plain"] if result.get("only_marked") else intro_line(result, spec, lang))
            text.append("")
        # round 10, slice S: when every fit's caption may not match its video, never "I recommend"
        lead = t["recommend"]
        if result.get("only_marked"):   # one pick shown: "the only match"; more (all marked too): "the best match"
            lead = t["only_match"] if len(picks) + len(wider) == 1 else t["cm_best"]
        text.append(pick_sentence(lead, first, now, lang))
    # ---------- round 10, slice S (C3): right after the pick sentence, the doubt line (strong) or the caption line
    # (weak, on a how-to request); code words only, never the caption's ----------
    if not follow_up:
        from .captionmark import lead_lines
        text.extend(lead_lines(result, lang))
    # ---------- end round 10, slice S ----------
    if result.get("level_note"):   # slice 6: once per topic while the level is a guess
        text.append(result["level_note"])
    lead_date = date_sentence(first, result, lang)
    if lead_date:   # round 7, finding 91: "Its deadline, 14 February 2025, has passed."
        text.append(lead_date)
    if first.get("same_creator"):   # round 8, finding 96
        text.append(t["same_creator_lead"])
    after = result.get("items_after") if not follow_up else None
    # round 9, slice U: clear picks whose text names nothing lead; the sources of the things come after them, alone
    skip = ({id(p) for p, _, _ in after} | {id(p) for p, _ in result.get("items_more") or []}) if after else set()
    names = names_elsewhere(first, lang) if after else ""
    if names:
        text.append(names)
    flush()
    if it.url:
        parts.append(link_part(it, first["title"]))
    lines = details_lines(first, extract, asked=c.extract, lang=lang)
    if names:   # said once: never also "The details are in the post's slides or video"
        lines = [x for x in lines if x != t["in_video"]["items"]]
    if lines and first.get("cm") == "strong" and not follow_up:   # round 10, slice S: a pasted recipe is still one
        lines = [t["cm_from_caption"]] + lines
    text.extend(lines)
    picks = [picks[0]] + [p for p in picks[1:] if id(p) not in skip]
    wider = [p for p in wider if id(p) not in skip]
    if result.get("closest"):
        groups = [(t["or_close"], picks[1:])]
    else:   # fix pass 5, finding 84 (3): close ones after a clear lead come under their own heading, never mixed
        groups = [(t["or_try"], [p for p in picks[1:] if p.get("verdict", "clear") == "clear"]),
                  (t["or_close"], [p for p in picks[1:] if p.get("verdict", "clear") != "clear"])]
    for head, group in groups:
        if not group:
            continue
        text.append("")
        text.append(head)
        for p in group:
            note = alt_note(p, extract, lang)
            if after and not note and promises_slides(p):   # round 9, slice U: as the "Also" line says it
                note = t["in_its_video" if is_video(p["item"]) else "in_slides"]
            dn = date_words(p, result, lang)
            if dn:
                note = f"{note.rstrip(' .')}; {dn}" if note else dn
            if p.get("same_creator"):   # round 8, finding 96
                note = f"{note.rstrip(' .')}; {t['same_creator']}" if note else t["same_creator"]
            length = L.length(p.get("length_text"), lang)
            text.append(f"• {p['title']}{by(p['item'], lang, p['title'])}" + (f" ({length})" if length else "") +
                        (f": {end_sentence(note)}" if note else "") + (f" {p['item'].url}" if p["item"].url else ""))
    if wider:
        text.append("")
        text.append(t["wider"])
        for p in wider:
            text.append(f"• {p['title']}" + (f": {p['item'].url}" if p["item"].url else ""))
    if after:   # round 9, slice U: the closest named things, from other posts, under their own plain label
        rest_text = source_blocks(after, spec, parts, list(text), set(), now, lang, label=t["items_named_close"],
                                  result=result)
        text.clear()
        text.extend(rest_text)
    for cr in unknown:
        text.append("")
        text.append(t["cant_check"].format(cr=cr))
    if c.asked_count and c.asked_count > c.count:
        text.append("")
        text.append(t["top_n"].format(asked=c.asked_count, n=c.count))
    if footer:
        text.append("")
        text.append(footer)
    flush()
    return Reply(parts)


def none_message(result, spec, scheduled=False, lang=None):
    """Nothing to show. The reason is always a sentence code chose (finding 5), never the model's words."""
    t = L.table(lang)
    reason = result.get("none_reason") or t["none_default"]
    if t is not L.EN:   # the reasons code builds, in the person's language
        m = re.match(r"nothing you kept since (\S+) matched$", reason)
        reason = t["none_lib"] if reason == L.EN["none_lib"] else \
            (t["none_since"].format(date=m.group(1)) if m else reason)
    if scheduled and spec.when.type == "once":
        return f"Nothing good for \"{spec.content.goal}\" right now: {reason.rstrip('.')}. Ask me again any time."
    if scheduled:
        return f"Nothing new for \"{spec.content.goal}\" this time: {reason.rstrip('.')}. I'd rather skip than send something weak."
    return t["none"].format(reason=reason.rstrip("."))


# ---------- slice 4: a pick on its own, and an answer as an email (DESIGN.md sections 3 and 6) ----------
def pick_record(p):
    """What is kept of a checked pick (store.answers): its checked title, its link and its checked details."""
    it = p["item"]
    facts = p.get("facts") or {}
    kinds = [k for k in ("ingredients", "steps", "key_points") if facts.get(k)]
    rec = {"item_id": it.id, "title": p["title"], "url": it.url, "platform": it.platform,
           "video_id": getattr(it, "video_id", None), "creator": it.creator, "facts": facts,
           "lines": list(p.get("lines") or []), "line_kinds": kinds if p.get("lines") and not p.get("lines_reused") else None}
    if p.get("shown_items"):   # round 7: the things an items answer showed from this post, as it showed them
        rec["items"] = [{k: x.get(k) for k in ("n", "name", "about", "when", "note", "date", "state", "stale_from",
                                               "also_in")}
                        for x in p["shown_items"]]
        for x in rec["items"]:
            x["shown"] = _item_line(x)[len(f"{x['n']}. "):]
    if p.get("posted"):
        rec["posted"] = p["posted"]
    if p.get("cm") == "strong":   # merge of round 10: slice S's level (with what the person said), for slice G's runs
        rec["cm"] = "strong"
    return rec


def pick_parts(rec, lead=""):
    """One kept pick as parts: its title (and creator), its link alone, and its checked details."""
    head = f"{lead}{rec['title']}" + (f" by {rec['creator']}" if rec.get("creator") and
                                       not names_creator(rec["title"], rec["creator"]) else "") + "."
    parts = [{"type": "text", "text": head}]
    if rec.get("url"):
        parts.append({"type": "link", "url": rec["url"], "title": rec["title"], "platform": rec.get("platform"),
                      "video_id": rec.get("video_id")})
    lines = []
    facts = rec.get("facts") or {}
    for x in rec.get("items") or []:   # round 7: the things an items answer showed from this post
        lines.append(f"{x.get('n') or len(lines) + 1}. {x.get('shown') or x.get('name')}")
    for kind in ("ingredients", "steps", "key_points"):
        got = facts.get(kind) or []
        if got:
            lines.append(f"{LABEL[kind]} ({len(got)}):")
            lines.extend(f"{i}. {x}" if kind == "steps" else f"• {x}" for i, x in enumerate(got, 1))
    if not lines and rec.get("lines"):
        lines.append(f"Details ({len(rec['lines'])}):")
        lines.extend(f"• {x}" for x in rec["lines"])
    if lines:
        parts.append({"type": "text", "text": "\n".join(lines)})
    return parts


def _esc(s):
    import html
    return html.escape(str(s), quote=True)


def _linkify(line):
    import re
    out, last = [], 0
    for m in re.finditer(r"https?://[^\s<>\"]+", line):
        out.append(_esc(line[last:m.start()]))
        url = m.group(0).rstrip(".,)")
        out.append(f'<a href="{_esc(url)}">{_esc(url)}</a>' + _esc(m.group(0)[len(url):]))
        last = m.end()
    out.append(_esc(line[last:]))
    return "".join(out)


def _link_html(p):
    import re
    url, title = p.get("url") or "", p.get("title") or p.get("url") or ""
    if not re.match(r"^https?://", url, re.I):
        return f"<p>{_esc(url)}</p>"
    vid = p.get("video_id") if p.get("platform") == "youtube" else None
    if vid and re.fullmatch(r"[A-Za-z0-9_-]{6,20}", str(vid)):
        # the thumbnail by its public URL, linked to the video, with YouTube named as the source; nothing is fetched
        return (f'<p><a href="{_esc(url)}"><img src="https://i.ytimg.com/vi/{vid}/hqdefault.jpg" width="320" '
                f'height="180" alt="{_esc(title)}" style="display:block;border:0;border-radius:8px"></a>'
                f'<span style="color:#ff0000;font-weight:bold">YouTube</span> <a href="{_esc(url)}">{_esc(title)}</a></p>')
    label = {"instagram": " (Instagram)", "youtube": " (YouTube)"}.get(p.get("platform"), "")
    return f'<p><a href="{_esc(url)}">{_esc(title)}</a>{label}</p>'


def email_bodies(parts, links=(), footer=""):
    """(plain text, simple HTML) of an answer's parts, plus links such as "Add to Google Calendar". Links in text are
    made clickable; a YouTube pick shows its thumbnail by URL; an Instagram pick is a linked title (email runs no
    embed script)."""
    rep = Reply(parts)
    text = rep.text()
    html = []
    for p in rep.split():
        if p["type"] == "link":
            html.append(_link_html(p))
            continue
        for para in p["text"].split("\n\n"):
            html.append("<p>" + "<br>".join(_linkify(x) for x in para.split("\n")) + "</p>")
    for label, url in links:
        text += f"\n\n{label}: {url}"
        html.append(f'<p><a href="{_esc(url)}">{_esc(label)}</a></p>')
    if footer:
        text += "\n\n" + footer
        html.append(f'<p style="color:#666;font-size:12px">{_esc(footer)}</p>')
    body = ('<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;'
            'font-size:15px;line-height:1.45;color:#16161a;max-width:560px">' + "\n".join(html) + "</body></html>")
    return text, body
