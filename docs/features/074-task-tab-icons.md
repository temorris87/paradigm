# 074 Task tabs as icons with numbers, no All

Status: built (2026-11-29)
Backlog item: "Task planner widgets: Late Tasks, Follow Up, Due This Week, Later and No Due Date use icons with numbers. Remove All as an option from every task filter: it overloads the UI. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: frontend
Migration: none
Figma (Batch 2026-11-29 row, Figma wins): Tasks card `96:3340`, note `96:3405`. Where the Fit
frames still show an All tab, this item wins (it is newer).

## What it does
The task tabs (`static/js/tasks/task-tabs.js`, groups in `task-groups.js`) are on the project,
area and phase dashboards, the note-window Tasks sheet, Today's Up Next and the Week tray. In all
of them:

- **All goes.** The tabs are Late Tasks, Follow Up, Due This Week, Later, No Due Date, in that
  order.
- **Each tab is an icon with its count badge** instead of a text label (Figma `96:3340`):
  - Late Tasks: alert circle; Follow Up: reply arrow; Due This Week: calendar; Later: clock;
    No Due Date: calendar with a dash.
  - The badge keeps today's tones (Late danger, Follow Up info, the rest neutral).
  - An empty group (0) shows its icon faint and no badge; it can still be chosen.
  - The chosen tab keeps today's chosen style; its icon is in the strong text colour.
  - A tooltip (the `title` attribute and `aria-label`) names the group and count: "Follow Up · 1".
    The tab row keeps `role="tablist"`, each tab `role="tab"` with `aria-selected`.
- **Opening tab:** a remembered choice still wins (hub `chosenTab`, `paradigm.today.upNextTab`,
  `paradigm.week.trayTab`). With no remembered choice, or a stored `"all"` from before, the card
  opens on the first group with tasks in the order above; if all are empty, Late Tasks.
- A chosen tab that empties stays chosen (as today).
- `<` and `>` step through the tabs and wrap from No Due Date back to Late Tasks.
- A group's tab shows its rows alone with no subheading (as today). The Done rows that All showed
  on hub pages stay reachable through the History link as today.
- **Today's Up Next** gets a sixth tab, **Questions** (a "?" in a circle icon, info badge), after
  No Due Date, holding the open questions that All used to show there (Tyson, 2026-11-29). It
  joins the `<` `>` cycle on Today only.
- The key tables' help text no longer mentions All.

## Icons
A new `static/js/ui/icons.js` exports named inline SVG strings (24 viewBox, `fill="none"`,
`stroke="currentColor"`, stroke-width 2, round caps and joins — the top bar's icon style), and a
small `icon(name, {size})` helper that returns an element. No outside files or fonts. The next
batch's Decisions and questions tabs will reuse it. Icon paths:
- late: `<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>`
- follow: `<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>`
- week: `<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>`
- later: `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`
- undated: the week icon plus `<line x1="9" y1="15" x2="15" y2="15"/>`
- question: `<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>`

## Data
None.

## API contract
None (grouping is client-side; `/api/tasks` is unchanged).

## Files
- Frontend lane: `static/js/ui/icons.js` (new), `static/js/tasks/task-groups.js` (`TASK_TABS`
  without all, `tabCounts`, `filterGroup`, `stepTab`, a `defaultTab(counts)` helper),
  `static/js/tasks/task-tabs.js` (icon + badge, tooltip, faint empty), `static/js/hubs/hub-page.js`
  and `static/js/hubs/hub-folds.js` (stored "all" → default tab), `static/js/hubs/hub-panel.js` if
  it special-cases All, `static/js/today/today-page.js` (+ Questions tab), the Today model if
  questions live there, `static/js/calendar/task-sidebar.js` and `static/js/week/tray-model.js`,
  help text in `hubs/hub-keys.js`, `calendar/calendar-keys.js`, `today/today-keys.js`,
  `static/css/ui.css` / `static/css/hub.css`, tests (`tests/js/test_task_groups.js` or the existing
  tab tests, `tests/js/test_icons.js` new and imported in `tests/js/index.html`).

## Acceptance checks
1. On a project dashboard with late and follow-up tasks, the Tasks card's tab row shows five icon
   tabs and no All; Late Tasks is chosen and shows its count in a danger badge.
2. Hovering the Follow Up tab shows "Follow Up · 1"; screen-reader name is the same.
3. A group with no tasks shows a faint icon and no badge.
4. `>` from No Due Date goes to Late Tasks; `<` from Late Tasks goes to No Due Date.
5. Choose Due This Week, reload: it is still chosen.
6. With a stored `"all"` from before (set the localStorage/fold key by hand), the card opens on the
   first group with tasks.
7. Today's Up Next shows the five tabs plus Questions; Questions lists the open questions.
8. The Week tray's tabs are icons too, with no All, and dragging from the tray still works.
9. The `?` all-keys dialog and key hints never mention All.

## Not in this feature
- Decisions and questions tabs on the project page (next batch; reuses `icons.js`).
- Fitting cards to the window (077).

## As built
- As planned, frontend only; no fix rounds. `/api/tasks` unchanged, no migration.
- `task-groups.js`: `TASK_TABS` is the five groups with an `icon` key each; a `QUESTIONS_TAB`
  for Today; `isTab(key, tabs?)`, `defaultTab(counts, tabs?)` and `openingTab(stored, counts,
  tabs?)` (stored when it is a tab, else the default); `stepTab(key, step, tabs?)` takes the tab
  list, so Today steps through its six. An unknown key steps onto the first tab (`>`) or the
  last (`<`).
- `taskTabs()` takes a `tabs` list (Today passes `UP_NEXT_TABS`, the five plus Questions);
  `tabName` is now "Follow Up · 1" (it was "Follow Up, 1") for both `title` and `aria-label`.
  Questions' badge is info (blue). The icon is hidden from screen readers; the tab names itself.
- `icons.js`: `ICONS` holds whole `<svg>` strings; `icon(name, { size = 16 })` returns an
  `<svg class="icon icon--NAME">` element, or null for an unknown name.
- The hub folds' `chosenTab` and the tray's and Today's stored tab now return null (not "all")
  when nothing valid is stored; the opening tab is worked out at each draw from the counts.
- The group subheadings Up Next and the Week tray drew under All are gone with it, and their
  CSS (`today.css`, `week.css`). A tab that is empty while other tabs have tasks shows "Nothing
  here"; with no task at all the lists keep their own empty lines ("No open tasks", "Nothing
  urgent: …", "Nothing to plan: …").
- Up Next's tabs follow the shared order (Late Tasks first), not Up Next's old subheading order
  (Follow Up first).
