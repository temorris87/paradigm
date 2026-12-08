# 112 Busy notepad

Status: built (2026-12-07)
Backlog item: "Busy notepad: a notepad that takes over 400 ms to answer (a large note, a slow PC) no longer
leaves the note loading in two windows; a request that arrives after the main window gave up on
it is ignored."
Decided with Tyson: 2026-12-07
Lanes: frontend (integrate: false; no route)
Migration: none

## Why
Spec 111 is the source. `openNoteWindow` (`static/js/windows/note-window.js`) sends `open` with an
`ask` to the notepad and waits `ANSWER_MS` (400 ms). If no answer comes, it opens its own note
window. A notepad whose main thread is busy still handles the late `open` (`NotesApp.onMessage`,
`static/js/notes/app.js`), so the note loads in two windows.

## What it does
- An `open` that carries an `ask` also carries `sent`, the sender's `Date.now()`. Both windows are
  on one machine, so they share the clock.
- The note window acts on an asked `open` only while `Date.now() - sent` is at most `ACCEPT_MS`
  (300 ms). The main window still waits `ANSWER_MS` (400 ms), so the 100 ms between the two covers
  the answer's trip back.
- A later `open` is dropped: no `opened` answer and no load. So only the main window's fallback
  window shows the note.
- An `open` with no `ask` (to a window this page opened itself) or no `sent` (an older sender)
  works as before.
- Both numbers sit side by side in `note-window.js`, so they can't drift apart.
- The default (approved by Tyson, 2026-12-07): accept within 300 ms, wait 400 ms.

## Files
- Frontend lane:
  - `static/js/windows/note-window.js` (`sent`, `ACCEPT_MS`, a pure `isLate(message, now)`)
  - `static/js/notes/app.js` (onMessage drops late asked opens)
  - `static/js/connection/changes.js` (comment on `sent`)
  - `tests/js/test_note_presence.js`

## Acceptance checks
1. `isLate` returns false at 0 and 300 ms, true at 301 ms, and false when there is no `ask` or no
   `sent` (JS unit).
2. A note window handling an asked `open` 350 ms after `sent` (fake clock) doesn't send `opened` and
   doesn't open the note. At 100 ms it does both (JS unit on onMessage with a fake app).
3. The whole race with fake timers and two fake windows on one channel:
   - The notepad's handler is held back 450 ms, so the main window's fallback opens a window.
   - The late `open` is dropped, and the note loads in exactly one window.
4. Browser check (headless Chrome, sample data, server `--no-browser`):
   - With the stand-in notepad as in 111, block its main thread for about 600 ms (a busy loop
     run in it), and press Enter on a note in the main window.
   - A new note window opens with the note, and the notepad keeps its old note.
   - Without the block, the notepad loads it and no window opens.

## Not in this feature
- A wait that adapts to the machine's speed.
- Cancel messages.

## As built
- Built as planned, frontend only; no route, migration or Python change, and no fix rounds.
- `askOpen` in `windows/note-window.js` adds `sent: Date.now()` to every asked open.
  `ACCEPT_MS` (300) sits next to `ANSWER_MS` (400), and `isLate(message, now)` is pure: false
  with no `ask` or a non-number `sent`, else `now - sent > ACCEPT_MS`.
- `NotesApp.onMessage` checks `isLate` after the `target` check and before it sends `opened`,
  so a late open gets neither the answer nor the load.
- The channel contract in `connection/changes.js` now lists `sent` on an asked open.
- Tests: three new cases in `tests/js/test_note_presence.js` (the `isLate` bounds, onMessage at
  350 ms and 100 ms on a fake clock, and the whole race with the notepad held back 450 ms).
