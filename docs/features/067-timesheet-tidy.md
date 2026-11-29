# 067 Timesheet: day names, no copy, code alone

Status: built (2026-11-28)
Backlog items (built as one feature, Tyson, 2026-11-28):
- "Timesheet column headers are just Mon, Tue, Wed, … (Figma first)"
- "Remove the Copy for timesheet button and all the code behind it: nothing copies the timesheet out, and the time entry system can't take it in. (Figma first)"
- "On the Timesheet, the project name doesn't need to sit next to the time code. (Figma first)"

Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): Timesheet `75:2337`.

## What it does
- **Column heads** read just **Mon, Tue, Wed, Thu, Fri** (and Sat, Sun when shown), with no date.
  Days still to come stay faint, as now (`time-grid__num--projected`). The week's dates are in
  the Week head already. The heads keep an `aria-label` / `title` with the full date ("Mon 23
  Nov") for screen readers.
- **Code alone.** The time code stands alone in its cell: the project name beside it
  (`.time-grid__hub`) goes, along with `codeHubs()` and its CSS. The report's `hub` field from
  the server is left as is (it costs nothing).
- **Copy goes, entirely:**
  - the week bar's **Copy for timesheet** button (`week-page.js`, shown on the Timesheet tab) and
    its CSS (`week-bar__primary`, unless something else uses it);
  - TimePage's own Copy button (`time-page.js`) and its `copy()` method;
  - the `c` key in `time-keys.js` and its handling;
  - `static/js/timesheet/copy.js`, the whole file. `hoursText` is still used by `time-page.js`,
    so move it into `time-page.js` or a small `timesheet/hours.js`, with its test;
  - the tests that only cover the copy (`test_tasks_calendar.js` "the grid copies as text and
    HTML", and the copy entry in `test_key_hints.js`);
  - the docs and comments that mention it (`docs/spec/week.md`, `static/CLAUDE.md`, file
    comments).
  - `ui/clipboard.js` stays, because other features use it.

## Data
None.

## API contract
No route changes. There was never a server side to the copy.

## Files
- **Frontend lane:**
  - `static/js/timesheet/time-page.js`, `time-keys.js`, `copy.js` (deleted), maybe `hours.js`
    (new);
  - `static/js/week/week-page.js`;
  - `static/css/timesheet.css`, `static/css/week.css`.
  - Tests: `tests/js/test_tasks_calendar.js`, `test_key_hints.js`, `tests/js/index.html` (the
    import list), and a new or updated test for the day heads and for no `.time-grid__hub`.

## Acceptance checks
1. The Timesheet tab's column heads read Mon Tue Wed Thu Fri, with no dates; hovering one shows
   its full date.
2. Each row shows only its code (e.g. `PRJ-101`), with no project name.
3. There is no Copy for timesheet button anywhere on the Week page, and `c` on the Timesheet
   does nothing.
4. The key-hint bar on the Timesheet doesn't list `c`.
5. `grep -r "copyGrid\|gridHtml\|timesheet/copy" static tests` finds nothing.
6. The hours, totals and the future-day faintness are unchanged.

## Not in this feature
- Any export of the timesheet.

## As built
- As planned, in the frontend lane only; no fix rounds.
- `hoursText` moved to a new `static/js/timesheet/hours.js` (pure), with its own test in
  `test_tasks_calendar.js`; a new test there draws a TimePage and checks the heads (Mon … Fri,
  title and `aria-label` "Mon 23 Nov", the faint future days), no `.time-grid__hub` and no Copy.
- The day heads come from `dayText(day, { short: true })`; `screenDay` stays for the full date.
- `week-bar__primary` was used only by Copy for timesheet and went with it (`week.css`).
- The key-hint test now checks the Timesheet's `?` list has no `c`.
- `tests/js/index.html` needed no change: `copy.js` had no test file of its own.
