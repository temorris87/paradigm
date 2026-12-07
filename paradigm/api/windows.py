"""Opening app windows the page itself may not open (110-window-layout).

POST /api/window/notepad  {}  -> {id, opened}: finds or makes the notepad (an Inbox note) and
                                 opens it in a second app window at note.html?note=ID&notepad=1.
                                 opened is false with --tab or when no app-window browser
                                 starts; it never falls back to a tab. 429 {error} within 10 s
                                 of the last call.

A browser won't let a page open a window nobody clicked for, so the server starts it.
"""
import logging
import threading
import time
from http.server import BaseHTTPRequestHandler
from typing import Callable, Dict, Optional

from paradigm.api.answers import answering
from paradigm.db.special_hubs_repo import Notepad
from paradigm.web.requests import BadRequest, read_json
from paradigm.web.router import Router

log = logging.getLogger("paradigm")

# url -> True when an app window was asked for. None: not in app-window mode (--tab).
OpenWindow = Callable[[str], bool]

# A reload loop on the main page must not open a stack of notepad windows.
LOCK_SECONDS = 10.0


class AlreadyOpening(Exception):
    def __init__(self) -> None:
        super().__init__("already opening")


_answer = answering({AlreadyOpening: 429, BadRequest: 400})


class WindowsApi:
    def __init__(self, notepad: Notepad, base_url: str, open_window: Optional[OpenWindow],
                 clock: Callable[[], float] = time.monotonic, lock_seconds: float = LOCK_SECONDS):
        self._notepad = notepad
        self._base_url = base_url
        self._open_window = open_window
        self._clock = clock
        self._lock_seconds = lock_seconds
        self._lock = threading.Lock()
        self._last: Optional[float] = None

    def register(self, router: Router) -> None:
        router.add("POST", "/api/window/notepad", _answer(self.notepad))

    def notepad(self, req: BaseHTTPRequestHandler) -> Dict:
        if req.body:
            read_json(req)
        self._take_turn()
        note_id = self._notepad.ensure()
        opened = False
        if self._open_window is not None:
            opened = bool(self._open_window(self.notepad_url(note_id)))
        log.info("Notepad %s", "opened in an app window" if opened else "not opened (no app window)")
        return {"id": note_id, "opened": opened}

    def notepad_url(self, note_id: int) -> str:
        return "{}note.html?note={:d}&notepad=1".format(self._base_url, note_id)

    def _take_turn(self) -> None:
        """Refuses a call within lock_seconds of the last one that was let through."""
        with self._lock:
            now = self._clock()
            if self._last is not None and now - self._last < self._lock_seconds:
                raise AlreadyOpening()
            self._last = now
