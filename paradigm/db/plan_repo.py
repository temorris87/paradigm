"""Every read and write of a project's plan: phases, milestones and the history of their
dates (018_phases.sql). The only code that knows the phases, milestones and
schedule_changes tables, and the projects' scope_final_day. A phase's or milestone's title
and text are its note's (NoteRepository renames and saves them).

A phase sits directly under its project, and may hold notes. A milestone sits under its
project or one of its phases, and holds none. The first dates set are the baseline; once the
project's scope is finalized, every change after that is written to schedule_changes with when
and why. Until then the plan is still being shaped: a move carries the baseline with it and is
not logged. A milestone of an area is always treated as finalized."""
import sqlite3
from datetime import date, datetime, timedelta
from typing import Callable, Dict, List, Optional, Tuple

from paradigm.db.connection import Database
from paradigm.db.notes_repo import (NoteError, NotFound, check_title_free, live_note_row, top_note_row,
                                    utc_now)
from paradigm.db.time_repo import holiday_dates
from paradigm.notes.days import local_today
from paradigm.notes.meetings import BadWhen, clean_day
from paradigm.notes.plans import clean_reason, clean_span_days
from paradigm.notes.scope_creep import build_report, empty_report
from paradigm.notes.titles import BadTitle, clean_title

Clock = Callable[[], str]
# Works a project's schedule out again inside the caller's transaction: (conn, project id, now).
Replan = Callable[[sqlite3.Connection, int, str], None]

__all__ = ["PlanRepository", "NotInAProject", "NotPlanned", "HasMilestones", "NotFound", "BadWhen", "BadTitle",
           "insert_phase", "insert_milestone", "write_dates", "scope_is_final"]

# The baseline column that goes with each date column.
_BASELINES = {"start": "baseline_start", "end": "baseline_end", "day": "baseline_day"}

# notes.scope_final_day holds the local day the scope was finalized on and, after a space, the
# moment on the clock that stamps schedule_changes.changed_at (UTC): "2026-11-30
# 2026-11-29T22:00:00.000Z". The day is what the app shows; the moment is where the Scope Creep
# report's moves start, so a move made just after finalizing ahead of UTC, or before a same-day
# re-finalize, lands on the right side. A bare day (036's migration) is still read.
_SCOPE_SPLIT = " "


class NotInAProject(NoteError):
    """Phases go directly in a project; milestones in a project or a phase."""


class NotPlanned(NoteError):
    """The note is not a phase or a milestone (or already is one)."""


class HasMilestones(NoteError):
    """A phase with milestones in it stays a phase until they move."""


class PlanRepository:
    def __init__(self, db: Database, clock: Clock = utc_now, today: Callable[[], str] = local_today,
                 replan: Optional[Replan] = None):
        """replan: run after a phase's dates move, since its start is where its tasks begin."""
        self._db = db
        self._clock = clock
        self._today = today
        self._replan = replan

    def plan(self) -> Dict[str, List[Dict]]:
        """Every live phase and milestone, and the date changes of each."""
        with self._db.reading() as conn:
            live = "JOIN notes ON notes.id = {}.note_id AND notes.deleted_at IS NULL"
            phases = conn.execute("SELECT phases.* FROM phases " + live.format("phases") +
                                  " ORDER BY start, end, note_id").fetchall()
            milestones = conn.execute("SELECT milestones.* FROM milestones " + live.format("milestones") +
                                      " ORDER BY day, note_id").fetchall()
            changes = conn.execute("SELECT schedule_changes.* FROM schedule_changes " +
                                   live.format("schedule_changes") + " ORDER BY schedule_changes.id").fetchall()
            counts = _phase_task_counts(conn)
        return {"phases": [_phase(row, counts.get(row["note_id"], (0, 0))) for row in phases], "milestones": [_milestone(row) for row in milestones],
                "changes": [_change(row) for row in changes]}

    def holidays(self) -> List[str]:
        """The timesheet's holidays ('YYYY-MM-DD', in order) from a month before the plan's
        first day (or today) to a year past its last: the days the front end skips when it
        counts a slip or a move in working days, as the Scope Creep report does."""
        # A transaction, not a read: holiday_dates seeds the holiday list the first time.
        with self._db.transaction() as conn:
            days = [date.fromisoformat(self._today())]
            for sql in ("SELECT start, end, baseline_start, baseline_end FROM phases",
                        "SELECT day, baseline_day FROM milestones", "SELECT old, new FROM schedule_changes"):
                days += [date.fromisoformat(value) for row in conn.execute(sql) for value in row if value]
            return [day.isoformat() for day in sorted(holiday_dates(conn, min(days) - timedelta(days=31),
                                                                    max(days) + timedelta(days=366)))]

    def scopes(self) -> Dict[str, str]:
        """{project id as text: its scope_final_day ('' = not finalized)} for every live project."""
        with self._db.reading() as conn:
            rows = conn.execute("SELECT id, scope_final_day FROM notes WHERE deleted_at IS NULL AND parent_id IS NULL "
                                "AND kind = 'project' AND id NOT IN (SELECT note_id FROM people) "
                                "AND id NOT IN (SELECT note_id FROM note_templates) ORDER BY id").fetchall()
        return {str(row["id"]): _scope_day(row["scope_final_day"]) for row in rows}

    def set_scope(self, project_id: int, final: bool) -> str:
        """Finalizes a project's scope on today (already final: it keeps its day), every phase
        and milestone re-baselined at its current dates; or takes it back to planning (the
        history so far is kept). Returns its scope_final_day. Not a project: NotFound."""
        with self._db.transaction() as conn:
            project = live_note_row(conn, project_id)
            if not _is_project(project):
                raise NotFound('"{}" is not a project'.format(project["title"]))
            if not final:
                day = ""
            elif project["scope_final_day"]:
                return _scope_day(project["scope_final_day"])
            else:
                day = self._today()
                _rebaseline(conn, project_id)
            stored = day + _SCOPE_SPLIT + self._clock() if day else ""
            conn.execute("UPDATE notes SET scope_final_day = ? WHERE id = ?", (stored, project_id))
            return day

    def scope_creep(self, project_id: int) -> Dict:
        """The Scope Creep report (notes/scope_creep.py) of a live project: its live phases and
        milestones, and their moves logged since its scope was (last) finalized. Not a project:
        NotFound."""
        # A transaction, not a read: holiday_dates seeds the holiday list the first time.
        with self._db.transaction() as conn:
            project = live_note_row(conn, project_id)
            if not _is_project(project):
                raise NotFound('"{}" is not a project'.format(project["title"]))
            final = project["scope_final_day"]
            if not final:
                return empty_report(project_id, project["title"])
            final_day = _scope_day(final)
            items = _plan_items(conn, project_id)
            changes = _changes_since(conn, [each["note_id"] for each in items], final)
            holidays = _holidays_over(conn, items, changes)
        return build_report(project_id, project["title"], final_day, items, changes, holidays)

    def create_phase(self, project_id: int, title: object, start: object, end: object) -> int:
        title, (start, end) = clean_title(title), clean_span_days(start, end)
        with self._db.transaction() as conn:
            return insert_phase(conn, project_id, title, start, end, self._clock())

    def create_milestone(self, owner_id: int, title: object, day: object) -> int:
        title, day = clean_title(title), clean_day(day)
        with self._db.transaction() as conn:
            return insert_milestone(conn, owner_id, title, day, self._clock())

    def make_phase(self, note_id: int, start: object, end: object) -> None:
        """A plain note directly under a project becomes one of its phases."""
        start, end = clean_span_days(start, end)
        with self._db.transaction() as conn:
            row = live_note_row(conn, note_id)
            if row["is_phase"] or row["is_milestone"] or row["is_meeting"] or row["is_decision"] \
                    or row["is_question"] or row["is_person"] or row["is_template"]:
                raise NotPlanned('"{}" is already something else: only a plain note becomes a phase'.format(row["title"]))
            if row["parent_id"] is None or not _is_project(live_note_row(conn, row["parent_id"])):
                raise NotInAProject('"{}" is not directly in a project: move it there first'.format(row["title"]))
            conn.execute("INSERT INTO phases (note_id, start, end, baseline_start, baseline_end) VALUES (?, ?, ?, ?, ?)",
                         (note_id, start, end, start, end))

    def unmake_phase(self, note_id: int) -> None:
        """A phase goes back to being a plain note (its date history goes with it). Its
        milestones, meetings, decisions and questions only go in a project or a phase, so
        while it holds any it stays a phase."""
        with self._db.transaction() as conn:
            row = _phase_row(conn, note_id)
            inside = conn.execute(
                "SELECT count(*) FROM milestones JOIN notes ON notes.id = milestones.note_id "
                "WHERE notes.parent_id = ? AND notes.deleted_at IS NULL", (row["note_id"],)).fetchone()[0]
            if inside:
                raise HasMilestones("It has {} milestone{} in it: move them to the project first".format(
                    inside, "" if inside == 1 else "s"))
            held = conn.execute(
                "SELECT count(*) FROM notes WHERE parent_id = ? AND deleted_at IS NULL AND (id IN "
                "(SELECT note_id FROM meetings) OR id IN (SELECT note_id FROM decisions) "
                "OR id IN (SELECT note_id FROM questions))", (row["note_id"],)).fetchone()[0]
            if held:
                raise HasMilestones("It has {} meeting{}, decision{} or question{} in it: move them to the project "
                                    "first".format(held, *(["" if held == 1 else "s"] * 3)))
            conn.execute("DELETE FROM schedule_changes WHERE note_id = ?", (note_id,))
            conn.execute("DELETE FROM phases WHERE note_id = ?", (note_id,))
            # Its tasks leave the Gantt, so the tasks that followed them start with their phase.
            if self._replan is not None:
                self._replan(conn, live_note_row(conn, note_id)["parent_id"], self._clock())

    def set_dates(self, note_id: int, values: Dict[str, object], reason: object = "") -> List[Dict]:
        """Moves a phase's start and/or end, or a milestone's day; each change is logged with
        reason. Returns the changes made."""
        reason = clean_reason(reason)
        now = self._clock()
        with self._db.transaction() as conn:
            note = live_note_row(conn, note_id)
            if note["is_phase"]:
                row = _phase_row(conn, note_id)
                start, end = clean_span_days(values.get("start", row["start"]), values.get("end", row["end"]))
                new = {"start": start, "end": end}
                table = "phases"
            elif note["is_milestone"]:
                row = conn.execute("SELECT * FROM milestones WHERE note_id = ?", (note_id,)).fetchone()
                new = {"day": clean_day(values.get("day", row["day"]))}
                table = "milestones"
            else:
                raise NotPlanned('"{}" is not a phase or a milestone'.format(note["title"]))
            moved = any(value != row[field] for field, value in new.items())
            made = write_dates(conn, table, row, new, now, reason)
            if table == "phases" and moved and self._replan is not None:
                self._replan(conn, note["parent_id"], now)
        return made

    def set_phase_done(self, note_id: int, done: bool) -> str:
        """Marks a phase done on today (done already: it keeps its day), or reopens it.
        Returns its done_day, '' when open. Not a phase: NotFound; in an archived project:
        NotInAProject, as a new milestone there is."""
        with self._db.transaction() as conn:
            live_note_row(conn, note_id)
            row = conn.execute("SELECT * FROM phases WHERE note_id = ?", (note_id,)).fetchone()
            if row is None:
                raise NotFound("That note is not a phase")
            _check_live(top_note_row(conn, note_id))
            done_day = (row["done_day"] or self._today()) if done else ""
            conn.execute("UPDATE phases SET done_day = ? WHERE note_id = ?", (done_day, note_id))
            return done_day

    def set_milestone_done(self, note_id: int, done: bool) -> Dict:
        with self._db.transaction() as conn:
            live_note_row(conn, note_id)
            row = conn.execute("SELECT * FROM milestones WHERE note_id = ?", (note_id,)).fetchone()
            if row is None:
                raise NotPlanned("That note is not a milestone")
            done_day = (row["done_day"] or self._today()) if done else ""
            conn.execute("UPDATE milestones SET done_day = ? WHERE note_id = ?", (done_day, note_id))
            return _milestone(conn.execute("SELECT * FROM milestones WHERE note_id = ?", (note_id,)).fetchone())


def insert_phase(conn: sqlite3.Connection, project_id: int, title: str, start: str, end: str, now: str) -> int:
    """A new phase note directly under a project, with its dates as the baseline (inside a
    caller's transaction; the values are clean). Returns its id."""
    project = live_note_row(conn, project_id)
    if not _is_project(project):
        raise NotInAProject('"{}" is not a project: phases go in a project'.format(project["title"]))
    _check_live(project)
    check_title_free(conn, project_id, title, None)
    note_id = conn.execute(
        "INSERT INTO notes (parent_id, title, body, created_at, updated_at) VALUES (?, ?, '', ?, ?)",
        (project_id, title, now, now)).lastrowid
    conn.execute("INSERT INTO phases (note_id, start, end, baseline_start, baseline_end) VALUES (?, ?, ?, ?, ?)",
                 (note_id, start, end, start, end))
    return note_id


def insert_milestone(conn: sqlite3.Connection, owner_id: int, title: str, day: str, now: str) -> int:
    """A new milestone note in a project or one of its phases (milestones may share titles)."""
    owner = live_note_row(conn, owner_id)
    if not (_is_project(owner) or owner["is_phase"]):
        raise NotInAProject('"{}" is not a project or a phase: milestones go in one'.format(owner["title"]))
    _check_live(top_note_row(conn, owner_id))
    note_id = conn.execute(
        "INSERT INTO notes (parent_id, title, body, created_at, updated_at, title_shared) VALUES (?, ?, '', ?, ?, 1)",
        (owner_id, title, now, now)).lastrowid
    conn.execute("INSERT INTO milestones (note_id, day, baseline_day) VALUES (?, ?, ?)", (note_id, day, day))
    return note_id


def write_dates(conn: sqlite3.Connection, table: str, row: sqlite3.Row, new: Dict[str, str], now: str,
                reason: str) -> List[Dict]:
    """Inside a caller's transaction: a phase's (table "phases") or milestone's ("milestones")
    clean new dates written over row, each change logged with reason. Before its project's
    scope is finalized, the baseline moves with it and nothing is logged. Returns the changes
    logged."""
    if table not in ("phases", "milestones") or not set(new) <= {"start", "end", "day"}:
        raise ValueError("Not a plan date: {} {}".format(table, sorted(new)))
    logged = scope_is_final(conn, row["note_id"])
    made = []
    for field, value in new.items():
        if value == row[field]:
            continue
        # table and field are checked against the fixed choices above, never taken from input.
        conn.execute("UPDATE {} SET {} = ? WHERE note_id = ?".format(table, field), (value, row["note_id"]))
        if not logged:
            conn.execute("UPDATE {} SET {} = ? WHERE note_id = ?".format(table, _BASELINES[field]),
                         (value, row["note_id"]))
            continue
        change_id = conn.execute(
            "INSERT INTO schedule_changes (note_id, field, old, new, changed_at, reason) VALUES (?, ?, ?, ?, ?, ?)",
            (row["note_id"], field, row[field], value, now, reason)).lastrowid
        made.append(_change(conn.execute("SELECT * FROM schedule_changes WHERE id = ?", (change_id,)).fetchone()))
    return made


def scope_is_final(conn: sqlite3.Connection, note_id: int) -> bool:
    """Whether a phase's or milestone's date moves are logged: its project's scope is
    finalized, or it is not in a project at all (an area's milestone)."""
    owner = conn.execute("SELECT parent_id FROM notes WHERE id = ?", (note_id,)).fetchone()
    while owner is not None and owner["parent_id"] is not None:
        owner = conn.execute("SELECT id, parent_id, kind, scope_final_day FROM notes WHERE id = ?",
                             (owner["parent_id"],)).fetchone()
        if owner is not None and owner["parent_id"] is None:
            return owner["kind"] != "project" or bool(owner["scope_final_day"])
    return True


def _rebaseline(conn: sqlite3.Connection, project_id: int) -> None:
    """Every phase and milestone of the project (in it or in one of its phases) gets its
    current dates as its baseline."""
    conn.execute("UPDATE phases SET baseline_start = start, baseline_end = end WHERE note_id IN "
                 "(SELECT id FROM notes WHERE parent_id = ?)", (project_id,))
    conn.execute("UPDATE milestones SET baseline_day = day WHERE note_id IN (SELECT id FROM notes WHERE "
                 "parent_id = ? OR parent_id IN (SELECT id FROM notes WHERE parent_id = ? "
                 "AND id IN (SELECT note_id FROM phases)))", (project_id, project_id))


def _plan_items(conn: sqlite3.Connection, project_id: int) -> List[Dict]:
    """The project's live phases and its live milestones (in it or in one of its phases), each as
    {note_id, kind, title, baseline_start, baseline_end, start, end}."""
    phases = conn.execute(
        "SELECT phases.note_id, notes.title, phases.baseline_start, phases.baseline_end, phases.start, phases.end "
        "FROM phases JOIN notes ON notes.id = phases.note_id AND notes.deleted_at IS NULL "
        "WHERE notes.parent_id = ?", (project_id,)).fetchall()
    milestones = conn.execute(
        "SELECT milestones.note_id, notes.title, milestones.baseline_day, milestones.day FROM milestones "
        "JOIN notes ON notes.id = milestones.note_id AND notes.deleted_at IS NULL WHERE notes.parent_id = ? "
        "OR notes.parent_id IN (SELECT phases.note_id FROM phases JOIN notes AS phase ON phase.id = phases.note_id "
        "AND phase.deleted_at IS NULL WHERE phase.parent_id = ?)", (project_id, project_id)).fetchall()
    return ([{"note_id": row["note_id"], "kind": "phase", "title": row["title"], "baseline_start": row["baseline_start"],
              "baseline_end": row["baseline_end"], "start": row["start"], "end": row["end"]} for row in phases] +
            [{"note_id": row["note_id"], "kind": "milestone", "title": row["title"], "baseline_start": row["baseline_day"],
              "baseline_end": row["baseline_day"], "start": row["day"], "end": row["day"]} for row in milestones])


def _changes_since(conn: sqlite3.Connection, note_ids: List[int], final: str) -> List[Dict]:
    """The logged moves of those notes since final (a stored scope_final_day): at or after its
    moment, or with only a day, made on that local day or later."""
    day, _, moment = final.partition(_SCOPE_SPLIT)
    changes: List[Dict] = []
    for note_id in note_ids:
        rows = conn.execute("SELECT * FROM schedule_changes WHERE note_id = ? ORDER BY id", (note_id,)).fetchall()
        changes.extend(_change(row) for row in rows if
                       (row["changed_at"] >= moment if moment else _local_day_of(row["changed_at"]) >= day))
    return changes


def _scope_day(stored: str) -> str:
    """The day of a stored scope_final_day ('' = not finalized)."""
    return stored.partition(_SCOPE_SPLIT)[0]


def _local_day_of(stamp: str) -> str:
    """The local day of a UTC timestamp such as changed_at ('2026-11-29T22:05:00.000Z')."""
    moment = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    if moment.tzinfo is None:
        return moment.date().isoformat()
    return moment.astimezone().date().isoformat()


def _holidays_over(conn: sqlite3.Connection, items: List[Dict], changes: List[Dict]):
    """The holidays over every day the report counts working days across."""
    days = [date.fromisoformat(day) for each in items for day in (each["baseline_end"], each["end"])]
    days += [date.fromisoformat(day) for each in changes for day in (each["old"], each["new"])]
    if not days:
        return set()
    return set(holiday_dates(conn, min(days) - timedelta(days=7), max(days) + timedelta(days=7)))


def _check_live(project: sqlite3.Row) -> None:
    if project["archived_at"] is not None:
        raise NotInAProject('"{}" is archived (restore it first)'.format(project["title"]))


def _is_project(row: sqlite3.Row) -> bool:
    return row["parent_id"] is None and row["kind"] == "project" and not row["is_person"] and not row["is_template"]


def _phase_row(conn: sqlite3.Connection, note_id: int) -> sqlite3.Row:
    live_note_row(conn, note_id)
    row = conn.execute("SELECT * FROM phases WHERE note_id = ?", (note_id,)).fetchone()
    if row is None:
        raise NotPlanned("That note is not a phase")
    return row


def _phase_task_counts(conn: sqlite3.Connection) -> Dict[int, Tuple[int, int]]:
    """{phase id: (done, total)}: the live top-level tasks on each phase note and on its
    live milestones; subtasks are the task's own steps, so they are not counted."""
    rows = conn.execute(
        "SELECT phases.note_id AS phase_id, sum(tasks.done) AS done, count(tasks.id) AS total FROM phases "
        "JOIN notes AS owner ON owner.deleted_at IS NULL AND (owner.id = phases.note_id OR "
        "(owner.parent_id = phases.note_id AND owner.id IN (SELECT note_id FROM milestones))) "
        "JOIN tasks ON tasks.note_id = owner.id AND tasks.parent_id IS NULL AND tasks.removed_at IS NULL "
        "GROUP BY phases.note_id").fetchall()
    return {row["phase_id"]: (row["done"] or 0, row["total"]) for row in rows}


def _phase(row: sqlite3.Row, counts: Tuple[int, int] = (0, 0)) -> Dict:
    return {"id": row["note_id"], "start": row["start"], "end": row["end"],
            "baseline_start": row["baseline_start"], "baseline_end": row["baseline_end"],
            "done_day": row["done_day"], "tasks_done": counts[0], "tasks_total": counts[1]}


def _milestone(row: sqlite3.Row) -> Dict:
    return {"id": row["note_id"], "day": row["day"], "baseline_day": row["baseline_day"], "done_day": row["done_day"]}


def _change(row: sqlite3.Row) -> Dict:
    return {"id": row["id"], "note_id": row["note_id"], "field": row["field"], "old": row["old"], "new": row["new"],
            "changed_at": row["changed_at"], "reason": row["reason"]}
