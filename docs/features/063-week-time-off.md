# 063 Sick time and PTO from the Week

Status: built (2026-11-28)
Backlog item: "Log sick time and PTO from the Week view, with the same ways already used to add tasks and meetings to the calendar, instead of going into Settings. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: backend, frontend
Migration: none
Figma (Round 6 row, Figma wins): Week `74:2225`, time-off dialog `74:2687`.

## What it does
Two of the calendar's existing ways now log time off too: clicking an empty slot, and dragging
from the tray (Tyson, 2026-11-28). The Settings card "Time off and sick time" stays as the full
list (Tyson, 2026-11-28).

### Clicking an empty slot
- Clicking an empty slot, or the all-day row, opens the new-meeting dialog as now, with a choice
  at its top: **Meeting · Time Off · Sick** (a segmented control). Meeting is chosen first, and
  behaves exactly as today.
- **Time Off and Sick** swap the dialog's fields to:
  - From and To (both the clicked day; To may be empty for one day);
  - Hours a day (empty = the whole day; 0.25–24);
  - Note (optional).
- The title reads "New on Fri 27 Nov" whichever is chosen. Save calls `timeApi.addTimeOff(kind,
  first, last, hours, note)`.
- **All-day row:** opening from it chooses the whole day (Hours empty).
- **A time slot:** opening from one fills Hours with the time from the clicked slot to the end of
  the working day (the timesheet's day end), rounded to a quarter hour.
- **Keys:** Esc cancels; Tab moves through the choice and fields.

### Dragging from the tray
- The tray (Tasks tab) gets a foot, **Days Off**, with two chips: **Time Off** and **Sick**.
  They're drawn in their kinds' colours (warning and caution), with a dashed border and a grip.
  They are dragged like a task (the same `trackDrag`).
- **Dropping on a day's all-day row or head:** logs a whole day of that kind.
- **Dropping on a time:** logs that day from the drop time to the day's end, in hours.
- **The message:** "Time Off logged Fri 27 Nov" (or "Sick logged…"), with Undo (`u`, removes it),
  as the other drops do.
- **Not working days:** a chip dropped on a weekend or a holiday is refused with "That's not a
  working day".

### Seeing and changing a day off
- A day off shows in the day's head, beside the task chips, as a small chip: "Time Off" or
  "Sick", plus "· 4 h" for part days. It uses its kind's colour.
- **Clicking the chip** opens a small menu: **Edit…** (the same dialog, filled in; saving removes
  the old entry and adds the new one) and **Remove**.
- **Several days:** an entry that spans days shows on each one; Edit and Remove act on the whole
  entry.
- **Capacity:** the day's capacity bar and free hours already take time off into account (as
  now).

## Data
None. The existing `time_off` table holds these entries.

## API contract

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| GET | /api/time/week?monday=… | — | as now, but each `pto` entry gains `"id"` (the `time_off` row's id; `null` for holidays), `"first"` and `"last"` | — |
| POST | /api/time/off/add | as now `{"kind","first","last","hours","note"}` | as now | as now |
| POST | /api/time/off/remove | as now `{"id"}` | as now | as now |

## Files
- **Backend lane:** `paradigm/timesheet/report.py` (`Off` gains `id`, `first` and `last`; `pto`
  entries carry them) and `paradigm/db/time_repo.py` (passes them in). Tests:
  `tests/python/test_timesheet.py`.
- **Frontend lane:**
  - `static/js/calendar/calendar-page.js` (`newMeetingAt`: the kind choice and the time-off
    fields; dropping a chip; the day-off chip menu);
  - `static/js/calendar/task-sidebar.js` (the Days Off foot and its chips);
  - `static/js/calendar/grid-view.js` (the day head's day-off chip, if drawn there);
  - `static/js/week/capacity.js` (if needed);
  - `static/css/calendar.css`, `static/css/week.css`.
  - Tests: `tests/js/test_calendar_time_off.js` and a new `tests/js/test_week_time_off.js`
    (imported in `tests/js/index.html`).

## Acceptance checks
1. Clicking an empty Fri 13:00 slot opens "New on Fri 27 Nov" with Meeting chosen. Choosing Time
   Off shows From, To, Hours a day (filled with the hours from 13:00 to the day's end) and Note.
2. Saving it shows a "Time Off · 4 h" chip in Friday's head, Friday's free hours drop by 4, and
   Settings lists the entry.
3. Clicking the all-day row on Wed and choosing Sick, then saving with Hours empty, gives a
   whole Sick day on Wed.
4. Dragging the tray's Time Off chip onto Thursday's head logs a whole Thursday. The message
   offers Undo, and `u` removes it again.
5. Dropping the Sick chip onto Sat (with the weekend shown) is refused with "That's not a working
   day".
6. Clicking a day-off chip, then Edit…, changing the hours and saving: the chip shows the new
   hours, and Settings shows one entry, not two.
7. Clicking a day-off chip, then Remove, takes it off; Settings no longer lists it.
8. A three-day entry shows on all three days. Removing it from one day removes all three.
9. Esc closes the dialog and the chip menu without changes.
10. Meeting is still created exactly as before when Meeting is chosen.

## Not in this feature
- Removing the Settings card (Tyson: it stays).
- Holidays from the Week page.
- Time off with a start time of day: an entry is still hours a day.

## As built
No fix rounds. Built as planned, except:
- **Where the chip sits:** a day off's chip is first in the day's all-day cell (where the Plan's
  day-off chips already were), not in the head. A time off or sick chip is a button that opens
  the menu; a holiday's stays a label.
- **Labels:** "Time off" became "Time Off" everywhere the chip shows (`offChip` in
  `week/capacity.js`), Plan's "due" cell included.
- **All-day row:** clicking an all-day cell is new (before, only a time slot opened the
  dialog). With Meeting chosen from it, Starts is empty and optional: a meeting with no time.
- **Edit…:** its dialog is titled "Edit on <first day>" and offers only Time Off · Sick; Save
  adds the new entry first, then removes the old one.
- **Drops:** on a time, a ghost runs from the drop to the day's end; a drop at or after the
  day's end is refused with "That's after the working day". A day's head and all-day cell
  light as the target (`grid.dayAt`, `grid.markDay`).
- **Undo:** the status line's Undo button carries the `u` cap; `u` is a new Plan-tab key
  (`calendar-keys.js`, action `undo`). Undoing says "Time Off on Fri 27 Nov undone"; Remove
  says "Time Off removed". Another message replaces the Undo.
- **New module:** `static/js/week/time-off-model.js` holds the pure part (hours to the day's
  end, the refusal, Hours a day parsing, the words, the id of the entry just added).
- **`formDialog`** (`ui/dialog.js`) gained `shown(values)` (a field shows only while true, and a
  hidden one isn't required), `tabEach` and `ariaLabel` for a choice, and `min`/`max`/`step`
  for a number box; a field with no label draws none.
- **API:** as the contract; `Off` gained `id`, `first`, `last` with defaults of `None`, and a
  holiday's `first`/`last` are its own day.
