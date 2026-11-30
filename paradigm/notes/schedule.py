"""Working out a project's Gantt dates from each task's length (036_gantt_schedule.sql). Pure.

A task is ready on its phase's start (or the next working day) when it has no Afters, else on
the first working day after the latest of them ends (037_gantt_stories.sql: a story's step
follows its previous step, and its first step every story it waits for). Each worker (you, a
person, an unfilled role: 080-gantt-queue) works one task at a time: when free, they take the
best-ranked of their ready tasks (the story's priority, then the step's place, then the id), and
with none ready they wait for the first that becomes ready. A task runs plan_days working days
stretched by its worker's capacity (stretched). Working days skip weekends and holidays, and,
for your own tasks, your whole days off. A done task keeps the dates it had and holds no queue.
A phase with open scheduled tasks runs from their earliest ready day (a queue wait never pushes it
later) to their latest end, and since its start is where tasks with no After begin, that is
worked out until it settles."""
import unicodedata
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Collection, Dict, List, Mapping, Optional, Tuple

from paradigm.notes.days import add_working_days, first_working_day

__all__ = ["Piece", "Schedule", "BadSchedule", "schedule", "work_out", "stretched", "phase_spans", "would_loop", "loop_path",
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
    start and end ('YYYY-MM-DD', '' when it never had any) are kept. worker: whose queue it is
    in ("you", "person:7", "role:3"); capacity: their whole percentage on the project; rank:
    (story position, step_pos, task id), lowest first."""
    id: int
    phase_id: int
    days: int
    after_ids: Tuple[int, ...] = ()
    mine: bool = True
    done: bool = False
    start: str = ""
    end: str = ""
    worker: str = "you"
    capacity: int = 100
    rank: Tuple[int, int, int] = (0, 0, 0)


@dataclass(frozen=True)
class Schedule:
    """ready: the day each task that waited in its worker's queue became ready (before its start)."""
    tasks: Dict[int, Span]
    phases: Dict[int, Span]
    ready: Dict[int, date] = field(default_factory=dict)


def schedule(pieces: List[Piece], phase_starts: Mapping[int, date], holidays: Collection[date] = (),
             days_off: Collection[date] = ()) -> Schedule:
    """Every piece's dates, the new span of each phase that has open pieces, and the ready day
    of each piece that waited in its queue."""
    anchors = dict(phase_starts)
    ready: Dict[int, date] = {}
    for _ in range(_MAX_ROUNDS):
        ready = {}
        dates = work_out(pieces, anchors, holidays, days_off, ready)
        spans = phase_spans(pieces, dates, ready)
        moved = {phase: spans[phase][0] if phase in spans else start for phase, start in anchors.items()}
        if moved == anchors:
            break
        anchors = moved
    return Schedule(dates, spans, ready)


def stretched(days: int, capacity: int) -> int:
    """The working days a step of days takes at capacity % (rounded up: 1 d at 30% takes 4)."""
    return -(-days * 100 // capacity)


def work_out(pieces: List[Piece], phase_starts: Mapping[int, date], holidays: Collection[date] = (),
             days_off: Collection[date] = (), ready: Optional[Dict[int, date]] = None) -> Dict[int, Span]:
    """{piece id: (start, end)}, each worker one piece at a time. An After naming no piece here
    counts as none; a loop in what is stored (it is refused when set) is broken where it closes:
    with no worker holding a ready piece, the best-ranked one left goes as if ready. ready, when
    given, gets the ready day of each piece that waited (ready < start)."""
    queue = _Queue(pieces, phase_starts, set(holidays), set(holidays) | set(days_off))
    while queue.left:
        pick = queue.next_pick()
        if pick is None:
            piece = min(queue.left, key=_order)
            pick = (queue.start_of(piece, forced=True), piece)
        queue.place(pick[1], pick[0])
    if ready is not None:
        ready.update(queue.waited)
    return queue.dates


def _order(piece: Piece) -> Tuple[Tuple[int, int, int], int]:
    return piece.rank, piece.id


class _Queue:
    """The list-scheduling pass: what is placed, what is left, and when each worker is free."""

    def __init__(self, pieces: List[Piece], phase_starts: Mapping[int, date], holidays: Collection[date],
                 mine_off: Collection[date]) -> None:
        self._by_id = {piece.id: piece for piece in pieces}
        self._phase_starts = phase_starts
        self._holidays = holidays
        self._mine_off = mine_off
        self._free: Dict[str, date] = {}
        self.dates: Dict[int, Span] = {}
        self.waited: Dict[int, date] = {}
        self.left: List[Piece] = []
        for piece in pieces:
            if piece.done and piece.start and piece.end:
                self.dates[piece.id] = (date.fromisoformat(piece.start), date.fromisoformat(piece.end))
            else:
                self.left.append(piece)

    def _off(self, piece: Piece) -> Collection[date]:
        return self._mine_off if piece.mine else self._holidays

    def _afters(self, piece: Piece) -> List[int]:
        return [each for each in piece.after_ids if each in self._by_id and each != piece.id]

    def _is_ready(self, piece: Piece) -> bool:
        return all(each in self.dates for each in self._afters(piece))

    def _ready_day(self, piece: Piece) -> date:
        ends = [self.dates[each][1] for each in self._afters(piece) if each in self.dates]
        if ends:
            return first_working_day(max(ends) + timedelta(days=1), self._off(piece))
        return first_working_day(self._phase_starts[piece.phase_id], self._off(piece))

    def start_of(self, piece: Piece, forced: bool = False) -> date:
        """The first working day it can start: ready, and (unless done) its worker free."""
        ready = self._ready_day(piece)
        free = None if piece.done else self._free.get(piece.worker)
        return ready if free is None or free <= ready else first_working_day(free, self._off(piece))

    def next_pick(self) -> Optional[Tuple[date, Piece]]:
        """(start, piece) of the worker whose next start is earliest (ties: the better rank)."""
        best: Optional[Tuple[date, Tuple[Tuple[int, int, int], int], Piece]] = None
        for candidates in self._candidates().values():
            starts = [(self.start_of(piece), piece) for piece in candidates]
            soonest = min(start for start, _ in starts)
            piece = min((piece for start, piece in starts if start <= soonest), key=_order)
            if best is None or (soonest, _order(piece)) < best[:2]:
                best = (soonest, _order(piece), piece)
        return None if best is None else (best[0], best[2])

    def _candidates(self) -> Dict[str, List[Piece]]:
        """Each worker's ready pieces (a done piece with no dates is its own worker: no queue)."""
        found: Dict[str, List[Piece]] = {}
        for piece in self.left:
            if self._is_ready(piece):
                found.setdefault("done:{}".format(piece.id) if piece.done else piece.worker, []).append(piece)
        return found

    def place(self, piece: Piece, start: date) -> None:
        end = add_working_days(start, stretched(piece.days, piece.capacity) - 1, self._off(piece))
        self.dates[piece.id] = (start, end)
        self.left.remove(piece)
        ready = self._ready_day(piece)
        if ready < start:
            self.waited[piece.id] = ready
        if not piece.done:
            self._free[piece.worker] = end + timedelta(days=1)


def phase_spans(pieces: List[Piece], dates: Mapping[int, Span],
                ready: Optional[Mapping[int, date]] = None) -> Dict[int, Span]:
    """{phase id: (earliest start, latest end)} over each phase's open pieces. Done ones are
    left out, so a phase moved by hand takes its open tasks with it. A piece that waited in its
    queue counts from its ready day: otherwise the wait would push its phase's start later, and
    once saved the phase would never come back."""
    waited = ready or {}
    spans: Dict[int, Span] = {}
    for piece in pieces:
        if piece.done:
            continue
        start, end = dates[piece.id]
        start = waited.get(piece.id, start)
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
