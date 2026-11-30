# 073 Sick and Time Off as time blocks on the Week

Status: built (2026-11-29)
Backlog item: "Week: dragging Sick or Time Off onto the calendar works like other items: it sets the start time where it's dropped, and I can then drag it. Today it always ends at 5, but sometimes I need a doctor's appointment earlier in the day, or I take only part of the day off and work the rest. It shows on the calendar as a time block, so I can't schedule other things there. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: backend, frontend
Migration: 038_time_off_times.sql
Figma (Batch 2026-11-29 row, Figma wins): Week `96:3411`, note `97:3431`.

## What it does
On the Week page (Plan tab), the Days Off chips (Time Off, Sick) in the tray foot:

- **Dropped on a time** in a day column: makes a **time block** that starts at the drop minute
  (snapped to 15 minutes, as other drops) and ends at the working day's end (`day_end`). It is drawn
  in the hours grid like a meeting block, with the chip's colours: Time Off on the danger tint with
  a dashed danger border, Sick on the warning tint with a dashed warning border (Figma `96:3411`).
  Its label: "Time Off" / "Sick" and "15:00–17:00 · 2 h" (with the note after a " · " if there is
  one).
- **Dropped on a day's head or the all-day row:** a whole day, as today (an all-day chip). (Tyson,
  2026-11-29)
- Refusals stay: weekend or holiday, and "That's after the working day" for a drop at or after
  `day_end`.
- **A block can be dragged** to another time or day (whole block moves, length kept), and its
  **foot dragged** to change its end, in 15-minute steps, exactly like meeting/task blocks
  (`blockDown`, the "end" part). Minimum length 15 minutes. A block cannot cross midnight or leave
  the grid. Moving to a weekend or holiday is refused with the same message as a drop.
- **Enter or a click** on a block opens its menu: Edit… (kind, start, end, note, the existing
  time-off dialog with Start and Ends fields when timed) and Remove. Undo (`u`) after a drop or a
  move puts it back, as for other drops.
- **Busy time:** the block counts as busy everywhere the Week plans: the head's free hours
  (`dayCapacity`), `firstFreeSlot` (`s`), `freeGaps`, and placing tasks (a task dropped onto it is
  placed after it, as on a meeting — whatever a meeting does today, the block does too).
- The timesheet still gets hours: a timed block's `minutes` is its length minus any overlap with
  lunch, as `hoursToDayEnd` works out today.
- A timed block covers one day only. The Settings card still adds runs of whole days and part days
  without times; those show as all-day chips, as today.
- Keyboard: the block takes part in `j`/`k` block movement like other blocks.

## Data
Migration `038_time_off_times.sql`: add to `time_off`:
- `start_min INTEGER` (NULL = untimed, as every existing row) — minutes after midnight;
- `end_min INTEGER` (NULL = untimed).
A timed row has `first == last`, `start_min < end_min`, and `minutes` = its length minus lunch
overlap (kept in step on add and move). Trash/purge: unchanged (time off isn't a note).
`whole_days_off()` (what the Gantt scheduler skips) still reads `minutes = 0`; a timed row is never
a whole day off.

## API contract

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/time/off/add | `{"kind":"sick","first":"2026-11-23","last?":"…","hours?":2,"note?":"doctor","start?":"14:00","end?":"15:30"}` | the settings (as `GET /api/time/settings`) plus `"off": {...}` with `start`, `end` (Tyson, 2026-11-29, after the first browser check) | 400 bad kind/day/time, start ≥ end, `start` without `end` or the reverse, timed with `last` ≠ `first` |
| POST | /api/time/off/move | `{"id":7,"day":"2026-11-27","start":"15:00","end":"17:00"}` | the settings plus `{"off": {"id":7,"kind":"time_off","first":"2026-11-27","last":"2026-11-27","hours":2.0,"note":"","start":"15:00","end":"17:00"}}` | 400 bad day/time or start ≥ end, 404 unknown id, 409 an untimed or multi-day row |
| POST | /api/time/off/update | `{id, kind, first, last?, hours?, note?, start?, end?}` | the settings plus `"off": {...}` | 400, 404 |
| GET | /api/time/week?monday= | — | `pto` rows gain `"start"` and `"end"` (`"HH:MM"`, `""` when untimed) | as today |
| GET | /api/time/settings | — | `time_off` rows gain `start`, `end` | as today |

When `start`/`end` are given, `hours` is ignored and worked out on the server. Weekend/holiday
refusal for a timed row is 400 with the same message the client shows.

## Files
- Backend lane: `paradigm/db/migrations/038_time_off_times.sql`, `paradigm/db/time_repo.py`
  (add with times, move, minutes from times and lunch), `paradigm/api/timesheet.py` (routes),
  `paradigm/timesheet/report.py` (`pto` start/end), tests in `tests/python/test_timesheet.py`
  and `tests/python/test_migrate.py`.
- Frontend lane: `static/js/calendar/calendar-page.js` (`dragOff`/`dropOff` make timed blocks;
  block drag/resize for `off` blocks; Undo), `static/js/calendar/week-model.js`
  (`calendarBlocks` gains an `off` kind from timed `pto` rows), `static/js/calendar/grid-view.js`
  (draw off blocks; all-day chip only for untimed rows), `static/js/week/capacity.js`
  (`dayCapacity`, `firstFreeSlot`, `freeGaps` treat timed rows as busy ranges),
  `static/js/week/time-off-model.js`, the time-off dialog fields, the Week API client,
  `static/css/calendar.css`, tests under `tests/js/`.

## Acceptance checks
1. Drag the Sick chip onto Monday 14:00: a Sick block appears 14:00–17:00 in Monday's column
   (dashed warning border), and Monday's free hours drop by 3 h.
2. Drag the block's foot up to 15:30: it reads "14:00–15:30 · 1.5 h"; reload keeps it.
3. Drag the block to Tuesday 10:00: it moves with its length; Monday's hours come back.
4. Drop Time Off on Friday's head: an all-day "Time Off" chip, as before.
5. Drop Time Off on Friday 15:00: a block 15:00–17:00 (dashed danger border); the Timesheet tab
   shows 2 h of time off on Friday.
6. With a block 09:00–12:00 on a day, `s` on a task in the tray never places it inside that range.
7. Click the block: the menu offers Edit… and Remove; Remove takes it off; `u` brings it back.
8. Dropping at or after the day's end says "That's after the working day"; on a Saturday it is
   refused as today.
9. Existing untimed rows (made in Settings) still show as all-day chips.

## Not in this feature
- Multi-day timed blocks.
- Recurring time off.
- Changing how the Settings card adds runs of days.

## As built
No fix rounds. Built as planned, with these differences:
- **Colours:** the blocks follow the tray chips they are dragged from, not danger/warning: Time
  Off on the warning tint and border, Sick on the caution tint and border (`.cal-block--off`,
  `.cal-block--sick` in `static/css/calendar.css`), dashed all round with a 3 px left edge.
- **Length text:** under an hour reads "45 min" (`week-model.js offDetail`).
- **One more refusal each way:** a block on a day already off as a whole is refused with
  "That's already a whole day off" (client `blockRefusal` and server alike); a whole day off
  added or edited over a day with a block is refused with "Mon Nov 23 has a time block: move or
  remove it first" (400).
- **Several entries a day:** `pto` lists, per day, the untimed entry (sick before time off) and
  then each block by start; the report gives each its hours in turn, capped at the working day.
  On the client `timeOffDays` keeps the untimed one (the chip), the new `timeOffBlocks` the
  blocks (`settings.offBlocks`; none on a holiday), and `offSpans` their ranges for
  `dayCapacity` / `freeGaps` / `firstFreeSlot`.
- **Edit…** on a block uses Date, Starts, Ends and Note (no From/To or Hours) and saves through
  `/api/time/off/update`, so the entry keeps its id; untimed chips still add-then-remove.
  `/api/time/off/update` answers with `"off"` too.
- **Undo** also covers a block's move ("Put it back") and its Remove ("Bring it back", logged
  again with its times and note).
- The report works a block's hours out again from its times and the current working day, so
  `minutes` stored on the row is only a snapshot.
- Tests: `tests/js/test_week_time_blocks.js` (new), `tests/python/test_time_blocks_api.py`
  (new, over HTTP), plus additions to `test_timesheet.py`, `test_migrate.py` and
  `test_week_time_off.js`.
