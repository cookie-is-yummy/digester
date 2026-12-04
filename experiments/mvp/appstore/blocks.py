"""An answer as the app draws it, built on this server from the same events the app is sent.

A port of the app's `applyResponseEvent` and `settleStatuses` (app/src/chat/protocol.ts), checked against them by
a golden file (tests/fixtures/make_blocks_golden.mjs). Used when the person has left a chat before its answer came:
the server keeps the finished turn itself, in the shape the app would have kept (service.turn_close).

A key the app would leave undefined is left out, as JSON does."""


def _clean(d):
    return {k: v for k, v in d.items() if v is not None}


def _elapsed(started, now):
    return (now - started) / 1000 if started else None


def apply(blocks, event, now):
    """-> the answer so far with one more event; a new list. `now`: milliseconds, as the app's clock."""
    kind = event.get("type")
    if kind == "status":
        at = next((n for n, b in enumerate(blocks) if b.get("type") == "status" and b.get("id") == event.get("id")), -1)
        if at == -1:
            return blocks + [_clean({"type": "status", "id": event.get("id"), "label": event.get("label"),
                                     "done": bool(event.get("done")), "seconds": event.get("seconds"),
                                     "startedAt": now, "integration": event.get("integration")})]
        old = blocks[at]
        done = event["done"] if event.get("done") is not None else old.get("done")
        seconds = event.get("seconds")
        if seconds is None:
            seconds = _elapsed(old.get("startedAt"), now) if done and not old.get("done") else old.get("seconds")
        out = list(blocks)
        out[at] = _clean({**old, "label": event.get("label"), "done": done,
                          "integration": event["integration"] if event.get("integration") is not None
                          else old.get("integration"), "seconds": seconds})
        return out
    if kind == "media":
        return blocks + [{"type": "media", "id": event.get("id"), "media": event.get("media")}]
    if kind == "paragraph":
        return blocks + [{"type": "paragraph", "inlines": []}]
    if kind not in ("text", "cite"):
        return blocks
    last = blocks[-1] if blocks else None
    out = list(blocks) if last and last.get("type") not in ("status", "media") else blocks + [
        {"type": "paragraph", "inlines": []}]
    inlines = list(out[-1]["inlines"])
    if kind == "text":
        if inlines and inlines[-1].get("type") == "text":
            inlines[-1] = {"type": "text", "text": inlines[-1]["text"] + event.get("text", "")}
        else:
            inlines.append({"type": "text", "text": event.get("text", "")})
    else:
        inlines.append({"type": "cite", "citations": event.get("citations")})
    out[-1] = {**out[-1], "inlines": inlines}
    return out


def settle(blocks, now):
    """Every status line still under way is marked done (the answer ended)."""
    out = []
    for b in blocks:
        if b.get("type") == "status" and not b.get("done"):
            seconds = b.get("seconds")
            b = _clean({**b, "done": True,
                        "seconds": seconds if seconds is not None else _elapsed(b.get("startedAt"), now)})
        out.append(b)
    return out
