"""Every kind of record kept for a person, and where it may be kept.

`place`:
    "device"  kept on the person's own computer only. No cloud adapter is ever handed it (port.Router).
    "sync"    may also be kept on a server, once there is one.

The founders decide this table (A-029); what is here is the proposal. `held`: where the kind lives today: "appstore"
(behind this interface), or the module that still keeps it itself and is to move behind it in a later slice."""

DEVICE, SYNC = "device", "sync"

KINDS = {
    # ---- kept behind this interface now
    "project":        {"place": SYNC,   "held": "appstore", "what": "a project: name, description, instructions, parent, pinned, order"},
    "chat":           {"place": SYNC,   "held": "appstore", "what": "a chat or scroll session's record: title, project, times"},
    "context_item":   {"place": DEVICE, "held": "appstore", "what": "a project's context item: a file's name and size, pasted text"},
    "context_file":   {"place": DEVICE, "held": "appstore", "what": "an uploaded context file, whole"},
    "chat_turn":      {"place": DEVICE, "held": "appstore", "what": "one turn of a chat as the app drew it: the prompt and the answer"},
    "server_turn":    {"place": DEVICE, "held": "appstore", "what": "a turn this server finished, until the app keeps its own finished copy; and which unfinished copy of the app's it stands for"},
    "scroll_search":  {"place": DEVICE, "held": "appstore", "what": "one search of a scroll session: what was asked, the links shown, and what a further page needs"},
    "response":       {"place": DEVICE, "held": "appstore", "what": "which run an answer's id names, for its rating; the rating itself when no run made the answer; and the answer's cards, for a scroll session started from its chat"},
    "board_doc":      {"place": DEVICE, "held": "appstore", "what": "what is on a board, as the app last saved it whole (A-040)"},
    "change":         {"place": DEVICE, "held": "appstore", "what": "the ids of changes already made (one sent twice is made once)"},
    "context":         {"place": DEVICE, "held": "appstore", "what": "the personal context: its lines, the person's own text, the never-mention list, the AI's suggestions, their settings"},
    "context_history": {"place": DEVICE, "held": "appstore", "what": "each change to the personal context, kept as long as their settings say"},
    "context_backup":  {"place": DEVICE, "held": "appstore", "what": "a copy of the personal context: one a day, and one before a restore"},
    "context_change":  {"place": DEVICE, "held": "appstore", "what": "the ids of context changes already made"},
    "rule_app":        {"place": SYNC,   "held": "appstore", "what": "the app's own part of a rule: a title they gave, its project, the chat it was made in, which runs they opened"},
    "task":            {"place": DEVICE, "held": "appstore", "what": "a scheduled task (A-045 stage 1): its prompt, its time, and its newest runs (when, how each ended, which turn holds the answer)"},
    # ---- kept by their own modules today (mvp/store.py and the library folders); declared here, moved later
    "chat_state":     {"place": DEVICE, "held": "brainwire", "what": "a chat's conversation state: thread, window, an opened private topic"},
    "taste":          {"place": DEVICE, "held": "brain/taste", "what": "thumbs on answers and cards, and the lines written from them"},
    "context_doc":    {"place": DEVICE, "held": "brain/notes", "what": "the personal context document as kept before the app's (read once, to start the app's from)"},
    "privacy":        {"place": DEVICE, "held": "brainwire", "what": "the topics and names the person marked private"},
    "run":            {"place": DEVICE, "held": "store", "what": "each answer's record"},
    "library":        {"place": DEVICE, "held": "library folder", "what": "their items, interactions, themes and readings"},
    "platform_login": {"place": DEVICE, "held": "the app", "what": "passwords and platform sessions (never sent to this server at all)"},
}


def place(kind):
    return KINDS[kind]["place"]


def held_here():
    return sorted(k for k, v in KINDS.items() if v["held"] == "appstore")
