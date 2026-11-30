# Hubs, resources and pages

How the app behaves. Kept up to date by each feature that changes it.

- PARA hubs: only top-level notes are hubs, and only projects and areas (`notes.kind`:
  project, area; NULL is the Inbox). `:project` etc. on a nested note moves it to the top;
  moving a hub under a note unfiles it. Groups never appear in paths or links, and top-level titles stay unique.
  The People and Meetings pages have New Person / New Meeting buttons (`a` too), and so does
  each landing page (below): a new project, area, resource, ... or person. Neither window has a
  tree since feature 054 (Tyson, 2026-11-28): the main window's top bar has an icon per group
  (`navigation.md`: Top bar and palette), and the palette finds notes.
- Landing pages (Tyson, 2026-11-28; feature 045; Figma `58:1016`; `static/js/pages/landing-page.js`,
  `landing-model.js`): the main window's top-bar icons open Inbox (`&inbox`), Projects
  (`&projects`), Areas (`&areas`), Resources (`&resources`) and Archive (`&archive`); the
  top bar's Templates icon opens the Templates area's dashboard since feature 060 (an old
  `&templates` URL goes there). Each is a list page in the People and
  Meetings pattern (Tyson, 2026-11-28): a title, filters, "Filter by name", a New button and a
  table with one focus stop and its rows as a listbox. No help line under the list and no `/`
  cap in the filter box (Tyson, 2026-11-28; feature 069): `/` still moves into the filter, and
  the key-hint bar and `?` list it; an empty page's text stays. `Enter` opens a row, `a`
  is New, `/` searches, `j`/`k`/`gg`/`G` move, `h` does nothing (no sidebar since feature 054), and `Esc` goes back
  to the note (with no note in the main window, to Today). An empty page says "Nothing here
  yet" over its New button.
  - Projects: Active · N / Archived · N (the top bar's Projects icon, `:projects` and the palette always
    open Active, Tyson 2026-11-28; Back keeps the segment it had); Name (phase under it),
    Health (chip), Next Due, Open Tasks, Last Status (logged … ago under it), Area; most at
    risk first (off track, at risk, nothing logged, on track, on hold), then by name; Archived
    by name only; Enter the dashboard; + New Project.
  - Areas: Name, Health, Projects (count), Open Tasks (its projects' too), Last Status; sorted as
    Projects; + New area.
  - Resources: its folders first (a folder glyph; Enter opens the folder's page), then the
    resources in no folder, each by name: Name, Notes (count), Linked folder; + New resource
    offers New Note… / New Folder…, and the focus comes back to the list when its menu or
    dialog closes.
  - Inbox: Note, Created, Links to (the hub its links point to most, `triage/triage-model.js`),
    newest first; Enter opens the note in the note window and Live; + New Note; `F` File All….
    Created is the note's `created_at`, which `/api/notes` gives each note since feature 045.
  - Archive: Name, Kind (Project / Area / Resource / Person chip), Archived On, by name; no New.
    An archived hub leaves Projects or Areas for Archive at the next draw, and `:restore` brings
    it back.
  The palette lists them under Pages, and they have commands of their own, typed in full:
  `:projects`, `:areas`, `:resources`, `:inboxed`, `:archived` (`:project`,
  `:area`, `:resource`, `:inbox` and `:archive` still file or archive the open note);
  `:templates` opens the Templates area.
- Resources (Tyson, 2026-11-22): plain notes sorted into folders, not hubs: no card, no
  sections but Tasks and Files, no meetings, records, people or OneDrive folders (a note
  holding those can't be filed as one). A folder is only a name (`resource_folders`); it
  nests, and holds top-level resource notes (`notes.folder_id`). Folders never appear in
  paths or links. The Resources landing page lists its folders, then the notes in none; Enter
  on a folder opens its page in the main window (New Note…, New Folder…, Rename…, Move…, Move to Trash…, then its contents). The
  Resources + and `a` on a folder offer New Note… / New Folder…. A resource's note menu has
  Move to Folder…. Trashing a folder trashes its folders and their notes; restoring a note
  brings its folders back.
- Archive: `:archive` on a top-level note archives it with everything under it (only
  `archived_at` on the top-level note; a note is archived when its top note is). It moves to
  the Archive group (last, folded by default; the Archive page in the main window) and keeps its kind and area link, so `:restore`
  (from any note inside) puts it back. Archived titles stay taken. Links into an archived hub
  still work but are drawn muted; no project goes into an archived area.
  `:archive` has no confirmation and no Undo; its message reads "\"{title}\" archived with N
  notes (Restore or :restore brings it back)".
- Archive and Restore buttons (Tyson, 2026-11-28; feature 070; Figma `73:2149`, `75:3575`;
  `static/js/hubs/archive-control.js`): the head of a whole project, area or person dashboard
  ends in **Archive** (on a project's, just before `···`), and the note window's bar has it,
  before Dashboard ↗, on a top-level project, area, resource or person. On an archived one it
  reads **Restore**. A click runs `:archive` / `:restore`: the page stays open and redraws, the
  button flipped. A nested note, the Templates area and a resource folder's page have no
  button (folders are not notes and can't be archived). A refusal from the server shows its
  message and changes nothing. On the Archive page every row ends in **Restore**, and `r`
  restores the cursor's row: the row leaves the list, the cursor goes to the row now in its
  place, and the message reads "{title} is back in Projects" (or Areas, Resources, People,
  Inbox). The page has no footnote (feature 069 took the landing pages' help lines away):
  the rows' Restore buttons and the hint bar's `r` show the way back.
- Pages: the open note is laid out as a page (`static/js/hubs/`). A card under the breadcrumb
  shows what it is and changes it (a project: kind ▾, status ▾ Active / On Hold, due date ✎,
  area ✎, People, Next meeting; an area: live / on hold projects, people; a meeting: date,
  hub, Attendees; a person: details ✎; a record: state, date, people, From). Every text box
  has a label (`fields.js`: a project's Outcome, an area's Purpose, a meeting's Agenda over
  its Notes, a decision's Why, a question's Answer, else Notes) with a hint while empty.
  Under the text, a hub, person or meeting has sections (`hub-sections.js`, each kind's
  order in SECTION_ORDER; a project: Questions, Decisions, Notes, Meetings, People; an area:
  Projects first; a meeting: Questions, Decisions; a person:
  Active, Archived (folded), Backlinks). In the note window (Tyson, 2026-11-23) the text
  fills the window down to a one-line bar naming every section with its count ("Tasks 3
  (1 late) · Files 2"; empty ones muted; none: no bar); the sections slide up from it over
  the lower half of the text: a click on the bar, Tab out of the text onto it, or `:hub`.
  Escape, the bar, its ✕ or the focus back in the text close it; it stays open under its
  dialogs, menus and pickers; another note opens with it closed. The main window's dashboard
  is unchanged. Tab or `:hub` reaches the sections: one focus stop, headings fold (Enter or `z`, remembered per kind); every
  section shows all its rows (no "Show All" since feature 077: a long one scrolls inside its
  card, below); its keys live in `static/js/hubs/hub-keys.js`. Each
  section that can grow has an add button (`add` in its row, and the `a` key); rows that are
  links have Role… / Remove (`r`, `x`); an open question has Answer… (`r`). New record types
  become new rows in `hub-sections.js`. `:inarea {area}` puts a project in an area; a note
  that stops being a project or area loses the link.
- Card controls: what the card shows can be changed there: a hub's kind (▾), a project's
  status (▾) and due date (✎; red once overdue) and area (✎, a picker) and people (+ Add
  Person), a person's details (✎), a meeting's date and time and attendees, a record's date,
  a question's state (▾: Answer…, answered today / on a day, reopen), and the people on a
  record (× and + Add Person). The person dialog adds someone new to People only when its
  button says "Add New Person".
- Dashboards (2026-11-22): a project's or area's head (name at `--fs-2xl`, health, Outcome or
  Purpose on one line, buttons), the card under it as its meta row, a project's Plan strip
  (the Phases row since 2026-11-28, one strip since feature 078, next bullets; always there on a
  project: with no phases, "No phases yet", + Phase and Apply Plan Template…);
  the text box only when the text runs past its first line. The full Gantt is its own page,
  `&plan` (`gp`, or Gantt on the Phases row; Escape back). A project's dashboard is laid out as in
  Figma since 2026-11-27 (next bullet); an area's and a phase's since feature 078 (Tabbed cards,
  below).
- Dashboards fit the window (Tyson, 2026-11-29; feature 077, Figma Fit row `88:2868`,
  `90:2964`, `91:3070`, `92:3133`, `92:3498`): from 1100 px wide a project's, an area's (the
  Templates area's too), a phase's and a person's dashboard, and Today, never scroll the page
  down; at 1536×730 (1080p at 125%) they fit. The head (name, status line, facts, the card, a
  project's Phases strip) keeps its natural height at the top; the lanes fill the rest.
  - In a lane the main list card (Tasks on a project, area or phase; Backlinks on a person; Up
    Next on Today) takes the height the others leave, never less than about half a tall lane;
    the others keep their own height up to about 3 rows (14rem) and scroll past it. A lane with
    no main card shares its height among its cards. A card gives way only down to a floor: one
    of a row or two keeps its height, a longer one (or one tall block of text, such as an
    area's Weekly Digest) keeps its heading, tabs, footer and about two rows. A folded card is
    its heading alone.
  - Inside a card the heading, the task tabs, the columns and the footer stay put; only the
    rows scroll, as the People list and the Week tray do. A scrollbar shows only where a card
    overflows: a project with 2 tasks shows none. Show All is gone: every card shows all its
    rows.
  - When even the cards' floors don't fit, the lane scrolls inside itself as a last resort; the
    page still never does. Accepted by Tyson for projects (2026-11-29) until the Fit items that
    follow; since feature 078 each project, area and phase lane holds one card (or Tasks over
    Milestones), so the known cases (a project's open questions under a tall Phases row, an
    area's Act lane at 730 px) are gone.
  - An area's text is a band under the head, its body scrolling under its label and Edit ↗
    (no more Show More / Show Less fold); on a short window it gives way to the lanes, down to
    a few lines. An area's Projects card over the lanes keeps a set height (`--card-cap`), its
    rows scrolling under its tab row and columns (feature 078).
  - A person: the top row of cards (They Owe Me, I Owe, To Raise) shares one height (168 px),
    each scrolling inside; Backlinks takes the rest; Notes keeps its height (capped); Together,
    its own card under it since feature 078 (people.md), takes the rest of the right column.
  - Today: each column fills the height; the day's timeline, Up Next's rows (under its heading
    and tabs), Projects and the Inbox scroll inside their parts.
  - Keys: `j`/`k` onto a row out of view scroll its card (and the lane, when it scrolls),
    never the page; `k` back to a card's first row scrolls its rows to the top, so a subheading
    over it shows. A redraw of the same note keeps each card's scroll; another note's dashboard
    opens with its cards at the top, its first task in view.
  - Under 1100 px the lanes stack and the page scrolls; each card is capped (20rem) and
    scrolls inside. `static/css/dashboard.css`, `static/css/today.css`,
    `static/js/ui/rows-scroll.js`.
- Tabbed cards (Tyson, 2026-11-29; feature 078, Figma Fit row `88:2868`, `90:2964`, `92:3133`;
  main window only, the note window's sections are unchanged): one card holding several
  sections behind a row of tabs, only the chosen one drawn. A project's right lane (Meetings ·
  Questions · Decisions · People · Notes · Files), an area's right lane (Meetings · Status ·
  Questions · Decisions · People · Notes · Files) and its wide card (Projects · Portfolio), and
  a phase's right lane (Meetings · Decisions · Questions · Files) are each one tabbed card.
  - Heading: the tab row (`role="tablist"`) where a card's label and count sit, then the chosen
    tab's add button, its `···` menu (Files) and its tools on the right. Each tab is an icon
    with a count badge, as 074's task tabs (Tyson, 2026-11-29): neutral, Questions info (blue);
    a tab with 0 is faint with no badge and can still be chosen; Status and Portfolio have no
    count (icon only, never faint). Tooltip and `aria-label` "Meetings · 7" (no count:
    "Status"). Icons in `ui/icons.js`: meeting, decision, question, people, notes, files,
    projects, portfolio, status.
  - The add button and `a`, the `···` menu and `m`, the rows, the empty line ("No decisions
    yet") and the footer follow the chosen tab. The card is always drawn, even with every tab
    empty, and there is no "Nothing yet:" line on a project's, an area's or a phase's
    dashboard: each card shows its own empty line (Tyson, 2026-11-29).
  - Opening tab: a remembered one wins; else a card with Questions and Decisions opens on
    **Questions while any question is open, else Decisions** (Tyson, 2026-11-29), worked out at
    each draw, so answering the last open question moves an unchosen card to Decisions and the
    cursor stays in the card; else the first tab. A stored key that is not one of the card's
    tabs counts as none; a remembered tab gone empty stays chosen. Remembered per hub in
    `paradigm.hub.folds` as `tab:<hub id>:<card>` (`"tab:13:projectCard": "latestDecisions"`).
  - Keys: `<` `>` anywhere in the card (heading or a row) step its tabs, wrapping round (in
    Tasks they step the task tabs as before); the cursor goes to the chosen tab's first row, or
    the heading when it has none; a click on a tab does the same; a folded card does not step.
    `z` (or Enter) on the heading folds the whole card (`"project:projectCard"`). `j`/`k`, `{`
    `}`, `h`/`l` as before; `selectNote` finds only the chosen tab's rows. `?` reads "the
    previous / next tab of the card or task list the cursor is in".
  - Size: in a lane it takes the lane's height, only its rows scrolling; the area's wide card
    keeps `--card-cap` (14rem). Under 1100 px it is full width, capped at 20rem.
  - Meetings tabs (project, area, phase): "Next" (the next one still to come) and "Last" (the
    last one ended) lead, then the earlier ended ones newest first, then the rest to come
    soonest first, each with its day chip and "n attending" (an area's project meetings "on
    {project} · n attending", where the title keeps its width and the detail is cut). A
    cancelled meeting never leads: it stays listed and counted, "cancelled", among the others.
  - An area's Status tab: the latest statuses as "Where I Am" listed them (the newest boxed,
    two older, "History (n)"; none: a quiet "Nothing logged yet"), then a "Weekly Digest"
    subheading line and the digest (Enter copies it; Copy Weekly Digest in the head copies the
    same text); `a` logs a status. An area's Questions tab: open ones first, oldest first, then
    answered ones muted; its count the open ones. An area's Meetings, Questions and the phase's
    tabs have no footers (no History page). `static/js/hubs/tabbed-card.js`,
    `static/js/hubs/hub-page.js`, `static/js/hubs/hub-panel.js`.
- Project page (Tyson, 2026-11-27; Figma "Project"; where Figma and the old page differ, Figma
  wins): a project's dashboard in the main window shows now and next, this week on.
  - Head: the name (`--fs-xl`), under it the health chip ("On Track" success, "At Risk"
    caution, "Off Track" danger), the last status log's text and "· 7 d ago" (none: "No status
    yet · S to log"), then " · **Outcome:** <the text's whole first line>" (Tyson, 2026-11-29;
    feature 075; Figma `88:3320`): quiet, one line, cut with an ellipsis (it gives way before
    the status text), the whole line in its tooltip; a click or `e` edits it in the note window;
    "Outcome: none yet" muted while empty; with no status it has its own line under the name.
    The rest of the text is not on the dashboard. On the right Log Status, Open in Note
    Window ↗, History and ··· (no key caps in them since feature 071, Tyson, 2026-11-29: `S` and `g h` still work,
    and the tooltips name them; the note menu, which on a project in the main window also has Area… and Put on Hold /
    Make It Active, since the card is gone). A dialog or menu opened from the head or the facts
    row gives the focus back to the page's list on Esc or Cancel, not to the button.
  - Facts row (small caps labels over values; empty "—"): DUE "Fri 11 Dec · in 15 days" (with
    no Due set and open steps on the Gantt, the forecast: "~ Thu 24 Dec (forecast)", feature 081,
    tasks.md Gantt forecast; still the Change the due date button), NEXT
    MILESTONE "Pilot go-live · Mon 7 Dec" (a milestone past its day and not ticked done stays
    next, with "· 2 days late", as Due says it), AREA, TIME CODE. No PEOPLE there (Tyson,
    2026-11-28): a project's people are in the People section of the right column, and its
    + Person (`a` on it) is the page's way to add one. An area's head is unchanged. The card
    ("Project ▾ · Active ▾ · due … · Area") is not drawn here.
  - Phases strip (Tyson, 2026-11-29; feature 078, Figma `88:2868`; it replaced the phase cards
    row of 2026-11-28, which replaced the Plan strip): one bordered line across both columns
    under the facts: "Phases" (no count), then a compact pill per phase in date order, its
    name, its state chip (Done success, "Current · week n of m" info, Upcoming neutral, Late
    danger), its dates short ("9–20 Nov", "23 Nov – 4 Dec"), "Tasks done/total" (tasks on the
    phase note and its milestones, subtasks not counted) and "+2 d" in danger only when it
    moved later; the tooltip keeps the full slip and the next milestone ("Build: +2 d, moved
    1× · Next: API frozen · Wed 2 Dec · Enter opens"). The current pill is lit. On the right
    + Phase, Apply Plan Template… (not on an archived project) and Gantt (the tooltip keeps
    "(g p)"). Pills that don't fit scroll sideways, never wrap. `j`/`k` reach the strip as one
    row, `h`/`l` cross its pills (keeping the pill in view), Enter opens the phase's
    dashboard. The strip has no heading, so it does not fold. With no phases: "No phases yet",
    + Phase, Apply Plan Template…, and no Gantt tool (feature 071; `g p` still opens the
    chart).
    Project Tasks stay project-wide; a task in a phase starts its meta text with the phase's
    name ("Build · …").
  - Two columns, about 3fr / 2fr, stacked under 1100 px (feature 054). Left: Tasks alone
    (Tyson, 2026-11-29; feature 078), the lane's whole height ("n open", + Task; open
    tasks only, under the task groups' subheadings and tabs (tasks.md), with no late chip, no estimate
    and no "placed" (Tyson, 2026-11-28; feature 057): the detail is "1/2 subtasks", an archived
    note's task says "archived"). Right (no Outcome card since feature 075: it is a line in
    the head; the text box is not drawn): one tabbed card (Tyson, 2026-11-29; feature 078,
    above): Meetings (every live meeting, Next and Last leading), Questions (open ones, "asked
    22 Nov · 4 d"), Decisions (every live decision, newest first, each a day chip and its title;
    same-day ones the later note first, the order History uses, Tyson, 2026-11-27), People
    (role · n waiting / n owed), Notes and Files. "Where I Am" folds into the head; its entries
    are History's Status rows.
  - Footers, each with History ↗ opening History on that section's tab: Tasks "Open and
    upcoming only · n done", Questions "n answered", Meetings "n in all", Decisions "n in all".
    The counts are History's own tab counts (done subtasks count). A section with no rows but a
    footer count (every task done) stays in its column.
  - No "Nothing yet:" line since feature 078: Tasks and the card each show their own empty
    line, and the Answered Questions item went (Questions' footer opens History on Answered).
  - Keys (HUB_KEYS): `n` a new task (project only), `S` Log Status (`L` until 2026-11-28, when
    `L` became forward a page: navigation.md; Tyson, 2026-11-28), `e` edits the Outcome (on a
    task it edits the task; feature 075),
    `g h` History (project only), `g p` Gantt, `t` a phase or milestone's date history
    ("timeline"; it was `h`, 2026-11-28; feature 039). Hint bar: `j k` move, `h l` columns, `Space` done, `n` new
    task, `d` delegate, `S` log status, `e` edit outcome, `g p` Gantt, `f` follow, `?` all keys.
- Phase dashboard (Tyson, 2026-11-28: project-like; Figma `65:1903`): a phase opens in the main
  window as a dashboard, as a project does (`isDashboard`, `DASHBOARD_LAYOUT.phase`).
  - Crumb Projects › {project} › {phase}. Head: the name, its state chip, "dates · Tasks
    done/total done", the slip, then " · Outcome: <first line>" as a project's (Tyson,
    2026-11-29; feature 075); Mark Phase Done (Reopen Phase when done), Open in Note
    Window ↗, ‹ {previous} and {next} › (the project's phases before and after; the first phase
    has no ‹, the last no ›). No key caps in them since feature 071: `c`, `[` and `]` still work. Facts:
    PROJECT (a link), START, END ("(was …)" when it moved), NEXT MILESTONE.
  - Left: Tasks (the tasks on the phase note and its milestones, under the task groups'
    subheadings and tabs as every task list (tasks.md; features 057, 065); + Task / `n` adds one on the
    phase) over Milestones (◆, the day, "was …" when moved; Space
    reached, `t` date history, + Milestone). Right (no Outcome card since feature 075; `e` edits
    it): one tabbed card since feature 078 (Tyson, 2026-11-29): Meetings (Next, Last, then the
    rest), Decisions, Questions and Files
    under the phase note, whose + buttons make them under the phase (meetings, decisions and
    questions in one request with `phase_id`). No "Nothing yet:" line: an empty phase shows its
    two left cards and the card, each with its own empty line.
  - Esc and the crumb go back to the project. Hint bar: move, done, new task, delegate, phase
    done `c`, prev/next phase `[ ]`, Gantt `g p`, all keys. No status log, health or History of
    its own: `S` and `g h` are not bound there.
  - State: Done once `done_day` is set (`c`, the head button or `:phase done`, which sets it to
    today; again clears it; refused while the project is archived); else Late when its end is
    before today, Current from its start to its end, Upcoming before its start
    (`plan/phase-state.js`). A done phase's Gantt bar is in `chart/gantt-done`.
- History page (Tyson, 2026-11-27; Figma "Project history"; one per project): `&history=ID`,
  opened by `g h` on a project's page, the head's History button or a section's History ↗ (on
  that section's tab); `g h` anywhere else says `E: History is a project's`. The crumb reads
  "Projects › {Project} › History".
  - Bar: "{Project} · History", the tabs Everything, Meetings n, Done Tasks n, Decisions n,
    Answered n, and the search box "Search History" on the right (it read "Search history /"
    until feature 071; `/` still reaches it).
  - Rows grouped by week, newest first ("THIS WEEK · 23–29 NOV", then "16–22 NOV"; the year
    only when not this year's): the day ("Thu 26"), a kind chip, the title and a detail. Task
    done (success: "subtask of {parent}" or who it was delegated to), Meeting (info: "n
    attending · n tasks, n question captured"; still to come: left out), Decision ("from
    {meeting}"), Answered (the answer's first line), Status (the health's tone: "status log"),
    Milestone (info: its phase; dated by the day it was ticked done). Within a day and kind
    the later one comes first.
  - The latest 4 weeks with rows are drawn first; the next 4 as the list nears its foot, by
    scrolling or `j` past the last row, and again while the foot stays in view. Everything is
    already loaded: only the drawing is paged.
  - Keys (`static/js/history/history-keys.js`): `j` `k` move, Enter opens the row's meeting,
    decision, question or task page (Back returns to History), `1`–`5` a tab, `/` searches
    titles and details as you type (Esc or Enter back to the list; `/` again selects the old
    query, so typing starts afresh), Esc back to the project,
    `f` follow (navigation.md), `?` all keys.
- Templates area (Tyson, 2026-11-28; feature 060; Figma `66:1952`): one Area, **Templates**,
  holds every text template and every plan template. At start-up the app finds the top-level
  area titled "Templates" or makes one ("Templates area" when a non-area note has the title),
  records it (`special_hubs`) and gathers every plan template and top-level text template into
  it. It can be renamed, but not trashed, archived or moved while it holds templates ("Templates
  live here: move or delete them first"). The top-bar Templates icon and `:templates` open its
  dashboard (the icon lit there and on a plan template's page):
  - head: its name, "Area · every text and plan template lives here", **+ Text template**
    (a name, then the new template opens in the note window) and **+ Plan template** (a name,
    then its page);
  - left lane, Plan Templates n, by name: the name, "n working days · n phases · n blocks ·
    used by n projects" (or "used as a block in n"), and an outline line under it (its phases,
    then "then the {block} block"); Enter opens its page, `a` is + Plan template;
  - right lane, Text Templates n: the name, its first lines in faint mono, "used by n plan
    items" when some use it; Enter opens it in the note window, `a` is + Text template;
  - foot: "The area can't be trashed while it holds templates."
  Other areas no longer have a Plan templates section, and the Templates landing page is gone.
- Plan templates (in the Templates area): phases and milestones in
  working days from 0, each with standard tasks and subtasks; edited on their own page in
  the main window (a chart in days: drag; + Phase, + Milestone, + Block, + Task). "Apply Plan
  Template…" on a project's chart makes them from a start day, skipping weekends and the
  timesheet's holidays; the applied dates are the baseline; it never replaces anything.
  "Save as Plan Template…" turns a project's plan into one in the Templates area; templates keep one
  level of subtasks, so a subtask's own subtasks are left out (2026-11-26).
  - Scheduled template tasks (feature 061; Tyson, 2026-11-28): a template task can have a
    length in working days, a role name ('' = You) and an After (another task of the
    template); its line reads "· 3 d · Dev 1 · after X" and its dialog's Who offers You or a
    role name, not people. Apply makes each role by name in the project (reusing one of the
    same name), maps the Afters and works the dates out (tasks.md, Gantt scheduling); since
    feature 076 each applied task is a one-step story and its After a wait (tasks.md, Gantt
    stories); Save as
    Plan Template writes a role's name back, and a person's task as You. A role that is already
    filled in the project gives the task to its person, as Fill Role does (Tyson, 2026-11-29);
    an unfilled one keeps it on the role. Before the project's scope is finalized, the applied
    dates are its baseline and nothing is logged (tasks.md, Scope Finalized).
  - Plan blocks (Tyson, 2026-11-28: template inside template; feature 060): + Block asks for a
    Plan template (the others) and At day (a working day from 0); Enter adds, Esc cancels and
    the focus goes back to the button. A block is drawn as a dashed bar in the warning tone,
    kind "Block", its template's phases under it indented, faint and read-only; its card has
    At day, Open the template ↗ and Remove. Its length is its template's, and a template's
    length and counts include its blocks. On apply each block is expanded in place, shifted
    by its day, recursively. A block that would contain its own template, at any depth, is
    refused: "A template can't contain itself"; a plan template used as a block can't be
    deleted ("Used as a block in {names}").
  - Note from template (Tyson, 2026-11-28: fills the phase note; feature 060): a phase or
    milestone's card has Note from template ▾ (the text templates, or none), shown on the chart
    as "📄 {template}". On apply the new phase or milestone note's body is that template filled
    (`paradigm/templates/fill.py`, the twin of `fillTemplate`): `{{date}}` the item's start
    day as YYYY-MM-DD (Tyson, 2026-11-28: ISO everywhere), `{{title}}` the note's title,
    `{{time}}` the time of applying, `{{cursor}}` removed, and its `- [ ]` lines tasks of that
    note (indented ones subtasks). A trashed text template is skipped; deleting one clears it
    from the items. The page then says "Applied: 3 phases, 2 milestones, 11 tasks, 2 notes
    filled".
- Note templates (text templates): notes under the Templates area since feature 060 (+ Text
  template on its dashboard; no Templates group). "Insert
  Template…" (the note menu, `:template [name]`) puts one in below the cursor: `{{date}}`
  (the day, ISO "2026-11-24"),
  `{{time}}`, `{{title}}` filled in, the cursor at `{{cursor}}`, and its `- [ ]` lines become
  tasks of the note (indented ones subtasks). New Note… can start from a template.
- Insert Diagram… (Tyson, 2026-11-27; 038): `:diagram`, the note window's note menu and the
  right-click menu in its note text (beside Insert Table…; not in the main window or an agenda
  editor) open a picker: a filter box ("Type to filter · 36 types"), the types on the left
  (Most Used: Flowchart, Sequence, Gantt, State, Entity Relationship, Mindmap, Timeline; then
  All, every other type the vendored Mermaid draws, beta ones under their `-beta` keywords),
  each with its keyword; on the right the type's line and the exact block it inserts. `j`/`k`
  or Up/Down move while the box is empty (a `j`/`k` followed by a letter that starts a match
  types instead: "kan" finds Kanban, "jou" User Journey); typing filters by name or keyword;
  Enter inserts (with no match it stays open); Esc closes. The ```` ```mermaid ```` block goes
  in below the cursor line as one undo step (with the cursor on any line of a mermaid block,
  its fences included, after that block's closing fence and one empty line instead, or above
  its opening fence and one empty line when it has no closing fence; 042), the
  editor in insert mode at its first `‹blank›` (Sankey and Event modeling have none, since their
  parsers refuse `‹ ›`: at the end of the template's last line). Every blank holds a sample
  value that is valid there (`‹Start›`, `‹Alice›`). A blank reached (on insert, by Tab, or in a
  taken row) stays in the text, the cursor at its start: the first character typed replaces it
  whole, Backspace deletes it; a move, Tab or Esc leaves it as it is. Blanks not typed over are
  saved with their marks, and the page and `:export` draw `‹Start›` as `Start`,
  so a template left as inserted still draws (Tyson, 2026-11-28; not deleted on Esc). In a
  flowchart-like diagram (flowchart, ELK, agentflow, swimlane, mindmap, kanban, block,
  architecture) a label or a node's text Backspaced away is drawn as none: `B -->|| C` draws
  as `B --> C` and `A[]` as `A`, while the text keeps what was typed. Elsewhere, a title,
  section or name left empty is half-written Mermaid, and its error says so.
- Mermaid as you type (Tyson, 2026-11-27; 038), the note window's editor, insert mode, inside a
  ```` ```mermaid ```` block (its type is the first keyword line after `---` front matter and
  `%%` lines): a list under the cursor, headed with the type and place ("SEQUENCE DIAGRAM ·
  after a participant"), offers what can be typed there for that type (line starts; after a
  name the block uses, its edges, arrows and notes with the block's names, e.g. `NW->>DW:
  ‹message›`; flowchart directions after the keyword). It opens by itself as a word is typed at
  a line's start or after a known name, filtered by it; Ctrl-Space shows everything for the type
  and place. Up/Down move, Tab or Enter take the row, Esc closes it and stays in insert mode. On
  the block's first line, a keyword typed in full ("flowchart") opens nothing unless Ctrl-Space,
  so Enter starts a new line. At a blank nothing has been typed over yet, the list does not
  open by itself (Ctrl-Space still opens it), nor where a blank was just deleted or a row just
  went in, so Tab, Enter and Esc there are the editor's: one Esc leaves insert mode (042). In a
  flowchart, a node written with its shape and a space (`A[Again] `, any shape Mermaid draws,
  `A(((Again))) ` or `A@{ shape: rect } ` too, with or without `:::class`, or a class alone:
  `A:::warn `) offers its edges on Ctrl-Space (`-->`, `-->|‹label›| ‹node›`...), each going in
  after the node without replacing it; an edge's target with a shape (`B -->|yes| C[Do this]`)
  counts as one of the block's nodes, in any of those shapes (042). Tab in a mermaid block jumps
  to the next `‹blank›` (wrapping), left for typing to replace; with none left Tab does what it
  did. The status line shows the type while the cursor is in a block ("mermaid · sequenceDiagram · 2 participants").
  Outside a block nothing opens; `@` works outside fenced blocks, not inside them (044).
- Code highlighting (Tyson, 2026-11-28; 044): a fenced block is coloured by its language on
  dashboards, Live, the task page's notes, `:export`, and in the note window's editor as it is
  typed. Fence names, any case: `apex`, `soql`, `sosl`, `visualforce`/`vf`, `aura`/`html`/`xml`,
  `lwc`/`js`/`javascript`, `css`, `java`, `python`/`py`. Keywords (bold), types, strings, numbers,
  comments, annotations (`@isTest`, `@AuraEnabled`, `@api`, decorators), and in markup tags,
  attributes and expressions (`{!...}`, LWC `{prop}`); a `/* */` comment or a multi-line string
  stays coloured over its lines. Apex, SOQL and SOSL keywords ignore case; Apex built-in types
  count only capitalised (`Id`, `Date`, `List<…>`), so `id` and `date` as variables stay plain
  (052). A name after a member dot (`accMap.get`, `Database.update`, `Array.from`, `this.list`,
  the dot ending one line or leading the next) is plain, never a keyword or type, while the
  name before it keeps its colour; a spread or range (`...this`) is not a member dot (052). An
  Apex `[SELECT ...]` or `[FIND ...]` is coloured as SOQL or SOSL, whose keywords stay coloured
  after a dot too; `update accs;` stays a keyword. Plain code in such a block is body text, so the
  tokens stand apart (Tyson, 2026-11-28); a block with no language, or one not coloured (`text`),
  stays in the code colour with no label, and `mermaid` still draws its diagram. A rendered
  coloured block shows its fence word, lower-cased, dim in its top-right corner (Tyson,
  2026-11-28), never selected or copied with the code. Our own tokenizer, nothing vendored
  (Tyson, 2026-11-28). Inside any fenced block the `@` people list does not open.
- Files (OneDrive): a folder synced on this computer is linked to a hub ("Link a OneDrive
  folder…": a picker over the folders under the `OneDriveCommercial` / `OneDrive` roots, or a
  pasted path); its files are listed by reading it. "+ Add file" in any page's Files section
  attaches one (one record, on any number of notes); Enter opens it with this computer's
  program (`os.startfile`); Remove takes it off that note only. A file gone from the folder
  is flagged, kept while attached (to a note or a task). A project's Files include its phases'
  and notes'. A task's own files are on its page's Files card (tasks.md, Files on tasks); unlinking
  a folder takes its files off tasks too.
- Add file (Tyson, 2026-11-27): "+ Add file" (`a`) opens the system's own file dialog
  (tkinter, run by the server in a child process, so tk never runs in a server thread),
  titled `Add a file to <hub>`, brought to the front, starting in the hub's oldest linked
  folder (tkinter takes one start folder), or the OneDrive root when none is linked. A file
  in a linked folder (one linked to another hub counts) is attached: `"<name>" added`. A file
  outside them asks *Link "<its own folder>" to <hub>? Its files show under Files.* (Link /
  Cancel); Link links that folder, then attaches the file; Cancel attaches nothing. Closing
  the dialog does nothing and says nothing; after 10 minutes open it counts as a cancel. A
  file the hub already has shows once.
- Folder browser: when tkinter is missing, the child fails to start, or the server runs with
  `PARADIGM_FILE_PICKER=browser`, Add file opens Paradigm's own browser instead, starting in
  the same folder: the path at the top, folders then files, each by name. `j` / `k`, `gg` /
  `G`, Enter or `l` opens a folder or picks a file, `h` / Backspace goes up (at a root, the
  roots), `/` filters by name (a second `/` selects the old text, so typing replaces it;
  Enter or Esc back to the list), Esc cancels. The dialog sits on the overlay surface, and its
  foot shows Enter, `h`, `/` and Esc in the shared key caps (the table's `hint:` entries). Keys:
  `folder-browser-keys.js`.
- Files "···" menu: the Files heading has a "···" button, `m` on the heading or its rows
  (the hub key for a section's menu): Search linked files… (the text-search picker over the
  linked folders' files), Link a folder…, Unlink a folder…. In the main window and the note
  window's sheet; Esc, or a dialog from it closing, puts the focus back on the list, so the
  sheet stays open.
- Linked Folders (Tyson, 2026-11-25): a project or area's own Files section lists its linked
  folders first, above the files (in Files, not a section of their own): `📁 Contracts`,
  `OneDrive folder · 12 files · 3 on notes`, the path on hover. Pages inside the hub show
  only files; the section's count and the sheet bar count files, not folders. Enter on a
  folder row opens Search linked files over that folder's files only. Unlink (the row's ⋯, or `x` /
  `Delete`) asks first, danger: *Unlink "Contracts" from "Northwind rollout"? Its 3 files on
  notes come off them (Kickoff, Phase 1, Review, …). Nothing in OneDrive changes.* (up to
  three notes named; attachments on notes in the trash are counted too: "1 attachment on notes
  in the trash goes too, for good"). It drops the folder, its files and their attachments on every note, and
  can't be undone; nothing on disk changes. The Files "···" menu has "Unlink a folder…"
  under "Link a folder…" when the hub has folders, so a phase or note page reaches it too.
  A hub with no folder left can be filed as a resource again, if nothing else stops it.
  Unlink and Enter on a folder row reload the page's data first: a row left over after the
  other window unlinked it says "that folder is no longer linked" instead.
- Time codes: a project or area has one on its card (`Time code: X ✎`, `(from area)` when a
  project books to its area's, else Set time code; `:timecode`). A resource or Inbox note has
  none: its time is listed as not counted.
- Page refresh (2026-11-22): a question's card: its kind as a badge, "open · 21 days", Raise
  At (the next meeting with its people, "on agenda ✓"), Answer…, Turn into Decision (the
  question becomes a decision, same note: `/api/record/convert`), Make a Task to Find Out. A
  phase's card says its slip in words with a mini bar over its baseline, and where it last
  moved and why; its page has Tasks and Milestones side by side. The full plan: a second line
  under each label (done, or the slack left before due; a moved phase's slip is its badge only,
  "+7 d, moved 3×", never said twice, 2026-11-28), the due date as a
  mark and a legend, across the page's full width (no right column since feature 062; see
  "The Gantt chart" below). A plan template's page: + Phase,
  + Milestone, + Block, + Task, Apply to a project…; "Plan template · n working days · n
  phases · n blocks · used by n projects"; item cards in two columns (Kind, Start, Length,
  Note from template ▾ on phases and milestones, Standard tasks). A
  folder's page: its name large, what it holds, New Note (`a`, `folder-keys.js`), New Folder,
  ⋯ (Rename, Move, Move to Trash), a filter and the sort, columns Title, Linked From (hubs,
  from the link index), Edited. Edit dates shows what the move does ("+4 d · 4th move later ·
  pushes Cutover; 2 d slack left before due"; formDialog's `live`). Delegate: To, then Follow
  up: Tomorrow / At our next meeting (also on their To raise) / Pick… / none. Inbox triage
  (File All… under the Inbox, on Today, or `F` there: it was `f` until follow mode took `f`, Tyson, 2026-11-28): one note at a time with its start and
  the suggested hub; `1` under it, `r` a Resources folder, `m` under another note, `p` / `a`
  a project or area, `t` a task (and the note to the Trash), `x` Trash; Space skips, `o`
  opens it, `u` undoes the last, Escape stops. The Trash page: "Kept for 7 days…", columns
  Note (+ the notes under it), Was In, Gone In (orange at a day or less). The banner, with
  unsaved changes: "changes since HH:MM are kept in this window and will save when it’s back".
- The Gantt chart (Tyson, 2026-11-28; feature 062; Figma Gantt `76:2610`, Date History
  `77:2713`): on the Plan page (`&plan`) the chart spans the page's full width, with the legend
  under it.
  - Today is one solid line (`--chart-now-line`, 2 px) from the top of the axis head to the
    last row, unbroken by the gaps between rows, behind bars and diamonds, with a small
    "Today" label over the axis. Scrolled under the label column, it is hidden. Template pages
    have no today line.
  - A project's chart also has a "Work ends" line drawn the same way, in `--text-strong`, at
    the day its open steps' work ends, and a milestone the work ends after is a filled red
    diamond (feature 081; tasks.md, Gantt forecast).
  - Width: the track fills the box when that gives 12 px a day or more; a longer plan stays
    at 12 px a day and scrolls sideways, the label column held at the left. On opening, the
    chart scrolls so today sits a quarter of the way in (the plan's start when today is
    before it). `j` `k` keep the chosen row in view, sideways too. Making the window wider or
    narrower draws it again to fit.
  - Date History (Tyson, 2026-11-28): `t` on a phase or milestone row, or a click on its bar or
    diamond, opens "{name} · Date History" in a modal: its changes newest first (the day, "End
    +2 d → Wed 2 Dec", the reason under them), then "First planned 23 Nov – 4 Dec · the
    baseline"; with no changes, "No date changes yet."; before the project's scope is
    finalized, only "Scope not finalized: date moves aren't logged yet." (tasks.md, Scope
    Finalized), with no first-planned line, and Edit Dates says the same. Esc or Close shuts
    it, the row still chosen. A click on a label only chooses the row; Enter still opens its
    note. A click on a story step's bar opens the task's page (features 061, 076). On an area's
    chart a click on a project's bar opens that project. A template has no history: its clicks only choose, and its `?` list leaves
    out `t`.
  - Where it was first planned: a dashed orange outline (`--state-warning-fg`, 2 px) around
    the old span, a little taller than the bar and behind it; a moved milestone's is a dashed
    square around its old day. The legend's swatch is drawn with the same class.
