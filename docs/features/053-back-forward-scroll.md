# 053 Back and forward keep each page's own scroll

Status: built (2026-11-28)
Backlog item: "Back and forward: two very quick `H H` or `L L` presses can store the wrong scroll for the page in between, so a later Back to it opens at another page's scroll."
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

## What it does
`H`, `L` and the browser's Back and Forward, however fast they are pressed, never store a scroll for a page other than the one it was read from. A later Back to the page in between opens where that page was left.

**Cause:** a second `H` waits in `page-history.js` and runs in `landed()`. `NotesApp.onPopState` (`notes/app.js`) calls `landed()` in the same tick, straight after `placeScroll({landing: true})`. The waiting `go(-1)` then calls `keepScroll()`, which reads the live `scrollTop` for the in-between page B. That reading can be wrong in three ways:
- clamped, because the content is still short and the re-apply in a `requestAnimationFrame` has not run yet;
- taken before B's data has drawn;
- left over from the browser's own scroll restoration.

It is written into B's entry with `scrolls.leave` and `replaceState`.

**Fix:**
1. **Store the intended scroll, not the live one.** While a step has just landed and its intended scroll has not been applied and settled, `keepScroll` stores the value the landing meant to apply (the `scrollToPlace` target). It does not read `scrollTop`. Once the page is settled (after the rAF re-apply), it reads the live value as now.
2. **Run waiting presses after the frame.** A queued `H` or `L` waiting in `whenSettled` runs after the landing's `requestAnimationFrame`, not in the same tick.
3. **Manual restoration.** `history.scrollRestoration = "manual"` is set at boot, so the browser never moves the scroller itself.
4. **`popped()`.** It stores the page it leaves with the same rule as 1, so it never reads a scroller the browser already moved.

Everything else in 047 (forward goes to the top, Back restores, Live keeps its own scroll) is unchanged.

## Data
None.

## API contract
None.

## Files
- Frontend lane: `static/js/layout/page-history.js`, `static/js/layout/scroll-memory.js`, `static/js/notes/app.js` (`onPopState`, `placeScroll`), `static/js/boot.js` or `main.js` (`scrollRestoration`).
- Tests (`tests/js/`) with a fake scroller and fake history:
  - a page whose content arrives late keeps its own stored value through `H H` then `L`;
  - `L L` does the same;
  - a slow `H` still stores the live scroll.
- `integrate: false`.

## Acceptance checks
1. On sample data with three long pages:
   - Open dashboard A and scroll it to 600 px.
   - Open B (another dashboard) and scroll it to 300 px.
   - Open C.
   - Press `H H` quickly: A shows at about 600.
   - Press `L` (slowly): B opens at the top (forward rule).
   - Press `H`: A is still at about 600.
2. Repeat 1, then press `L L` quickly to C, then `H` slowly: B shows at about 300, not at A's or C's scroll.
3. Mouse Back/Forward buttons pressed fast give the same results.

## Not in this feature
Scroll kept across reloads; the note window.

## As built
- Fixes 1 to 4 are built as planned: `keepScroll` stores the landing's intended scroll until
  the page settles; `NotesApp.onPopState` awaits a frame (`afterFrame`) after `placeScroll`
  before `history.landed()`; `main.js` sets `history.scrollRestoration = "manual"`; `popped()`
  uses the same rule. `ScrollMemory` documents its `left` and `pending` fields.
- Added: `onPopState` counts popstates (`this.pops`) and only the latest one places its scroll
  and lands, so an earlier Back still drawing does not place the entry shown now.
- Changed from the plan (fix round 1, browser check 3): the browser's second Back or Forward is
  never queued in `waiting`, so fix 2 does not cover it; a fast double Forward saved 0 for the
  page in between. `landed()` now notes, when nothing waits, the scroll the page had before it
  settled and when it landed (`passed = { top, at }`, a `now` option, default `Date.now`).
  `quickPass()` returns that scroll when the page is left within `QUICK_MS` (500 ms, about a
  double click) of landing and the scroller has not moved since; `popped()` and `go()` (through
  `keepScroll(passed)`) use it first, so fast keys and fast buttons give the same result.
  `unsettle()` and `keepScroll()` clear it, so a push, a "#" link or a page scrolled after
  landing still stores the live scroll. The spec did not define "fast" for the buttons; the
  time limit is the builder's choice.
- 047's contract is unchanged.
