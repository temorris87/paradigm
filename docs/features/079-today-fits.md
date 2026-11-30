# 079 Today fits: its parts as cards that fill their columns

Status: built (2026-11-29)
Backlog item: "Today fits the window: Up Next and the day's timeline each scroll inside their own column, and the Projects and Inbox column the same, so the page itself never scrolls. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: frontend
Migration: none
Figma (Fit row, Figma wins): Today `92:3498` (and the earlier Today `64:1813`, which draws the
same cards). The frame's "All" tab and Up Next's group subheadings are stale: All went in 074
(Tyson, 2026-11-29).

## What it does
The fit itself was built by 077: at 1536×730 Today never scrolls the page, each column fills the
height, and the day, Up Next's rows, Projects and the Inbox scroll inside. Compared with
`92:3498` at 1536×730 (Tyson, 2026-11-29: build only the differences), what is left is how the
columns are drawn: in the frame every part of Today is a card that fills its column, while today
the parts sit flat on the page (only the Now card has a box), so Up Next and Projects end where
their rows end and the Inbox sits right under Projects. This feature builds those differences
and nothing else (default, approved by Tyson, 2026-11-29):

- **Every part is a card**, in the dashboards' card look (`--surface-raised`, the default border,
  the card radius and padding that `.hub__lane > .hub__section` uses on a project's dashboard):
  - left column: the Now card (as now, the empty "Nothing planned" one keeps its dashed look),
    then **the day's timeline in a card** that runs to the foot of the column. The Import panel
    still sits centred over it, greying it, as now.
  - middle column: **Up Next is one card** that runs from the top of the column to its foot
    whatever its number of rows; its heading and tabs stay put at the card's top and its rows
    scroll inside under them.
  - right column: **Projects is a card that takes the column's height** left by the others
    (its rows scrolling inside); **On Call This Week** (when shown) and the **Inbox** are cards
    of their own height, the Inbox at the foot of the column, capped (`--today-cap`) and
    scrolling inside past that. Order top to bottom: Projects, On Call This Week, Inbox (Figma:
    the Inbox at the foot).
- **Plan the Week ↗** at the right of Up Next's heading (both Today frames): a quiet link button
  that opens the Week page, as `g w` does; mouse only (`tabIndex -1`), like the Now card's
  buttons. No new key.
- Nothing else changes: the rows, the chips and their words, the tabs (074's icons), the Import
  panel, the keys (`j k gg G { }`, `h l`, Space, `s`, `d`, `z`, `i`, `o` / Enter), the scroll kept
  across redraws, and the 1100 px stacking.
- **Under 1100 px** (one column): the parts stack in the existing order (Now, Up Next, the day,
  Projects, Inbox; On Call with Projects), each a card of its own height, rows capped at 20rem
  and scrolling inside; the page scrolls.
- If a check finds no layout difference left in a case (for example Today with nothing on it),
  that case only proves the fit: the page has no vertical overflow at 1536×730.

## Data
None. Trash, restore, archive and purge are unchanged: a trashed task or inbox note leaves Up
Next or the Inbox at the next draw, as now.

## API contract
None: no route changes. `integrate` is false.

## Files
- Frontend lane:
  - `static/css/today.css`: the card look on `.today-day` (inside `.today-daycell`),
    `.today-next`, `.today-projects`, `.today-oncall` and `.today-inbox`; Up Next and the day
    fill their columns (`flex: 1 1 0`) and Projects takes the side column's free height
    (`flex: 1 1 0; min-height: 0`), the Inbox and On Call at their own height (capped); the
    1100 px stacked rules keep each card capped.
  - `static/js/today/today-page.js`: the Plan the Week ↗ button in Up Next's heading
    (`upNextPart`), and the side column's order (`onCallPart`, `projectsPart`, `inboxPart`) only
    if On Call has to move under Projects; the option order (`order` in `draw`) follows the
    columns as now.
  - `static/js/today/today-actions.js`: a `planWeek` action calling `app.calendarCommand()`, the
    Week opener its `toFile` action already uses.
  - Tests: `tests/js/test_dashboard_fit.js` (Today at 1536×730 with few and with many rows: no
    page overflow, Up Next's card reaches the column's foot, the Inbox sits at the side column's
    foot), `tests/js/test_today.js` (Plan the Week ↗ opens the Week).

## Acceptance checks
Sample data from `tools/demo_data.py`, plus rows added through the API where a check says so.
1. At 1536×730 Today has no vertical overflow (`document.scrollingElement` and the main scroller):
   with the sample data, with no tasks at all (an empty Up Next: "Nothing urgent: …"), and with
   40 open due tasks, 20 inbox notes and 15 live projects.
2. Each part is a card (raised surface and border): the day's timeline, Up Next, Projects, the
   Inbox (and On Call This Week when the sample has an on-call week). Up Next's card bottom is
   level with the column's foot even with 2 rows.
3. The Inbox card sits at the foot of the right column; Projects' card fills the space above it.
   With 15 projects, Projects' rows scroll inside its card; its heading stays visible.
4. With 40 tasks, Up Next's heading and tabs stay at the top of its card while its rows scroll;
   `j` past the visible rows scrolls the card, never the page; `k` back to the first row scrolls
   it back to the top.
5. With 20 inbox notes the Inbox card is capped and its rows scroll; `j` / `k` into it keep the
   row in view.
6. Plan the Week ↗ in Up Next's heading opens the Week page; Back returns to Today.
7. Trash one of the inbox notes: it leaves the Inbox and the count drops at the next draw; restore
   it from the Trash: it is back.
8. With today not imported, the Import panel still sits centred over the greyed day card, and
   Not Today still hides it.
9. At 1000 px wide: one column (Now, Up Next, the day, Projects, Inbox), each a card; the page
   scrolls; every card's rows are capped and scroll inside.
10. No console errors on Today.

## Not in this feature
- Up Next's All tab and group subheadings (gone since 074; the frame is stale there).
- The Projects card's chip words (the frame's "Blocked" vs the app's health labels) and the
  "latest status" detail beside its heading.
- Any key, row or Import panel change.

## As built
Built as planned, frontend only, with no fix rounds. What the plan left open:
- **On Call moved under Projects.** The side column now runs Projects, On Call This Week, the
  Inbox (`today-page.js`), and the listbox's order (`order` in `draw`, so `}` `{`) follows it:
  Up Next, the day, Projects, On Call, the Inbox (it was the day, On Call, Projects). Under
  1100 px On Call keeps `oncall.css`'s `order: 4`, so it comes after Projects there too.
  `docs/spec/week.md` now says "under Projects".
- On Call This Week is capped at `--today-cap` like the Inbox; it has no rows box of its own, so
  its card scrolls as a whole past the cap.
- Plan the Week ↗ is `.today-next__plan` (`--link-secondary`, `--link` on hover), titled "Open
  the Week (g w)"; its click stops there, so it never opens the row under the heading.
- Tests: `test_today.js` checks the button and the side column's and listbox's order;
  `test_dashboard_fit.js` checks Today's cards at 1536×730.
