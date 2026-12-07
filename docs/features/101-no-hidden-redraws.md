# 101 No hidden redraws

Status: built (2026-12-06)
Backlog item: No hidden redraws: while a page (Live, Today, the Week...) covers the dashboard, a change redraws only the page shown, and the dashboard is drawn when it shows again, so a save in the note window never stalls Live (11 s on the big sample set; docs/performance.md).
Decided with Tyson: 2026-12-06 (batch 2026-12-06; plan approved, decisions below marked Tyson)
Lanes: frontend
Migration: none
Source: docs/security/app-review-2026-12-06.md and docs/performance.md

## What it does, API and acceptance checks
- In `redraw` (`app.js`), when the main window shows a page (`views.shown`), skip
  `hubPage.show` and set `dashboardStale`. A `PageViews` hook `onDashboardShown` (from
  `setShown(null)`) draws it when stale, before the scroll is placed.
- The first load in `mainFromUrl` sets the page before opening the note, so the dashboard
  isn't drawn hidden under Today.
- The note window is unchanged.
- **Checks:**
  1. On the big set, a save in the note window over a busy person's Live page: the worst
     keystroke to Live is under 150 ms (now 11 s).
  2. Back from Live or Today shows the up-to-date dashboard at its scroll.
  3. A change made while on Today shows when going to the dashboard.
  4. The tests for page history, scroll and Live return pass.

No route, request or response shape changes; errors are the existing JSON `{"error": ...}` with the status named above.

## As built
- As planned: `redraw` skips `hubPage.show` while a page covers the main window's dashboard
  (`dashboardCovered()`: `views.shown`, or `pageComing` during `mainFromUrl`) and sets
  `dashboardStale`; `PageViews`' `onDashboardShown` (from `setShown(null)`) calls
  `NotesApp.dashboardShown`, which draws it if stale. The ctx a draw reads is now
  `drawCtx(id)`, and the hub draw `drawDashboard(ctx, id)`.
- `mainFromUrl` sets `pageComing` before opening the note, so neither the first load nor a Back
  onto a page draws the dashboard hidden; its `finally` draws a stale dashboard and puts held
  scrolls back if no page ended up shown (an error on the way).
- Where a redraw follows at once (Escape leaving a page, `openLeaving` from a page), the hide is
  wrapped in `redrawFollowing`, so the dashboard is drawn once, by that redraw, not twice.
- Added in the fix rounds, not in the plan: **card scrolls held across a page.** A page's
  `data-view` CSS stops a dashboard card's `.hub__rows` scrolling, so the browser set it to 0
  (or clamped a deep one) while covered. `PageViews` gained a second hook,
  `onDashboardCovered`, run once when a page first covers the dashboard and before `data-view`
  is set; it calls `HubPage.holdScrolls()` / `HubPanel.holdScrolls()`, which save each card's
  rows and lane scroll. `dashboardShown` then calls `releaseScrolls()`, which puts them back at
  once and again a frame later. `HubPanel.draw` uses the held scrolls while it has them. A hold
  made while one is held keeps the first; `dashboardShown` doesn't release while another page is
  coming (Back from Today onto Live's step, `gn gt H H`); `reset()` (another note) drops them and
  a generation counter stops a late put-back landing on the next note's cards.
- Also from a fix round, outside the plan: `createAndOpen` (`:child`, `:new`) and `createFiled`
  in `app.js` now call `noteChanged()`, so the other window hears `{type: "changed", what:
  ["notes"]}` (its palette and Notes count were a note short).
- No route, API or migration changes. Tests: `tests/js/test_hidden_redraws.js` (new), and a
  `:child` sends-changed test in `tests/js/test_new_child_screen.js`. The `gn gt H H` scroll fix
  (fix round 3) was checked by unit test; the earlier scroll fix (`gt H`, `gw H`, `gn H` at a
  scroll of 250) in Chrome on sample data.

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
