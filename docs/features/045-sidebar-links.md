# 045 Sidebar links and landing pages

Status: built (2026-11-28)
Backlog items (four, built as one feature, Tyson 2026-11-28):
- "Remove people and templates from the sidebar, but find a location to put them back on the UI. (Figma first)"
- "Remove today and Week from the top of all the UI's, can get to that view from the sidebar. (Figma first)"
- "I don't need toggleable dropdown in the sidebar, each link should just take me to the landing page for that item. I can navigate deeper from that page. (Figma first)"
- "h and l should support also going into and out of the sidebar."
  (Settled 2026-11-28: on Week, Timesheet and On call, h and l no longer change the week; [ and ] still do.)

Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

Figma (Paradigm UI, Redesign, row "Round 4"):
- Projects landing page and link sidebar: `58:1016`;
- the same sidebar and top bar on Settings: `59:1995`.

## What it does

### The main window's sidebar is a list of links
Top to bottom (Figma `58:1016`):
- **Paradigm**
- **Today** (its "N overdue" chip) and **Week** ("N h free"), as now
- a gap, then **Inbox** (count), **Projects** (count of active projects), **Areas** (count), **Resources** (count) and **Archive** (count)
- **Trash** at the foot

How the links behave:
- **Nothing folds.** There are no twisties, no rows under the links and no `+` buttons. Each link opens its landing page in the main window.
- **The lit link** is the one for the page shown: selected fill, 600 weight. On a hub's dashboard, the link of its group is lit (a project lights Projects).
- **The note window's sidebar keeps its tree unchanged** (Tyson, 2026-11-28), because that is how you pick a note to edit there. Only the main window's navigator changes. The tree code stays for the note window; the main window draws the links instead.
- **Under 1400 px** the sidebar is still a drawer (☰ and `:nav`).

### Top bar
- **Today | Week leave the top bar on every view** of the main window. The note window never had them.
- **People and Templates** become icon buttons left of the gear (Tyson, 2026-11-28): a person icon and a document icon, 32 px, with the gear's look and focus ring. They have tooltips "People" and "Templates" and are lit on their page, as the gear is on Settings.
- **A breadcrumb** shows the landing page's name, as in the Figma.
- `gt`, `gw` and the palette's Today/Week entries are unchanged.

### Landing pages
Each one is a list page on `pages/list-page.js`, the People and Meetings pattern (Tyson, 2026-11-28: the same table pattern):
- a title, an optional segmented filter and filters;
- "Filter by name /";
- a New button;
- a table, with one focus stop and rows as a listbox;
- a footnote.

`Enter` opens a row, `a` is New, `/` searches, `j`/`k`/`gg`/`G` move, and `Esc` goes back to the note.

| View | Title | Filter | Columns (Figma first, others by the same pattern) | Enter | New (`a`) |
|---|---|---|---|---|---|
| `&projects` | Projects | Active · N / Archived · N | Name (phase under it), Health (chip), Next due, Open tasks, Last status (logged … ago under it), Area | the project's dashboard | + New project |
| `&areas` | Areas | - | Name, Health (chip), Projects (count), Open tasks, Last status | the area's dashboard | + New area |
| `&resources` | Resources | - | Name (a folder row has a folder glyph), Notes (count), Linked folder | a resource: its dashboard; a folder: its folder page | + New resource |
| `&inbox` | Inbox | - | Note, Created, Links to (the hub its links point to most, from `triage/triage-model.js`) | opens the note (note window and Live, as a tree row did) | + New note; `F` File all… |
| `&archive` | Archive | - | Name, Kind (Project / Area / Resource / Person, the chip), Archived on | its dashboard | none |
| `&templates` | Templates | - | Name, First line | opens the template in the note window | + New template |

- **Sort:** Projects and Areas sort most at risk first, then by name. The others sort by name, Inbox newest first.
- **Data:** every value comes from routes the app already reads: `/api/notes` (the tree), `/api/tasks`, `/api/status_logs`, `/api/folders` and `/api/people`. No new route. Health and last status use `status/status-model.js`; next due and open tasks use `tasks/tasks-model.js`.
- **An empty page** shows "Nothing here yet" and its New button.
- **People** keeps its page (`&people`), now reached from the top bar icon, `:people` and the palette.
- **The palette** gains `:templates`, plus `:projects`, `:areas`, `:resources`, `:inbox` and `:archive` as page commands. Make sure none clashes with an existing command's abbreviation: `:project`, `:area`, `:resource` and `:inbox` today *make* or *move* a note, so the new ones need distinct full names. Use `:projects` (plural, `min` past the singular) and keep the singulars as they are.

### Keys: h and l between the sidebar and the page
(Backlog item 4. Tyson, 2026-11-28: built here.)
- **The sidebar's links:** `j`/`k` move between links, `gg`/`G` go to the first or last, `Enter` opens, `l` returns to the page without opening, `Esc` leaves as now, and `:nav` focuses the sidebar. `h` does nothing there. A new table replaces `notes/tree-keys.js` in the main window; the tree keeps that table in the note window.
- **`h` into the sidebar:** on a page with columns (Today, dashboards, the task page), `h` in the leftmost column moves the focus into the sidebar, onto the lit link. Where `h` has no column to go to, it goes into the sidebar: one-column pages (People, Meetings, Trash, History, the landing pages, Settings, Folder), Week, Timesheet and On call. Under 1400 px, `h` opens the drawer and focuses it.
- **`l` back to the page:** `l` in the sidebar returns the focus to the page and the row it had. A closed drawer closes again.
- **The Week tabs:** Plan, Timesheet and On call lose `h`/`l` for the week; `[`/`]` stay (settled 2026-11-28). On Week's Plan, `h` goes into the sidebar from the tray (the leftmost part).
- **Key tables changed:** `calendar/calendar-keys.js`, `timesheet/time-keys.js`, `oncall/oncall-keys.js`, `hubs/hub-keys.js`, `today/today-keys.js`, `tasks/task-page-keys.js` and `pages/page-keys.js`. Help texts and hint bars say "h l columns, sidebar" where it applies. `layout/view-keys.js` gives the new landing pages their tables.

## Data
None. Trash, archive and restore behave as today. An archived hub moves from Projects or Areas to Archive at its next draw.

## API contract
No new route; every landing page reads existing routes. As built: `/api/notes` gains a
`created_at` field on each note (see As built).

## Files
- Frontend lane:
  - `static/index.html` (the top bar: Today | Week out; People and Templates buttons; the navigator's markup)
  - `static/js/layout/navigator.js`, `static/js/layout/navigator-parts.js`
  - new `static/js/layout/sidebar-links.js` (the links: counts, lit link; its model pure) and `static/js/layout/sidebar-keys.js` (THE sidebar links key table)
  - `static/js/notes/tree-view.js` and `tree-keys.js` (only so the main window no longer draws the tree)
  - `static/js/notes/hub-groups.js` (if the groups' table needs a landing-page field)
  - `static/js/notes/page-views.js` (the new views)
  - new `static/js/pages/landing-model.js` (each page's rows, columns, sort and counts; pure) and `static/js/pages/landing-page.js` (one ListPage class for the six pages, or one small file each)
  - `static/js/main.js`, `static/js/notes/app.js` (the gear's neighbours, routing, the lit link)
  - `static/js/notes/commands.js` (`:templates`, `:projects`, `:areas`, `:resources`, `:inbox`, `:archive`)
  - the key tables listed above, `static/js/layout/view-keys.js`, `static/js/ui/column-target.js` if `h` needs a "no column left" answer
  - `static/css/topbar.css`, `static/css/navigator.css`, the landing pages' CSS
  - tests in `tests/js/` (the landing model, the sidebar model, the key tables with their hints, h/l reaching the sidebar), imported in `tests/js/index.html`
- No backend lane, `integrate: false`.

## Acceptance checks
1. At 1600 px the main window's sidebar shows the links in the Figma's order with counts, and nothing in it folds. The note window's sidebar still shows the tree.
2. Each link opens its landing page, and that link is lit. On a project's dashboard, Projects is lit.
3. No view of the main window shows Today | Week in the top bar. The People and Templates icon buttons open their pages and are lit there.
4. The Projects page shows sample projects (Acme, Northwind) with health chips, next due, open tasks, last status and area. The most at risk come first. Archived shows the archived project.
5. `a` on Projects makes a new project and opens it. `a` on Templates makes a template. The other New buttons work.
6. An archived area shows on Archive and not on Areas. After `:restore` it is back on Areas.
7. Inbox lists the Inbox notes newest first, and `F` starts File all…
8. A landing page with no rows (Resources on fresh data) says "Nothing here yet".
9. On Today, `h` from the leftmost column puts the focus on the Today link. `j` moves to Week, `l` returns to the row Today had, and `Enter` on Projects opens Projects.
10. On People, `h` goes into the sidebar. On Week, Timesheet and On call, `h`/`l` no longer change the week, `[`/`]` still do, and `h` goes into the sidebar.
11. At 1200 px, `h` opens the drawer with the focus on the lit link, and `l` closes it and returns.
12. `:templates`, `:projects` and the rest open their pages. `:project`, `:area`, `:resource` and `:inbox` behave as on main (`:project` files the open note into a project; with no note on the page it says "E: no note on this page").
13. The `?` list and the hint bars show the new `h l` words. `tests/js/test_key_hints.js` passes.

## Not in this feature
- j/k scrolling (dropped from the backlog by Tyson, 2026-11-28).
- `f` limited to one panel.
- New g-keys for the landing pages.
- Changes to the note window's tree.

## As built
- **Commands:** the Inbox and Archive pages are `:inboxed` and `:archived` (as `:trashed` is the
  Trash), not `:inbox` / `:archive`, which already file a note into the Inbox and archive a hub.
  The others are as planned: `:projects`, `:areas`, `:resources`, `:templates`. The palette's
  Pages list has all six.
- **Backend, one field:** the plan said no backend change, but the Inbox's Created column had no
  date to read. `/api/notes` (an existing route) now gives each note `created_at`
  (`paradigm/db/notes_repo.py`, `_summary`), so the API contract is no longer "none": that field
  was added, and nothing else. The Inbox column is headed "Created" and sorts newest first.
- **Sidebar keys in the hint bar and `?`:** `layout/view-keys.js` has a `"sidebar"` entry
  (`SIDEBAR_KEYS`); while the focus is in the links, `main.js` shows it ("Keys: Sidebar": `j k`
  move, `Enter` open, `l` back to the page) and redraws the bar as the focus enters or leaves.
- **`h` into the sidebar** goes through `static/js/ui/sidebar-ask.js` (a `pd-sidebar` event the
  main window answers); `column-target.js` reports no column on the left. With the columns
  stacked, `h` goes into the sidebar too.
- **Focus after Resources' New:** `addInFolderMenu` and `app.newInGroup` take `{ back }`, so
  Escape on the New menu, Cancel, or making a note or folder returns the focus to the Resources
  list.
- **Templates' First line** redraws when the bodies arrive even while the page is hidden under
  Live, so a template just made shows its first line.
- **Left as built, for Tyson to judge:** `Esc` on a landing page with no note in the main
  window goes to Today. The Projects link and `:projects` first reopened the segment last
  chosen; Tyson chose "Always Active" (2026-11-28): any push opens Active (`PageViews.show`
  calls the page's `opened()`), and Back keeps the segment it had. Archived projects sort by
  name, as the footnote says.
- **Check 12** was reworded in the fix round: `:project` and the other singulars behave as on main.
- Trash's sidebar link replaced the old `.navigator__trash` button (its CSS left `trash.css`).
