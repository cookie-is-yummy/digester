"""PROTOTYPE ONLY - the app's channel as a desktop shell reaches it (mvp115; A-063, Proposed).

The app's own routes (channels/app.py) and nothing else. Two things differ from the channel a browser reaches:

- Every request must carry the launch secret in LAUNCH_HEADER. The shell made the secret for this one start and
  handed it over on a private pipe (mvp/desktop.py); it adds the header on its private hop. A page, a frame or any
  other program on this computer that reaches the port without it is refused before anything is read.
- Nothing outside /app/ is answered: no test page, no clock to move, no operator's controls.

The Origin and Host checks of the app's channel still hold behind this: the shell sets the one desktop origin
(MVP_APP_ORIGINS, set by mvp/desktop.py) and this listener's own Host.
"""
import hmac
import json
from datetime import datetime, timezone

from .app import AppChannel

LAUNCH_HEADER = "X-Digestr-Launch"
SECRET_MIN = 32


class DesktopChannel(AppChannel):
    def __init__(self, secret, port=0, host="127.0.0.1", serve=True):
        if not isinstance(secret, str) or len(secret) < SECRET_MIN:
            raise ValueError("the launch secret is missing or too short")
        if host not in ("127.0.0.1", "::1"):
            raise ValueError("the desktop service listens on this computer's own address only")
        self._secret = secret.encode()
        super().__init__(port=port, host=host, serve=serve)

    def clock(self):
        """The real time. The test page's clock can be moved; nothing reaches that control here."""
        return datetime.now(timezone.utc)

    def launch_ok(self, given):
        return isinstance(given, str) and hmac.compare_digest(given.encode(), self._secret)

    def _handler(self):
        ch = self
        Base = super()._handler()

        class Handler(Base):
            def _refuse(self, code, said):
                body = json.dumps({"error": said}).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Connection", "close")
                self.end_headers()
                self.wfile.write(body)
                self.close_connection = True      # a refused body is never read

            def _guarded(self, answer):
                # the secret first: a caller without it learns nothing, not even which paths exist
                if not ch.launch_ok(self.headers.get(LAUNCH_HEADER)):
                    return self._refuse(401, "not allowed")
                if not self.path.partition("?")[0].startswith("/app/"):
                    return self._refuse(404, "not found")
                return answer()

            def do_GET(self):
                return self._guarded(super().do_GET)

            def do_POST(self):
                return self._guarded(super().do_POST)

            def do_PUT(self):
                return self._guarded(super().do_PUT)

            def do_PATCH(self):
                return self._guarded(super().do_PATCH)

            def do_DELETE(self):
                return self._guarded(super().do_DELETE)

            def do_OPTIONS(self):
                return self._guarded(super().do_OPTIONS)

            def do_HEAD(self):
                return self._refuse(404, "not found")

        return Handler
