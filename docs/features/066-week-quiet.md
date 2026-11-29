# 066 Week: no time-so-far foot, no Timesheet button, no hints

Status: built (2026-11-28)
Backlog items (built as one feature, Tyson, 2026-11-28):
- "Remove "time so far" from the foot of the Week calendar. (Figma first)"
- "Remove the Timesheet button at the bottom right of the Week page: the Timesheet toggle at the top already does it. (Figma first)"
- "Remove the hints on the Week calendar about dragging onto the week or pressing `s`. (Figma first)"

Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): Week `74:2225`.

## What it does
- **The foot goes.** The Week page's foot below the Plan calendar goes: the "Time so far" label,
  each code's hours, "Projected week…" and the **Timesheet ↗** button. The calendar grows into
  the space. The Timesheet tab at the top is the way to the Timesheet.
- **Dead code goes with it:** `WeekPage.loadFoot()`, `drawFoot()`, the helpers only they use,
  the `changed` listener that refreshes the foot, the `foot` element in `index.html`, its
  passing in `main.js`, and the `.week-foot*` CSS. Comments that mention the foot are updated.
- **The tray's hints go:**
  - the visible line "Drag onto the week, or `s` to drop into the first free slot before its due
    day.";
  - the list's `aria-label` sentence becomes just "Tasks to plan";
  - the grip's title "Drag onto the week to schedule it; click to open its note" becomes "Open
    its note";
  - the duplicate `.cal-side__hint` / `.cal-side__key` CSS (in `calendar.css` and `week.css`).
- **What stays:** the `s` key, dragging, and the key-hint bar at the foot of the window (it lists
  `s schedule` from the key table) all stay. The message "Choose a task in the tray first (Tab to
  it), then s" stays, because it's an answer to a key press, not a standing hint.

## Data
None.

## API contract
No route changes. `/api/time/week` is still used by the Timesheet and the capacity bars.

## Files
- **Frontend lane:** `static/js/week/week-page.js`, `static/index.html`, `static/js/main.js`,
  `static/js/calendar/task-sidebar.js`, `static/css/week.css`, `static/css/calendar.css`.
- **Tests:** update `tests/js/test_week_bar.js` (no `foot`), and add a test that the tray has no
  `.cal-side__hint` and that `WeekPage` draws no `.week-foot`.

## Acceptance checks
1. On the Week page's Plan tab there is no "Time so far" row and no Timesheet ↗ button; the
   calendar reaches the bottom of the card.
2. The Timesheet tab at the top still opens the Timesheet.
3. The tray shows no "Drag onto the week…" line. Dragging a task onto the week and `s` still
   place it.
4. The key-hint bar still lists `s schedule`.
5. No console errors on the Week page, and switching between Plan, Timesheet and On call works.

## Not in this feature
- The Timesheet itself (067) and the tray's tabs (065).

## As built
- Built as planned, frontend only; no fix rounds. `WeekPage` now takes
  `{ root, bar, plan, time, oncall, today, onView }` (no `foot`, `api` or `changes`), and
  `main.js` no longer passes them. The Timesheet still reads `/api/time/week` itself.
- The tray's To file tab is unchanged; with the hint gone, `show()` no longer toggles it.
- Tests: `tests/js/test_week_bar.js` builds the page without a foot and checks that Plan draws
  no `.week-foot`, no Timesheet ↗ and no "Time so far", and that the tray has no
  `.cal-side__hint` / `.cal-side__key` and its list reads "Tasks to plan".
