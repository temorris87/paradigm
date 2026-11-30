"""The timesheet's data (016_time_off.sql, 037_time_off_times.sql): its settings, holidays and
days off (time blocks among them), and the week gathered for paradigm/timesheet/report.py. The
only code that knows time_settings, holidays and time_off."""
import sqlite3
from datetime import date, timedelta
from typing import Callable, Dict, List, Optional, Set, Tuple

from paradigm.db.connection import Database
from paradigm.db.notes_repo import utc_now
from paradigm.notes.hubs import clean_time_code
from paradigm.notes.meetings import BadWhen, clean_day, clean_time
from paradigm.notes.sessions import clean_span, minutes
from paradigm.timesheet.holidays import US_HOLIDAYS, BadRule, holiday_days, parse_rule
from paradigm.timesheet.report import QUARTER, Item, Off, Settings, clock, covered_minutes, week_report, working_spans

__all__ = ["TimeRepository", "BadSetting", "BadRule", "BadWhen", "NoSuchEntry", "NotATimeBlock", "monday_of",
           "holiday_dates", "whole_days_off"]

# Works every project's schedule out again inside the caller's transaction: (conn, now).
ReplanAll = Callable[[sqlite3.Connection, str], None]

# A meeting with no end time lasts this long (as on the calendar).
DEFAULT_MEETING_MINUTES = 30
DEFAULTS = {"default_code": "", "holiday_code": "", "time_off_code": "", "sick_code": "", "day_start": "08:00",
            "day_end": "17:00", "lunch_start": "12:00", "lunch_end": "13:00", "observed": "1"}
_CODES = ("default_code", "holiday_code", "time_off_code", "sick_code")
_TIMES = ("day_start", "day_end", "lunch_start", "lunch_end")
MAX_NAME_LENGTH = 100
# Days off are entered a day or a range at a time; a range longer than this is a slip.
MAX_RANGE_DAYS = 366


class BadSetting(ValueError):
    pass


class NoSuchEntry(LookupError):
    pass


class NotATimeBlock(ValueError):
    """Only a time block (one day, a start and an end) can be moved on the Week."""

# The Week's own words for a drop on a weekend or a holiday.
NOT_A_WORKING_DAY = "That's not a working day"
# ...and for a time block on a day already off as a whole (it would log no hours).
ALREADY_OFF = "That's already a whole day off"
# ...and for a whole day off over a day that has a time block (the block would log no hours).
HAS_BLOCK = "{} has a time block: move or remove it first"


def monday_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


class TimeRepository:
    def __init__(self, db: Database, replan: Optional[ReplanAll] = None, clock: Callable[[], str] = utc_now):
        """replan: run after a holiday or a day off changes, since the Gantt's dates skip them."""
        self._db = db
        self._replan = replan
        self._clock = clock

    def _days_changed(self, conn: sqlite3.Connection) -> None:
        if self._replan is not None:
            self._replan(conn, self._clock())

    # ---- settings ----

    def settings(self) -> Dict:
        with self._db.transaction() as conn:
            _seed(conn)
            stored = dict(conn.execute("SELECT key, value FROM time_settings").fetchall())
            holidays = [dict(row) for row in conn.execute("SELECT id, name, rule FROM holidays ORDER BY id")]
            off = [_off(row) for row in conn.execute("SELECT * FROM time_off ORDER BY first DESC, id DESC")]
        values = {key: stored.get(key, default) for key, default in DEFAULTS.items()}
        for holiday in holidays:
            try:
                parse_rule(holiday["rule"])
                holiday["ok"] = True
            except BadRule:
                holiday["ok"] = False
        upcoming, _ = holiday_days([(each["name"], each["rule"]) for each in holidays], date.today(),
                                   date.today() + timedelta(days=365), values["observed"] == "1")
        return {"settings": values, "holidays": holidays, "time_off": off,
                "upcoming": [{"day": day.isoformat(), "name": name} for day, name in sorted(upcoming.items())]}

    def set_settings(self, values: Dict[str, object]) -> Dict:
        cleaned = {key: _clean_setting(key, value) for key, value in values.items()}
        merged = dict(DEFAULTS)
        with self._db.transaction() as conn:
            merged.update(dict(conn.execute("SELECT key, value FROM time_settings").fetchall()))
            merged.update(cleaned)
            if not merged["day_start"] < merged["day_end"]:
                raise BadSetting("The working day must end after it starts")
            if (merged["lunch_start"] or merged["lunch_end"]) and not (
                    merged["day_start"] <= merged["lunch_start"] < merged["lunch_end"] <= merged["day_end"]):
                raise BadSetting("Lunch must start and end inside the working day (or leave both empty)")
            conn.executemany("INSERT INTO time_settings (key, value) VALUES (?, ?) "
                             "ON CONFLICT (key) DO UPDATE SET value = excluded.value", list(cleaned.items()))
            # Observed holidays move days off the Gantt: Sat -> Fri, Sun -> Mon.
            if "observed" in cleaned:
                self._days_changed(conn)
        return self.settings()

    def add_holiday(self, name: object, rule: object) -> Dict:
        name, rule = _clean_name(name), _clean_rule(rule)
        with self._db.transaction() as conn:
            _seed(conn)
            conn.execute("INSERT INTO holidays (name, rule) VALUES (?, ?)", (name, rule))
            self._days_changed(conn)
        return self.settings()

    def update_holiday(self, holiday_id: int, name: object, rule: object) -> Dict:
        name, rule = _clean_name(name), _clean_rule(rule)
        with self._db.transaction() as conn:
            if not conn.execute("UPDATE holidays SET name = ?, rule = ? WHERE id = ?", (name, rule, holiday_id)).rowcount:
                raise NoSuchEntry("No such holiday: {}".format(holiday_id))
            self._days_changed(conn)
        return self.settings()

    def remove_holiday(self, holiday_id: int) -> Dict:
        with self._db.transaction() as conn:
            if not conn.execute("DELETE FROM holidays WHERE id = ?", (holiday_id,)).rowcount:
                raise NoSuchEntry("No such holiday: {}".format(holiday_id))
            self._days_changed(conn)
        return self.settings()

    def add_time_off(self, kind: object, first: object, last: object = "", hours: object = 0, note: object = "",
                     start: object = None, end: object = None) -> Dict:
        """A day off, a range, or with start and end a time block on one day (hours then worked
        out here). Answers with the settings and the new entry as off."""
        with self._db.transaction() as conn:
            fields = _clean_off(conn, kind, first, last, hours, note, start, end)
            entry_id = conn.execute("INSERT INTO time_off (kind, first, last, minutes, note, start_min, end_min) "
                                    "VALUES (?, ?, ?, ?, ?, ?, ?)", fields).lastrowid
            self._days_changed(conn)
        return self._with_entry(entry_id)

    def update_time_off(self, entry_id: int, kind: object, first: object, last: object = "", hours: object = 0,
                        note: object = "", start: object = None, end: object = None) -> Dict:
        """An entry changed in place: the same rules as add_time_off."""
        with self._db.transaction() as conn:
            # A missing entry answers as missing, before the checks against the other entries.
            if conn.execute("SELECT 1 FROM time_off WHERE id = ?", (entry_id,)).fetchone() is None:
                raise NoSuchEntry("No such day off: {}".format(entry_id))
            fields = _clean_off(conn, kind, first, last, hours, note, start, end, entry_id)
            conn.execute("UPDATE time_off SET kind = ?, first = ?, last = ?, minutes = ?, note = ?, "
                         "start_min = ?, end_min = ? WHERE id = ?", fields + (entry_id,))
            self._days_changed(conn)
        return self._with_entry(entry_id)

    def move_time_off(self, entry_id: int, day: object, start: object, end: object) -> Dict:
        """A time block dragged to another time or day, or its end dragged."""
        day, start, end = clean_span(day, start, end)
        with self._db.transaction() as conn:
            row = conn.execute("SELECT * FROM time_off WHERE id = ?", (entry_id,)).fetchone()
            if row is None:
                raise NoSuchEntry("No such day off: {}".format(entry_id))
            if row["start_min"] is None or row["first"] != row["last"]:
                raise NotATimeBlock("Only a time block on one day can be moved")
            _refuse_non_working(conn, day)
            begin, finish = minutes(start), minutes(end)
            # Never a whole day (minutes 0), so the Gantt's days are unchanged: no replan.
            conn.execute("UPDATE time_off SET first = ?, last = ?, start_min = ?, end_min = ?, minutes = ? "
                         "WHERE id = ?", (day, day, begin, finish, _block_minutes(conn, begin, finish), entry_id))
        return self._with_entry(entry_id)

    def _with_entry(self, entry_id: int) -> Dict:
        answer = self.settings()
        answer["off"] = next(each for each in answer["time_off"] if each["id"] == entry_id)
        return answer

    def remove_time_off(self, entry_id: int) -> Dict:
        with self._db.transaction() as conn:
            if not conn.execute("DELETE FROM time_off WHERE id = ?", (entry_id,)).rowcount:
                raise NoSuchEntry("No such day off: {}".format(entry_id))
            self._days_changed(conn)
        return self.settings()

    # ---- the week ----

    def week(self, monday: date) -> Dict:
        monday = monday_of(monday)
        sunday = monday + timedelta(days=6)
        with self._db.transaction() as conn:
            _seed(conn)
            values = dict(DEFAULTS, **dict(conn.execute("SELECT key, value FROM time_settings").fetchall()))
            notes = {row["id"]: row for row in conn.execute(
                "SELECT id, parent_id, title, kind, area_id, time_code, deleted_at FROM notes")}
            items, untimed = _items(conn, notes, monday.isoformat(), sunday.isoformat())
            off = _days_off(conn, monday, sunday, values["observed"] == "1")
        settings = Settings(values["default_code"],
                            {"holiday": values["holiday_code"], "time_off": values["time_off_code"],
                             "sick": values["sick_code"]}, _spans(values))
        return week_report(monday, items, untimed, off, settings)


def _seed(conn: sqlite3.Connection) -> None:
    """The first time: the US holidays (to change in Settings)."""
    if conn.execute("SELECT 1 FROM time_settings WHERE key = 'holidays_seeded'").fetchone():
        return
    conn.executemany("INSERT INTO holidays (name, rule) VALUES (?, ?)", US_HOLIDAYS)
    conn.execute("INSERT INTO time_settings (key, value) VALUES ('holidays_seeded', '1')")


def _hub(notes: Dict[int, sqlite3.Row], note_id: int) -> Optional[sqlite3.Row]:
    row = notes.get(note_id)
    for _ in range(1000):
        if row is None or row["parent_id"] is None:
            return row
        row = notes.get(row["parent_id"])
    return None


def _code(notes: Dict[int, sqlite3.Row], hub: Optional[sqlite3.Row]) -> str:
    """A project's or area's own code, else a project's area's."""
    if hub is None or hub["kind"] not in ("project", "area"):
        return ""
    if hub["time_code"]:
        return hub["time_code"]
    area = notes.get(hub["area_id"]) if hub["kind"] == "project" and hub["area_id"] else None
    return area["time_code"] if area is not None else ""


def _items(conn: sqlite3.Connection, notes: Dict[int, sqlite3.Row], first: str,
           last: str) -> Tuple[List[Item], List[Tuple[date, str, str]]]:
    items: List[Item] = []
    untimed: List[Tuple[date, str, str]] = []
    # A task's blocks count until the day its line was deleted or its note trashed.
    for row in conn.execute(
            "SELECT task_sessions.*, tasks.title, tasks.note_id, tasks.removed_at, notes.deleted_at "
            "FROM task_sessions JOIN tasks ON tasks.id = task_sessions.task_id JOIN notes ON notes.id = tasks.note_id "
            "WHERE day BETWEEN ? AND ?", (first, last)):
        gone = min(stamp[:10] for stamp in (row["removed_at"], row["deleted_at"], "9999-12-31") if stamp)
        if row["day"] > gone:
            continue
        hub = _hub(notes, row["note_id"])
        items.append(Item(date.fromisoformat(row["day"]), minutes(row["start"]), minutes(row["end"]),
                          _code(notes, hub), row["title"], hub["title"] if hub is not None else "", "task"))
    for row in conn.execute(
            "SELECT meetings.*, notes.title, notes.parent_id FROM meetings JOIN notes ON notes.id = meetings.note_id "
            "WHERE notes.deleted_at IS NULL AND meetings.cancelled = 0 AND day BETWEEN ? AND ?", (first, last)):
        hub = _hub(notes, row["note_id"])
        hub_title = hub["title"] if hub is not None else ""
        if not row["time"]:
            untimed.append((date.fromisoformat(row["day"]), row["title"], hub_title))
            continue
        start = minutes(row["time"])
        end = minutes(row["end_time"]) if row["end_time"] else min(start + DEFAULT_MEETING_MINUTES, 24 * 60)
        items.append(Item(date.fromisoformat(row["day"]), start, end, _code(notes, hub), row["title"], hub_title,
                          "meeting"))
    return items, untimed


def _days_off(conn: sqlite3.Connection, monday: date, sunday: date, observed: bool) -> Dict[date, List[Off]]:
    """{weekday: [Off]}: a holiday alone; else one untimed entry (sick time before time off),
    then every time block that day by its start."""
    holidays, _ = holiday_days([(row["name"], row["rule"]) for row in conn.execute("SELECT name, rule FROM holidays")],
                               monday, sunday, observed)
    found: Dict[date, List[Off]] = {day: [Off("holiday", 0, name)] for day, name in holidays.items()}
    untimed: Dict[date, Off] = {}
    blocks: Dict[date, List[Off]] = {}
    rows = conn.execute("SELECT * FROM time_off WHERE first <= ? AND last >= ? "
                        "ORDER BY kind = 'time_off', start_min, id", (sunday.isoformat(), monday.isoformat())).fetchall()
    for row in rows:
        day = max(monday, date.fromisoformat(row["first"]))
        while day <= min(sunday, date.fromisoformat(row["last"])):
            if day.weekday() < 5 and day not in found:
                entry = Off(row["kind"], row["minutes"], row["note"] or ("Sick" if row["kind"] == "sick" else "Time off"),
                            row["id"], date.fromisoformat(row["first"]), date.fromisoformat(row["last"]),
                            row["start_min"], row["end_min"])
                if entry.start is not None:
                    blocks.setdefault(day, []).append(entry)
                else:
                    untimed.setdefault(day, entry)
            day += timedelta(days=1)
    for day in set(untimed) | set(blocks):
        found[day] = ([untimed[day]] if day in untimed else []) + sorted(blocks.get(day, []), key=lambda each: each.start)
    return found


def _off(row: sqlite3.Row) -> Dict:
    return {"id": row["id"], "kind": row["kind"], "first": row["first"], "last": row["last"],
            "hours": row["minutes"] / 60, "note": row["note"],
            "start": clock(row["start_min"]), "end": clock(row["end_min"])}


def _clean_off(conn: sqlite3.Connection, kind: object, first: object, last: object, hours: object, note: object,
               start: object, end: object, entry_id: Optional[int] = None
               ) -> Tuple[str, str, str, int, str, Optional[int], Optional[int]]:
    """(kind, first, last, minutes, note, start_min, end_min) for a time_off row, or the error.
    entry_id: the row being edited, left out of the checks against the other entries."""
    if kind not in ("time_off", "sick"):
        raise BadSetting("kind must be time_off or sick")
    first = clean_day(first)
    last = clean_day(last) if last else first
    note = _clean_note(note)
    if start not in (None, "") or end not in (None, ""):
        if last != first:
            raise BadSetting("A time block is on one day: its last day must be its first")
        day, start, end = clean_span(first, start, end)
        _refuse_non_working(conn, day, entry_id)
        begin, finish = minutes(start), minutes(end)
        return kind, day, day, _block_minutes(conn, begin, finish), note, begin, finish
    if last < first:
        raise BadSetting("The last day can't be before the first")
    if (date.fromisoformat(last) - date.fromisoformat(first)).days > MAX_RANGE_DAYS:
        raise BadSetting("A range can be at most a year")
    if hours in (None, ""):
        hours = 0
    if isinstance(hours, bool) or not isinstance(hours, (int, float)) or not 0 <= hours <= 24:
        raise BadSetting("Hours must be a number from 0 (the whole day) to 24")
    if _is_whole(conn, round(hours * 60)):
        _refuse_blocks(conn, first, last, entry_id)
    return kind, first, last, round(hours * 60), note, None, None


def _refuse_non_working(conn: sqlite3.Connection, day: str, entry_id: Optional[int] = None) -> None:
    """A time block only goes on a working day that isn't already a whole day off."""
    when = date.fromisoformat(day)
    if when.weekday() >= 5 or when in holiday_dates(conn, when, when):
        raise BadSetting(NOT_A_WORKING_DAY)
    for row in conn.execute("SELECT minutes FROM time_off WHERE start_min IS NULL AND first <= ? AND last >= ? "
                            "AND id IS NOT ?", (day, day, entry_id)):
        if _is_whole(conn, row["minutes"]):
            raise BadSetting(ALREADY_OFF)


def _refuse_blocks(conn: sqlite3.Connection, first: str, last: str, entry_id: Optional[int]) -> None:
    """A whole day off doesn't go over a time block: the day would take every hour and leave
    the block a 0 h line."""
    row = conn.execute("SELECT first FROM time_off WHERE start_min IS NOT NULL AND first BETWEEN ? AND ? "
                       "AND id IS NOT ? ORDER BY first LIMIT 1", (first, last, entry_id)).fetchone()
    if row is not None:
        raise BadSetting(HAS_BLOCK.format(date.fromisoformat(row["first"]).strftime("%a %b %d").replace(" 0", " ")))


def _is_whole(conn: sqlite3.Connection, entry_minutes: int) -> bool:
    """An untimed entry takes the whole day when it has no hours (0) or hours that fill the
    working day, counted in quarter hours as the week's report shares them out."""
    if entry_minutes <= 0:
        return True
    values = dict(DEFAULTS, **dict(conn.execute("SELECT key, value FROM time_settings").fetchall()))
    day_quarters = round(sum(end - start for start, end in _spans(values)) / QUARTER)
    return round(entry_minutes / QUARTER) >= day_quarters


def _block_minutes(conn: sqlite3.Connection, start: int, end: int) -> int:
    """A time block's working minutes under today's settings (lunch left out), as the timesheet
    counts them; the week's report works them out again from the times, so a later change of
    the working day is followed."""
    values = dict(DEFAULTS, **dict(conn.execute("SELECT key, value FROM time_settings").fetchall()))
    return covered_minutes(start, end, _spans(values))


def _spans(values: Dict[str, str]) -> List[Tuple[int, int]]:
    return working_spans(minutes(values["day_start"]), minutes(values["day_end"]),
                         minutes(values["lunch_start"]) if values["lunch_start"] else None,
                         minutes(values["lunch_end"]) if values["lunch_end"] else None)


def _clean_setting(key: str, value: object) -> str:
    if key in _CODES:
        try:
            return clean_time_code(value)
        except ValueError as error:
            raise BadSetting(str(error)) from None
    if key in _TIMES:
        try:
            return clean_time(value)
        except BadWhen as error:
            raise BadSetting(str(error)) from None
    if key == "observed":
        if not isinstance(value, bool):
            raise BadSetting("observed must be true or false")
        return "1" if value else "0"
    raise BadSetting("No such setting: {}".format(key))


def _clean_name(name: object) -> str:
    if not isinstance(name, str) or not name.strip():
        raise BadSetting("A holiday needs a name")
    name = " ".join(name.split())
    if len(name) > MAX_NAME_LENGTH or any(ord(char) < 32 for char in name):
        raise BadSetting("A holiday's name must be one line of at most {} characters".format(MAX_NAME_LENGTH))
    return name


def _clean_rule(rule: object) -> str:
    if not isinstance(rule, str):
        raise BadRule("A rule must be text")
    rule = " ".join(rule.split())
    parse_rule(rule)
    return rule


def _clean_note(note: object) -> str:
    if note in (None, ""):
        return ""
    if not isinstance(note, str) or len(note) > MAX_NAME_LENGTH:
        raise BadSetting("A note must be text of at most {} characters".format(MAX_NAME_LENGTH))
    return " ".join(note.split())


def holiday_dates(conn: sqlite3.Connection, first: date, last: date) -> Dict[date, str]:
    """{day: name} of the holidays between first and last, as the timesheet counts them (the
    plan templates skip them too). Seeds the US list the first time, as Settings does."""
    _seed(conn)
    observed = conn.execute("SELECT value FROM time_settings WHERE key = 'observed'").fetchone()
    days, _ = holiday_days([(row["name"], row["rule"]) for row in conn.execute("SELECT name, rule FROM holidays")],
                           first, last, (observed[0] if observed else DEFAULTS["observed"]) == "1")
    return days


def whole_days_off(conn: sqlite3.Connection) -> Set[date]:
    """Every day of your own time off, of either kind, taken as a whole day (minutes 0, no
    times). Part days and time blocks still count as working days on the Gantt."""
    days: Set[date] = set()
    for row in conn.execute("SELECT first, last FROM time_off WHERE minutes = 0 AND start_min IS NULL"):
        day, last = date.fromisoformat(row["first"]), date.fromisoformat(row["last"])
        while day <= last:
            days.add(day)
            day += timedelta(days=1)
    return days
