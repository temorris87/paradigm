# 103 Full-text search

Status: built (2026-12-07)
Backlog item: Full-text search: search the words inside note bodies, task notes, meetings, decisions and questions (SQLite FTS5, kept up to date on save), not only titles. Results show the matching snippet and the note or task's place, and open at the match; from the top bar's search and `:find`. Today `fiscal_period` or `rollback` written in a task's notes finds nothing. (Figma first)
Decided with Tyson: 2026-12-07 (batch 2026-12-07; every default approved)
Lanes: backend, frontend
Migration: 042_search_index.sql
Figma: "Paradigm UI", Redesign page, palette `112:3485` (with its violet note)

## What it does
The top bar's search, `:find` and `:` (the palette) search the text inside notes and tasks as
well as titles.
- After the **Notes** group (title matches, unchanged) comes a **Text** group (default,
  approved by Tyson, 2026-12-07). Group order once 104 is merged: Notes, Tasks, Text, Pages.
- A Text hit shows three things:
  - the title of the note or task;
  - its place, in the same faint detail style as Notes rows: the crumb ("Projects › Data
    warehouse migration"), "Task · {hub title}" for a task's notes, or "Meeting · Wed 9 Dec ·
    agenda" for an agenda hit;
  - under them, the matching line in the mono font, trimmed to about 90 characters around the
    first mark ("… " before and " …" after when trimmed), with each matched word marked.
- Text covers note bodies (every kind: plain notes, hubs, people, meetings' minutes, decisions,
  questions), meetings' agendas, and task notes. Titles are not in the Text group: note titles
  stay in Notes, task titles go in 104's Tasks group.
- **Matching:**
  - Every typed word must appear in the same field of the same note or task: AND,
    case-insensitive, matching inside words (`fiscal_per` finds `fiscal_period`). The trigram
    tokenizer does this.
  - Words shorter than 3 characters never search on their own. They only narrow: the field must
    also contain them, checked in Python. With no word of 3 or more characters there is no Text
    group.
  - The line shown is the first line holding all the words, else the first holding any of them.
    `marks` cover every typed word's occurrences in that line, case-insensitive.
- **Order:**
  1. live before archived (a note is archived when it or an ancestor has `archived_at`);
  2. FTS5 `bm25`;
  3. most recently edited (`notes.updated_at`; a task uses its note's).

  At most 30 hits are drawn; when there are more, "and {n} more" is the group's last line (not
  a row: j/k skip it). Archived hits are drawn muted (`text/faint`), as archived links are.
  Trashed notes, removed tasks and tasks on trashed notes never show.
- **Opening:**
  - Enter on a body or agenda hit opens the note at the hit's line, using feature 089's `at`:
    `app.openInNoteWindow(id, {field, line}, {live: false})` from the main window, and
    `openFromHub(id, at)` in the note window. A dashboard note (hub, person) opens the same way
    as from a backlink row.
  - Enter on a task-notes hit opens the task's page (`app.showTask(id)`). Shift-Enter opens the
    task's notes in the note window (`app.openTask(id)`). In the note window, Enter opens the
    task's notes there.
- **Loading:**
  - The title groups draw on every key, exactly as now.
  - The Text group comes from `GET /api/search`, fetched about 120 ms after typing stops.
  - A reply for an older query is dropped.
  - While a fetch is pending, the Text group keeps its last result only if it was for a prefix
    of the current query; otherwise it is hidden.
  - A failed fetch shows no Text group and puts `E: search failed: {error}` on the status line.
    It never blocks the other groups.
- `:find` (notes/commands.js): label "Search…", help "notes, tasks and text, narrowed by the
  words". Usage stays `:fin[d] [{text}]`.
- The palette foot reads "Enter open at the line" when the cursor is on a Text row; otherwise
  it stays as now.

## Data
Migration `042_search_index.sql`:
```
CREATE VIRTUAL TABLE search_text USING fts5(
  text, kind UNINDEXED, ref_id UNINDEXED, field UNINDEXED, tokenize = 'trigram');
```
- Rows are `kind` `note` + `field` `body` (`ref_id` = notes.id), `meeting` + `agenda`
  (`ref_id` = meetings.note_id) and `task` + `notes` (`ref_id` = tasks.id). Empty text gets no
  row.
- The migration fills it from the existing rows (`INSERT … SELECT … WHERE text <> ''`).
- Triggers keep it in step with every write path:
  - `notes` AFTER INSERT; AFTER UPDATE OF body (delete the old row, insert when not empty);
    AFTER DELETE.
  - `meetings` AFTER INSERT; AFTER UPDATE OF agenda; AFTER DELETE.
  - `tasks` AFTER INSERT; AFTER UPDATE OF notes; AFTER DELETE.
  - No `--` comment lines inside a trigger body: the migration splitter drops them.
- Trash, restore and archive change nothing in the index. The query joins back to `notes` and
  `tasks` and filters `deleted_at IS NULL` / `removed_at IS NULL`. Purge deletes the rows, so
  the DELETE triggers drop them from the index.
- FTS5 with `trigram` needs SQLite 3.34+. The work PC is checked by hand before pulling (see
  the batch report). There is no LIKE fallback.

## API contract
| Method | Path | Request | Response JSON | Errors |
|---|---|---|---|---|
| GET | `/api/search?q=…&limit=30` | `q` up to 200 chars; `limit` 1–100 (default 30) | `{"hits":[{"kind":"note","id":31,"note_id":31,"field":"body","line":4,"text":"- see the finance mapping","marks":[[10,17]],"archived":false}, {"kind":"task","id":3,"note_id":14,"field":"notes","line":2,"text":"…","marks":[[0,6]],"archived":false}],"more":12}` | 400 `{"error": "q is too long"}`, 400 bad limit |

- `kind` is `"note"` or `"task"`. An agenda hit is `kind: "note"`, `field: "agenda"`, with
  `id` = the meeting's note id.
- `id` is the note id (note hits) or the task id (task hits). `note_id` is the note the hit
  lives on: the note itself, or the task's note.
- `line` is 0-based within the field's text. `text` is the whole line, at most 400 chars (the
  front end trims for display). `marks` are `[start, end)` character offsets in `text`.
- `archived` is worked out on the server from the note's ancestors.
- `more` is the number of matching items beyond `limit`.
- A query with no word of 3 or more characters gives `{"hits":[],"more":0}` with 200.

## Files
- **Backend lane:**
  - `paradigm/db/migrations/042_search_index.sql`
  - `paradigm/notes/search_text.py` (pure: split the query into words, pick the line, find the
    marks, trim to 400)
  - `paradigm/db/search_repo.py` (the FTS query, joins, archived and ordering)
  - `paradigm/api/search.py` (route, docstring contract)
  - `paradigm/app.py` (wire it)
  - tests:
    - `tests/python/test_search_text.py`
    - `tests/python/test_search_repo.py`: every write path through the repositories (create,
      save, rename not indexed, agenda, task create and update, capture), trash, restore,
      purge, archived, `fiscal_per`, short words narrowing, `more`
    - `tests/python/test_search_api.py`
    - `tests/python/test_migrate_search_index.py`: a database built to 041 with notes and tasks
      gets indexed
- **Frontend lane:**
  - `static/js/palette/palette-model.js` (a Text group from hits; pure)
  - `static/js/palette/palette.js` (the debounced fetch, dropping stale replies, the snippet
    line, `take` with `at`)
  - `static/js/palette/search-snippet.js` (new, pure: trim around the first mark, split into
    marked parts)
  - `static/js/notes/api.js` (`search(q)`)
  - `static/js/notes/commands.js` (`:find` words)
  - `static/css/ui.css` (`.palette__snippet` mono, `mark` in `state/caution` tones,
    `.palette__more`, muted archived)
  - tests: `tests/js/test_palette.js` (fake API), `tests/js/test_search_snippet.js`,
    `tests/js/index.html`

## Acceptance checks
1. A task's notes holding `fiscal_period`: typing `fiscal` lists the task under Text with that
   line, the word marked. Enter opens the task page; Shift-Enter opens its notes in the note
   window.
2. A word on line 40 of a note's body: Enter opens the note window with the cursor on line 40.
3. `rollback old_dw` with both words on one line shows that line. A note with the two words on
   different lines still matches, and the line shown holds one of them.
4. Trash a note and search again: its hit is gone. Restore it and the hit is back. Purge it
   and its row is gone from `search_text`.
5. Archived hits come after live ones and are drawn muted.
6. A meeting's agenda hit says "agenda" and opens at that agenda line.
7. Edit a body in the note window, then search from the main window: the new text is found.
8. Type fast: the title groups update on every key, and the Text group never shows an older
   query's hits.
9. `ab` alone shows no Text group, and no request is sent.
10. 31+ hits: 30 rows, then "and n more".
11. Text from a renamed title alone is not a Text hit (titles aren't indexed).
12. A server error shows `E: search failed: …`, and the Notes and Pages groups still work.

## Not in this feature
History's Search box (still titles and details); titles in the Text group; fuzzy or stemmed
matching; a LIKE fallback without FTS5; a cursor on the exact column (it lands at the line's
start).

## Overlaps with the other features in this batch
- 104 (Tasks group) and 107 (`PAGES` gets Worked On) also change `palette-model.js` and
  `palette.js`. Group order after the merge: Notes, Tasks, Text, Pages.
- 104 and 107 also change `notes/commands.js`: 105 adds `:now`, 107 adds `:worked`.
- 104 and 106 also change `css/ui.css`.
- 107 also changes `paradigm/app.py` and adds a migration numbered 042. This feature keeps 042;
  107 becomes 043 at the merge.

## As built
- Built as planned; no fix rounds. The API contract is unchanged.
- `search_text` rows carry `kind` `'meeting'` for an agenda row inside the table (the API
  still answers `kind: "note"`, `field: "agenda"`). Each row's rowid is `ref_id * 4` + 0
  (note), 1 (meeting) or 2 (task), so a trigger deletes its row by rowid instead of
  scanning the table (`kind` and `ref_id` are unindexed).
- `search_repo.py` works out archived with a recursive CTE over `archived_at`, and orders by
  archived, `bm25`, `notes.updated_at DESC`, then rowid.
- Front end: `palette-model.js` gains `searchable(query)`, `keepsText(shownFor, query)`,
  `textItems(hits, describe)` and `MIN_WORD` (3); `palette.js` exports `SEARCH_DELAY` (120).
  A hit whose note or task the window does not know is left out. When the Text group comes
  in, the cursor stays on the row it was on.
- Shift-Enter on a task's notes hit in the main window opens them through
  `editTaskNotes(app, id)` (`tasks/task-commands.js`), the task page's own way of writing its
  notes in the note window, rather than calling `app.openTask` directly.
- Snippet marks count code points (the server is Python), so `search-snippet.js` slices by
  code point.
