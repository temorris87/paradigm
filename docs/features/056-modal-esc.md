# 056 Every modal closes on Esc

Status: built (2026-11-28)
Backlog item: "Bug: some modals can't be left without selecting something. All modals should let me hit Esc to cancel out of them."
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

## What it does
- **The Import panel takes Esc.** It is the panel on the Week and on Today when nothing is imported (`static/js/calendar/import-panel.js`), and was the only overlay that couldn't be left with Esc.
  - **On the Week:** Esc does what "Plan without it" does (Tyson, 2026-11-28).
  - **On Today:** Esc does what "Not today" does.
  - **Labels:** that button shows its key: "Plan without it  Esc" / "Not today  Esc" (Figma Today `64:1813`).
  - **Focus:** the panel takes the focus when it shows, so Esc reaches it.
  - **Text field:** Esc does not fire while a text field inside the panel has the focus, if there is one.
- **Every overlay is checked (audit).** A test walks every overlay and checks that Esc closes it with no choice made and returns the focus where it was:
  - `ui/dialog.js` `formDialog` and `confirmDialog`; `ui/picker.js` `pickFrom`; `ui/menu.js` `openMenu`;
  - the keys dialog;
  - `tasks/follow-up-dialog.js`, `diagrams/insert-diagram.js`, `triage/triage.js`;
  - `files/folder-browser.js`, `palette/palette.js`, `images/viewer.js`;
  - the capture sheet, the leader `\` menu and the Import panel.
  - Any other overlay the builder finds is added to the test.
  - Any that fails gets the same fix: Esc cancels.
- **Esc order:** inside a dialog, Esc closes the dialog only, never the page behind it as well.

## Data
None.

## API contract
None.

## Files
- Frontend lane: `static/js/calendar/import-panel.js` (Esc, focus, label), its callers `calendar/calendar-page.js` and `today/today-page.js` (key routing), `ui/ui-keys.js` (a scope row for the panel), and `tests/js/` (an overlay Esc audit test, plus Import panel tests).
- `integrate: false`.

## Acceptance checks
1. **Week:** on sample data with no import for the week, open the Week. The Import panel shows. Press Esc: the panel lifts as with "Plan without it", the grid can be used, and `j`/`k` work.
2. **Today:** the same on Today. Esc acts as "Not today".
3. **Other overlays:** open each of the palette, a form dialog (e.g. Delegate…), a confirm (e.g. delete a task), the follow-up dialog, the folder browser and the `\` menu. Esc closes each one with nothing changed.

## As built
- Only the Import panel needed the fix; every other overlay in the list already closed on Esc,
  gave the focus back and kept the Esc to itself. The audit (`tests/js/test_overlay_esc.js`)
  also covers follow mode (`ui/follow-overlay.js`), the one overlay found beyond the list.
- The panel's Esc is a `ui-keys.js` row, scope `"import"`, action `close`; the button's key cap
  is drawn from that row.
- Beyond the plan: Esc also closes the panel when the focus is beside it rather than in it (the
  Week's tray, where the Plan tab's `deselect` now runs Plan without it while the panel shows;
  Today's list, where `leave` runs Not today instead of leaving Today).
- Focus: the Week's panel takes the focus when it comes up while the Plan tab is on screen and
  the focus is on the page or nowhere; Today's when the focus is nowhere (on Today's list the
  list routes Esc itself). `CalendarPage.focus()` goes to the panel while it shows.
- No fix rounds.

## Not in this feature
Changing what "Plan without it" remembers.
