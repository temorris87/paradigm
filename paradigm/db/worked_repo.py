"""The days you worked on a note or a task (043_worked_days.sql). The only code that knows the
worked_days table.

Writes record a day only, once per day and thing: touch() runs inside the caller's transaction
(a note save, an agenda save, a task edit, an answer). Reads give each day's live ids; Done,
Met, Decided and Answered the page reads from the tasks, meetings and records it has."""
import sqlite3
from typing import Dict, Iterable, List

from paradigm.db.connection import Database
from paradigm.notes.worked import clean_range

__all__ = ["WorkedRepository", "touch", "drop_worked"]

KINDS = ("note", "task")

# Live only: a note not trashed; a task not removed and not on a trashed note.
_LIVE_NOTES = ("SELECT worked_days.day, worked_days.ref_id FROM worked_days "
               "JOIN notes ON notes.id = worked_days.ref_id "
               "WHERE worked_days.kind = 'note' AND notes.deleted_at IS NULL "
               "AND worked_days.day BETWEEN ? AND ?")
_LIVE_TASKS = ("SELECT worked_days.day, worked_days.ref_id FROM worked_days "
               "JOIN tasks ON tasks.id = worked_days.ref_id JOIN notes ON notes.id = tasks.note_id "
               "WHERE worked_days.kind = 'task' AND tasks.removed_at IS NULL AND notes.deleted_at IS NULL "
               "AND worked_days.day BETWEEN ? AND ?")


def touch(conn: sqlite3.Connection, kind: str, ref_id: int, day: str) -> None:
    """Inside a caller's transaction: kind's ref_id was worked on, on day (once per day)."""
    if kind not in KINDS:
        raise ValueError("kind must be note or task")
    conn.execute("INSERT OR IGNORE INTO worked_days (day, kind, ref_id) VALUES (?, ?, ?)", (day, kind, ref_id))


def drop_worked(conn: sqlite3.Connection, kind: str, ref_ids: Iterable[int]) -> None:
    """Inside a caller's transaction: the days of things deleted for good (the trash purge)."""
    conn.executemany("DELETE FROM worked_days WHERE kind = ? AND ref_id = ?", [(kind, each) for each in ref_ids])


class WorkedRepository:
    def __init__(self, db: Database):
        self._db = db

    def days(self, first: object, last: object) -> List[Dict]:
        """The days from first to last (both included) with something on them, ascending:
        [{day, notes: [ids], tasks: [ids]}], each id list ascending."""
        first, last = clean_range(first, last)
        found: Dict[str, Dict] = {}
        with self._db.reading() as conn:
            for key, query in (("notes", _LIVE_NOTES), ("tasks", _LIVE_TASKS)):
                for day, ref_id in conn.execute(query, (first, last)).fetchall():
                    found.setdefault(day, {"day": day, "notes": [], "tasks": []})[key].append(ref_id)
        for entry in found.values():
            entry["notes"].sort()
            entry["tasks"].sort()
        return [found[day] for day in sorted(found)]
