# 047 Pages open at the top

Status: built (2026-11-28)
Backlog item: "When loading a page, default to ensuring the top of the page is loaded. Sometimes pages are randomly loading halfway down and in other various locations."
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

## What it does
**A page you go to opens scrolled to the top.** That covers a link, a sidebar or top-bar button, the palette, a key such as `gt`, Enter on a row and Forward (`L`, the browser's Forward). It holds even when the page was opened before (Tyson, 2026-11-28).

**Back returns to where you were.** Going back (`H`, the browser's Back) returns to the scroll position you left that page at (Tyson, 2026-11-28).

**A redraw of the page shown** (data changed, the other window saved, a fold) keeps its scroll, as now.

Causes found, and the fix for each:
1. **The main window's one scroller, `main.app__note`, is never reset** when the view changes (`notes/page-views.js` `show()` / `setShown()`, and the dashboard's own drawing).
   - **Fix:** a page change sets `scrollTop` to 0 after the new page's first draw.
   - **Fix:** page history (`layout/page-history.js`) stores the scroller's `scrollTop` in the entry it leaves (`history.replaceState` with the step's data). On Back, it restores that value after the page's first draw.
   - Forward never restores.
2. **First draws scroll to the selected row.** `markActive()` calls `scrollIntoView` on every draw, and `focus()` is called without `preventScroll`. This happens on dashboards (`hubs/hub-panel.js`), Today (`today/today-page.js`), list pages (`pages/list-page.js`) and the task page (`tasks/task-page.js`).
   - **Fix:** they scroll the cursor into view only when the cursor moves by a key or a click, never on a page's first draw or a redraw.
   - **Fix:** every `focus()` in a page's first draw passes `{ preventScroll: true }`. The sites are `today-page.js`, `list-page.js`, `task-page.js`, `history-page.js`, `resources/folder-page.js`, `settings/settings-page.js`, `plan/plan-page.js`, `plan/template-page.js`, `week/week-page.js`, `calendar/calendar-page.js` and `timesheet/time-page.js`.

**Inner scrollers are left alone.** The Week grid still scrolls its own box to the working hours, Settings' cards scroll their own box, and Live still keeps the caret in view: those move their own boxes, not the page.

**Live keeps its own scroll** (Tyson, 2026-11-28, after the browser check). Opening Live (`gn`, `:live`, Back or Forward to it) never resets the page to the top and never restores a stored value: Live scrolls to the caret on its first draw, as before this feature. Every other page opens at the top.

## Data
None.

## API contract
None.

## Files
- Frontend lane:
  - `static/js/notes/page-views.js`, `static/js/layout/page-history.js`, `static/js/main.js` (wiring)
  - the sites above
  - a small pure helper, if useful: `static/js/layout/scroll-memory.js` (what scroll to apply for a step: top, or the stored value on Back)
  - tests: page history storing and restoring the value; first draws not scrolling; and a move still scrolling the cursor into view
- No backend lane, `integrate: false`.

## Acceptance checks
1. On sample data at 1000 px tall, scroll a long project dashboard to its foot, then open another project from the sidebar: it opens at the top.
2. Open a dashboard whose Tasks sit below a tall plan strip and text: it opens at the top, not at the first task. `j` then moves the cursor and brings it into view.
3. Scroll Today halfway, open a task with Enter, then press `H`: Today is back at the same scroll (within a few px). Press `L`: the task page opens at the top.
4. Re-open a page already visited by a link (not Back): it opens at the top.
5. While a dashboard is scrolled, a save from the note window redraws it without moving the scroll.
6. Today, People, Meetings, Trash, History, the task page, Settings, the Week tabs and the Plan page each open at the top, from a scrolled page before.
7. The Week grid still opens at the working hours, and Live still follows the caret.

8. With the note window's caret on the last line of a long note, `gt` then `gn` in the main window: Live opens with the caret in view, not at the top. The same holds after `H` back to Live.

## Not in this feature
Restoring scroll positions across reloads; the note window.

## As built
- The scroll is placed by `NotesApp.placeScroll` in `static/js/notes/app.js` after every draw,
  not in `page-views.js` or `main.js`: a draw whose page key (history step and address) is new
  scrolls where `ScrollMemory` says (the top, or on Back the stored value); a redraw of the same
  key leaves it. On Back or Forward it waits for the entry's last draw (`onPopState`, `landing`),
  so the dashboard drawn on the way does not clamp the restored value; content that grows a
  moment later gets the value set again on the next frame.
- `static/js/layout/scroll-memory.js` was built (`ScrollMemory`, `storedScroll`,
  `OWN_SCROLL_VIEWS` = Live). `page-history.js` keeps each left step's scroll in memory and in the
  entry's state (`{ scroll }`), exposes `arrival` ("back", "on", "hash" or null), and
  `holdScroll()` / `releaseScroll()`: opening a note from a page reads the scroll before the page
  is hidden, because the dashboard left under it would cut the scroll down. A same-page `#` link
  is left to the browser (no scroll set).
- Pages with a scroller of their own: `page-views.js` now calls `enter({ back, step })`.
  `ListPage` keeps its list's scroll per history step and, gone to, opens with the list and the
  cursor at the top; on Back it returns to the list's scroll (or the cursor's row in view if not
  known). A filter change still brings the first row into view. `TimePage.show()` sets its own
  box to the top.
- Also changed beyond the listed sites: `gantt/gantt-view.js` (the Plan chart) reveals its row
  only on a key or a click. `hub-panel.js`'s `focusNote` places the cursor without scrolling.
  Settings, `plan-page.js`, `week-page.js` and `calendar-page.js` needed no change (they already
  focused with `preventScroll`, or through the Gantt view).
- Tests: `tests/js/test_page_scroll.js` (scroll memory, page history storing and restoring,
  first draws not scrolling, moves still scrolling), helper `tests/js/reveals.js`, and additions
  to `test_today.js`, `test_task_page.js`, `test_live_page.js`.
- Browser check (fix round 1): no app problems. A note for later runs: `browser_drive.py click`
  calls `scrollIntoView` first, and the top bar sits inside `main.app__note`, so clicking Today
  or Week through the driver scrolls the page to 0 before the app stores it, making `H` look as
  if it lost the scroll. Reached by follow hints (`f` then `sa` / `da`) or `gt`, `H` came back at
  the same scroll (1200).
