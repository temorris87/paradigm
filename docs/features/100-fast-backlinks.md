# 100 Fast backlinks

Status: built (2026-12-06)
Backlog item: Fast backlinks: resolve wiki links through a title index and a reverse link index kept with the link index, so a person's dashboard (and its Backlinks card) no longer resolves every link in every note on each draw; open a dashboard with one redraw, not two. Today a busy person's dashboard takes 45 s on the big sample set (budget 500 ms; docs/performance.md).
Decided with Tyson: 2026-12-06 (batch 2026-12-06; plan approved, decisions below marked Tyson)
Lanes: frontend
Migration: none
Source: docs/security/app-review-2026-12-06.md and docs/performance.md

## What it does, API and acceptance checks
- **A title index per tree:** a WeakMap on `NoteTree` (trees never change after they're
  built) maps `titleKey` to notes, with live notes kept apart from archived ones, and each
  parent to its children's keys.
  - `nearest`, `pick`, `pickShared` and the whole-tree fallback (`resolve.js:59`) become
    lookups.
  - The rules stay exactly as they are: exact case first, a plain note over records, live over
    archived, and a title shared anywhere reaches nothing.
- **Resolved and reverse indexes** (beside `Links` in `link-index.js`): resolved maps each
  source to `[{text, targetId}]`, and reverse maps each target to its sources.
  - A new tree or a new `Links` rebuilds both in full, lazily: "nearest wins" means a rename
    anywhere can retarget links far away.
  - `Links.set` (a save or catch-up) patches just that source and bumps a version.
  - `linksInto` reads the reverse index for the owner's subtree, and the result is memoised
    per (tree, version, owner). That covers `app.js:744`, `hub-sections.js:686/722/735` and
    the folder page's per-row call (`folder-page.js:105/129`).
- **One redraw on open:** `switchTo` skips its redraw when `openLeaving` will redraw anyway.
  `LinkTexts.onLoad` batches its redraws to one per frame.
- **Checks:**
  1. On the big sample set (`tools/perf_data.py`), a busy person's dashboard opens in under
     500 ms (now 45 s), measured with `tools/perf_run.py --only person`.
  2. Every existing resolve and backlink test passes unchanged.
  3. A rename that retargets a link elsewhere updates Backlinks.
  4. A save adding a link shows up without a reload.

No route, request or response shape changes; errors are the existing JSON `{"error": ...}` with the status named above.

## As built
- Frontend only; no route, response or migration changed. No fix rounds.
- The title index is its own module, `static/js/notes/title-index.js`
  (`titleIndex(tree).under(parentId, title)` and `.anywhere(title)` -> `{ live, archived }`),
  kept in a WeakMap per tree. `resolve.js` uses it in place of `NoteTree.pick` and the
  whole-tree scan; its own `pick` keeps exact case first.
- The resolved and reverse indexes live in `static/js/notes/links.js`, not `link-index.js`:
  `Links` gains `version`, a set of changed sources and `resolvedIn(tree)`, which builds a
  `ResolvedLinks` for a new tree (or a new `Links`) and otherwise patches only the sources
  `set` since. `linksInto` reads it, memoised per owner until the version changes; ties keep
  the index's order. A new export, `resolvedLinks(tree, links, id)` -> `[{ text, targetId }]`,
  replaces `hub-sections.js`'s own `resolveLink` per link text in `linkTargets`.
- Not in the plan: `personForMention` (`mentions.js`) keeps who each @name reaches per tree
  (WeakMap), since a person's Backlinks ask it for every mention on each draw.
- One redraw: `switchTo` takes `redraw` (default true); `openLeaving` passes `false` when it
  leaves a page and redraws itself. `LinkTexts`' `onLoad` is wrapped in the new
  `oncePerFrame(fn)` from `link-texts.js` (requestAnimationFrame).
- Tests: `tests/js/test_fast_backlinks.js`. Check 1 measured in the browser check: the busy
  person's dashboard at 109 ms median on the big sample set (`tools/perf_run.py --only
  person`), was 45 s. `docs/performance.md` keeps its dated 2026-12-06 run as recorded.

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
