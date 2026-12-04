"""mvp99: a person named in people.json with no library starts on an empty one (a demo account, a new founder)."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, EXP)

from mvp.tests.test_mvp import env  # noqa: E402,F401  (env is a fixture)


def test_a_person_with_no_library_is_loaded_on_an_empty_one(env, tmp_path):
    from mvp import config
    path = str(tmp_path / "people.json")
    with open(path, "w") as f:
        json.dump({"demo-art": {"name": "Art student", "timezone": "Europe/London"}}, f)
    bot = env["bot"]
    assert bot.load_people(path) == 1
    person = bot.store.person("demo-art")
    assert person["library"].startswith(os.path.join(config.HOME, "libraries"))
    assert os.path.getsize(os.path.join(person["library"], "corpus", "items.jsonl")) == 0
    assert bot.load_people(path) == 1                      # again: the same folder, nothing written over
