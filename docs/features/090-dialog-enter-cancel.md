# 090 Dialog Enter on Cancel

Status: built (2026-12-04)
Backlog item: Dialog Enter on Cancel: in a dialog, Enter on the Cancel button cancels instead of submitting.
Decided with Tyson: 2026-12-03
Lanes: frontend
Migration: none

## What it does
Plain Enter on a focused Cancel already cancels. The one key that submits from
Cancel is Ctrl-Enter (`ui/dialog.js:145-149`, and its twin in `tasks/follow-up-dialog.js:112`):
it calls `form.requestSubmit()` whatever has the focus. From now on, Ctrl-Enter with the focus on
Cancel, or on the extra left-hand button, presses that button. Ctrl-Enter anywhere else still
submits (Tyson, 2026-12-03).
- A red confirm opens with the focus on Cancel. So Enter **and** Ctrl-Enter straight away now both
  cancel. Tab then Enter, or a click, confirms. The `docs/spec/navigation.md:130-133` wording
  changes to match.
- This covers every `formDialog` / `confirmDialog` and Followed up…. The capture sheet, picker,
  palette and triage have no Cancel-and-submit pair, so they're unchanged.

## Data
None: no table or column changes.

## API contract
No route is added or changed.

## Files
- Backend lane: none.
- Frontend lane: `static/js/ui/dialog.js`, `static/js/tasks/follow-up-dialog.js`, `tests/js/test_ui.js`
(`:207-214` asserts the old red-confirm Ctrl-Enter; flip it) and a follow-up dialog test.

## Acceptance checks
1. A form dialog (New Task…), Tab to Cancel, Enter: it closes and nothing is made.
2. Same with Ctrl-Enter on Cancel: it closes and nothing is made.
3. Ctrl-Enter in a text field still submits, the multi-line box included.
4. A red confirm (Move to Trash…): Enter or Ctrl-Enter at once leaves the note in place. Tab to the
   red button, then Enter, trashes it.
5. A dialog with an extra button: Ctrl-Enter on it does what clicking it does.
6. Followed up…: Ctrl-Enter on Cancel cancels, and Enter on a choice still logs.

## Not in this feature
- Python code, routes, migrations.

## As built
- Built as planned, frontend only; no route, column or migration.
- `formDialog`'s keydown handler: on the submit action (Ctrl-Enter), a target of Cancel or the
  extra button gets `event.target.click()`, so it does exactly what a click does; anything else
  still calls `form.requestSubmit()`. The header comment's `safeFocus` and Enter notes say so.
- `followUpDialog` has no extra button: Ctrl-Enter on Cancel calls `finish(null)`.
- Tests: `tests/js/test_ui.js` (the red-confirm Ctrl-Enter assertion flipped, plus Cancel and
  extra-button cases) and `tests/js/test_follow_ups.js` (Ctrl-Enter on Cancel logs nothing).
- `docs/spec/navigation.md`: the red-confirm bullet now says Enter or Ctrl-Enter at once cancels,
  and a new bullet records the Cancel / extra-button rule.
- The browser check found no problems; fix round 1 changed no code.
