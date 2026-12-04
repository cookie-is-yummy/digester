"""The interface a place of keeping answers, and the router that sends each kind of record to its place.

An adapter keeps rows: (person, kind, scope, id) -> a JSON body, in an order (`position`); and files: bytes under
(person, kind, id). `scope` groups rows that are read together (a chat's turns: the chat's id); "" when there is none.

    rows(person, kind, scope=None)          the rows, in order; every scope when None
    get(person, kind, id, scope="")
    write(person, ops)                      every op or none: ("put", kind, scope, id, body, position),
                                            ("del", kind, scope, id), ("del_scope", kind, scope)
    file_put / file_get / file_del(person, kind, id[, data])
    count(person, kind, scope=None)         how many rows; scopes(person, kind): how many scopes hold any
    trim(person, kind, keep)                the oldest rows of a kind go, down to `keep`
    forget(person)                          everything of the person's, files too

A cloud adapter later answers the same things over a database on a server. `Router` is what the service talks
to: it reads kinds.place(kind) and never hands a "device" kind to the cloud adapter, whatever the caller asks."""
from . import kinds as K


class Adapter:
    """What an adapter answers (sqlite.SqliteAdapter is the one for this computer)."""
    def rows(self, person, kind, scope=None): raise NotImplementedError
    def get(self, person, kind, id, scope=""): raise NotImplementedError
    def write(self, person, ops): raise NotImplementedError
    def file_put(self, person, kind, id, data): raise NotImplementedError
    def file_get(self, person, kind, id): raise NotImplementedError
    def file_del(self, person, kind, id): raise NotImplementedError
    def count(self, person, kind, scope=None): raise NotImplementedError
    def scopes(self, person, kind): raise NotImplementedError
    def trim(self, person, kind, keep): raise NotImplementedError
    def forget(self, person): raise NotImplementedError


class Router(Adapter):
    """Each kind goes to the adapter of its place. With no cloud adapter, everything is kept on this device.
    A write that spans both places is made on the device first; the two are not one transaction (a limit to know)."""

    def __init__(self, device, cloud=None):
        self.device, self.cloud = device, cloud

    def _for(self, kind):
        if kind not in K.KINDS:
            raise KeyError(f"not a kind of record: {kind}")
        return self.cloud if (self.cloud is not None and K.place(kind) == K.SYNC) else self.device

    def rows(self, person, kind, scope=None):
        return self._for(kind).rows(person, kind, scope)

    def get(self, person, kind, id, scope=""):
        return self._for(kind).get(person, kind, id, scope)

    def write(self, person, ops):
        here = [op for op in ops if self._for(op[1]) is self.device]
        there = [op for op in ops if self._for(op[1]) is not self.device]
        if here:
            self.device.write(person, here)
        if there:
            self.cloud.write(person, there)

    def file_put(self, person, kind, id, data):
        return self._for(kind).file_put(person, kind, id, data)

    def file_get(self, person, kind, id):
        return self._for(kind).file_get(person, kind, id)

    def file_del(self, person, kind, id):
        return self._for(kind).file_del(person, kind, id)

    def count(self, person, kind, scope=None):
        return self._for(kind).count(person, kind, scope)

    def scopes(self, person, kind):
        return self._for(kind).scopes(person, kind)

    def trim(self, person, kind, keep):
        return self._for(kind).trim(person, kind, keep)

    def forget(self, person):
        self.device.forget(person)
        if self.cloud is not None:
            self.cloud.forget(person)
