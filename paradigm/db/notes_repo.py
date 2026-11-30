"""Every read and write of notes. The only code that knows the notes table."""
import sqlite3
from datetime import datetime, timezone
from typing import Callable, Dict, List, Optional, Tuple

from paradigm.db.connection import Database
from paradigm.db.links_repo import store_links
from paradigm.notes.days import local_today
from paradigm.notes.hubs import (HUB_KINDS, BadKind, BadProjectField, clean_due, clean_kind, clean_status,
                                 clean_time_code)
from paradigm.notes.mentions import Mention
from paradigm.notes.people import split_name
from paradigm.notes.titles import BadTitle, clean_title

Clock = Callable[[], str]

__all__ = ["NoteRepository", "NoteError", "NotFound", "Conflict", "TitleTaken", "BadTitle",
           "HasChildren", "WouldCycle", "LastNote", "BadKind", "NotAProject", "NotAnArea",
           "NotTopLevel", "NotArchived", "AreaArchived", "IsAPerson", "StaysInAHub", "NoNotesUnder",
           "BadProjectField", "HoldsHubThings", "NotAResource", "TemplatesLiveHere", "live_note_row", "check_title_free", "top_note_row", "refuse_notes_under",
           "phase_in_hub", "templates_area_id"]


class NoteError(Exception):
    pass


class NotFound(NoteError):
    pass


class Conflict(NoteError):
    """The note changed since the version a save started from (another tab saved it)."""

    def __init__(self, current_version: int):
        super().__init__("The note was changed in another tab")
        self.current_version = current_version


class TitleTaken(NoteError):
    pass


class HasChildren(NoteError):
    pass


class WouldCycle(NoteError):
    pass


class LastNote(NoteError):
    """The tree is never left empty."""


class NotAProject(NoteError):
    """Only a project belongs to an area."""


class NotAnArea(NoteError):
    """A project can only be put in an area."""


class NotTopLevel(NoteError):
    """Only a whole hub (a top-level note) is archived, never a note inside one."""


class NotArchived(NoteError):
    pass


class AreaArchived(NoteError):
    """A project is never put in an archived area."""


class IsAPerson(NoteError):
    """A person's note stays at the top level and is never filed as a hub."""


class StaysInAHub(NoteError):
    """A meeting's, decision's or question's note stays directly under a hub: never at the
    top level, never filed, never under another note."""


class NoNotesUnder(NoteError):
    """A meeting, decision or question has no notes under it: its page holds its text."""


class HoldsHubThings(NoteError):
    """A resource is a plain note: one holding meetings, records, a plan, people or linked
    OneDrive folders must stay a project or an area."""


class NotAResource(NoteError):
    """Only a resource (a top-level note in Resources) goes in a folder."""


class TemplatesLiveHere(NoteError):
    """The templates area is never trashed, archived or refiled while it holds templates."""

    def __init__(self) -> None:
        super().__init__("Templates live here: move or delete them first")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


_LIVE = "deleted_at IS NULL"
# A note with a people row is a person (006_people.sql), one with a meetings row a meeting
# (007_meetings.sql), one with a decisions or questions row a decision or a question
# (008_decisions.sql), one with a phases or milestones row a phase or a milestone
# (018_phases.sql), one with a note_templates row a template (019_templates.sql): the is_*
# columns say so.
_WITH_PERSON = ("SELECT notes.*, people.note_id IS NOT NULL AS is_person, "
                "meetings.note_id IS NOT NULL AS is_meeting, meetings.agenda, meetings.agenda_version, "
                "decisions.note_id IS NOT NULL AS is_decision, "
                "questions.note_id IS NOT NULL AS is_question, "
                "phases.note_id IS NOT NULL AS is_phase, "
                "milestones.note_id IS NOT NULL AS is_milestone, "
                "note_templates.note_id IS NOT NULL AS is_template FROM notes "
                "LEFT JOIN people ON people.note_id = notes.id "
                "LEFT JOIN meetings ON meetings.note_id = notes.id "
                "LEFT JOIN decisions ON decisions.note_id = notes.id "
                "LEFT JOIN questions ON questions.note_id = notes.id "
                "LEFT JOIN phases ON phases.note_id = notes.id "
                "LEFT JOIN milestones ON milestones.note_id = notes.id "
                "LEFT JOIN note_templates ON note_templates.note_id = notes.id")


class NoteRepository:
    def __init__(self, db: Database, clock: Clock = utc_now, capture: Optional[Callable] = None,
                 replan: Optional[Callable] = None, phase_moved: Optional[Callable] = None):
        """capture: what a save does with its "@Name ?" topic lines, inside its transaction
        (capture_repo.store_captures; injected, since that code knows topics and people). It
        refuses T:/Q:/D: captures, which rolls the whole save back. replan: (conn, note ids,
        now) after notes are trashed, since a trashed phase takes its tasks off the Gantt
        (plan_tasks_repo.reschedule_for_notes). phase_moved: (conn, phase id, old project id,
        now) after a phase moves to another project, so its Gantt stories go with it
        (plan_stories_repo.follow_phase)."""
        self._db = db
        self._clock = clock
        self._capture = capture
        self._replan = replan
        self._phase_moved = phase_moved

    def tree(self) -> List[Dict]:
        """Every live note without its body: enough to draw the tree and resolve links."""
        with self._db.reading() as conn:
            rows = conn.execute(
                _WITH_PERSON + " WHERE " + _LIVE + " ORDER BY title COLLATE NOCASE, id"
            ).fetchall()
        return [_summary(row) for row in rows]

    def all_bodies(self) -> List[str]:
        """The text of every note and meeting agenda, trashed ones too (a note back from the
        trash keeps its links)."""
        with self._db.reading() as conn:
            bodies = [row[0] for row in conn.execute("SELECT body FROM notes").fetchall()]
            return bodies + [row[0] for row in conn.execute("SELECT agenda FROM meetings").fetchall()]

    def count(self) -> int:
        with self._db.reading() as conn:
            return conn.execute("SELECT count(*) FROM notes WHERE " + _LIVE).fetchone()[0]

    def get(self, note_id: int) -> Dict:
        with self._db.reading() as conn:
            row = _live_row(conn, note_id)
        note = dict(_summary(row), body=row["body"], created_at=row["created_at"])
        if row["is_meeting"]:
            note.update(agenda=row["agenda"], agenda_version=row["agenda_version"])
        return note

    def create(self, parent_id: Optional[int], title: object, body: str = "",
               links: Optional[List[str]] = None, mentions: Optional[List[Mention]] = None) -> Dict:
        """links: the wiki-link texts in body (009_links.sql), mentions its @mentions
        (011_pages.sql); links None leaves both to be read later (the note is stale until
        then)."""
        title = clean_title(title)
        now = self._clock()
        with self._db.transaction() as conn:
            if parent_id is not None:
                _refuse_notes_under(_live_row(conn, parent_id))
            _check_free(conn, parent_id, title, None)
            cursor = conn.execute(
                "INSERT INTO notes (parent_id, title, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (parent_id, title, body, now, now),
            )
            note_id = cursor.lastrowid
            if links is not None:
                store_links(conn, note_id, 1, links, mentions or [])
        return self.get(note_id)

    def save(self, note_id: int, body: str, base_version: int, force: bool = False,
             links: Optional[List[str]] = None, mentions: Optional[List[Mention]] = None,
             captures: Optional[List[Dict]] = None) -> Dict:
        """links, mentions: as for create, stored with the version the note ends on. On
        a meeting they are its whole text's: the agenda's too. captures: its "@Name ?"
        lines, made into topics once each; the answer says how many were new ("captured")."""
        captured = 0
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if row["version"] != base_version and not force:
                raise Conflict(row["version"])
            version = row["version"]
            if row["body"] != body:
                self._change(conn, note_id, "body = ?, version = version + 1", (body,))
                version += 1
            if links is not None:
                store_links(conn, note_id, version, links, mentions or [])
            if captures and self._capture:
                captured = self._capture(conn, note_id, captures, self._clock(), local_today())
        return {**self.get(note_id), "captured": captured}

    def rename(self, note_id: int, title: object) -> Dict:
        title = clean_title(title)
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if not row["title_shared"]:
                _check_free(conn, row["parent_id"], title, note_id)
            self._change(conn, note_id, "title = ?", (title,))
            if row["is_person"]:
                # A person's title is their name: keep the first and last names in step.
                first, last = split_name(title)
                conn.execute("UPDATE people SET first = ?, last = ? WHERE note_id = ?", (first, last, note_id))
        return self.get(note_id)

    def move(self, note_id: int, parent_id: Optional[int]) -> Dict:
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if parent_id is not None and row["is_person"]:
                raise IsAPerson('"{}" is a person: a person stays at the top level'.format(row["title"]))
            if parent_id is not None and row["is_template"] and parent_id != _templates_area_id(conn):
                raise IsAPerson('"{}" is a template: a template stays in Templates'.format(row["title"]))
            if _in_hub_only(row):
                _check_hub_place(conn, row, parent_id)
            if parent_id is not None:
                _refuse_if_holding_templates(conn, note_id)
                _refuse_notes_under(_live_row(conn, parent_id))
                if parent_id == note_id or note_id in _ancestors(conn, parent_id):
                    raise WouldCycle("A note cannot go under itself or under a note inside it")
            if not row["title_shared"]:
                _check_free(conn, parent_id, row["title"], note_id)
            # Only top-level notes are hubs: going under another note leaves its group.
            # Only top-level notes are archived: under another note, it shares that one's state.
            if parent_id is not None:
                self._change(conn, note_id, "parent_id = ?, kind = NULL, archived_at = NULL, folder_id = NULL", (parent_id,))
                _drop_area_links(conn, note_id)
            else:
                self._change(conn, note_id, "parent_id = ?", (parent_id,))
            if row["is_phase"] and row["parent_id"] != parent_id and self._phase_moved is not None:
                self._phase_moved(conn, note_id, row["parent_id"], self._clock())
        return self.get(note_id)

    def set_kind(self, note_id: int, kind: object) -> Dict:
        """Files a note as a project, area or resource (None: the Inbox). A nested note moves
        to the top level first, since only top-level notes are hubs."""
        kind = clean_kind(kind)
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if row["is_person"] or row["is_template"]:
                raise IsAPerson('"{}" is a {}, not a note to file'.format(row["title"], _kind(row)))
            if _in_hub_only(row):
                raise StaysInAHub('"{}" is a {}: it stays inside its hub'.format(row["title"], _kind(row)))
            if kind != "area":
                _refuse_if_holding_templates(conn, note_id)
            if kind == "resource":
                _refuse_hub_things(conn, row)
            if row["parent_id"] is not None:
                _check_free(conn, None, row["title"], note_id)
                self._change(conn, note_id, "parent_id = NULL", ())
            self._change(conn, note_id, "kind = ?", (kind,))
            if kind != "resource":
                conn.execute("UPDATE notes SET folder_id = NULL WHERE id = ?", (note_id,))
            if kind != "project":
                conn.execute("UPDATE notes SET area_id = NULL WHERE id = ?", (note_id,))
            if kind != "area":
                conn.execute("UPDATE notes SET area_id = NULL WHERE area_id = ?", (note_id,))
        return self.get(note_id)

    def set_folder(self, note_id: int, folder_id: Optional[int]) -> Dict:
        """Puts a resource in a folder (None: at the top of Resources)."""
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if row["kind"] != "resource" or row["parent_id"] is not None or row["is_person"] or row["is_template"]:
                raise NotAResource('"{}" is not a resource: only a note in Resources goes in a folder'.format(row["title"]))
            if folder_id is not None:
                folder = conn.execute("SELECT id FROM resource_folders WHERE id = ? AND deleted_at IS NULL",
                                      (folder_id,)).fetchone()
                if folder is None:
                    raise NotFound("No such folder: {}".format(folder_id))
            self._change(conn, note_id, "folder_id = ?", (folder_id,))
        return self.get(note_id)

    def set_area(self, note_id: int, area_id: Optional[int]) -> Dict:
        """Puts a project in an area (None: in no area)."""
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if row["kind"] != "project" or row["parent_id"] is not None:
                raise NotAProject('"{}" is not a project: only a project goes in an area'.format(row["title"]))
            if area_id is not None:
                area = _live_row(conn, area_id)
                if area["kind"] != "area" or area["parent_id"] is not None:
                    what = _what_it_is(area)
                    raise NotAnArea('"{}" is {}, not an area'.format(area["title"], what))
                if area["archived_at"] is not None:
                    raise AreaArchived('"{}" is archived (:restore it first)'.format(area["title"]))
            self._change(conn, note_id, "area_id = ?", (area_id,))
        return self.get(note_id)

    def set_status(self, note_id: int, status: object) -> Dict:
        """A project's state: active or on_hold."""
        status = clean_status(status)
        with self._db.transaction() as conn:
            _project_row(conn, note_id)
            self._change(conn, note_id, "status = ?", (status,))
        return self.get(note_id)

    def set_due(self, note_id: int, due: object) -> Dict:
        """A project's due date ('YYYY-MM-DD'; '' for none)."""
        due = clean_due(due)
        with self._db.transaction() as conn:
            _project_row(conn, note_id)
            self._change(conn, note_id, "due = ?", (due,))
        return self.get(note_id)

    def set_time_code(self, note_id: int, code: object) -> Dict:
        """A project's or an area's timesheet code ('' for none)."""
        code = clean_time_code(code)
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if row["kind"] not in ("project", "area") or row["parent_id"] is not None or _in_hub_only(row) \
                    or row["is_person"]:
                raise NotAProject('"{}" is not a project or an area: only they have a time code'.format(row["title"]))
            self._change(conn, note_id, "time_code = ?", (code,))
        return self.get(note_id)

    def set_archived(self, note_id: int, archived: bool) -> Tuple[Dict, int]:
        """Archives a hub with everything under it, or restores it. The kind and area link are
        kept, so it goes back to its group. Returns the note and how many notes are under it."""
        with self._db.transaction() as conn:
            row = _live_row(conn, note_id)
            if row["parent_id"] is not None:
                raise NotTopLevel('Only a whole hub is archived: "{}" is inside one'.format(row["title"]))
            if not archived and row["archived_at"] is None:
                raise NotArchived('"{}" is not archived'.format(row["title"]))
            if archived:
                _refuse_if_holding_templates(conn, note_id)
            if archived and row["archived_at"] is None:
                self._change(conn, note_id, "archived_at = ?", (self._clock(),))
            elif not archived:
                self._change(conn, note_id, "archived_at = NULL", ())
            inside = len(_subtree(conn, note_id)) - 1
        return self.get(note_id), inside

    def delete(self, note_id: int, recursive: bool = False) -> List[int]:
        """Marks the note (and, if recursive, everything under it) deleted. Returns the ids."""
        now = self._clock()
        with self._db.transaction() as conn:
            _live_row(conn, note_id)
            ids = _subtree(conn, note_id)
            _refuse_if_holding_templates(conn, note_id)
            if len(ids) > 1 and not recursive:
                raise HasChildren("The note has notes under it: :trash! deletes them too")
            live = conn.execute("SELECT count(*) FROM notes WHERE " + _LIVE).fetchone()[0]
            if live <= len(ids):
                raise LastNote("The last note cannot be deleted")
            conn.executemany(
                "UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ?",
                [(now, now, each) for each in ids],
            )
            if self._replan is not None:
                self._replan(conn, ids, now)
        return ids

    def _change(self, conn: sqlite3.Connection, note_id: int, assignment: str, values: tuple) -> None:
        # assignment is one of the fixed snippets above, never user input.
        conn.execute(
            "UPDATE notes SET {}, updated_at = ? WHERE id = ?".format(assignment),
            values + (self._clock(), note_id),
        )


def _summary(row: sqlite3.Row) -> Dict:
    return {"id": row["id"], "parent_id": row["parent_id"], "title": row["title"],
            "kind": _kind(row), "area_id": row["area_id"], "folder_id": row["folder_id"], "archived_at": row["archived_at"],
            "status": row["status"], "due": row["due"], "time_code": row["time_code"], "version": row["version"],
            "created_at": row["created_at"], "updated_at": row["updated_at"], "empty": not (row["body"] or "").strip()}


# The record kinds a note can carry, besides being a person or a template. Each lives inside
# a hub only (a phase in a project; a milestone in a project or one of its phases).
_RECORD_KINDS = ("meeting", "decision", "question", "phase", "milestone")
# The kinds that hold no notes under them: their page holds their text.
_LEAF_KINDS = ("meeting", "decision", "question", "milestone", "template")


def _kind(row: sqlite3.Row) -> Optional[str]:
    if row["is_person"]:
        return "person"
    if row["is_template"]:
        return "template"
    return next((kind for kind in _RECORD_KINDS if row["is_" + kind]), row["kind"])


def _in_hub_only(row: sqlite3.Row) -> bool:
    return _kind(row) in _RECORD_KINDS


def _check_hub_place(conn: sqlite3.Connection, row: sqlite3.Row, parent_id: Optional[int]) -> None:
    """A meeting, decision or question may move to another hub (directly under it) or to a
    phase of its own hub, a phase to another project, a milestone to a project or a phase;
    nowhere else."""
    parent = None if parent_id is None else _live_row(conn, parent_id)
    kind = _kind(row)
    if kind == "phase":
        if parent is None or not _is_project(parent):
            raise StaysInAHub('"{}" is a phase: it goes directly in a project'.format(row["title"]))
        return
    if kind == "milestone":
        if parent is None or not (_is_project(parent) or parent["is_phase"]):
            raise StaysInAHub('"{}" is a milestone: it goes in a project or one of its phases'.format(row["title"]))
        return
    if parent is not None and parent["is_phase"] and parent["parent_id"] == _top_row(conn, row["id"])["id"]:
        return
    if parent is None or parent["parent_id"] is not None or parent["is_person"] or parent["is_template"] \
            or parent["kind"] not in HUB_KINDS:
        raise StaysInAHub('"{}" is a {}: it goes directly in a project or an area, or in a phase of its own '
                          'project'.format(row["title"], kind))


def _phase_in(conn: sqlite3.Connection, hub: sqlite3.Row, phase_id: int) -> sqlite3.Row:
    """A phase directly in hub: where a meeting, decision or question made in hub may go
    instead of the hub itself."""
    phase = _live_row(conn, phase_id)
    if not phase["is_phase"] or phase["parent_id"] != hub["id"]:
        raise StaysInAHub('"{}" is not a phase of "{}": it can only go in the hub or one of its phases'.format(
            phase["title"], hub["title"]))
    return phase


def _is_project(row: sqlite3.Row) -> bool:
    return row["parent_id"] is None and row["kind"] == "project" and not row["is_person"] and not row["is_template"]


def _refuse_notes_under(parent: sqlite3.Row) -> None:
    if _kind(parent) in _LEAF_KINDS:
        raise NoNotesUnder('"{}" is a {}: it has no notes under it (write in its page instead)'.format(
            parent["title"], _kind(parent)))


def _refuse_hub_things(conn: sqlite3.Connection, row: sqlite3.Row) -> None:
    """A note filed as a resource holds no meetings, records or plan under it, and has no
    people or OneDrive folders on it: those only go on a project or an area."""
    inside = _subtree(conn, row["id"])[1:]
    marks = ",".join("?" * len(inside))
    held = 0
    if inside:
        # marks is only "?, ?, ...": the ids go in as parameters.
        held = conn.execute(
            "SELECT count(*) FROM notes WHERE id IN ({0}) AND (id IN (SELECT note_id FROM meetings) "
            "OR id IN (SELECT note_id FROM decisions) OR id IN (SELECT note_id FROM questions) "
            "OR id IN (SELECT note_id FROM phases) OR id IN (SELECT note_id FROM milestones))".format(marks),
            inside).fetchone()[0]
    linked = conn.execute("SELECT (SELECT count(*) FROM hub_people WHERE hub_id = ?) "
                          "+ (SELECT count(*) FROM file_folders WHERE note_id = ?)", (row["id"], row["id"])).fetchone()[0]
    if held or linked:
        raise HoldsHubThings('"{}" holds meetings, decisions, questions, a plan, people or OneDrive folders: '
                             'a resource is a plain note, so it stays a project or an area'.format(row["title"]))


def _templates_area_id(conn: sqlite3.Connection) -> Optional[int]:
    """The area holding the templates (035_templates_area.sql; special_hubs_repo.py makes it)."""
    row = conn.execute("SELECT note_id FROM special_hubs WHERE role = 'templates'").fetchone()
    return None if row is None else row[0]


def _refuse_if_holding_templates(conn: sqlite3.Connection, note_id: int) -> None:
    if note_id != _templates_area_id(conn):
        return
    held = conn.execute(
        "SELECT (SELECT count(*) FROM notes JOIN note_templates ON note_templates.note_id = notes.id "
        "WHERE notes.parent_id = ? AND notes." + _LIVE + ") + "
        "(SELECT count(*) FROM plan_templates WHERE area_id = ?)", (note_id, note_id)).fetchone()[0]
    if held:
        raise TemplatesLiveHere()


def _project_row(conn: sqlite3.Connection, note_id: int) -> sqlite3.Row:
    row = _live_row(conn, note_id)
    if row["kind"] != "project" or row["parent_id"] is not None or _in_hub_only(row) or row["is_person"]:
        raise NotAProject('"{}" is not a project: only a project has a status and a due date'.format(row["title"]))
    return row


def _top_row(conn: sqlite3.Connection, note_id: int) -> sqlite3.Row:
    """The top-level note holding a note (the note itself at the top)."""
    row = _live_row(conn, note_id)
    while row["parent_id"] is not None:
        row = _live_row(conn, row["parent_id"])
    return row


def _what_it_is(row: sqlite3.Row) -> str:
    if row["is_person"] or _in_hub_only(row):
        return "a " + _kind(row)
    return "a " + row["kind"] if row["kind"] else "in the Inbox"


def _drop_area_links(conn: sqlite3.Connection, note_id: int) -> None:
    """A note that stops being a hub leaves its area, and no project stays in it."""
    conn.execute("UPDATE notes SET area_id = NULL WHERE id = ? OR area_id = ?", (note_id, note_id))


def _live_row(conn: sqlite3.Connection, note_id: int) -> sqlite3.Row:
    row = conn.execute(_WITH_PERSON + " WHERE id = ? AND " + _LIVE, (note_id,)).fetchone()
    if row is None:
        raise NotFound("No such note: {}".format(note_id))
    return row


def _check_free(conn: sqlite3.Connection, parent_id: Optional[int], title: str,
                except_id: Optional[int]) -> None:
    # Meetings, decisions and questions may share titles (title_shared): they never clash.
    row = conn.execute(
        "SELECT id FROM notes WHERE ifnull(parent_id, 0) = ifnull(?, 0) AND title = ? COLLATE NOCASE "
        "AND id IS NOT ? AND title_shared = 0 AND " + _LIVE,
        (parent_id, title, except_id),
    ).fetchone()
    if row is not None:
        raise TitleTaken("There is already a note called {!r} there".format(title))


def _ancestors(conn: sqlite3.Connection, note_id: int) -> List[int]:
    rows = conn.execute(
        "WITH RECURSIVE up(id) AS (SELECT parent_id FROM notes WHERE id = ? "
        "UNION SELECT notes.parent_id FROM notes JOIN up ON notes.id = up.id) "
        "SELECT id FROM up WHERE id IS NOT NULL",
        (note_id,),
    ).fetchall()
    return [row[0] for row in rows]


def _subtree(conn: sqlite3.Connection, note_id: int) -> List[int]:
    rows = conn.execute(
        "WITH RECURSIVE down(id) AS (SELECT ? UNION SELECT notes.id FROM notes JOIN down "
        "ON notes.parent_id = down.id WHERE notes." + _LIVE + ") SELECT id FROM down",
        (note_id,),
    ).fetchall()
    return [row[0] for row in rows]


# For the other repositories that make or check notes inside their own transactions.
live_note_row = _live_row
check_title_free = _check_free
phase_in_hub = _phase_in
top_note_row = _top_row
refuse_notes_under = _refuse_notes_under
templates_area_id = _templates_area_id
