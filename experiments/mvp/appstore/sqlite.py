"""The adapter for this computer: one SQLite file and one folder of files. All SQL for the app's records is here.

    app_rows(handle, kind, scope, id, position, body, updated_at)     primary key (handle, kind, scope, id)

Files are kept under <folder>/<a hash of the handle>/<kind>/<id>: no name the app sent is ever part of a path."""
import hashlib
import json
import os
import re
import shutil
import sqlite3
import threading
from datetime import datetime, timezone

SAFE = re.compile(r"^[A-Za-z0-9_-]{1,80}$")


from .port import Adapter


class SqliteAdapter(Adapter):
    def __init__(self, path, files_dir=None):
        self.path = path
        self.files_dir = files_dir or (os.path.splitext(path)[0] + "-files")
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        self.lock = threading.RLock()
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("CREATE TABLE IF NOT EXISTS app_rows(handle TEXT NOT NULL, kind TEXT NOT NULL, "
                        "scope TEXT NOT NULL DEFAULT '', id TEXT NOT NULL, position REAL NOT NULL DEFAULT 0, "
                        "body TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(handle, kind, scope, id))")

    def close(self):
        with self.lock:
            self.db.close()

    # ---------- rows ----------
    def rows(self, person, kind, scope=None):
        with self.lock:
            if scope is None:
                cur = self.db.execute("SELECT body FROM app_rows WHERE handle=? AND kind=? ORDER BY position, rowid",
                                      (person, kind))
            else:
                cur = self.db.execute("SELECT body FROM app_rows WHERE handle=? AND kind=? AND scope=? "
                                      "ORDER BY position, rowid", (person, kind, scope))
            return [json.loads(r[0]) for r in cur.fetchall()]

    def get(self, person, kind, id, scope=""):
        with self.lock:
            r = self.db.execute("SELECT body FROM app_rows WHERE handle=? AND kind=? AND scope=? AND id=?",
                                (person, kind, scope, id)).fetchone()
        return json.loads(r[0]) if r else None

    def count(self, person, kind, scope=None):
        with self.lock:
            if scope is None:
                r = self.db.execute("SELECT COUNT(*) FROM app_rows WHERE handle=? AND kind=?", (person, kind))
            else:
                r = self.db.execute("SELECT COUNT(*) FROM app_rows WHERE handle=? AND kind=? AND scope=?",
                                    (person, kind, scope))
            return r.fetchone()[0]

    def scopes(self, person, kind):
        with self.lock:
            return self.db.execute("SELECT COUNT(DISTINCT scope) FROM app_rows WHERE handle=? AND kind=?",
                                   (person, kind)).fetchone()[0]

    def trim(self, person, kind, keep):
        with self.lock:
            n = self.count(person, kind) - int(keep)
            if n > 0:
                self.db.execute("DELETE FROM app_rows WHERE rowid IN (SELECT rowid FROM app_rows WHERE handle=? AND "
                                "kind=? ORDER BY position, rowid LIMIT ?)", (person, kind, n))

    def write(self, person, ops):
        now = datetime.now(timezone.utc).isoformat()
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                for op in ops:
                    if op[0] == "put":
                        _, kind, scope, id, body, position = op
                        self.db.execute("INSERT OR REPLACE INTO app_rows(handle, kind, scope, id, position, body, "
                                        "updated_at) VALUES(?,?,?,?,?,?,?)",
                                        (person, kind, scope or "", id, float(position or 0),
                                         json.dumps(body, ensure_ascii=False), now))
                    elif op[0] == "del":
                        _, kind, scope, id = op
                        self.db.execute("DELETE FROM app_rows WHERE handle=? AND kind=? AND scope=? AND id=?",
                                        (person, kind, scope or "", id))
                    elif op[0] == "del_scope":
                        _, kind, scope = op
                        self.db.execute("DELETE FROM app_rows WHERE handle=? AND kind=? AND scope=?",
                                        (person, kind, scope))
                    else:
                        raise ValueError(f"not a write: {op[0]}")
                self.db.execute("COMMIT")
            except Exception:
                self.db.execute("ROLLBACK")
                raise

    # ---------- files ----------
    def _dir(self, person):
        return os.path.join(self.files_dir, hashlib.sha256(person.encode()).hexdigest()[:24])

    def _file(self, person, kind, id):
        if not SAFE.match(kind) or not SAFE.match(id):
            raise ValueError("not a usable id")
        return os.path.join(self._dir(person), kind, id)

    def file_put(self, person, kind, id, data):
        path = self._file(person, kind, id)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".part"
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, path)

    def file_get(self, person, kind, id):
        try:
            with open(self._file(person, kind, id), "rb") as f:
                return f.read()
        except (OSError, ValueError):
            return None

    def file_del(self, person, kind, id):
        try:
            os.remove(self._file(person, kind, id))
            return True
        except (OSError, ValueError):
            return False

    def forget(self, person):
        with self.lock:
            self.db.execute("DELETE FROM app_rows WHERE handle=?", (person,))
        shutil.rmtree(self._dir(person), ignore_errors=True)


def beside(store_path):
    """The app's file beside a store of the bot's (mvp.sqlite -> mvp-app.sqlite)."""
    return os.path.splitext(store_path)[0] + "-app.sqlite"


def forget_beside(store_path, person):
    """The person's "delete my data", for the app's records kept beside this store: whichever channel the bot runs
    with, and whether or not the app's routes are on. Nothing to do when no such file was ever made."""
    path = beside(store_path)
    if not os.path.exists(path):
        return False
    a = SqliteAdapter(path)
    try:
        a.forget(person)
    finally:
        a.close()
    return True
