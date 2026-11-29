# 070 Archive and Restore controls

Status: built (2026-11-28)
Backlog item: "A UI control to archive and unarchive. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): Project head `73:2149`, Archive landing `75:3575`.

## What it does

### In a page's head (Tyson, 2026-11-28)
- The heads of a **project**, an **area**, a **resource** and a **person** page gain an
  **Archive** button, just before `···`. These are the dashboard heads in `hubs/dash-head.js`
  (project, area, person) and the note window's bar (a resource note, and the others).
  *Integration, 2026-11-29:* this said "resource folder". Folders are rows in the `folders`
  table, not notes, and `POST /api/note/archive` cannot archive them; archiving folders would
  need a column, a migration and a route, against "Data: none" below. The smaller change was
  taken: a resource is a top-level resource note. Tyson to confirm, or ask for folder archiving
  as its own item.
- **On an archived page** the button reads **Restore** instead.
- **Clicking it** runs the same code as `:archive` / `:restore` (`NotesApp.archiveCommand()` /
  `restoreCommand()`, `notesApi.archive`), so it behaves as `:archive` does today: no
  confirmation, and the message "\"{title}\" archived with N notes (Restore or :restore brings it
  back)" (the message used to say "Restore is on its menu"). *Integration, 2026-11-29:* this said
  there was a confirmation and an Undo; `:archive` has neither, so neither was added.
- **Refusals:** when the server refuses (the Templates area while it holds templates, or a nested
  note), the button shows the server's message and nothing changes. The Templates area's head
  shows no Archive button at all.
- **Afterwards** the page stays open and redraws: the button flips, and the crumb and badges
  update.
- **The note window:** the same button sits in its sheet head for these kinds.

### On the Archive page
- **Every row** of the Archive landing page (`&archive`) gets a **Restore** button at its right
  end.
- **`r`** restores the chosen row. It is a new entry in `page-keys.js` with `page: "archive"`;
  `r` is free there.
- **After a restore** the row leaves the list, the cursor goes to the next row, and the message
  reads "{title} is back in Projects" (or Areas, Resources, People, Inbox).

## Data
None. `notes.archived_at` is set and cleared by the existing `POST /api/note/archive`.

## API contract

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/note/archive | `{"id": 3, "archived": true}` (existing) | as now | as now (409 templates area, 400 nested) |

## Files
- **Frontend lane:**
  - `static/js/hubs/dash-head.js` (the button on project, area and person heads);
  - `static/js/resources/folder-page.js` (or its head);
  - `static/js/people/` (the person head, if it isn't drawn by dash-head);
  - `static/js/pages/landing-page.js` (`onAction` for Restore, Restore buttons on Archive rows);
  - `static/js/pages/list-page.js` (a row button, if needed);
  - `static/js/pages/page-keys.js` (`r`);
  - `static/js/notes/app.js` (export or reuse the archive and restore commands);
  - CSS as needed.
  - Tests: `tests/js/test_landing.js` (Restore buttons, `r`), `tests/js/test_dash_head.js` or
    `test_hubs.js` (Archive and Restore flip; no button on the Templates area),
    `test_key_hints.js`.

## Acceptance checks
1. A project dashboard shows Archive before `···`. Clicking it archives the project: the button
   reads Restore, and the project shows on the Archive page, not on Projects.
2. Clicking Restore brings it back to Projects.
3. An area, a resource (in the note window) and a person page each have the button, and it
   works there too.
4. The Templates area's dashboard shows no Archive button.
5. On the Archive page, every row has Restore. Clicking one restores it and the row leaves the
   list.
6. `j` to a row, then `r`, restores it; the message names its group.
7. `?` on the Archive page lists `r` "restore the row".

## Not in this feature
- Archive buttons or keys on the Projects, Areas or Resources list rows (Tyson chose heads plus
  the Archive page).

## As built
- **Where the buttons are:** `hubs/archive-control.js` (pure) decides which notes get one: a
  top-level project, area, resource or person, never a nested note, never the Templates area.
  `dash-head.js` puts it on a project's head just before `···`, and at the end of an area's and
  a person's (the person head is drawn there too, so `static/js/people/` was not changed). The
  note window's bar (`note.html`, `note-main.js`) has it before Dashboard ↗, hidden while the
  task strip is active. `static/js/resources/folder-page.js` was not changed: a resource
  folder's page has no button (see the integration note above; Tyson to confirm).
- **Clicks** run `archiveCommand()` / `restoreCommand()` under `app.guard`, so a refusal (409,
  400) shows the server's message in red and nothing redraws. No click can reach a refusal (the
  button is hidden where the server would refuse), so `tests/js/test_archive_control.js` checks
  it with a faked 409.
- **Message:** `:archive`'s message changed from "(Restore is on its menu)" to "(Restore or
  :restore brings it back)". No confirmation and no Undo, as `:archive` before.
- **Archive page:** a Restore button closes each row (out of the tab order; the list is one
  focus stop) and `r` (`page-keys.js`, `page: "archive"`, hint "restore") does the same, through
  the new `NotesApp.restoreFromArchive(id)`. `ListPage.spec.onAction` now gets the cursor's row
  as a third argument, and `ListPage.show` keeps the cursor's index when its row is gone, so the
  next row takes it. The footnote reads "By name. Restore (r) brings one back to its group".
- **Archive page grid:** its 4th column is a fixed `6rem` (`landing.css`), not `auto`: the head
  row's empty 4th cell made `auto` 0px there, and the headings drifted about 72px off their
  cells (found in the browser check).
- **API contract:** unchanged. **Migration:** none.
