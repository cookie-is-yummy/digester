"""PROTOTYPE ONLY - the conversation side: messages in, dispatch, confirm, activate, feedback, rule management and
follow-ups (BRIEF-10 section 4). The interpreter fills forms (AGENTS.md rule 6); code acts. Mixed into core.Bot.
"""
import json
import re
import sys
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from . import config
from . import profile as P
from . import texts as T
from .followup import for_interpreter, recap_rule
from .interpret import change_guard, chat_guard, interpret, names_rule, profile_guard
from .llm import budget_stop, failure_line
from .schedule import describe, next_run, resolve_until, say_time, t12
from .schema import RuleSpec
from .store import by_number, now_iso, numbered
from .texts import (
    AGREE,
    NEGATION,
    NO,
    NOTHING_PENDING,
    QUICK_FEEDBACK,
    REACTION_TEXT,
    UNKNOWN,
    YES,
)

MAX_MESSAGES_PER_MINUTE = 15  # per person; more than this is a loop or a script, and is ignored
MAX_MESSAGES_PER_HOUR = 90
# a clarify question waits as long as a preview: any next message uses it up, so a late answer still completes it
PENDING_TTL = {"confirm_rule": timedelta(hours=24), "confirm_delete": timedelta(minutes=30), "clarify": timedelta(hours=24)}
# what a message must be for an open preview to be dropped; small talk, questions about the last answer, feedback and
# rule management leave it open, so a later "yes" still starts the rule
ENDS_PENDING = ("ask", "change_rule", "delete_data", "decline", "stop")


# the export reminders offered in the setup (refresh.offer_export_routine names them so)
EXPORT_REMINDER = re.compile(r"^export reminders \((instagram|youtube)\)$")
HOW_EXPORT = re.compile(r"\bhow (?:do|can|should|would) i\b|\bsteps?\b|\binstructions?\b|\bhow to\b", re.I)


def change_words(old, new):
    """What a change to a rule changed, in plain words (fix pass 2, finding 50), or None when nothing but the time
    or the topic changed (those are said by the reply already)."""
    a, b = old.content, new.content
    out = []
    if a.outside != b.outside:
        out.append({"only": "now from YouTube, outside your saves",
                    "some": "now with new videos from YouTube as well as your saves",
                    "none": "now from your saves only"}[b.outside])
    if b.count != a.count:
        out.append(f"{b.count} {'pick' if b.count == 1 else 'picks'} each time")
    added = [x for x in b.avoid if x not in a.avoid]
    if added:
        out.append("nothing with " + ", ".join(added))
    back = [x for x in a.avoid if x not in b.avoid]   # checker, round 2: what a change takes away is said too
    if back:
        out.append(T.and_words(back) + " allowed again")
    crit = [x for x in b.criteria if x not in a.criteria]
    if crit:
        out.append("only ones that fit " + T.and_words([f"\"{x}\"" for x in crit]))
    gone = [x for x in a.criteria if x not in b.criteria]
    if gone:
        out.append("no longer only ones that fit " + T.and_words([f"\"{x}\"" for x in gone]))
    if b.platforms != a.platforms and b.platforms:
        out.append("only from " + T.and_words([T.PLATFORM_NAMES.get(p, p) for p in b.platforms]))
    elif b.platforms != a.platforms:
        out.append("from " + T.and_words([T.PLATFORM_NAMES.get(p, p) for p in ("instagram", "youtube")]))
    if b.order != a.order and b.order in ("newest", "oldest", "random", "easiest_first"):
        out.append({"newest": "newest first", "oldest": "oldest first", "random": "in a random order",
                    "easiest_first": "easiest first"}[b.order])
    names = {"email.send": "emailed to you", "calendar.add": "with a calendar link", "todo.add": "put on your list"}
    for act in [x.action for x in new.do if x.action not in {y.action for y in old.do}]:
        if act in names:
            out.append(names[act])
    stopped = {"email.send": "no longer emailed", "calendar.add": "without the calendar link",
               "todo.add": "no longer put on your list"}
    for act in [x.action for x in old.do if x.action not in {y.action for y in new.do}]:
        if act in stopped:
            out.append(stopped[act])
    return ", ".join(out) or None


def norm_handle(h):
    """One spelling per person: a lower-case email, or a phone number in E.164 (+1 added to a bare US number)."""
    h = (h or "").strip()
    if "@" in h:
        return h.lower()
    digits = re.sub(r"[\s().-]", "", h)
    if re.fullmatch(r"\+?\d{10,15}", digits):
        digits = digits.lstrip("+")
        if len(digits) == 10:
            digits = "1" + digits
        return "+" + digits
    return h


# ---------- round 10, slice W (W5, W6): the person's own email by code, and the words of what is on screen ----------
_SELF_LEAD = r"^\W*(?:(?:can you|could you|can u|could u|please|pls|ok|okay)[\s,]+)*"
SELF_EMAIL = re.compile(
    _SELF_LEAD + r"(?:(?:e-?mail|mail|send|forward)\s+(?:it|this|that|this one|that one)\s+to\s+(?:me|myself|my\s+(?:own\s+)?"
    r"(?:e-?mail|inbox))(?:\s+(?:so\b.*|please|pls|too|as well|instead))?"
    r"|(?:e-?mail|mail)\s+me\s+(?:the\s+)?(?:list|recipe|recipes|ingredients|answer|picks?|steps|whole thing)"
    r"(?:\s+(?:please|pls|too|as well))?"
    r"|send\s+(?:me\s+)?(?:it|this|that)\s+(?:to\s+me\s+)?(?:by|via|in\s+an?|over)\s+e-?mail(?:\s+(?:please|pls))?)"
    r"[\s.!]*$", re.I)
# round 11 fix pass 2 (P4): "can you email me that", read by code only right after a video's answer or a summary
EMAIL_THAT = re.compile(_SELF_LEAD + r"(?:e-?mail|mail)\s+me\s+(?:that|this|it|those|these)(?:\s+(?:please|pls|too|"
                        r"as\s+well|now))?[\s.!?]*$", re.I)
CHAT_INSIDE = re.compile(r"\b(?:json|structured|prompt|form|schema|interpreter|(?:language\s+)?model)\b", re.I)


def _repeats(note, text):
    """True when a note's words are 60% or more of the message's own words (a draft change read as a reminder)."""
    words = [w for w in re.findall(r"[a-z']+", (text or "").lower()) if len(w) > 1]
    have = set(re.findall(r"[a-z']+", (note or "").lower()))
    return bool(words) and sum(1 for w in words if w in have) >= 0.6 * len(words)
# ---------- end round 10, slice W ----------


# (checker of fix pass 6) the intents that ask for something rather than state something about the person
REQUEST_INTENTS = {"ask", "new_rule", "change_rule", "more", "follow_up", "act_on_last", "run_rule", "todo_add"}


class HandlerMixin:
    # ---------- messages in ----------
    def on_message(self, handle, text, tapback=None, tapback_ref=None, received=None):
        """tapback: 'up' or 'down' on an earlier bot message identified by tapback_ref. received: the real time the
        message arrived (it may wait behind a timed send to the same person)."""
        handle = norm_handle(handle)
        self._tl.received = received
        self._tl.sens_said = False   # the "left out one personal detail" line, at most once per message (finding 38)
        self._tl.norm_of = None      # round 10, slice W: the message a normalised form was read from (phrasing.py)
        self._tl.msg_t0 = time.monotonic()   # mvp49: when this message's handling began (the debug timing lines)
        self._tl.brain_tried = False   # mvp36 (DESIGN 35): the chat core is tried at most once per inbound message
        self._tl.brain_last = None
        with self.lock_for(handle):
            return self._on_message(handle, text, tapback, tapback_ref)

    def _on_message(self, handle, text, tapback=None, tapback_ref=None):
        now = self.clock()
        seen = [t for t in self._arrivals.get(handle, []) if time.time() - t < 3600]
        self._arrivals[handle] = seen + [time.time()]
        if self.max_per_minute and (len(seen) >= MAX_MESSAGES_PER_HOUR
                                    or sum(1 for t in seen if time.time() - t < 60) >= self.max_per_minute):
            return None  # a loop or a flood: no reply, no paid call
        person = self.store.person(handle)
        if person is None:
            self.note(intent="unknown_person")
            day = now.date().isoformat()
            if getattr(self.channel, "reply_to_unknown", True) and self.store.get_state(f"unknown:{handle}") != day:
                self.store.set_state(f"unknown:{handle}", day)  # one reply a day at most, and no names in it
                return self.channel.send(handle, UNKNOWN)
            return None  # e.g. the Mac channel: people who text the founder's own account are not the bot's users
        if person["paused"]:  # the kill switch for one person: no replies, no paid calls, no timed sends
            self.note(intent="paused_person")
            return None
        self.store.set_state(f"last_in:{handle}", now_iso(now))
        text = (text or "").strip()
        if not person["consent_version"]:
            self.note(intent="consent")
            # mvp36 fix2 (A2-01): a person the chat core's switch names agrees only to the text that named Anthropic;
            # an agreement to an older text gets the new text again and stores nothing
            again = bool(text and AGREE.match(text) and not NEGATION.search(text) and config.brain_on(handle)
                         and not T.brain_text_shown(self.store, handle))
            if text and AGREE.match(text) and not NEGATION.search(text) and not again:
                self.store.set_consent(handle, T.consent_version(handle))   # section 20: "+anthropic" when it said so
                ref = self.onboard_start(person, now)   # slice 6: the setup starts with the read of the person
                self._contact_card(handle)
                return ref
            # review fix X12 (experience): the whole consent text once a day; in between, one short line
            shown = self.store.get_state(f"consent_shown:{handle}")
            if shown and now - datetime.fromisoformat(shown) < timedelta(hours=24) and not again:
                return self.send(handle, T.CONSENT_AGAIN)
            self.store.set_state(f"consent_shown:{handle}", now_iso(now))
            if config.brain_on(handle):   # mvp36 fix2 (A2-01): the text below names Anthropic; remembered
                T.mark_brain_shown(self.store, handle, now_iso(now))
            # ---------- round 11, slice Q: the consent names asking a video while MVP_VIDEO_ASK is on ----------
            from .videoask import consent_note   # round 11 fix, B (V2): remembered when it holds the Google line
            return self.send(handle, T.consent(handle) + consent_note(self.store, handle, now))   # section 20: T.consent
            # ---------- end round 11, slice Q ----------
        pending = self._live_pending(handle, now)
        if tapback:
            self.note(intent="tapback")
            run_id = self.store.run_for_ref(tapback_ref) if tapback_ref else None
            if (pending and pending["kind"] == "confirm_rule" and tapback == "up"
                    and run_id is not None and run_id == pending["payload"].get("run_id")):
                return self._confirm(person, pending)  # 👍 on the preview means yes
            if run_id:
                # mvp58: a thumb on an answer of the chat core is one event about the answer (brain/taste.py). It
                # does not mark each of its items as turned down, and no question of the older bot follows it
                try:
                    from . import brainwire as BW
                    if BW.answer_feedback(self, person, run_id, tapback, now):
                        self._wrote_final(handle, "a reaction")
                        return None
                except Exception as e:  # noqa: BLE001 - the thumb is then kept the older way
                    self.note(taste_error=type(e).__name__)
            rows = self.store.items_of_run(run_id) if run_id else []
            for d in rows:
                self.store.add_feedback(handle, d["item_id"], d["rule_id"], tapback)
            if rows:
                self._wrote_final(handle, "a reaction")
            if rows and tapback == "down":   # round 10, slice S: one question, at most once per answer (W-7 guards)
                ask = self._mismatch_offer(person, run_id, [d["item_id"] for d in rows], None, now)
                if ask:
                    return self.send(handle, ask)
            return None
        if not text:
            return None
        # round 9 (W6, E; DESIGN.md section 16.E): a password or a key typed here is never kept or read further, also
        # while the setup or a helper is waiting for an answer
        ref = self.secret_reads(person, text, now)
        if ref is not None:
            return ref
        # ---------- round 10, slice V: the browser's words (only while this person's run or its offer is open) ------
        ref = self.browser_reads(person, text, now)
        if ref is not None:
            return ref
        # ---------- end round 10, slice V ----------
        ref = self._asked_reads(person, text, now)   # round 8: the answer to "tell me the date" or to an overdue nudge
        if ref is not None:
            return ref
        r = REACTION_TEXT.match(text)
        if r:
            down = r.group(1).lower().startswith("disliked") or (r.group(2) == "👎")
            last = self.store.last_answer(handle)
            for iid in (last or {}).get("items", []):
                self.store.add_feedback(handle, iid, last.get("rule_id"), "down" if down else "up")
            if (last or {}).get("items"):
                self._wrote_final(handle, "a reaction")
                if down:   # round 10, slice S: one question, at most once per answer (W-7 guards)
                    ask = self._mismatch_offer(person, last.get("run_id"), last["items"], None, now)
                    if ask:
                        return self.send(handle, ask)
            return None
        if pending and pending["kind"] == "confirm_rule" and text == "👍":
            return self._confirm(person, pending)
        m = QUICK_FEEDBACK.match(text)
        if m:
            return self._feedback(person, "up" if m.group(1) == "👍" else "down", int(m.group(2)) if m.group(2) else None)
        if pending and pending["kind"] == "confirm_delete":
            if text.strip(" .!").upper() == "YES":  # deleting needs the literal word
                return self._confirm(person, pending)
            self.store.clear_pending(handle)
            if NO.match(text):
                return self.send(handle, T.NOT_DELETED)
            pending = None
        # round 10, slice S (hook 0): "that reel had nothing to do with it", "that one was fine", "slop"
        ref = self.fit_reads(person, text, now)
        if ref is not None:
            return ref
        # ---------- round 9: the reads of an open card or offer (verdict section 4, hooks 1 and 2) ----------
        ref = self.draft_reads(person, text, pending, now)   # slice A: an email draft card (drafts.py)
        if ref is not None:
            return ref
        ref = self.offer_reads(person, text, pending, now)   # slice C: a numbered offer (offers.py)
        if ref is not None:
            return ref
        # ---------- end of the round 9 card reads ----------
        if pending and pending["kind"] == "confirm_rule" and YES.match(text):
            return self._confirm(person, pending)
        elif pending and NO.match(text):
            self.store.clear_pending(handle)
            return self.send(handle, T.NOT_STARTED if pending["kind"] == "confirm_rule" else T.WAITING_FOR_ANSWER)
        ref = self._email_text(person, text, now)   # a code, "new code", or the address the bot just asked for
        if ref is not None:
            return ref
        # round 8 (DESIGN.md section 14): trends, the theme check, "what did I park?", the recap and its suggestion,
        # read by code (digest.py, attention.py); no model call
        done, ref = self.understanding_reads(person, text, now)
        if done:
            return ref
        ref = self._length_way_out(person, text, now)   # fix pass 5, finding 87: "any length", "include YouTube"
        if ref is not None:
            return ref
        ref = self.onboard_step(person, text, now)   # slice 6: a step of the setup ("skip", their answer, "2")
        if ref is not None:
            return ref
        return self.answer_normally(person, text, now)

    def answer_normally(self, person, text, now):
        """The normal path for a message: what code reads by itself (plain commands, "another", a question about a
        shown pick: followup.py), the caps, the interpreter, then the dispatch."""
        handle = person["handle"]
        ref = self._rule_reads(person, text, now)   # round 8 (DESIGN.md section 13): read by code, no model call
        if ref is not None:
            return ref
        pending = self._live_pending(handle, now)
        rules = self.store.rules(handle)
        last = self.store.last_answer(handle)
        # ---------- round 9: requests read by code before the model (verdict section 4, hooks 5 to 8) ----------
        # ---------- round 10, slice W (W4): hooks 5a to 8 try the message, then its normalised form (phrasing.py);
        # `text` is the form being tried and is the message itself again after the loop ----------
        from . import phrasing
        from .refresh import export_reads
        said = text
        for text in phrasing.variants(said):
            self._tl.norm_of = said if text != said else None   # what a read keeps is the message itself (W-2)
            ref = export_reads(self, person, text, now)   # round 10, slice W: hook 5a, regular exports (refresh.py)
            if ref is not None:
                return ref
            # ---------- end round 10, slice W ----------
            ref = self.email_reads(person, text, now)   # slice A: "email my landlord that ..." (drafts.py)
            if ref is not None:
                return ref
            if text == said:   # round 10, slice W: "email it to me" with an answer in view, the message itself only
                ref = self.self_email_reads(person, text, now)
                if ref is not None:
                    return ref
            # ---------- round 10, slice Y: 5b, the person's YouTube and Instagram links, before the cancel helper ---
            from . import ytreads
            ref = ytreads.youtube_reads(self, person, text, now)
            if ref is not None:
                return ref
            # ---------- end round 10, slice Y ----------
            ref = self.cancel_reads(person, text, now)   # slice B: "cancel my netflix", a password, "I cancelled it"
            if ref is not None:
                return ref
            ref = self.postact_reads(person, text, now)   # slice C: apply, book, buy; "add them all" (postacts.py)
            if ref is not None:
                return ref
            # slice D (C3): connect / check / disconnect the Mac, "what are you connected to", "put my lists in
            # reminders from now on"
            from .places import place_reads
            ref = place_reads(self, person, text, now)
            if ref is not None:
                return ref
            # ---------- round 10, slice G (hook 8a): "stop adding to X", "use X for rule N", "undo rule N" ----------
            from .grants import grant_reads
            ref = grant_reads(self, person, text, now)
            if ref is not None:
                return ref
            # ---------- end round 10, slice G ----------
            ref = self.receipts_reads(person, text, now)   # W9: "what did you do for me" (receipts.py)
            if ref is not None:
                return ref
            ref = self.do_it(person, text, now)   # W10: "do 2 for me" on the to-do list (todos.py)
            if ref is not None:
                return ref
        text = said
        self._tl.norm_of = None
        # ---------- end of the round 9 request reads ----------
        # ---------- round 10, slice W: a part of a setup answer is read by code only (onboarding._setup_code_read) ----
        if getattr(self._tl, "code_only", False):
            self._tl.code_missed = True
            return None
        # hook 8z: two asks in one message, when one part goes to a doing helper (phrasing.parts; W5)
        ref = self.split_reads(person, text, now)
        if ref is not None:
            return ref
        # ---------- end round 10, slice W ----------
        # round 8, slice B (DESIGN.md section 15): export, share, "what did my agent ask": code only, no model call
        done, ref = self.integration_reads(person, text, now)
        if done:
            return ref
        # ---------- round 11, slice H (hook 8h): a history question, read and answered by code (history.py) -------
        from . import history
        bw = self._brainwire() if config.brain_on(handle) else None
        if bw is not None:   # mvp38 (DESIGN 36.5, H0): their own commands on the context document, by code
            ref = bw.at_h0(self, person, text, now)
            if ref is not None:
                return ref
        if bw is not None:   # mvp36 (DESIGN 35, H1): the chat core first for what today's parse takes
            ref = history.history_reads(self, person, text, now,
                                        chat_core=lambda: bw.at_h1(self, person, text, now))
        else:
            ref = history.history_reads(self, person, text, now)
        if ref is not None:
            return ref
        # ---------- end round 11, slice H ----------
        # ---------- round 11, slice Q (hook 8y): "what leaves this computer"; "ask the video ..." (MVP_VIDEO_ASK=1).
        # The merge of round 11: after the history read (8h), so "ask" only ever reaches a video pick already in view
        # (the last answer's, or the one an offer named); with none in view it says so and asks for one first ------
        from . import videoask
        ref = videoask.reads(self, person, text, now)
        if ref is not None:
            return ref
        # ---------- end round 11, slice Q ----------
        it, paid = self.code_reads(person, text, self._answer_seen(handle))
        if it is not None and not paid:   # "stop 2", "my rules", "undo": no model call, never misread
            return self._dispatch(person, it, text, rules, pending, last, now)
        over = self._over_cap(person)
        if over:
            self.note(intent="over_cap")
            return self._limit_notice(person, over)  # before any paid call
        if it is not None:
            return self._dispatch(person, it, text, rules, pending, last, now)
        # ---------- round 11, slice M: "summarize what I've learned about X", across many items (synth.py) ----------
        from .synth import synth_reads
        ref = synth_reads(self, person, text, now)
        if ref is not None:
            return ref
        # ---------- end round 11, slice M ----------
        bw = self._brainwire() if config.brain_on(handle) else None
        if bw is not None:
            # mvp49: a plain question goes to the chat core before the interpreter's model call, which made the
            # person wait 2 to 6 s before the chat core was even asked (brainwire.at_early; code's own reading)
            ref = bw.at_early(self, person, text, now)
            if ref is not None:
                return ref
            # mvp69 (step 5): with MVP_READER_FIRST=1 the small reader reads what code could not call a plain
            # question, and only a rule request or something to do goes on to the interpreter
            ref = bw.at_reader(self, person, text, now)
            if ref is not None:
                return ref
        if last and not last.get("rule_id"):
            last = dict(last, request=(self.store.get_state(f"lastspec:{handle}") or {}).get("text"))
        try:
            it, _ = interpret(text, person, rules, pending, last, now, todos=self.store.todos(handle),
                              last_write=self._last_write_ctx(handle, now), about=P.about_lines(self.store, handle, text),
                              store=self.store, shown=for_interpreter(text))
            # fix pass 4 (findings 74 to 76, 82): only what the message (or the profile, for its own topic) supports
            it = profile_guard(it, text, P.get(self.store, handle), pending, rules)
            # fix pass 6, finding 89: a change lands only on what the message names (a waiting preview, else the rule)
            it = change_guard(it, text, self._live_pending(handle, now), rules)
            # round 8, finding 97: a plain question about their own saves, read as small talk, is an ask
            it = chat_guard(it, text)
            it = recap_rule(it, text, rules)   # round 8 (BN5): "every sunday at 6pm send me a recap" (content by code)
            screened = self.screen_guard(person, it, text, now)   # round 10, slice W (W6): what is on screen
        except Exception as e:  # noqa: BLE001
            self.store.add_run(handle=handle, kind="interpret", status="error", error=type(e).__name__)
            if budget_stop(e):   # review fix X6: ai.py's budget guard refused the call: never a false "try again"
                self.note(intent="over_cap")
                return self._limit_notice(person, "total")
            print(failure_line("reading a message", e), file=sys.stderr)   # mvp36: the operator sees why (type only)
            return self.send(handle, T.INTERPRET_ERROR)
        if screened is not None:   # round 10, slice W (W6)
            return screened
        bw = self._brainwire() if config.brain_on(handle) else None
        if bw is not None:   # mvp36 (DESIGN 35, H2): a talking intent, with the same interpretation after
            ref = bw.at_h2(self, person, it, text, now)
            if ref is not None:
                return ref
        # ---------- round 11, slice H: a library_stats form with a history shape, or a rule made of one ----------
        ref = history.after_interpret(self, person, it, text, now)
        if ref is not None:
            return ref
        # ---------- end round 11, slice H ----------
        if it.intent == "new_rule" and it.spec.content.source == "recap":
            return self._recap_preview(person, it.spec, text, now)   # round 8 (BN5): this week's recap, then YES
        return self._dispatch(person, it, text, rules, pending, last, now)

    # ---------- round 10, slice W: everyday wording (DESIGN.md section 17.W) ----------
    def self_email_reads(self, person, text, now):
        """Hook 5, the message itself only (never its normalised form): "email it to me", "send me this by email",
        "email me the list" with an answer in view and no card open: the interpreter's act_on_last email.send, by code.
        Only to the person's own address, as before. "email me that" and timed ones stay the interpreter's."""
        from . import phrasing
        t = " ".join((text or "").split())
        h = person["handle"]
        if EMAIL_THAT.match(t) and not SELF_EMAIL.match(t) and not phrasing.TIME_WORDS.search(t):
            # round 11 fix pass 2 (P4): only after a video's answer or a summary (elsewhere it stays the interpreter's)
            if not self._video_or_summary_in_view(h):
                return None
        elif not SELF_EMAIL.match(t) or phrasing.TIME_WORDS.search(t):
            return None
        if self.open_draft(h, now) is not None or not (self._answer_seen(h) or self._plain_answer(h)) \
                or self._export_in_view(h, now):   # round 8: "email it to me" right after an export is the export's
            return None
        from .schema import Interpretation
        it = Interpretation.model_validate({"intent": "act_on_last", "actions": ["email.send"]})
        self.note(intent="act_on_last")
        return self._act_on_last(person, it, t, now)

    def _video_or_summary_in_view(self, h):
        """Round 11 fix pass 2 (P4): a video's answer is the newest thing shown, or the answer in view is a summary."""
        from . import videoask
        if videoask.answer_in_view(self, h) is not None:
            return True
        last = self.store.last_answer(h) or {}
        if not last.get("run_id"):
            return False
        row = self.store.one("SELECT kind FROM runs WHERE id=?", (last["run_id"],))
        return bool(row) and row["kind"] == "synth"

    def _doing_part(self, person, part):
        """True when a doing helper would take this part: an email to someone else, a cancel, an apply / book / buy,
        connect / check / disconnect, or an add to an outside app (W5's gate for split_reads)."""
        from . import cancel as C
        from . import phrasing
        from . import places as PL
        from . import postacts as PA
        from .drafts import email_request
        for t in phrasing.variants(part):
            req = email_request(t)
            if (req and not req.get("pron")) or C.request(t) is not None or PA.request(t) is not None:
                return True
            n = PL._norm(t)
            if any(rx.match(n) for rx in (PL.CONNECT, PL.CHECK, PL.DISCONNECT, PL.T_CONNECT, PL.T_CHECK,
                                          PL.T_DISCONNECT, PL.T_SEND, PL.W_APP_CONNECT, PL.W_APP_CHECK,
                                          PL.W_APP_DISCONNECT, PL.W_APP_SEND)):
                return True
        return False

    # ---------- checks of round 10 (reading): two asks in one message ----------
    def _another_ask(self, person, text, own):
        """True when the message holds two or more asks (phrasing.parts) and one of them is not the `own` kind
        ("email" or "cancel") but goes to another doing helper or is a YouTube ask: the whole message is then left to
        split_reads (hook 8z), which brings each part back to its read. Never inside the split itself."""
        from . import cancel as C
        from . import phrasing
        from . import ytreads
        from .drafts import email_request
        if getattr(self._tl, "in_split", False):
            return False
        parts = [p for p, r in phrasing.parts(text) if r]
        if len(parts) < 2:
            return False
        for p in parts:
            if ytreads.is_ask(p):   # hook 5b reads it before the cancel helper when it stands alone
                return True
            mine = (email_request(p) is not None) if own == "email" else (C.request(p) is not None)
            if not mine and self._doing_part(person, p):
                return True
        return False
    # ---------- end checks of round 10 (reading) ----------

    def split_reads(self, person, text, now):
        """Hook 8z (W5): two asks in one message, only when no read took the whole message and one part goes to a
        doing helper. Each request part (two at most) goes through hooks 5a to 8 by code; a part no read takes goes
        alone to the normal path (one interpreter call); a third ask is said back."""
        from . import phrasing
        if getattr(self._tl, "in_split", False):
            return None
        t = " ".join((text or "").split())
        if not t or len(t) > 400:
            return None
        parts = phrasing.parts(t)
        reqs = [p for p, r in parts if r]
        from . import ytreads   # checks of round 10 (reading): a YouTube ask is a doing part too
        if len(parts) < 2 or not reqs or not any(self._doing_part(person, p) or ytreads.is_ask(p) for p in reqs[:2]):
            return None
        h = person["handle"]
        self.note(intent="split")
        ref, left = None, []
        self._tl.in_split = True
        try:
            for p in reqs[:2]:
                taken, r = self._setup_code_read(person, p, now)
                if taken:
                    ref = ref or r
                else:
                    left.append(p)
            for p in left[:1]:
                ref = self.answer_normally(person, p, now) or ref
            more = left[1:] + reqs[2:]
            if more:
                ref = self.send(h, T.you_also_asked(more[0])) or ref
        finally:
            self._tl.in_split = False
        return ref if ref is not None else ""

    def screen_guard(self, person, it, text, now):
        """W6, after the interpreter's guards: a reading that clashes with what is on screen is settled by code.
        Returns a reply's reference when code answered, else None (the reading is dispatched as before)."""
        from . import phrasing
        from .todos import DOIT_DONE_WORD
        h = person["handle"]
        pending = self._live_pending(h, now)
        d = self.open_draft(h, now)
        if d is not None and d["state"].get("waiting") is None and not (pending and pending["kind"] == "confirm_rule"):
            newest = self._draft_card_in_view(h, d)
            if it.intent == "confirm" and newest:
                self.note(intent="draft_yes")   # the model never sends: "send" on the exact card does (W4)
                return self.send(h, T.DRAFT_YES_MAILBOX if d["route"] == "mailbox" else T.DRAFT_YES)
            if it.intent == "change_rule" or (it.intent == "new_rule" and it.spec.content.source == "note"
                                              and _repeats(it.spec.content.text or "", text)):
                self.note(intent="draft_change")
                ref = self._draft_change(person, d, phrasing.normalize(text), now)
                if ref is None:   # W7: the errand form may still read the change; else the plain line
                    ref = self._errand(person, None, text, now)
                return ref if ref is not None else self.send(h, T.DRAFT_CHANGE_HOW)
            if it.intent == "act_on_last" and [a.action for a in it.actions] == ["email.send"] \
                    and not self._answer_seen(h) and not self._plain_answer(h):
                return self._draft_to_self(person, d, now)
        if it.intent == "todo_done" and not DOIT_DONE_WORD.search(text) and self._todos_in_view(h, now) \
                and self.store.get_state(f"todoview:{h}"):
            ref = self.do_it(person, text, now)
            if ref is None:   # W7: the errand form may read which one ("haz la segunda"); never a tick-off
                ref = self._errand(person, None, text, now)
            self.note(intent="do_it")
            return ref if ref is not None else self.send(h, T.DOIT_WHICH)
        if it.intent == "chat" and it.reply and CHAT_INSIDE.search(it.reply):
            ref = self._errand(person, it, text, now)   # W7: the errand may read what was asked
            return ref if ref is not None else self.send(h, T.CHAT_INSIDE)
        # W-13's stop-gap line for a rule that names an app ("I can't add to TickTick on a schedule yet") is gone:
        # slice G's place line in the rule's own preview says what will happen (merge of round 10)
        return None

    def _errand(self, person, it, text, now):
        """W7: the errand form (errand.py) for a message the interpreter could not place; never for the setup's own
        answer, a code-only part or a chained second request. The helper's reply's reference, or None."""
        if text in (getattr(self._tl, "merged_text", None), getattr(self._tl, "setup_text", None)):
            return None
        from .errand import try_errand
        return try_errand(self, person, it, text, now)

    # ---------- end round 10, slice W ----------

    # ---------- round 8 (DESIGN.md section 13): rules beyond timing, read by code ----------
    def _asked_reads(self, person, text, now):
        """The message right after a question code asked: "Tell me the date" (BN1) or an overdue nudge (BN2). Each
        question is answered by the next message only; any other message ends it and is handled as usual."""
        from . import captionmark   # round 10, slice S: the thumbs-down question ends with this message, whatever reads it
        ask = captionmark.take_ask(self.store, person["handle"])
        from . import videoask   # round 11 fix, B (V2): the first-time note of asking a video ends with this message
        vgo = videoask.take_go(self.store, person["handle"])
        ref = self._deadline_answer(person, text, now)
        if ref is not None:
            return ref
        ref = self._overdue_reply(person, text, now)
        if ref is not None:
            return ref
        # round 9 (DESIGN.md section 16): the answer to a question a round-9 helper asked, next message only
        ref = self._cancel_answer(person, text, now)   # slice B: how they pay, which one, the name, when to remind
        if ref is not None:
            return ref
        # round 9, slice D (C3, DESIGN.md section 16.D): yes / no to a Mac preview; REMOVE / KEEP after "disconnect"
        from .places import asked_reads as place_answer
        ref = place_answer(self, person, text, now)
        if ref is not None:
            return ref
        # ---------- round 10, slice Y: 4a, the answer to a YouTube preview or an Instagram link (ytreads.py) -------
        from . import ytreads
        ref = ytreads.youtube_answer(self, person, text, now)
        if ref is not None:
            return ref
        # ---------- end round 10, slice Y ----------
        ref = self._mismatch_answer(person, text, now, ask)   # round 10, slice S (4b): yes / no to the 👎 question
        if ref is not None:
            return ref
        # ---------- round 11 fix, B (4c, V2): "yes" right after the note asks the video (or videos) at once ----------
        ref = videoask.go_answer(self, person, text, now, vgo)
        if ref is not None:
            return ref
        # ---------- end round 11 fix, B ----------
        return self._doit_answer(person, text, now)   # W10: "tell me when" after a to-do the bot can't do

    def _rule_reads(self, person, text, now):
        """Plain messages about rules that code reads before any model call: "no overdue nudges", a bare "done" for a
        reminder that runs until done, "tell me even if there's nothing" for the preview or rule just made, and
        "remind me 3 days before it closes". None when the message is none of these."""
        from .followup import NUDGES_OFF, NUDGES_ON
        h = person["handle"]
        if NUDGES_OFF.match(text) or NUDGES_ON.match(text):
            on = bool(NUDGES_ON.match(text))
            self.note(intent="profile_update")
            self.store.set_prefs(h, overdue_nudges=on)
            return self.send(h, T.OVERDUE_ON if on else T.OVERDUE_OFF)
        for read in (self._done_reminder, self._if_empty_text, self._deadline_text):
            ref = read(person, text, now)
            if ref is not None:
                return ref
        return None

    def _done_reminder(self, person, text, now):
        """BN2 (b): a bare "done", "did it" or "applied" within 12 hours of a send of a reminder that runs until done,
        with no answer with picks after that send, finishes that rule. Else None ("done" stays feedback, "done 2" the
        to-do command)."""
        from .followup import DONE_BARE
        if not DONE_BARE.match(text):
            return None
        h = person["handle"]
        last = self.store.last_answer(h)
        best = None
        for r in self.store.rules(h, statuses=("active",)):
            if RuleSpec.model_validate(r["spec"]).when.stop_when != "done":
                continue
            row = self.store.one("SELECT id, at FROM runs WHERE rule_id=? AND kind='scheduled' AND status IN "
                                 "('sent','unknown') ORDER BY id DESC LIMIT 1", (r["id"],))
            if not row or datetime.fromisoformat(row["at"]) < now - timedelta(hours=12):
                continue
            if last and (last.get("run_id") or 0) > row["id"]:
                continue   # an answer with picks came after it: "done" is about that answer
            if best is None or row["id"] > best[1]:
                best = (r, row["id"])
        if best is None:
            return None
        r = best[0]
        self.note(intent="stop")
        self._wrote(h, "rule_rows", f"finished rule \"{RuleSpec.model_validate(r['spec']).content.goal}\"",
                    {"rows": self._rule_rows([r["id"]])})
        self.store.set_slot(r["id"], None, "done")
        return self.send(h, T.rule_finished(self.store.rule_number(h, r["id"])))

    def _if_empty_text(self, person, text, now):
        """BN2 (a): "tell me even if there's nothing" / "don't text me if there's nothing" as the whole message, for
        the preview waiting for YES, else the repeating library rule this person just started (within 10 minutes)."""
        from .followup import if_empty_only, if_empty_said
        if not if_empty_only(text):
            return None
        h = person["handle"]
        way = if_empty_said(text)
        pending = self._live_pending(h, now)
        if pending and pending["kind"] == "confirm_rule":
            payload = dict(pending["payload"])
            spec = RuleSpec.model_validate(payload["spec"])
            if not self._can_be_quiet(spec):
                return None
            spec.when.if_empty = way
            payload["spec"] = spec.stored()
            self.note(intent="change_rule")
            self.store.set_pending(h, "confirm_rule", payload, at=datetime.fromisoformat(pending["at"]))
            return self.send(h, T.if_empty_changed(way))
        lw = self._last_write(h, now) or {}
        rid = (lw.get("undo") or {}).get("rule_id") if lw.get("kind") == "rule_add" else None
        r = self.store.rule(rid) if rid else None
        if not r or r["handle"] != h or r["status"] not in ("active", "paused"):
            return None
        spec = RuleSpec.model_validate(r["spec"])
        if not self._can_be_quiet(spec):
            return None
        spec.when.if_empty = way
        self.note(intent="change_rule")
        self.store.update_rule(r["id"], spec=spec.stored())
        return self.send(h, T.if_empty_changed(way, self.store.rule_number(h, r["id"])))

    @staticmethod
    def _can_be_quiet(spec):
        return spec.when.type in ("schedule", "random") and spec.content.source in ("library", "recent")

    def _rule_words(self, spec, text, old=None):
        """BN2: what a new or changed rule's words say, read by code after the model: on a day with nothing new
        ("don't text me if there's nothing": quiet; "tell me even if there's nothing": say; a new repeating library
        rule stays quiet unless told; a changed rule keeps its own), and "until I've done it" for a reminder in the
        person's own words (no end date guessed from those words; the words leave the reminder's text)."""
        from .followup import if_empty_said, other_until, until_done, without_until_done
        w, c = spec.when, spec.content
        if self._can_be_quiet(spec):
            said = if_empty_said(text)
            w.if_empty = said or (old.when.if_empty if old is not None and self._can_be_quiet(old) else
                                  ("quiet" if old is None else None))
        else:
            w.if_empty = None
        if c.source == "note" and w.type in ("schedule", "random"):
            if until_done(text):
                w.stop_when = "done"
                if not other_until(text):
                    w.until = None   # the model's guess of an end date from "until I've done it"
                left = without_until_done(c.text)
                if left and left != c.text and len(left) >= 2:
                    if c.goal == c.text[:200]:
                        c.goal = left[:200]
                    c.text = left
            elif old is not None and old.content.source == "note":
                w.stop_when = old.when.stop_when
        else:
            w.stop_when = None
        return spec

    def _contact_card(self, handle):
        """Once, after the person's first replies: our contact card, so their phone shows previews of our links
        (DESIGN.md section 11). Only on a channel that can send one; a failure never stops the welcome."""
        if self.store.get_state(f"card:{handle}"):
            return
        try:
            ref = self.channel.send_contact_card(handle)
        except Exception:  # noqa: BLE001 - the type is enough; the card is a nicety
            return
        if ref is not None:
            self.store.set_state(f"card:{handle}", True)
            self.send(handle, T.CONTACT_CARD)

    def _live_pending(self, handle, now):
        p = self.store.pending(handle)
        if p and datetime.fromisoformat(p["at"]) < now - PENDING_TTL.get(p["kind"], timedelta(minutes=30)):
            self.store.clear_pending(handle)
            return None
        return p

    def _brainwire(self):
        """mvp36 fix2 (A2-05): the chat core's wiring, imported only while the switch names the person; None when it
        fails to import (a broken module, a bad deploy): today's path then goes on, the reason in the trace."""
        try:
            from . import brainwire
            return brainwire
        except Exception as e:  # noqa: BLE001 - the switch never costs a person their reply
            self.note(brain_import_error=type(e).__name__)
            return None

    def _dispatch(self, person, it, text, rules, pending, last, now):
        """The interpretation, then the one more it may carry ('also'), in order. A lasting fact the person stated
        about themselves is kept for the profile; the language they wrote in is passed on to the runs."""
        h = person["handle"]
        # what the setup's last question just changed rides on this answer (checker, round 2: it was reset here and
        # never said)
        self._tl.profile_said = getattr(self._tl, "carry_said", None)
        self._tl.carry_said = None
        said = P.level_stated(text)   # fix pass 6, live check of finding 88: "I'm a beginner at guitar, find me ..."
        for x in [it] + ([it.also] if it.also else []):
            known = {n.lower() for n in self.store.profile_notes(h)}
            prof = P.get(self.store, h)
            new_level = bool(said) and not P.restates(prof, P.level_phrase(said[1], said[2]))
            note = x.profile_note or (said[0] if new_level else None)
            if note and note.lower() not in known and x.intent != "profile_update" \
                    and getattr(self._tl, "merged_text", None) != text \
                    and (new_level or not P.restates(prof, note)):
                # onboarding merged this message already; a note that says what the profile holds is not merged
                # again (fix pass 6, finding 88)
                self._merge_note(person, note, text, now)   # slice 6: merged into the profile
                said = None   # once per message
        self._tl.lang = it.lang
        # (checker of fix pass 6) a profile update carried with a request is that request's side effect (finding 88)
        self._tl.with_request = any(x.intent in REQUEST_INTENTS for x in [it] + ([it.also] if it.also else []))
        self._tl.made_pending = False
        self._tl.chained = False
        self._tl.hint = text          # the message itself, for what code reads from it (a length bound: "mini")
        self._tl.ran_more = False
        before = self.store.get_state(f"lastwrite:{h}")
        try:
            ref = self._dispatch_one(person, it, text, rules, pending, last, now)
        except BaseException:
            self._tl.hint = None
            raise
        if it.also is not None and it.also.intent == "more" and self._tl.ran_more:
            pass   # "too hard, something shorter": the feedback already sent the shorter one
        elif it.also is not None:
            first = self.store.get_state(f"lastwrite:{h}")
            first = None if first == before else first   # only a write this message made
            self._tl.chained = True
            try:
                ref = self._dispatch_one(person, it.also, text, self.store.rules(h), self._live_pending(h, now),
                                         self.store.last_answer(h), now) or ref
            finally:
                self._tl.chained = False
            self._join_writes(h, first, self.store.get_state(f"lastwrite:{h}"))
        self._tl.hint = None
        said = getattr(self._tl, "profile_said", None)
        if said:   # what changed in the profile is always said; here when no reply carried it
            self._tl.profile_said = None
            ref = self.send(h, said) or ref
        return ref

    def _help_text(self, h):
        """The help with the build (round 10, slice K) and, since the live check of 19 Nov (F11), one line on the
        apps and, only when the browser is on for this person, one on cancelling in it."""
        from .places import help_args
        # ---------- the merge of round 11: the help leads with asking the watch history (DESIGN 18) ----------
        from . import history, videoask
        person = self.store.person(h)
        lead = history.examples_block(self, person, self.clock()) if person else ""
        return T.help_full(config.BUILD, **help_args(self, h), history=lead, video_ask=videoask.on())
        # ---------- end the merge of round 11 ----------

    def _rule_in_view(self, h, last, number, rules):
        """True when rule `number` is the one the conversation is on: the last write started or changed it, or the
        last answer came from it (fix pass 6, checker's audit)."""
        r = by_number(rules, number)
        if r is None:
            return False
        lw = self.store.get_state(f"lastwrite:{h}") or {}
        ids = set()
        for w in (lw.get("undo") or {}).get("writes") or [lw]:
            u = w.get("undo") or {}
            ids.update(u.get("rule_ids") or ([u["rule_id"]] if u.get("rule_id") else []))
            ids.update(row["id"] for row in u.get("rows") or [] if isinstance(row, dict) and "id" in row)
        if last and last.get("rule_id"):
            ids.add(last["rule_id"])
        return r["id"] in ids

    def _sensitive_once(self, prefix=""):
        """The line that says a personal detail was left out: the first time in this message only (finding 38)."""
        if getattr(self._tl, "sens_said", False):
            return ""
        self._tl.sens_said = True
        return prefix + T.PROFILE_SENSITIVE

    def _merge_note(self, person, note, text, now):
        """A lasting fact said inside a request ("I'm vegetarian now, any dinner ideas?"): merged into the profile by
        the form call, and the line saying what changed rides on the reply. When the call fails or changes nothing,
        the note is kept as it is (as before)."""
        h = person["handle"]
        res = None
        said = P.level_stated(text)
        if said:
            # fix pass 6, live check of finding 88: a level the message states for a topic it names, read by code
            res = P.apply_merge(self.store, h, {"kind": "both", "levels": [{"topic": said[1], "level": said[2]}]},
                                text, side=True)
        rest = set(P.topic_words(note)) - P.LEVEL_WORDS - (set(P.topic_words(said[1])) if said else set())
        if (not said or rest) and not self._over_cap(person):
            # the form call only when the note says more than the level code read
            try:
                # fix pass 6, finding 88: the message is a request; only what a request may teach is applied
                more, _ = P.merge(self.store, h, text, side=True)
                if res and more:
                    more = dict(more, changes=res["changes"] + [c for c in more["changes"] if c not in res["changes"]],
                                skipped_sensitive=res["skipped_sensitive"] or more["skipped_sensitive"])
                res = more or res
            except Exception as e:  # noqa: BLE001
                self.store.add_run(handle=h, kind="profile_merge", status="error", error=type(e).__name__)
        if res and res["changes"]:
            self._tl.profile_said = T.profile_changed(res["changes"],
                                                      res["skipped_sensitive"] and self._sensitive_once())
            return
        from .interpret import own_words
        if not P.stated_sensitive(note) and own_words(note, text):
            # kept as it is only in the message's own words (finding 88)
            self.store.add_profile_note(h, note, at=now)

    def _profile_tail(self):
        """The profile line for a reply that carries it (once)."""
        said = getattr(self._tl, "profile_said", None)
        if not said:
            return ""
        self._tl.profile_said = None
        return "\n\n" + said

    def _join_writes(self, h, first, second):
        """Two writes of one message ("add milk and eggs", two reminders) are one write for 'undo'. Two writes of
        different kinds ("add milk to my list and pause the yoga one") are kept as both, and 'undo' reverses both
        (fix pass, finding 25)."""
        if not first or not second or first == second:
            return
        if first["kind"] != second["kind"] or first["kind"] not in ("todo_add", "rule_add"):
            parts = (first["undo"]["writes"] if first["kind"] == "multi" else [first]) + [second]
            self.store.set_state(f"lastwrite:{h}", {"kind": "multi", "say": first["say"] + " and " + second["say"],
                                                    "undo": {"writes": parts}, "at": second["at"]})
            return
        if first["kind"] == "todo_add":
            undo = {"ids": first["undo"]["ids"] + second["undo"]["ids"]}
        else:
            ids = (first["undo"].get("rule_ids") or [first["undo"]["rule_id"]]) + \
                (second["undo"].get("rule_ids") or [second["undo"]["rule_id"]])
            undo = {"rule_id": ids[0], "rule_ids": list(dict.fromkeys(ids))}
        self.store.set_state(f"lastwrite:{h}", dict(second, say=first["say"] + " and " + second["say"], undo=undo))

    def _dispatch_one(self, person, it, text, rules, pending, last, now):
        h = person["handle"]
        self.note(intent=it.intent)
        self._tl.msg_text = text   # round 7: "remind me about <name>" picks a thing of an items answer by its name
        if it.intent in ("profile_update", "chat") and getattr(self._tl, "merged_text", None) == text:
            # a setup answer the form call merged already: no second "Noted" and no small talk beside the setup's
            # own reply (fix pass 2, finding 42)
            return None
        if text in (getattr(self._tl, "merged_text", None), getattr(self._tl, "setup_text", None)) \
                and not getattr(self._tl, "chained", False) and (
                    it.intent == "chat" and getattr(self._tl, "setup_text", None) == text
                    or (it.intent == "confirm" and not (pending and pending["kind"] == "confirm_rule"))
                    or (it.intent == "decline" and not pending)):
            # fix pass 5, finding 86: the setup answers this message itself; a "yes" or "no" read from it with
            # nothing waiting for one, or small talk, gets no reply of its own ("I don't have anything waiting ...")
            return None
        chained = getattr(self._tl, "chained", False)
        if it.intent == "change_rule" and pending and pending["kind"] == "confirm_rule" and not chained:
            # fix pass 6, finding 89: with a preview waiting, a change that names no stored rule never lands on one;
            # the preview stays open
            r = self._pick_rule(rules, it.rule_number)
            if r is None or not names_rule(text, rules, self.store.rule_number(h, r["id"])):
                return self.send(h, T.WHICH_RULE)
        if pending and not chained and pending["kind"] == "clarify" and it.intent == "confirm" \
                and pending["payload"].get("question") == T.HOW_OFTEN_ASK:
            # fix pass 3, finding 66: a "yes" to "how often?" takes the default the question offered
            from .interpret import finish_all
            from .schema import Interpretation
            try:
                it = finish_all(Interpretation(intent="new_rule", spec=pending["payload"]["draft"], lang=it.lang),
                                now, person["timezone"])
                self.note(intent=it.intent)
            except ValueError:
                pass
        # round 9, slice B (DESIGN.md section 16.B, W5): "cancel my netflix subscription" read as a stop or pause of
        # rules never stops one; the cancel helper answers (and a waiting preview stays open)
        if it.intent in ("pause", "stop") and not T.ALL_RULES_SAID.search(text):
            ref = self.cancel_stop_guard(person, text, rules, now)
            if ref is not None:
                return ref
        if pending and not chained and (pending["kind"] == "clarify" or it.intent in ENDS_PENDING
                                        or (it.intent == "new_rule" and not it.edits_pending)):
            # mvp83 (app-branch F2): a rule the app shows as a card stays waiting through any other request
            # ("Not now" leaves it); only a new rule takes its place
            from . import brainwire as _BW
            if not (it.intent != "new_rule" and _BW.card_waits(self, h, pending)):
                self.store.clear_pending(h)  # a different request ends the open question; an answer uses it up
            if pending["kind"] == "clarify" and it.intent in ("new_rule", "change_rule"):
                text = pending["payload"].get("text", "") + " / " + text   # the rule keeps the whole request
            pending = None
        if it.intent in ("pause", "stop", "resume") and it.all_rules and len(rules) > 1 and not T.ALL_RULES_SAID.search(text):
            # (checker of fix pass 6) "stop the pasta one" read as all rules: the one rule the message names, only
            named = [k for k, _ in numbered(rules) if names_rule(text, rules, k)]
            if len(named) == 1:
                it.all_rules, it.rule_number = False, named[0]
        if it.intent in ("change_rule", "pause", "stop", "skip", "resume") and it.rule_number is not None \
                and not it.all_rules \
                and len(rules) > 1 and not names_rule(text, rules, it.rule_number) \
                and not self._rule_in_view(h, last, it.rule_number, rules) \
                and not (it.intent == "resume" and [r["id"] for r in rules if r["status"] == "paused"]
                         == [(by_number(rules, it.rule_number) or {}).get("id")]):
            # (checker of fix pass 6: resume too; the only paused rule needs no name)
            # fix pass 6, checker's audit: with several rules, a rule number the model filled alone (the message names
            # no rule, and it is not the rule just started, changed or sent) never changes or stops that rule
            return self.send(h, T.WHICH_RULE)
        if it.intent in ("unsupported", "chat", "help"):
            if it.intent == "unsupported":
                self.store.log_request(h, text, it.intent)
                if self.email_to_other(text, h):   # round 9, slice A (W2): an email to someone else is a draft card
                    ref = self.draft_from_request(person, text, now)
                    if ref is not None:
                        return ref
            # ---------- round 10, slice W (W7): the errand form, when every code read missed ----------
            if not chained:
                ref = self._errand(person, it, text, now)
                if ref is not None:
                    return ref
            # ---------- end round 10, slice W ----------
            if it.intent == "unsupported":
                if self.to_someone_else(text):   # sending to others stays out; offer to send it to them (section 11)
                    return self.send(h, T.EMAIL_ONLY_YOU)
                # fix pass 2, finding 62: never the model's own words for a request it would not do: code picks the
                # sentence (the model's "reply" is not shown)
                return self.send(h, T.unsupported_reply(text, it.reply, lang=it.lang))
            if it.intent == "chat" and it.reply and T.CHAT_CLAIM.search(it.reply):
                # round 9, slice A (W1): small talk never claims an outcome the bot cannot see ("I've sent ...")
                return self.send(h, T.CHAT_NO_CLAIM)
            # round 10, slice K: the help text ends with the build it runs
            return self.send(h, self._help_text(h) if it.intent == "help" and not it.reply else
                             (it.reply or self._help_text(h)))
        if it.intent == "confirm":
            if pending and pending["kind"] == "confirm_rule":
                return self._confirm(person, pending)
            return self.send(h, NOTHING_PENDING)  # never "OK!": they would think a rule had started
        if it.intent == "decline":
            if pending:
                self.store.clear_pending(h)
            return self.send(h, T.DECLINED)
        if it.intent == "new_rule":
            # round 8: on a day with nothing new, and "until I've done it", read by code from the whole request
            said = (pending["payload"].get("text", "") + " / " + text) if pending and it.edits_pending \
                and pending["kind"] == "confirm_rule" else text
            self._rule_words(it.spec, said)
            # ---------- round 10, slice G (G1): the person's own app named in their whole request ----------
            if pending and pending["kind"] == "confirm_rule" and pending["payload"].get("change_of"):
                it.edits_pending = False   # a change preview of a stored rule is never edited into a new rule
            place_note = self._place_note(person, said, it.spec)
            # ---------- end round 10, slice G ----------
            if it.spec.when.type in ("once", "on_request") or it.spec.content.source in ("note", "todos"):
                # one send at a stated time, a saved request, or a reminder in their own words: nothing from the
                # library repeats, so no preview is needed; the reply states what will happen and how to stop it
                if self._asks_first(h):   # mvp69: the app's Manual mode: no rule is made before their YES
                    return self._hold_rule(person, said, it.spec, now)
                self._tl.place_note = place_note   # round 10, slice G: said in the start line instead
                try:
                    return self._activate(person, text, it.spec)
                finally:
                    self._tl.place_note = None
            if pending and it.edits_pending and T.YES_WITH_EDIT.match(text):
                same = it.spec.stored()["content"] == RuleSpec.model_validate(pending["payload"]["spec"]).stored()["content"]
                self._tl.place_note = place_note   # round 10, slice G
                try:
                    ref = self._activate(person, pending["payload"]["text"] + " / " + text, it.spec, edited=True,
                                         preview_run=pending["payload"].get("run_id") if same else None)
                finally:
                    self._tl.place_note = None
                return self._activate_more(person, pending, ref)
            more = (pending["payload"].get("more") or []) if pending and pending["kind"] == "confirm_rule" else []
            if pending and it.edits_pending:  # keep the whole request, not only the edit
                text = pending["payload"]["text"] + " / " + text
            never = self._never_sends(person, it.spec, now)
            if never:  # no preview for a rule that would never send (its end has passed, or every moment is quiet)
                return self.send(h, never)
            joined = chained and pending and pending["kind"] == "confirm_rule" and getattr(self._tl, "made_pending", False)
            self._tl.auto_outside = False
            # review fix X7 (experience): a rule's preview, its start line and its timed sends are written in English
            # only (their timing words, the heads-up and the offer have no Spanish yet), so the preview's picks are
            # English too: never one reply in two languages
            lang, self._tl.lang = getattr(self._tl, "lang", None), None
            try:
                msg, run_id, n = self.run(person, it.spec, "preview", request_text=text)
            finally:
                self._tl.lang = lang
            offer = self._preview_supply(person, it.spec, text, run_id, now)
            if self._run_failed(run_id):  # no preview, so nothing to say yes to
                if not joined:
                    self.store.clear_pending(h)
                return self.send(h, msg, run_id)
            c = it.spec.content
            what = T.picks_for(c.count, c.goal)
            first = self._first_text(it.spec.when, person, now)
            if joined:   # "weekdays at 8 and weekends at 10": one YES starts both
                payload = dict(pending["payload"])
                payload["more"] = (payload.get("more") or []) + [{"text": text, "spec": it.spec.stored()}]
                self.store.set_pending(h, "confirm_rule", payload, at=datetime.fromisoformat(pending["at"]))
                tail = T.preview_also_tail(describe(it.spec.when), what, first)
                if place_note:   # round 10, slice G: the second rule's place is said too
                    tail += place_note.get("lines") or place_note.get("line") or ""
            else:
                info = getattr(self._tl, "run_info", None) or {}
                length_only = info.get("length_only") if info.get("run_id") == run_id and it.spec.when.repeating \
                    else None
                self.store.set_pending(h, "confirm_rule", {"text": text, "spec": it.spec.stored(), "run_id": run_id,
                                                           "more": more, "outside_offer": bool(offer[1]),
                                                           **({"length_only": length_only} if length_only else {})},
                                       at=self.clock())
                if length_only:   # fix pass 5, finding 87: "any length" or "include YouTube" may answer it
                    self.store.set_state(f"lengthout:{h}", {"run_id": run_id, "at": now_iso(self.clock())})
                self._tl.made_pending = True
                self._app_rule(h)   # mvp69: the app's Rules page shows it as waiting, with the chat it was asked in
                quiet_note = T.QUIET_EMPTY_NOTE if it.spec.when.if_empty == "quiet" else ""
                # ---------- round 10, slice G (G3): the app, the kind of thing, the list, the caps, then the YES ----
                grant_lines, grant_yes = "", ""
                if place_note and place_note["status"] == "grant":
                    grant_lines, grant_yes = place_note["lines"], place_note["yes"]
                tail = T.preview_tail(describe(it.spec.when), what, first,
                                      heads=(offer[0] or "") + quiet_note + grant_lines, offer=offer[1] or grant_yes)
                if place_note and place_note["status"] != "grant":
                    tail += place_note["line"]
                # ---------- end round 10, slice G ----------
                if more:
                    tail += " " + T.preview_more_note(len(more))
            w = it.spec.when
            if w.every_hours and w.window:  # more sends a day than the daily limit allows: the preview says so
                per_day = (int(w.window[1][:2]) * 60 + int(w.window[1][3:]) - int(w.window[0][:2]) * 60
                           - int(w.window[0][3:])) // (w.every_hours * 60) + 1
                if per_day > config.MAX_SCHEDULED_PER_DAY:
                    tail += T.daily_limit_note(config.MAX_SCHEDULED_PER_DAY)
            tail += self._do_note(it.spec) + self._not_yet_notes(it.spec)
            head = T.PREVIEW_HEAD if n else ""
            return self.send(h, head + msg + tail, run_id)
        if it.intent == "ask":
            from .answers import split_asks
            c = it.spec.content
            parts = split_asks(text, c.goal) if c.source == "library" and c.outside != "only" else None
            if parts:   # round 8, finding 95: several asks in one message, one labelled part each
                msg, run_id, _ = self.ask_parts(person, it.spec, text, parts)
            else:
                msg, run_id, _ = self.run(person, it.spec, "ask", request_text=text)
            return self.deliver(person, it.spec, msg + self._not_yet_notes(it.spec, sep="\n\n"), run_id, kind="ask",
                                request_text=text, after=self._profile_tail())
        if it.intent == "more":
            return self._more(person, it, text)
        if it.intent == "follow_up":
            if not last:
                return self.send(h, T.NOTHING_TO_FOLLOW_UP)
            from .followup import detail_kinds, pick_number
            kinds = detail_kinds(it.question or "", text)
            if kinds:   # the details of a pick already shown: answered directly, never "I recommend" (findings 4, 5)
                seen = self._answer_seen(h) or last
                n = it.pick_number or pick_number(text, len(seen["items"])) or 1
                return self._detail_answer(person, seen, kinds, n)
            from .followup import request_change
            change = request_change(it, text)
            if change is not None and self.store.get_state(f"lastspec:{h}"):
                # round 7, finding 92: "what about something that isn't a donut" changes the request: a new search
                return self._changed_request(person, it, text, last, change)
            # review fix X4 (experience): "the third one" after an answer with one pick is asked about first
            named = it.pick_number or pick_number(text, len(last["items"]))
            if named and not 1 <= named <= len(last["items"]):
                return self.send(h, T.which_pick(len(last["items"])))
            view = self.view(person["library"])
            cands = [c for c in (view.get(i) for i in last["items"]) if c]
            spec = self._spec_for_followup(last, it.question, it.avoid, h)
            known = self.store.get_state(f"lines:{h}", {}) or {}
            msg, run_id, n_picks = self.run(person, spec, "follow_up", request_text=it.question, cands_override=cands,
                                            known_lines=known)
            if not n_picks and cands and not self._run_failed(run_id):
                # a question about picks already shown that their own text does not answer ("is the second one
                # vegetarian?"): one line built by code naming the pick, and its link; never "nothing in your library"
                msg = self._cant_tell(person, last, named if named else (1 if len(last["items"]) == 1 else None))
                # ---------- round 11, slice Q: a YouTube pick may be asked itself (MVP_VIDEO_ASK=1 only) ----------
                from .videoask import offer
                msg = offer(self, person, last, named if named else (1 if len(last["items"]) == 1 else None),
                            it.question or text, msg, now)
                # ---------- end round 11, slice Q ----------
            return self.send(h, msg, run_id)
        if it.intent == "feedback":
            return self._feedback(person, it.feedback, it.pick_number, it=it, text=text)
        if it.intent == "list_rules":
            self.store.set_state(f"offers:{h}", None)   # (round 9 checks) a newer numbered list: no older menu's "2"
            return self.send(h, self._rules_text(person, rules))
        if it.intent in ("pause", "resume", "stop"):
            return self._manage(person, rules, it.intent, it.rule_number, it.all_rules, it.until, it.in_minutes)
        if it.intent == "change_rule":
            r = self._pick_rule(rules, it.rule_number)
            if not r:
                return self.send(h, T.WHICH_RULE)
            old = RuleSpec.model_validate(r["spec"])
            self._rule_words(it.spec, text, old=old)   # round 8: a changed rule keeps its own quiet and "until done"
            status, nxt = self._next_for(it.spec, person, now, r)
            if status == "done":  # a one-off time that has passed would end the rule without saying so
                return self.send(h, T.CHANGE_TIME_PASSED)
            if old.content.source in ("note", "todos"):
                # fix pass 6, finding 89: a reminder (an export reminder, their own words, their list) is never turned
                # into a search of the library; an export reminder keeps its words; only when it comes can change
                from .refresh import reminder_name
                if it.spec.content.source != old.content.source or (
                        old.content.source == "note" and reminder_name(old.content.text)
                        and it.spec.content.text != old.content.text
                        and it.spec.stored()["when"] == old.stored()["when"]):
                    # (checker of fix pass 6) a new time with the reminder's words copied loosely ("change 1 to every
                    # 6 weeks") still changes the time; the words stay the reminder's own (below)
                    return self.send(h, T.reminder_fixed(self.store.rule_number(h, r["id"])))
                it.spec.content = old.content.model_copy(deep=True) if old.content.source == "todos" \
                    or reminder_name(old.content.text) else it.spec.content
            # round 10, slice G (M-8): the rule keeps its place unless the change names another; its grant ends
            from .grants import on_change
            place_line = on_change(self.store, h, r["id"], old, it.spec, text, now)
            self._wrote(h, "rule_rows", f"changed rule \"{old.content.goal}\"", {"rows": self._rule_rows([r["id"]])})
            # fix pass 2, finding 51: the rule keeps the words it was made with (its outside search and its length
            # bound are read from them); the change is added after them, never in their place
            kept = (r.get("text") or "").strip()
            words = change_words(old, it.spec)
            if T.NO_LENGTH_LIMIT.search(text) and not T.NO_LENGTH_LIMIT.search(kept) and it.spec.content.source == "library":
                # fix pass 6, finding 89: "change 1 to any length": the rule's words lift its length bound
                from .interpret import length_only
                it.spec.content.criteria = [cr for cr in it.spec.content.criteria if not length_only(cr)]
                words = ", ".join(x for x in ["any length", words] if x)
            self.store.update_rule(r["id"], spec=it.spec.stored(),
                                   text=text if not kept else (kept if text in kept else f"{kept} / {text}"))
            self.store.set_slot(r["id"], nxt, status if r["status"] == "active" else r["status"])
            return self.send(h, T.changed(describe(it.spec.when), it.spec.content.goal, words)
                             + self._do_note(it.spec) + self._not_yet_notes(it.spec)
                             + self._email_ask(person, it.spec, now) + place_line)   # round 10, slice G
        if it.intent == "run_rule":
            r = self._pick_rule(rules, it.rule_number)
            if not r:
                return self.send(h, T.WHICH_RULE if rules else T.NO_RULES_ASK)
            spec = RuleSpec.model_validate(r["spec"])
            # review fix X1: "run 1" is read by code (no interpreter call), but its run searches and composes, so the
            # caps are checked here, before any paid call; a reminder or a kept answer costs nothing and still runs
            over = self._over_cap(person) if spec.content.source in ("library", "recent") else None
            if over:
                self.note(intent="over_cap")
                return self._limit_notice(person, over)
            msg, run_id, _ = self.run(person, spec, "manual", rule_id=r["id"], request_text=text)
            if it.skip_next and r["status"] == "active" and r["next_run_at"] and not self._run_failed(run_id):
                rows = self._rule_rows([r["id"]])
                self.store.skip(r["id"], count=1)  # "send Friday's one now": Friday's is not sent again
                # and this send counts as Friday's toward "3 times in all" (review fix S10)
                self.store.set_state(f"replaced:{r['id']}", (self.store.get_state(f"replaced:{r['id']}", 0) or 0) + 1)
                self._wrote(h, "rule_rows", "skipped the next send of a rule", {"rows": rows})
                up = self._upcoming(self.store.rule(r["id"]), person, now)
                msg += "\n\n" + (T.skipped_next(say_time(up, now, person["timezone"])) if up else T.SKIPPED_LAST)
                if up is None:
                    self.store.set_slot(r["id"], None, "done")
            return self.deliver(person, spec, msg, run_id, kind="manual", rule_id=r["id"], request_text=r.get("text"))
        if it.intent == "skip":
            r = self._pick_rule(rules, it.rule_number)
            if not r:
                return self.send(h, T.WHICH_RULE if rules else T.NO_RULES)
            if r["status"] != "active" or not r["next_run_at"]:
                return self.send(h, T.NO_SEND_COMING)
            self._wrote(h, "rule_rows", "skipped sends of a rule", {"rows": self._rule_rows([r["id"]])})
            return self._skip(person, r, it, now)
        if it.intent == "set_timezone":
            live = [r["id"] for r in self.store.rules(h, statuses=("active",))]
            self._wrote(h, "timezone", f"switched to {T.zone_name(it.timezone)} time",
                        {"timezone": person["timezone"], "revert_to": person.get("tz_revert_to"),
                         "revert_at": person.get("tz_revert_at"), "rows": self._rule_rows(live),
                         "todos": [{"id": t["id"], "due_at": t["due_at"]} for t in self.store.todos(h)
                                   if t.get("due_at") and not t.get("reminded_at")]})
            back = resolve_until(it.until, None, now, it.timezone) if it.until else None
            if back is not None and back <= now:
                back = None
            # "I'm in Chicago until Sunday": code switches back then (to the zone they had before any temporary one)
            home = (person.get("tz_revert_to") or person["timezone"]) if back else None
            self._move_timezone(h, it.timezone, now, revert_to=home, revert_at=back)
            local = now.astimezone(ZoneInfo(it.timezone)).strftime("%-I:%M%p").lower()
            msg = T.timezone_set(it.timezone, local)
            if back:
                msg += T.timezone_back(home, say_time(back, now, it.timezone))
            # a one-off time that, read in the new zone, has already passed ends its rule: the reply says so
            ended = [RuleSpec.model_validate(r["spec"]).content.goal for r in map(self.store.rule, live)
                     if r and r["status"] == "done"]
            if ended:
                msg += T.ended_by_move(ended)
            return self.send(h, msg)
        if it.intent == "delete_data":
            self.store.set_pending(h, "confirm_delete", {}, at=self.clock())
            from .places import delete_data_line   # round 9, slice D (C3): the Mac stops; what it added stays there
            return self.send(h, T.DELETE_ASK + delete_data_line(self.store, h))
        if it.intent == "set_quiet_hours":
            return self._set_quiet(person, it, now)
        if it.intent == "snooze":
            return self._snooze(person, it, now)
        if it.intent == "clarify":
            # the half-built form is kept; the next message completes it (the interpreter sees both)
            self.store.set_pending(h, "clarify", {"text": text, "question": it.question, "draft": it.draft,
                                                  "intent": "change_rule" if it.rule_number else "new_rule",
                                                  "rule_number": it.rule_number}, at=self.clock())
            return self.send(h, T.clarify_ask(it.question))
        if it.intent == "undo":
            return self._undo(person, now)
        if it.intent == "todo_add":
            return self._todo_add(person, it, now)
        if it.intent == "todo_list":
            return self._todo_list(person, it, now)
        if it.intent in ("todo_done", "todo_remove", "todo_due"):
            return self._todo_change(person, it, now)
        if it.intent == "act_on_last":
            return self._act_on_last(person, it, text, now)
        if it.intent == "set_email":
            return self.set_email_from(person, it.email, text, now)
        if it.intent == "library_stats":
            return self._library_stats(person, it)
        if it.intent == "profile_update":
            return self._profile_update(person, text, now)
        if it.intent == "library_status":
            from .refresh import library_status
            # "how do I export?", "how do I get my new saves in?": the steps too (findings 43 and 60)
            return self.send(h, library_status(self, person, now, steps=bool(HOW_EXPORT.search(text))))
        if it.intent == "profile_show":
            return self.send(h, P.show_text(P.get(self.store, h), now))
        return self.send(h, self._help_text(h))   # round 10, slice K: with the build

    def _profile_update(self, person, text, now):
        """'I'm past beginner at Blender now', 'I have an air fryer', 'stop guessing my level': the form call fills
        the profile form, code applies it, and the reply says what changed. If nothing could be applied, their words
        are kept as a note (as before)."""
        h = person["handle"]
        res = None
        side = getattr(self._tl, "with_request", False) and not P.STANDING.search(text)
        try:
            # (checker of fix pass 6) carried with a request, only what a request may teach is applied, unless the
            # message says it is standing ("from now on")
            res, _ = P.merge(self.store, h, text, side=side)
        except Exception as e:  # noqa: BLE001
            self.store.add_run(handle=h, kind="profile_merge", status="error", error=type(e).__name__)
        if res and res["changes"]:
            return self.send(h, T.profile_changed(res["changes"], res["skipped_sensitive"] and self._sensitive_once()))
        note = " ".join(text.split())[:300]
        if side:
            return None   # the request's own reply says the rest; its words are not a note about them
        if P.one_time(text):
            # (checker of fix pass 6) "no YouTube this time": a limit on one request, not a standing preference; nothing
            # is stored and the reply never says "Noted" (carried with the request itself: nothing more is said)
            return None if getattr(self._tl, "chained", False) else self.send(h, T.ONE_TIME_ONLY)
        if P.stated_sensitive(note):
            return self.send(h, self._sensitive_once() or T.PROFILE_NOTED)
        if note.lower() not in {n.lower() for n in self.store.profile_notes(h)}:
            self.store.add_profile_note(h, note, at=now)
        return self.send(h, T.PROFILE_NOTED)

    # ---------- helpers for the slice-2 intents ----------
    def _first_text(self, when, person, now):
        """The first send, in words, for a preview: a clock time; a day and the window for a window rule; nothing for
        random moments, which are never shown in advance."""
        if when.type == "random":
            return None
        nxt = next_run(when, person["timezone"], now, anchor=now, quiet=self.store.quiet(person["handle"]))
        if nxt is None:
            return None
        if when.window and not when.every_hours:
            day = say_time(nxt, now, when.tz or person["timezone"]).split(" at ")[0]
            return f"{day}, between {t12(when.window[0])} and {t12(when.window[1])}"
        return say_time(nxt, now, when.tz or person["timezone"])

    @staticmethod
    def _not_yet_notes(spec, sep=" "):
        """One honest line when a spec asks for something that comes in a later slice. None is left: outside picks
        (slice 5) say in the answer itself when they cannot be served."""
        notes = []
        return (sep + " ".join(notes)) if notes else ""

    def _rule_rows(self, ids):
        cols = "id, text, spec, status, next_run_at, slot_at, paused_until, skip_count, skip_dates"
        return [self.store.one(f"SELECT {cols} FROM rules WHERE id=?", (i,)) for i in ids]

    def _restore_rows(self, rows):
        for row in rows:
            self.store.x("UPDATE rules SET text=?, spec=?, status=?, next_run_at=?, slot_at=?, paused_until=?, "
                         "skip_count=?, skip_dates=? WHERE id=?",
                         (row["text"], row["spec"], row["status"], row["next_run_at"], row["slot_at"],
                          row["paused_until"], row["skip_count"], row["skip_dates"], row["id"]))

    def _set_quiet(self, person, it, now):
        """'No messages before 10am' changes the everyday block; a block with days ('not during class 9 to 3 on
        weekdays') is added beside it (up to 4). Random and window sends move out of the new quiet hours."""
        h = person["handle"]
        old = self.store.quiet(h)
        if it.clear:
            blocks = None
        elif it.days:
            if not (it.start and it.end):
                return self.send(h, T.QUIET_NEEDS_BOTH)
            blocks = [b for b in old if b.get("days") != it.days] + [{"start": it.start, "end": it.end, "days": it.days}]
        else:
            every = next((b for b in old if not b.get("days")), {"start": "22:00", "end": "08:00"})
            new = {"start": it.start or every["start"], "end": it.end or every["end"]}
            blocks = [b for b in old if b.get("days")] + [new]
        try:
            self.store.set_quiet(h, blocks)
        except ValueError:
            return self.send(h, T.QUIET_INVALID)
        moved = [r for r in self.store.rules(h, statuses=("active",))
                 if RuleSpec.model_validate(r["spec"]).when.type == "random" or RuleSpec.model_validate(r["spec"]).when.window]
        self._wrote(h, "quiet", "changed the quiet hours", {"quiet": old, "rows": self._rule_rows([r["id"] for r in moved])})
        ended = []
        for r in moved:   # moments drawn inside the new quiet hours are redrawn
            spec = RuleSpec.model_validate(r["spec"])
            status, nxt = self._next_for(spec, person, now, r)
            self.store.set_slot(r["id"], nxt, status)
            if status == "done":   # its hours are now all quiet: the rule ends, and the reply says so
                ended.append(spec.content.goal)
        tail = T.quiet_ended(ended) if ended else ""
        if blocks is None:
            return self.send(h, T.QUIET_RESET + tail)
        return self.send(h, T.quiet_set(T.quiet_words(self.store.quiet(h))) + tail)

    def _snooze(self, person, it, now):
        h = person["handle"]
        old = person.get("snooze_until")
        if it.clear:
            if not old or datetime.fromisoformat(old) <= now:
                return self.send(h, T.SNOOZE_NONE)
            self.store.set_snooze(h, None)
            self._wrote(h, "snooze", "turned timed messages back on", {"snooze": old})
            return self.send(h, T.SNOOZE_CLEARED)
        until = resolve_until(it.until, it.in_minutes, now, person["timezone"])
        if until is None or until <= now:
            return self.send(h, T.SNOOZE_PASSED)
        self.store.set_snooze(h, until)
        self._wrote(h, "snooze", f"paused timed messages until {say_time(until, now, person['timezone'])}",
                    {"snooze": old})
        return self.send(h, T.snoozed(say_time(until, now, person["timezone"])))

    def _undo(self, person, now):
        """Reverses the last write within 10 minutes: a to-do added, ticked off, removed or given a time; a rule
        started, changed, paused, resumed, stopped or skipped; quiet hours; a snooze; a time zone."""
        h = person["handle"]
        ref = self.draft_undo(person, now)   # round 9, slice A (W4): an email waiting in its hold is stopped first
        if ref is not None:
            return ref
        lw = self._last_write(h, now)
        # ---------- round 10, slice Y: the last YouTube change (7 days for an unsubscribe, 24 hours for a playlist),
        # when it is newer than the person's own last write and than a rule's last adds (merge of round 10) ----------
        from . import ytreads
        from .grants import rule_write
        rw = rule_write(self.store, h, now)
        if ytreads.undo_due(self, h, now, lw) and (not rw or ytreads.undo_due(self, h, now, rw)):
            return self.send(h, ytreads.undo(self, person, now))
        # ---------- end round 10, slice Y ----------
        # ---------- round 10, slice G (G5): a rule's last adds to an app, for 24 hours; the person's own writes of
        # the last 10 minutes come first, and a newer timed write too
        from .grants import rule_write, undo_write
        rw = rule_write(self.store, h, now)
        if rw and (not lw or (lw.get("key", "").startswith("lastwrite_timed") and rw["at"] >= lw["at"])):
            self.store.set_state(f"lastwrite_rule:{h}", None)
            self.note(intent="grant_undo")
            return self.send(h, undo_write(self, h, rw, now))
        # ---------- end round 10, slice G ----------
        if not lw:
            return self.send(h, T.NOTHING_TO_UNDO)
        self.store.set_state(lw.get("key") or f"lastwrite:{h}", None)
        if lw["kind"] == "placed":   # round 9, slice D (C3): what the last yes added on the Mac, taken out there
            from .places import undo_text
            return self.send(h, undo_text(self, h, lw["undo"], now))
        writes = lw["undo"]["writes"] if lw["kind"] == "multi" else [lw]
        said = [x for x in (self._undo_one(h, w, now) for w in reversed(writes)) if x]   # the last write first
        if not said:
            final = [w["say"] for w in writes if w["kind"] == "final"]
            return self.send(h, T.cant_undo(" or ".join(dict.fromkeys(final))) if final else T.NOTHING_TO_UNDO)
        # round 9, slice C (W8): what came with it and cannot be taken back (a calendar link) is said, not left out
        kept = list(dict.fromkeys(w["say"] for w in writes if w["kind"] == "final"))
        tail = (" " + T.undo_kept(" or ".join(kept))) if kept else ""
        return self.send(h, T.undone("; ".join(reversed(said))) + tail)

    def _undo_one(self, h, lw, now):
        """Reverses one write; returns what was undone, in words (or None)."""
        k, u = lw["kind"], lw["undo"]
        if k == "todo_add":
            for i in u["ids"]:
                self.store.update_todo(i, removed_at=now_iso(now))
            return f"I took {'that' if len(u['ids']) == 1 else 'those'} off your list ({lw['say']})"
        if k in ("todo_done", "todo_remove"):
            for i in u["ids"]:
                self.store.update_todo(i, **{u["col"]: None})
            return "it's back on your list"
        if k == "todo_due":
            for row in u["rows"]:
                # round 8: a to-do moved after its overdue nudge gets that nudge back, so it is never nudged twice
                self.store.update_todo(row["id"], due_at=row["due_at"], reminded_at=row["reminded_at"],
                                       **({"overdue_at": row["overdue_at"]} if "overdue_at" in row else {}))
            return "the reminder is off"
        if k == "rule_add":
            ids = u.get("rule_ids") or [u["rule_id"]]
            goals = []
            for i in ids:
                r = self.store.rule(i)
                self.store.set_slot(i, None, "stopped")
                self.store.end_grants(h, rule_id=i, reason="rule_stopped", at=now)   # round 10, slice G
                goals.append(RuleSpec.model_validate(r["spec"]).content.goal if r else "that rule")
            if len(goals) == 1:
                return f"I stopped the rule I just started, \"{goals[0]}\""
            return "I stopped the rules I just started, " + ", ".join(f"\"{g}\"" for g in goals)
        if k == "rule_rows":
            self._restore_rows(u["rows"])
            goals = ", ".join(RuleSpec.model_validate(json.loads(row["spec"])).content.goal for row in u["rows"])
            return f"\"{goals}\" is back as it was"
        if k == "quiet":
            self.store.set_quiet(h, u["quiet"])
            self._restore_rows(u.get("rows") or [])   # random and window moments as they were drawn before
            return "your quiet hours are back as they were"
        if k == "snooze":
            back = datetime.fromisoformat(u["snooze"]) if u.get("snooze") else None
            self.store.set_snooze(h, back)
            return "timed messages are back as they were"
        if k == "timezone":
            at = datetime.fromisoformat(u["revert_at"]) if u.get("revert_at") else None
            self._move_timezone(h, u["timezone"], now, revert_to=u.get("revert_to"), revert_at=at)
            self._restore_rows(u.get("rows") or [])   # the sends as they were before the switch
            for t in u.get("todos") or []:   # and the to-do reminders (review fix S6)
                row = self.store.todo(t["id"])
                if row and not row.get("reminded_at"):
                    self.store.update_todo(t["id"], due_at=t["due_at"])
            return f"I'm back on {T.zone_name(u['timezone'])} time"
        if k == "mailbox_draft":   # round 9, slice A (A5): the draft the bot put in their Drafts folder
            return self.mailbox_undraft(h, u)
        return None

    def _spec_for_followup(self, last, question, avoid=(), handle=None):
        """The follow-up's spec. What the person ruled out before ("no cream") and in this question ("any without
        cheese?") is carried into it, so code rechecks it."""
        earlier = (self.store.get_state(f"lastspec:{handle}") or {}).get("spec", {}).get("content", {}).get("avoid") or []
        avoid = list(dict.fromkeys([*avoid, *earlier]))[:8]
        prev = None
        if last.get("rule_id"):
            r = self.store.rule(last["rule_id"])
            prev = RuleSpec.model_validate(r["spec"]) if r else None
        extract = prev.content.extract if prev else (["ingredients"] if T.RECIPE_WORDS.search(question) else [])
        return RuleSpec.model_validate({"when": {"type": "now"}, "content": {
            "goal": question[:200], "searches": [question[:120]], "count": min(3, len(last["items"])) or 1,
            "extract": extract, "avoid": avoid, "exclude_sent": False}})

    def _outside_serves(self, person, spec, text, now):
        """True when new videos from YouTube can come with this rule's sends now (a key, the route on, words to search
        with, quota left): only then may a preview or a start line say so."""
        try:
            return bool(self._outside().available(person["handle"], spec, [text or ""], now=now))
        except Exception:  # noqa: BLE001
            return False

    def _preview_supply(self, person, spec, text, run_id, now):
        """(heads-up, offer) for a repeating library rule's preview (findings 19 and 26): how many fitting items code
        saw (clear and close, from the composer's verdicts), said when under 3; and, when YouTube can serve it, the
        offer to include new videos from there (YES then stores outside "some")."""
        info = getattr(self._tl, "run_info", None) or {}
        c = spec.content
        if c.source != "library" or not spec.when.repeating or info.get("run_id") != run_id \
                or spec.when.type == "new_items":   # review fix X8: it sends what they save next, so it never runs dry
            return "", ""
        if c.outside in ("some", "only") and self._outside_serves(person, spec, text, now):
            # fix pass 4, finding 77: new videos from YouTube come with each send, so it never runs dry: said instead
            # (checker: only while YouTube can serve it; else the preview has already said it cannot)
            return (T.OUTSIDE_RULE_NOTE if c.outside == "some" else T.OUTSIDE_RULE_ONLY), ""
        supply = info.get("n_clear", 0) + info.get("n_close", 0)
        # fix pass 4, finding 77: the composer gives verdicts only for the few it shows (one or two for a rule that
        # sends one), so the estimate is the ranked list the rule draws from, by the kind and the topic words
        supply = max(supply, info.get("n_supply") or 0)
        # fewer than 3 that fit BEYOND the pick this preview shows: the rule would run dry within a few sends
        low = supply - min(supply, info.get("n_picks", 0)) < 3
        shown = bool(getattr(self._tl, "auto_outside", False))
        # review fix X10 (experience): with no clear fit, the count is of the ones that come close, as the label says
        heads = (T.supply_note(supply) if info.get("n_clear", 0) else T.supply_note_close(supply)) if low else ""
        offer = ""
        if (low or shown) and c.outside == "none":
            try:
                ok = shown or self._outside().available(person["handle"], spec, [text], now=now)
            except Exception:  # noqa: BLE001
                ok = False
            if ok:
                offer = T.outside_offer(describe(spec.when), shown=shown)
        return heads, offer

    def _confirm(self, person, pending):
        h = person["handle"]
        pl = pending.get("payload") or {}
        if pending["kind"] == "confirm_rule" and pl.get("page") and not pl.get("seen"):
            # mvp70 (A-036): made on the Rules page, so its preview has been shown to nobody. A YES in a chat shows
            # it and waits for the next YES; the page's own Start must say the preview was shown (rules_port).
            self.store.set_pending(h, "confirm_rule", dict(pl, seen=True), at=datetime.fromisoformat(pending["at"]))
            return self.send(h, T.page_preview(pl.get("preview") or ""))
        self.note(intent="confirm")
        self.store.clear_pending(h)
        self._tl.draft_at = pending.get("at")   # mvp69: the app's note of this draft goes to the rule it becomes
        try:
            return self._confirmed(person, pending)
        finally:
            self._tl.draft_at = None

    def _confirmed(self, person, pending):
        h = person["handle"]
        if pending["kind"] == "confirm_rule" and EXPORT_REMINDER.match(str(pending["payload"].get("text") or "")):
            self._tl.join_write = True
            try:   # only export reminders: one line for all of them (finding 44)
                return self._start_export_reminders(person, [pending["payload"]] +
                                                    list(pending["payload"].get("more") or []))
            finally:
                self._tl.join_write = False
        # ---------- round 10, slice G: the YES to a change preview of a stored rule (its place and grant) ----------
        if pending["kind"] == "confirm_rule" and pending["payload"].get("change_of") and pending["payload"].get("page"):
            why = self.page_change_yes(person, pending["payload"])     # mvp84: a change made on the rule's page
            return self.send(h, why or T.PAGE_CHANGE_DONE)
        if pending["kind"] == "confirm_rule" and pending["payload"].get("change_of"):
            from .grants import change_yes
            return self.send(h, change_yes(self, person, pending["payload"], self.clock()))
        # ---------- end round 10, slice G ----------
        if pending["kind"] == "confirm_rule":
            spec = RuleSpec.model_validate(pending["payload"]["spec"])
            if pending["payload"].get("outside_offer") and spec.content.outside == "none":
                spec.content.outside = "some"   # the YES answers the offer too: new videos from YouTube as well
            self._tl.length_only = pending["payload"].get("length_only")
            try:
                ref = self._activate(person, pending["payload"]["text"], spec,
                                     preview_run=pending["payload"].get("run_id"))
            finally:
                self._tl.length_only = None
            return self._activate_more(person, pending, ref)
        if pending["kind"] == "confirm_delete":
            # review fix PRIV-5: the inbox folder (raw exports, the failed ones too) goes with the rows; every library
            # that was theirs is named in the deletion line for a founder to remove, and so are ledger rows written
            # with their handle before the ledger used a hashed ref. One deletion list per store (PRIV-3).
            from . import llm
            from .refresh import forget_inbox
            from .export import forget_exports   # round 8, slice B: the export folders go too
            forget_exports(h)
            # ---------- round 10, slice Y: Google's access to their YouTube is ended too (best effort) ----------
            from . import yt_auth
            yt_auth.forget(h)
            # ---------- end round 10, slice Y ----------
            from . import tokens   # round 10, slice K: the person's sealed sign-ins go too
            # ---------- merge of round 10: a sign-in made through an app's own server (slice C) is revoked at the
            # server first (RFC 7009), every standing yes (slice G) ends, then the sealed files go ----------
            revoke_failed = []
            try:
                from . import oauth
                from .mcp_mappings import SERVERS
                oauth.drop_pending(h)
                for key in tokens.connectors_of(h):
                    if key in SERVERS and not oauth.revoke(h, key):
                        revoke_failed.append(SERVERS[key].get("app") or key)
            except Exception:  # noqa: BLE001 - deleting never stops on a server that cannot be reached
                pass
            self.store.end_grants(h, reason="deleted", at=self.clock())
            # ---------- end merge of round 10 ----------
            tokens.delete_all(h)
            from .browser import forget as forget_browser   # round 10, slice V: an open browser of theirs is closed
            forget_browser(self, h)
            inbox_left = forget_inbox(self.store, h)
            gone = self.store.delete_person_data(h)
            line = {"handle": h, "library": person["library"], "libraries": gone["libraries"], "at": now_iso()}
            if inbox_left:
                line["inbox_left"] = inbox_left
            old_rows = llm.rows_naming(h)
            if old_rows:
                line["ledger_rows_with_handle"] = old_rows
            self.store.add_deletion(line)
            # sent through the channel directly, so nothing new is recorded about the person
            return self.channel.send(h, T.DELETED + "".join(" " + T.mcp_revoke_failed(a) for a in revoke_failed))
        return None

    def _activate_more(self, person, pending, ref):
        """A second rule shown in the same preview starts with the same YES; 'undo' then stops both. Export
        reminders started this way are said in one line together (finding 44)."""
        self._tl.join_write = True
        exports = []
        try:
            for extra in pending["payload"].get("more") or []:
                if EXPORT_REMINDER.match(str(extra.get("text") or "")):
                    exports.append(extra)
                    continue
                ref = self._activate(person, extra["text"], RuleSpec.model_validate(extra["spec"])) or ref
            if exports:
                ref = self._start_export_reminders(person, exports) or ref
        finally:
            self._tl.join_write = False
        return ref

    def _start_export_reminders(self, person, entries, say=True):
        """The export reminders a YES started, said in one line: 'Done. Next Instagram reminder 10 December, next
        YouTube one 12 January.' (finding 44: never their whole text)."""
        h, tz = person["handle"], person["timezone"]
        now = self.clock()
        nexts = []
        for e in entries:
            spec = RuleSpec.model_validate(e["spec"])
            rule_id = self.store.add_rule(h, e["text"], spec.stored(), "active", None, created_at=now_iso(now))
            nxt = next_run(spec.when, tz, now, anchor=now, seed=rule_id, quiet=self.store.quiet(h))
            if nxt is None:
                self.store.set_slot(rule_id, None, "done")
                continue
            self.store.set_slot(rule_id, now_iso(nxt), "active")
            self._wrote_rule(h, f"started the {EXPORT_REMINDER.match(e['text']).group(1)} export reminder", rule_id)
            nexts.append((EXPORT_REMINDER.match(e["text"]).group(1), nxt.astimezone(ZoneInfo(tz))))
        if not say:   # the caller says it with its own reply (review fix X6, experience)
            return T.export_started(nexts) if nexts else ""
        return self.send(h, T.export_started(nexts)) if nexts else None

    def _wrote_rule(self, h, say, rule_id):
        """The last write for 'undo': a rule started (with the rules the same YES started before it)."""
        ids, says = [rule_id], [say]
        if getattr(self._tl, "join_write", False):
            prev = self.store.get_state(f"lastwrite:{h}") or {}
            if prev.get("kind") == "rule_add":
                ids = (prev["undo"].get("rule_ids") or [prev["undo"]["rule_id"]]) + ids
                says = [prev["say"]] + says
        self._wrote(h, "rule_add", " and ".join(says), {"rule_id": ids[0], "rule_ids": ids})

    def _activate(self, person, text, spec, edited=False, preview_run=None):
        h = person["handle"]
        if not getattr(self._tl, "chained", False):   # the second request of a message keeps the first one's preview
            self.store.clear_pending(h)
        now = self.clock()
        tz = person["timezone"]
        c = spec.content
        avoid = T.avoid_clause(c.avoid)
        what = T.picks_for(c.count, c.goal) + avoid
        if spec.when.type in ("on_request", "new_items"):
            rule_id = self.store.add_rule(h, text, spec.stored(), "active", None, created_at=now_iso(now))
            self._wrote_rule(h, f"saved a rule, \"{c.goal}\"", rule_id)
            self._app_rule(h, rule_id)   # mvp69
            n = self.store.rule_number(h, rule_id)
            from .followup import trigger_word
            start = T.new_items_started(describe(spec.when), what, n) if spec.when.type == "new_items" else \
                T.saved_rule(n, what, trigger_word(text))   # review fix X8 (experience): it runs when they save something, not on request
            return self.send(h, start + self._do_note(spec) + self._not_yet_notes(spec)
                             + self._email_ask(person, spec, now) + self._grant_on_start(person, spec, rule_id, n, now))
        quiet = self.store.quiet(h)
        never = self._never_sends(person, spec, now)
        if never:
            return self.send(h, never)
        # random and window moments are seeded with the rule's id, so the slot is worked out once the rule has one
        rule_id = self.store.add_rule(h, text, spec.stored(), "active", None, created_at=now_iso(now))
        nxt = next_run(spec.when, tz, now, anchor=now, seed=rule_id, quiet=quiet)
        if nxt is None:  # nothing is left of this period's random sends and the rule ends with it
            self.store.set_slot(rule_id, None, "done")
            return self.send(h, T.TIME_PASSED)
        self.store.set_slot(rule_id, now_iso(nxt), "active")
        self._wrote_rule(h, f"started a rule, \"{c.goal}\" ({describe(spec.when)})", rule_id)
        self._app_rule(h, rule_id)   # mvp69
        if preview_run:  # the preview's picks count as sent by this rule, so its first send is something new
            self.store.x("UPDATE deliveries SET rule_id=? WHERE run_id=? AND handle=?", (rule_id, preview_run, h))
            shown = self.store.get_state(f"outside_shown:{h}", {}) or {}
            if shown.get(f"preview:{preview_run}"):   # finding 33: so are the preview's videos from YouTube
                box = shown.setdefault(f"rule:{rule_id}", {})
                box.update(shown.pop(f"preview:{preview_run}"))
                self.store.set_state(f"outside_shown:{h}", shown)
            # 👍, 👎 and "more like 2" given on the preview belong to the rule it became
            self.store.x("UPDATE feedback SET rule_id=? WHERE handle=? AND rule_id IS NULL AND item_id IN "
                         "(SELECT item_id FROM deliveries WHERE run_id=?)", (rule_id, h, preview_run))
        n = self.store.rule_number(h, rule_id)
        first = say_time(nxt, now, spec.when.tz or tz)
        notes = self._limit_note(h, spec, rule_id) + self._do_note(spec) + self._not_yet_notes(spec) \
            + self._email_ask(person, spec, now) + (T.QUIET_EMPTY_NOTE if spec.when.if_empty == "quiet" else "")
        notes += self._grant_on_start(person, spec, rule_id, n, now)   # round 10, slice G (G2)
        if c.source == "note":   # a reminder in their own words
            if spec.when.type == "once":
                return self.send(h, T.reminder_once(first, c.text, n) + notes)
            return self.send(h, T.reminder_started(describe(spec.when), c.text, self._first_text(spec.when, person, now)
                                                   if spec.when.type != "random" else None, n) + notes)
        if c.source == "todos":
            if spec.when.type == "once":
                return self.send(h, T.todos_once(first, n) + notes)
            return self.send(h, T.todos_rule_started(describe(spec.when), self._first_text(spec.when, person, now)
                                                     if spec.when.type != "random" else None, n) + notes)
        if spec.when.type == "once":
            return self.send(h, T.once_set(first, what, n) + notes)
        if spec.when.type == "random" or spec.when.window:
            first = None  # random moments are never shown in advance
        if c.source == "library" and c.outside in ("some", "only") and spec.when.repeating \
                and self._outside_serves(person, spec, text, now):
            # fix pass 4, finding 77: where its picks come from, said when it starts too
            notes = (T.OUTSIDE_RULE_NOTE if c.outside == "some" else T.OUTSIDE_RULE_ONLY) + notes
        length_only = getattr(self._tl, "length_only", None)
        if length_only and c.source == "library" and spec.when.repeating and c.outside == "none":
            # fix pass 5, finding 87: every pick will be longer than asked; the two ways out, said when it starts
            notes = T.length_way_out(length_only) + notes
            self.store.set_state(f"lengthout:{h}", {"rule_id": rule_id, "at": now_iso(now)})
        return self.send(h, T.rule_started(edited, describe(spec.when), c.goal, avoid, first) + notes)

    # ---------- mvp69 (step 5): the app's permission mode, and what the app's Rules page is told ----------
    def _asks_first(self, h):
        """True in a turn of the app sent in its Manual mode: a rule that would start at once (a one-off, a reminder
        in their own words) waits for a YES too. A repeating rule over the library waits for its confirmed preview
        in every mode, as before."""
        return ((getattr(self, "app_scope", None) or {}).get(h) or {}).get("permission") == "manual"

    def _hold_rule(self, person, text, spec, now):
        h = person["handle"]
        never = self._never_sends(person, spec, now)
        if never:
            return self.send(h, never)
        self.store.set_pending(h, "confirm_rule", {"text": text, "spec": spec.stored(), "run_id": None, "more": [],
                                                   "held": True}, at=now)
        self._tl.made_pending = True
        self._app_rule(h)
        return self.send(h, self._held_line(person, spec, now))

    def _held_line(self, person, spec, now, ask=True):
        """What a rule that needs no preview would do, in one line (`ask`: with the YES it waits for)."""
        h, c = person["handle"], spec.content
        if c.source == "note":
            what = f"a reminder, \"{c.text}\""
        elif c.source == "todos":
            what = "your open to-dos"
        else:
            what = T.picks_for(c.count, c.goal) + T.avoid_clause(c.avoid)
        if spec.when.type == "once":
            nxt = next_run(spec.when, person["timezone"], now, anchor=now, quiet=self.store.quiet(h))
            when = say_time(nxt, now, spec.when.tz or person["timezone"]) if nxt else describe(spec.when)
        elif spec.when.type == "on_request":
            when = "when you ask for it"
        else:
            when = describe(spec.when)
        return T.held_rule(what, when, ask)

    def rule_from_page(self, person, text, when, change_of=None):
        """mvp70 (A-036): a rule made on the app's Rules page. The interpreter compiles what it sends from `text`
        (never a code-read helper: nothing the text says is done); code sets the time from the page's own editor
        (`when`, a stored When). It then waits for its YES like any other, with its preview held for the page to
        show. -> {"preview": text}, or {"error": words, "status": n} with nothing written."""
        from .interpret import finish_all
        from .schema import Interpretation, When
        h, now = person["handle"], self.clock()
        if not person.get("consent_version") or person.get("paused"):
            return {"error": "Set up the assistant in a chat first.", "status": 409}
        if self._over_cap(person):
            return {"error": "Today's limit is reached. Try again tomorrow.", "status": 429}
        waiting = self._live_pending(h, now)
        if waiting and waiting["kind"] != "confirm_rule":   # a question of theirs is open in a chat: never dropped
            return {"error": "Something is waiting for your answer in a chat. Answer it there first.", "status": 409}
        base = None
        if change_of is not None:
            # mvp84 (app-branch R-B4): a change of a started rule's words or time, from its page. It is read and
            # previewed like a new rule, and the rule runs as it was until the person starts the change.
            old = self.store.rule(change_of)
            if not old or old["handle"] != h or old["status"] not in ("active", "paused"):
                return {"error": "No such rule.", "status": 404}
            if waiting and waiting["payload"].get("change_of") != change_of:
                return {"error": "Another rule is waiting for its start. Start it or drop it first.", "status": 409}
            base = old["spec"]
        rules = self.store.rules(h)
        try:
            it, _ = interpret(text, person, rules, None, None, now, about=P.about_lines(self.store, h, text),
                              store=self.store, shown=for_interpreter(text))
            it = profile_guard(it, text, P.get(self.store, h), None, rules)
            it = recap_rule(it, text, rules)
        except Exception as e:  # noqa: BLE001
            self.store.add_run(handle=h, kind="interpret", status="error", error=type(e).__name__)
            if budget_stop(e):
                return {"error": "Today's limit is reached. Try again tomorrow.", "status": 429}
            print(failure_line("reading a rule from the page", e), file=sys.stderr)
            return {"error": "That could not be read just now. Try again in a moment.", "status": 502}
        if it.intent == "library_stats":
            return {"error": "A question about your history cannot be sent on a schedule yet.", "status": 422}
        if it.intent not in ("new_rule", "ask") or it.spec is None:
            return {"error": "That did not read as something to send. Say what it should send you.", "status": 422}
        try:
            spec = it.spec
            spec.when = When.model_validate(when)                 # the page's editor says when, not the model
            spec = finish_all(Interpretation(intent="new_rule", spec=spec, lang=it.lang), now,
                              person["timezone"]).spec
            self._rule_words(spec, text)
        except ValueError:
            return {"error": "That time cannot be used for this rule.", "status": 422}
        # a place in one of their own apps is granted by a YES to lines the chat shows (the app, the list, the
        # caps); the page has no place for those lines, so such a rule is not held here
        if self._place_note(person, text, spec) is not None or spec.place is not None:
            return {"error": "A rule that adds to another app, or emails someone else, is set up in a chat for now.",
                    "status": 422}
        never = self._never_sends(person, spec, now)
        if never:
            return {"error": never, "status": 422}
        c = spec.content
        if spec.when.type in ("once", "on_request") or c.source in ("note", "todos"):
            preview, run_id = self._held_line(person, spec, now, ask=False), None
        else:
            lang, self._tl.lang = getattr(self._tl, "lang", None), None
            self._tl.auto_outside = False
            try:
                preview, run_id, _n = self.run(person, spec, "preview", request_text=text)
            finally:
                self._tl.lang = lang
            preview = str(preview)        # (a message of parts: the page gets its words, links written out)
            if self._run_failed(run_id):
                return {"error": preview, "status": 422}
        payload = {"text": text, "spec": spec.stored(), "run_id": run_id, "more": [], "page": True, "preview": preview}
        if change_of is not None:
            payload.update(change_of=change_of, base=base)
        self.store.set_pending(h, "confirm_rule", payload, at=now)
        if change_of is None:
            self._app_rule(h)
        return {"preview": preview}

    def page_change_yes(self, person, payload):
        """mvp84 (app-branch R-B4): the yes to a change made on a rule's page. The rule takes the words, the time and
        the spec its preview showed; its grant ends (the page makes no rule with a place). -> None, or why not."""
        from .schema import RuleSpec
        h, now, rule_id = person["handle"], self.clock(), payload["change_of"]
        rule = self.store.rule(rule_id)
        if not rule or rule["handle"] != h or rule["status"] not in ("active", "paused"):
            self.store.clear_pending(h)
            return "No such rule."
        if rule["spec"] != payload.get("base"):
            self.store.clear_pending(h)
            return "It changed since this preview was made. Change it again."
        spec = RuleSpec.model_validate(payload["spec"])
        self.store.end_grants(h, rule_id=rule_id, reason="rule_changed", at=now)
        self.store.update_rule(rule_id, spec=spec.stored(), text=payload.get("text") or rule.get("text"))
        if rule["status"] == "active":
            state, nxt = self._next_for(spec, person, now, self.store.rule(rule_id))
            self.store.set_slot(rule_id, nxt, state)
        self.store.clear_pending(h)
        return None

    def _app_rule(self, h, rule_id=None):
        """Tells the app's channel that a rule was made (`rule_id`) or is waiting for its YES (None). Any other
        channel has nothing to tell. The rule itself never depends on this."""
        tell = getattr(self.channel, "rule_made", None)
        if tell is None:
            return
        try:
            # the waiting rule's own moment: its pending row's, or (as its YES starts it) the one _confirm noted
            at = (self.store.pending(h) or {}).get("at") if rule_id is None else getattr(self._tl, "draft_at", None)
            tell(h, rule_id, at)
        except Exception as e:  # noqa: BLE001 - the page's own note; the rule is made either way
            self.note(app_rule_error=type(e).__name__)

    # ---------- round 10, slice G (DESIGN.md section 17.G): the place a new rule names, and its grant ----------
    def _place_note(self, person, text, spec):
        """G1: grants.rule_place on the person's whole request (an email to someone else gets the M-14 line)."""
        from .grants import email_who, rule_place
        h = person["handle"]
        other = spec.when.type in ("schedule", "random", "new_items") and self.email_to_other(text, h)
        return rule_place(self.store, h, text, spec, to_other=other, who=email_who(text) if other else None,
                          when_words=describe(spec.when))

    def _grant_on_start(self, person, spec, rule_id, n, now):
        """G2: the YES that starts a rule with a place makes its grant, only when the place can be used now; else the
        rule starts without it (its stored spec loses the place) and the start line says so. A note the request
        gave with no preview (an app the bot can't add to from this rule) is said here too."""
        from . import grants
        h = person["handle"]
        note = getattr(self._tl, "place_note", None)
        self._tl.place_note = None
        if spec.place is None:
            if note and note.get("status") != "grant":
                return re.sub(r"for rule \d+", f"for rule {n}", note["line"])
            return ""
        p = grants.place_of(spec)
        app = p.app if p else spec.place.connector
        gid, why = grants.make(self.store, h, rule_id, spec, now)
        if gid:
            return T.grant_started(app)
        word = grants.CHECK_WORD.get(spec.place.connector, spec.place.connector)
        self.store.update_rule(rule_id, spec=grants.strip_place(spec).stored())
        return T.grant_not_made(app, word, n)
    # ---------- end round 10, slice G ----------

    def _length_way_out(self, person, text, now):
        """Fix pass 5, finding 87: "any length" or "include YouTube" right after a rule whose picks are all longer than
        its length limit (its preview, or the rule just started): the first lifts the limit for that rule (its own
        words then say "any length", which length_bound reads), the second adds new videos from YouTube. Read by code
        only while that rule is the last thing the bot offered this for (24 hours); else None."""
        h = person["handle"]
        way = "any" if T.ANY_LENGTH.match(text) else ("youtube" if T.INCLUDE_YOUTUBE.match(text) else None)
        st = self.store.get_state(f"lengthout:{h}") if way else None
        waiting = self._live_pending(h, now) if way else None
        if st and st.get("rule_id") and waiting and waiting["kind"] == "confirm_rule":
            # (checker of fix pass 6) a new preview is waiting: "any length" is about it, never the rule offered this
            # earlier
            st = None
        if way and waiting and waiting["kind"] == "confirm_rule" and waiting["payload"].get("length_only") \
                and not (st and st.get("run_id") == waiting["payload"].get("run_id")):
            # fix pass 6, finding 89: a preview whose pick is the closest only because of its length answers to
            # "no, any length" from the moment it is sent, whatever was offered after it
            st = {"run_id": waiting["payload"].get("run_id"), "at": waiting["at"]}
        if not st or datetime.fromisoformat(st["at"]) < now - timedelta(hours=24):
            return None
        from .interpret import length_only
        self.note(intent="change_rule")
        pending = self._live_pending(h, now)
        if st.get("run_id") and pending and pending["kind"] == "confirm_rule" \
                and pending["payload"].get("run_id") == st["run_id"]:
            payload = dict(pending["payload"])
            spec = RuleSpec.model_validate(payload["spec"])
            if way == "any":   # (checker of fix pass 5: "any length" said twice never turns YouTube on)
                if not re.search(r"\bany length\b", payload["text"], re.I):
                    payload["text"] = payload["text"] + " / any length"
                spec.content.criteria = [cr for cr in spec.content.criteria if not length_only(cr)]
                payload.pop("length_only", None)
            else:
                spec.content.outside = "some"
            payload["spec"] = spec.stored()
            self.store.set_pending(h, "confirm_rule", payload, at=datetime.fromisoformat(pending["at"]))
            return self.send(h, T.length_changed(way, pending=True))
        r = self.store.rule(st["rule_id"]) if st.get("rule_id") else None
        if not r or r["status"] not in ("active", "paused") or r["handle"] != h:
            return None
        spec = RuleSpec.model_validate(r["spec"])
        fields = {}
        if way == "any":
            if not re.search(r"\bany length\b", r.get("text") or "", re.I):
                fields["text"] = (r.get("text") or "") + " / any length"
            spec.content.criteria = [cr for cr in spec.content.criteria if not length_only(cr)]
        else:
            spec.content.outside = "some"
        fields["spec"] = spec.stored()
        self.store.update_rule(r["id"], **fields)
        return self.send(h, T.length_changed(way, self.store.rule_number(h, r["id"])))

    @staticmethod
    def _per_day(when):
        """About how many timed sends a rule makes on a day it sends, for a rule that sends on most days; else 0."""
        if when.type == "random":
            return (when.count or 1) if when.per == "day" else 0
        if when.type != "schedule" or when.every_days or when.month_days or when.month_weeks or \
                (when.every_weeks or 1) > 1 or (when.days and len(when.days) < 5):
            return 0
        if when.every_hours and when.window:
            span = int(when.window[1][:2]) * 60 + int(when.window[1][3:]) - int(when.window[0][:2]) * 60 \
                - int(when.window[0][3:])
            return max(span, 0) // (when.every_hours * 60) + 1
        return len(when.times) if when.times else 1

    def _limit_note(self, h, spec, rule_id):
        """Review fix X2 (experience): a rule that, alone or with the person's other daily rules, needs more timed
        sends a day than the limit is told so when it starts (the preview of a library rule says it for one rule
        alone), so a send that is left out is never a surprise."""
        cap = config.MAX_SCHEDULED_PER_DAY
        mine = self._per_day(spec.when)
        if not mine:
            return ""
        if mine > cap:
            return T.daily_limit_note(cap) if spec.content.source in ("note", "todos") else ""
        others = sum(self._per_day(RuleSpec.model_validate(r["spec"]).when)
                     for r in self.store.rules(h, statuses=("active",)) if r["id"] != rule_id)
        return T.daily_limit_shared(cap) if mine + others > cap else ""

    def _cant_tell(self, person, last, n):
        """Review fix X4: the posts shown do not say what was asked. With pick n named: its title and its link."""
        from . import lang as L
        from .compose import display_title   # round 10, slice S (W-9: a display use)
        from .render import Reply, by, link_part
        t = L.table(self._answer_lang())
        if not n:
            return t.get("cant_tell_all") or L.EN["cant_tell_all"]
        it = self.view(person["library"]).get(last["items"][n - 1])
        if it is None:
            return t.get("cant_tell_all") or L.EN["cant_tell_all"]
        snap = self.store.answer(last["run_id"]) or {}
        rec = next((p for p in snap.get("picks") or [] if p.get("item_id") == it.id), None) or {}
        title = rec.get("title") or display_title(it)
        parts = [{"type": "text", "text": (t.get("cant_tell_one") or L.EN["cant_tell_one"]).format(
            name=f"{title}{by(it)}")}]
        if it.url:
            parts.append(link_part(it, title))
        return Reply(parts)

    def _plain_send_seen(self, h, last):
        """The rule of the last timed send, when it was a reminder in the person's own words or their list and came
        after the last answer with picks (review fix X2: a 👍 to "Still useful?" is about it, not an older answer)."""
        row = self.store.one("SELECT id, rule_id FROM runs WHERE handle=? AND kind='scheduled' AND status IN "
                             "('sent','unknown') ORDER BY id DESC LIMIT 1", (h,))
        if not row or not row["rule_id"] or (last and (last.get("run_id") or 0) > row["id"]):
            return None
        r = self.store.rule(row["rule_id"])
        if not r or RuleSpec.model_validate(r["spec"]).content.source not in ("note", "todos"):
            return None
        return r

    def _never_sends(self, person, spec, now):
        """The reply for a timed rule that would never send, else None. Random, window and every_hours moments never
        fall in quiet hours, so hours that are all quiet are said plainly rather than as 'that time has passed'."""
        w, tz = spec.when, person["timezone"]
        if w.type in ("now", "on_request", "new_items"):
            return None
        if next_run(w, tz, now, anchor=now, quiet=self.store.quiet(person["handle"])) is not None:
            return None
        if next_run(w, tz, now, anchor=now, quiet=[]) is not None:
            return T.ALL_QUIET
        return T.TIME_PASSED

    def _answer_seen(self, h):
        """The answer a typed reaction is about: the last one, unless that one was sent after the person's message
        arrived (a timed send that landed while they were typing); then it is the one before."""
        last = self.store.last_answer(h)
        received = getattr(self._tl, "received", None)
        if not last or not received:
            return last
        seen = self.store.one("SELECT run_id FROM sent WHERE handle=? AND run_id IS NOT NULL AND at<=? "
                              "ORDER BY at DESC, rowid DESC LIMIT 1", (h, now_iso(received)))
        if not seen or seen["run_id"] == last["run_id"]:
            return last
        rows = self.store.items_of_run(seen["run_id"])
        if not rows:
            return last
        return {"run_id": seen["run_id"], "rule_id": rows[0]["rule_id"], "items": [r["item_id"] for r in rows]}

    def _feedback(self, person, kind, pick_number, it=None, text=""):
        h = person["handle"]
        self.note(intent="feedback")
        last = self._answer_seen(h)
        # "not this creator" is about the last answer's pick even when a reminder came after it (final check)
        plain = self._plain_send_seen(h, last) if kind in ("up", "down") and not pick_number \
            and not T.CREATOR_WORDS.search(text or "") else None
        if plain:   # review fix X2: a 👍 or 👎 to a reminder in their own words (it has no picks to attach it to)
            n = self.store.rule_number(h, plain["id"])
            return self.send(h, T.KEEP_COMING if kind == "up" else T.reminder_down(n))
        if not last:
            return self.send(h, T.NOTHING_TO_ATTACH)
        items = last["items"]
        if pick_number and not 1 <= pick_number <= len(items):
            return self.send(h, T.which_pick(len(items)))
        chosen = [items[pick_number - 1]] if pick_number else items
        if kind == "done" and not pick_number and len(items) > 1:
            chosen = items[:1]   # "made it" is about the recommended pick, not every alternative
        if kind in ("less", "down") and T.CREATOR_WORDS.search(text or ""):
            # review fix X9 (experience): "not this creator" is kept for the person and applied to every request
            return self._avoid_creator(person, last, items[pick_number - 1] if pick_number else items[0])
        for iid in chosen:
            self.store.add_feedback(h, iid, last.get("rule_id"), kind)
        self._wrote_final(h, "feedback on a pick")
        if kind in ("harder", "easier"):   # slice 6: the level of the answer's topic moves one step, and is said
            spec = (self.store.get_state(f"lastspec:{h}") or {})
            words = " ".join(x for x in [last.get("goal") or "", spec.get("text") or ""] if x)
            # (checker's audit) the level moves only when the message says the pick was too hard or too easy
            from .interpret import TOO_EASY, TOO_HARD
            said = TOO_HARD.search(text or "") or TOO_EASY.search(text or "") or re.search(
                r"\b(?:harder|easier|simpler|more advanced|less advanced|too (?:hard|easy|basic|simple))\b", text or "", re.I)
            interest, level = P.move_level(self.store, h, words, kind) if said else (None, None)
            if spec and not self._over_cap(person):
                # fix pass, finding 6: "too hard, something shorter" records the feedback AND sends one now, in one
                # reply: the same request without what was shown, easiest first for "easier", with the change it
                # carries ("shorter" is a length bound worked out by code from the message)
                from .schema import Interpretation
                more = it.also if it is not None and it.also is not None and it.also.intent == "more" else None
                ask = Interpretation(intent="more", criteria=[*(it.criteria if it else []),
                                                              *(more.criteria if more else [])][:5],
                                     avoid=[*(it.avoid if it else []), *(more.avoid if more else [])][:8])
                lead = T.level_moved_now(interest["topic"] if interest else None,
                                         P.LEVEL_PLAIN[level] if interest else None, kind, T.SHORTER.search(text or ""))
                none = (T.level_moved_only(interest["topic"], P.LEVEL_PLAIN[level], kind) if interest else "Noted.") \
                    + "\n\n"
                self._tl.ran_more = True
                # review fix X7: the feedback line is English, so the one sent with it is too (never a mixed reply)
                lang, self._tl.lang = getattr(self._tl, "lang", None), None
                try:
                    return self._more(person, ask, text, lead=lead, easier=(kind == "easier"), lead_none=none)
                finally:
                    self._tl.lang = lang
            if interest:
                return self.send(h, T.level_moved(interest["topic"], P.LEVEL_PLAIN[level], kind))
        if kind == "less" and not last.get("rule_id"):   # review fix X9: an ask learns nothing from "less like that"
            return self.send(h, T.LESS_ON_ASK)
        if kind == "down" and not text:   # round 10, slice S: after a bare 👎, the one question (W-7 guards)
            ask = self._mismatch_offer(person, last.get("run_id"), items, pick_number, self.clock())
            if ask:
                return self.send(h, T.FEEDBACK_REPLIES["down"] + "\n\n" + ask)
        return self.send(h, T.FEEDBACK_REPLIES.get(kind, T.FEEDBACK_OTHER))

    # ---------- round 10, slice S (DESIGN.md section 17.S): mismatched reels; the logic is captionmark's ----------
    def fit_reads(self, person, text, now):
        """Hook 0: what the person says about a reel whose video did not match its caption (captionmark.fit_reads)."""
        from . import captionmark
        return captionmark.fit_reads(self, person, text, now)

    def _mismatch_answer(self, person, text, now, ask=None):
        """Hook 4b in _asked_reads: "yes" / "no" to the thumbs-down question (captionmark.mismatch_answer)."""
        from . import captionmark
        return captionmark.mismatch_answer(self, person, text, now, ask)

    def _mismatch_offer(self, person, run_id, items, pick_number, now):
        from . import captionmark
        try:
            return captionmark.thumbs_ask(self, person, run_id, items, pick_number, now)
        except Exception as e:  # noqa: BLE001 - the question is extra; a 👎 is kept whatever happens here
            self.note(mismatch_ask_error=type(e).__name__)
            return None
    # ---------- end round 10, slice S ----------

    def _avoid_creator(self, person, last, item_id):
        """Review fix X9: the creator of the pick is left out of every later answer (prefs.avoid_creators, applied
        when candidates are drawn), and the reply says so in plain words."""
        h = person["handle"]
        it = self.view(person["library"]).get(item_id)
        if it is None or not it.creator:
            return self.send(h, T.NO_CREATOR)
        prefs = self.store.person_context(h)["prefs"]
        names = [x for x in prefs.get("avoid_creators") or [] if isinstance(x, str)]
        if it.creator not in names:
            self.store.set_prefs(h, avoid_creators=(names + [it.creator])[-10:])
        self.store.add_feedback(h, item_id, last.get("rule_id"), "less")
        self._wrote_final(h, "feedback on a pick")
        return self.send(h, T.creator_avoided(it.creator))

    # ---------- rule management ----------
    def _pick_rule(self, rules, number):
        """By the rule's own number (review fix X1, experience: never its place in today's list)."""
        if number is not None:
            return by_number(rules, number)
        return rules[0] if len(rules) == 1 else None

    def _rules_text(self, person, rules):
        if not rules:
            return T.NO_RULES_LIST
        lines = [T.RULES_HEAD]
        now = self.clock()
        for i, r in numbered(rules):
            spec = RuleSpec.model_validate(r["spec"])
            state = T.RULE_PAUSED if r["status"] == "paused" else ""
            nxt = ""
            if r["status"] == "active" and r["next_run_at"] and spec.when.type == "schedule" and not spec.when.window:
                up = self._upcoming(r, person, now)
                nxt = T.rule_next(say_time(up, now, person["timezone"])) if up else ""
            # fix pass 4, finding 83: an export reminder by its short name; its steps go out with the reminder
            from .refresh import reminder_name
            name = reminder_name(spec.content.text) if spec.content.source == "note" else None
            # checker, round 8: a trends rule sends when a new export comes in, not "when something new fits"
            when = T.TRENDS_WHEN if spec.content.source == "trends" else describe(spec.when)
            lines.append(T.rule_line(i, name or spec.content.goal, when, state, nxt))
        lines.append(T.RULES_FOOT)
        return "\n".join(lines)

    def _manage(self, person, rules, action, number, all_rules, until=None, in_minutes=None):
        h = person["handle"]
        one = self._pick_rule(rules, number)
        targets = rules if all_rules else ([one] if one else [])
        if not targets:
            return self.send(h, T.WHICH_RULE if rules else T.NO_RULES)
        now = self.clock()
        back = resolve_until(until, in_minutes, now, person["timezone"]) if action == "pause" else None
        if back is not None and back <= now:
            back = None
        rows = self._rule_rows([r["id"] for r in targets])   # as they were, for "undo"
        ended = []
        for r in targets:
            if action == "pause":
                self.store.pause_rule(r["id"], back)  # with a time, the scheduler resumes it then
            elif action == "stop":
                self.store.set_slot(r["id"], None, "stopped")
                self.store.update_rule(r["id"], paused_until=None)
                self.store.end_grants(h, rule_id=r["id"], reason="rule_stopped", at=now)   # round 10, slice G
            else:
                status, nxt = self._next_for(RuleSpec.model_validate(r["spec"]), person, now, r)
                self.store.set_slot(r["id"], nxt, status)
                self.store.update_rule(r["id"], paused_until=None)
                if status == "done":   # its only time passed while it was paused: it ends, and the reply says so
                    ended.append(RuleSpec.model_validate(r["spec"]).content.goal)
        self._wrote(h, "rule_rows", f"{T.MANAGE_WORDS[action].lower()} " + ", ".join(
            f"\"{RuleSpec.model_validate(r['spec']).content.goal}\"" for r in targets), {"rows": rows})
        word = T.MANAGE_WORDS[action]
        names = ", ".join(RuleSpec.model_validate(r["spec"]).content.goal for r in targets
                          if RuleSpec.model_validate(r["spec"]).content.goal not in ended)
        msg = T.managed(word, names) if names else ""
        if ended:
            msg = (msg + " " if msg else "") + T.ended_on_resume(ended)
        if back:
            msg += T.resumes_at(say_time(back, now, person["timezone"]))
        return self.send(h, msg)

    def _skip(self, person, r, it, now):
        """'Skip the next one', 'skip the next two' (count), 'not on the 26th' (date), 'not Thanksgiving week' (date
        to until). The scheduler skips those sends when they come due and records them as 'skipped'."""
        tz = person["timezone"]
        dates = []
        if it.date:
            first = datetime.fromisoformat(it.date).date()
            last = datetime.fromisoformat(it.until[:10]).date() if it.until else first
            span = min(max((last - first).days, 0), 62)
            dates = [(first + timedelta(days=i)).isoformat() for i in range(span + 1)]
        count = 0 if dates else (it.count or 1)
        self.store.skip(r["id"], count=count, dates=dates)
        r = self.store.rule(r["id"])
        up = self._upcoming(r, person, now)
        if up is None:
            self.store.set_slot(r["id"], None, "done")
            return self.send(person["handle"], T.SKIPPED_LAST)
        if RuleSpec.model_validate(r["spec"]).when.type == "random":
            return self.send(person["handle"], T.SKIPPED_RANDOM)
        label = None
        if dates:
            first, last = datetime.fromisoformat(dates[0]), datetime.fromisoformat(dates[-1])
            label = first.strftime("%A %-d %B") if len(dates) == 1 else \
                f"{first.strftime('%-d %B')} to {last.strftime('%-d %B')}"
        return self.send(person["handle"], T.skipped(say_time(up, now, tz), count=count, dates=label))
