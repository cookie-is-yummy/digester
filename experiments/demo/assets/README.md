# Files the import needs that are not built per person

## `r7/router.npz` (not here yet)

A library with both Instagram and YouTube needs this file. An import copies it from, in order:
the person's own library, `data/all`, any library in `people.json`, then this folder.

What it is: two small tables of numbers (the "type" and "platform" heads of the query router, `methods/c7_lib.py`).
It reads the vector of a search and holds no text.

Where it came from: it was fitted on searches a model wrote (`methods/c7_synth.py`).
That model was shown items from a founder's own library as seeds, with summaries and creator names.
So the file is derived from a real person's data, at two removes. `AGENTS.md` rule 9 keeps such files out of git.
A founder decides whether this one may be kept here (docs/14, decision 1).

To put it here, from the repo's top folder, with `<library>` the folder of a library that has it:

    mkdir -p experiments/demo/assets/r7
    cp <library>/r7/router.npz experiments/demo/assets/r7/router.npz
    git add experiments/demo/assets/r7/router.npz

A router fitted only on the repo's made-up library would carry no such history. It is not built or measured yet.
