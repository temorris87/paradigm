"""Gantt stories, what they wait for, and each project's step list (037_gantt_stories.sql). The
only code that writes plan_stories, plan_story_waits, plan_settings and the tasks' story_id,
step and step_pos.

A story sits in one phase of its project. Each of its steps with a length is an ordinary task
in that phase (title = the story's, step = the step's name, step_pos = the step's place in the
project's list), so it shows in task lists and on the task page; a step at 0 days has no task.
Its dates are worked out by plan_tasks_repo.reschedule_project, in the same transaction as
every change here. A story follows its phase into the Trash (the live-phase filter) and is
deleted for good with it (purge_stories)."""
import sqlite3
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

from paradigm.db.connection import Database
from paradigm.db.emails_repo import remove_saved
from paradigm.db.notes_repo import NoteError, NotFound, live_note_row, utc_now
from paradigm.db.plan_repo import NotInAProject
from paradigm.db.plan_steps import project_steps, story_waits
from paradigm.db.plan_tasks_repo import AfterLoop, ensure_role, phase_project, reschedule_project, set_who
from paradigm.db.tasks_repo import insert_task, remove_task_tree
from paradigm.notes.schedule import BadSchedule, clean_plan_days, loop_path
from paradigm.notes.stories import (clean_code, clean_step_name, clean_steps, clean_story_text, find_step, loop_message,
                                    next_code, steps_to_text)
from paradigm.notes.tasks import BadTask, clean_task_title

Clock = Callable[[], str]

__all__ = ["PlanStoryRepository", "CodeTaken", "StepInUse", "AfterLoop", "BadSchedule", "BadTask", "NotFound",
           "NotInAProject", "insert_story", "add_step_task", "add_wait", "purge_stories", "follow_phase",
           "STORY_FIELDS", "LIVE_STORIES", "remove_stories", "write_steps", "set_waits", "free_code", "story_row",
           "story_phase", "check_project"]

# What story/create and story/update take besides the id.
STORY_FIELDS = ("phase_id", "title", "code", "story_text", "criteria", "steps", "waits_for")
_WHO = ("assignee_id", "role_id", "role_name")

# A live story: its phase is a live phase of a live project.
_LIVE_STORIES = ("SELECT plan_stories.* FROM plan_stories JOIN phases ON phases.note_id = plan_stories.phase_id "
                 "JOIN notes AS phase ON phase.id = plan_stories.phase_id AND phase.deleted_at IS NULL "
                 "AND phase.parent_id = plan_stories.project_id "
                 "JOIN notes AS project ON project.id = plan_stories.project_id AND project.deleted_at IS NULL ")
# A story's steps: its live tasks, in step order.
_STEP_COLUMNS = ("SELECT tasks.*, plan_roles.name AS role_name FROM tasks "
                 "LEFT JOIN plan_roles ON plan_roles.id = tasks.plan_role_id "
                 "WHERE tasks.removed_at IS NULL AND tasks.parent_id IS NULL AND tasks.plan_days IS NOT NULL ")


class CodeTaken(NoteError):
    pass


class StepInUse(NoteError):
    pass


class PlanStoryRepository:
    def __init__(self, db: Database, clock: Clock = utc_now, emails_dir: Optional[Path] = None):
        self._db = db
        self._clock = clock
        # Where the tasks' emails are saved: a step dropped takes its saved emails, as task remove does.
        self._emails_dir = emails_dir

    def stories(self) -> List[Dict]:
        """Every live story, by project, then priority."""
        with self._db.reading() as conn:
            rows = conn.execute(_LIVE_STORIES + "ORDER BY plan_stories.project_id, plan_stories.position, "
                                "plan_stories.id").fetchall()
            waits = _all_waits(conn)
            steps = _all_steps(conn)
        return [_story(row, waits.get(row["id"], []), steps.get(row["id"], [])) for row in rows]

    def next_codes(self) -> Dict[str, str]:
        """{project id: the ID a new story would get} for every project with a story, trashed
        phases' stories counted: their IDs are taken, as they come back with the phase."""
        codes: Dict[int, List[str]] = {}
        with self._db.reading() as conn:
            for project_id, code in conn.execute("SELECT project_id, code FROM plan_stories ORDER BY project_id"):
                codes.setdefault(project_id, []).append(code)
        return {str(project_id): next_code(each) for project_id, each in codes.items()}

    def settings(self) -> Dict[str, List[str]]:
        """{project id: its step list} for every live project."""
        with self._db.reading() as conn:
            ids = [row[0] for row in conn.execute(
                "SELECT notes.id FROM notes WHERE notes.kind = 'project' AND notes.parent_id IS NULL "
                "AND notes.deleted_at IS NULL AND notes.id NOT IN (SELECT note_id FROM people) "
                "AND notes.id NOT IN (SELECT note_id FROM note_templates) ORDER BY notes.id")]
            return {str(each): project_steps(conn, each) for each in ids}

    def create(self, values: Mapping[str, object]) -> Dict:
        """A new story in a phase, last in its project's priority: values has phase_id and
        title, and may have code (default the next US number), story_text, criteria, steps
        ([{step, days, assignee_id?, role_id?, role_name?}]; a step left out or at 0 has no
        task) and waits_for (story ids)."""
        title = clean_task_title(values.get("title"))
        now = self._clock()
        with self._db.transaction() as conn:
            phase_id, project_id = _story_phase(conn, values.get("phase_id"))
            plan = _clean_step_plan(project_steps(conn, project_id), values.get("steps", []))
            code = _free_code(conn, project_id, values.get("code"), None)
            story_id = insert_story(conn, project_id, phase_id, title, code)
            conn.execute("UPDATE plan_stories SET story_text = ?, criteria = ? WHERE id = ?",
                         (clean_story_text(values.get("story_text")),
                          clean_story_text(values.get("criteria"), "Acceptance criteria"), story_id))
            _write_steps(conn, story_id, phase_id, title, project_id, plan, now)
            if values.get("waits_for") is not None:
                _set_waits(conn, project_id, story_id, values["waits_for"])
            reschedule_project(conn, project_id, now)
            return _story_of(conn, story_id)

    def update(self, story_id: int, values: Mapping[str, object]) -> Dict:
        """Changes any of the create fields. steps replaces the set: a step that has a task
        keeps it (its notes, subtasks, done) with new days and Who, a step now at 0 or left
        out has its task removed, a new one gets a task. A new phase_id moves every step task
        there."""
        now = self._clock()
        with self._db.transaction() as conn:
            row = _story_row(conn, story_id)
            project_id, phase_id = row["project_id"], row["phase_id"]
            if "phase_id" in values:
                phase_id, other = _story_phase(conn, values["phase_id"])
                if other != project_id:
                    raise BadSchedule("A story moves only to another phase of its own project")
                _move_steps(conn, story_id, phase_id)
            title = row["title"]
            if "title" in values:
                title = clean_task_title(values["title"])
                conn.execute("UPDATE tasks SET title = ? WHERE story_id = ? AND removed_at IS NULL", (title, story_id))
            code = row["code"] if "code" not in values else _free_code(conn, project_id, values["code"], story_id)
            text = clean_story_text(values["story_text"]) if "story_text" in values else row["story_text"]
            criteria = (clean_story_text(values["criteria"], "Acceptance criteria") if "criteria" in values
                        else row["criteria"])
            conn.execute("UPDATE plan_stories SET phase_id = ?, title = ?, code = ?, story_text = ?, criteria = ? "
                         "WHERE id = ?", (phase_id, title, code, text, criteria, story_id))
            dropped: List[int] = []
            if "steps" in values:
                plan = _clean_step_plan(project_steps(conn, project_id), values["steps"])
                dropped = _write_steps(conn, story_id, phase_id, title, project_id, plan, now)
            if "waits_for" in values:
                _set_waits(conn, project_id, story_id, values["waits_for"] or [])
            reschedule_project(conn, project_id, now)
            story = _story_of(conn, story_id)
        remove_saved(self._emails_dir, dropped)
        return story

    def remove(self, story_id: int) -> None:
        """The story goes, and what waited for it waits for it no more; its step tasks are
        removed as task remove does (their logged time stays time worked)."""
        now = self._clock()
        with self._db.transaction() as conn:
            row = _story_row(conn, story_id)
            dropped = remove_stories(conn, [story_id], now)
            reschedule_project(conn, row["project_id"], now)
        remove_saved(self._emails_dir, dropped)

    def move(self, story_id: int, direction: object) -> Tuple[Dict, Optional[int]]:
        """The story one place down (direction 1, later) or up (-1, earlier) the project's
        priority, past the next live story of its own phase: their positions swap. Returns the
        story and the one it swapped with, or None at the phase's end (nothing changes)."""
        if type(direction) is not int or direction not in (-1, 1):  # True and 1.0 equal 1
            raise BadSchedule("direction must be -1 or 1")
        now = self._clock()
        with self._db.transaction() as conn:
            row = _story_row(conn, story_id)
            project_id = phase_project(conn, row["phase_id"])
            other = _phase_neighbour(conn, row, direction)
            if other is None:
                return _story_of(conn, story_id), None
            # Renumbered first, so two stories sharing a position still swap places.
            _renumber(conn, project_id)
            mine, theirs = (conn.execute("SELECT position FROM plan_stories WHERE id = ?", (each,)).fetchone()[0]
                            for each in (story_id, other))
            conn.executemany("UPDATE plan_stories SET position = ? WHERE id = ?",
                             [(theirs, story_id), (mine, other)])
            reschedule_project(conn, project_id, now)
            return _story_of(conn, story_id), other

    def set_settings(self, project_id: int, steps: object = None, rename: object = None) -> Dict:
        """The project's step list: rename ({from, to}) renames a step on every step task of
        the project, then steps (the whole list, in order) replaces it. A step that live
        stories use is not removed."""
        if steps is None and rename is None:
            raise BadSchedule("Send the steps, a rename, or both")
        now = self._clock()
        with self._db.transaction() as conn:
            _check_project(conn, project_id)
            current = project_steps(conn, project_id)
            if rename is not None:
                current = _rename_step(conn, project_id, current, rename)
            wanted = current if steps is None else clean_steps(steps)
            gone = [each for each in current if find_step(wanted, each) is None]
            if gone:
                _refuse_used(conn, project_id, gone)
            for name in wanted:
                old = find_step(current, name)
                if old is not None and old != name:
                    _retitle_step(conn, project_id, old, name)
            conn.execute("INSERT INTO plan_settings (project_id, steps) VALUES (?, ?) "
                         "ON CONFLICT (project_id) DO UPDATE SET steps = excluded.steps",
                         (project_id, steps_to_text(wanted)))
            conn.executemany("UPDATE tasks SET step_pos = ? WHERE step = ? AND story_id IN "
                             "(SELECT id FROM plan_stories WHERE project_id = ?)",
                             [(place, name, project_id) for place, name in enumerate(wanted)])
            reschedule_project(conn, project_id, now)
            return {"project_id": project_id, "steps": wanted}


# ---- inside a caller's transaction ----

def insert_story(conn: sqlite3.Connection, project_id: int, phase_id: int, title: str,
                 code: Optional[str] = None) -> int:
    """A story with no steps yet, last in the project's priority; code None: the next US
    number. The values are clean already. Returns its id."""
    if code is None:
        code = next_code(_codes(conn, project_id))
    position = conn.execute("SELECT ifnull(max(position), 0) + 1 FROM plan_stories WHERE project_id = ?",
                            (project_id,)).fetchone()[0]
    return conn.execute("INSERT INTO plan_stories (project_id, phase_id, code, title, position) VALUES (?, ?, ?, ?, ?)",
                        (project_id, phase_id, code, title, position)).lastrowid


def add_step_task(conn: sqlite3.Connection, story_id: int, task_id: int, step: str, step_pos: int) -> None:
    """Makes a task (already in the story's phase, with its length) one of the story's steps."""
    conn.execute("UPDATE tasks SET story_id = ?, step = ?, step_pos = ? WHERE id = ?", (story_id, step, step_pos, task_id))


def add_wait(conn: sqlite3.Connection, story_id: int, waits_for: int) -> None:
    """A wait a plan template brings (its own loop check was done on the template)."""
    conn.execute("INSERT OR IGNORE INTO plan_story_waits (story_id, waits_for_id) VALUES (?, ?)", (story_id, waits_for))


def purge_stories(conn: sqlite3.Connection, note_ids: Sequence[int]) -> None:
    """Notes going for good: the stories in those phases or projects go too, with their
    waits both ways, and a project's step list. Their tasks are deleted by the caller."""
    marks = ",".join("?" * len(note_ids))
    if not marks:
        return
    stories = [row[0] for row in conn.execute(
        "SELECT id FROM plan_stories WHERE phase_id IN ({0}) OR project_id IN ({0})".format(marks),
        [*note_ids, *note_ids])]
    _delete_stories(conn, stories)
    conn.executemany("DELETE FROM plan_settings WHERE project_id = ?", [(each,) for each in note_ids])


def follow_phase(conn: sqlite3.Connection, phase_id: int, old_project_id: Optional[int], now: str) -> None:
    """A phase moved to another project (NoteRepository.move): its stories go with it, last in
    the new project's priority. An ID the new project already has becomes its next US number,
    waits across the two projects go, a step the new project's list lacks is added to it, and
    a role becomes the new project's role of that name. Both charts are worked out again."""
    project_id = conn.execute("SELECT parent_id FROM notes WHERE id = ?", (phase_id,)).fetchone()[0]
    if project_id is None:
        return
    stories = [row[0] for row in conn.execute(
        "SELECT id FROM plan_stories WHERE phase_id = ? ORDER BY position, id", (phase_id,))]
    for story_id in stories:
        _follow_story(conn, story_id, project_id)
    # Once all of them moved, so waits between stories of the phase stay.
    conn.executemany("DELETE FROM plan_story_waits WHERE (story_id = ? OR waits_for_id = ?) AND EXISTS "
                     "(SELECT 1 FROM plan_stories AS one, plan_stories AS other WHERE one.id = story_id "
                     "AND other.id = waits_for_id AND one.project_id != other.project_id)",
                     [(each, each) for each in stories])
    _bring_steps(conn, phase_id, project_id)
    _bring_roles(conn, phase_id, project_id)
    for each in sorted({old_project_id, project_id} - {None}):
        if conn.execute("SELECT 1 FROM notes WHERE id = ? AND deleted_at IS NULL AND archived_at IS NULL",
                        (each,)).fetchone():
            reschedule_project(conn, each, now)


def _follow_story(conn: sqlite3.Connection, story_id: int, project_id: int) -> None:
    code = conn.execute("SELECT code FROM plan_stories WHERE id = ?", (story_id,)).fetchone()[0]
    if conn.execute("SELECT 1 FROM plan_stories WHERE project_id = ? AND code = ? COLLATE NOCASE AND id != ?",
                    (project_id, code, story_id)).fetchone():
        code = next_code(_codes(conn, project_id))
    position = conn.execute("SELECT ifnull(max(position), 0) + 1 FROM plan_stories WHERE project_id = ?",
                            (project_id,)).fetchone()[0]
    conn.execute("UPDATE plan_stories SET project_id = ?, code = ?, position = ? WHERE id = ?",
                 (project_id, code, position, story_id))


def _bring_steps(conn: sqlite3.Connection, phase_id: int, project_id: int) -> None:
    """Steps the moved stories use that the project's list lacks go at its end, so an edit of
    such a story does not drop that step's task; every step's place is then the new list's."""
    steps = project_steps(conn, project_id)
    used = [row[0] for row in conn.execute(
        "SELECT step FROM tasks JOIN plan_stories ON plan_stories.id = tasks.story_id "
        "WHERE plan_stories.phase_id = ? AND tasks.removed_at IS NULL AND tasks.step != '' "
        "GROUP BY step ORDER BY min(tasks.step_pos), step", (phase_id,))]
    for name in used:
        found = find_step(steps, name)
        if found is None:
            steps.append(name)
        elif found != name:
            conn.execute("UPDATE tasks SET step = ? WHERE step = ? AND story_id IN "
                         "(SELECT id FROM plan_stories WHERE phase_id = ?)", (found, name, phase_id))
    conn.execute("INSERT INTO plan_settings (project_id, steps) VALUES (?, ?) "
                 "ON CONFLICT (project_id) DO UPDATE SET steps = excluded.steps", (project_id, steps_to_text(steps)))
    conn.executemany("UPDATE tasks SET step_pos = ? WHERE step = ? AND story_id IN "
                     "(SELECT id FROM plan_stories WHERE phase_id = ?)",
                     [(place, name, phase_id) for place, name in enumerate(steps)])


def _bring_roles(conn: sqlite3.Connection, phase_id: int, project_id: int) -> None:
    """A role of the old project on the phase's tasks: the new project's role of that name."""
    for task_id, name in conn.execute(
            "SELECT tasks.id, plan_roles.name FROM tasks JOIN plan_roles ON plan_roles.id = tasks.plan_role_id "
            "WHERE tasks.note_id = ? AND plan_roles.project_id != ?", (phase_id, project_id)).fetchall():
        conn.execute("UPDATE tasks SET plan_role_id = ? WHERE id = ?", (ensure_role(conn, project_id, name), task_id))


def remove_stories(conn: sqlite3.Connection, story_ids: Sequence[int], now: str) -> List[int]:
    """Remove Story's path: each story's step tasks removed as task remove does, then the
    story with its waits both ways. Returns the ids whose saved emails go once the transaction
    is done. The caller reschedules."""
    dropped: List[int] = []
    for story_id in story_ids:
        for (task_id,) in conn.execute("SELECT id FROM tasks WHERE story_id = ? AND removed_at IS NULL",
                                       (story_id,)).fetchall():
            dropped += remove_task_tree(conn, task_id, now)[1]
    _delete_stories(conn, story_ids)
    return dropped


def _delete_stories(conn: sqlite3.Connection, story_ids: Iterable[int]) -> None:
    for story_id in story_ids:
        # Removed tasks keep their rows, so they let go of the story first.
        conn.execute("UPDATE tasks SET story_id = NULL WHERE story_id = ?", (story_id,))
        conn.execute("DELETE FROM plan_story_waits WHERE story_id = ? OR waits_for_id = ?", (story_id, story_id))
        conn.execute("DELETE FROM plan_stories WHERE id = ?", (story_id,))


def _phase_neighbour(conn: sqlite3.Connection, row: sqlite3.Row, direction: int) -> Optional[int]:
    """The live story of the same phase next to row in the priority, that way; None at the end."""
    order = [each[0] for each in conn.execute(
        _LIVE_STORIES + "WHERE plan_stories.project_id = ? AND plan_stories.phase_id = ? "
        "ORDER BY plan_stories.position, plan_stories.id", (row["project_id"], row["phase_id"]))]
    place = order.index(row["id"]) + direction
    return order[place] if 0 <= place < len(order) else None


def _renumber(conn: sqlite3.Connection, project_id: int) -> None:
    """Every story of the project (trashed phases' too, in their order) numbered from 1."""
    ids = [each[0] for each in conn.execute(
        "SELECT id FROM plan_stories WHERE project_id = ? ORDER BY position, id", (project_id,))]
    conn.executemany("UPDATE plan_stories SET position = ? WHERE id = ?",
                     [(place, each) for place, each in enumerate(ids, start=1)])


def _story_phase(conn: sqlite3.Connection, phase_id: object) -> Tuple[int, int]:
    """(phase id, its project) for a live phase of a live, unarchived project; BadSchedule
    when it is none."""
    if not isinstance(phase_id, int) or isinstance(phase_id, bool):
        raise BadSchedule("phase_id must be a phase's id")
    try:
        return phase_id, phase_project(conn, phase_id, refuse=BadSchedule)
    except NotFound:
        raise BadSchedule("No such phase: {}".format(phase_id)) from None


def _check_project(conn: sqlite3.Connection, project_id: int) -> None:
    row = live_note_row(conn, project_id)
    if row["kind"] != "project" or row["parent_id"] is not None or row["is_person"] or row["is_template"]:
        raise NotFound('"{}" is not a project'.format(row["title"]))


def _codes(conn: sqlite3.Connection, project_id: int) -> List[str]:
    return [row[0] for row in conn.execute("SELECT code FROM plan_stories WHERE project_id = ?", (project_id,))]


def _free_code(conn: sqlite3.Connection, project_id: int, raw: object, story_id: Optional[int]) -> str:
    """The story's ID, cleaned (None on a new story: the next US number), refused when another
    story of the project has it in any case (trashed phases' stories included: they come back)."""
    if raw is None and story_id is None:
        return next_code(_codes(conn, project_id))
    code = clean_code(raw)
    other = conn.execute("SELECT id FROM plan_stories WHERE project_id = ? AND code = ? COLLATE NOCASE AND id IS NOT ?",
                         (project_id, code, story_id)).fetchone()
    if other is not None:
        raise CodeTaken("{} is already used".format(code))
    return code


def _clean_step_plan(steps: Sequence[str], raw: object) -> Dict[str, Tuple[int, int, Dict[str, object]]]:
    """{step name: (its place in the list, days, Who)} for the request's steps, each named
    from the project's list once, days 0 to 260."""
    if not isinstance(raw, list):
        raise BadSchedule("steps must be a list")
    plan: Dict[str, Tuple[int, int, Dict[str, object]]] = {}
    for each in raw:
        if not isinstance(each, dict):
            raise BadSchedule("Each step is {step, days, and who does it}")
        name = find_step(steps, each.get("step"))
        if name is None:
            raise BadSchedule('There is no step "{}" in this plan'.format(each.get("step")))
        if name in plan:
            raise BadSchedule('The step "{}" is given twice'.format(name))
        plan[name] = (steps.index(name), clean_plan_days(each.get("days"), allow_zero=True), _clean_who(each))
    return plan


def _clean_who(step: Mapping[str, object]) -> Dict[str, object]:
    """All three Who fields, so a step given none is yours again; ids whole numbers or null."""
    who = {key: step.get(key) for key in _WHO}
    for key in ("assignee_id", "role_id"):
        value = who[key]
        if value is not None and (not isinstance(value, int) or isinstance(value, bool)):
            raise BadSchedule("{} must be a whole number or null".format(key))
    if who["role_name"] == "":
        who["role_name"] = None
    return who


def _write_steps(conn: sqlite3.Connection, story_id: int, phase_id: int, title: str, project_id: int,
                 plan: Mapping[str, Tuple[int, int, Dict[str, object]]], now: str) -> List[int]:
    """The story's step tasks made to match plan (see update). Returns the ids whose saved
    emails go once the transaction is done."""
    existing = {row["step"]: row["id"] for row in conn.execute(
        _STEP_COLUMNS + "AND tasks.story_id = ? ORDER BY tasks.step_pos, tasks.id", (story_id,))}
    dropped: List[int] = []
    for step, task_id in existing.items():
        if step not in plan or plan[step][1] == 0:
            dropped += remove_task_tree(conn, task_id, now)[1]
    for step, (place, days, who) in plan.items():
        if days == 0:
            continue
        task_id = existing.get(step)
        if task_id is None:
            task_id = insert_task(conn, phase_id, title, None, "", "", now)
        conn.execute("UPDATE tasks SET plan_days = ?, story_id = ?, step = ?, step_pos = ? WHERE id = ?",
                     (days, story_id, step, place, task_id))
        set_who(conn, task_id, project_id, who)
    return dropped


def _move_steps(conn: sqlite3.Connection, story_id: int, phase_id: int) -> None:
    """Every task of the story, and the subtasks under them, onto another phase."""
    conn.execute("WITH RECURSIVE down(id) AS (SELECT id FROM tasks WHERE story_id = ? "
                 "UNION ALL SELECT tasks.id FROM tasks JOIN down ON tasks.parent_id = down.id) "
                 "UPDATE tasks SET note_id = ? WHERE id IN (SELECT id FROM down)", (story_id, phase_id))


def _set_waits(conn: sqlite3.Connection, project_id: int, story_id: int, raw: object) -> None:
    """What the story waits for, replaced: other stories of its project, no loop."""
    if not isinstance(raw, list) or any(not isinstance(each, int) or isinstance(each, bool) for each in raw):
        raise BadSchedule("waits_for must be a list of story ids")
    wanted = sorted(set(raw))
    codes = dict(conn.execute("SELECT id, code FROM plan_stories WHERE project_id = ?", (project_id,)).fetchall())
    live = {row["id"] for row in conn.execute(_LIVE_STORIES + "WHERE plan_stories.project_id = ?", (project_id,))}
    # Waiting for itself is the shortest loop, refused as one below.
    for each in wanted:
        if each not in live:
            raise BadSchedule("A story waits only for other stories of the same project")
    waits = story_waits(conn, project_id)
    path = loop_path(waits, story_id, wanted)
    if path is not None:
        raise AfterLoop(loop_message(path, codes))
    conn.execute("DELETE FROM plan_story_waits WHERE story_id = ?", (story_id,))
    conn.executemany("INSERT INTO plan_story_waits (story_id, waits_for_id) VALUES (?, ?)",
                     [(story_id, each) for each in wanted])


def _rename_step(conn: sqlite3.Connection, project_id: int, current: List[str], rename: object) -> List[str]:
    if not isinstance(rename, dict):
        raise BadSchedule("rename is {from, to}")
    old = find_step(current, rename.get("from"))
    if old is None:
        raise BadSchedule('There is no step "{}" in this plan'.format(rename.get("from")))
    new = clean_step_name(rename.get("to"))
    clash = find_step(current, new)
    if clash is not None and clash != old:
        raise BadSchedule('There is a step called "{}" already'.format(clash))
    _retitle_step(conn, project_id, old, new)
    return [new if each == old else each for each in current]


def _retitle_step(conn: sqlite3.Connection, project_id: int, old: str, new: str) -> None:
    conn.execute("UPDATE tasks SET step = ? WHERE step = ? AND story_id IN "
                 "(SELECT id FROM plan_stories WHERE project_id = ?)", (new, old, project_id))


def _refuse_used(conn: sqlite3.Connection, project_id: int, gone: Sequence[str]) -> None:
    """Stories in a trashed phase count too: they come back with it, and an edit then would
    drop the step's task."""
    marks = ",".join("?" * len(gone))
    codes = [row[0] for row in conn.execute(
        "SELECT DISTINCT plan_stories.code, plan_stories.position, plan_stories.id FROM plan_stories "
        "JOIN tasks ON tasks.story_id = plan_stories.id AND tasks.removed_at IS NULL AND tasks.plan_days IS NOT NULL "
        "WHERE plan_stories.project_id = ? AND tasks.step IN ({}) "
        "ORDER BY plan_stories.position, plan_stories.id".format(marks), [project_id, *gone])]
    if codes:
        raise StepInUse("Used by {} — move their days to 0 first.".format(", ".join(codes)))


def _story_row(conn: sqlite3.Connection, story_id: int) -> sqlite3.Row:
    row = conn.execute(_LIVE_STORIES + "WHERE plan_stories.id = ?", (story_id,)).fetchone()
    if row is None:
        raise NotFound("No such story: {}".format(story_id))
    return row


def _story_of(conn: sqlite3.Connection, story_id: int) -> Dict:
    row = _story_row(conn, story_id)
    waits = [each[0] for each in conn.execute(
        "SELECT waits_for_id FROM plan_story_waits WHERE story_id = ? ORDER BY waits_for_id", (story_id,))]
    steps = [_step(each) for each in conn.execute(
        _STEP_COLUMNS + "AND tasks.story_id = ? ORDER BY tasks.step_pos, tasks.id", (story_id,))]
    return _story(row, waits, steps)


def _all_waits(conn: sqlite3.Connection) -> Dict[int, List[int]]:
    waits: Dict[int, List[int]] = {}
    for story_id, waits_for in conn.execute("SELECT story_id, waits_for_id FROM plan_story_waits "
                                            "ORDER BY story_id, waits_for_id"):
        waits.setdefault(story_id, []).append(waits_for)
    return waits


def _all_steps(conn: sqlite3.Connection) -> Dict[int, List[Dict]]:
    steps: Dict[int, List[Dict]] = {}
    for row in conn.execute(_STEP_COLUMNS + "AND tasks.story_id IS NOT NULL ORDER BY tasks.story_id, tasks.step_pos, "
                            "tasks.id"):
        steps.setdefault(row["story_id"], []).append(_step(row))
    return steps


def _step(row: sqlite3.Row) -> Dict:
    return {"task_id": row["id"], "step": row["step"], "step_pos": row["step_pos"], "days": row["plan_days"],
            "assignee_id": row["assignee_id"], "role_id": row["plan_role_id"], "role_name": row["role_name"],
            "start": row["plan_start"], "end": row["plan_end"], "done": bool(row["done"])}


def _story(row: sqlite3.Row, waits: List[int], steps: List[Dict]) -> Dict:
    starts = [each["start"] for each in steps if each["start"]]
    ends = [each["end"] for each in steps if each["end"]]
    return {"id": row["id"], "project_id": row["project_id"], "phase_id": row["phase_id"], "code": row["code"],
            "title": row["title"], "story_text": row["story_text"], "criteria": row["criteria"],
            "position": row["position"], "waits_for": waits, "steps": steps,
            "start": min(starts, default=""), "end": max(ends, default=""),
            "done": bool(steps) and all(each["done"] for each in steps)}


# For the paste (story_paste_repo.py), which writes what Add, Edit and Remove Story write.
LIVE_STORIES = _LIVE_STORIES
write_steps = _write_steps
set_waits = _set_waits
free_code = _free_code
story_row = _story_row
story_phase = _story_phase
check_project = _check_project
