"""mvp38 (DESIGN 36.7): the second slice's eval runs end to end with no model (its --dry mode), both arms, and its
marks tell the arms apart where code can."""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(os.path.dirname(HERE))


def test_the_dry_run_plays_both_arms_and_writes_transcripts(tmp_path):
    env = {k: v for k, v in os.environ.items() if not k.endswith("_API_KEY") and not k.startswith("MVP_")}
    r = subprocess.run([sys.executable, "-m", "mvp.eval_next", "--dry", "--only", "n03,n06", "--out", str(tmp_path)],
                       cwd=EXP, env=env, capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stderr[-2000:]
    base = json.load(open(tmp_path / "base.json"))["rows"]
    nxt = json.load(open(tmp_path / "next.json"))["rows"]
    assert len(base) == len(nxt) == 2
    assert all(x["by"] == "today's bot" for x in base)          # the measured build declines a search
    assert all(x["by"] == "chat core" and x["tools"] == ["search"] for x in nxt)
    assert nxt[0]["sources"]["counts"]["items"] == 1 and nxt[0]["marks"]["cited"] is True
    assert "**They:** anything i saved and never got round to watching?" in (tmp_path / "next.md").read_text()
    assert "mark" in r.stdout and "next" in r.stdout


def test_every_conversation_of_the_set_is_made_up_and_well_formed():
    sys.path.insert(0, EXP)
    from mvp import eval_next as EN
    convs = EN.load()
    assert len(convs) >= 10 and len({c["id"] for c in convs}) == len(convs)
    assert all(s.get("say") and isinstance(s.get("want"), dict) for c in convs for s in c["steps"])
