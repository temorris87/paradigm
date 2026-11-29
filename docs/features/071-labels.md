# 071 Labels: Title Case, no key caps inside labels

Status: built (2026-11-29)
Backlog item: "Look through all text on the site and use title case as much as possible. Examples on the Week page: To plan → To Plan, To file → To File, etc. (Settled 2026-11-28: labels only: headings, sections, tabs, buttons, menu items, column headers; sentences stay sentence case.)" + "Clean up links on all pages: no key hints inside link and button text (e.g. "Gantt gp" for go to Gantt), just the label. (Figma first)" + "Project page: the Gantt chart's title still shows "Gantt g p"; remove the key binding from the title. (Figma first)" — one feature, ticks all three (Tyson, 2026-11-29)
Decided with Tyson: 2026-11-29
Lanes: frontend, backend
Migration: none

## What it does
**1. No key caps inside labels.** In 17 places, a `kbd` or a literal key is appended to a control's
text. All of them go, along with the CSS classes they leave unused (`.dash-head__key`,
`.hub__tool-key`, `.dialog__choice-key`, `.dialog__button-key`, `.follow-up-dialog__key`,
`.folder-page__key`, `.cal-bar .cal-button .key`). They are dropped at the source, so no trailing
spaces are left.
- Shared helpers, each fixed once:
  - `hubs/dash-head.js` `button()`: Log Status, History, Log Area Status, Mark Phase Done /
    Reopen Phase, "‹ {title}" / "{title} ›" (no `[` `]`).
  - `hubs/hub-panel.js:217` tool key: **Gantt** on the project dashboard; the `key:` field
    leaves `hub-sections.js:303`.
  - `ui/dialog.js`: submitKey/cancelKey caps and choice keys (on-call Save / Cancel; On Track /
    At Risk / Off Track).
  - `today/today-page.js` `cardButton()`: Done, Open Note.
  - `pages/list-page.js` `searchField({cap})`: the People filter's "/" cap.
- One-off places:
  - The task head: Done, Schedule, Delegate, Edit…
  - The Notes card's Edit, and "+ Subtask".
  - The follow-up dialog: Log, Cancel.
  - "Log It", which loses "(Ctrl-Enter)".
  - The Import panel: Import a File…, Plan Without It / Not Today.
  - The Week bar: Undo, Import.
  - Today: File All…
  - A folder page: New Note.
  - The capture sheet's tabs: Task, Question, Decision.
  - History's placeholder: "Search History".
  - The note menu: Log Status… loses its "S" hint.
- **These stay:** the hint bar, the `?` list, the palette's key column and foot, the `\` menu's
  key column, the triage key column, the capture sheet's foot strip and the f labels. They are
  places for keys, not labels.

**2. Title Case for labels.** That means headings, section titles, tabs, buttons, menu items
(note menu, right-click menu, `\` menu, ▾ menus, block menu), column headers, dialog titles,
settings card titles, picker names and palette command names. That comes to about 300 strings
in about 55 files.
- The rule: capitalise every word except a, an, the, and, or, but, nor, of, in, on, to, for, by,
  at, with, from, into and as, unless one of them comes first or last. "It", "Off" and "Up" are
  capitalised.
- Examples: To Plan, To File, Open Questions, Agreed in This Meeting, They Owe Me, Open in Note
  Window ↗, Show All (7), Make It, Move to Trash…, Week: On Call, Note Window, Codes and Hours.
- The biggest fix points are the tables: `notes/commands.js` (the palette and `\` menu
  together), `hubs/hub-sections.js`, `notes/note-menu.js`, `settings/settings-model.js`,
  `plan/*`, `calendar/*`, `hubs/hub-actions.js` and `hubs/hub-line.js`.
- `hub-groups.js:58` `New ${label.toLowerCase()}` loses its `toLowerCase()`. "File as …" needs
  a cased word beside `asWhat`, which the help sentence still uses lowercase.
- Labels already uppercased by CSS (fact labels, `\` menu group heads) still change in source,
  for aria and for the tests.
- **These stay sentence case:**
  - Sentences: help, empty lines, errors, confirmations, "…is gone" headings, the Week bar's
    stat line.
  - Dialog titles phrased as questions ("Back to planning?", `When is "X" due?`). Their buttons
    convert.
  - Status chips ("Due today", "Overdue 3 d"). The health *labels* On Track / At Risk /
    Off Track / On Hold convert; the `word` used in sentences stays lowercase.
  - Dropdown values read as "Label: value ▾" ("this week", "most overdue", "Hub: any ▾").
  - Tooltips and aria-only text.
  - Mermaid picker names convert: they are menu items.
- `paradigm/api/files.py:75`: the native dialog title becomes "Add a File to {}".

**Decisions (Tyson, 2026-11-29, all four as recommended):**
- (a) No new Figma frames. The Round 5/6 frames already draw labels in Title Case with no caps;
  the spec carries the before → after list.
- (b) The hint-bar words stay lowercase ("move", "edit dates", "all keys"). They describe keys
  and aren't labels.
- (c) Dialog field labels convert ("First Name", "Due Date"). A bracketed note after one stays
  lowercase: "Due Date (leave it empty for none)".
- (d) Keys stay discoverable through tooltips ("History (g h)") and the prose hints ("No status
  yet · S to log", "a adds one"). Both stay.

## Data
None: labels only, no schema change.

## API contract
No route added or changed.

## Guarding it
- **Backend lane:** `tests/python/test_ui_labels.py`, modelled on `test_theme_tokens.py`. It scans
  `static/js/**/*.js` for `keyCap(` / `element("kbd"` / `"kbd"` outside the allowed hint
  renderers:
  - `ui/key-hints.js`
  - `ui/keys-dialog.js`
  - `palette/palette.js`
  - `triage/triage.js`
  - `notes/leader-menu-view.js`
  - `notes/capture-sheet.js` (its foot strip only)
  - `ui/follow-overlay.js`
  - `files/folder-browser.js` (`drawKeyHints`)

  It reports `file:line`.
- **Frontend lane:** `tests/js/test_ui_labels.js` (registered in `tests/js/index.html`). It checks
  Title Case over the label tables: commands.js labels, hub-sections labels and add buttons,
  note-menu items, settings-model, landing columns, the task groups and the Mermaid names. A
  small exceptions list covers the short words, ↗, …, "1:1", "OneDrive", ".msg" and `${…}`.

## Files
- **Frontend:**
  - The ~55 `static/js/**` files above.
  - The CSS that loses the unused cap classes (`dash-head.css`, `phase-cards.css`, `ui.css`,
    `today.css`, `folder-page.css`, `import-panel.css`), and `key-hints.css`'s header comment.
  - `index.html:172` (Show More).
  - Every `tests/js` test that asserts a changed label: test_history, test_import_panel,
    test_today_import, test_calendar_import_wiring, test_task_page, test_today, test_people,
    test_phases (fixture), test_hubs, test_capture_sheet, test_plan_tasks, test_meetings,
    test_live_page, test_mermaid_help, test_ui, test_calendar_focus, and the text lookups such as
    `=== "Set due date"`.
  - The new test_ui_labels.js.
- **Backend:** `paradigm/api/files.py`, `tests/python/test_ui_labels.py`.
- **Docs step:**
  - `static/CLAUDE.md:517`, which says headings are sentence case: it becomes Title Case labels,
    with no caps in labels.
  - The quoted labels in `static/CLAUDE.md`, `tests/CLAUDE.md:68` and `docs/spec/*.md`.
  - `navigation.md`'s key-cap paragraph: caps live only in the hint surfaces.

## Acceptance checks
1. The project dashboard's Phases heading shows "Gantt" with no "g p"; clicking it opens the
   Gantt chart, and `g p` still does.
2. The project head reads Log Status | Open in Note Window ↗ | History | Archive | ··· with no
   `kbd` inside; `S` and `g h` still work.
3. A phase dashboard: Mark Phase Done (Reopen Phase once it is done), "‹ previous title" /
   "next title ›" with no `[` `]`. `c`, `[` and `]` still work. The first phase has no ‹ button,
   and the last has no ›.
4. The task page head shows Done, Schedule, Delegate, Edit… with no caps. Space, s, d and E work.
   A task that is done shows Reopen; a delegated one shows Take Back.
5. The Week page, with no import: the tray tabs To Plan / To File, the Import panel's Import a
   File… and Plan Without It with no caps; i and Esc work. Imported: the bar's Undo and Import
   with no caps.
6. Today's Inbox shows File All… with no F; the Now card shows Done and Open Note; Today's panel
   shows Not Today.
7. The capture sheet's tabs are Task, Question, Decision; the foot strip still shows t q d.
8. The palette's commands read in Title Case ("Move to Trash", "Insert Table…"), and the `\`
   menu shows the same words; the key column is unchanged.
9. The note menu: Log Status… with no S; Move to Trash…; Export as a Web Page.
10. The right-click menu in a note: Add Question…, Add Decision…, Insert Table….
11. The Settings index and the card headings: Note Window, Key Hints, Codes and Hours, Time Off
    and Sick Time, Linked Folders, Data Folder.
12. The landing pages' column headers (Next Due, Open Tasks, Last Status, Archived On) and their
    add buttons (New Project…).
13. The person dashboard: They Owe Me, I Owe {first}, To Raise Next 1:1. The meeting page:
    Agreed in This Meeting.
14. The hint bar (key hints on in Settings) and `?` still show their caps and lowercase words,
    unchanged.
15. Sentences unchanged: "No status yet · S to log", Today's empty "The rest of today is free",
    "Back to planning?".
16. The On call tab: Paste Sheet…, Clear Rota…; its dialog's Save / Cancel have no caps. Its
    status dialog's choices are On Track / At Risk / Off Track with no 1 2 3, and 1 2 3 still
    pick them.
17. Dark-theme and empty data: a project with no phases shows no Gantt tool; a trashed note's
    page heading stays "…is gone" in sentence case.
18. `python tools/pipeline_gate.py` passes, with test_ui_labels.py and test_ui_labels.js green;
    putting a `keyCap()` back into a button makes the Python test fail.

## Not in this feature
- New Figma frames (Tyson, 2026-11-29).
- The hint-bar words and the `?` list's help text.
- Tooltips and aria labels.
- Prose that names keys.
- The Gantt redesign, which gets its own session.

## As built
- Built as planned: the key caps are gone from the 17 places in Appendix A (and their unused CSS
  classes), the labels are Title Case, and `paradigm/api/files.py`'s dialog title reads
  "Add a File to {}". No route, field or migration changed.
- **No Gantt tool on a project with no phases** (check 17; fix round 1). The tool had always
  shown, phases or not. `hub-sections.js`'s Phases tools now take the section's rows as a second
  argument and leave Gantt out when the phases row has no cards; `hub-page.js` passes the rows it
  has. Called without rows, the tool still shows. Apply Plan Template… still shows on a project
  that is not archived, and `g p` still opens the chart. `test_phases.js` covers the no-phases
  case.
- The On Call tab's empty line, the file's header comment and `oncall-keys.js`'s help text say
  "Paste Sheet…", as the button does (fix round 1).
- Not this feature's, fixed in passing (fix round 2): Esc on the note window's right-click menu
  sent the focus to `<body>`. `selection-menu.js`'s `pointAnchor()` now has an `isConnected`
  getter (the editor's), so `Menu.close` gives the focus back to the editor.
- Left as they are, for Tyson to decide (fix round 3): the Settings switch "Show the key-hint
  bar" (the spec says nothing on switch labels) and "Follow Up on (with Pick…)" in the Delegate
  Task dialog (already decision (c)'s form). Seen once and not reproduced: Esc on an On Call
  cell's ✎ dialog put the focus on the body right after a rota was pasted through the API; a
  possible separate On Call item.

## Appendix A: key caps inside labels (line numbers as of 778e607)
| Where | Now | Becomes |
|---|---|---|
| `hubs/dash-head.js:287-294` `button(text,key,…)` l.291; calls 85, 177, 184, 207, 213, 214 | Log status S, History g h, Log area status S, Mark phase done c / Reopen phase c, ‹ title [, title › ] | Log Status, History, Log Area Status, Mark Phase Done / Reopen Phase, ‹ title, title › |
| `hubs/hub-panel.js:215-219` (l.217), table `hub-sections.js:303` `key: "g p"` | Gantt g p | Gantt (tooltip keeps "(g p)") |
| `ui/dialog.js:85,104` submitKey/cancelKey (only `oncall/oncall-page.js:195-196`) | Save Enter, Cancel Esc | Save, Cancel |
| `ui/dialog.js:252-254` choice key (only `status/status-commands.js:48`) | On track 1 … | On Track, At Risk, Off Track (1 2 3 still pick) |
| `today/today-page.js:541-545` cardButton (calls 178-179) | Done Space, Open note o | Done, Open Note |
| `pages/list-page.js:136-137` searchField cap (only `people/people-page.js:129`) | "/" cap in Filter by name | no cap |
| `tasks/task-head.js:36-47` (keep key for the title at :45) | Done Space, Schedule s, Delegate d / Take back d, Edit… E | Done / Reopen, Schedule, Delegate / Take Back, Edit… |
| `tasks/task-page.js:170,175` | Edit e | Edit |
| `tasks/task-side.js:45-46` | + Subtask a | + Subtask |
| `tasks/follow-up-dialog.js:87,90` | Log Enter, Cancel Esc | Log, Cancel |
| `status/status-commands.js:52` | Log it (Ctrl-Enter) | Log It |
| `calendar/import-panel.js:37-40` | Import a file… i, Plan without it Esc / Not today Esc | Import a File…, Plan Without It / Not Today |
| `calendar/calendar-page.js:269-271, 289-290` | Undo u, Import i | Undo, Import |
| `today/today-page.js:369,373` | File all… F | File All… |
| `resources/folder-page.js:91,93` | New note a | New Note |
| `notes/capture-sheet.js:56` (tabs; the foot strip :92-97 stays) | Task t, Question q, Decision d | Task, Question, Decision |
| `history/history-page.js:45` placeholder | Search history / | Search History |
| `notes/note-menu.js:26` `hint: "S"` | Log status… S | Log Status… |

Trim the trailing spaces left by "Import ", "Undo ", "File all… ", "New note ", "Import a file… ".
Unused CSS to remove: `.dash-head__key` (dash-head.css:94), `.hub__tool-key` (phase-cards.css:18),
`.dialog__choice-key` (ui.css:268), `.dialog__button-key` (ui.css:307), `.follow-up-dialog__key`
(today.css:474), `.folder-page__key` (folder-page.css:65), `.cal-bar .cal-button .key`
(import-panel.css:141). Comments: `dialog.js:16,33`, `hub-panel.js:38`, `dash-head.js:3,13`,
`key-hints.css:1-2`.

Stays (hint surfaces): `ui/key-hints.js` (bar), `files/folder-browser.js:39` (uses it),
`ui/keys-dialog.js`, `palette/palette.js:41,71`, `triage/triage.js:79,85`,
`notes/leader-menu-view.js:73,81`, `notes/capture-sheet.js:92-97`, `ui/follow-overlay.js`, every
`title=` tooltip.

## Appendix B: Title Case inventory (current → new; a starting list, grep again after)
Already Title Case, leave: Late Tasks, Follow Up, Due This Week, Later, No Due Date; Plan Templates,
Text Templates; Add Phase/Milestone/Task, Scope Finalized; Days Off; Edit Task; Date History; the
top-bar labels; palette group names.

- **hubs/hub-sections.js**: Where I Am; Weekly Digest; Open Questions; Answered Questions; Agreed
  in This Meeting; `I Owe ${first}`; To Raise Next 1:1; They Owe Me / Waiting On; Upcoming
  Meetings; Past Meetings. Add buttons: Log Status, Add Project, New Question, New Phase, New
  Milestone, New Task, Add to a Hub, Add File, Plan Template, Text Template, New Decision, New
  Note, New Meeting, Add Person. Row buttons: Take Back, Take Out, Apply Plan Template….
  Columns: Latest Status, Next Milestone. Rows: + Add Subtask, Last Together, Meetings This
  Month. Detail strings ("status log", "to come", "live") stay.
- **hubs/hub-panel.js:240** Show All (n). **dashboard.js:113** Show Less / Show More.
  **index.html:172** Show More.
- **hubs/dash-head.js**: Log Area Status, Log Status, Open in Note Window ↗, Copy Weekly Digest,
  + Text Template, + Plan Template, Start 1:1 Notes, Reopen Phase / Mark Phase Done, Next
  Milestone, Time Code ("None planned" is a value, stays).
- **hubs/hub-line.js**: Set Due Date, Set Area, Set Time Code, "Time Code: ", + Add Person,
  + Add Attendee, Raise At:, Turn into Decision, Make a Task to Find Out, Add Details.
- **hubs/hub-actions.js**: menus Answered Today, Answered On…, Change the Answer Date…, To Come,
  Search Linked Files…, Link a Folder…, Unlink a Folder…; picker group File As; dialog titles
  Turn into Decision, Add an Attendee to "X", Add a Person to "X", Put X on a Hub, New Meeting
  (in/with …), Time Code of "X", Add a Project to "X"; buttons Make It a Decision, Save Answer,
  Make It. Question titles (`When is "X" due?`) stay.
- **hubs/project-facts.js, status/status-model.js**: health/status `label` On Track, At Risk,
  Off Track, On Hold; the `word` used in sentences stays lowercase.
- **notes/commands.js** (palette + `\` menu): Open a Note…, New Note Beside…, New Note Under…,
  Move Under Another Note…, Go to a Note…, Put in an Area…, Live Note, New Person…, Add a Person
  to This Hub…, Take a Person Off This Hub…, Set Organisation…, Set Job Title…, Set Email…, Set
  Phone…, New Meeting…, Change the Date…, Add Attendees…, Remove an Attendee…, New Decision…, New
  Question…, Mark Answered, Reopen the Question, Add People to This Record…, Take a Person Off
  This Record…, New Task…, Quick Task…, Attach an Email (.msg)…, Insert Template…, Insert
  Diagram…, Insert Table…, Sort the Table, Align a Table Column, Copy Table, Show on the
  Dashboard, Log Status…, Plan (Gantt Chart), Mark Phase Done / Reopen Phase, Set Time Code…, On
  Call, Go to the Sections, Export as a Web Page, Move to Trash, With People…. Line 34 `File as
  ${group.asWhat}` → "File as a Project/an Area/a Resource" via a second cased field beside
  `asWhat` (`notes/hub-groups.js:26-29`; the help sentence keeps the lowercase one).
  **editor/keys.js:203** Take Capture Back.
- **notes/note-menu.js**: Log Area Status… / Log Status…, Make It Active, Put on Hold, Edit
  Details…, Move to Folder…, New Note in the Hub…, New Note Beside… / Under…, Insert Template…,
  Insert Table… / Insert Diagram…, Make It a Phase…, Make It a Plain Note, Show on the Dashboard,
  group File As, Archive with the Notes in It, Export as a Web Page, Move to Trash…. Hints stay.
- **notes/**: leader-menu.js:24 This Note; selection-menu.js Add Question…, Add Decision…, New
  Question / New Decision, Insert Diagram…, Insert Table…, Align … Left/Center/Right, Copy Table,
  Insert Table (title and submit), Add Decision / Add Question; note-actions.js New Note Beside
  "X", New Note Under "X", New Note, Make It, Move to Trash, Go to Note, Top Level;
  mention-actions.js Add New Person…, Update Mentions; capture-sheet.js:83 and
  capture-actions.js:202 Goes To; capture-model.js:217 Follow Up; page-views.js Plan Template,
  Live Note; hub-groups.js:57 New Note or Folder, :58 drop `toLowerCase()`.
- **layout/view-keys.js** (`?` dialog titles): Week: On Call, Plan Template, Live Note, The List,
  The Search Box, Anywhere in This Window. **palette-model.js:25** On Call.
- **calendar/**: task-sidebar.js To Plan, `To Plan · n`, To File, `To File · n`, Other Notes,
  `File All n`, Don't Import; calendar-page.js Show Weekend / Hide Weekend, block menu Open Its
  Note, Open Task, Open It Again / Mark Done, Edit Time…, Remove from Calendar, Open the Meeting,
  Not Cancelled, Cancel the Meeting, File It…, Don't Import, Keep the Meeting, Make It.
- **week/week-page.js**: tab On Call, This Week (the stat line "Focus planned …" stays).
- **oncall/oncall-page.js**: Paste Sheet…, Clear Rota…, Paste the On-Call Sheet, Save Rota, Clear
  Rota. ("Clear the rota?" stays.)
- **timesheet/**: time-page.js This Week, Check Before You Submit, This Week Off, Not Counted,
  "What Made "; time-settings.js Add Holiday, Remove It, Time Off.
- **today/**: today-page.js Open Note, Up Next, On Call This Week, File All…; today-model.js Open
  Questions, Log Status. Sentences ("The rest of today is free") stay.
- **tasks/**: task-head.js Take Back; task-files.js + Add File…; task-commands.js New Subtask of
  "X" / New Task in "X", Add Subtask / Add Task, Delegate Task, Follow Up, Delegate to a New
  Person, Delete Task; task-emails.js Remove Email; follow-up-dialog.js Follow Up Again, Close It,
  Follow Up Again with X / Followed Up with X; task-page.js Move Up / Move Down;
  task-page-model.js Delegated To, Next Block.
- **plan/**: plan-commands.js titles New Phase in "X", New Milestone in "X", Date History of "X",
  Make "X" a Phase, Make "X" a Plain Note, Apply a Plan Template to "X", Apply "X" to a Project,
  Save "X"'s Plan as a Template, New Plan Template, Add a Block to "X"; buttons Add Phase, Add
  Milestone, Save Dates, Move It, Back to Planning, Make It a Phase, Make It a Plain Note, Save
  Template, Make It. plan-page.js `X · Plan`, Apply Plan Template…, Save as Plan Template….
  plan-task-commands.js Add Role, Fill Again…. template-page.js Apply to a Project…, Note from
  Template, Standard Tasks, At Day, Open the Template ↗, New Phase/Milestone/Task/Subtask in/of
  "X", Remove from the Template, Delete Plan Template.
- **templates/template-commands.js**: New Text Template, Make It, Insert a Template.
- **history/history-model.js**: Done Tasks, This Week.
- **pages/landing-page.js**: columns Next Due, Open Tasks, Last Status, Linked Folder, Links To,
  Archived On; New Project, New Area, New Resource, New Note.
- **people/**: people-page.js They Owe Me, I Owe Them, To Raise, Next Together, Something Open ·
  n, New Person; topic-commands.js To Raise with X, A Task for X, Add Task.
- **meetings/meetings-page.js**: Needs Notes, New Meeting. **trash/trash-page.js**: Was In, Gone
  In.
- **resources/**: folder-page.js Linked From, Move to Trash…, New Note, New Folder…, + New Note;
  folder-commands.js New Note…, New Folder…, New Note / New Folder in "X" / in Resources, Make
  It, Rename the Folder "X", Move the Folder "X" Into…, Move to Trash.
- **files/**: file-commands.js Add a File to/from …, Link Folder, Link a OneDrive Folder to "X",
  Unlink a Folder from "X", Unlink Folder; folder-browser.js OneDrive Folders, Add a File.
- **settings/**: settings-model.js Note Window, Key Hints, Codes and Hours, Time Off and Sick
  Time, Linked Folders, Data Folder; settings-page.js Copy Path. **windows/note-window.js** By
  Screen, Right Third, Whole Screen.
- **triage/**: Triage Inbox; Into Resources › a Folder, Under Another Note…, Make It a Project,
  Make It an Area, Turn into a Task and Trash the Note.
- **status/status-commands.js**: Log It, `Status History · X`.
- **live/**: Agreed in This Meeting (agreed-card.js, live-context.js), On This Note, Open Note
  Window.
- **diagrams/**: Insert Diagram; Mermaid names Entity Relationship, User Journey, Git Graph, C4
  Context, XY Chart, Flowchart (ELK Layout), Agent Flow, Event Modeling, Tree View, Wardley Map,
  Use Case; group Most Used.
- **Dialog field labels** (decision c): the label part only, e.g. First Name, Due Date (leave it
  empty for none), Template Name, Starts On, Length in Working Days, Default Code, Working Day
  Starts, What Happened, Where It Is.
- **paradigm/api/files.py:75** (backend): "Add a File to {}".

Leave: question-phrased dialog titles, "…is gone" headings, status chips, dropdown values
("this week", "most overdue", "Hub: any ▾", "Choose a hub…", "No template: an empty note"),
tooltips, aria-only text, hint-bar words, `?` help text.

Tests that assert changed labels (update them; prefer selectors by data-action/class over text):
test_history.js:115,128,148,391; test_import_panel.js:73-75; test_today_import.js:96-97,148,185;
test_calendar_import_wiring.js:69,88,368; test_task_page.js:134-138; test_today.js:184,195;
test_capture_sheet.js:84-85,128,315; test_phases.js:184; test_people.js:266,292,389,659;
test_hubs.js:284,296,309,356-357,385,469; test_plan_tasks.js:230; test_meetings.js:134;
test_live_page.js:239; test_mermaid_help.js:385; test_ui.js:218,222,231; test_calendar_focus.js:41;
test_live_context.js:177; test_landing.js:212,222,250; test_settings.js:171.
