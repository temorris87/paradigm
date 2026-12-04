# 091 Tab stays in the cards

Status: built (2026-12-04)
Backlog item: Tab stays in the cards: Tab and Shift+Tab on a dashboard cycle through its cards and never leave focus on the page body.
Decided with Tyson: 2026-12-03
Lanes: frontend
Migration: none

## What it does
On every dashboard (project, area, person and the Templates area's), Tab moves
the cursor to the next card and Shift+Tab to the one before. Past the last card it wraps to the
first, and the other way too. The key is always taken, so focus never leaves for the page body,
the browser bar or the top bar (Tyson, 2026-12-03). A tabbed card is one stop. The cursor lands on
the card's first row, or on its heading when the card is empty, as the person page does today.
Today and the other list pages are unchanged.
- `hubs/hub-keys.js:29-30`: drop `page: "person"` from Tab / Shift+Tab, and update the help and
  hint words.
- `hubs/hub-panel.js:95` and `columnTarget` (`:497-505`): wrap instead of returning -1, and always
  `preventDefault`.
- Layouts that get one stop per lane today get one stop per card on every dashboard
  (`hub-panel.js:112,165`, `stops`).
- The note window's section sheet is not a dashboard, so it's unchanged.

## Data
None: no table or column changes.

## API contract
No route is added or changed.

## Files
- Backend lane: none.
- Frontend lane: `static/js/hubs/hub-keys.js`, `hub-panel.js`, `hub-sections.js` (the stops per layout),
`layout/view-keys.js` (hint words), `tests/js/test_hubs.js` (`:103-107` asserts no Tab off the
person page; flip it), `test_person_backlinks.js` (a wrap case), `test_key_hints.js` if hints change.

## Acceptance checks
1. A project dashboard: Tab steps through each card in order, then from the last card back to the
   first. `document.activeElement` is never the body.
2. Shift+Tab from the first card goes to the last.
3. Area, person and Templates dashboards do the same.
4. A dashboard with an empty card: Tab stops on that card's heading.
5. After a redraw (another window changes a task), the next Tab still moves within the cards.
6. On Today and on the People page, Tab is unchanged.

## Not in this feature
- Python code, routes, migrations.

## As built
- **One stop per card comes from the panel, not the layouts.** `HubPanel.draw` marks any
  object layout as a dashboard (`this.dashboard`), and then every section it draws, and every
  "Nothing yet:" line, is its own Tab stop; `hub-sections.js` only gained comments (its
  `stops: "sections"` on the person layout now only keeps each section's own empty line).
  A section a row unfolds (Archived inside Together) still shares that row's stop.
- **`columnTarget`** wraps over the stops that have options (sorted, de-duplicated), so a card
  with no options is skipped rather than ending the cycle; it returns -1 only with no options.
- **Off a dashboard** (the note window's sections, an array layout) `hubAction` still returns
  `nextColumn` / `previousColumn` for Tab, but the panel does not take the key, so the browser
  moves the focus on as before. Ctrl+Tab is never taken.
- **Hint words:** `layout/view-keys.js` was not changed. The Tab rows in `hub-keys.js` have no
  `hint`, so the key-hint bar is unchanged (only the person page's bar says "Tab next card");
  `?` lists Tab and Shift-Tab on every dashboard with the new help words.
- **Tests:** `tests/js/test_column_target.js` gained three cases (a project's cards in order and
  round, an empty card's heading, Shift+Tab from the first; area, person and the Templates
  area's single card, after a redraw; the note window's sections leave Tab to the browser).
  `test_hubs.js`, `test_key_hints.js`, `test_people.js` and `test_person_backlinks.js` were
  flipped from "Tab leaves" to "Tab wraps".
- No route, field or migration changed.
