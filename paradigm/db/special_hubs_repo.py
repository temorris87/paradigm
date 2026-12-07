"""Notes with a job, recorded in the special_hubs table: the one area that holds every text
template (035_templates_area.sql), and the notepad, the Inbox note that opens beside the app at
launch (044_notepad.sql). The only code that records them there (trash_repo.py drops a row
when its note is purged for good).

ensure() runs once at start-up, after the migrations: it finds or makes the area and gathers
the templates into it. area_in() is for the repositories that make a template inside their own
transaction: it finds or makes the area, and gathers nothing. A new template brings an
archived templates area back (it was archived empty), so the template can be seen."""
import sqlite3
from typing import Callable, Dict, Optional

from paradigm.db.connection import Database
from paradigm.db.links_repo import store_links
from paradigm.db.notes_repo import NotFound, TitleTaken, check_title_free, templates_area_id, utc_now

Clock = Callable[[], str]

__all__ = ["TemplatesArea", "Notepad", "area_in", "TITLE", "NOTEPAD_TITLE"]

TITLE = "Templates"
# When a top-level note that is not an area already has the title.
OTHER_TITLE = "Templates area"
NOTEPAD_TITLE = "Notepad"


class TemplatesArea:
    def __init__(self, db: Database, clock: Clock = utc_now):
        self._db = db
        self._clock = clock

    def ensure(self) -> int:
        """The templates area, made or found, with every top-level text template moved under
        it. Idempotent; one transaction."""
        now = self._clock()
        with self._db.transaction() as conn:
            area_id = area_in(conn, now)
            _gather_text_templates(conn, area_id, now)
            return area_id

    def templates_area(self) -> Dict:
        """{id, title} of the recorded area. Only reads (GET /api/template/area): when the area
        went since start-up (trashed empty), NotFound; the next template made, or the next
        start, makes or finds it again."""
        with self._db.reading() as conn:
            area_id = templates_area_id(conn)
            if area_id is None or not _is_area(conn, area_id):
                raise NotFound("There is no templates area: make a template, or restart, to bring it back")
            return {"id": area_id, "title": conn.execute("SELECT title FROM notes WHERE id = ?", (area_id,)).fetchone()[0]}


class Notepad:
    """The notepad is whichever note is recorded under role 'notepad', wherever it was moved
    or filed; it is not protected. Trashed, it stops being the notepad: the next one is found
    or made, and restoring the old one doesn't make it the notepad again."""

    def __init__(self, db: Database, clock: Clock = utc_now):
        self._db = db
        self._clock = clock

    def ensure(self) -> int:
        """The notepad's note id: the recorded note while it is live, else a live top-level
        Inbox note titled "Notepad", else a new one ("Notepad (2)"... when the title is
        taken). One transaction."""
        with self._db.transaction() as conn:
            recorded = _recorded(conn, "notepad")
            if recorded is not None and _is_live(conn, recorded):
                return recorded
            note_id = _inbox_notepad(conn) or _make_inbox_note(conn, self._clock())
            _record(conn, "notepad", note_id)
            return note_id


def area_in(conn: sqlite3.Connection, now: str, for_new: bool = False) -> int:
    """The templates area's id inside a caller's transaction: the recorded one while it is a
    live top-level area, else a top-level area titled "Templates", else a new one. for_new: a
    template is about to go in, so an archived area is restored."""
    area_id = _find_or_make(conn, now)
    if for_new:
        conn.execute("UPDATE notes SET archived_at = NULL, updated_at = ? WHERE id = ? AND archived_at IS NOT NULL",
                     (now, area_id))
    return area_id


def _find_or_make(conn: sqlite3.Connection, now: str) -> int:
    recorded = templates_area_id(conn)
    if recorded is not None and _is_area(conn, recorded):
        return recorded
    found = conn.execute(
        "SELECT id FROM notes WHERE parent_id IS NULL AND kind = 'area' AND deleted_at IS NULL "
        "AND title = ? COLLATE NOCASE AND id NOT IN (SELECT note_id FROM people) "
        "AND id NOT IN (SELECT note_id FROM note_templates) ORDER BY id", (TITLE,)).fetchone()
    area_id = found[0] if found else _make_area(conn, now)
    _record(conn, "templates", area_id)
    return area_id


def _recorded(conn: sqlite3.Connection, role: str) -> Optional[int]:
    row = conn.execute("SELECT note_id FROM special_hubs WHERE role = ?", (role,)).fetchone()
    return None if row is None else row[0]


def _record(conn: sqlite3.Connection, role: str, note_id: int) -> None:
    conn.execute("INSERT INTO special_hubs (role, note_id) VALUES (?, ?) "
                 "ON CONFLICT (role) DO UPDATE SET note_id = excluded.note_id", (role, note_id))


def _is_live(conn: sqlite3.Connection, note_id: int) -> bool:
    return conn.execute("SELECT 1 FROM notes WHERE id = ? AND deleted_at IS NULL", (note_id,)).fetchone() is not None


def _inbox_notepad(conn: sqlite3.Connection) -> Optional[int]:
    """A live Inbox note (top level, no kind, not a person) titled "Notepad"."""
    found = conn.execute(
        "SELECT id FROM notes WHERE parent_id IS NULL AND kind IS NULL AND deleted_at IS NULL "
        "AND title = ? COLLATE NOCASE AND id NOT IN (SELECT note_id FROM people) "
        "AND id NOT IN (SELECT note_id FROM note_templates) ORDER BY id", (NOTEPAD_TITLE,)).fetchone()
    return found[0] if found else None


def _make_inbox_note(conn: sqlite3.Connection, now: str) -> int:
    title = _numbered(conn, None, NOTEPAD_TITLE)
    note_id = conn.execute(
        "INSERT INTO notes (parent_id, title, body, created_at, updated_at) VALUES (NULL, ?, '', ?, ?)",
        (title, now, now)).lastrowid
    # Its empty text has no links: indexed now, so the page has nothing to catch up on.
    store_links(conn, note_id, 1, [], [])
    return note_id


def _is_area(conn: sqlite3.Connection, note_id: int) -> bool:
    row = conn.execute("SELECT parent_id, kind FROM notes WHERE id = ? AND deleted_at IS NULL", (note_id,)).fetchone()
    return row is not None and row["parent_id"] is None and row["kind"] == "area"


def _make_area(conn: sqlite3.Connection, now: str) -> int:
    title = TITLE if _free(conn, None, TITLE) else OTHER_TITLE
    title = _numbered(conn, None, title)
    note_id = conn.execute(
        "INSERT INTO notes (parent_id, title, body, kind, created_at, updated_at) VALUES (NULL, ?, '', 'area', ?, ?)",
        (title, now, now)).lastrowid
    # Its empty text has no links: indexed now, so the page has nothing to catch up on.
    store_links(conn, note_id, 1, [], [])
    return note_id


def _gather_text_templates(conn: sqlite3.Connection, area_id: int, now: str) -> None:
    """Moves every top-level text template (trashed ones too, so a restore brings them back
    here) under the area; a title taken there gets a number."""
    rows = conn.execute(
        "SELECT notes.id, notes.title, notes.deleted_at FROM notes JOIN note_templates ON note_templates.note_id = notes.id "
        "WHERE notes.parent_id IS NULL ORDER BY notes.id").fetchall()
    for row in rows:
        title = row["title"] if row["deleted_at"] else _numbered(conn, area_id, row["title"], row["id"])
        conn.execute("UPDATE notes SET parent_id = ?, title = ?, kind = NULL, archived_at = NULL, folder_id = NULL, "
                     "area_id = NULL, updated_at = ? WHERE id = ?", (area_id, title, now, row["id"]))


def _numbered(conn: sqlite3.Connection, parent_id: Optional[int], title: str, except_id: Optional[int] = None) -> str:
    """title, or "title (2)"... when that is taken under parent_id."""
    for n in range(1, 1000):
        candidate = title if n == 1 else "{} ({})".format(title, n)
        if _free(conn, parent_id, candidate, except_id):
            return candidate
    raise TitleTaken("There is no free title like {!r} there".format(title))


def _free(conn: sqlite3.Connection, parent_id: Optional[int], title: str, except_id: Optional[int] = None) -> bool:
    try:
        check_title_free(conn, parent_id, title, except_id)
    except TitleTaken:
        return False
    return True
