# 049 Live: a context column instead of the sidebar

Status: built (2026-11-28)
Backlog item: "Live view should not show the sidebar. Let's also revision what the person I'm sharing my screen with can see. I'm thinking notes could have a context view with a toc on the sidebar instead. Let's think about this. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

Figma (Paradigm UI, Redesign, row "Round 4"): `58:1346` (Share · Live with a context column).

## What it does
On the Live page (`&live`) the main window is what the meeting sees, so it shows only the note and its context.

**Hidden on Live:**
- **The navigator.** It is not docked and not drawn as a drawer; ☰ and `:nav` do nothing there. The status line says "E: no sidebar on Live".
- **The key-hint bar**, whatever 048's switch says.
- **In the top bar:** the palette field and the breadcrumb (Tyson, 2026-11-28), and also ☰ and the People, Templates and gear buttons. `:` still opens the palette dialog, and every main-window key still works.

**What the top bar shows instead:** a dim line, "Live · the note window's note as it is typed", plus the Window ▾ menu if the top bar has one.

**The context column** takes the sidebar's place on the left, 240 px wide, on the navigator's surface (Figma `58:1346`). Top to bottom:
- **The kind**, small caps: MEETING, PROJECT, NOTE, TASK and so on, with **the note's title** under it, 600 weight.
- **Its hub:** a health dot, the hub's name and its health word ("Customer portal v2 · on track"). A note with no hub shows none.
- **For a meeting:** its date and time ("Wed 2 Dec · 13:00–14:00"), then "With" and the attendees' names.
- **For a task's notes:** the task's due date and owner.
- **ON THIS NOTE:** the note's headings, H1 to H3 (default, approved by Tyson, 2026-11-28), indented by level.
  - A meeting's Agenda and Notes fields come first as top-level entries, then their headings inside them, then "Agreed in this meeting" when its card shows.
  - The heading the note window's cursor is under is marked (selected fill, accent bar on its left, 600 weight) and follows the typing.
  - A click on a heading scrolls Live to it. The next caret move brings the caret back into view, as now.
- **A note with no headings** shows the kind, title, hub and facts, and no ON THIS NOTE list.
- **At the foot**, dim: "The marked heading follows the caret in the note window."

**Below 1000 px** the column folds away, so the note keeps its width when the main window is narrow.

**Leaving Live** (any page change, or the note window closing, as in 032) brings back the navigator, the top bar and the hint bar as the settings say.

The column is on Live only, not on dashboards (Tyson, 2026-11-28).

## Data
None. Titles, hubs, health, meeting facts and attendees come from what Live already receives or the app already holds: the live message, `/api/notes`, `/api/meetings`, status logs.

## API contract
None.

## Files
- Frontend lane:
  - `static/js/live/live-page.js` (build and draw the column; hide the chrome on show and restore it on leave)
  - new `static/js/live/live-context.js` (the headings from a field's text, using `markdown/slug.js` and the renderer's heading ids; the current heading from the caret's line; the kind and facts lines; pure)
  - `static/js/layout/navigator.js` (a hidden-on-view switch)
  - `static/index.html`, only if a container is needed
  - `static/css/live.css`, `static/css/base.css`, `static/css/topbar.css` (a `data-view="live"` rule)
  - tests for `live-context.js` (headings, levels, fences skipped, current heading)
- No backend lane, `integrate: false`.

## Acceptance checks
1. With a meeting open in the note window and Live shown at 1600 px and at 1280 px, no sidebar, drawer, breadcrumb, palette field or key-hint bar shows. The context column shows the meeting's title, hub with its health dot, date, time and attendees.
2. ON THIS NOTE lists Agenda and Notes and the headings typed in them, H3 indented under H2. A `#` line inside a code fence is not listed.
3. Typing in the note window under a heading marks that heading. Moving the cursor to another section marks that one instead.
4. A click on a heading scrolls Live to it.
5. A plain note with no headings shows kind, title and hub only.
6. At 900 px wide the column is gone, and the note uses the width.
7. `:` opens the palette on Live, and `gt` leaves to Today. On Today the sidebar, top bar and (if switched on) the hint bar are back.
8. Closing the note window returns to the page Live came from (032), with its sidebar.

## Not in this feature
The context column on dashboards; changes to the note window.

## As built
- As planned, frontend only, no fix rounds; no API or schema change. Differences and additions:
- **Two modules, not one:** `static/js/live/live-context.js` is the pure model (`headingsOf`,
  `tocEntries`, `currentEntry`, `kindLabel`, `hubLine`, `meetingFacts`, `liveContext`;
  `TOC_MAX_LEVEL` 3, `AGREED_KEY`), and the new `static/js/live/context-column.js`
  (`ContextColumn`) draws it into `<aside class="live-context">` in `static/index.html`. It
  redraws only when the model changes; a keystroke mostly moves the mark (`aria-current`).
- **The page's leave hook:** `PageViews.setShown` now calls `leave()` on the page it replaces
  (`static/js/notes/page-views.js`). Live's `enter()` / `leave()` switch the navigator off and
  back: `Navigator.setOff(reason)` (closed, inert, `show()` returns false) in
  `static/js/layout/navigator.js`; `NotesApp.navCommand` turns the refusal into the status line's
  "E: no sidebar on Live" (`NO_SIDEBAR` in `live-page.js`).
- **The chrome is hidden by CSS** on `.app__note[data-view="live"]` (base.css: sidebar,
  backdrop, hint bar and the grid; topbar.css: ☰, breadcrumb, palette field, gear, and the new
  `.topbar__live` line). The main top bar has no People, Templates or Window ▾ buttons, so
  there were none to hide or keep.
- **A task's due date and owner are not shown:** a task's notes never reach Live (their live
  messages go to the task page, tasks.md), so that line has nothing to draw (Tyson told,
  2026-11-28).
- **The foot line** ("The marked heading follows the caret…") shows only under an ON THIS NOTE
  list: a note with no headings shows kind, title and hub only (check 5; batch fix, 2026-11-28).
- **A click on an entry** scrolls to the heading by its id (`live-<field>-<id>`), else by its
  place among the field's H1 to H3 while the caret inside a heading changes its id; a field
  entry scrolls to the field, "Agreed in this meeting" to its card.
- An empty or trashed note lists no headings.
- Tests: `tests/js/test_live_context.js` (the model, the navigator's switch, the page's leave
  hook, and the Live page's column on a fake app).
