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
    open Active, Tyson 2026-11-28; Back keeps the segment it had); Name ("on hold" under it
    while it is), Next Due, Open Tasks, Area; by name, on-hold projects last; Archived by name
    only; Enter the dashboard; + New Project. (The Health and Last Status columns, the phase
    under the name and the most-at-risk-first sort went with the status log and the phases:
    feature 086, Tyson, 2026-12-03.)
  - Areas: Name, Projects (count), Open Tasks (its projects' too); by name (no Health or Last
    Status since feature 086); + New area.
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
  Active, Archived, Backlinks). In the note window (Tyson, 2026-11-23) the text
  fills the window down to a one-line bar naming every section with its count ("Tasks 3
  (1 late) · Files 2"; empty ones muted; none: no bar); the sections slide up from it over
  the lower half of the text: a click on the bar, Tab out of the text onto it, or `:hub`.
  Escape, the bar, its ✕ or the focus back in the text close it; it stays open under its
  dialogs, menus and pickers; another note opens with it closed. The main window's dashboard
  is unchanged. Tab or `:hub` reaches the sections: one focus stop; headings don't fold (feature 093, below); every
  section shows all its rows (no "Show All" since feature 077: a long one scrolls inside its
  card, below); its keys live in `static/js/hubs/hub-keys.js`. Each
  section that can grow has an add button (`add` in its row, and the `a` key); rows that are
  links have Role… / Remove (`r`, `x`); an open question has Answer… (`r`). New record types
  become new rows in `hub-sections.js`. `:inarea {area}` puts a project in an area; a note
  that stops being a project or area loses the link.
- No card toggles (Tyson, 2026-12-03; feature 093): a card's or section's heading (Tasks and
  the rest) has no ▾/▸ and never folds. It is still a `j`/`k` stop and `{`/`}` still jump
  between headings, but Enter and a click on it do nothing, and it has no pointer cursor or
  hover tint; its +, ··· and other buttons work as before. `z` opens or closes a task row in
  place (on a person's page it snoozes a task) and does nothing on any other row or heading.
  Answered questions and past meetings show open inside the Questions and Meetings cards, and
  a person's Archived (note window) is always drawn open. Folds this browser remembered in `paradigm.hub.folds` are dropped on load and gone at
  the next write; the remembered tabs (`tab:` keys) there are kept. Together's "Archived n"
  line, a task row's ▸ and the hub list's folded groups are not card toggles and stay.
- Card controls: what the card shows can be changed there: a hub's kind (▾), a project's
  status (▾) and due date (✎; red once overdue) and area (✎, a picker) and people (+ Add
  Person), a person's details (✎), a meeting's date and time and attendees, a record's date,
  a question's state (▾: Answer…, answered today / on a day, reopen), and the people on a
  record (× and + Add Person). The person dialog adds someone new to People only when its
  button says "Add New Person".
- Dashboards (2026-11-22): a project's or area's head (name at `--fs-2xl`, Outcome or
  Purpose on one line, buttons), the card under it as its meta row;
  the text box only when the text runs past its first line. A project's dashboard is laid out as in
  Figma since 2026-11-27 (next bullet); an area's since feature 078 (Tabbed cards,
  below). The project's Plan strip, later its Phases strip, and the Gantt page (`&plan`, `gp`)
  went with feature 086 (Tyson, 2026-12-03). An area's head is its name and its Purpose's first line, then
  Archive: its health badge, "No update for n d", "No status logged yet", Log Area Status and
  Copy Weekly Digest went with it too.
- Dashboards fit the window (Tyson, 2026-11-29; feature 077, Figma Fit row `88:2868`,
  `90:2964`, `91:3070`, `92:3133`, `92:3498`): from 1100 px wide a project's, an area's (the
  Templates area's too) and a person's dashboard, and Today, never scroll the page
  down; at 1536×730 (1080p at 125%) they fit. The head (name, Outcome line, facts, the card) keeps its natural height at the top; the lanes fill the rest.
  - In a lane the main list card (Tasks on a project, area or person; Up
    Next on Today) takes the height the others leave, never less than about half a tall lane;
    the others keep their own height up to about 3 rows (14rem) and scroll past it. A lane with
    no main card shares its height among its cards. A card gives way only down to a floor: one
    of a row or two keeps its height, a longer one (or one tall block of text) keeps its heading, tabs, footer and about two rows.
  - Inside a card the heading, the task tabs, the columns and the footer stay put; only the
    rows scroll, as the People list and the Week tray do. A scrollbar shows only where a card
    overflows: a project with 2 tasks shows none. Show All is gone: every card shows all its
    rows.
  - When even the cards' floors don't fit, the lane scrolls inside itself as a last resort; the
    page still never does. Accepted by Tyson for projects (2026-11-29) until the Fit items that
    follow; since feature 078 each project and area lane holds one card, so the known cases (a
    project's open questions under a tall Phases row, an area's Act lane at 730 px) are gone.
  - An area's text is a band under the head, its body scrolling under its label and Edit ↗
    (no more Show More / Show Less fold); on a short window it gives way to the lanes, down to
    a few lines. An area's Projects card over the lanes keeps a set height (`--card-cap`), its
    rows scrolling under its tab row and columns (feature 078).
  - A person (feature 088, people.md): Tasks, two-thirds wide, takes the whole height of its
    lane and scrolls inside (no page scroll at 1536×730 with 12 tasks); on the right To Raise
    keeps its own height up to `--card-cap`, and the tabbed card of Backlinks, Notes and
    Together under it takes the rest. It replaced the top row of three cards 168 px tall
    (They Owe Me, I Owe, To Raise) with Backlinks the main card under them.
  - Today: each column fills the height; the day's timeline, Up Next's rows (under its heading
    and tabs), Projects and the Inbox scroll inside their parts.
  - Keys: `j`/`k` onto a row out of view scroll its card (and the lane, when it scrolls),
    never the page; `k` back to a card's first row scrolls its rows to the top, so a subheading
    over it shows. A redraw of the same note keeps each card's scroll; another note's dashboard
    opens with its cards at the top, its first task in view.
  - Under 1100 px the lanes stack and the page scrolls; each card is capped (20rem) and
    scrolls inside. `static/css/dashboard.css`, `static/css/today.css`,
    `static/js/ui/rows-scroll.js`.
- Tab stays in the cards (Tyson, 2026-12-03; feature 091): on every dashboard (a project's, an
  area's, a person's and the Templates area's) Tab moves the cursor to the next card and
  Shift+Tab to the one before, across the lanes and down each lane's cards (the area's Projects
  card first). Past the last card Tab wraps to the first, and Shift+Tab from the first to the
  last. The key is always taken, so focus never leaves the cards for the page body, the top bar
  or the browser bar. A tabbed card is one stop; a "Nothing yet:" line is a stop of its own. The
  cursor lands on the card's first row, or its heading when the card is empty. A redraw keeps
  it working. `?` lists Tab and Shift-Tab on every dashboard ("the next card; from the last,
  the first"); only the person page's key-hint bar names it ("Tab next card"). Ctrl+Tab stays
  the browser's. Today, the other list pages and the note window's sections are unchanged: there
  Tab moves the focus on. `static/js/hubs/hub-keys.js`, `hub-panel.js` (`columnTarget`).
- Tabbed cards (Tyson, 2026-11-29; feature 078, Figma Fit row `88:2868`, `90:2964`, `92:3133`;
  main window only, the note window's sections are unchanged): one card holding several
  sections behind a row of tabs, only the chosen one drawn. A project's right lane (Meetings ·
  Questions · Decisions · People · Notes · Files) and an area's right lane (Meetings ·
  Questions · Decisions · People · Notes · Files) are each one tabbed card,
  and since feature 088 a person's right lane under To Raise (Backlinks · Notes · Together;
  people.md). An area's wide
  card over the lanes is a plain Projects card with no tabs (its Portfolio tab and the right
  lane's Status tab went with feature 086, Tyson, 2026-12-03), keeping its set height and
  scrolling inside.
  - Heading: the tab row (`role="tablist"`) where a card's label and count sit, then the chosen
    tab's add button, its `···` menu (Files) and its tools on the right. Each tab is an icon
    with a count badge, as 074's task tabs (Tyson, 2026-11-29): neutral, Questions info (blue);
    a tab with 0 is faint with no badge and can still be chosen. Tooltip and `aria-label`
    "Meetings · 7". Icons in `ui/icons.js`: meeting, decision, question, people, notes, files,
    projects; backlinks (two chain links) and all (a list, the person page's All task tab),
    feature 088.
  - The add button and `a`, the `···` menu and `m`, the rows, the empty line ("No decisions
    yet.") and the footer follow the chosen tab. The card is always drawn, even with every tab
    empty, and there is no "Nothing yet:" line on a project's or an area's
    dashboard: each card shows its own empty line (Tyson, 2026-11-29).
  - Opening tab: a remembered one wins; else a card with Questions and Decisions opens on
    **Questions while any question is open, else Decisions** (Tyson, 2026-11-29), worked out at
    each draw, so answering the last open question moves an unchosen card to Decisions and the
    cursor stays in the card; else the first tab. A stored key that is not one of the card's
    tabs counts as none; a remembered tab gone empty stays chosen. Remembered per hub in
    `paradigm.hub.folds` as `tab:<hub id>:<card>` (`"tab:13:projectCard": "latestDecisions"`).
  - Keys: `<` `>` anywhere in the card (heading or a row) step its tabs, wrapping round (in
    Tasks they step the task tabs as before); the cursor goes to the chosen tab's first row, or
    the heading when it has none; a click on a tab does the same.
    `z` and Enter on the heading do nothing (feature 093). `j`/`k`, `{`
    `}`, `h`/`l` as before; `selectNote` finds only the chosen tab's rows. `?` reads "the
    previous / next tab of the card or task list the cursor is in".
  - Size: in a lane it takes the lane's height, only its rows scrolling; the area's wide card
    keeps `--card-cap` (14rem). Under 1100 px it is full width, capped at 20rem.
  - Meetings tabs (project, area): "Next" (the next one still to come) and "Last" (the
    last one ended) lead, then the earlier ended ones newest first, then the rest to come
    soonest first, each with its day chip and "n attending" (an area's project meetings "on
    {project} · n attending", where the title keeps its width and the detail is cut). A
    cancelled meeting never leads: it stays listed and counted, "cancelled", among the others.
  - An area's Questions tab: open ones first, oldest first, then
    answered ones muted; its count the open ones. An area's Meetings and Questions
    tabs have no footers (no History page). (Its Status tab, "Where I Am" and the Weekly Digest
    went with feature 086.) `static/js/hubs/tabbed-card.js`,
    `static/js/hubs/hub-page.js`, `static/js/hubs/hub-panel.js`.
- Project page (Tyson, 2026-11-27; Figma "Project"; where Figma and the old page differ, Figma
  wins): a project's dashboard in the main window shows now and next, this week on.
  - Head: the name (`--fs-xl`), under it, always on its own line, "**Outcome:** <the text's
    whole first line>" (Tyson, 2026-11-29; feature 075; Figma `88:3320`): quiet, one line, cut
    with an ellipsis, the whole line in its tooltip; a click or `e` edits it in the note window;
    "Outcome: none yet" muted while empty. An on-hold project has an "On Hold" chip before it.
    The health chip, the last status and its age, "No status yet · S to log" and Log Status
    went with feature 086 (Tyson, 2026-12-03), and with them the rule that let the Outcome
    share a line with the status.
    The rest of the text is not on the dashboard. On the right Open in Note
    Window ↗, History and ··· (no key caps in them since feature 071, Tyson, 2026-11-29: `g h` still works,
    and the tooltips name them; the note menu, which on a project in the main window also has Area… and Put on Hold /
    Make It Active, since the card is gone). A dialog or menu opened from the head or the facts
    row gives the focus back to the page's list on Esc or Cancel, not to the button.
  - Facts row (small caps labels over values; empty "—"): DUE "Fri 11 Dec · in 15 days" ("—"
    with no Due set; the "~ Thu 24 Dec (forecast)" of feature 081 went with feature 085, 2026-11-30;
    still the Change the due date button), AREA, TIME CODE (NEXT MILESTONE went with feature
    086). No PEOPLE there (Tyson,
    2026-11-28): a project's people are in the People section of the right column, and its
    + Person (`a` on it) is the page's way to add one. An area's head is unchanged. The card
    ("Project ▾ · Active ▾ · due … · Area") is not drawn here.
  - No Phases strip (feature 086, Tyson, 2026-12-03; it was feature 078's one line of phase
    pills, which replaced the phase cards row of 2026-11-28 and the Plan strip). A task's meta
    no longer starts with a phase's name ("Build · …").
  - Two columns, about 3fr / 2fr, stacked under 1100 px (feature 054). Left: Tasks alone
    (Tyson, 2026-11-29; feature 078), the lane's whole height ("n open", + Task; open
    tasks only, under the task groups' subheadings and tabs (tasks.md), with no late chip, no estimate
    and no "placed" (Tyson, 2026-11-28; feature 057): the detail is "1/2 subtasks", an archived
    note's task says "archived"). Right (no Outcome card since feature 075: it is a line in
    the head; the text box is not drawn): one tabbed card (Tyson, 2026-11-29; feature 078,
    above): Meetings (every live meeting, Next and Last leading), Questions (open ones, "asked
    22 Nov · 4 d"), Decisions (every live decision, newest first, each a day chip and its title;
    same-day ones the later note first, the order History uses, Tyson, 2026-11-27), People
    (role · n waiting / n owed), Notes and Files.
  - Footers, each with History ↗ opening History on that section's tab: Tasks "Open and
    upcoming only · n done", Questions "n answered", Meetings "n in all", Decisions "n in all".
    The counts are History's own tab counts (done subtasks count). A section with no rows but a
    footer count (every task done) stays in its column.
  - Speed (feature 102, 2026-12-06): the four footers share one count of History's rows, and
    the People card's waiting / owed numbers, the History counts and Today's Projects card's
    open-task counts all read one set of task entries and records, grouped by note, meeting,
    hub and person, built once per refresh rather than once per meeting, person or project.
    Nothing on screen changes; a big project's dashboard was 528 ms on the big sample set
    (budget 500 ms; docs/performance.md).
  - No "Nothing yet:" line since feature 078: Tasks and the card each show their own empty
    line, and the Answered Questions item went (Questions' footer opens History on Answered).
  - Keys (HUB_KEYS): `n` a new task (project only), `e` edits the Outcome (on a
    task it edits the task; feature 075), `g h` History (project only). Hint bar: `j k` move,
    `h l` columns, `Space` done, `n` new task, `d` delegate, `e` edit outcome, `f` follow, `?`
    all keys. `S` (Log Status), `g p` (Gantt) and `t` (date history) went with feature 086 and
    do nothing.
- No phases or milestones (feature 086, Tyson, 2026-12-03; they were notes of kind "phase" and
  "milestone", Tyson, 2026-11-22, with a dashboard of their own since 2026-11-28): a project's
  tasks are its own, and the notes that sat under a phase sit under the project (tasks.md, No
  plan). `:phase`, Make It a Phase… and Make It a Plain Note, the kind ▾ phase option, the
  phase dashboard and its keys `c` `[` `]`, Esc from a phase to its project and the card's
  "Milestone:" line are gone.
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
    {meeting}"), Answered (the answer's first line). The Status and Milestone rows went with
    feature 086; the tabs `1`–`5` are unchanged. Within a day and kind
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
  holds every text template (plan templates went with feature 086, Tyson, 2026-12-03). At
  start-up the app finds the top-level area titled "Templates" or makes one ("Templates area"
  when a non-area note has the title), records it (`special_hubs`) and gathers every top-level
  text template into it. It can be renamed, but not trashed, archived or moved while it holds templates ("Templates
  live here: move or delete them first"). The top-bar Templates icon and `:templates` open its
  dashboard (the icon lit there):
  - head: its name, "Area · every text template lives here", **+ Text template**
    (a name, then the new template opens in the note window);
  - Text Templates n, across both lanes: the name, its first lines in faint mono; Enter opens
    it in the note window, `a` is + Text template (the Plan Templates lane, + Plan template and
    "used by n plan items" went with feature 086);
  - foot: "The area can't be trashed while it holds templates."
  Other areas no longer have a Plan templates section, and the Templates landing page is gone.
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
  is flagged, kept while attached (to a note or a task). A project's Files include its notes'. A task's own files are on its page's Files card (tasks.md, Files on tasks); unlinking
  a folder takes its files off tasks too.
- Safe file opening (Tyson, 2026-12-06; feature 098): Enter never opens a program or script
  (`.exe .com .bat .cmd .ps1 .vbs .vbe .js .jse .wsf .wsh .hta .msi .msp .scr .pif .cpl .lnk
  .url .reg .jar .app .command .sh`, trailing dots and spaces ignored, and a link named like a
  document that points to one): `E: "<name>" is a program or script: Paradigm won't open it`,
  the name as its row shows it. Everything else, saved `.msg` emails included, opens as before.
  Only folders inside a OneDrive root are linked or browsed, typed or pasted paths included;
  any other gives `E: only folders inside OneDrive can be linked`. The roots are the
  `OneDriveCommercial` / `OneDrive` / `OneDriveConsumer` folders, else macOS's
  `~/Library/CloudStorage/OneDrive-*`, else the home folder. Folders linked from outside
  OneDrive before this keep working (Tyson, 2026-12-06); Add file then starts at the OneDrive
  root instead of such a folder.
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
  under "Link a folder…" when the hub has folders, so a note page reaches it too.
  A hub with no folder left can be filed as a resource again, if nothing else stops it.
  Unlink and Enter on a folder row reload the page's data first: a row left over after the
  other window unlinked it says "that folder is no longer linked" instead.
- Network and device paths (2026-12-06, feature 097): Link a folder…, Add file and the folder
  browser refuse a UNC or device path (`\\host\share`, `//host/share`, `\\?\…`, `\\.\…`)
  with "network and device paths aren't allowed", before anything touches the disk, so on
  Windows no connection is made to that host. In the note window, a message said while the
  sections sheet is open (this error, or any other) also shows in a line just above the
  sheet's bar, red for an error, until 12 s pass (6 s for other messages) or the sheet closes.
- Time codes: a project or area has one on its card (`Time code: X ✎`, `(from area)` when a
  project books to its area's, else Set time code; `:timecode`). A resource or Inbox note has
  none: its time is listed as not counted.
- Page refresh (2026-11-22): a question's card: its kind as a badge, "open · 21 days", Raise
  At (the next meeting with its people, "on agenda ✓"), Answer…, Turn into Decision (the
  question becomes a decision, same note: `/api/record/convert`), Make a Task to Find Out. A
  folder's page: its name large, what it holds, New Note (`a`, `folder-keys.js`), New Folder,
  ⋯ (Rename, Move, Move to Trash), a filter and the sort, columns Title, Linked From (hubs,
  from the link index), Edited. Delegate: To, then Follow
  up: Tomorrow / At our next meeting (also on their To raise) / Pick… / none. Inbox triage
  (File All… under the Inbox, on Today, or `F` there: it was `f` until follow mode took `f`, Tyson, 2026-11-28): one note at a time with its start and
  the suggested hub; `1` under it, `r` a Resources folder, `m` under another note, `p` / `a`
  a project or area, `t` a task (and the note to the Trash), `x` Trash; Space skips, `o`
  opens it, `u` undoes the last, Escape stops. The Trash page: "Kept for 7 days…", columns
  Note (+ the notes under it), Was In, Gone In (orange at a day or less). The banner, with
  unsaved changes: "changes since HH:MM are kept in this window and will save when it’s back".
- No Gantt (feature 086, Tyson, 2026-12-03): the Plan page (`&plan`, `gp`, `:plan`) and its
  chart (feature 062, 2026-11-28), Date History (`t`), Edit dates… with its preview, slip text,
  the area's Portfolio and plan templates (their page, blocks and Note from template) are
  gone. Mermaid's "gantt" diagram type stays.
