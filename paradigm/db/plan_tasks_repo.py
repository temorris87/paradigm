"""Scheduled tasks on a project's Gantt and the project's roles (036_gantt_schedule.sql). The
only code that knows plan_roles and the tasks' plan_* and assignee_id columns.

A scheduled task is a step of a story (037_gantt_stories.sql, plan_stories_repo.py makes and
drops them): a top-level task directly in a phase with a length (plan_days). It is done by you
(no one set), a person (assignee_id, never a delegation) or a role of the project
(plan_role_id: "Dev 1", filled with a person later). It follows its story's previous step, and
a story's first step follows every story it waits for (plan_steps.py; plan_after_id is no
longer read). Its start and end are never typed: reschedule_project works them out
(paradigm/notes/schedule.py) after every change that can move them, inside the same
transaction, and moves each phase with open scheduled tasks to cover them.

Each step is in a worker's queue (080-gantt-queue): yours, a person's (a filled role's step is
in its person's) or an unfilled role's, at that one's capacity on the project (a plan_team row,
plan_team_repo.py; none: 100%). plan_ready is the day a step that waited in its queue became
ready ('' when it didn't wait)."""
import sqlite3
from datetime import date, timedelta
from typing import Callable, Dict, List, Mapping, Optional, Sequence

from paradigm.db.connection import Database
from paradigm.db.notes_repo import NoteError, NotFound, live_note_row, utc_now
from paradigm.db.people_repo import NotAPerson, person_row
from paradigm.db.plan_repo import NotInAProject, write_dates
from paradigm.db.plan_steps import step_afters
from paradigm.db.time_repo import holiday_dates, whole_days_off
from paradigm.notes.schedule import (LOOP_MESSAGE, WORKED_OUT_REASON, BadSchedule, Piece, clean_plan_days,
                                     clean_role_name, schedule, stretched)
from paradigm.notes.tasks import BadTask

FULL_CAPACITY = 100
Clock = Callable[[], str]

__all__ = ["PlanTaskRepository", "AfterLoop", "RoleTaken", "BadSchedule", "BadTask", "NotFound", "NotAPerson",
           "NotInAProject", "reschedule_project", "reschedule_all", "reschedule_for_task", "reschedule_for_notes",
           "ensure_role", "set_who", "phase_project", "task_dict", "worker_of", "team_capacities",
           "FULL_CAPACITY",
           "set_plan_fields", "PLAN_TASK_FIELDS"]

# The fields update takes besides the id: one step's length and Who.
PLAN_TASK_FIELDS = ("plan_days", "assignee_id", "role_id", "role_name")
# What update refuses: a step's title is its story's, and what it follows comes from the story.
_NOT_A_STEP_FIELD = {"title": "A step's title is its story's: edit the story",
                     "after_id": "A step follows its story's previous step: set what the story waits for"}

# A scheduled task on the chart: live, top level, in a live phase.
_SCHEDULED = ("FROM tasks JOIN phases ON phases.note_id = tasks.note_id "
              "JOIN notes AS phase ON phase.id = tasks.note_id AND phase.deleted_at IS NULL "
              "WHERE tasks.plan_days IS NOT NULL AND tasks.removed_at IS NULL AND tasks.parent_id IS NULL ")
# The same, with what puts a step in a queue: its role's person and its story's priority.
_QUEUED = ("SELECT tasks.*, plan_roles.person_id AS role_person_id, plan_stories.position AS story_position "
           "FROM tasks JOIN phases ON phases.note_id = tasks.note_id "
           "JOIN notes AS phase ON phase.id = tasks.note_id AND phase.deleted_at IS NULL "
           "LEFT JOIN plan_roles ON plan_roles.id = tasks.plan_role_id "
           "LEFT JOIN plan_stories ON plan_stories.id = tasks.story_id "
           "WHERE tasks.plan_days IS NOT NULL AND tasks.removed_at IS NULL AND tasks.parent_id IS NULL "
           "AND phase.parent_id = ? ")
_TASK_COLUMNS = ("SELECT tasks.*, phase.parent_id AS project_id, assignee.title AS assignee_title, "
                 "plan_roles.name AS role_name, plan_roles.person_id AS role_person_id "
                 "FROM tasks JOIN phases ON phases.note_id = tasks.note_id "
                 "JOIN notes AS phase ON phase.id = tasks.note_id AND phase.deleted_at IS NULL "
                 "LEFT JOIN notes AS assignee ON assignee.id = tasks.assignee_id "
                 "LEFT JOIN plan_roles ON plan_roles.id = tasks.plan_role_id "
                 "WHERE tasks.plan_days IS NOT NULL AND tasks.removed_at IS NULL AND tasks.parent_id IS NULL ")
# A role's tasks that Fill Role moves, and that its count shows: live and on a chart.
_ROLE_TASKS = ("tasks.plan_role_id = plan_roles.id AND tasks.removed_at IS NULL AND tasks.plan_days IS NOT NULL "
               "AND tasks.note_id IN (SELECT id FROM notes WHERE deleted_at IS NULL)")
_ROLE_COLUMNS = ("SELECT plan_roles.*, person.title AS person_title, "
                 "(SELECT count(*) FROM tasks WHERE " + _ROLE_TASKS + ") AS tasks "
                 "FROM plan_roles LEFT JOIN notes AS person ON person.id = plan_roles.person_id ")


class AfterLoop(NoteError):
    def __init__(self, message: str = LOOP_MESSAGE) -> None:
        super().__init__(message)


class RoleTaken(NoteError):
    pass


class PlanTaskRepository:
    def __init__(self, db: Database, clock: Clock = utc_now):
        self._db = db
        self._clock = clock

    def tasks(self) -> List[Dict]:
        """Every scheduled task on a live project's chart, by start, then title."""
        with self._db.reading() as conn:
            rows = conn.execute(_TASK_COLUMNS + "AND phase.parent_id IN (SELECT id FROM notes WHERE deleted_at IS NULL) "
                                "ORDER BY tasks.plan_start, tasks.title COLLATE NOCASE, tasks.id").fetchall()
        return [task_dict(row) for row in rows]

    def roles(self) -> List[Dict]:
        """Every live project's roles, in the order they were made."""
        with self._db.reading() as conn:
            rows = conn.execute(_ROLE_COLUMNS + "JOIN notes AS project ON project.id = plan_roles.project_id "
                                "AND project.deleted_at IS NULL ORDER BY plan_roles.project_id, "
                                "plan_roles.position, plan_roles.id").fetchall()
        return [_role(row) for row in rows]

    def update(self, task_id: int, values: Mapping[str, object]) -> Dict:
        """Changes one step's plan_days (1 or more: a step goes at 0 through its story),
        assignee_id, role_id, role_name (None clears a person or a role)."""
        for key, why in _NOT_A_STEP_FIELD.items():
            if key in values:
                raise BadSchedule(why)
        now = self._clock()
        with self._db.transaction() as conn:
            row = _any_task_row(conn, task_id)
            project_id = phase_project(conn, row["note_id"], refuse=BadSchedule)
            if row["story_id"] is None or row["plan_days"] is None or row["parent_id"] is not None:
                raise BadSchedule("Only a story's step is on the Gantt: add it as a story")
            if "plan_days" in values:
                conn.execute("UPDATE tasks SET plan_days = ? WHERE id = ?", (clean_plan_days(values["plan_days"]), task_id))
            set_who(conn, task_id, project_id, values)
            reschedule_project(conn, project_id, now)
            return task_dict(_task_row(conn, task_id))

    # ---- roles ----

    def create_role(self, project_id: int, name: object) -> Dict:
        name = clean_role_name(name)
        with self._db.transaction() as conn:
            _project_row(conn, project_id)
            if _role_named(conn, project_id, name) is not None:
                raise RoleTaken('There is a role called "{}" already'.format(name))
            return _role(_role_row(conn, _insert_role(conn, project_id, name)))

    def rename_role(self, role_id: int, name: object) -> Dict:
        name = clean_role_name(name)
        with self._db.transaction() as conn:
            row = _role_row(conn, role_id)
            other = _role_named(conn, row["project_id"], name)
            if other is not None and other != role_id:
                raise RoleTaken('There is a role called "{}" already'.format(name))
            conn.execute("UPDATE plan_roles SET name = ? WHERE id = ?", (name, role_id))
            return _role(_role_row(conn, role_id))

    def fill_role(self, role_id: int, person_id: int) -> Dict:
        """The role is filled with a person, and each of its tasks moves to them (the role
        cleared from it). Returns {role, moved}: how many tasks moved."""
        now = self._clock()
        with self._db.transaction() as conn:
            row = _role_row(conn, role_id)
            try:
                person_row(conn, person_id)
            except NotAPerson:
                raise NotFound("No such person: {}".format(person_id)) from None
            moved = conn.execute("UPDATE tasks SET assignee_id = ?, plan_role_id = NULL WHERE id IN "
                                 "(SELECT tasks.id FROM tasks JOIN plan_roles ON plan_roles.id = ? WHERE " +
                                 _ROLE_TASKS + ")", (person_id, role_id)).rowcount
            conn.execute("UPDATE plan_roles SET person_id = ? WHERE id = ?", (person_id, role_id))
            _hand_on_capacity(conn, row["project_id"], role_id, person_id)
            reschedule_project(conn, row["project_id"], now)
            return {"role": _role(_role_row(conn, role_id)), "moved": moved}

    def remove_role(self, role_id: int) -> None:
        """The role goes; its tasks become yours."""
        now = self._clock()
        with self._db.transaction() as conn:
            row = _role_row(conn, role_id)
            conn.execute("UPDATE tasks SET plan_role_id = NULL WHERE plan_role_id = ?", (role_id,))
            conn.execute("DELETE FROM plan_team WHERE role_id = ?", (role_id,))
            conn.execute("DELETE FROM plan_roles WHERE id = ?", (role_id,))
            reschedule_project(conn, row["project_id"], now)


# ---- working the dates out, inside a caller's transaction ----

def reschedule_project(conn: sqlite3.Connection, project_id: int, now: str) -> None:
    """Works out every scheduled task's dates in a project (its due day follows its end), and
    moves each phase with open scheduled tasks to cover them, logged as worked out."""
    phases = {row["note_id"]: row for row in conn.execute(
        "SELECT phases.* FROM phases JOIN notes ON notes.id = phases.note_id "
        "WHERE notes.parent_id = ? AND notes.deleted_at IS NULL", (project_id,))}
    rows = conn.execute(_QUEUED, (project_id,)).fetchall()
    if not rows:
        return
    pieces = _pieces(conn, project_id, rows)
    starts = {note_id: date.fromisoformat(row["start"]) for note_id, row in phases.items()}
    days_off = whole_days_off(conn)
    worked = schedule(pieces, starts, _holidays(conn, pieces, starts, len(days_off)), days_off)
    for row in rows:
        start, end = (day.isoformat() for day in worked.tasks[row["id"]])
        due = row["due"] if row["done"] else end
        ready = worked.ready[row["id"]].isoformat() if row["id"] in worked.ready else ""
        if (start, end, due, ready) != (row["plan_start"], row["plan_end"], row["due"], row["plan_ready"]):
            conn.execute("UPDATE tasks SET plan_start = ?, plan_end = ?, due = ?, plan_ready = ? WHERE id = ?",
                         (start, end, due, ready, row["id"]))
    for phase_id, (start, end) in worked.phases.items():
        write_dates(conn, "phases", phases[phase_id], {"start": start.isoformat(), "end": end.isoformat()}, now,
                    WORKED_OUT_REASON)


def _pieces(conn: sqlite3.Connection, project_id: int, rows: Sequence[sqlite3.Row]) -> List[Piece]:
    """The scheduler's pieces from _QUEUED rows: each in its worker's queue, at their capacity."""
    afters = step_afters(conn, project_id)
    capacities = team_capacities(conn, project_id)
    pieces = []
    for row in rows:
        worker = worker_of(row["assignee_id"], row["plan_role_id"], row["role_person_id"])
        rank = (row["story_position"] or 0, row["step_pos"], row["id"])
        pieces.append(Piece(row["id"], row["note_id"], row["plan_days"], afters.get(row["id"], ()),
                            row["assignee_id"] is None and row["plan_role_id"] is None, bool(row["done"]),
                            row["plan_start"], row["plan_end"], worker, capacities.get(worker, FULL_CAPACITY), rank))
    return pieces


def worker_of(assignee_id: Optional[int], role_id: Optional[int], role_person_id: Optional[int]) -> str:
    """Whose queue a step is in: "person:7" (a filled role's is its person's), "role:3" or "you"."""
    if assignee_id is not None:
        return "person:{}".format(assignee_id)
    if role_id is not None:
        return "role:{}".format(role_id) if role_person_id is None else "person:{}".format(role_person_id)
    return "you"


def team_capacities(conn: sqlite3.Connection, project_id: int) -> Dict[str, int]:
    """{worker: capacity} of the project's plan_team rows (a worker with none is at 100)."""
    found = {}
    for row in conn.execute("SELECT * FROM plan_team WHERE project_id = ?", (project_id,)):
        found[worker_of(row["person_id"], row["role_id"], None)] = row["capacity"]
    return found


def _hand_on_capacity(conn: sqlite3.Connection, project_id: int, role_id: int, person_id: int) -> None:
    """A role filled: its capacity becomes its person's when they have none of their own here;
    either way the role's own row goes."""
    if conn.execute("SELECT 1 FROM plan_team WHERE project_id = ? AND person_id = ?",
                    (project_id, person_id)).fetchone() is None:
        conn.execute("UPDATE plan_team SET person_id = ?, role_id = NULL WHERE role_id = ?", (person_id, role_id))
    conn.execute("DELETE FROM plan_team WHERE role_id = ?", (role_id,))


def reschedule_all(conn: sqlite3.Connection, now: str) -> None:
    """Every live project with scheduled tasks (a holiday or a day off changed). Archived
    projects are left as they are: archiving changes nothing."""
    projects = [row[0] for row in conn.execute(
        "SELECT DISTINCT phase.parent_id " + _SCHEDULED + "AND phase.parent_id IN "
        "(SELECT id FROM notes WHERE deleted_at IS NULL AND archived_at IS NULL) ORDER BY phase.parent_id")]
    for project_id in projects:
        reschedule_project(conn, project_id, now)


def reschedule_for_notes(conn: sqlite3.Connection, note_ids: Sequence[int], now: str) -> None:
    """The projects of those notes that are phases (trashed, restored or about to be purged
    just now, live or not), so the tasks following theirs don't keep stale dates."""
    projects = set()
    for note_id in note_ids:
        row = conn.execute("SELECT notes.parent_id FROM phases JOIN notes ON notes.id = phases.note_id "
                           "WHERE phases.note_id = ?", (note_id,)).fetchone()
        if row is not None and row[0] is not None:
            projects.add(row[0])
    for project_id in sorted(projects):
        if conn.execute("SELECT 1 FROM notes WHERE id = ? AND deleted_at IS NULL AND archived_at IS NULL",
                        (project_id,)).fetchone():
            reschedule_project(conn, project_id, now)


def reschedule_for_task(conn: sqlite3.Connection, task_id: int, now: str) -> None:
    """The task's project, if the task is (or, removed just now, was) on a chart."""
    row = conn.execute("SELECT phase.parent_id FROM tasks JOIN phases ON phases.note_id = tasks.note_id "
                       "JOIN notes AS phase ON phase.id = tasks.note_id AND phase.deleted_at IS NULL "
                       "WHERE tasks.id = ? AND tasks.plan_days IS NOT NULL AND tasks.parent_id IS NULL",
                       (task_id,)).fetchone()
    if row is not None:
        reschedule_project(conn, row[0], now)


def ensure_role(conn: sqlite3.Connection, project_id: int, name: str) -> int:
    """The project's role of that name (any case), made if it has none. name is clean."""
    found = _role_named(conn, project_id, name)
    return found if found is not None else _insert_role(conn, project_id, name)


def set_plan_fields(conn: sqlite3.Connection, task_id: int, plan_days: int, role_id: Optional[int]) -> None:
    """A step task a plan template made: its length and role (checked by the template). A
    role that is filled already gives the task to its person, as Fill Role does."""
    person = None if role_id is None else conn.execute("SELECT person_id FROM plan_roles WHERE id = ?",
                                                       (role_id,)).fetchone()[0]
    if person is not None:
        role_id = None
    conn.execute("UPDATE tasks SET plan_days = ?, plan_role_id = ?, assignee_id = ? WHERE id = ?",
                 (plan_days, role_id, person, task_id))


def _holidays(conn: sqlite3.Connection, pieces: List[Piece], starts: Mapping[int, date], days_off: int):
    """The holidays over every day the schedule could reach: from the earliest phase or done
    task, past the latest phase start by twice every open length as stretched by its capacity
    (weekends; one after another, as one queue would run them) and the days off."""
    days = [*starts.values()] + [date.fromisoformat(each.start) for each in pieces if each.done and each.start]
    span = sum(stretched(each.days, each.capacity) for each in pieces if not each.done) * 2 + days_off + 60
    return set(holiday_dates(conn, min(days) - timedelta(days=7), max(starts.values()) + timedelta(days=span)))


def set_who(conn: sqlite3.Connection, task_id: int, project_id: int, values: Mapping[str, object]) -> None:
    """Who does the task (a person or a role, never both, none: You), from those of
    assignee_id, role_id and role_name that values has. role_name makes or reuses a role."""
    person, role_id, role_name = values.get("assignee_id"), values.get("role_id"), values.get("role_name")
    if person is not None and (role_id is not None or role_name is not None):
        raise BadSchedule("A task is done by a person or a role, not both")
    if person is not None:
        # The person it already has stays even if trashed since, so a form that sends Who
        # unchanged (Edit Story sends every step's Who) is not refused.
        current = conn.execute("SELECT assignee_id FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if current is None or current["assignee_id"] != person:
            person_row(conn, person)
        conn.execute("UPDATE tasks SET assignee_id = ?, plan_role_id = NULL WHERE id = ?", (person, task_id))
    elif role_name is not None:
        made = ensure_role(conn, project_id, clean_role_name(role_name))
        conn.execute("UPDATE tasks SET plan_role_id = ?, assignee_id = NULL WHERE id = ?", (made, task_id))
    elif role_id is not None:
        if _role_row(conn, role_id)["project_id"] != project_id:
            raise BadSchedule("That role belongs to another project")
        conn.execute("UPDATE tasks SET plan_role_id = ?, assignee_id = NULL WHERE id = ?", (role_id, task_id))
    else:
        if "assignee_id" in values:
            conn.execute("UPDATE tasks SET assignee_id = NULL WHERE id = ?", (task_id,))
        if "role_id" in values or "role_name" in values:
            conn.execute("UPDATE tasks SET plan_role_id = NULL WHERE id = ?", (task_id,))


def phase_project(conn: sqlite3.Connection, phase_id: int, refuse=NotFound) -> int:
    """The project a live phase is in (refuse when the note is not a phase; NotInAProject
    when its project is archived)."""
    note = live_note_row(conn, phase_id)
    if not note["is_phase"]:
        raise refuse('"{}" is not a phase: only a task directly in a phase goes on the Gantt'.format(note["title"]))
    project = live_note_row(conn, note["parent_id"])
    if project["archived_at"] is not None:
        raise NotInAProject('"{}" is archived (restore it first)'.format(project["title"]))
    return project["id"]


def _project_row(conn: sqlite3.Connection, project_id: int) -> sqlite3.Row:
    row = live_note_row(conn, project_id)
    if row["kind"] != "project" or row["parent_id"] is not None or row["is_person"] or row["is_template"]:
        raise NotInAProject('"{}" is not a project: roles belong to a project'.format(row["title"]))
    return row


def _any_task_row(conn: sqlite3.Connection, task_id: int) -> sqlite3.Row:
    row = conn.execute("SELECT tasks.* FROM tasks JOIN notes ON notes.id = tasks.note_id WHERE tasks.id = ? "
                       "AND tasks.removed_at IS NULL AND notes.deleted_at IS NULL", (task_id,)).fetchone()
    if row is None:
        raise NotFound("No such task: {}".format(task_id))
    return row


def _task_row(conn: sqlite3.Connection, task_id: int) -> sqlite3.Row:
    row = conn.execute(_TASK_COLUMNS + "AND tasks.id = ?", (task_id,)).fetchone()
    if row is None:
        raise NotFound("No such scheduled task: {}".format(task_id))
    return row


def _role_row(conn: sqlite3.Connection, role_id: int) -> sqlite3.Row:
    row = conn.execute(_ROLE_COLUMNS + "WHERE plan_roles.id = ?", (role_id,)).fetchone()
    if row is None:
        raise NotFound("No such role: {}".format(role_id))
    return row


def _role_named(conn: sqlite3.Connection, project_id: int, name: str) -> Optional[int]:
    row = conn.execute("SELECT id FROM plan_roles WHERE project_id = ? AND name = ? COLLATE NOCASE",
                       (project_id, name)).fetchone()
    return None if row is None else row[0]


def _insert_role(conn: sqlite3.Connection, project_id: int, name: str) -> int:
    position = conn.execute("SELECT ifnull(max(position), 0) + 1 FROM plan_roles WHERE project_id = ?",
                            (project_id,)).fetchone()[0]
    return conn.execute("INSERT INTO plan_roles (project_id, name, position) VALUES (?, ?, ?)",
                        (project_id, name, position)).lastrowid


def task_dict(row: sqlite3.Row) -> Dict:
    """A scheduled task as GET /api/plan gives it, from a _TASK_COLUMNS row."""
    return {"id": row["id"], "phase_id": row["note_id"], "project_id": row["project_id"], "title": row["title"],
            "plan_days": row["plan_days"], "assignee_id": row["assignee_id"], "assignee_title": row["assignee_title"],
            "role_id": row["plan_role_id"], "role_name": row["role_name"],
            "role_filled": row["role_person_id"] is not None, "story_id": row["story_id"], "step": row["step"],
            "step_pos": row["step_pos"], "start": row["plan_start"], "end": row["plan_end"], "done": bool(row["done"]),
            "worker": worker_of(row["assignee_id"], row["plan_role_id"], row["role_person_id"]),
            "queued_from": row["plan_ready"]}


def _role(row: sqlite3.Row) -> Dict:
    return {"id": row["id"], "project_id": row["project_id"], "name": row["name"], "person_id": row["person_id"],
            "person_title": row["person_title"], "tasks": row["tasks"]}
