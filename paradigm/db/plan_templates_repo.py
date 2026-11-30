"""Plan templates (019_templates.sql), all kept on the templates area (035_templates_area.sql):
phases and milestones placed in working days from the start, each with its standard tasks, and
blocks: another template placed at a day (plan_blocks.py reads through them). A phase or a
milestone may bring a note made from a text template. The only code that writes the
plan_templates, plan_items, plan_item_tasks and project_plans tables.

Applying one makes real phases, milestones and tasks in a project, counting working days
(weekends and the timesheet's holidays skipped) from a start day, every block expanded in
place, and fills the notes from their text templates. Saving one goes the other way: a
project's phases, milestones and their tasks become a template in the templates area.

A phase's task may bring a length, a role by name and the task it follows (036_gantt_schedule.sql):
applied, it becomes a one-step story on the project's Gantt (its first step; the story waits for
the story of the task it followed, 037_gantt_stories.sql) and the dates are worked out
(plan_tasks_repo.py). Saved, each step task is a template task again, following what it follows
on the chart."""
import sqlite3
from datetime import date, datetime, timedelta
from typing import Callable, Dict, List, Optional, Set, Tuple

from paradigm.db.connection import Database
from paradigm.db.notes_repo import NoteError, NotFound, live_note_row, utc_now
from paradigm.db.plan_blocks import TemplateLoop, block_end, expand, length, used_as_block, would_loop
from paradigm.db.plan_repo import NotInAProject, insert_milestone, insert_phase
from paradigm.db.plan_steps import project_steps, step_afters
from paradigm.db.plan_stories_repo import add_step_task, add_wait, insert_story
from paradigm.db.plan_tasks_repo import AfterLoop, ensure_role, reschedule_project, set_plan_fields
from paradigm.db.special_hubs_repo import area_in
from paradigm.db.tasks_repo import TaskRepository, close_task
from paradigm.db.time_repo import holiday_dates
from paradigm.notes.days import add_working_days, local_today, working_days_between
from paradigm.notes.meetings import BadWhen, clean_day
from paradigm.notes.schedule import BadSchedule, clean_plan_days, clean_role_name
from paradigm.notes.schedule import would_loop as after_loops
from paradigm.notes.tasks import clean_task_title
from paradigm.notes.titles import BadTitle, clean_title
from paradigm.templates.fill import day_text, fill_template

Clock = Callable[[], str]

__all__ = ["PlanTemplateRepository", "NotAnArea", "BadPlan", "BlockInUse", "TemplateLoop", "NotFound", "BadWhen",
           "BadTitle", "NotInAProject", "AfterLoop", "BadSchedule"]

# The longest a template may run, in working days (about four years).
MAX_OFFSET = 1000


class NotAnArea(NoteError):
    pass


class BadPlan(NoteError):
    pass


class BlockInUse(NoteError):
    """A template another one places as a block is not removed."""


def _local_time() -> str:
    return datetime.now().strftime("%H:%M")


class PlanTemplateRepository:
    def __init__(self, db: Database, tasks: TaskRepository, clock: Clock = utc_now,
                 local_time: Callable[[], str] = _local_time, today: Callable[[], str] = local_today):
        """local_time: what {{time}} becomes in a filled note ("14:30"); today: the day a
        filled note's ticked boxes are done on."""
        self._db = db
        self._tasks = tasks
        self._clock = clock
        self._local_time = local_time
        self._today = today

    def list(self) -> List[Dict]:
        """Every template on a live area, with its items (in order) and their tasks."""
        with self._db.reading() as conn:
            rows = conn.execute(
                "SELECT plan_templates.* FROM plan_templates JOIN notes ON notes.id = plan_templates.area_id "
                "WHERE notes.deleted_at IS NULL ORDER BY plan_templates.title COLLATE NOCASE, plan_templates.id"
            ).fetchall()
            return [_template(conn, row) for row in rows]

    def applied(self) -> List[Dict]:
        """Which template each project's plan came from."""
        with self._db.reading() as conn:
            return [dict(row) for row in conn.execute("SELECT * FROM project_plans ORDER BY project_id")]

    def get(self, template_id: int) -> Dict:
        with self._db.reading() as conn:
            return _template(conn, _template_row(conn, template_id))

    def create(self, title: object) -> Dict:
        """A new, empty template in the templates area."""
        title = clean_title(title)
        now = self._clock()
        with self._db.transaction() as conn:
            area_id = area_in(conn, now, for_new=True)
            template_id = conn.execute("INSERT INTO plan_templates (area_id, title, created_at) VALUES (?, ?, ?)",
                                       (area_id, title, now)).lastrowid
            return _template(conn, _template_row(conn, template_id))

    def rename(self, template_id: int, title: object) -> Dict:
        title = clean_title(title)
        with self._db.transaction() as conn:
            _template_row(conn, template_id)
            conn.execute("UPDATE plan_templates SET title = ? WHERE id = ?", (title, template_id))
            # A block's own title follows its template's.
            conn.execute("UPDATE plan_items SET title = ? WHERE kind = 'block' AND block_template_id = ?",
                         (title, template_id))
            return _template(conn, _template_row(conn, template_id))

    def remove(self, template_id: int) -> None:
        with self._db.transaction() as conn:
            _template_row(conn, template_id)
            users = used_as_block(conn, template_id)
            if users:
                raise BlockInUse("Used as a block in {}".format(", ".join(users)))
            items = "SELECT id FROM plan_items WHERE template_id = ?"
            conn.execute("UPDATE plan_item_tasks SET parent_id = NULL, after_task_id = NULL WHERE item_id IN ({})".format(
                items), (template_id,))
            conn.execute("DELETE FROM plan_item_tasks WHERE item_id IN ({})".format(items), (template_id,))
            conn.execute("UPDATE plan_items SET phase_id = NULL WHERE template_id = ?", (template_id,))
            conn.execute("DELETE FROM plan_items WHERE template_id = ?", (template_id,))
            conn.execute("UPDATE project_plans SET template_id = NULL WHERE template_id = ?", (template_id,))
            conn.execute("DELETE FROM plan_templates WHERE id = ?", (template_id,))

    # ---- items ----

    def add_item(self, template_id: int, kind: object, title: object, start: object, end: object = None,
                 phase_id: Optional[int] = None, block_template_id: Optional[int] = None,
                 note_template_id: Optional[int] = None) -> Dict:
        """A phase, a milestone (both may bring a note from a text template) or a block:
        block_template_id placed at start, refused when it would contain template_id."""
        kind = _clean_kind(kind)
        if kind == "block":
            return self._add_block(template_id, block_template_id, start)
        title = clean_title(title)
        start, end = _offsets(start, start if kind == "milestone" or end is None else end)
        with self._db.transaction() as conn:
            _template_row(conn, template_id)
            if phase_id is not None:
                _check_phase_item(conn, template_id, phase_id, kind)
            if note_template_id is not None:
                _text_template_row(conn, note_template_id)
            conn.execute("INSERT INTO plan_items (template_id, kind, title, start, end, phase_id, position, "
                         "note_template_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                         (template_id, kind, title, start, end, phase_id, _next_position(conn, template_id),
                          note_template_id))
            return _template(conn, _template_row(conn, template_id))

    def _add_block(self, template_id: int, block_template_id: Optional[int], start: object) -> Dict:
        if block_template_id is None:
            raise BadPlan("A block needs the plan template it places")
        start, _ = _offsets(start, start)
        with self._db.transaction() as conn:
            _template_row(conn, template_id)
            block = _template_row(conn, block_template_id)
            if would_loop(conn, template_id, block_template_id):
                raise TemplateLoop()
            conn.execute("INSERT INTO plan_items (template_id, kind, title, start, end, position, block_template_id) "
                         "VALUES (?, 'block', ?, ?, ?, ?, ?)",
                         (template_id, block["title"], start, start, _next_position(conn, template_id),
                          block_template_id))
            return _template(conn, _template_row(conn, template_id))

    def update_item(self, item_id: int, values: Dict[str, object]) -> Dict:
        """Changes an item's title, start or end (a milestone has one day: end follows start;
        a block has only its start), or its note_template_id (None: no note from a template)."""
        with self._db.transaction() as conn:
            row = _item_row(conn, item_id)
            if row["kind"] == "block":
                if "title" in values or "note_template_id" in values:
                    raise BadPlan("A block takes its name from its template, and brings no note of its own")
                start, _ = _offsets(values.get("start", row["start"]), values.get("start", row["start"]))
                conn.execute("UPDATE plan_items SET start = ?, end = ? WHERE id = ?", (start, start, item_id))
                return _template(conn, _template_row(conn, row["template_id"]))
            title = clean_title(values["title"]) if "title" in values else row["title"]
            start = values.get("start", row["start"])
            end = start if row["kind"] == "milestone" else values.get("end", row["end"])
            start, end = _offsets(start, end)
            # Only a new choice is checked: the stored one may be in the trash (kept, skipped on apply).
            note_template_id = values.get("note_template_id", row["note_template_id"])
            if "note_template_id" in values and note_template_id is not None:
                _text_template_row(conn, note_template_id)
            conn.execute("UPDATE plan_items SET title = ?, start = ?, end = ?, note_template_id = ? WHERE id = ?",
                         (title, start, end, note_template_id, item_id))
            return _template(conn, _template_row(conn, row["template_id"]))

    def remove_item(self, item_id: int) -> Dict:
        with self._db.transaction() as conn:
            row = _item_row(conn, item_id)
            conn.execute("UPDATE plan_items SET phase_id = NULL WHERE phase_id = ?", (item_id,))
            conn.execute("UPDATE plan_item_tasks SET parent_id = NULL, after_task_id = NULL WHERE item_id = ?", (item_id,))
            # Tasks of other items that followed one of its tasks start with their phase.
            conn.execute("UPDATE plan_item_tasks SET after_task_id = NULL WHERE after_task_id IN "
                         "(SELECT id FROM plan_item_tasks WHERE item_id = ?)", (item_id,))
            conn.execute("DELETE FROM plan_item_tasks WHERE item_id = ?", (item_id,))
            conn.execute("DELETE FROM plan_items WHERE id = ?", (item_id,))
            return _template(conn, _template_row(conn, row["template_id"]))

    def add_task(self, item_id: int, title: object, parent_id: Optional[int] = None, plan_days: object = None,
                 role_name: object = "", after_task_id: Optional[int] = None) -> Dict:
        """A task on a phase or milestone (or a subtask, one level deep). A phase's task may
        have a length (plan_days), a role by name ('' = You) and an After, another task of
        the same template with a length."""
        title = clean_task_title(title)
        with self._db.transaction() as conn:
            row = _item_row(conn, item_id)
            if row["kind"] == "block":
                raise BadPlan("A block's tasks are its template's: add them there")
            if parent_id is not None:
                parent = conn.execute("SELECT * FROM plan_item_tasks WHERE id = ?", (parent_id,)).fetchone()
                if parent is None or parent["item_id"] != item_id or parent["parent_id"] is not None:
                    raise BadPlan("A subtask goes under a task of the same item, one level deep")
            plan = _clean_task_plan(conn, row, parent_id, None, plan_days, role_name, after_task_id)
            position = conn.execute("SELECT ifnull(max(position), 0) + 1 FROM plan_item_tasks WHERE item_id = ?",
                                    (item_id,)).fetchone()[0]
            conn.execute("INSERT INTO plan_item_tasks (item_id, parent_id, title, position, plan_days, role_name, "
                         "after_task_id) VALUES (?, ?, ?, ?, ?, ?, ?)", (item_id, parent_id, title, position, *plan))
            return _template(conn, _template_row(conn, row["template_id"]))

    def update_task(self, task_id: int, values: Dict[str, object]) -> Dict:
        """Changes any of a template task's title, plan_days (None: no length, and so no role
        or After, and the tasks that followed it follow none), role_name, after_task_id.
        Returns the task."""
        with self._db.transaction() as conn:
            row = _template_task_row(conn, task_id)
            item = _item_row(conn, row["item_id"])
            title = clean_task_title(values["title"]) if "title" in values else row["title"]
            plan_days = values.get("plan_days", row["plan_days"])
            if plan_days is None:
                plan = (None, "", None)
                conn.execute("UPDATE plan_item_tasks SET after_task_id = NULL WHERE after_task_id = ?", (task_id,))
            else:
                plan = _clean_task_plan(conn, item, row["parent_id"], task_id, plan_days,
                                        values.get("role_name", row["role_name"]),
                                        values.get("after_task_id", row["after_task_id"]))
            conn.execute("UPDATE plan_item_tasks SET title = ?, plan_days = ?, role_name = ?, after_task_id = ? "
                         "WHERE id = ?", (title, *plan, task_id))
            return _template_task(_template_task_row(conn, task_id))

    def remove_task(self, task_id: int) -> Dict:
        with self._db.transaction() as conn:
            row = conn.execute("SELECT * FROM plan_item_tasks WHERE id = ?", (task_id,)).fetchone()
            if row is None:
                raise NotFound("No such template task: {}".format(task_id))
            conn.execute("UPDATE plan_item_tasks SET after_task_id = NULL WHERE after_task_id = ?", (task_id,))
            conn.execute("DELETE FROM plan_item_tasks WHERE parent_id = ?", (task_id,))
            conn.execute("DELETE FROM plan_item_tasks WHERE id = ?", (task_id,))
            return _template(conn, _template_row(conn, _item_row(conn, row["item_id"])["template_id"]))

    # ---- applying and saving ----

    def apply(self, template_id: int, project_id: int, start: object) -> Dict:
        """Makes the template's phases, milestones and tasks in a project, its blocks expanded
        in place, counting working days from start, and fills the notes that come from text
        templates. Returns {phases, milestones, tasks}: how many of each were made, and notes:
        the ids of the notes filled from a text template."""
        start = date.fromisoformat(clean_day(start))
        now = self._clock()
        with self._db.transaction() as conn:
            template = _template_row(conn, template_id)
            items = expand(conn, template_id)
            if not items:
                raise BadPlan('"{}" has nothing in it yet: add a phase or a milestone first'.format(template["title"]))
            holidays = _holidays(conn, start, max(item["end"] for item in items))
            day = lambda offset: add_working_days(start, offset, holidays)  # noqa: E731
            made_notes: Dict[tuple, int] = {}
            counts = {"phases": 0, "milestones": 0, "tasks": 0}
            for item in [each for each in items if each["kind"] == "phase"]:
                title = _free_phase_title(conn, project_id, item["title"])
                made_notes[item["key"]] = insert_phase(conn, project_id, title, day(item["start"]).isoformat(),
                                                       day(item["end"]).isoformat(), now)
                item["made_title"] = title
                counts["phases"] += 1
            for item in [each for each in items if each["kind"] == "milestone"]:
                owner = made_notes.get(item["phase_key"], project_id)
                made_notes[item["key"]] = insert_milestone(conn, owner, item["title"], day(item["start"]).isoformat(), now)
                item["made_title"] = item["title"]
                counts["milestones"] += 1
            filled = []
            # {(block path, template task id): task made}: an After is in the same template copy.
            made_tasks: Dict[tuple, int] = {}
            for item in items:
                note_id = made_notes[item["key"]]
                made: Dict[int, int] = {}
                for task in item["tasks"]:
                    made[task["id"]] = self._tasks.insert(conn, note_id, task["title"], made.get(task["parent_id"]))
                    made_tasks[(item["key"][0], task["id"])] = made[task["id"]]
                    counts["tasks"] += 1
                body = _text_template_body(conn, item["note_template_id"])
                if body is not None:
                    counts["tasks"] += self._fill_note(conn, note_id, body, day(item["start"]), item["made_title"])
                    filled.append(note_id)
            _schedule_made_tasks(conn, project_id, items, made_tasks, made_notes)
            reschedule_project(conn, project_id, now)
            conn.execute("INSERT INTO project_plans (project_id, template_id, title, applied_at) VALUES (?, ?, ?, ?) "
                         "ON CONFLICT (project_id) DO UPDATE SET template_id = excluded.template_id, "
                         "title = excluded.title, applied_at = excluded.applied_at",
                         (project_id, template_id, template["title"], now))
        return dict(counts, notes=filled)

    def _fill_note(self, conn: sqlite3.Connection, note_id: int, body: str, start: date, title: str) -> int:
        """A new phase's or milestone's text from a text template, its boxes made tasks on it.
        Returns how many tasks were made."""
        filled = fill_template(body, date=day_text(start), time=self._local_time(), title=title)
        conn.execute("UPDATE notes SET body = ? WHERE id = ?", (filled.text, note_id))
        made: List[int] = []
        for task in filled.tasks:
            parent = None if task.parent is None else made[task.parent]
            made.append(self._tasks.insert(conn, note_id, clean_task_title(task.title), parent))
            if task.done:
                close_task(conn, made[-1], self._today())
        return len(made)

    def save_from(self, project_id: int, title: object) -> Dict:
        """A project's phases and milestones (with their tasks) as a new template in the
        templates area: dates become working days from its first phase or milestone."""
        title = clean_title(title)
        with self._db.transaction() as conn:
            project = live_note_row(conn, project_id)
            if project["kind"] != "project" or project["parent_id"] is not None:
                raise NotInAProject('"{}" is not a project'.format(project["title"]))
            phases = conn.execute(
                "SELECT notes.id, notes.title, phases.start, phases.end FROM phases JOIN notes ON notes.id = phases.note_id "
                "WHERE notes.parent_id = ? AND notes.deleted_at IS NULL ORDER BY phases.start, notes.id",
                (project_id,)).fetchall()
            phase_ids = [row["id"] for row in phases]
            marks = ",".join("?" * len(phase_ids))
            milestones = conn.execute(
                "SELECT notes.id, notes.title, notes.parent_id, milestones.day FROM milestones "
                "JOIN notes ON notes.id = milestones.note_id WHERE notes.deleted_at IS NULL AND (notes.parent_id = ? {}) "
                "ORDER BY milestones.day, notes.id".format("OR notes.parent_id IN ({})".format(marks) if marks else ""),
                [project_id] + phase_ids).fetchall()
            days = [row["start"] for row in phases] + [row["day"] for row in milestones]
            if not days:
                raise BadPlan('"{}" has no phases or milestones to save'.format(project["title"]))
            first = date.fromisoformat(min(days))
            last = date.fromisoformat(max([row["end"] for row in phases] + days))
            holidays = _holidays(conn, first, working_days_between(first, last))
            offset = lambda text: working_days_between(first, date.fromisoformat(text), holidays)  # noqa: E731
            now = self._clock()
            template_id = conn.execute("INSERT INTO plan_templates (area_id, title, created_at) VALUES (?, ?, ?)",
                                       (area_in(conn, now, for_new=True), title, now)).lastrowid
            item_of: Dict[int, int] = {}
            position = 0
            for row in phases:
                position += 1
                item_of[row["id"]] = conn.execute(
                    "INSERT INTO plan_items (template_id, kind, title, start, end, position) VALUES (?, 'phase', ?, ?, ?, ?)",
                    (template_id, row["title"], offset(row["start"]), max(offset(row["start"]), offset(row["end"])),
                     position)).lastrowid
            for row in milestones:
                position += 1
                at = offset(row["day"])
                item_of[row["id"]] = conn.execute(
                    "INSERT INTO plan_items (template_id, kind, title, start, end, phase_id, position) "
                    "VALUES (?, 'milestone', ?, ?, ?, ?, ?)",
                    (template_id, row["title"], at, at, item_of.get(row["parent_id"]), position)).lastrowid
            copied: Dict[int, int] = {}
            for note_id, item_id in item_of.items():
                copied.update(_copy_tasks(conn, note_id, item_id))
            _copy_afters(conn, copied, step_afters(conn, project_id))
            return _template(conn, _template_row(conn, template_id))


def _copy_tasks(conn: sqlite3.Connection, note_id: int, item_id: int) -> Dict[int, int]:
    """A note's tasks copied onto a template item, with their length and role (a person's task
    is saved as You). Returns {task id: template task id} of the top-level ones."""
    rows = conn.execute("SELECT tasks.*, plan_roles.name AS role_name FROM tasks "
                        "LEFT JOIN plan_roles ON plan_roles.id = tasks.plan_role_id "
                        "WHERE note_id = ? AND removed_at IS NULL ORDER BY parent_id IS NOT NULL, "
                        "position, tasks.id", (note_id,)).fetchall()
    phase = conn.execute("SELECT 1 FROM phases WHERE note_id = ?", (note_id,)).fetchone() is not None
    made: Dict[int, int] = {}
    for position, row in enumerate(rows, 1):
        parent = made.get(row["parent_id"]) if row["parent_id"] is not None else None
        if row["parent_id"] is not None and parent is None:
            continue
        scheduled = phase and row["parent_id"] is None and row["plan_days"] is not None
        made_id = conn.execute(
            "INSERT INTO plan_item_tasks (item_id, parent_id, title, position, plan_days, role_name) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (item_id, parent, row["title"], position, row["plan_days"] if scheduled else None,
             (row["role_name"] or "") if scheduled else "")).lastrowid
        # Templates hold one level of subtasks: a subtask's own subtasks are left out.
        if row["parent_id"] is None:
            made[row["id"]] = made_id
    return made


def _copy_afters(conn: sqlite3.Connection, copied: Dict[int, int], afters: Dict[int, Tuple[int, ...]]) -> None:
    """Each saved step task's After, as the template task it was saved as: its story's previous
    step, or the last step of the first story its story waits for (a template task follows one)."""
    for task_id, template_task_id in copied.items():
        after = next((each for each in afters.get(task_id, ()) if each in copied), None)
        if after is not None:
            conn.execute("UPDATE plan_item_tasks SET after_task_id = ? WHERE id = ? AND plan_days IS NOT NULL",
                         (copied[after], template_task_id))


def _schedule_made_tasks(conn: sqlite3.Connection, project_id: int, items: List[Dict],
                         made_tasks: Dict[tuple, int], made_notes: Dict[tuple, int]) -> None:
    """The tasks just made from a phase's template tasks with a length: each the one step (the
    project's first) of a new story on the Gantt, each role made in the project by name (or its
    own of that name reused). A task that followed another makes its story wait for that one's."""
    first_step = project_steps(conn, project_id)[0]
    # {(block path, template task id): story made}: an After is in the same template copy.
    story_of: Dict[tuple, int] = {}
    followed: List[Tuple[tuple, tuple]] = []
    for item in items:
        if item["kind"] != "phase":
            continue
        path = item["key"][0]
        for task in item["tasks"]:
            if task["plan_days"] is None or task["parent_id"] is not None:
                continue
            role_id = ensure_role(conn, project_id, task["role_name"]) if task["role_name"] else None
            task_id = made_tasks[(path, task["id"])]
            set_plan_fields(conn, task_id, task["plan_days"], role_id)
            story_id = insert_story(conn, project_id, made_notes[item["key"]], task["title"])
            add_step_task(conn, story_id, task_id, first_step, 0)
            story_of[(path, task["id"])] = story_id
            if task["after_task_id"] is not None:
                followed.append(((path, task["id"]), (path, task["after_task_id"])))
    for follower, leader in followed:
        if leader in story_of:
            add_wait(conn, story_of[follower], story_of[leader])


def _clean_task_plan(conn: sqlite3.Connection, item: sqlite3.Row, parent_id: Optional[int], task_id: Optional[int],
                     plan_days: object, role_name: object, after_task_id: object) -> Tuple:
    """(plan_days, role_name, after_task_id) for a template task, checked: only a phase's
    top-level task has a length, and only one with a length a role or an After."""
    role_name = "" if role_name in (None, "") else clean_role_name(role_name)
    if plan_days is None:
        if role_name or after_task_id is not None:
            raise BadSchedule("Give the task a length in working days first")
        return None, "", None
    plan_days = clean_plan_days(plan_days)
    if item["kind"] != "phase" or parent_id is not None:
        raise BadSchedule("Only a phase's own task has a length, not a milestone's or a subtask")
    if after_task_id is not None:
        if not isinstance(after_task_id, int) or isinstance(after_task_id, bool):
            raise BadSchedule("after_task_id must be a whole number or null")
        # Each template task follows at most one: the waits graph of one-wait stories.
        after_of = {row[0]: () if row[1] is None else (row[1],) for row in conn.execute(
            "SELECT plan_item_tasks.id, plan_item_tasks.after_task_id FROM plan_item_tasks "
            "JOIN plan_items ON plan_items.id = plan_item_tasks.item_id "
            "WHERE plan_items.template_id = ? AND plan_item_tasks.plan_days IS NOT NULL", (item["template_id"],))}
        if after_task_id not in after_of and after_task_id != task_id:
            raise BadSchedule("After must be another task of the same template with a length")
        if task_id is not None and after_loops(after_of, task_id, (after_task_id,)):
            raise AfterLoop()
    return plan_days, role_name, after_task_id


def _template_task_row(conn: sqlite3.Connection, task_id: int) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM plan_item_tasks WHERE id = ?", (task_id,)).fetchone()
    if row is None:
        raise NotFound("No such template task: {}".format(task_id))
    return row


def _template_task(row: sqlite3.Row) -> Dict:
    return {"id": row["id"], "parent_id": row["parent_id"], "title": row["title"], "plan_days": row["plan_days"],
            "role_name": row["role_name"], "after_task_id": row["after_task_id"]}


def _holidays(conn: sqlite3.Connection, start: date, working_days: int) -> Set[date]:
    """The holidays over as many calendar days as working_days could take from start."""
    span = timedelta(days=working_days * 2 + 60)
    return set(holiday_dates(conn, start - timedelta(days=7), start + span))


def _free_phase_title(conn: sqlite3.Connection, project_id: int, title: str) -> str:
    """title, or "title (2)"... when the project has a note of that name already."""
    for n in range(1, 100):
        candidate = title if n == 1 else "{} ({})".format(title, n)
        taken = conn.execute(
            "SELECT 1 FROM notes WHERE parent_id = ? AND title = ? COLLATE NOCASE AND title_shared = 0 "
            "AND deleted_at IS NULL", (project_id, candidate)).fetchone()
        if not taken:
            return candidate
    raise BadPlan('Too many notes called "{}" in the project'.format(title))


def _clean_kind(kind: object) -> str:
    if kind not in ("phase", "milestone", "block"):
        raise BadPlan("An item is a phase, a milestone or a block")
    return kind


def _next_position(conn: sqlite3.Connection, template_id: int) -> int:
    return conn.execute("SELECT ifnull(max(position), 0) + 1 FROM plan_items WHERE template_id = ?",
                        (template_id,)).fetchone()[0]


def _text_template_row(conn: sqlite3.Connection, note_id: object) -> sqlite3.Row:
    """A live text template, or NotFound."""
    if not isinstance(note_id, int) or isinstance(note_id, bool):
        raise BadPlan("note_template_id must be a whole number or null")
    row = conn.execute("SELECT notes.* FROM notes JOIN note_templates ON note_templates.note_id = notes.id "
                       "WHERE notes.id = ? AND notes.deleted_at IS NULL", (note_id,)).fetchone()
    if row is None:
        raise NotFound("No such text template: {}".format(note_id))
    return row


def _text_template_body(conn: sqlite3.Connection, note_id: Optional[int]) -> Optional[str]:
    """A text template's body, or None when there is none or it is in the Trash (skipped)."""
    if note_id is None:
        return None
    row = conn.execute("SELECT notes.body FROM notes JOIN note_templates ON note_templates.note_id = notes.id "
                       "WHERE notes.id = ? AND notes.deleted_at IS NULL", (note_id,)).fetchone()
    return None if row is None else row[0]


def _offsets(start: object, end: object):
    for value in (start, end):
        if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= MAX_OFFSET:
            raise BadPlan("Days from the start must be whole numbers from 0 to {}".format(MAX_OFFSET))
    if end < start:
        raise BadPlan("A phase must end on or after the day it starts")
    return start, end


def _check_phase_item(conn: sqlite3.Connection, template_id: int, phase_id: int, kind: str) -> None:
    phase = _item_row(conn, phase_id)
    if kind != "milestone" or phase["kind"] != "phase" or phase["template_id"] != template_id:
        raise BadPlan("Only a milestone goes in a phase of the same template")


def _template_row(conn: sqlite3.Connection, template_id: int) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM plan_templates WHERE id = ?", (template_id,)).fetchone()
    if row is None:
        raise NotFound("No such plan template: {}".format(template_id))
    return row


def _item_row(conn: sqlite3.Connection, item_id: int) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM plan_items WHERE id = ?", (item_id,)).fetchone()
    if row is None:
        raise NotFound("No such template item: {}".format(item_id))
    return row


def _template(conn: sqlite3.Connection, row: sqlite3.Row) -> Dict:
    items = conn.execute(
        "SELECT plan_items.*, blocks.title AS block_title, texts.title AS note_template_title FROM plan_items "
        "LEFT JOIN plan_templates AS blocks ON blocks.id = plan_items.block_template_id "
        "LEFT JOIN notes AS texts ON texts.id = plan_items.note_template_id AND texts.deleted_at IS NULL "
        "WHERE template_id = ? ORDER BY start, position, id", (row["id"],)).fetchall()
    tasks: Dict[int, List[Dict]] = {}
    for task in conn.execute("SELECT plan_item_tasks.* FROM plan_item_tasks JOIN plan_items ON plan_items.id = item_id "
                             "WHERE template_id = ? ORDER BY plan_item_tasks.parent_id IS NOT NULL, "
                             "plan_item_tasks.position, plan_item_tasks.id", (row["id"],)):
        tasks.setdefault(task["item_id"], []).append(_template_task(task))
    return {"id": row["id"], "area_id": row["area_id"], "title": row["title"],
            "days": length(conn, row["id"]), "blocks": sum(1 for item in items if item["kind"] == "block"),
            "used_as_block": len(used_as_block(conn, row["id"])),
            "items": [_item(conn, item, tasks.get(item["id"], [])) for item in items]}


def _item(conn: sqlite3.Connection, item: sqlite3.Row, tasks: List[Dict]) -> Dict:
    block = item["kind"] == "block"
    return {"id": item["id"], "kind": item["kind"], "title": item["block_title"] if block else item["title"],
            "start": item["start"], "end": block_end(conn, item) if block else item["end"],
            "phase_id": item["phase_id"], "tasks": tasks,
            "block_template_id": item["block_template_id"], "block_title": item["block_title"],
            "note_template_id": item["note_template_id"], "note_template_title": item["note_template_title"]}
