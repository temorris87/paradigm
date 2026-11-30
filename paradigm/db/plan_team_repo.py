"""A project's Team on the Gantt (039_plan_team.sql, 080-gantt-queue): who works its steps (you,
people, its roles), each one's capacity there and what they have booked. The only code that
writes plan_team (plan_tasks_repo.py moves or drops a role's row when the role is filled or
removed, trash_repo.py drops rows on purge).

A missing row is 100%, so saving 100 deletes the row. A filled role has no capacity of its own:
its steps are in its person's queue, at their capacity. A dry run does the same work in the
same transaction and rolls it back, so its answer is exactly what saving would give."""
import sqlite3
from datetime import date, timedelta
from typing import Callable, Dict, List, Optional, Sequence, Tuple

from paradigm.db.connection import Database
from paradigm.db.notes_repo import NoteError, NotFound, live_note_row, utc_now
from paradigm.db.plan_repo import NotInAProject
from paradigm.db.plan_tasks_repo import FULL_CAPACITY, reschedule_project, team_capacities, worker_of
from paradigm.db.time_repo import holiday_dates, whole_days_off
from paradigm.notes.days import first_working_day
from paradigm.notes.schedule import BadSchedule, stretched

Clock = Callable[[], str]

__all__ = ["PlanTeamRepository", "BadCapacity", "StillBooked", "clean_capacity", "team_members", "CAPACITY_MESSAGE"]

CAPACITY_MESSAGE = "Capacity is a whole number from 1 to 100"

# A project's scheduled steps in live phases, with what puts each in a queue.
_STEPS = ("SELECT tasks.id, tasks.plan_days, tasks.plan_end, tasks.done, tasks.assignee_id, tasks.plan_role_id, "
          "plan_roles.person_id AS role_person_id FROM tasks JOIN phases ON phases.note_id = tasks.note_id "
          "JOIN notes AS phase ON phase.id = tasks.note_id AND phase.deleted_at IS NULL "
          "LEFT JOIN plan_roles ON plan_roles.id = tasks.plan_role_id "
          "WHERE tasks.plan_days IS NOT NULL AND tasks.removed_at IS NULL AND tasks.parent_id IS NULL "
          "AND phase.parent_id = ?")

# (delete, insert) of one member's capacity row, by kind: fixed statements, one per column.
_CAPACITY_SQL = {
    "you": ("DELETE FROM plan_team WHERE project_id = ? AND you = ?",
            "INSERT INTO plan_team (project_id, you, capacity) VALUES (?, ?, ?)"),
    "person": ("DELETE FROM plan_team WHERE project_id = ? AND person_id = ?",
               "INSERT INTO plan_team (project_id, person_id, capacity) VALUES (?, ?, ?)"),
    "role": ("DELETE FROM plan_team WHERE project_id = ? AND role_id = ?",
             "INSERT INTO plan_team (project_id, role_id, capacity) VALUES (?, ?, ?)"),
}


class BadCapacity(NoteError):
    def __init__(self, message: str = CAPACITY_MESSAGE) -> None:
        super().__init__(message)


class StillBooked(NoteError):
    pass


class _DryRun(Exception):
    """Raised inside the transaction to roll a dry run back, carrying its answer out."""

    def __init__(self, answer: Dict) -> None:
        super().__init__("dry run")
        self.answer = answer


class PlanTeamRepository:
    def __init__(self, db: Database, clock: Clock = utc_now):
        self._db = db
        self._clock = clock

    def teams(self) -> Dict[str, List[Dict]]:
        """{project id as text: its members} for every live project with stories, roles or team rows."""
        # A transaction, not a read: holiday_dates seeds the holiday list the first time.
        with self._db.transaction() as conn:
            projects = [row[0] for row in conn.execute(
                "SELECT id FROM notes WHERE deleted_at IS NULL AND id IN (SELECT project_id FROM plan_stories "
                "UNION SELECT project_id FROM plan_roles UNION SELECT project_id FROM plan_team) ORDER BY id")]
            return {str(each): team_members(conn, each) for each in projects}

    def set_capacity(self, project_id: int, who: Tuple[str, Optional[int]], capacity: object,
                     dry_run: bool = False) -> Dict:
        """who: ("you", None), ("person", id) or ("role", id). Returns {member, plan_end_before,
        plan_end, saved}; a dry run keeps nothing."""
        capacity = clean_capacity(capacity)
        try:
            with self._db.transaction() as conn:
                _project_row(conn, project_id)
                kind, target = who
                if kind == "person":
                    _person_title(conn, target)
                elif kind == "role":
                    _free_role(conn, project_id, target)
                before = _plan_end(conn, project_id)
                _write_capacity(conn, project_id, kind, target, capacity)
                reschedule_project(conn, project_id, self._clock())
                answer = {"member": _member(team_members(conn, project_id), kind, target, conn),
                          "plan_end_before": before, "plan_end": _plan_end(conn, project_id), "saved": not dry_run}
                if dry_run:
                    raise _DryRun(answer)
                return answer
        except _DryRun as rolled_back:
            return rolled_back.answer

    def remove_person(self, project_id: int, person_id: int) -> None:
        """The person's row goes; refused while they have open steps here."""
        with self._db.transaction() as conn:
            _project_row(conn, project_id)
            title = _person_title(conn, person_id)
            worker = "person:{}".format(person_id)
            steps = sum(1 for row in conn.execute(_STEPS, (project_id,))
                        if not row["done"] and _worker(row) == worker)
            if steps:
                raise StillBooked("{} still has {} step{} here: give them to someone else first".format(
                    title, steps, "" if steps == 1 else "s"))
            filled = conn.execute("SELECT name FROM plan_roles WHERE project_id = ? AND person_id = ? "
                                  "ORDER BY position, id", (project_id, person_id)).fetchone()
            if filled is not None:
                raise StillBooked("{} fills {} here: fill it with someone else or remove it first".format(
                    title, filled["name"]))
            conn.execute("DELETE FROM plan_team WHERE project_id = ? AND person_id = ?", (project_id, person_id))


def clean_capacity(raw: object) -> int:
    if not isinstance(raw, int) or isinstance(raw, bool) or not 1 <= raw <= FULL_CAPACITY:
        raise BadCapacity()
    return raw


def team_members(conn: sqlite3.Connection, project_id: int) -> List[Dict]:
    """The project's members in the strip's order: you, people by name, then roles by position
    (filled ones too, with nothing counted: their steps are their person's)."""
    rows = conn.execute(_STEPS, (project_id,)).fetchall()
    capacities = team_capacities(conn, project_id)
    roles = conn.execute("SELECT plan_roles.*, person.title AS person_title FROM plan_roles "
                         "LEFT JOIN notes AS person ON person.id = plan_roles.person_id WHERE plan_roles.project_id = ? "
                         "ORDER BY plan_roles.position, plan_roles.id", (project_id,)).fetchall()
    # Open steps put someone on the strip (done ones would keep a chip that Remove from Team could
    # never take off), and so does filling a role: "QA → Grace Liu" always points at a chip, even
    # with the role's steps in a trashed phase (0 d).
    workers = ({_worker(row) for row in rows if not row["done"]} | set(capacities)
               | {"person:{}".format(role["person_id"]) for role in roles if role["person_id"] is not None})
    people = _people(conn, sorted(int(each.split(":")[1]) for each in workers if each.startswith("person:")))
    holidays, days_off = _days_off(conn, rows)
    members = []
    if "you" in workers:
        members.append(_count(rows, "you", "you", None, "You", capacities, holidays | days_off))
    for person_id, name in people:
        member = _count(rows, "person:{}".format(person_id), "person", person_id, name, capacities, holidays)
        member["roles"] = [role["id"] for role in roles if role["person_id"] == person_id]
        members.append(member)
    for role in roles:
        filled = role["person_id"] is not None
        member = _count([] if filled else rows, "role:{}".format(role["id"]), "role", role["id"], role["name"],
                        {} if filled else capacities, holidays)
        member["filled_by"] = {"id": role["person_id"], "name": role["person_title"]} if filled else None
        members.append(member)
    return members


def _count(rows: Sequence[sqlite3.Row], worker: str, kind: str, member_id: Optional[int], name: str,
           capacities: Dict[str, int], off) -> Dict:
    """One member with the open steps in their queue: how many, the days booked (the estimates),
    the days they take at the capacity, and the working day after the last one ends."""
    capacity = capacities.get(worker, FULL_CAPACITY)
    mine = [row for row in rows if not row["done"] and _worker(row) == worker]
    ends = [date.fromisoformat(row["plan_end"]) for row in mine if row["plan_end"]]
    free_from = first_working_day(max(ends) + timedelta(days=1), off).isoformat() if ends else ""
    return {"kind": kind, "id": member_id, "name": name, "capacity": capacity, "steps": len(mine),
            "booked_days": sum(row["plan_days"] for row in mine),
            "work_days": sum(stretched(row["plan_days"], capacity) for row in mine),
            "free_from": free_from, "filled_by": None, "roles": []}


def _worker(row: sqlite3.Row) -> str:
    return worker_of(row["assignee_id"], row["plan_role_id"], row["role_person_id"])


def _people(conn: sqlite3.Connection, person_ids: Sequence[int]) -> List[Tuple[int, str]]:
    """(id, name) of those people, by name: a trashed one keeps their name, as their steps do."""
    found = []
    for person_id in person_ids:
        row = conn.execute("SELECT title FROM notes WHERE id = ?", (person_id,)).fetchone()
        if row is not None:
            found.append((person_id, row[0]))
    return sorted(found, key=lambda each: (each[1].casefold(), each[0]))


def _days_off(conn: sqlite3.Connection, rows: Sequence[sqlite3.Row]):
    """(holidays, your whole days off) over the days a free-from can fall on."""
    ends = [date.fromisoformat(row["plan_end"]) for row in rows if row["plan_end"]]
    if not ends:
        return set(), set()
    return set(holiday_dates(conn, min(ends), max(ends) + timedelta(days=60))), whole_days_off(conn)


def _member(members: List[Dict], kind: str, member_id: Optional[int], conn: sqlite3.Connection) -> Dict:
    found = next((each for each in members if each["kind"] == kind and each["id"] == member_id), None)
    if found is not None:
        return found
    # Set back to 100 with nothing to do here: no longer on the strip, but still answered.
    name = "You" if kind == "you" else _person_title(conn, member_id)
    return {"kind": kind, "id": member_id, "name": name, "capacity": FULL_CAPACITY, "steps": 0, "booked_days": 0,
            "work_days": 0, "free_from": "", "filled_by": None, "roles": []}


def _plan_end(conn: sqlite3.Connection, project_id: int) -> str:
    """The latest end of the project's open steps ('' with none)."""
    ends = [row["plan_end"] for row in conn.execute(_STEPS, (project_id,)) if not row["done"] and row["plan_end"]]
    return max(ends) if ends else ""


def _write_capacity(conn: sqlite3.Connection, project_id: int, kind: str, target: Optional[int],
                    capacity: int) -> None:
    delete, insert = _CAPACITY_SQL[kind]
    value = 1 if kind == "you" else target
    conn.execute(delete, (project_id, value))
    if capacity != FULL_CAPACITY:
        conn.execute(insert, (project_id, value, capacity))


def _project_row(conn: sqlite3.Connection, project_id: int) -> sqlite3.Row:
    try:
        row = live_note_row(conn, project_id)
    except NotFound:
        row = None
    if row is None or row["kind"] != "project" or row["parent_id"] is not None or row["is_person"] \
            or row["is_template"]:
        raise NotFound("No such project: {}".format(project_id))
    if row["archived_at"] is not None:
        raise NotInAProject('"{}" is archived (restore it first)'.format(row["title"]))
    return row


def _person_title(conn: sqlite3.Connection, person_id: Optional[int]) -> str:
    row = conn.execute("SELECT notes.title FROM people JOIN notes ON notes.id = people.note_id "
                       "WHERE people.note_id = ?", (person_id,)).fetchone()
    if row is None:
        raise NotFound("No such person: {}".format(person_id))
    return row[0]


def _free_role(conn: sqlite3.Connection, project_id: int, role_id: Optional[int]) -> None:
    """The role, if it is the project's and not filled (a filled role's capacity is its person's)."""
    row = conn.execute("SELECT plan_roles.*, person.title AS person_title FROM plan_roles "
                       "LEFT JOIN notes AS person ON person.id = plan_roles.person_id WHERE plan_roles.id = ?",
                       (role_id,)).fetchone()
    if row is None:
        raise NotFound("No such role: {}".format(role_id))
    if row["project_id"] != project_id:
        raise BadSchedule("That role belongs to another project")
    if row["person_id"] is not None:
        raise BadSchedule("{} is filled by {}: set {}'s capacity".format(row["name"], row["person_title"],
                                                                         row["person_title"]))
