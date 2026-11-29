# 054 No sidebar: icons on the top bar, and wider pages

Status: built (2026-11-28)
Backlog items (built as one feature, Tyson, 2026-11-28):
- "Remove the left sidebar entirely. Use icons along the top where the person, templates, and settings icons already are. Remove the hamburger menu icon and any code for it, it does nothing now. Go to or Run should change icons to a magnifying glass. (Figma first)"
- "With the sidebar gone, there will be some more real estate on all of the pages. Look at reformatting layouts to take advantage of that space in a clean manner. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma: "Paradigm UI", Redesign page, Round 5 row.
- Top bar, main window: `63:1142`; note window: `63:1203`; icon set: `63:1094`.
- Pages: Project 1600 `64:1117`, Project 1280 `64:1553`, Today `64:1813`, Week `64:2168`, Task `64:2572`, Projects landing `64:2863`, Person `64:3083`.
- Note window: `66:2280`.

Figma wins where this text and the frames differ.

## What it does

### Main window: no sidebar
**Removed:**
- `nav.app__sidebar` (the link list), its backdrop and the ☰ button (`.topbar__nav`) go from `static/index.html`.
- `static/js/layout/sidebar-links.js`, `sidebar-keys.js`, `ui/sidebar-ask.js` go, with all their wiring in `main.js`, `boot.js` and `view-keys.js`.
- `SIDEBAR_EVENT` and `:nav` go.
- The Navigator's main-window use and its `NARROW_QUERY` drawer go too.

**Live keeps its 240 px context column** (049). It is Live's own column and stays where it is.

### The top bar (Figma `63:1142`)
Left to right:
1. **Brand and breadcrumb:** "Paradigm" (brand), then the breadcrumb.
2. **Spacer.**
3. **Magnifying glass:** a 32 px button replacing the wide "Go to or run…" field. A click or `:` opens the palette as now (Tyson, 2026-11-28).
4. **Divider.**
5. **The page icons:**
   - **Today:** danger badge with the overdue count; none when 0.
   - **Week.**
   - **Inbox:** info badge with the count; none when 0.
   - **Projects, Areas, Resources, Archive.**
6. **Divider.**
7. **People, Templates, Trash, Settings (gear).**

How the icons work:
- All buttons are 32 px with the icons from the Figma set, drawn as inline SVG in `index.html` like the existing three.
- Each icon opens what the sidebar link did: `openLink` behaviour, Today → `showView("home")`, Week → the calendar, and landing pages → `showView(key)`.
- The page shown lights its icon (`aria-current="page"`, the selected fill and focus border). A dashboard lights its group's icon: a project lights Projects, an area lights Areas.
- Each icon has a tooltip (`title`) with its name and its key where one exists ("Today  g t", "Week  g w"), and the Today badge's count in words ("Today · 4 overdue").
- Counts come from the same models the sidebar used (`today-model.js navCounts`, `landing-model.js linkCounts`). They redraw when the data changes.
- Under about 1100 px the icons stay; the breadcrumb truncates first.

### Note window: no navigator (Tyson, 2026-11-28)
- **Removed:** the note window's left navigator: the tree, Today/Week pinned, health dots, the Inbox pill, its ☰ and the tree keys.
- **Top bar (Figma `63:1203`):** breadcrumb, spacer, save state ("Saved" / "Saving…" / the error, as the navigator's foot showed it), the magnifying glass (palette: Go to a note), Dashboard ↗.
- **Finding notes:** the palette is how notes are found (`:` as now).
- **Layout:** the editor takes the full width, with the same padding as the main window's pages.
- **Code cleanup:**
  - `layout/navigator.js` and `navigator-parts.js` go if nothing else uses them.
  - The tree view (`notes/tree-view.js`) stays only if another page uses it. Otherwise it goes too.
  - Keys that only served the tree go from their tables.

### h at the left edge
- **`h → sidebar` goes from every key table:**
  - `page-keys.js`, `settings-keys.js`, `calendar-keys.js`, `folder-keys.js`, `history-keys.js`, `time-keys.js`, `oncall-keys.js`;
  - the column targets (`column-target.js`) for Today, the task page and dashboards;
  - `hub-keys.js`.
- From the leftmost column, `h` does nothing. On pages without columns, `h` does nothing.
- **Help text:** "columns, sidebar" becomes "columns", and help strings stop naming the sidebar.

### Wider pages (Tyson, 2026-11-28: wider, capped, centred)
- **Every main-window page** fills the window up to a cap of `--page-max: 90rem` (1440 px), centred, with `--page-pad` of about 2rem at the sides. Columns keep their structure and proportions:
  - dashboards' 3fr/2fr lanes;
  - person cards;
  - Today's three columns;
  - Week grid and tray;
  - task page main and side;
  - landing tables, folder page, Settings, plan template page.
- **Breakpoints:** columns stack under about 1100 px, not 1400 px (`dashboard.css`, `person-cards.css`, `today.css`, `week.css`, `calendar.css`, `task-page.css`).
- **Tokens:** the cap and the breakpoint are tokens in `css/tokens.css`. Pages stop setting their own `max-width: 60rem`.
- **Files:** `base.css` (`.app` grid: one column), `dashboard.css`, `person-cards.css`, `today.css`, `week.css`, `calendar.css`, `task-page.css`, `landing.css`, `folder-page.css`, `settings.css`, `plan-template.css`, `topbar.css`, `navigator.css` (removed or emptied).

## Data
None.

## API contract
None.

## Files
- Frontend lane:
  - Markup: `static/index.html`, `static/note.html`.
  - Wiring: `static/js/main.js`, `boot.js`, `layout/*` (`sidebar-*` removed, `navigator*` removed or trimmed, `view-keys.js`), `ui/sidebar-ask.js` (removed).
  - Commands: `notes/commands.js` (`:nav` removed), `notes/page-views.js` (comments).
  - The page modules that call `askForSidebar` (settings, task, calendar, today, folder, hub-panel, history, time, oncall, list).
  - Every key table above.
  - `live/context-column.js` if it leans on the sidebar.
  - The note window's bar and save state (`windows/` and the note page).
  - CSS listed above, plus a new top-bar icons module (e.g. `layout/top-icons.js`: pure "which icon is lit and what badge" logic, tested).
- Tests (`tests/js/`):
  - lit icon per view;
  - badge counts;
  - `h` at the leftmost column does nothing;
  - no `sidebar` action left in any key table;
  - the note window has no navigator.
  - `static/CLAUDE.md` layout notes are updated by the docs step.
- `integrate: false`.

## Acceptance checks
1. **Main window at 1600 px:** no sidebar and no ☰. The top bar matches Figma `63:1142`.
2. **Each icon** (Today, Week, Inbox, Projects, Areas, Resources, Archive, People, Templates, Trash, gear):
   - opens its page;
   - that icon is lit;
   - opening a project lights Projects.
3. **Badges:**
   - With 4 overdue tasks, Today shows "4". Ticking one makes it "3".
   - Inbox shows the inbox count.
4. **Palette:** the magnifying glass and `:` both open the palette.
5. **Note window:**
   - It has no navigator.
   - Its bar shows the breadcrumb, Saved, the magnifying glass and Dashboard ↗.
   - Typing shows "Saving…" then "Saved".
6. **`h`:** on a dashboard's left column, on Today's left column, on People and on Settings, `h` leaves the cursor where it was, and nothing else opens.
7. **Widths:**
   - At 1600 px the project page's content is 1440 px wide and centred (matches `64:1117`).
   - At 1280 px it fills the width with the padding (matches `64:1553`).
   - At 1050 px the columns stack.
8. **Pages:** Today, Week, task page, Projects landing and Person show no sidebar and use the wider layout.
9. **Live:** still shows its context column.

## Not in this feature
- Title case of labels (next batch).
- Group subheadings (057).
- Person page order (055).

## As built
- The palette opened from the top bar (a click on the magnifying glass) gives the focus back to the page or the note when it closes, in both windows, so j, i and : work at once; opened by `:`, it goes back to where the focus was.
- New modules: `static/js/layout/top-icons.js` (the icon table, `litIcon`, `iconBadges`, `iconTitle`, `iconLabel`: pure; `drawTopIcons`, `openIcon`) and `static/js/notes/save-state.js` (the note window's save state, moved out of `navigator-parts.js`). Tests: `tests/js/test_top_icons.js`.
- Removed: `layout/navigator.js`, `navigator-parts.js`, `sidebar-links.js`, `sidebar-keys.js`, `ui/sidebar-ask.js`, `notes/tree-view.js`, `notes/tree-keys.js`, `css/navigator.css`, `css/tree.css`, `tests/js/sidebar-helpers.js`, `tests/js/test_navigator.js`. No other page used the tree view, so it went; `addLabel` moved from it to `notes/hub-groups.js`. `notes/tree-model.js` stays (the note tree's data, used everywhere).
- Tooltips: the Inbox badge's words are "to file" ("Inbox · 3 to file"); only Today, Week and Settings name a key ("g t", "g w", "g ,").
- The lit icon also covers a person (People), an archived hub (Archive), a folder's page (Resources), and a task, History or Plan over a dashboard (its group's).
- The save state has six words: Saved, Saving…, Unsaved, Not saved, Offline ("Offline · kept here" with changes waiting), Changed elsewhere.
- Tokens: `--page-max: 90rem`, `--page-pad: var(--sp-6)` (2rem) and `--page-stack: 1100px` in `tokens.css`. A `var()` can't sit in `@media`, so each rule writes `max-width: 1099.98px` and `test_top_icons.js` holds them to the token. `base.css` caps every child of the main window's `.app__note` (but the top bar and the status line) at `--page-max`, centred, with a weak `:where` rule so Live's text keeps its own width.
- The breakpoint changed to 1100 px in `dashboard.css`, `dash-head.css`, `person-cards.css`, `today.css`, `week.css`, `calendar.css`, `task-page.css`, `oncall.css` and `plan-template.css` (the spec's list plus `dash-head.css` and `oncall.css`). The one-column list pages (`list-page.css`, `people.css`, `meetings.css`, `landing.css`, `settings.css`) keep their 1000 px rules, and Live keeps its own (`live.css`: the meeting's Agreed card stacks under 1400 px, the context column folds under 1000 px).
- Week Plan under 1100 px (browser fix round 1): `calendar.css` had no `@media` rule at first, so the To plan tray stayed beside the day grid. Now `.cal` is one column (rows `auto minmax(0, 1fr)`), the tray above the grid with a bottom border instead of its right one, capped at `max-height: 16rem` with its list scrolling, so the grid keeps most of the height. The 16rem is the builder's choice; the spec gave no height. Not yet re-checked in a browser at 800 px.
- Comments that still named the sidebar were reworded (fix round 1): `landing.css`, `calendar.css` (the "To plan tray"), `live.css`, `themes/_template.css`.
- Week Plan under 1100 px (post-merge re-check): `import-panel.css` pins the tray, grid and Import panel to row 1, columns 1 and 2, so the stacked `.cal` made a 0 px column; its own `@media (max-width: 1099.98px)` now puts the tray in row 1 and the grid and panel in row 2, column 1. Checked at 800 px (tray full width, 256 px, list scrolling; panel over the grid) and 1600 px (tray beside the grid).
