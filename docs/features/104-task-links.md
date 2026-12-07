# 104 Task links

Status: built (2026-12-07)
Backlog item: Tasks you can find and link: tasks, done ones included, are listed in the top bar's search and `:find`, and `[[` in the editor completes note and task titles, so a task can be a wiki link target (and shows up in backlinks). (Figma first)
Decided with Tyson: 2026-12-07 (batch 2026-12-07; every default approved)
Lanes: frontend
Migration: none
Figma: "Paradigm UI", Redesign page: palette `112:3485` (Tasks group), task page `113:3483` (Linked From), note window `113:3560` (`[[` completion)

## What it does
- **Tasks group in the palette.** After Notes comes a **Tasks** group. This replaces tasks.md's
  "the palette lists no tasks" (default, approved by Tyson, 2026-12-07).
  - It lists every live task, done ones included, built from `app.tasks` and the tree.
  - Every typed word must be in the task's title or its hub's crumb (the same matching as
    `filterItems`). Title matches come first, then open before done, then the most recent
    (done: `done_day`; open: id).
  - At most 20 rows. No Tasks group with nothing typed (Recent and Pages as now).
  - Detail: "{crumb of the task's note}", plus " · Done {Mon 7 Dec}" for a done task.
  - Enter in the main window opens the task's page (`app.showTask(id)`). Shift-Enter in the main
    window, and Enter in the note window, opens the task's notes in the note window
    (`app.openTask(id)`).
  - Subtasks are listed too, with "subtask of {parent}" before the crumb.
- **`[[` completion.** In the note window's editor, typing `[[` opens the completion list.
  - Items: note titles (detail: the crumb) and task titles (detail: "Task · {hub title}", plus
    " · Done" when done).
  - The query is the text after the unclosed `[[` before the cursor, spaces included. The list
    closes on `]]`, on a newline, or with Esc.
  - It is a context source (`editor.contextCompletion`) that finds an unclosed `[[` on the
    cursor's line, outside code fences.
  - `notes/app.js` chains it with Mermaid's context source: Mermaid answers inside its fence,
    links outside fences.
  - Ranking: prefix, word prefix, then substring, case-insensitive; on a tie notes come before
    tasks, then shorter titles. At most 12 items.
  - Picking an item replaces the query with `Title]]`. A title that already has `]]` after the
    cursor isn't doubled.
  - It works in task notes too: links typed there render, though they aren't indexed (below).
- **Tasks as link targets.** `[[Title]]` resolves to a note first, by `resolve.js`'s rules,
  unchanged. Only when no note matches (live or archived) does it try task titles (default,
  approved by Tyson, 2026-12-07):
  1. tasks on the linking note's hub (the hub the linking note sits under) first, then anywhere;
  2. open before done;
  3. then the newest (highest id).

  Exact case first, as for notes. Removed tasks and tasks on trashed notes are never reached.
  - A task link renders as a normal link (`md-wikilink`), with `data-task` set. A click, or
    Enter on it in follow mode, opens the task's page in the main window; from the note window
    it opens there through `showMainWindow` (as `app.showTask` does).
  - A task on an archived hub renders muted, like archived notes.
- **Linked From on the task page.** A **Linked From** card in the side column, after History.
  - It is built from the reverse link index: every note whose links resolve to this task.
  - Rows are like a person's Backlinks rows (feature 055/089): the context line with the link
    text shown as plain words (no brackets), then "{kind} · {hub} · {day}".
  - Enter or a click opens the source at the line (`openFromHub(id, at)`).
  - Empty: "No links."
  - j/k/Tab reach it like the other side cards.
  - Links written inside task notes are not indexed, as now: task notes have no link index.

## Data
None. Link texts are already stored as written (`note_links`). Resolution and the reverse index
are in the browser.

## API contract
None changed. Uses `GET /api/tasks`, `GET /api/notes` and `GET /api/links` as they are.

## Files
- **Frontend lane:**
  - `static/js/palette/palette-model.js` (Tasks group), `palette/palette.js` (task branch in
    `take`)
  - `static/js/notes/task-items.js` (new, pure: palette task items from tree + tasks)
  - `static/js/notes/link-completion.js` (new, pure: find the unclosed `[[`, rank titles, the
    replacement)
  - `static/js/notes/app.js` (wiring the completion, chaining with Mermaid, task hrefs and
    clicks in `wikiHref`)
  - `static/js/notes/resolve.js` and `static/js/notes/title-index.js` (task fallback, a task
    title index per (tree, tasks))
  - `static/js/notes/links.js` (reverse index entries keyed `task:{id}`)
  - `static/js/tasks/task-page.js` and `static/js/tasks/task-page-model.js` (Linked From card)
  - `static/css/ui.css` if needed
  - tests: `tests/js/test_palette.js`, `tests/js/test_link_completion.js` (new),
    `tests/js/test_fast_backlinks.js` (task fallback and ties), `tests/js/test_task_page.js`
    (Linked From), `tests/js/index.html`
- No backend lane: nothing on the server changes.

## Acceptance checks
1. Typing "finance" lists the done task "Move the finance reports" under Tasks with
   "· Done Mon 7 Dec". Enter opens its page; Shift-Enter opens its notes in the note window.
2. In a note, `[[Move` offers the task. Picking it writes `[[Move the finance reports]]`, which
   renders as a link; clicking it opens the task's page in the main window.
3. A note titled the same as a task: the link goes to the note.
4. Two tasks with one title, one on the linking note's hub: the link reaches that one. An open
   one beats a done one at the same rank.
5. The task page's Linked From lists the linking note with its context line. Enter opens the
   note window at that line.
6. Trash the linking note: the row is gone. Restore it: the row is back.
7. `[[` inside a code fence offers nothing. In a Mermaid fence, Mermaid's own completion still
   works.
8. A task with no links shows "No links." in Linked From.
9. A link to a removed task renders as missing (`md-wikilink-missing`).

## Not in this feature
Indexing links inside task notes; renaming a task updating the links to it; `[[task:…]]`
syntax; tasks in the Text search (103 covers task notes).

## Overlaps with the other features in this batch
- 103 (Text group) and 107 (`PAGES`) also change `palette-model.js` and `palette.js`. Group
  order after the merge: Notes, Tasks, Text, Pages.
- 107 also changes `notes/app.js` (the `&week=worked` URL).
- 108 also changes `tasks/task-page-model.js` (Next Block left out once done).
- 103 and 106 also change `css/ui.css`. 105 and 107 also change `tests/js/index.html`.

## As built
Built as planned, frontend only; no API, data or migration change. Differences and additions:
- `[[` completion also closes once `#` or `|` is typed after the `[[` (a heading or an alias
  is being written), besides `]]`, a newline and Esc.
- Linked From shows its count in the card's head. A row whose note is in an archived hub is
  muted, listed last, and its meta ends " · archived". Until the note's text has loaded the row
  shows the note's title in place of the line (LinkTexts is asked for once per change).
- A task link is followed by a click in every rendered text that follows note links: a
  dashboard's text, Live and a task's Notes (`ui/rendered-text.js` `followNoteLinks` takes an
  `openTask`; `hubs/dashboard.js`, `live/live-page.js`, `tasks/task-page.js`). Its href is
  `/?note={hub}&task={id}`. The renderer writes `data-task` from `resolveWikiLink`'s `task`
  (`markdown/render-inline.js`, `markdown/index.js`).
- The Linked From styles went into `static/css/task-page.css`, not `ui.css`.
- The task page's Enter help now names "a link's note at its line" (`task-page-keys.js`).
- The task title index lives in `title-index.js` (`taskTitleIndex`, per (tree, tasks)) and
  the reverse index to tasks in `links.js` (`linksIntoTask`, keyed `task:{id}`, rebuilt when
  the Links version or the tasks change); `link-completion.js` reuses `task-items.js`'s
  `noteCrumb`.
