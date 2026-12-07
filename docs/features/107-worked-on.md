# 107 Worked On

Status: built (2026-12-07)
Backlog item: What I worked on: a per-day view of the notes and task notes edited and the tasks done that day, reachable from the Week, to answer "what did I do on Tuesday?". (Figma first)
Decided with Tyson: 2026-12-07 (batch 2026-12-07; every default approved)
Lanes: backend, frontend
Migration: 043_worked_days.sql (042 at build; renumbered at the batch merge, 103 keeps 042)
Figma: "Paradigm UI", Redesign page, Week Worked On `114:3493` (with its violet note)

## What it does
- The Week gets a fourth tab: Plan · Timesheet · On Call · **Worked On** (default, approved by
  Tyson, 2026-12-07).
  - URL `&week=worked`; ex command `:worked` (min 4, label "Worked On", help "what you worked
    on, day by day, this week"); a palette page "Worked On".
  - The week bar (‹ This week ›, `[` `]` `t`) works as on the other tabs.
- The page shows one column per day of the shown week, Mon–Fri always, and Sat and Sun only when
  they have rows.
  - Head: "Mon 7 Dec", with a "Today" tag on today (the info tone, as on Plan).
  - An empty weekday says "Nothing recorded." A week with no rows at all still shows its
    weekday columns with that text.
  - Columns share the width, and each column scrolls inside itself when long (dashboards-fit
    rules; the page doesn't scroll at 1536×730).
- Rows, grouped under their hub's title (projects, then areas, resources, Inbox; people and
  meetings under their own hub, or "People" / "Meetings" when they have none), sorted by title
  within the group. Each row is a Chip (the design system's) with a word, then the title:
  - **Done** (success tone): tasks with `done_day` that day;
  - **Notes** (task tone): tasks whose notes or title you edited that day;
  - **Edited** (neutral tone): notes whose body you edited that day, or a meeting's agenda;
  - **Met** (meeting tone): meetings on that day, not cancelled;
  - **Decided** (decision tone): decisions whose day is that day;
  - **Answered** (question tone): questions whose `answered` is that day.

  A task both edited and done that day shows once, as Done. A note both Edited and Met (a
  meeting with minutes written that day) shows once, as Met. A question answered that day shows
  as Answered, not Edited.
- Trashed notes, removed tasks and tasks on trashed notes are left out. Archived ones are muted.
- **Keys** (a `worked` key table in `layout/view-keys.js`):
  - `j k` move within a day, `h l` move to the day before/after (to the nearest row);
  - Enter opens: a note in the note window (`app.openInNoteWindow`), a task's page
    (`app.showTask`), a meeting's or record's page as the Week opens them today;
  - `[` `]` `t` the week, `?` all keys, Esc as on the other Week tabs.
- It redraws when the other window saves (the same refresh the Week already listens to), and
  re-fetches `/api/worked` for the shown week then.
- Nothing about statuses, a digest or a text history comes back. Edits are recorded as days
  only.

## Data
Migration `043_worked_days.sql`:
```
CREATE TABLE worked_days (
  day    TEXT NOT NULL,
  kind   TEXT NOT NULL CHECK (kind IN ('note', 'task')),
  ref_id INTEGER NOT NULL,
  PRIMARY KEY (day, kind, ref_id)
) WITHOUT ROWID;
CREATE INDEX worked_days_ref ON worked_days (kind, ref_id);
```
- `paradigm/db/worked_repo.py` `touch(conn, kind, ref_id, day)` does `INSERT OR IGNORE`,
  inside the caller's transaction. `day` is the local day from the repository's `today()`, as
  `done_day` uses.
- It is called by:
  - `NoteRepository.save` when the body changes (not on rename, move, kind, status, due,
    archive or trash);
  - `MeetingRepository.save_agenda` (kind `note`, the meeting's note id);
  - `TaskRepository.update` when `notes` or `title` change;
  - `RecordRepository.answer` when text is added (kind `note`).
- Purge (`trash_repo.py`) deletes `worked_days` rows for the purged notes and their tasks.
  Trash, restore and archive leave them. The API leaves out trashed and removed ones.
- No backfill: the days start when this ships (default, approved by Tyson, 2026-12-07).

## API contract
| Method | Path | Request | Response JSON | Errors |
|---|---|---|---|---|
| GET | `/api/worked?from=2026-12-07&to=2026-12-13` | `from` ≤ `to`, at most 62 days apart | `{"days":[{"day":"2026-12-07","notes":[14,31],"tasks":[3]}]}` | 400 `{"error": …}` for a bad day, from after to, or a range over 62 days |

- `days` holds only days with something on them, ascending.
- `notes` and `tasks` are id lists, ascending, live only: notes not trashed; tasks not removed
  and not on a trashed note.
- Done, Met, Decided and Answered come from the data the page already has (`/api/tasks`
  `done_day`, meetings, records).

## Files
- **Backend lane:**
  - `paradigm/db/migrations/043_worked_days.sql`
  - `paradigm/db/worked_repo.py`
  - the `touch` calls in `paradigm/db/notes_repo.py`, `meetings_repo.py`, `tasks_repo.py`,
    `records_repo.py`, and the purge in `trash_repo.py`
  - `paradigm/api/worked.py` (route, docstring contract), `paradigm/app.py`
  - tests: `tests/python/test_worked_repo.py` (each write path touches or doesn't; rename
    doesn't; the same day once; purge clears), `tests/python/test_worked_api.py` (range rules,
    trashed left out)
- **Frontend lane:**
  - `static/js/week/worked-model.js` (new, pure: columns, rows, groups, the dedupe rules)
  - `static/js/week/worked-page.js` (new: draw it and its keys)
  - `static/js/week/week-page.js` (`WEEK_VIEWS` + show/hold)
  - `static/index.html` (the section)
  - `static/js/main.js` (build it)
  - `static/js/notes/app.js` (`&week=worked` in parse, `showView` and the URL)
  - `static/js/notes/commands.js` (`:worked`)
  - `static/js/palette/palette-model.js` (`PAGES`)
  - `static/js/layout/view-keys.js` (key table)
  - `static/js/notes/api.js` or `week/api.js` (`worked(from, to)`)
  - `static/css/week.css` (or the Week's stylesheet)
  - tests: `tests/js/test_worked_model.js`, `tests/js/test_worked_page.js` (fake API: tabs, keys,
    `[` `]`, Enter targets, redraw on save), `tests/js/index.html`; `test_key_hints.js` and
    `test_ui_labels.js` kept green

## Acceptance checks
1. Edit a task's notes today and mark another task done: Worked On shows today's column with a
   "Notes" row and a "Done" row. Enter opens each task's page.
2. Edit a note's body: an "Edited" row. A rename alone adds none.
3. A meeting today shows as "Met"; a cancelled one doesn't.
4. A question answered today shows as "Answered", once.
5. `[` goes to last week, and its days show (columns for days with nothing say "Nothing
   recorded.").
6. Trash an edited note: its row goes. Restore it: back.
7. Save in the note window while Worked On is shown in the main window: the new row appears
   without a reload.
8. `/api/worked` with a 63-day range answers 400.
9. `:worked` and the palette page open the tab. `&week=worked` survives a reload.
10. `h l j k Enter` move and open as described. `?` lists them.

## As built
- The key table is its own file, `static/js/week/worked-keys.js` (`WORKED_KEYS`), which
  `layout/view-keys.js` points the tab at ("Week: Worked On"), as Plan, Timesheet and On call
  do; it has no Esc of its own (nor do the other tabs). The API client is
  `static/js/week/api.js`, the styles `static/css/worked.css`. The backend also has
  `paradigm/notes/worked.py` (`clean_range`, the 62-day rule) beside `api/worked.py`.
- Rows are `role="option"` inside a `role="listbox"` per day (labelled with the day's head), so
  follow mode (`f`) reaches them and `aria-selected` means something (review fix).
- Titles sort with numbers as numbers (`localeCompare` numeric): "Ops log 2" before "Ops log
  10", for groups and rows (browser fix).
- Both themes give `--kind-task-*` and `--state-success-*` the same colours, so inside this tab
  only the Done chip is solid (`--state-success-solid`, `--text-on-solid`); the tokens and chips
  elsewhere are unchanged (browser fix).
- A redraw keeps each column's scroll (by day) and scrolls the cursor row into view, so a save in
  the note window no longer jumps a long column to the top (browser fix).
- `openKeysDialog` takes an optional `fallbackFocus`; `main.js` passes the Week page's
  `focus()`, so closing `?` after a tab redrew under it puts the focus on the tab's cursor, not
  the page body. This fixes Plan the same way (browser fix). Other pages are unchanged.
- The API contract is as planned.

## Not in this feature
Times within the day, counts of edits, backfill from `updated_at`, a per-person view, and
History changes.

## Overlaps with the other features in this batch
- 103 also adds a migration 042 and changes `paradigm/app.py`. 103 keeps 042; this one becomes
  043 at the merge.
- 103 and 104 also change `palette-model.js`. 103 and 105 also change `notes/commands.js`. 104
  also changes `notes/app.js`. 104 and 105 also change `tests/js/index.html`.
