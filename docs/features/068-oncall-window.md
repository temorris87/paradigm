# 068 On call: centred, 8 weeks, earlier and later

Status: built (2026-11-28)
Backlog item: "On call: the table is centered on the page, and I can move earlier and later through the schedule. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): On call `75:2853`.

## What it does
- **The table** on the Week page's On call tab is **centred** horizontally in the page.
- **8 weeks.** It shows a window of **8 weeks** (Tyson, 2026-11-28), starting one week before
  the shown week: the shown week is the second column. A rota with fewer weeks shows what it has.
- **Above the table,** centred, is a pager: **‹ Earlier** · "16 Nov – 10 Jan" (the window's
  first Monday to its last Sunday) · **Later ›**.
  - Earlier and Later move the window one week. The lit week (the Week page's shown week) moves
    with it, as `[` `]` do.
  - Earlier is disabled at the rota's first week, Later at its last.
- **Keys:** `[` and `]` move a week (as now; the window follows) and `t` goes back to this week.
  The window and the Week page's shown week stay one and the same: moving on the On call tab
  moves the week on the Plan tab too, as now.
- **The "Earlier (n)" fold and its `e` key go** (paging replaces them). The `e` row leaves
  `oncall-keys.js`, so `?` and the hint bar no longer list it.
- **What stays:** this week's column keeps its "This Week" mark and highlight. Paste sheet… and
  Clear rota… stay below the table, centred with it. Editing a cell (Enter, the dialog) is
  unchanged.
- **An empty rota** shows the paste hint, as now, centred.

## Data
None.

## API contract
No route changes; `GET /api/oncall` returns every week as now, and the window is cut in the
browser.

## Files
- **Frontend lane:** `static/js/oncall/oncall-page.js` (`draw`, `grid`: the window and the pager;
  the fold removed), `static/js/oncall/oncall-keys.js` (`e` removed), `static/css/oncall.css`
  (centring, pager).
- **Tests:** `tests/js/test_oncall.js`: 8 columns at most; the window starts the week before the
  shown week; Later moves it; Earlier is disabled at the first week; no `e`. Also
  `test_key_hints.js` if it lists `e`.

## Acceptance checks
1. With a rota of 20 weeks, the On call tab shows 8 week columns, centred on the page, with this
   week second and marked "This Week".
2. Later › shows the next week at the end and drops the first. The range label updates, and the
   Plan tab's week moved by one too.
3. `[` moves back a week, and `t` returns to this week.
4. At the rota's first week, ‹ Earlier is disabled.
5. There is no "Earlier (n)" button, and `e` does nothing.
6. Pasting a sheet and editing a cell still work.

## Not in this feature
- Changing how many weeks are shown.

## As built
- The window and its range are pure functions in `static/js/oncall/oncall-model.js`
  (`rotaWindow(rota, shown)` → `{ first, last, weeks, earlier, later }`, `windowText`,
  `WINDOW_WEEKS = 8`); `oncall-page.js` adds `pager()` and draws them.
- Earlier is disabled once the rota's first week is inside the window (the shown week is then
  at most its second week), not only when the shown week is the first; Later likewise once the
  rota's last week is inside.
- The range label adds the years when the window starts in another year than today's
  ("4 Jan 2027 – 28 Feb 2027" seen in 2026).
- A window that holds none of the rota's weeks (paged past it with `[` `]`) shows "No weeks of
  the rota here: page with ‹ Earlier or Later ›, or paste the next sheet." in place of the old
  "Nothing from this week on" line.
- `test_key_hints.js` did not list `e`, so it is unchanged. No route or data changes.
