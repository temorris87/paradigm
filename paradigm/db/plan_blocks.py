"""Plan blocks (035_templates_area.sql): a plan item of kind "block" places another plan
template at a working day. Reading through blocks: a template's length, the loop check, and
the expansion apply uses. Inside a caller's transaction; plan_templates_repo.py writes them."""
import sqlite3
from typing import Dict, FrozenSet, List, Tuple

from paradigm.db.notes_repo import NoteError

__all__ = ["TemplateLoop", "length", "block_end", "would_loop", "expand", "used_as_block", "LOOP_MESSAGE"]

LOOP_MESSAGE = "A template can't contain itself"


class TemplateLoop(NoteError):
    def __init__(self) -> None:
        super().__init__(LOOP_MESSAGE)


def _rows(conn: sqlite3.Connection, template_id: int) -> List[sqlite3.Row]:
    return conn.execute("SELECT * FROM plan_items WHERE template_id = ? ORDER BY start, position, id",
                        (template_id,)).fetchall()


def length(conn: sqlite3.Connection, template_id: int, chain: FrozenSet[int] = frozenset()) -> int:
    """How many working days the template runs, its blocks included (0 when empty)."""
    if template_id in chain:
        raise TemplateLoop()
    chain = chain | {template_id}
    ends = [_end(conn, row, chain) for row in _rows(conn, template_id)]
    return max(ends) + 1 if ends else 0


def block_end(conn: sqlite3.Connection, row: sqlite3.Row, chain: FrozenSet[int] = frozenset()) -> int:
    """A block's last working day: its start plus its template's length (an empty one takes a day)."""
    return row["start"] + max(length(conn, row["block_template_id"], chain), 1) - 1


def _end(conn: sqlite3.Connection, row: sqlite3.Row, chain: FrozenSet[int]) -> int:
    return block_end(conn, row, chain) if row["kind"] == "block" else row["end"]


def would_loop(conn: sqlite3.Connection, template_id: int, block_template_id: int) -> bool:
    """Whether placing block_template_id inside template_id would make a template contain
    itself: it is the same one, or holds template_id at any depth."""
    seen, todo = set(), [block_template_id]
    while todo:
        current = todo.pop()
        if current == template_id:
            return True
        if current in seen:
            continue
        seen.add(current)
        todo.extend(row[0] for row in conn.execute(
            "SELECT block_template_id FROM plan_items WHERE template_id = ? AND kind = 'block'", (current,)))
    return False


def expand(conn: sqlite3.Connection, template_id: int, shift: int = 0, path: Tuple[int, ...] = (),
           chain: FrozenSet[int] = frozenset()) -> List[Dict]:
    """The template's phases and milestones with every block replaced, recursively, by its own
    items shifted by the block's day. Each item: {key, kind, title, start, end, phase_key,
    note_template_id, tasks}; keys tell apart the same item reached through two blocks."""
    if template_id in chain:
        raise TemplateLoop()
    chain = chain | {template_id}
    found: List[Dict] = []
    for row in _rows(conn, template_id):
        if row["kind"] == "block":
            found += expand(conn, row["block_template_id"], shift + row["start"], path + (row["id"],), chain)
            continue
        found.append({"key": (path, row["id"]), "kind": row["kind"], "title": row["title"],
                      "start": shift + row["start"], "end": shift + row["end"],
                      "phase_key": None if row["phase_id"] is None else (path, row["phase_id"]),
                      "note_template_id": row["note_template_id"], "tasks": _tasks(conn, row["id"])})
    return found


def _tasks(conn: sqlite3.Connection, item_id: int) -> List[Dict]:
    return [{"id": row["id"], "parent_id": row["parent_id"], "title": row["title"], "plan_days": row["plan_days"],
             "role_name": row["role_name"], "after_task_id": row["after_task_id"]} for row in conn.execute(
        "SELECT * FROM plan_item_tasks WHERE item_id = ? ORDER BY parent_id IS NOT NULL, position, id", (item_id,))]


def used_as_block(conn: sqlite3.Connection, template_id: int) -> List[str]:
    """The titles of the other templates that place this one as a block."""
    return [row[0] for row in conn.execute(
        "SELECT title FROM plan_templates WHERE id IN (SELECT template_id FROM plan_items WHERE kind = 'block' "
        "AND block_template_id = ? AND template_id != ?) ORDER BY title COLLATE NOCASE, id",
        (template_id, template_id))]
