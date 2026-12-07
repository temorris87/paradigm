# 105 Timestamp key

Status: built (2026-12-07)
Backlog item: Timestamp key for work logs: a key in the editor (e.g. `\ n` or `:now`) puts in a dated heading such as `## 2026-12-08 Tue 14:30`, so logging steps on a task needs no typing of dates.
Decided with Tyson: 2026-12-07 (batch 2026-12-07; every default approved)
Lanes: frontend
Migration: none

## What it does
- The `\` menu's Insert group gains **Timestamp**, key `n`, after `m`. There is also an ex
  command `:now` (min 3). Both work in the note window on a note and in a task's notes (default,
  approved by Tyson, 2026-12-07). Neither is offered in the main window's palette (`noteOnly`),
  and both need no note to be open, so they work in task notes.
- It inserts, below the cursor's line:
  - a blank line, when the cursor's line isn't blank;
  - the heading `## 2026-12-08 Tue 14:30`: the date ISO (the `{{date}}` format), the weekday
    short English (Mon … Sun), and the local time 24 h `HH:MM` (the `{{time}}` format);
  - an empty line.

  The cursor ends on that empty line, in insert mode.
- When the cursor's line is blank, the heading goes on that line (no extra blank line first),
  followed by the empty line.
- An empty buffer gets just the heading and the empty line.
- It is one change: `u` removes all of it in one step.
- Status line: nothing (the text is the feedback).

## Data
None.

## API contract
None.

## Files
- **Frontend lane:**
  - `static/js/notes/timestamp.js` (new, pure: `timestampLines(lines, row, now)` → `{at, insert,
    cursor}`)
  - `static/js/notes/commands.js`: `{ name: "now", min: 3, label: "Timestamp", usage: ":now",
    help: "a dated heading below the cursor", noteOnly: true, menu: { key: "n", group:
    "insert", words: "Timestamp" } }`, run through the editor's insert API, using the same
    one-undo-step path as `insertLines`
  - `static/js/notes/leader-menu.js` (`LEADER_GROUPS` insert keys `["D","T","p","m","n"]`)
  - tests: `tests/js/test_timestamp.js` (new), `tests/js/test_leader_menu.js` (the line, unique
    keys), `tests/js/index.html`
- `static/js/editor/CLAUDE.md` and `docs/spec/meetings.md` (the `\` menu) are the docs step's.

## Acceptance checks
1. In a note, on a line with text, `\ n` adds a blank line, `## {today} {Ddd} {HH:MM}` and an
   empty line. Insert mode is on the empty line.
2. `:now` does the same.
3. On a blank line, the heading goes on that line.
4. In a task's notes (note.html?task=ID), the `\` menu shows Timestamp, and `\ n` works and
   saves with the notes.
5. `u` right after undoes the whole insert.
6. The `\` menu's keys stay unique, and Timestamp is the Insert group's last line, after `m` (Meeting…, shown on hubs).
7. The main window's palette doesn't list `:now`.

## Not in this feature
A setting for the format; a timestamp inline at the cursor; seconds.

## Overlaps with the other features in this batch
- 108 also changes `notes/leader-menu.js` and `notes/capture-actions.js`: it filters the
  Capture group and Template out of task notes. The merged result must still show Timestamp in
  task notes.
- 103 and 107 also change `notes/commands.js`. 104 and 107 also change `tests/js/index.html`.

## As built
- Built as planned; no fix rounds. `notes/timestamp.js` exports `timestampHeading(now)` as well
  as `timestampLines`. `:now` takes the time from the app's `today()`.
- On a blank line `timestampLines` puts the heading in above it (`at` one line up) and that blank
  line becomes the empty line after it, rather than replacing the line's text.
- The editor needed a small change outside the planned files: `insertLines`' `cursorAt` may now
  be one past the inserted text's last line, meaning the line just after it
  (`editor/vim.js` `insertLinesFromOutside`, documented in `pd-editor.js` and
  `static/js/editor/CLAUDE.md`). That is how the cursor lands on the blank line that follows the
  heading in the blank-line case. API contract unchanged (none).
