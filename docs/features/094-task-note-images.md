# 094 Images in task notes

Status: built (2026-12-06)
Backlog item: Images in task notes: pasting (insert mode) or dropping an image into a task's notes in
the note window uploads it and adds its link, as in a note. The task's page in the main window
draws it (a click opens the image viewer), and an image linked only from a task's notes is
never swept away.
Decided with Tyson: 2026-12-06
Lanes: backend, frontend
Migration: none

## What it does
Pasting a screenshot already works in a note: the note window (the right third) shows the
`![image](/api/image?id=N)` link, and the main window (the left two-thirds) draws the image for
a screen share. In a task's notes (`note.html?task=ID`) nothing happened. `NoteImages`
(`static/js/notes/images.js`) uploaded against `app.currentId`, which is null in task mode, or is
the note open before it (so the image would land in the wrong note). The upload route took only
`?note=N`. The image sweep (`paradigm/app.py` `sweep_images`) read only note bodies and agendas,
so an image linked only from a task's notes was deleted at the next start or stop.

- In a task's notes in the note window, pasting an image in insert mode, or dropping one on the
  text in any mode, works as it does in a note. It shows "Uploading image…", downscales above
  1600 px, and types `![image](/api/image?id=N)`. A drop adds `![file name](…)` on its own line
  below the line it was dropped on. Then it shows "Image added (W×H, size)". The errors are the
  same as in a note: too large, not an image, and the switch guard. Its words become: "another
  note or task was opened while the image uploaded, so its link was not added".
- With neither a note nor a task open, a paste or drop says `E: no note or task is open`
  (it said nothing before).
- The task's page in the main window draws the image at the same size as the Live page: its
  Notes card, and the notes as they are typed (`task-notes-live.js`). A click on an image there
  that is not inside a link opens `<pd-image-viewer>`, as on Live (default, approved by Tyson,
  2026-12-06). No new keys. Dashboards are unchanged.
- Paste stays insert-mode only, as in a note; normal-mode paste of an image is not part of this
  feature (default, approved by Tyson, 2026-12-06).

## Data
No migration. An image uploaded from a task's notes is stored under the task's own note
(`tasks.note_id`), so `images.note_id` stays required (default, approved by Tyson, 2026-12-06).
The same bytes added to the same note again return the first row, as now.
The sweep keeps every image that any task's notes link to. That includes deleted tasks
(`removed_at` set) and tasks on trashed notes, just as trashed notes' links already count, so a
task brought back finds its images (default, approved by Tyson, 2026-12-06). Trash, restore,
archive and purge are otherwise unchanged.

## API contract

| Method | Path | Request | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/image/upload?note=N | the image bytes as the body | `{"id", "url", "mime", "width", "height", "size"}` (unchanged) | 404 `No such note: N`; 400 bad image or empty body |
| POST | /api/image/upload?task=N | the image bytes as the body | the same | 404 `No such task: N` (no such task, deleted, or its note trashed); 400 bad image or empty body |

Exactly one of `note` and `task` must be given, as a whole number. Both, or neither, gives 400
(`give note or task, not both`). A value that is not a whole number gives 400.

Front-end client (`static/js/notes/api.js`): `imagesApi.upload(target, blob)`, where `target` is
`{ note: id }` or `{ task: id }`.

## Files
- Backend lane: `paradigm/api/images.py` (the `task` parameter and the one-of rule),
  `paradigm/db/images_repo.py` (`add_for_task(task_id, data)`: the live task's `note_id`
  looked up in the same transaction, then stored as `add` does; a shared private helper, so it
  isn't duplicated), `paradigm/db/tasks_repo.py` (`all_notes()`: every task's notes text,
  deleted tasks and trashed notes included), `paradigm/app.py` (`sweep_images` reads note
  bodies, agendas and task notes), and tests under `tests/python/` (the images API and repository
  tests, plus the sweep).
- Frontend lane: `static/js/notes/images.js` (`NoteImages` takes `target()`, which returns
  `{note}`, `{task}` or null; the guard compares targets; the null target's error; the new
  guard words), `static/js/notes/app.js` (the target is the task while `taskNotes.active`, else
  the note), `static/js/notes/api.js` (upload takes the target), `static/js/tasks/task-page.js`
  (an image click opens the viewer), `static/js/main.js` (hands the viewer to the task page),
  and `tests/js/` (the NoteImages test: targets, guard, null target; the task page's image
  click if it can be unit-tested).

## Acceptance checks
1. Open a task's notes in the note window and paste a PNG in insert mode. The link appears in
   the note window, and "Image added (…)" shows. The task's page in the main window draws the
   image as it is typed, and again after the save.
2. Drop a PNG on a task's notes in normal mode: `![name](…)` goes in on its own line, below the
   line it was dropped on.
3. Clicking the image on the task page opens the image viewer. Escape closes it.
4. The stored image row's `note_id` is the task's note.
5. Restart Paradigm: the image is still served (the sweep kept it). Delete that link from the
   task's notes, save and restart: the image is gone.
6. An image linked only from a deleted task's notes survives the sweep.
7. `POST /api/image/upload?task=<deleted task>` and `?task=<task on a trashed note>` give 404.
   Both `note` and `task`, or neither, give 400.
8. Start an upload in a task's notes, then open a note before it finishes. The link is added to
   neither, and the guard's error shows.
9. Pasting into a note works as before: the link goes in, the image row is the note's, and Live
   draws it.
10. With nothing open, a paste says `E: no note or task is open`.
11. A task on an archived note: its page is read-only and its notes don't open in the note
    window, so this feature changes nothing there.

## Not in this feature
Normal-mode image paste (Ctrl-V, `p`). Images in a meeting's agenda box. Image clicks on
dashboards.

## As built
Built as planned; the API contract and the files are as above. The fix rounds changed:
- Check 11's premise did not hold: the note window could be reached for a task on an archived
  note by its address or Back, and its notes took typing, paste and drop. `NotesApp` now has
  `lockArchivedTask()` (`static/js/notes/app.js`): `openTask` and a `changed` message make the
  editor read-only while the task's note is archived, and say `"{title}" is on an archived
  note: read-only` when it locks; restoring makes it editable again. `NoteImages.add` refuses
  with `E: the text is read-only` before uploading, since a drop arrives in any mode.
- The server was left alone: `POST /api/image/upload?task=N` (and `?note=N`) still accepts a
  task on an archived note, as the contract above says (404 only for missing or deleted tasks
  and trashed notes). Read-only is enforced by the front end, as everywhere else.
- The guard's long error was cut off with an ellipsis in the note window. The words stay as
  specified; instead `<pd-editor>`'s status line now wraps an error (`.pd-status__error` in
  `static/css/editor.css`) onto more rows, taking rows from the text area. This is in the
  shared editor, so every long error, in any window, shows in full
  (`tests/js/test_editor_element.js`).
- The task page's notes images show a zoom-in cursor (`static/css/task-page.css`).
