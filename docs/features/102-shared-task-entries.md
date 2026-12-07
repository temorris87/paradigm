# 102 Shared task entries

Status: built (2026-12-06)
Backlog item: Shared task entries: build the task entries once per draw and group tasks and records by note once, so a big project's dashboard (History counts, People card) and Today's Projects card stop rebuilding all tasks per meeting, person and project (528 ms on the big sample set, budget 500 ms; docs/performance.md).
Decided with Tyson: 2026-12-06 (batch 2026-12-06; plan approved, decisions below marked Tyson)
Lanes: frontend
Migration: none
Source: docs/security/app-review-2026-12-06.md and docs/performance.md

## What it does, API and acceptance checks
- **Model memos:** keyed on (tasks object, tree), since both are rebuilt on each refresh and
  never changed.
  - `taskEntries` keeps its result in a WeakMap.
  - `allOfKind` keeps one per (records, tree).
  - New groupings are built once: tasks by note, and records by meeting and by hub.
- `capturedText`, `recordsOn`, `waitingOn`, `owedTo`, `openCount` and `projectRows` use them.
  `historyCounts` is memoised per (tasks, records, tree, owner), so the 4 History footers
  share one pass. Call sites don't change.
- Tests freeze the shared arrays, so a caller that edits them fails.
- **Checks:**
  1. A big project's dashboard is under 500 ms (now 528 ms), and Today's first load is faster
     (now 1.0 s).
  2. All task, history, people and Today tests pass unchanged.

No route, request or response shape changes; errors are the existing JSON `{"error": ...}` with the status named above.

## Batch decisions (Tyson, 2026-12-06)
- **098:** Open refuses a fixed list of programs and scripts:
  `.exe .com .bat .cmd .ps1 .vbs .vbe .js .jse .wsf .wsh .hta .msi .msp .scr .pif .cpl .lnk .url
  .reg .jar .app .command .sh`. Everything else opens as now.
- **098:** folders already linked from outside OneDrive keep working, still under the programs
  rule. Only new links must be inside OneDrive.
- **097:** `data:` images are not drawn. Only `http(s)` and `/api/image?id=N` are.

## Overlaps with the other features in this batch
- **097 and 098:** both change `paradigm/files/folders.py` (`clean_folder`, `clean_file`),
  `paradigm/api/files.py` (browse) and `tests/python/test_file_pick.py`. 097 adds the UNC
  refusal and 098 adds the OneDrive-root rule, as separate checks in order: UNC first.
- **100 and 101:** both change `static/js/notes/app.js`. 100 changes `switchTo`/`openLeaving`
  (one redraw) and `app.js:744`. 101 changes the `hubPage.show` line in `redraw`, plus
  `mainFromUrl`. They also share `tests/js/test_person_backlinks.js`.
- **100 and 102:** both change `static/js/hubs/hub-sections.js`, in different functions
  (backlinks against people, history and facts).
- **101 and 102:** share tests only (`test_history.js`, `test_people.js`, `test_landing.js`,
  `test_task_page.js`).
- No key, route or migration clashes. No item depends on another.

## Not in this feature
Anything listed under another feature of this batch.

## As built
- Frontend only, as planned: no route, response shape, column or migration; call sites are
  unchanged. `static/js/hubs/hub-sections.js` and `static/js/today/today-model.js` were not
  touched (so no clash with 100 there): they get the speed through the models they call.
- **New module `static/js/notes/memo.js`** (pure): `memoised(cache, keys, build)` keeps a
  result per list of keys, object keys (tree, tasks, records) held weakly and primitive ones
  (an id, a kind, a minute) under them; a missing list (no tasks yet) is a key too.
  `frozenList` freezes a shared list and its entries; `groupedBy` makes a `Map` of frozen
  groups in the list's order.
- **`tasks-model.js`:** `taskEntries` memoised per (tree, tasks) and frozen. Two new exports:
  `entriesByNote(tree, tasks)` and `tasksByNote(tasks)` (every task, notes not in the tree
  too). `openCount` counts top-level open entries from `entriesByNote` over the owner's notes,
  without `tasksOn`. `waitingOn` reads a memo of the open delegated entries, all and by
  delegate.
- **`one-on-one.js`:** `owedTo` reads a memo of open owed entries grouped by
  `for_person_id`, and returns a copy.
- **`records-model.js`:** `allOfKind` memoised per (tree, records, kind) and frozen, so a
  caller must copy it before sorting. `recordsOn` takes a meeting's and a top-level hub's
  entries from groupings by meeting and by hub; a person's and a nested note's still filter
  `allOfKind`. It always returns a fresh list.
- **`history-model.js`:** `capturedText` counts a meeting's tasks from `tasksByNote`.
  `historyCounts` is memoised per (tree, tasks, records, meetings, project id, minute), not
  (tasks, records, tree, owner) as planned: the meetings list is an input too, and the minute
  is in the key because a meeting that ends moves into History. The counts are frozen.
- Tests: `tests/js/test_shared_entries.js` (new, imported in `tests/js/index.html`). The
  existing task, history, people and Today tests pass unchanged.
- Timing not re-measured in `docs/performance.md`. The browser check found no problems; fix
  round 1 changed no code. Its perf run still missed only "Dashboard: a busy person"
  (47,080 ms), the `linksInto` / `resolveLink` cost that 100 and 101 cover.
