# 078 Tabbed cards: project, area, phase and person dashboards fit

Status: built (2026-11-29)
Backlog item: "Decisions and questions sit in tabs side by side on the UI component, with icons like the task box uses. It shows Decisions when there are no open questions, otherwise the open questions. (Figma first)" + "Project dashboard fits: the Phases row becomes one compact strip (name, state, dates) instead of tall cards, and the right-hand lane's sections (Meetings, Decisions, People, Notes, Files, Answered) become one card with tabs and count badges, like the task tabs, so they no longer stack down the page. (Figma first)" + "Area dashboard fits: the Projects table keeps a set height and scrolls inside, and Portfolio, Weekly Digest and the other stacked sections move into tabbed cards so both lanes fit the window. (Figma first)" + "Person and phase dashboards fit: a person's Backlinks and Together, and a phase's Tasks, Milestones and the rest, scroll inside their cards instead of growing the page. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: frontend
Migration: none
Figma (Fit row, Figma wins except where Tyson decided otherwise below): Project `88:2868`, Area
`90:2964`, Person `91:3070`, Phase `92:3133`. The frames' "All" tab and text-only tabs are stale:
All went in 074, and every tab here is 074's icon and count (Tyson, 2026-11-29). No new Figma
frame: the Fit frames give the layout, 074's task tabs (`96:3340`) give the tab look, and the
icons are chosen in the build (Tyson, 2026-11-29).

## What it does
A new kind of card on the main window's dashboards: a **tabbed card**, one card that holds several
sections behind a row of tabs, only the chosen one drawn. It replaces the stacks of small cards in
the right lane of the project, area and phase dashboards, and the area's Projects table and
Portfolio. The person dashboard gets only the differences from its frame. The note window (its
sections sheet, `sectionsFor` / `SECTION_ORDER`) is unchanged: tabbed cards are main-window only.

### The tabbed card (all dashboards that have one)
- **Heading:** where a card's label and count sit, a tabbed card has its tab row
  (`role="tablist"`), then on the right the chosen tab's add button, its `···` menu (Files) and its
  tools. No label or count of its own: each tab carries its count.
- **Each tab is an icon with a count badge, as 074's task tabs** (Tyson, 2026-11-29): the badge
  is neutral, except Questions, which is info (blue). A tab with 0 shows its icon faint and no
  badge, and can still be chosen. A tab that has no count (Status, Portfolio) shows its icon only,
  never faint. The tooltip and `aria-label` name it and its count: "Meetings · 7"; with no count
  just "Status". The chosen tab has 074's chosen style. Tabs are `tabIndex -1` (mouse); keys
  below. (Default, approved by Tyson, 2026-11-29.)
- **What follows the chosen tab:** the add button and `a`, the `···` menu and `m`, the rows, the
  empty line (each section's own `empty` text, e.g. "No decisions yet"), and the footer (with
  History ↗ where that section has one). The card is always drawn, even when every tab is empty:
  it never goes onto a "Nothing yet:" line. (Plan, Tyson, 2026-11-29.)
- **Opening tab:** a remembered choice wins. Otherwise, a card that holds both Questions and
  Decisions opens on **Questions while any question is open, else on Decisions** (Tyson,
  2026-11-29; worked out again at each draw, so answering the last open question moves an
  unchosen card to Decisions). Any other card opens on its first tab. A stored key that is not one
  of the card's tabs (an old or renamed section) counts as none. A remembered tab that has gone
  empty stays chosen (as 074).
- **Remembered per hub:** in the same store as the task tabs (`hub-folds.js`: localStorage
  `paradigm.hub.folds`, a JSON object). The task tabs use the key `tab:<hubId>:<sectionKey>`
  (`"tab:12:openTasks": "late"`); a tabbed card uses `tab:<hubId>:<cardKey>` with the chosen
  section's key as the value (`"tab:13:projectCard": "latestDecisions"`). Both windows write
  through `rememberFold` as now. (Default, approved by Tyson, 2026-11-29.)
- **Size:** in the lane it takes the lane's height (it is the lane's main card, or its only one);
  its tab row and heading, columns and footer stay put and only the rows scroll (`.hub__rows`, as
  077). The area's wide card keeps `--card-cap` (14rem) and scrolls inside. A scrollbar shows only
  where the chosen tab overflows.
- **Folding:** `z` on the card's heading (or Enter on it) folds the whole card, remembered per
  kind under the card's key (`"project:projectCard"`), as any section. (Default, approved by
  Tyson, 2026-11-29.)

### Keys (hub-keys.js; nothing new is bound)
- `<` and `>`: with the cursor anywhere in a tabbed card (heading or a row), the previous / next
  tab of that card, wrapping round (from Files `>` goes to Meetings). With the cursor in Tasks
  they step the task tabs as now (074). After a step the cursor goes to the chosen tab's first
  row, or the heading when it has none (as `chooseTab` does today). A folded card does not step.
- `j` / `k`, `gg` / `G`, `{` / `}`, `h` / `l`: as now; the card's heading is one option and its
  drawn rows are the next ones. A click on a tab does what `<` `>` do.
- `a`: the chosen tab's add (Meetings: + Meeting, Questions: + Question, Decisions: + Decision,
  People: + Person, Notes: + New Note, Files: + Add File, Status: Log Status, Projects:
  + Add Project; Portfolio: none). It runs the section's `base` action as now
  (`tabActions.add(section.base ?? section.key)`).
- `r` on a question row: Answer… (unchanged, `second`). `m` on the Files tab: its menu.
  `x`, Space, `e`, `d`, `t`, Enter on rows: unchanged, per the row.
- The `?` help for `<` `>` reads "the previous / next tab of the card or task list the cursor is
  in"; no other key text changes.
- `selectNote(id)` (the cursor onto a note's row) finds only drawn rows; a note in an unchosen
  tab is not selected. (Default, approved by Tyson, 2026-11-29.)

### Icons (`static/js/ui/icons.js`, 074's style: 24 viewBox, no fill, currentColor stroke 2)
New names, chosen in the build within this list (default, approved by Tyson, 2026-11-29):
- `meeting`: a speech bubble `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`
- `decision`: a signpost `<line x1="12" y1="3" x2="12" y2="21"/><path d="M5 6h12l3 3-3 3H5z"/>`
- `question`: the existing one.
- `people`: two people `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`
- `notes`: the top bar's page `<path d="M6 2.5h8l4.5 4.5v14.5h-12.5z"/><path d="M14 2.5v4.5h4.5M9 12.5h6M9 16.5h6"/>`
- `files`: a paper clip `<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>`
- `projects`: the top bar's folder `<path d="M3 7.5a1.5 1.5 0 0 1 1.5-1.5h4.5l2 2h8.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15a1.5 1.5 0 0 1-1.5-1.5z"/>`
- `portfolio`: bars across time `<line x1="4" y1="6" x2="14" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="6" y1="18" x2="16" y2="18"/>`
- `status`: a pulse line `<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>`
The Weekly Digest is not a tab of its own (it is inside Status), so it gets no icon.

### Project dashboard (Figma `88:2868`)
- **Phases strip** (replaces the tall phase cards): one bordered row under the facts, one line:
  "Phases" (no count or "… is current" detail), then one compact pill per phase in date order —
  its name, its state chip (Done, "Current · week 1 of 2", Upcoming, Late, as now), its dates
  short ("9–20 Nov", "23 Nov – 4 Dec": no weekdays), "Tasks 3/8", and its slip only when it moved
  later, "+2 d" in danger (earlier or unmoved: nothing). The pill's tooltip keeps the full slip
  text and the next milestone that the old card showed ("Build: +2 d, moved 1× · Next: API frozen
  · Wed 2 Dec · Enter opens"). The current phase's pill is lit, as the current card was. Then, on
  the right, + Phase, Apply Plan Template… (not on an archived project) and Gantt (only with a
  phase), as now. With no phases: "No phases yet" in the pill's place. More pills than fit: the
  pills scroll sideways inside the strip, never wrap; `h` / `l` move the pill cursor and keep it
  in view (as the cards do now). Enter on a pill opens its phase. (Figma; layout details default,
  approved by Tyson, 2026-11-29.)
- **Left lane: Tasks alone** (`openTasks`), taking the whole lane's height (Tyson, 2026-11-29:
  Open Questions leaves the left lane and joins the right card).
- **Right lane: one tabbed card** (`projectCard`): **Meetings · Questions · Decisions · People ·
  Notes · Files** (Tyson, 2026-11-29).
  - Meetings (`nextMeetings`): the next one still to come leads "Next", the last one ended leads
    "Last", then the earlier ended ones, newest first, each with its day chip and "n attending"
    (Figma). Count: every live meeting on the project. Footer "n in all · History ↗" (Meetings).
  - Questions (`projectQuestions`): open ones; footer "n answered · History ↗" (Answered), as now.
    The separate "Answered Questions" item (`projectAnswered`) goes: the footer replaces it.
  - Decisions (`latestDecisions`): every live decision, newest first (no longer only the latest
    3: the tab scrolls); footer "n in all · History ↗" (Decisions). (Default, approved by Tyson,
    2026-11-29.)
  - People (`projectPeople`), Notes (`notes`), Files (`files`, its `···` menu): rows as now.
- The foot's "Nothing yet:" line goes from the project's dashboard: Tasks and the card each show
  their own empty line (`emptyLine: "foot"` is dropped from the project and phase layouts).

### Area dashboard (Figma `90:2964`)
- **Wide card** (`areaProjects`): tabs **Projects · Portfolio**, at the set height (`--card-cap`),
  its rows scrolling inside, the columns row (Name, Health, Latest Status, Updated, Next
  Milestone, Open) staying put on Projects. + Add Project on Projects; nothing on Portfolio.
  Projects count: live projects; Portfolio: no count. Opens on Projects.
- **Left lane: Tasks alone** (`tasks`, its task tabs as now), the whole lane's height. "Where I
  Am" and Open Questions leave it (into the card below); the 077 known limit (the Act lane
  scrolling at 730 px) goes with them.
- **Right lane: one tabbed card** (`areaCard`): **Meetings · Status · Questions · Decisions ·
  People · Notes · Files** (plan, Tyson, 2026-11-29; Questions joins as on the project).
  - Meetings (`meetings`, its projects' too): rows in the project card's style — "Next", "Last",
    then earlier ones newest first, upcoming ones after Next soonest first, "on {project}" where it
    is a project's (Figma). No footer: an area has no History page.
  - **Status** (new `areaStatus`, base `where`): the latest statuses as "Where I Am" lists them
    (the newest boxed, two older, "History (n)" past three), **then the Weekly Digest's text**
    under a "Weekly Digest" subheading line (not a cursor stop), the digest row as now (Enter on
    it copies it). Copy Weekly Digest in the head copies the same text (Tyson, 2026-11-29). With
    no status logged: one quiet line "Nothing logged yet", then the digest. `a` / + Log Status
    logs a status. No count.
  - Questions (`questions`): open ones first, oldest first, then answered ones muted (as the
    area's Questions list them; an area has no History page, so answered ones stay here).
    Count: open ones. The area's Open Questions and Answered Questions sections leave the
    dashboard. (Default, approved by Tyson, 2026-11-29.)
  - Decisions (`decisions`), People (`people`), Notes (`notes`), Files (`files`): rows as now.
- The area's "Nothing yet:" lane line goes: every card shows its own empty line.
- The area's text band (`dashboard.js`) is unchanged.

### Phase dashboard (Figma `92:3133`)
- **Left lane: Tasks over Milestones**, as now (Tasks the main card; Milestones capped).
- **Right lane: one tabbed card** (`phaseCard`): **Meetings · Decisions · Questions · Files**
  (`phaseMeetings`, `phaseDecisions`, `phaseQuestions`, `phaseFiles`). Meetings in the project
  card's Next / Last / earlier style; no footers (a phase has no History page).
- The "Nothing yet:" foot line goes: Tasks, Milestones and the card each show their own empty
  line, so an empty phase shows its lanes, not a blank page.

### Person dashboard (Figma `91:3070`): only the differences
077 already makes every card scroll inside. What still differs from the frame:
- **Notes and Together are two cards**, one over the other with the lanes' gap between them,
  each with its own border (now: one card with a rule between). Notes keeps its height (capped);
  Together takes the rest of the right column and scrolls inside; Archived unfolds inside
  Together, as now.
- **Backlinks' caption** ends with "· Archived n in Together" when the person is on archived
  hubs (n > 0): "Every note that links or @mentions Ada, newest first · Enter opens · Archived 2
  in Together".
- **They Owe Me** shows "Delegate any task with d; it lands here." as a quiet caption at its foot
  when it has rows too (now only as its empty line).
- Keys, the head and the top row of cards are unchanged.

### Under 1100 px wide
The lanes stack (077); a tabbed card is full width, capped at 20rem like any stacked card, its
tabs and heading staying put and its rows scrolling. The Phases strip still scrolls sideways.

## Data
None. No table, column or migration. Trash, restore, archive and purge are unchanged: a trashed
meeting, decision, question, note or file leaves its tab and its count at the next draw, and a
restored one comes back.

## API contract
None: no route changes. Every count and row comes from the data the page already loads
(`/api/notes`, `/api/meetings`, records, files, status logs, plan). `integrate` is false.

## Files
- Frontend lane:
  - `static/js/hubs/hub-sections.js`: a tabbed-card entry in `DASHBOARD_LAYOUT` lanes
    (`{ card: "projectCard", tabs: [...section keys] }`), the new layouts for project (`wide:
    ["phases"]`, `act: ["openTasks"]`, `know: [projectCard]`), area (`wide: [areaProjects]`,
    `act: ["tasks"]`, `know: [areaCard]`) and phase (`know: [phaseCard]`), no `emptyLine: "foot"`
    on project and phase; an `icon` (and `tone: "info"` on question sections) and a
    `count(rows, ctx, owner)` per tabbed section; the new `areaStatus` section; the Next / Last /
    earlier meeting rows (`nextAndLast` grown into one helper used by `nextMeetings`, `meetings`
    on the area card and `phaseMeetings`); `latestDecisions` lists every live decision;
    `projectAnswered` removed; `dashboardFor` resolves card entries.
  - `static/js/hubs/hub-page.js`: draws a card entry as one drawn section (the chosen tab's
    fields plus `card: { key, chosen, tabs: [{ key, label, icon, count, tone }] }`), works out the
    opening tab (remembered, else the Questions/Decisions rule, else the first), `chooseTab` for
    cards; rows computed for every tab (for the counts).
  - `static/js/hubs/hub-panel.js`: draws a card's heading as its tab row plus the chosen tab's
    add / menu / tools; `nextTab` / `previousTab` step a card's tabs where the cursor's section
    has `card` (task tabs keep precedence where the section has `tabs`); `.hub__section--card`.
  - `static/js/hubs/hub-folds.js`: `chosenTab(folds, hubId, section, tabs = TASK_TABS)` takes the
    tab list it validates against; `tabKey` unchanged.
  - `static/js/tasks/task-tabs.js`, `static/js/tasks/task-groups.js`: `taskTabs` (or a new general
    `static/js/ui/tab-row.js` that it wraps), `badgeTone`, `tabName`, `stepTab`, `openingTab`
    take any list of tabs, `{ key, label, icon, tone? }`; a count of `null` draws no badge and
    no faint icon.
  - `static/js/ui/icons.js`: the new icons.
  - `static/js/hubs/phase-cards.js`, `static/js/plan/phase-state.js`: the compact pill strip
    (short dates, "+n d" slip, tooltip).
  - `static/js/hubs/hub-keys.js`: the `<` `>` help text.
  - `static/css/dashboard.css`, `static/css/hub.css`, `static/css/ui.css`: the card's tab row in
    its heading; the 077 floor rules that name `.task-tabs` also cover the card's tab row; the
    strip; the tabbed card as the lane's main card. `static/css/person-cards.css`: Notes and
    Together as two cards.
  - Tests: `tests/js/test_tabbed_cards.js` (new: layout resolution, opening-tab rule incl.
    remembered and stale keys, counts, `<` `>` wrap, add follows the tab, trashed rows leave the
    count), `tests/js/test_icons.js` (new names), `tests/js/test_task_tabs.js` (general tabs,
    null counts), `tests/js/test_phases.js` (strip), `tests/js/test_hubs.js`,
    `tests/js/test_person_backlinks.js` (caption), `tests/js/test_dashboard_fit.js` (project,
    area, phase, person at 1536×730 and 1000 px with the new layouts), `tests/js/test_key_hints.js`
    if the help text is checked there; `tests/js/index.html` imports the new test file.

## Acceptance checks
Sample data from `tools/demo_data.py`, plus rows added through the API where a check says so.
Page size 1536×730 unless it says 1000 px.
1. Project "Customer portal v2": no phase card blocks; one Phases strip line with a pill per
   phase (name, chip, short dates, "Tasks n/n"), the current one lit, + Phase, Apply Plan
   Template… and Gantt on the right. A phase moved 2 working days later shows "+2 d" in red.
2. The left lane holds Tasks only, its card running to the foot of the page; there is no Open
   Questions card and no "Nothing yet:" line anywhere on the page.
3. The right lane is one card whose tab row shows six icon tabs in this order: Meetings,
   Questions, Decisions, People, Notes, Files; each tooltip reads "Name · n"; a tab with 0 is
   faint with no badge; Questions' badge is blue.
4. With 1 open question and no remembered choice, the card opens on Questions; answer it (`r`,
   Answer…) and the card shows Decisions after the redraw. With no open question it opens on
   Decisions.
5. Choose Meetings by click, reload: Meetings is still chosen; localStorage
   `paradigm.hub.folds` holds `"tab:<projectId>:projectCard": "nextMeetings"`, and a new open
   question does not move the card off Meetings. Set that key to `"bogus"` by hand and reload:
   the card opens by the Questions/Decisions rule.
6. With the cursor in the card, `>` steps Meetings → Questions → … → Files → Meetings, `<` the
   other way; the cursor lands on the chosen tab's first row (its heading when empty). With the
   cursor in Tasks, `<` `>` still step the task tabs.
7. `a` on each tab opens that tab's add: Meetings a new meeting, Questions a new question,
   Decisions a new decision, People add a person, Notes a new note, Files add a file; the
   heading's button label changes with the tab. `m` on Files opens its file menu.
8. Meetings tab: "Next" and "Last" lead the first two rows, then earlier meetings newest first;
   footer "n in all · History ↗" opens History on Meetings. Questions' footer "n answered ·
   History ↗"; Decisions lists all live decisions with "n in all · History ↗".
9. Many rows: add 30 meetings and 30 decisions to the project; the page does not scroll
   (`document.scrollingElement` and the main scroller have no vertical overflow); the card's rows
   scroll inside, its tab row and footer stay visible; `j` past the visible rows scrolls the card,
   not the page.
10. Trash one of those decisions: the Decisions count drops by one and its row is gone; restore
    it from the Trash: it is back.
11. Area "Team": a wide card with tabs Projects (live count) and Portfolio; Projects shows the
    table with its column row, capped in height, its rows scrolling with 12 projects added;
    Portfolio shows the bars; + Add Project shows only on Projects.
12. Area: the left lane is Tasks alone; the right card's tabs are Meetings, Status, Questions,
    Decisions, People, Notes, Files. Status lists the latest statuses, then a "Weekly Digest"
    line and the digest text; Enter on the digest copies it (status line says so); Copy Weekly
    Digest in the head copies the same text; `a` on Status opens Log Status.
13. Area with no status logged: Status shows "Nothing logged yet", then the digest.
14. Area Questions tab: open questions first, answered ones muted after; the count is open ones;
    the card opens on Questions while one is open, on Decisions otherwise.
15. Area at 1536×730 with the sample plus 12 projects, 20 tasks and 20 meetings: the page does
    not scroll, and neither lane scrolls as a whole (only cards' rows do).
16. Phase "Build": Tasks over Milestones on the left; one card on the right with Meetings,
    Decisions, Questions, Files. A phase with no tasks, milestones or anything else shows the
    two left cards and the right card, each with its own empty line, and no "Nothing yet:" line.
17. Person "Ada Park": Notes and Together are two separate cards in the right column; Together
    takes the rest of the column. Archive a hub she is on: Backlinks' caption ends "· Archived 1
    in Together". They Owe Me with a delegated task shows the "Delegate any task with d; it lands
    here." caption under its row.
18. Person with 40 backlinks and 10 hubs: the page does not scroll; Backlinks and Together each
    scroll inside.
19. Archived project: the card's tabs still switch and show rows; Apply Plan Template… is not
    on the strip.
20. At 1000 px wide: the lanes stack and the page scrolls; the tabbed card is full width, capped
    (about 20rem), its tab row visible and its rows scrolling; the Phases strip is one line and
    scrolls sideways when its pills don't fit (add 8 phases).
21. The note window of the same project still shows its sections (Questions, Decisions, …) as
    before, with no tabbed card.
22. The `?` all-keys dialog's `<` `>` lines speak of "the card or task list"; no console errors
    on any of these pages.

## As built
Built as planned, frontend only, no API or data change (the API contract "None" holds).
Where it differs from the plan or the fix rounds added to it:
- **No `static/js/ui/tab-row.js`:** `tasks/task-tabs.js` takes any list of tabs itself
  (`{ key, label, icon, tone? }`, a `null` count: icon alone, no badge, never faint;
  `badgeTone(key, tab)` uses the tab's own tone first).
- **New pure module `static/js/hubs/tabbed-card.js`:** `tabCount`, `cardTabs` (each tab's
  icon, tone, count and `kind`, the section's `base`) and `openingCardTab` (remembered, else
  Questions/Decisions by `kind`, else the first). `hub-page.js` and `hub-panel.js` use it.
- **Layout entries** are `{ card, tabs }` in `DASHBOARD_LAYOUT`, resolved by `dashboardFor` to
  `{ key, card: true, tabs: [sections] }`; project, area and phase layouts set
  `emptyLine: "none"` (rather than only dropping `"foot"`), so no "Nothing yet:" line is drawn.
- **The area's Meetings tab is a new section, `areaMeetings`** (not the area's `meetings`), so
  the Upcoming / Past Meetings sections elsewhere are unchanged. Questions tabs carry
  `tabLabel: "Questions"` while their section label stays "Open Questions".
- **Phases strip has no heading:** it is drawn by `hub-panel.js` `strip()` as one option (its
  label, the pills, its buttons), so it does not fold and `z` does nothing there.
  `static/css/phase-cards.css` holds the pills.
- **Cancelled meetings never lead** (fix round 1): `nextAndLast` gives Next to the first
  meeting still to come that is not cancelled and Last to the latest ended one that is not;
  cancelled ones stay listed and counted with "cancelled" in their detail.
- **The cursor stays in the card when it switches tabs on its own** (fix round 1): after
  answering the last open question, `againIndex` falls back to the first option of the same
  card (matched by `section.card.key`), not to the top of the page.
- **An area's meeting titles win over their detail** (fix round 2): the area's Meetings tab is
  left out of the dashboard rule that keeps "n attending" at full width, since "on {project} ·
  n attending" squeezed titles to a letter; the general row rule applies (the title keeps
  min(50%, 8rem), the detail is cut with "…"). Project and phase Meetings tabs keep the old
  rule. Not yet re-checked in a browser at 1400 px.
- The area's lanes' floor under the Projects card dropped from 29rem to 16rem (each lane holds
  one card now).
- An area's Status with nothing logged shows a quiet "Nothing logged yet" line (not a cursor
  row of its own), then the "Weekly Digest" subheading and the digest row.
- Browser checks: `a` on a Files tab calls `/api/file/pick`, which opens the server's own
  desktop file dialog; drive it only expecting that window.
- Tests: `tests/js/test_tabbed_cards.js` (new), plus `test_history.js` and
  `test_templates_area.js` updated for the new layouts; `tests/CLAUDE.md` says fourteen icons.

## Not in this feature
- Phase History pages, and footers with History ↗ on area or phase cards (Figma shows them; no
  History page exists for an area or phase).
- The person dashboard's head (Next 1:1 "Before that" line, the Archive button's place) and any
  person key change.
- The Gantt items of this batch (080–084) and Today (079).
- A tabbed card in the note window's sections sheet.
- Changing the area's text band, the project head, or the task tabs' own behaviour (074).
