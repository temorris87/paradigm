# 065 Task group tabs with counts

Status: built (2026-11-28)
Backlog item: "The task headings (Follow Up, Late Tasks, Due This Week, …) become dropdowns or tabs that shorten the task list, each with a count badge like the Today count in the top bar. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): Project `73:2149` (All chosen), Tasks card `73:2550` (Late Tasks chosen), Week tray in `74:2225`.

## What it does
Every grouped task list gets a row of **tabs** at its top (Tyson, 2026-11-28):

**All · Late Tasks · Follow Up · Due This Week · Later · No Due Date**

- **All** is chosen at first. It shows the list exactly as now, subheadings included.
- **Choosing a group's tab** shows only that group's rows, without its subheading.
- **The done fold** (on lists that have one) shows only on All.
- **Count badges.** Every tab has a count badge, like the top bar's: a small pill. Late Tasks is
  red (`--danger-solid`), Follow Up blue (`--info-solid`) and the rest grey, all with
  `--text-on-accent`. All counts every open task. A group with no tasks shows its tab with no
  badge, dimmed, and it can still be chosen; it then shows "Nothing here".
- **The badge style.** It becomes one shared in-line class (`.badge`, `.badge--danger`,
  `.badge--info`, `.badge--neutral` in `ui.css`). The top bar's corner badge keeps its own
  position rules but uses the same colours.
- **Memory.** The chosen tab is remembered per list, like the folds: per hub and section in the
  hub page's `localStorage` folds store, and per page for Today and the tray. A tab that has gone
  empty stays chosen.
- **Show all / limits** apply to what the tab shows.

**Where:**
- hub task sections, through `groupedTaskRows` in `hub-sections.js` and drawn by `hub-panel.js`.
  That covers the project dashboard's Tasks, the phase dashboard's Tasks, and area, resource,
  meeting and plain-note Tasks, in both windows;
- Today's **Up Next** (`today-page.js`);
- the Week tray's Tasks tab (`task-sidebar.js`), where the tabs wrap onto two lines in the narrow
  column. The "To plan / To file" tabs above stay as they are.

**Keys** (Tyson, 2026-11-28):
- `>` chooses the next tab and `<` the previous one, of the list the cursor is in (on Today, of
  Up Next; in the tray, of the tray). They wrap round.
- They are added to `hub-keys.js`, `today-keys.js` and `calendar-keys.js`, so they show in `?`.
- A click on a tab chooses it.
- `j`/`k` skip the tab row, and the cursor goes to the first row shown.

Screen readers: the row is `role="tablist"` and each tab is `role="tab"` with `aria-selected`.
Each tab's label includes its count ("Late Tasks, 2").

## Data
None (`localStorage` only).

## API contract
No route changes.

## Files
- **Frontend lane:**
  - `static/js/tasks/task-groups.js` (a pure `filterGroup(rows, key)` and counts);
  - `static/js/tasks/task-tabs.js` (new: draws the tab row and the badges; reused by all three
    places);
  - `static/js/hubs/hub-sections.js`, `hub-panel.js`, `hub-page.js` (the chosen tab and its
    memory, next to the folds), `hub-keys.js`;
  - `static/js/today/today-page.js`, `today-keys.js`;
  - `static/js/calendar/task-sidebar.js`, `calendar-keys.js`, `static/js/week/tray-model.js`;
  - `static/js/layout/top-icons.js` (only for the shared badge class);
  - `static/css/ui.css` (`.badge`, `.task-tabs`), `hub.css`, `today.css`, `week.css`, `topbar.css`.
  - Tests: a new `tests/js/test_task_tabs.js` (imported in `tests/js/index.html`), plus updates
    to `test_task_groups.js`, `test_hubs.js`, `test_today.js`, `test_week_tray.js` and
    `test_key_hints.js`.

## Acceptance checks
1. On a project with 2 late tasks, 1 follow-up and 1 due this week, the Tasks card shows tabs
   with the badges All 4, Late Tasks 2 (red), Follow Up 1 (blue), Due This Week 1 and Later and
   No Due Date (no badge). All is chosen and the subheadings show.
2. Clicking Late Tasks shows only those 2 tasks, with no subheadings. Reloading the page keeps
   Late Tasks chosen.
3. `>` from Late Tasks chooses Follow Up; `<` goes back. `>` on No Due Date wraps to All.
4. Ticking the last late task (Space): the Late Tasks tab stays chosen, shows "Nothing here" and
   has no badge.
5. Today's Up Next and the Week tray show the same tabs with the right counts, and `<`/`>` work
   there.
6. The phase dashboard and an area's Tasks have their own remembered tab, separate from the
   project's.
7. `?` lists `<` `>` "the previous or next task tab".
8. The note window's sheet sections show the tabs too and work the same.

## Not in this feature
- A dropdown instead of tabs (Tyson chose tabs).
- Changing which group a task falls in.

## As built
- **Badge colours.** The pills use new role tokens, not `--danger-solid` / `--info-solid`:
  `--state-danger-fill`, `--state-info-fill` and `--state-neutral-fill` (the last two added to
  `_template.css` and every theme), so white text on them reaches 4.5:1. The top bar's Inbox
  badge, an outlined info tint before, is now the same solid blue pill with white text.
- **Storage keys.** Hub sections: `tab:<hub id>:<section>` in `paradigm.hub.folds`; Today:
  `paradigm.today.upNextTab`; the tray: `paradigm.week.trayTab`.
- **Both windows (review fix).** `hub-folds.js` `rememberFold(key, value)` re-reads the store
  and sets the one key, so a tab choice or a fold in one window is no longer lost when the
  other window saves the copy it loaded at startup. Folds use it too.
- **When the tabs show (review fix).** A hub task section shows its tabs while it has rows or
  a tab other than All is chosen. A project's open Tasks emptied with Late Tasks chosen keeps
  the tabs and "Nothing here"; emptied on All, it shows "No open tasks" with no tabs, as before.
- **Folded sections (review fix).** `<` `>` do nothing in a folded section (its tab row is not
  drawn), rather than change a tab that cannot be seen.
- **The chosen tab's look (review fix).** The tab row sits inside the hub and Today listboxes,
  whose cursor-row rules also matched the chosen tab and drew it as a second cursor. The
  chosen-tab rule in `ui.css` (`.task-tabs[role="tablist"] .task-tabs__tab[aria-selected="true"]`)
  now outranks them: no fill, underlined and bold, also while the list has the focus.
- **Focus.** The tabs are `tabIndex -1` (for the mouse); the keyboard uses `<` `>`. In the
  tray, `<` `>` work wherever the focus is on the Week's Plan tab.
