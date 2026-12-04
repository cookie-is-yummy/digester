"""The made-up library of the second slice's eval (DESIGN 36.7): the brain's test library (tests/brain_library.py) plus
a cooking set that spans both platforms, so a question such as "what can i cook tonight" has what the mockup's answer
had to draw on. Everything here is invented: titles, channels, handles.

Added rows (inside the record's ends: YouTube 30 October 2026, Instagram 15 October 2026):
- nx_ig1 to nx_ig5: five Instagram reels SAVED 6 to 14 October, each with a short recipe in its caption (four pasta
  dishes and one soup), from three made-up accounts;
- nx_yt1, nx_yt2: two "Sunday Sauce" pasta videos WATCHED on 12 and 19 October;
- nx_yt3: a "Sunday Sauce" video saved to a playlist "Dinner ideas" on 20 October and never watched;
- nx_yt4: a "Pan Theory" video saved to the same playlist on 8 October and watched on 9 October;
- nx_ig6: an Instagram reel saved 11 October on UI design (so a saves search has a second subject to tell apart)."""
from __future__ import annotations

from datetime import datetime, timezone

NOW = datetime(2026, 11, 22, 17, 0, tzinfo=timezone.utc)   # the brain eval's clock


def extra_rows():
    def ig(i, handle, day, caption, theme="co"):
        return {"id": f"nx_ig{i}", "platform": "instagram", "handle": handle, "theme": theme, "length": None,
                "published": None, "media": "reel", "caption": caption,
                "events": [("save", f"2026-10-{day:02d}T15:00:00+00:00")]}

    def yt(i, channel, caption, events, length=720):
        return {"id": f"nx_yt{i}", "platform": "youtube", "channel": channel, "theme": "co", "length": length,
                "published": "2025-05-01", "caption": caption, "events": events}
    return [
        ig(1, "noodle.nights", 6, "Lemon garlic spaghetti in 15 minutes. Ingredients: 200 g spaghetti, 2 lemons, 4 "
                                  "cloves garlic, olive oil. Boil the pasta, warm the garlic, toss with lemon."),
        ig(2, "noodle.nights", 8, "One-pan miso butter rigatoni. Ingredients: rigatoni, white miso, butter, spring "
                                  "onion. Easy weeknight pasta, one pan, 20 minutes."),
        ig(3, "weeknight.tin", 10, "Creamy tomato orzo, a beginner pasta bake. Ingredients: orzo, tinned tomatoes, "
                                   "cream, basil. No chopping, 25 minutes."),
        ig(4, "slow.sunday.kitchen", 13, "Fresh egg tagliatelle from scratch: flour, eggs, a rolling pin and two "
                                         "hours. A weekend pasta project, not a weeknight one."),
        ig(5, "weeknight.tin", 14, "Roast tomato soup with a tin of beans. Ingredients: tomatoes, garlic, white "
                                   "beans, stock. 35 minutes, mostly in the oven."),
        ig(6, "grid.and.type", 11, "UI design: an 8-point spacing grid for a mobile app, with three card layouts.",
           theme="dd"),
        yt(1, "Sunday Sauce", "Cacio e pepe pasta: the three mistakes beginners make",
           [("watch", "2026-10-12T19:00:00+00:00")]),
        yt(2, "Sunday Sauce", "Pasta carbonara without scrambling the eggs",
           [("watch", "2026-10-19T19:00:00+00:00")]),
        yt(3, "Sunday Sauce", "Thirty-minute pasta puttanesca from the cupboard",
           [("playlist", "2026-10-20T12:00:00+00:00")], length=540),
        yt(4, "Pan Theory", "Weeknight cooking pasta: garlic and chilli spaghetti",
           [("playlist", "2026-10-08T12:00:00+00:00"), ("watch", "2026-10-09T19:00:00+00:00")]),
    ]


COLLECTIONS = {"nx_yt3": ["Dinner ideas"], "nx_yt4": ["Dinner ideas"]}


def build(base):
    """The library written under base/lib with its lengths and themes (code only, no model). The derived home must
    already be set (MVP_DERIVED_HOME). -> the library's path."""
    from pathlib import Path

    from mvp import lengths as L
    from mvp import themes as T
    from mvp.tests import brain_library as B
    rows0, cols0 = B.rows, dict(B.COLLECTIONS)
    base_rows = rows0()
    B.rows = lambda: base_rows + extra_rows()
    B.COLLECTIONS.update(COLLECTIONS)
    try:
        lib = B.write(Path(base) / "lib")
        L.run(str(lib), key="made-up-key", fetch=B.fake_videos_list(), now=NOW, log=lambda s: None)
        T.build(str(lib), chat=B.fake_namer([]), log=lambda s: None)
    finally:
        B.rows = rows0
        B.COLLECTIONS.clear()
        B.COLLECTIONS.update(cols0)
    return str(lib)
