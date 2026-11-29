"""Working out a project's Gantt dates from each task's length (036_gantt_schedule.sql). Pure.

A task with no After starts on its phase's start (or the next working day); one with an After
starts on the first working day after that task ends. It then runs plan_days working days.
Working days skip weekends and holidays, and, for your own tasks, your whole days off. A done
task keeps the dates it had. A phase with open scheduled tasks runs from their earliest start
to their latest end, and since its start is where tasks with no After begin, that is worked
out until it settles."""
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Collection, Dict, List, Mapping, Optional, Set, Tuple

from paradigm.notes.days import add_working_days, first_working_day

__all__ = ["Piece", "Schedule", "BadSchedule", "schedule", "work_out", "phase_spans", "would_loop",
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
    after_id: Optional[int] = None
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
        before = by_id.get(piece.after_id) if piece.after_id is not None else None
        if before is not None and before.id not in visiting:
            start = first_working_day(dates_of(before)[1] + timedelta(days=1), off)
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


def would_loop(after_of: Mapping[int, Optional[int]], task_id: int, after_id: Optional[int]) -> bool:
    """Whether task_id following after_id closes a loop: after_id is task_id, or follows it at
    any depth. after_of: each task's current After."""
    seen: Set[int] = set()
    current = after_id
    while current is not None and current not in seen:
        if current == task_id:
            return True
        seen.add(current)
        current = after_of.get(current)
    return False


def clean_plan_days(raw: object) -> int:
    if not isinstance(raw, int) or isinstance(raw, bool) or not 1 <= raw <= MAX_PLAN_DAYS:
        raise BadSchedule("A length is a whole number of working days from 1 to {}".format(MAX_PLAN_DAYS))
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
