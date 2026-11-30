"""Reading a project's stories as the scheduler needs them (037_gantt_stories.sql): its step
list and what each step task follows. Shared by plan_tasks_repo.py (rescheduling),
plan_stories_repo.py and plan_templates_repo.py (saving a plan), inside a caller's transaction."""
import sqlite3
from typing import Dict, List, Tuple

from paradigm.notes.stories import steps_from_text

__all__ = ["project_steps", "step_afters", "story_waits"]

# A step task on the chart: live, top level, scheduled, in a live phase, of a story.
_STEP_TASKS = ("SELECT tasks.id, tasks.story_id, tasks.step_pos FROM tasks "
               "JOIN phases ON phases.note_id = tasks.note_id "
               "JOIN notes AS phase ON phase.id = tasks.note_id AND phase.deleted_at IS NULL "
               "WHERE tasks.plan_days IS NOT NULL AND tasks.removed_at IS NULL AND tasks.parent_id IS NULL "
               "AND tasks.story_id IS NOT NULL AND phase.parent_id = ? ORDER BY tasks.step_pos, tasks.id")


def project_steps(conn: sqlite3.Connection, project_id: int) -> List[str]:
    """The project's step list, in order (Build, Test when it has none of its own)."""
    row = conn.execute("SELECT steps FROM plan_settings WHERE project_id = ?", (project_id,)).fetchone()
    return steps_from_text(None if row is None else row[0])


def story_waits(conn: sqlite3.Connection, project_id: int) -> Dict[int, List[int]]:
    """{story id: the stories it waits for} over every story of the project."""
    waits: Dict[int, List[int]] = {}
    for story_id, waits_for in conn.execute(
            "SELECT plan_story_waits.story_id, plan_story_waits.waits_for_id FROM plan_story_waits "
            "JOIN plan_stories ON plan_stories.id = plan_story_waits.story_id WHERE plan_stories.project_id = ? "
            "ORDER BY plan_story_waits.story_id, plan_story_waits.waits_for_id", (project_id,)):
        waits.setdefault(story_id, []).append(waits_for)
    return waits


def step_afters(conn: sqlite3.Connection, project_id: int) -> Dict[int, Tuple[int, ...]]:
    """{step task id: the step tasks it follows}: the previous step of its story, or, for a
    story's first step, the last step of each story it waits for (a story with no steps on the
    chart holds nothing up)."""
    steps_of: Dict[int, List[int]] = {}
    for task_id, story_id, _ in conn.execute(_STEP_TASKS, (project_id,)):
        steps_of.setdefault(story_id, []).append(task_id)
    waits = story_waits(conn, project_id)
    afters: Dict[int, Tuple[int, ...]] = {}
    for story_id, tasks in steps_of.items():
        afters[tasks[0]] = tuple(steps_of[each][-1] for each in waits.get(story_id, ()) if each in steps_of)
        for before, task_id in zip(tasks, tasks[1:]):
            afters[task_id] = (before,)
    return afters
