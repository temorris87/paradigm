# 111 Notepad window fixes

Status: built (2026-12-07)
Backlog item: "Notepad window fixes: Dashboard or Home pressed in the notepad gives the main window the
keyboard; a notepad window that crashed or closed without saying so no longer swallows the next
note opened (it opens a note window, or says why); a note opened in the first moments after
launch doesn't leave later notes loading in two windows."
Decided with Tyson: 2026-12-07
Lanes: frontend only (integrate: false; no route, no Python change)
Migration: none

## Why
These are the three nits left by review of 110 (`static/js/windows/note-window.js`,
`note-presence.js`, `notes/app.js` onMessage).

## What it does
1. **Focus to the main window.** In `NotesApp.onMessage` (`static/js/notes/app.js`), the main
   role's `show` and `view` branches end with `window.focus()`, as the note role's `open` does.
   Chrome may still refuse to raise the window. On the work PC both windows belong to the
   foreground Chrome, so it should work; Tyson checks it by hand.
2. **A note window that is gone without saying so.**
   - When `openNoteWindow` sends `open` to a note window it didn't open (the notepad), the `open`
     carries an `ask` id.
   - The note window answers `{type: "opened", ask}` as soon as the message arrives, before it
     loads the note.
   - If no answer comes within 400 ms (`ANSWER_MS`), the main window forgets that window in
     `Presence` and opens a note window with `window.open`. That is still inside the browser's
     5 s allowance after the key press.
   - If the browser blocks it, the status line shows the usual "E: the browser blocked the note
     window…".
   - `openNoteWindow` stays synchronous and returns true. The fallback reports through an
     `onBlocked` callback, which `openInNoteWindow` (`notes/app.js`) and `editTaskNotes`
     (`tasks/task-commands.js`) pass to show the error.
3. **No note loading in two windows.**
   - Each `open` now names one note window: `target` is that window's presence id.
   - A note window ignores an `open` whose `target` isn't its own id. An `open` without a
     target is still accepted, so other senders keep working.
   - A window `openNoteWindow` opens gets its id in its URL (`&win=<id>`), and `announceWindow`
     uses that id. So the main window knows which id belongs to the window it opened.
   - **Which window wins** (default, approved by Tyson, 2026-12-07): the note window this main window opened, while it is
     open; else the note window that announced itself last.
   - If the launch race leaves two note windows, later notes go to one of them and the other
     keeps its note.
   - `Presence` keeps the ids in the order it heard them, so "last" is known.

## Data
None.

## API contract
None. No route is added or changed. Channel messages (BroadcastChannel "paradigm"):
- `open {to:"note", id|task, at?, target?, ask?}`
- `opened {ask, from}`: new, sent by the note window that was asked.
- `note-here` / `note-gone {from}`: unchanged, but `from` can now come from `?win=`.

## Files
- Frontend lane:
  - `static/js/windows/note-window.js`: `openNoteWindow` with target, ask, fallback and
    `onBlocked`; `noteWindowUrl` and `taskNotesUrl` take `win`.
  - `static/js/windows/note-presence.js`: Presence keeps ids in order, has `latest()` and
    `forget(id)`; `announceWindow` takes its id from `?win=`.
  - `static/js/note-main.js`
  - `static/js/notes/app.js`: onMessage target check, the `opened` answer, focus in
    show/view, `openInNoteWindow` passing `onBlocked`.
  - `static/js/tasks/task-commands.js`
  - `tests/js/test_note_presence.js`

## Acceptance checks
1. A `show` or `view` message to the main role calls `window.focus()` once the dashboard is shown
   (JS unit with a fake window).
2. With a present note window that never answers `opened`, `openNoteWindow` returns true. After
   400 ms it calls `window.open` once and Presence no longer counts that window. If `window.open`
   returns null, `onBlocked` is called (JS unit, fake timers).
3. With a note window that answers `opened`, `window.open` is never called (JS unit).
4. With two note windows (the notepad, and one this page opened), `open` is sent with the opened
   window's target. Only that window's handler acts, and the other ignores it. With no window of
   its own, the target is the note window last heard (JS unit with two fake windows on one channel).
5. An `open` with no target is still acted on by any note window (JS unit).
6. Browser check (headless Chrome, sample data; the server runs with `--no-browser`, so no real
   Chrome window is ever opened on Tyson's desktop):
   - Notepad at `/note.html?note=N&notepad=1` beside the main window: Enter on a note loads it
     there.
   - Navigate the notepad away without a `note-gone`, e.g. by stopping its listener: Enter opens
     a new note window within about half a second.
   - Dashboard from the notepad: the main window shows the dashboard, and `document.hasFocus()`
     is true where the driver can tell.
7. By hand (Tyson, Mac and work PC): close the notepad with its close button, then open a note:
   a note window appears. Dashboard from the notepad puts the keyboard in the main window.

## Not in this feature
- A heartbeat between the windows: the ask on each open covers the same case.
- Closing the surplus note window after the launch race.

## Defaults (approved by Tyson, 2026-12-07)
- Which window wins when two note windows are open: the one this main window opened, else the
  last one heard (default, approved by Tyson, 2026-12-07).
- The fallback waits 400 ms, the same as `changes.ask` (default, approved by Tyson, 2026-12-07).

## As built
- Built as planned, frontend only; no route, migration or Python change. The channel contract
  above holds: `open` carries `target` and `ask`, and `opened {ask, from}` is new.
- `openNoteWindow` also takes an `onOpened` callback (fix round 1). The browser check found
  that on the blocked fallback the main window switched to Live and said the note was open
  before the E: line, because `openInNoteWindow` did both as soon as `openNoteWindow` returned
  true. `onOpened` now runs only once a window has the note: at once when this page opens or
  reuses its own note window, on the notepad's `opened` answer, or after the fallback's
  `window.open` works; never when blocked (only `onBlocked` runs). `openInNoteWindow` says its
  message and shows Live in `onOpened`, and `editTaskNotes` says its message there;
  `quietLiveId` is still set before the open. `openNoteWindow` still returns true at once.
- The blocked message is one constant, `BLOCKED` in `windows/note-window.js`, shared by
  `notes/app.js` and `tasks/task-commands.js`.
- A note window's id is also kept on `window.paradigmWindowId`, so a main window that reuses
  its own note window (found by name) reads the id from it. If it can't (this page reloaded
  since it opened the window), the open goes without a target and any note window takes it.
- `note-presence.js` exports `newId`, used for the window ids and the asks. The comment in
  `connection/changes.js` lists the new `target`, `ask` and `opened` fields.
- Not fixed here: in the browser check, after `window.close()` in a note window the driver had
  selected, every `tools/browser_drive.py` command failed with `Target.attachToTarget: No
  target with given id found`. That is a fault in the driver, not the app, and needs its own fix.
