# 062 Gantt chart: one today line, full width with sideways scroll, history in a modal, a visible first-planned mark

Status: built (2026-11-29)
Backlog items (built as one feature, Tyson, 2026-11-28):
- "The Gantt chart's today line should be one solid line, not broken up as it is now."
- "Gantt: past a certain length the chart scrolls left and right, so a long one stays readable. The chart takes the Gantt page's full width; its history opens in a modal instead of the right column. (Figma first)"
- "Gantt: the dashed "where it was first planned" mark is hard to see in the current color scheme. (Figma first)"

Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 6 row, Figma wins): Gantt `76:2610`, Date History modal `77:2713`.

## What it does

### One today line
- Today is now **one** element (`.gantt__today`), drawn once over the whole track column of the
  grid. It runs from the top of the axis head to the bottom of the last row, with no breaks at
  the row gaps.
- It sits behind bars and milestones, in `--chart-now-line`, 2 px wide.
- A small "Today" label in the same colour sits at its top, in the head.
- The per-row spans in `rowNodes()` and the head span in `axisNode()` go.
- This holds on both the project plan page and the plan-template page; template pages have no
  today line, as now.

### Full width, and scrolling sideways
- The plan page (`&plan`) loses its right column. `.plan-page__body` becomes one column, and the
  chart takes the page's full width, up to the page cap.
- **Width.** The chart fits the width when that gives at least **12 px a day**, with no
  `floor`, so the track ends at the box's edge. When the plan is longer, the day width stays at
  12 px and `.gantt__scroll` scrolls sideways.
- **Scrolling.** The label column stays put while you scroll (sticky, as now).
- **Opening.** When the page opens, the chart scrolls so today sits a quarter of the way in, or
  the plan's start if today is before it.
- **Moving.** `j`/`k` keep the chosen row in view vertically. Choosing a row whose bar is off to
  the side scrolls it into view.
- **Resizing.** A `ResizeObserver` on `.gantt__scroll` draws the chart again when its width
  changes (the calendar's `grid-view.js` is the model), throttled to one frame.

### History in a modal (Tyson, 2026-11-28)
- `t` on a phase or milestone row, or a **click on its bar or diamond**, opens **"{name} · Date
  History"** in a modal dialog (`ui/dialog.js`, Figma `77:2713`).
- **Content:** the same as the old column, newest first. Each row has the day, then "End +2 d →
  Wed 2 Dec", then the reason on the next line. The last row is "First planned 23 Nov – 4 Dec ·
  the baseline". The old foot line ("Each why goes into…") goes.
- **With no changes**, it says "No date changes yet."
- **Closing:** Esc or Close. Focus goes back to the row.
- **Other keys:** Enter still opens the row's note.
- **Clicks:** a click on a label (not a bar) only chooses the row. Template pages have no
  history, so a click there only chooses.

### Where it was first planned
- `.gantt__ghost` becomes a dashed **outline** around the old span: 1.5 px, `--warning-solid`,
  4 px radius, full row height a little taller than the bar, drawn behind it. Opacity 1. It
  replaces the faint bracket below the bar.
- A milestone's first-planned day is a dashed square around its old position.
- The legend swatch ("Where it was first planned") is drawn the same way, using the same class.
- **Token:** `_template.css`'s comment for `--border-strong` stops mentioning the ghost. If
  `--warning-solid` fails the contrast check against `--surface-raised` for a non-text mark
  (3:1), use the theme's own warning solid; `tests/python/test_theme_contrast.py` must pass.

## Data
None.

## API contract
No route changes. The page reads `GET /api/plan` as now.

## Files
- **Frontend lane:**
  - `static/js/gantt/gantt-view.js` (one today element, ghost outline, click-to-open, scroll to
    today, ResizeObserver);
  - `static/js/gantt/gantt-model.js` (`fitDayPx`: no floor, minimum 12);
  - `static/js/gantt/gantt-keys.js` (`t` help text: "Date History (in a window)");
  - `static/js/plan/plan-page.js` (no history column; `drawHistory` becomes a modal, e.g. a new
    `static/js/plan/history-dialog.js`);
  - `static/css/gantt.css`, `static/css/dash-head.css` (the `.plan-page__body` grid and the
    legend);
  - `static/css/themes/_template.css` (comment only);
  - tests: `tests/js/test_plans.js`, or a new `tests/js/test_gantt_view.js` imported in
    `tests/js/index.html`. They cover a single `.gantt__today`, `fitDayPx` at its minimum of 12
    and fitting a short plan, the history dialog's rows, and the legend using the ghost class.

## Acceptance checks
1. On a project plan with 4+ rows, there is exactly one `.gantt__today` element. In the browser
   it looks like one unbroken vertical line from the head to the last row.
2. A plan of about 6 weeks fills the chart's width with no gap at the right, and no sideways
   scrollbar.
3. A plan of 9 months scrolls sideways at 12 px a day. The labels stay put while scrolling, and
   on opening today is in view.
4. Making the window narrower and wider draws the chart again to fit, with no reload.
5. There is no right-hand history column; the chart spans the page.
6. `t` on a phase opens the "· Date History" modal with its changes newest first and the
   baseline last. Esc closes it and the same row is still chosen.
7. Clicking a phase bar opens the same modal; clicking its label only chooses the row.
8. A phase moved since it was first planned shows a dashed orange outline at its old dates,
   clearly visible on the Nord Light theme. The legend swatch matches it.
9. The plan-template page still draws (no today line, no history), and its keys still work.
10. A phase with no changes opens the modal reading "No date changes yet."

## Not in this feature
- Zoom keys and choosing the scale (day, week or month).
- Task rows and roles: feature 061, which edits the same files. The merger keeps both.

## As built
Built as planned, frontend only, with no fix rounds. Where it differs from the plan:
- **Today's colour.** The line and its label use `--chart-now-line` as planned; the token
  comments in `_template.css` now say so (`--chart-now-line`: the calendar's now line and the
  Gantt's today line; `--chart-today-line`: the plan strip's and bars' today line).
- **Today's label.** With a today line the grid gets a strip above the axis
  (`.gantt__grid--today`), so the "Today" label covers no week's date. Scrolled under the sticky
  label column, the line and label are hidden (`.gantt__today--under-labels`), since the labels
  cover only their own boxes, not the head strip or the gaps between rows.
- **The ghost.** `--state-warning-fg` and 2 px, not `--warning-solid` at 1.5 px: the warning
  solid is under 3:1 on the light surfaces, and at a device pixel ratio of 1 the browser rounds
  1.5 px down to 1. `--border-strong`'s comment no longer mentions the ghost. For the milestone
  square, `plan-rows.js` now gives each mark its `baseline` day, and `chartAxis` takes marks'
  baselines into its span.
- **The track's width** is rounded down to whole pixels (the day width is not), so a fitted
  track never brings a one-pixel scrollbar. The focus ring moved from the grid to the scroll
  box (`.gantt__scroll:has(> .gantt__grid:focus)`), since the box's overflow clipped a ring on
  the grid.
- **Clicks.** `GanttView` gained `onPick(row, mark)` for a click (no drag) on a bar or diamond;
  a label's click only chooses. On an area's chart `onPick` opens the project, as Enter does.
- **Opening.** `PlanPage.enter()` (wired in `main.js`) marks the page as opening, so only the
  first draw with rows scrolls to today; later redraws keep the scroll.
- **The modal** is `static/js/plan/history-dialog.js`: `dateHistory` (pure) and
  `openHistoryDialog`. `plan-commands.js`'s `historyDialog` stays for the dashboards' `t`.
  `legendItems(note)` is exported from `plan-page.js` for the tests.
- **Keys.** The plan template's `?` list (`layout/view-keys.js`) leaves out `t`, since a
  template has no history (`tests/js/test_key_hints.js`).
- Tests: `tests/js/test_gantt_view.js` (new, imported in `tests/js/index.html`);
  `tests/js/test_plans.js` updated for the 12 px minimum.
