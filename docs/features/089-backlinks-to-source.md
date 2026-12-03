# 089 Backlinks go to the source

Status: built (2026-12-03)
Backlog item: "Backlinks go to the source: opening a backlink, on a person's page or anywhere else, opens the note at the line that made the link, not at the top of the note."
Decided with Tyson: 2026-12-03
Lanes: frontend
Migration: none

## Why
@mention backlink rows already carry `at: {field, line}` and open the note window at that line
(`hub-sections.js` `personBacklinks`, `hub-page.js` `onOpen` → `app.openFromHub(id, at)` →
`openInNoteWindow`). Two kinds of row still open at the top:
- `[[link]]` rows: `linkLine` (`notes/backlink-context.js`) finds the line but returns only its
  text.
- Sources that are dashboards (a project, area or person note): `openFromHub` opens the
  dashboard and drops `at`.

## What it does
- **Every backlink opens its source note at the line that made the link,** in the note window,
  with the cursor at the start of that line and the line scrolled into view (`goToLine`).
  - This holds for `[[link]]` rows as well as @mention rows.
  - A link in a meeting's agenda opens in the agenda editor (`field: "agenda"`), as mentions do
    now.
  - It applies to every backlink list:
    - the person page's Backlinks;
    - the note window's Backlinks section (`backlinks` in `hub-sections.js`, shown on a person
      note: `SECTION_ORDER.person`; a plain note has no Backlinks section);
    - any other list built on `linkLine` or `personBacklinks`.
- `linkLine` returns `{field, line, text}`, where `line` is 0-based like mentions. Every caller
  that used the text alone is updated.
- When a note links to the target on several lines, the row goes to the first one, which is
  also the line its context text shows.
- **Dashboard sources** (Tyson, 2026-12-03): when the source note is a project, area or person,
  the backlink opens that note in the note window at the line, as Edit ↗ does. The main window
  stays where it is.
  - With no `at`, for example a row that isn't a backlink, `openFromHub` still opens the
    dashboard as now.
- **A task's From link** (Tyson, 2026-12-03): on the task page, From opens the source note at
  the line the task was captured from.
  - The line is found from the task's saved `quote`, using the capture model's line matching
    (`capture-model.js` `capturesByLine`, or a small shared helper).
  - If the quote is no longer in the note, or the task has no quote, the note opens at the top
    as now.
- If the line no longer exists (the note was edited since the list was drawn), the note opens at
  its last line rather than failing. `goToLine` clamps.
- When the note window is already open, it moves to the note and line (the existing `{type:
  "open", id, at}` message).

## Data
None.

## API contract
None. Link lines are found client-side from `GET /api/note`, as `link-texts.js` does now. No
route changes.

## Files
- Frontend lane:
  - `static/js/notes/`:
    - `backlink-context.js` (`linkLine` returns `{field, line, text}`)
    - `link-texts.js`, if it caches the text only
    - `app.js` (`openFromHub` with `at` and a dashboard source, `openInNoteWindow`)
  - `static/js/hubs/hub-sections.js` (`personBacklinks` and `backlinks` rows carry `at` for links)
  - `static/js/tasks/task-page.js` (From with `at`)
  - a quote→line helper shared with `static/js/notes/capture-model.js`
- Tests: `tests/js/test_person_backlinks.js` (link rows carry `at`; a dashboard source opens the
  note window at the line), and a task-page From test (in its existing test file).

## Acceptance checks
1. A meeting has `[[Ada Park]]` on line 12 of its body. On Ada's page, Enter on that backlink
   opens the note window on the meeting with the cursor on line 12, scrolled into view.
2. A meeting whose agenda links to Ada opens in the agenda editor at that line.
3. A project's own notes @mention Ada on line 3. Its backlink opens the project's note in the
   note window at line 3, and the main window stays on Ada's page.
4. The note window's Backlinks section on a person note (only person notes have one): Enter on a
   `[[link]]` row opens the source at its line.
5. A task captured with `\t` from a meeting line: From on the task page opens the meeting at that
   line. After that line is deleted from the meeting, From opens the meeting at the top.
6. With the note window already open on another note, a backlink moves it to the source and
   line.
7. A link on a line past the end (the source was shortened in the other window since the list was
   drawn) opens at the note's last line without an error.

## Not in this feature
- The folder page's "Linked From" column, which shows counts only and has no rows to open.
- History rows and palette results open notes at the top, as now.
- No server change: links are still stored without line numbers.

## As built
- `linkLine` returns `{field, line, text}`; `backlinks` and `personBacklinks` rows carry `at`
  for links too, and `byLink: true` on link rows. `HubPanel.option` leaves the line out of a
  `byLink` row's option id (one link row per note), so the cursor stays on the row when its
  line loads or changes. `LinkTexts.want` keeps a changed note's last texts until the new ones
  arrive, so a redraw in between keeps the row's line and context.
- The note window now fetches link texts for a person note too, so its Backlinks section's link
  rows carry `at` as well.
- Dashboard sources: `openFromHub` with `at` calls `openInNoteWindow(id, at, { live: false })`.
  `openInNoteWindow` takes `{ live = true }`; with `live: false` it does not push the Live page
  and remembers the id in `quietLiveId`. The note window's `live` message for that note then
  goes through the new `NotesApp.noteWindowOpened(id)` (`main.js` `onNewNote`), which skips
  Live once for it. Edit ↗, plain-note backlinks, the palette and triage still bring Live up.
  Limitation: when the note window already shows that note no `live` message comes, so the id
  stays until the next note the note window opens; only re-opening that same note there first
  would skip Live once.
- The plan said "as Edit ↗ does"; Edit ↗ brings the main window to Live, so dashboard backlinks
  differ from Edit ↗ there: the main window stays put (check 3 holds).
- Task From: `quoteLine(quote, lines)` in `capture-model.js` (the capture model's matching) and
  `sourceAt(source, texts)` in `task-page-model.js`. The source note's text is fetched when
  the page draws (a failed fetch is cleared and retried on the next draw), and `sourceTexts(id)`
  reads it again at the key press, waiting at most `FRESH_SOURCE_MS = 300` ms (the note window
  must open soon after the key or the browser may block the popup); slow or failed, it uses
  the text from the draw.
- When From's quote is gone and the note window is already on that note, the cursor stays where
  it was there rather than going to the top (moving it would need a new message; left as is).
- Check 4 was reworded: plain notes have no Backlinks section (`SECTION_ORDER.note` is tasks,
  files); it is checked on a person note.
- No server, route or migration change.
