# 108 Work-log fixes

Status: built (2026-12-07)
Backlog item: Work-log fixes: in a task's notes the `\` menu hides Task, Question and Decision (they do nothing there today, silently); long lines in the editor wrap at word breaks, not mid-word ("gl.yam / l"); a done task no longer shows its Next block.
Decided with Tyson: 2026-12-07 (batch 2026-12-07; every default approved)
Lanes: frontend
Migration: none

## What it does
1. **The `\` menu in a task's notes** (note.html?task=ID).
   - The menu leaves out the Capture group (`t` Task, `q` Question, `d` Decision, `u`
     Uncapture) and Insert's `p` Template… (which throws "open the note to put the template
     into first" there today).
   - Insert's Diagram and Table stay, as does 105's Timestamp once merged.
   - The menu never shows an empty group heading.
   - Pressing `\ t`, `\ q`, `\ d` or `\ u` straight (without the menu) in task notes says
     `E: captures are a note's, not a task's` instead of doing nothing.
   - On a note, nothing changes.
   - How: `openLeader()` (`notes/capture-actions.js`) passes `taskNotes: true` when the task
     notes session is active. `leaderMenu()` (`notes/leader-menu.js`) drops the capture lines
     and the commands marked `onNote` or `notTaskNotes` then; Template gets `notTaskNotes`.
2. **Soft wrap at word breaks** in `<pd-editor>`.
   - One shared `rowBreaks(text, width)` in `editor/text-layout.js` returns each row's
     `[start, end)`:
     - a row ends after the last space that fits in `width` cells;
     - a word longer than `width` is cut at `width`;
     - spaces at a break stay at the end of the upper row (they may go past `width` and are
       not drawn);
     - an empty line is one row.
   - All five places that cut rows use it, so drawing, clicks, cursor rows and `gj`/`gk` agree:
     - `textRows` (text-layout.js);
     - `lineNode` chunks (render.js), with `data-start`/`data-end` per row;
     - `positionAt` (render.js), clamped to the row's end so a click past a short row's end
       lands at its last character;
     - `screenStep` (motions.js) for `gj`/`gk`, keeping the screen column;
     - `screenRowOf` (view.js).
   - The cursor at a break shows on the lower row's start, except at a line's very end. Tables,
     code and headings follow the same rule. Wide characters count as their cells, as now.
   - Performance: computed per line only when drawn (no change to the scroll model).
3. **A done task's Next Block.**
   - `taskFacts()` (`tasks/task-page-model.js`) leaves out the Next Block fact when the task is
     done (default, approved by Tyson, 2026-12-07). The blocks stay on the Week.
   - Reopen brings the line back.
   - tasks.md's "None when done" is changed: done has no Next Block fact.

## Data
None.

## API contract
None.

## Files
- **Frontend lane:**
  - `static/js/notes/capture-actions.js`, `static/js/notes/leader-menu.js`,
    `static/js/notes/commands.js` (`notTaskNotes` on Template)
  - `static/js/editor/text-layout.js` (`rowBreaks`), `editor/render.js`, `editor/motions.js`,
    `editor/view.js`
  - `static/js/tasks/task-page-model.js`
  - tests:
    - `tests/js/test_leader_menu.js` (task notes lines, no empty group)
    - `tests/js/test_task_notes.js` (`\ t` message)
    - `tests/js/test_row_breaks.js` (new: words, a long word, spaces, empty, width 1)
    - `tests/js/test_editor_view.js` / `test_editor_element.js` (wrapped drawing, a click on
      the second row, `gj`/`gk`, `$` and `0` unchanged)
    - `tests/js/test_editor_vim_cases.js` kept green
    - `tests/js/test_task_page.js` (done: no Next Block; reopened: back)
    - `tests/js/index.html`

## Acceptance checks
1. In a task's notes, `\` shows Diagram and Table (and Timestamp after the merge), with no
   Task, Question, Decision, Uncapture or Template, and no empty Capture heading.
2. In a task's notes, `\ q` says `E: captures are a note's, not a task's`.
3. On a note, the `\` menu is unchanged.
4. A long line wraps between words ("mappings/gl.yaml" stays whole). Clicking a character on
   the second row puts the cursor on that character. `gj`/`gk` move by screen row, keeping the
   column.
5. A 200-character word with no spaces still wraps, at the width.
6. A done task's page shows no Next Block. Reopening shows it again.
7. The editor's Vim cases still pass.

## Not in this feature
Removing a done task's future blocks; a setting for wrap; wrapping at `/` or `-`.

## Overlaps with the other features in this batch
- 105 also changes `notes/leader-menu.js` (Insert key `n`) and `notes/commands.js`: Timestamp
  must stay in the task-notes menu after the merge.
- 104 also changes `tasks/task-page-model.js` (Linked From).

## As built
- No fix rounds. Built as planned, with these differences:
  - Typed `\t` `\q` `\d` `\u` in task notes: the `\` menu opens at once, so the keys reach it
    first. `openLeaderMenu` (`notes/leader-menu-view.js`, not in the plan's file list) takes a
    `stray(key)` option: in task notes a plain key with no line closes the menu and is handed to
    `editor.leaderKey(key)`. The editor then sends its capture event, and `NoteCaptures.capture`
    / `uncapture` throw `TASK_NOTES_REFUSAL` (`E: captures are a note's, not a task's`). On a
    note there is no `stray`, and a key with no line still closes the menu quietly.
  - `text-layout.js` has three helpers besides `rowBreaks`. `lineRows(vim, line)` gives a line's
    rows as drawn: an insert cursor after the last character gets a cell of its own, on a row
    of its own past a full last row. `rowIndexOf(rows, col)` gives the row a column is drawn on.
    `textRows` looks for spaces only when a line is wider than the view.
  - `render.js` draws the cell past the end (the cursor, a selected line break) on the last
    row. A click past a wrapped row's end clamps to that row's last character on every row but
    the last; the engine clamps the last row as before.
  - `screenRowOf(vim, col, line)` takes the line as an optional third argument (the cursor's line
    by default).
  - Timestamp (105) is not in this worktree; the task-notes filter keeps any Insert line not
    marked `onNote` or `notTaskNotes`, so it stays once merged.
