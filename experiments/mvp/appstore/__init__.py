"""PROTOTYPE ONLY - mvp62 (A-029, Proposed): what the app keeps for each person, behind one interface.

    kinds.py       every kind of record a person has, and where it may be kept (this device only, or may sync)
    port.py        the interface an adapter answers, and the router that sends each kind to its place
    sqlite.py      the adapter for this computer (a SQLite file and a folder of files)
    workspace.py   what each change to projects and chats does (a port of the app's own app/src/workspace/changes.ts)
    service.py     the workspace, a chat's turns, context files and rating ids, as the app's endpoints need them

All SQL for these records is in sqlite.py. Nothing here calls a model, and nothing kept here is sent to one."""
