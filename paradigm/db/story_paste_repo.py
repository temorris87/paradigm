"""Pasting a list of stories into a project's plan (082-gantt-paste).

The paste is read by notes/story_paste.py; here its Who is resolved, its blocks matched by ID
(any case) against the project's live stories, and what it would do written: new stories into
the chosen phase, matched ones edited as Edit Story does, the ones not in the paste kept (merged
into the pasted order) or removed as Remove Story does, every pasted story's waits replaced, and
the project's priorities renumbered; then one reschedule. All of it in one transaction; a dry
run does the same and rolls it back (_DryRun), so it keeps nothing, roles included."""
import difflib
import sqlite3
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence, Tuple

from paradigm.db.connection import Database
from paradigm.db.emails_repo import remove_saved
from paradigm.db.notes_repo import live_note_row, utc_now
from paradigm.db.plan_repo import NotInAProject
from paradigm.db.plan_stories_repo import (LIVE_STORIES, check_project, free_code, insert_story, remove_stories,
                                           set_waits, story_phase, write_steps)
from paradigm.db.plan_steps import project_steps, story_waits
from paradigm.db.plan_tasks_repo import reschedule_project
from paradigm.db.time_repo import holiday_dates
from paradigm.notes.days import working_days_between
from paradigm.notes.schedule import BadSchedule, clean_role_name, loop_path
from paradigm.notes.stories import loop_message
from paradigm.notes.story_paste import NOTHING_TO_ADD, Block, Problem, parse_paste

Clock = Callable[[], str]

__all__ = ["StoryPasteRepository", "NothingToAdd"]

# Who as the scheduler stores it: all three fields, so "You" clears a person or a role.
_NOBODY = {"assignee_id": None, "role_id": None, "role_name": None}
_YOU = ("you",)
# A story's step tasks with who does each, for the preview's change lists.
_OLD_STEPS = ("SELECT tasks.story_id, tasks.step, tasks.plan_days, tasks.assignee_id, assignee.title AS assignee_title, "
              "plan_roles.name AS role_name FROM tasks LEFT JOIN notes AS assignee ON assignee.id = tasks.assignee_id "
              "LEFT JOIN plan_roles ON plan_roles.id = tasks.plan_role_id "
              "WHERE tasks.removed_at IS NULL AND tasks.parent_id IS NULL AND tasks.plan_days IS NOT NULL "
              "AND tasks.story_id IN (SELECT id FROM plan_stories WHERE project_id = ?) "
              "ORDER BY tasks.step_pos, tasks.id")
# The project's open step tasks on the chart: their latest end is the plan's end.
_PLAN_END = ("SELECT ifnull(max(tasks.plan_end), '') FROM tasks JOIN phases ON phases.note_id = tasks.note_id "
             "JOIN notes AS phase ON phase.id = tasks.note_id AND phase.deleted_at IS NULL "
             "WHERE tasks.plan_days IS NOT NULL AND tasks.removed_at IS NULL AND tasks.parent_id IS NULL "
             "AND tasks.story_id IS NOT NULL AND tasks.done = 0 AND phase.parent_id = ?")


@dataclass(frozen=True)
class _Who:
    """key compares two Whos; label shows one; values is what set_who takes."""
    key: Tuple
    label: str
    values: Dict[str, object]


_ME = _Who(_YOU, "You", _NOBODY)


@dataclass
class _Old:
    """A live story as it is: its steps {name: (days, Who)} and waits (story ids)."""
    id: int
    code: str
    title: str
    story_text: str
    criteria: str
    phase_id: int
    rank: int
    steps: Dict[str, Tuple[int, _Who]] = field(default_factory=dict)
    waits: List[int] = field(default_factory=list)


class NothingToAdd(BadSchedule):
    """No block survives. details carries the problems that left them out, so the dialog can
    say why rather than only that nothing is left."""

    def __init__(self, problems: Sequence[Dict]) -> None:
        super().__init__(NOTHING_TO_ADD)
        self.details = {"problems": list(problems)}


class _DryRun(Exception):
    """Raised inside the transaction so it rolls back, carrying the answer out."""

    def __init__(self, answer: Dict) -> None:
        super().__init__("dry run")
        self.answer = answer


class StoryPasteRepository:
    def __init__(self, db: Database, clock: Clock = utc_now, emails_dir: Optional[Path] = None):
        self._db = db
        self._clock = clock
        # Where the tasks' emails are saved: a removed story's step tasks take theirs.
        self._emails_dir = emails_dir

    def paste(self, project_id: int, phase_id: object, text: object, remove_missing: bool = False,
              dry_run: bool = False) -> Dict:
        """What the paste does (see the module): the PASTE answer of the API contract."""
        now = self._clock()
        try:
            with self._db.transaction() as conn:
                answer, dropped = _Paste(conn, project_id, phase_id, text, remove_missing, now).run()
                if dry_run:
                    raise _DryRun(answer)
        except _DryRun as done:
            return done.answer
        except NothingToAdd as refused:
            # A dry run is asked on every pause in typing: a 400 there would log a failed load in
            # the browser each time, so the refusal comes back as an answer with nothing in it.
            if not dry_run:
                raise
            return _refused_answer(refused)
        remove_saved(self._emails_dir, dropped)
        return dict(answer, applied=True)


class _Paste:
    """One paste inside its transaction."""

    def __init__(self, conn: sqlite3.Connection, project_id: int, phase_id: object, text: object,
                 remove_missing: bool, now: str):
        self.conn, self.project_id, self.now = conn, project_id, now
        self.remove_missing = remove_missing
        self.phase_id = _check_target(conn, project_id, phase_id)
        self.steps = project_steps(conn, project_id)
        parsed = parse_paste(text, self.steps)
        self.problems: List[Problem] = list(parsed.problems)
        self.old = _old_stories(conn, project_id)
        self.by_key = {story.code.casefold(): story for story in self.old}
        self.blocks = self._outside_trashed(parsed.blocks)
        if not self.blocks:
            raise NothingToAdd(self._problem_rows())
        self.pasted = {block.code.casefold() for block in self.blocks}
        self.missing = [story for story in self.old if story.code.casefold() not in self.pasted]
        self.gone = self.missing if remove_missing else []
        # New roles by their first spelling in the paste, so "Dev 3" and "dev 3" are one role.
        self.new_roles: Dict[str, str] = {}

    def run(self) -> Tuple[Dict, List[int]]:
        whos = {block.code.casefold(): self._whos(block) for block in self.blocks}
        waits = self._waits()
        order = self._priority()
        rank = {key: place + 1 for place, key in enumerate(order)}
        new, changed, unchanged = [], [], 0
        for block in self.blocks:
            key = block.code.casefold()
            old = self.by_key.get(key)
            if old is None:
                new.append({"code": block.code, "title": block.title, "summary": _summary(self.steps, block, whos[key])})
                continue
            changes = self._changes(old, block, whos[key], waits[key], rank[key])
            if changes:
                changed.append((rank[key], {"id": old.id, "code": old.code, "title": old.title, "changes": changes}))
            else:
                unchanged += 1
        before = _plan_end(self.conn, self.project_id)
        dropped = self._write(whos, waits, order)
        after = _plan_end(self.conn, self.project_id)
        answer = {"applied": False, "stories": len(self.blocks),
                  "steps": sum(1 for block in self.blocks for days, _ in block.steps.values() if days > 0),
                  "problems": self._problem_rows(),
                  "new": new, "changed": [each for _, each in sorted(changed, key=lambda each: each[0])],
                  "missing": [{"id": each.id, "code": each.code, "title": each.title,
                               "steps": sum(1 for days, _ in each.steps.values() if days > 0)} for each in self.missing],
                  "unchanged": unchanged, "removed": len(self.gone),
                  "plan_end_before": before, "plan_end": after, "end_shift": _shift(self.conn, before, after)}
        return answer, dropped

    def _problem_rows(self) -> List[Dict]:
        return [{"line": each.line, "code": each.code, "message": each.message}
                for each in sorted(self.problems, key=lambda each: each.line)]

    # ---- reading the paste against the plan ----

    def _outside_trashed(self, blocks: Sequence[Block]) -> List[Block]:
        """The blocks whose ID no story in a trashed phase has: that story comes back with its
        phase, and two stories would share an ID."""
        live = {story.id for story in self.old}
        trashed = {row["code"].casefold() for row in self.conn.execute(
            "SELECT id, code FROM plan_stories WHERE project_id = ?", (self.project_id,)) if row["id"] not in live}
        kept = []
        for block in blocks:
            if block.code.casefold() in trashed:
                self._problem(block.line, block, "{} is used by a story in a trashed phase: the story is left out "
                                                 "(restore the phase, or use another ID)".format(block.code))
            else:
                kept.append(block)
        return kept

    def _whos(self, block: Block) -> Dict[str, _Who]:
        return {step: self._who(block, step, written) for step, (days, written) in block.steps.items() if days > 0}

    def _who(self, block: Block, step: str, written: str) -> _Who:
        """You, a role of the project, a live person, else a new role by that name."""
        if written == "" or written.casefold() == "you":
            return _ME
        role = self.conn.execute("SELECT name FROM plan_roles WHERE project_id = ? AND name = ? COLLATE NOCASE",
                                 (self.project_id, " ".join(written.split()))).fetchone()
        if role is not None:
            return _Who(("role", role["name"].casefold()), role["name"], dict(_NOBODY, role_name=role["name"]))
        people = self.conn.execute(
            "SELECT notes.id, notes.title FROM people JOIN notes ON notes.id = people.note_id "
            "WHERE notes.deleted_at IS NULL AND notes.title = ? COLLATE NOCASE ORDER BY notes.id",
            (" ".join(written.split()),)).fetchall()
        if len(people) > 1:
            self._problem(block.step_lines[step], block, "{} · {}: two people are called {}".format(
                block.code, step, people[0]["title"]))
            return _ME
        if people:
            return _Who(("person", people[0]["id"]), people[0]["title"], dict(_NOBODY, assignee_id=people[0]["id"]))
        try:
            name = clean_role_name(written)
        except BadSchedule as error:
            self._problem(block.step_lines[step], block, "{} · {}: {}".format(block.code, step, error))
            return _ME
        name = self.new_roles.setdefault(name.casefold(), name)
        return _Who(("role", name.casefold()), "{} (new role)".format(name), dict(_NOBODY, role_name=name))

    def _waits(self) -> Dict[str, List[str]]:
        """{pasted key: the keys it waits for}, checked in paste order against the waits of the
        stories kept and of the blocks before it; a bad one is left out with a problem."""
        names = {row["id"]: row["code"] for row in self.conn.execute(
            "SELECT id, code FROM plan_stories WHERE project_id = ?", (self.project_id,))}
        gone = {story.id for story in self.gone}
        graph: Dict[str, List[str]] = {}
        for story_id, targets in story_waits(self.conn, self.project_id).items():
            if story_id not in gone and names[story_id].casefold() not in self.pasted:
                graph[names[story_id].casefold()] = [names[each].casefold() for each in targets if each not in gone]
        shown = {code.casefold(): code for code in names.values()}
        shown.update({block.code.casefold(): block.code for block in self.blocks})
        known = self.pasted | {story.code.casefold() for story in self.missing if story.id not in gone}
        accepted: Dict[str, List[str]] = {}
        for block in self.blocks:
            key = block.code.casefold()
            graph[key] = accepted[key] = []
            for written in block.waits:
                target = written.casefold()
                if target not in known:
                    self._problem(block.waits_line, block, "{} · Waits for {}: there is no story {} in the paste or "
                                                           "the plan".format(block.code, written, written))
                    continue
                path = loop_path(graph, key, [target])
                if path is not None:
                    self._problem(block.waits_line, block, "{} · Waits for {}: {}".format(
                        block.code, shown[target], loop_message(path, shown)))
                    continue
                accepted[key].append(target)
        return accepted

    def _priority(self) -> List[str]:
        """The live stories' keys in their new order: the paste's, each kept story right after
        the one just before it in the old order (first if it was first)."""
        order = [block.code.casefold() for block in self.blocks]
        if self.remove_missing:
            return order
        for place, story in enumerate(self.old):
            key = story.code.casefold()
            if key in self.pasted:
                continue
            at = 0 if place == 0 else order.index(self.old[place - 1].code.casefold()) + 1
            order.insert(at, key)
        return order

    def _changes(self, old: "_Old", block: Block, whos: Dict[str, _Who], waits: Sequence[str], rank: int) -> List[str]:
        changes = _step_changes(self.steps, old, block, whos)
        if block.title != old.title:
            changes.append("Title: {} → {}".format(old.title, block.title))
        if block.story_text != old.story_text:
            changes.append("Story text changed")
        criteria = _criteria_change(old.criteria, block.criteria)
        if criteria:
            changes.append(criteria)
        codes = {story.id: story.code for story in self.old}
        before = [codes.get(each, "") for each in old.waits]
        if {each.casefold() for each in before} != set(waits):
            after = [self.by_key[each].code if each in self.by_key else self._code_of(each) for each in waits]
            changes.append("Waits for: {} → {}".format(", ".join(before) or "—", ", ".join(after) or "—"))
        if rank != old.rank:
            changes.append("Priority {} → {}".format(old.rank, rank))
        return changes

    def _code_of(self, key: str) -> str:
        return next(block.code for block in self.blocks if block.code.casefold() == key)

    def _problem(self, line: int, block: Block, message: str) -> None:
        self.problems.append(Problem(line or block.line, block.code, message))

    # ---- writing it ----

    def _write(self, whos: Dict[str, Dict[str, _Who]], waits: Dict[str, List[str]], order: List[str]) -> List[int]:
        conn = self.conn
        dropped = remove_stories(conn, [story.id for story in self.gone], self.now)
        ids: Dict[str, int] = {story.code.casefold(): story.id for story in self.old}
        for block in self.blocks:
            key = block.code.casefold()
            old = self.by_key.get(key)
            if old is None:
                ids[key] = insert_story(conn, self.project_id, self.phase_id, block.title,
                                        free_code(conn, self.project_id, block.code, None))
            elif old.title != block.title:
                conn.execute("UPDATE tasks SET title = ? WHERE story_id = ? AND removed_at IS NULL", (block.title, old.id))
            conn.execute("UPDATE plan_stories SET title = ?, story_text = ?, criteria = ? WHERE id = ?",
                         (block.title, block.story_text, block.criteria, ids[key]))
            plan = {step: (self.steps.index(step), days, whos[key][step].values if days > 0 else dict(_NOBODY))
                    for step, (days, _) in block.steps.items()}
            dropped += write_steps(conn, ids[key], old.phase_id if old else self.phase_id, block.title,
                                   self.project_id, plan, self.now)
        # Every pasted story's waits go first, so each is set against what the check above saw.
        conn.executemany("DELETE FROM plan_story_waits WHERE story_id = ?",
                         [(ids[block.code.casefold()],) for block in self.blocks])
        for block in self.blocks:
            key = block.code.casefold()
            set_waits(conn, self.project_id, ids[key], [ids[each] for each in waits[key]])
        self._renumber([ids[key] for key in order])
        reschedule_project(conn, self.project_id, self.now)
        return dropped

    def _renumber(self, live_ids: List[int]) -> None:
        """Positions 1..n: the live stories in their new order, then the trashed phases' in theirs."""
        rest = [row[0] for row in self.conn.execute(
            "SELECT id FROM plan_stories WHERE project_id = ? ORDER BY position, id", (self.project_id,))
            if row[0] not in set(live_ids)]
        self.conn.executemany("UPDATE plan_stories SET position = ? WHERE id = ?",
                              [(place + 1, story_id) for place, story_id in enumerate(live_ids + rest)])


# ---- helpers inside the transaction ----

def _refused_answer(refused: NothingToAdd) -> Dict:
    """A dry run's refusal: the PASTE shape with nothing in it, plus the 400's error and problems."""
    return {"applied": False, "stories": 0, "steps": 0, "problems": refused.details["problems"],
            "new": [], "changed": [], "missing": [], "unchanged": 0, "removed": 0,
            "plan_end_before": "", "plan_end": "", "end_shift": 0, "error": str(refused)}


def _check_target(conn: sqlite3.Connection, project_id: int, phase_id: object) -> int:
    """The phase new stories go into, of this live, unarchived project."""
    check_project(conn, project_id)
    project = live_note_row(conn, project_id)
    if project["archived_at"] is not None:
        raise NotInAProject('"{}" is archived (restore it first)'.format(project["title"]))
    phase, owner = story_phase(conn, phase_id)
    if owner != project_id:
        raise BadSchedule("That phase is in another project")
    return phase


def _old_stories(conn: sqlite3.Connection, project_id: int) -> List[_Old]:
    rows = conn.execute(LIVE_STORIES + "WHERE plan_stories.project_id = ? ORDER BY plan_stories.position, "
                        "plan_stories.id", (project_id,)).fetchall()
    stories = {row["id"]: _Old(row["id"], row["code"], row["title"], row["story_text"], row["criteria"],
                               row["phase_id"], place + 1) for place, row in enumerate(rows)}
    for row in conn.execute(_OLD_STEPS, (project_id,)):
        if row["story_id"] in stories:
            stories[row["story_id"]].steps[row["step"]] = (row["plan_days"], _stored_who(row))
    for story_id, targets in story_waits(conn, project_id).items():
        if story_id in stories:
            stories[story_id].waits = list(targets)
    return list(stories.values())


def _stored_who(row: sqlite3.Row) -> _Who:
    if row["assignee_id"] is not None:
        return _Who(("person", row["assignee_id"]), row["assignee_title"] or "", {})
    if row["role_name"] is not None:
        return _Who(("role", row["role_name"].casefold()), row["role_name"], {})
    return _ME


def _plan_end(conn: sqlite3.Connection, project_id: int) -> str:
    return conn.execute(_PLAN_END, (project_id,)).fetchone()[0]


def _shift(conn: sqlite3.Connection, before: str, after: str) -> int:
    """Working days from the old end to the new, the timesheet's holidays skipped."""
    if not before or not after:
        return 0
    first, last = date.fromisoformat(before), date.fromisoformat(after)
    holidays = holiday_dates(conn, min(first, last), max(first, last))
    return working_days_between(first, last, set(holidays))


# ---- the preview's words (pure) ----

def _summary(steps: Sequence[str], block: Block, whos: Dict[str, _Who]) -> str:
    """'Build 3 d · Dev 2 → Test 1 d · QA'."""
    parts = ["{} {} d · {}".format(step, block.steps[step][0], whos[step].label)
             for step in steps if step in block.steps and block.steps[step][0] > 0]
    return " → ".join(parts) or "No steps"


def _step_changes(steps: Sequence[str], old: _Old, block: Block, whos: Dict[str, _Who]) -> List[str]:
    names = list(steps) + [each for each in old.steps if each not in steps]
    changes = []
    for step in names:
        before = old.steps.get(step)
        days = block.steps.get(step, (0, ""))[0]
        if before is None and days > 0:
            changes.append("{} {} d · {} added".format(step, days, whos[step].label))
        elif before is not None and days == 0:
            changes.append("{} dropped (its task is removed)".format(step))
        elif before is not None:
            if before[0] != days:
                changes.append("{} {} d → {} d".format(step, before[0], days))
            if before[1].key != whos[step].key:
                changes.append("{}: {} → {}".format(step, before[1].label, whos[step].label))
    return changes


def _criteria_change(old: str, new: str) -> str:
    """'2 criteria changed': the larger of the lines added and the lines removed."""
    if old == new:
        return ""
    before = [line.strip() for line in old.split("\n") if line.strip()]
    after = [line.strip() for line in new.split("\n") if line.strip()]
    added = removed = 0
    for tag, first, last, other_first, other_last in difflib.SequenceMatcher(None, before, after).get_opcodes():
        if tag != "equal":
            removed += last - first
            added += other_last - other_first
    count = max(added, removed)
    if count == 0:
        return "Criteria changed"
    return "1 criterion changed" if count == 1 else "{} criteria changed".format(count)
