# 077 Dashboards fit the window

Status: built (2026-11-29)
Backlog item: "Dashboards fit the window: no dashboard page scrolls down on a 1080p screen at 125% (about 1536×730 for the page). The head stays put and the lanes fill the rest of the height, their cards sharing it. A card with more rows than fit scrolls inside itself, its heading and tabs staying in place, as the People list and the Week tray do; Show All goes. This is the frame the next four items build on, for the project, area, phase, person and Templates dashboards and Today. Under 1100 px wide, where the lanes stack, the page may still scroll. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: frontend
Migration: none
Figma (Fit row, Figma wins): Project `88:2868`, Area `90:2964`, Person `91:3070`, Phase
`92:3133`, Today `92:3498`, notes `88:3320`, `91:3062`, `92:3840`, `92:3847`, `92:3854`.

## What it does
This is the **frame**: the page-level layout that four later items (Project, Area, Person and
phase, Today fits) fill in. It changes how the existing sections size and scroll; it does not
regroup them into tabbed cards, change the Phases row into a strip, or move sections between
lanes — those are the later items.

On the project, area, phase, person and Templates dashboards and on Today, at 1100 px wide and up:

- The page never scrolls down. The dashboard fills the main area's height (the same height
  calculation the Week page uses: `calc(100vh - <top bar> - var(--key-hints-height))`).
- The head (title, status line, facts, the Phases row on a project) stays at its natural height at
  the top.
- The lanes take the rest of the height. In each lane the cards share it:
  - The lane's **main list card** (Tasks on project, area and phase; Backlinks on a person; Up
    Next on Today) takes the free height (`flex: 1 1 auto; min-height: 0`).
  - Other cards keep their natural height up to a cap (about 3 rows, e.g. `max-height: 14rem`)
    and scroll inside past that, like Open Questions in the Figma frame.
  - When a lane has no main list card, its cards share the height equally (`flex: 1 1 0`), each
    scrolling inside.
- **Inside a card**, the heading row, the task tabs (if any) and the footer (History link, counts)
  stay put; only the rows scroll (`overflow-y: auto` on the rows container), as
  `.list-page__list` (People) and `.cal-side__list` (Week tray) do. A scrollbar shows only where a
  card overflows.
- **Show All goes**: the per-section `limit`s, `limitRows`, the `.hub__more` "Show All (n)" row,
  and the `showingAll` state are removed. Every card shows all its rows and scrolls.
- **Person dashboard** (`.hub__list--cards`, three columns): the top row of cards (They Owe Me,
  I Owe, To Raise) gets a fixed shared height (Figma: 168 px) and each scrolls inside; Backlinks
  takes the remaining height and scrolls; Notes keeps its height; Together takes the rest of the
  right column (Figma `91:3070`).
- **Today**: each of the three columns fills the height; the day's timeline scrolls inside its
  column as now; Up Next's rows scroll under its heading and tabs; Projects scrolls inside its
  card above the Inbox (Figma `92:3498`).
- **Keyboard**: moving the cursor (`j`/`k`) onto a row that is out of view scrolls that card (not
  the page) so the row is visible (`scrollIntoView({block: "nearest"})` on the row).
- **Dashboard text** (`dashboard.js`, the folded body with Show More): the inner-scroll rule
  replaces "never a scroll box inside the scrolling page" on these pages; keep its fold if it sits
  in a card, but it must not make the page scroll.
- **Under 1100 px** (`--page-stack`), the lanes stack and the page may scroll; each card is capped
  (`max-height`, like `.cal-side` under 1100 px) and scrolls inside.
- The page width cap (`--page-max`) is unchanged.

Known limit (accepted by Tyson after the first browser check, 2026-11-29): on a project whose
Phases row and open questions take most of the height, the cards' minimum heights may not all fit
at 730 px. The lane then scrolls inside itself as a last resort (the page still never scrolls), and
Tasks may show only 1–2 rows. The Project dashboard fits item (Phases strip, tabbed right lane)
removes this.

Target check: at a 1536×730 page (1080p at 125%) none of these pages scrolls with the sample data
plus enough rows to overflow every card.

## Data
None.

## API contract
None.

## Files
- Frontend lane: `static/css/dashboard.css`, `static/css/person-cards.css`, `static/css/today.css`,
  `static/css/base.css` (the main scroller for these pages), `static/css/hub.css`,
  `static/js/hubs/hub-page.js` (drop `limitRows`/limits/`showingAll`; mark the main list card),
  `static/js/hubs/hub-panel.js` (drop `.hub__more`; rows container class for scrolling),
  `static/js/hubs/hub-sections.js` (drop `limit` fields), `static/js/tasks/task-groups.js`
  (`limitRows`/`rowCount` if unused after), `static/js/hubs/dashboard.js`,
  `static/js/today/today-page.js`, the cursor code that moves between rows, tests under `tests/js/`
  (layout classes, no Show All, cursor scroll).

## Acceptance checks
1. Browser at 1536×730 page size: the project dashboard of a sample project with 30 open tasks
   doesn't scroll (`document.scrollingElement` and the main scroller have no vertical overflow);
   the Tasks card scrolls inside, its heading and tabs stay visible.
2. No "Show All" anywhere on any dashboard.
3. The area, phase, person, Templates dashboards and Today at 1536×730 don't scroll the page, with
   enough sample rows to overflow their cards.
4. `j` down the Tasks card past the visible rows scrolls the card, never the page.
5. At 1000 px wide the lanes stack and the page scrolls; each card is capped and scrolls inside.
6. A project with only 2 tasks shows no scrollbars at all.

## Not in this feature
- Tabbed right-lane cards, the Phases strip, the area's Projects/Portfolio tabs, moving Open
  Questions, Person/Phase/Today layout rework beyond sizing (the four Fit items that follow).
- The Outcome head line (075).
- Task tab icons (074).

## As built
- Frontend only, as planned: no API, no migration. The fit rules are in `dashboard.css` (project,
  area, Templates area, phase, person) and `today.css`; they apply in the main window only.
  `DASHBOARD_LAYOUT` in `hub-sections.js` names each lane's main card (`main`: `openTasks`,
  `tasks`, `phaseTasks`, `personBacklinks`); `hub-panel.js` puts every section's rows in one
  `.hub__rows` box, the one that scrolls. `limitRows`, `rowCount`, the `limit`s, `.hub__more`,
  `showingAll` and `onMore` are gone.
- Sizes: the card cap is `--card-cap: 14rem`; a person's top row of cards is 10.5rem (168 px);
  stacked under 1100 px each card is capped at 20rem.
- Differs from the plan: the main card takes the free height but never less than about half a
  tall lane (`min(50%, 100% - 20rem)`), so the other cards give way first. Every card gives way
  only down to a floor: one of a row or two keeps its height, a longer one keeps its heading,
  tabs, footer and about two rows. A card whose row is one tall block of text (`.hub__row--pre`,
  an area's Weekly Digest) counts as a long one, so it shrinks too and the cards under it keep
  their rows (fix round 1).
- The area's text has no Show More fold: the band's body scrolls under its label, capped at
  `--card-cap`, and gives way to the lanes down to 5rem on a short window. An area's Projects
  table over the lanes is capped like a card.
- The known limit (a lane scrolling inside itself when even the floors don't fit) also shows on
  an area at 1536×730: its Act lane (Portfolio, Tasks, Open Questions) can't hold every floor,
  so the lane scrolls and `j` reveals each row in it. Left for the "Area fits" item, which puts
  Projects and Portfolio into tabs.
- Keys: `j`/`k` use `scrollIntoView({block: "nearest"})`, then `revealInBox`
  (`static/js/ui/rows-scroll.js`) keeps the row in view in its rows box and lane, never the page;
  on a card's first row it scrolls the box back to its top, so a subheading over it shows (fix
  round 1).
- Scroll across redraws: `saveRowScrolls` / `restoreRowScrolls` (rows-scroll.js) keep each
  card's (and Today's parts') scroll across a redraw of the same page. `HubPanel.reset()` sets a
  `fresh` flag so the next draw skips the save: another note's dashboard opens with its cards at
  the top, its first task in view (fix round 2).
- Tests: `tests/js/test_dashboard_fit.js` draws each page in a 1536×730 frame with the real
  stylesheets (project, area, phase, person, Templates area, Today, a 1257-px project, 1000 px
  stacked); the old Show All test in `test_task_groups.js` is gone.
