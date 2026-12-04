# 092 Together archived rows

Status: built (2026-12-04)
Backlog item: Together archived rows: archived rows in a person's Together keep their row buttons when unfolded.
Decided with Tyson: 2026-12-03
Lanes: frontend
Migration: none

## What it does
When "Archived N" in a person's Together card is unfolded, its archived rows
keep the buttons they have elsewhere. A hub row has Role… and Remove; a meeting row has none; an
archived question has none. They stay muted. The `r` and `x` keys work on them as on live rows.
Nothing on the server refuses archived notes (`people-commands.js:53,73`, `people_repo.py`).

Fix: At `hubs/hub-sections.js:1003`, change `{ ...row, muted: true, actions: [] }` to
`{ ...row, muted: true }`, and update the comment at `:1002`.

## Data
None: no table or column changes.

## API contract
No route is added or changed.

## Files
- Backend lane: none.
- Frontend lane: `static/js/hubs/hub-sections.js`, `tests/js/test_person_backlinks.js` (`:287-300` adds
an `actions` assertion).

## Acceptance checks
1. A person linked to an archived project: unfold Archived in Together. The project's row shows
   Role… and Remove, and is muted.
2. Remove on it unlinks the person, and the row leaves the list.
3. Role… changes the role, and the row shows the new role.
4. `r` / `x` with the cursor on the archived row do the same.
5. Folding Archived again hides the rows. The live rows' buttons are unchanged.

## Not in this feature
- Python code, routes, migrations.

## As built
- The fix is as planned: `togetherRows` in `hub-sections.js` no longer clears the unfolded
  archived rows' `actions`, so they keep Role… and Remove (r / x) and stay muted.
- Added in the fix round (found by the browser check): after `x` or Remove on an unfolded
  archived hub row, the cursor landed on Last Together instead of the next archived row. Last
  Together and an archived meeting under Archived open the same note, so their cursor ids in
  `hub-panel.js` `option()` were the same and the redraw found Last Together first. Rows now take
  an optional `idKey`, which `option()` appends to the cursor id; `togetherRows` sets
  `idKey: "last"` on Last Together only, so every other cursor id is unchanged. The field is
  listed in `hub-sections.js`'s header comment on row fields.
- Files: `static/js/hubs/hub-sections.js`, `static/js/hubs/hub-panel.js` (not in the plan),
  `tests/js/test_person_backlinks.js` (the `actions` assertion, and a test that the cursor
  goes to the archived meeting "Acme Sync" after the hub row is removed).
- No backend, API or migration changes.
