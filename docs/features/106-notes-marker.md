# 106 Notes marker

Status: built (2026-12-07)
Backlog item: Notes marker on task rows: a task with notes says so on its row in History and in project and Today lists (an icon, or the notes' first line), so a done task holding a work log stands out from an empty one. (Figma first)
Decided with Tyson: 2026-12-07 (batch 2026-12-07; every default approved)
Lanes: frontend
Migration: none
Figma: "Paradigm UI", Redesign page, task rows `113:3589` (with its violet note)

## What it does
- A task whose `notes` aren't blank (`task.notes.trim() !== ""`) shows a small notes icon right
  after its title (default, approved by Tyson, 2026-12-07).
  - The icon is the icon set's document glyph (`ui/icons.js`, the one the top bar uses for
    Templates), at 14 px, in `text/faint`.
  - Tooltip "Has notes". Screen readers get "has notes" (visually hidden text; the svg stays
    `aria-hidden`).
  - It isn't a link or a button and takes no focus.
- Where it shows:
  - dashboard task rows, on every tab (project, area, person, phase-free), including Waiting On
    and I Owe rows;
  - Today's Up Next rows;
  - History's Done rows;
  - the Week tray's task rows.
- Not on subtask lines inside an opened row, and not on the task page or in the palette.
- It follows saves: the other window saves notes → the task list refreshes → the icon appears
  or goes, with no reload.

## Data
None. `GET /api/tasks` already returns `notes`.

## API contract
None.

## Files
- **Frontend lane:**
  - `static/js/tasks/task-marker.js` (new: `hasNotes(task)` pure, `notesMarker()` building the
    span)
  - `static/js/hubs/hub-sections.js` (`hasNotes` on the task, person, waiting and owed row
    models) and `static/js/hubs/hub-panel.js` (draw it)
  - `static/js/today/today-model.js` (`taskItem`) and `static/js/today/today-page.js`
    (`upNextRow`)
  - `static/js/history/history-model.js` (`doneTaskRows`) and
    `static/js/history/history-page.js` (`row`)
  - `static/js/calendar/task-sidebar.js`
  - `static/css/ui.css` (`.notes-marker`: inline, vertical-align, gap)
  - tests: `tests/js/test_notes_marker.js` (new: the row models carry `hasNotes`; each surface
    draws it with the tooltip; blank notes draw none), and the existing `test_task_groups.js`,
    `test_history*`, `test_today*` and `test_tabbed_cards.js` kept green; `tests/js/index.html`
  - `test_ui_labels.js` keeps passing: the tooltip has no key cap.

## Acceptance checks
1. A done task with notes shows the icon on its History row; a done task without notes shows
   none.
2. An open task with notes shows it on the project's Tasks tab, in Today's Up Next and in the
   Week tray.
3. A person's Waiting On row for a delegated task with notes shows it.
4. Clear the task's notes in the note window: after the save, the icon goes from the main window
   without a reload.
5. Notes holding only spaces and newlines draw no icon.
6. Hovering shows "Has notes". The icon is not reached by Tab, j/k or follow mode.

## Not in this feature
The notes' first line on rows; a marker on subtasks; a count of lines.

## Overlaps with the other features in this batch
- 103 and 104 also change `static/css/ui.css`.
- `history/*`, `hubs/*` and `today/*` are changed by no other feature in this batch.

## As built
- Built as planned, frontend only; no fix rounds.
- The icon is `icon("notes", { size: 14 })` from `ui/icons.js`, the document glyph.
- On a dashboard (`hub-panel.js`) and in History (`history-page.js`) a row with notes wraps its
  title and the marker in one box (`.hub__titled`, `.history__titled`) that takes the title's
  place, so the title ellipsises and the marker never does. That needed rules in
  `static/css/hub.css` and `static/css/history.css`, and in `static/css/person-cards.css` for a
  person's lanes (the title wraps there and the marker follows its last word). Neither CSS file
  nor `person-cards.css` was in the plan's file list.
- In Today's Up Next and the Week tray the marker is appended inside the title span after a
  space.
- `tasks/task-marker.js` also exports `NOTES_TIP` ("Has notes"), used by the tests.
