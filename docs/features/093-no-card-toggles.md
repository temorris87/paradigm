# 093 No card toggles

Status: built (2026-12-04)
Backlog item: No card toggles: card headings (Tasks and the rest) lose their ▾/▸ twisty and no longer fold, by click or z. Sections that started folded (Answered Questions, Past Meetings, a person's Archived) are drawn open, and the folds the browser remembered are dropped.
Decided with Tyson: 2026-12-03
Lanes: frontend
Migration: none

## What it does
- Card headings have no ▾/▸, no `aria-expanded` and no folded state. A heading is still a `j`/`k`
  stop and `{`/`}` still jump between headings. Enter and click on it do nothing, and it has no
  pointer cursor or hover tint. Its +, ··· and other buttons are unchanged (Tyson, 2026-12-03).
- `z` still opens a task row in place, and still snoozes on a person's page. On any other row it
  does nothing (Tyson, 2026-12-03). The key table's help no longer mentions folding.
- Answered Questions, Past Meetings and the person's Archived section (note window) are always drawn
  open. `folded` leaves the section table.
- `hubs/hub-folds.js` stops reading and writing folds. The remembered tab choices (`tab:` keys) in
  the same `paradigm.hub.folds` store are kept, and old `kind:section` entries are ignored or
  pruned on load.
- These stay: Together's "Archived N" reveal line (a row, not a fold), the `hub__twisty--task` on
  task rows, and `hub-groups.js` `foldedByDefault` (the hub list's groups, not cards).

## Data
None: no table or column changes.

## API contract
No route is added or changed.

## Files
- Backend lane: none.
- Frontend lane: `static/js/hubs/hub-panel.js` (`:230-249` twisty, aria and folded early return; `:389`
heading activate; `:418-434, 473-477` `fold()`; `:426-427`), `hub-page.js` (`toggle`, `isFolded`,
`onToggle`), `hub-folds.js` (tabs only), `hub-sections.js` (`folded` flags and doc comment `:72`),
`hub-keys.js` (`:35-39` help), `css/hub.css` (`:161-171, 293, 330`), `css/dashboard.css`
(`:345-349`). Tests: `test_hubs.js` (`:110,123,255-273`), `test_tabbed_cards.js` (`:282-295`),
`test_task_tabs.js` (`:256-268`), `test_people.js` (`:143`), `test_person_backlinks.js` (`:76`),
and the fixtures that pass `onToggle` / `folded`.

## Acceptance checks
1. A project dashboard: no heading shows ▾/▸. Clicking the Tasks heading, or Enter on it, changes
   nothing.
2. `z` on a meeting row of a project dashboard changes nothing. `z` on a task row with subtasks
   still opens it in place.
3. A project with an answered question and a past meeting shows Answered Questions and Past
   Meetings open, with their rows.
4. A browser whose localStorage has `paradigm.hub.folds` = `{"project:tasks":true,"tab:…":…}`:
   Tasks shows open, and the remembered tab still opens.
5. The note window's person sections sheet: Archived is open.
6. `j`/`k` still stop on headings, and `{`/`}` jump between them.

## Not in this feature
- Python code, routes, migrations.

## As built
Built as planned, frontend only; no data, routes or contracts changed, and no fix rounds. Where
it differs from or adds to the plan:
- The `fold` key action is now `expand` (`hub-keys.js`, `hub-panel.js`): `z` opens or closes a
  task row in place and does nothing elsewhere; its hint in a dashboard's key bar reads
  "z expand" where it read "z fold". On a person's page `z` on anything but a task falls to
  `expand`, so it also does nothing on a heading.
- `hub-folds.js` exports `loadTabChoices()` (the store's `tab:` entries alone) and
  `rememberTab(key, value)` in place of `loadFolds`, `saveFolds`, `rememberFold`, `foldKey` and
  `isFolded`. An old fold is pruned from `paradigm.hub.folds` at the next tab choice, not at load.
  `HubPage` keeps `tabChoices` (was `folds`) and has no `toggle` or `onToggle`.
- `.hub__twisty` keeps its faint colour only as `.hub__twisty--task` (a task row's ▸); the
  heading's pointer cursor and hover tint and the dashboard's folded-card rule are gone.
- `folded: false` on Backlinks went with the three `folded: true` flags.
