"""Working out a project's Gantt dates from each task's length (036_gantt_schedule.sql). Pure.

A task with no Afters starts on its phase's start (or the next working day); one with Afters
starts on the first working day after the latest of them ends (037_gantt_stories.sql: a story's
step follows its previous step, and its first step every story it waits for). It then runs plan_days working days.
Working days skip weekends and holidays, and, for your own tasks, your whole days off. A done
task keeps the dates it had. A phase with open scheduled tasks runs from their earliest start
to their latest end, and since its start is where tasks with no After begin, that is worked
out until it settles."""
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Collection, Dict, List, Mapping, Optional, Set, Tuple

from paradigm.notes.days import add_working_days, first_working_day

__all__ = ["Piece", "Schedule", "BadSchedule", "schedule", "work_out", "phase_spans", "would_loop", "loop_path",
           "clean_plan_days", "clean_role_name", "MAX_PLAN_DAYS", "LOOP_MESSAGE", "WORKED_OUT_REASON"]

MAX_PLAN_DAYS = 260
MAX_ROLE_NAME = 100
LOOP_MESSAGE = "That would make a loop"
WORKED_OUT_REASON = "Worked out from its tasks"
# A phase's start feeds its tasks and its tasks its start: a few rounds always settle it.
_MAX_ROUNDS = 10

Span = Tuple[date, date]


class BadSchedule(ValueError):
    pass


@dataclass(frozen=True)
class Piece:
    """One scheduled task. mine: nobody else does it, so your days off count. A done task's
    start and end ('YYYY-MM-DD', '' when it never had any) are kept."""
    id: int
    phase_id: int
    days: int
    after_ids: Tuple[int, ...] = ()
    mine: bool = True
    done: bool = False
    start: str = ""
    end: str = ""


@dataclass(frozen=True)
class Schedule:
    tasks: Dict[int, Span]
    phases: Dict[int, Span]


def schedule(pieces: List[Piece], phase_starts: Mapping[int, date], holidays: Collection[date] = (),
             days_off: Collection[date] = ()) -> Schedule:
    """Every piece's dates, and the new span of each phase that has open pieces."""
    anchors = dict(phase_starts)
    for _ in range(_MAX_ROUNDS):
        dates = work_out(pieces, anchors, holidays, days_off)
        spans = phase_spans(pieces, dates)
        moved = {phase: spans[phase][0] if phase in spans else start for phase, start in anchors.items()}
        if moved == anchors:
            break
        anchors = moved
    return Schedule(dates, spans)


def work_out(pieces: List[Piece], phase_starts: Mapping[int, date], holidays: Collection[date] = (),
             days_off: Collection[date] = ()) -> Dict[int, Span]:
    """{piece id: (start, end)}. An After naming no piece here counts as none; a loop in what
    is stored (it is refused when set) is broken where it closes."""
    by_id = {piece.id: piece for piece in pieces}
    mine_off = set(holidays) | set(days_off)
    found: Dict[int, Span] = {}
    visiting: Set[int] = set()

    def dates_of(piece: Piece) -> Span:
        if piece.id in found:
            return found[piece.id]
        if piece.done and piece.start and piece.end:
            found[piece.id] = (date.fromisoformat(piece.start), date.fromisoformat(piece.end))
            return found[piece.id]
        visiting.add(piece.id)
        off = mine_off if piece.mine else holidays
        befores = [by_id[each] for each in piece.after_ids if each in by_id and each not in visiting]
        if befores:
            latest = max(dates_of(before)[1] for before in befores)
            start = first_working_day(latest + timedelta(days=1), off)
        else:
            start = first_working_day(phase_starts[piece.phase_id], off)
        visiting.discard(piece.id)
        found[piece.id] = (start, add_working_days(start, piece.days - 1, off))
        return found[piece.id]

    for piece in pieces:
        dates_of(piece)
    return found


def phase_spans(pieces: List[Piece], dates: Mapping[int, Span]) -> Dict[int, Span]:
    """{phase id: (earliest start, latest end)} over each phase's open pieces. Done ones are
    left out, so a phase moved by hand takes its open tasks with it."""
    spans: Dict[int, Span] = {}
    for piece in pieces:
        if piece.done:
            continue
        start, end = dates[piece.id]
        if piece.phase_id in spans:
            first, last = spans[piece.phase_id]
            start, end = min(start, first), max(end, last)
        spans[piece.phase_id] = (start, end)
    return spans


def would_loop(waits: Mapping[int, Collection[int]], story_id: int, waits_for: Collection[int]) -> bool:
    """Whether story_id waiting for waits_for closes a loop. waits: each story's current waits."""
    return loop_path(waits, story_id, waits_for) is not None


def loop_path(waits: Mapping[int, Collection[int]], story_id: int,
              waits_for: Collection[int]) -> Optional[List[int]]:
    """The stories of the loop story_id waiting for waits_for would close, story_id first and
    last ([1, 2, 1]: 1 waits for 2, which waits for 1), or None when it closes none."""
    came_from: Dict[int, int] = {}
    todo = []
    for each in sorted(waits_for):
        if each not in came_from:
            came_from[each] = story_id
            todo.append(each)
    while todo:
        current = todo.pop(0)
        if current == story_id:
            return _walk_back(came_from, story_id)
        for nxt in sorted(waits.get(current, ())):
            if nxt not in came_from:
                came_from[nxt] = current
                todo.append(nxt)
    return None


def _walk_back(came_from: Mapping[int, int], story_id: int) -> List[int]:
    """The path from story_id round to itself, read back from the search's came_from."""
    back = [story_id]
    current = came_from[story_id]
    while current != story_id:
        back.append(current)
        current = came_from[current]
    back.append(story_id)
    return list(reversed(back))


def clean_plan_days(raw: object, allow_zero: bool = False) -> int:
    """A length in working days. A story's step may have 0 (allow_zero): it then makes no task,
    so a stored task always has 1 or more."""
    least = 0 if allow_zero else 1
    if not isinstance(raw, int) or isinstance(raw, bool) or not least <= raw <= MAX_PLAN_DAYS:
        raise BadSchedule("A length is a whole number of working days from {} to {}".format(least, MAX_PLAN_DAYS))
    return raw


def clean_role_name(raw: object) -> str:
    if not isinstance(raw, str):
        raise BadSchedule("A role's name must be text")
    name = " ".join(raw.split())
    if not name:
        raise BadSchedule("A role needs a name")
    if len(name) > MAX_ROLE_NAME or any(unicodedata.category(char) == "Cc" for char in name):
        raise BadSchedule("A role's name must be one line of at most {} characters".format(MAX_ROLE_NAME))
    return name
