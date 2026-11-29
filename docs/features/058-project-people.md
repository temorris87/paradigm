# 058 Project page: no people row at the top

Status: built (2026-11-28)
Backlog item: "Projects don't need a people list at the top of the page, since there is a related list in the right column. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma: Project `64:1117` / `64:1553` (Round 5 row). Figma wins.

## What it does
- **Facts row:** the project dashboard's facts row loses PEOPLE (the avatars, "+N" and "+ Add"; `static/js/hubs/dash-head.js`). It keeps DUE, NEXT MILESTONE, AREA and TIME CODE.
- **People section:** the section in the right column (`projectPeople`) stays as it is, with its role, waiting/owed text and + Person (`a` on the section). It is now the only place people are added to a project from the page.
- **Area dashboards:** they share `dash-head.js` and keep their own facts as they are.
- **Head keys:** any key or Tab stop that went to the facts row's + Add goes (check `hub-keys.js` and `dash-head.js` focus handling).

## Data
None.

## API contract
None.

## Files
- Frontend lane: `static/js/hubs/dash-head.js`, CSS for the facts row if a gap is left (`css/dashboard.css`), and tests (`tests/js/`: the project head without People, the area head unchanged).
- `integrate: false`.

## Acceptance checks
1. On sample data, a project with three people shows no People in its facts row, and the facts are DUE, NEXT MILESTONE, AREA, TIME CODE.
2. Its People section in the right column lists the three. `a` on it (or + Person) adds a fourth, who appears there.
3. An area dashboard looks as before.

## Not in this feature
Changing the People section.

## As built
- `dash-head.js`: the PEOPLE fact and its avatars / "+N" / "+ Add" are gone, with `MAX_AVATARS`
  and the `peopleOn` and `initials` imports. The facts row is DUE, NEXT MILESTONE, AREA, TIME CODE.
- The CSS was in `static/css/dash-head.css`, not `dashboard.css`: `.dash-facts__people`,
  `.dash-facts__avatar` and `.dash-facts__more` are removed; `.hub__avatar` (the sections'
  people rows) stays. The row closed up on its own, so no gap fix was needed.
- Head keys: nothing in `hub-keys.js` pointed at + Add; the facts row's buttons are just one
  fewer Tab stop.
- Tests: `tests/js/test_history.js` checks the project head without People (no avatars, the
  buttons run due, area, code) and a new test that an area head is unchanged (no facts row).
- No backend, API or migration changes; no fix rounds.
