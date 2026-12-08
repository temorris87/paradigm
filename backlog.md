# Backlog

Features in build order. "build feature" takes the first unchecked item.

- [x] App launcher: running `paradigm.py` (from a terminal or by double-clicking it in File
  Explorer) starts the local server and opens the app in the browser (done 2026-11-21)
- [x] Windowless launch on Windows: double-click `paradigm.pyw` for just the browser tab (no
  console window); errors show in a message box (done 2026-11-21)
- [x] Security groundwork: Host/Origin checks, security headers, stream limit (done 2026-11-21)
- [x] Reusable Vim text editor component (`<pd-editor>`) (done 2026-11-21)
- [x] Markdown renderer: a pure module (static/js/markdown/) turning Markdown into HTML for the
  full syntax list (GFM, task lists, images, tables, footnotes, ==highlights==, Obsidian callouts
  with folding, [[wiki links]]); raw HTML and emoji shortcodes stay text (done 2026-11-21)
- [x] Live preview in the editor: notes render in place as you type; the block holding the cursor
  shows raw Markdown; variable-height scrolling; links open in a new tab (done 2026-11-21)
- [x] Security audit of vendored KaTeX and Mermaid: written report, go/no-go per library (CSP fit,
  no eval or network, CVEs, sanitising, pinned files with hashes) (done 2026-11-21)
- [x] LaTeX math ($…$ and $$…$$) with vendored KaTeX, if the audit passes (done 2026-11-21)
- [x] Mermaid diagrams with vendored Mermaid, if the audit passes (done 2026-11-21)
- [x] Notes in SQLite with a hierarchy: the database layer (connection, numbered migrations,
  repositories), notes that nest under other notes (hierarchy designed with Tyson), and
  [[wiki links]] that resolve to notes in that hierarchy; the editor opens and saves real notes
  in place of the scratch buffer (done 2026-11-21)
- [x] Escape in insert mode is not putting me in normal mode. (done 2026-11-21)
- [x] Images: paste from the clipboard and drag-and-drop, stored in SQLite, downscaled above
  ~1600 px wide (needs notes in SQLite) (done 2026-11-21)
- [x] Export a note as one self-contained .html file (:export): images inlined, diagrams as SVG,
  maths as MathML, no scripts; wiki-linked notes at the same level or deeper are bundled in,
  links higher up become plain text (needs notes in SQLite) (done 2026-11-21)
- [x] Design heading colors to be uniform, size and underlines should give the
  heading away, not the color. (done 2026-11-21)
- [x] Narrow layout: one column for the right third of a wide screen; the notes tree becomes a
  drawer under ~1400 px wide (docked when wider); a top bar with a navigator button and the
  breadcrumb (done 2026-11-21)
- [x] PARA hubs: top-level notes are projects, areas or resources (`:project`, `:area`,
  `:resource`); unfiled ones sit in an Inbox; the navigator is grouped Inbox / Projects / Areas
  / Resources (done 2026-11-21)
- [x] Hub page: the hub's note above a tabbed section panel (Notes first, an area's Projects, a
  project's area on the hub line), collapsible and expandable, with its own key table (done 2026-11-21)
- [x] Archive and restore a hub with everything in it; collapsed Archive section; links to
  archived notes look muted (done 2026-11-21)
- [x] People: a shared directory with their own notes, linked to hubs with a role; a People tab
  on hubs and a People page with filters (done 2026-11-21)
- [x] Meetings: dated meetings in one hub with attendees and a note for minutes; a Meetings tab on
  hubs and people, a Meetings page, filter dropdowns (hub, period; an area includes its projects) (done 2026-11-21)
- [x] Decisions and open questions: records in a hub (optionally from a meeting, with people); a
  Decisions tab and a Questions tab (open first) on hubs, meetings and people (done 2026-11-21)
- [x] Backlinks: an index of wiki links; a Linked from tab on resources (and any note later) (done 2026-11-21)
- [x] Home: active projects by area, the Inbox count, open questions, and room for today's tasks
  and meetings (done 2026-11-21)
- [x] Note menu on the last crumb: clicking the open note's crumb opens its actions (rename,
  move, new note beside / under, file as project / area / resource / Inbox, archive or
  restore, export, trash with a confirm); a Go to note picker in the top bar; shared menu,
  picker and form dialogs for the items after it (done 2026-11-21)
- [x] Hub line controls: change a hub's kind and a project's area; edit a person's
  organisation, job title and email; a meeting's or record's date and time; mark a question
  answered or reopen it; add and remove the people on a decision or question (done 2026-11-21)
- [x] Hub tab actions: an add button on every tab (note, person with a role, meeting,
  attendee, decision, question), remove and change role on rows, empty tabs offer the
  button; a + on each tree group; New person and New meeting on their pages (done 2026-11-21)
- [x] Trash view: trashed notes are kept for one week, then deleted for good; a Trash page
  lists them and restores a note (with the notes under it) (done 2026-11-21)
- [x] Meetings tidy-up: meetings out of the sidebar, no notes under a meeting, the date a
  field and not part of the name (meetings may share a name), no `~` on empty editor lines
  (done 2026-11-22)
- [x] Pages as layouts: a card under the breadcrumb (a project's status, due date, area,
  people, next meeting), a label over every text box (Outcome, Purpose, Agenda + Notes, Why,
  Answer), sections under the text in place of tabs; people get first and last name and phone
  (done 2026-11-22)
- [x] @mentions: `@Name` links to the person, with completion after `@`; a person's page lists
  what they are on (live, archived) and Backlinks with the mentioning lines; renaming someone
  offers to rewrite their mentions (done 2026-11-22)
- [x] Decisions and questions from selected text: select, right-click, Add question… / Add
  decision…; the record rolls up to the hub, its area, the meeting and Home; the source text
  gets a badge; Answer… writes the answer into the question (done 2026-11-22)
- [x] Two windows: notes open in their own window (right 1/3 on a wide screen, full screen on
  the laptop, one reused window); the main window is wide; Calendar and Time become pages in
  the main window instead of popups (done 2026-11-22)
- [x] Tasks as records: a Tasks section instead of `- [ ]` lines, one level of subtasks shown
  as counts, delegation to a person with a follow-up date and a Waiting on list; tasks,
  questions and decisions roll up to their project only, areas show per-project counts (done 2026-11-22)
- [x] Phases and milestones: phases are notes with start/end days (Tasks + Notes), milestones
  are dated points; every date change is audited (baseline, slip, history, reason) (done 2026-11-22)
- [x] Wide project and area dashboards with a Gantt chart (drag to move/resize phases;
  an area's Gantt has one bar per project) and a projects table on areas (done 2026-11-22)
- [x] Note templates: a Templates group, Insert template… with {{date}} {{title}} {{cursor}},
  New note from template (done 2026-11-22)
- [x] Plan templates on areas: phases, milestones and tasks in days from the start, applied to
  a project from a start day; Save as plan template… from a project's Gantt (done 2026-11-22)
- [x] OneDrive files: a file record whose OneDrive link is the truth, attached to many notes
  and meetings; names filled from a linked, synced OneDrive folder (done 2026-11-22)
- [x] Simpler resources and calmer dashboards: resources are plain notes in folders (not hubs);
  project and area dashboards in two fixed lanes, Act and Know, under the full-width text
  (done 2026-11-22)
- [x] Next action: one flagged open task per project, area or phase (`n` on a task row; with
  none flagged, the first open task). Shown as NEXT on the dashboard, in an area's Projects
  table and in the Week tray. Migration 022 `tasks.is_next` (1e, 1f, 2h) (done 2026-11-22)
- [x] Status log: `:log`, `L` and Log status… make a dated entry with a health (on track / at
  risk / blocked) on a project or area. "Where I am" comes first in Act; the latest log shows
  in the header badge, the area table ("updated N d ago", red at 14 d) and the navigator dot.
  History, and "since last log" suggestions taken from date moves, decisions and done tasks.
  Migration 023 `status_logs` (1e, 1f, 2l) (done 2026-11-22)
- [x] Today replaces Home: a Now card, a day timeline with free gaps, one ranked Up next
  (overdue → follow-ups due → due today → due soon → next actions → questions waiting over
  7 d), project status and the Inbox. Keys `j k Space s d z o`. Empty-day state (1c, 2m) (done 2026-11-22)
- [x] Week: Calendar and Time become one page with Plan / Timesheet / Settings. Each day gets
  a capacity bar (meetings, focus, free), the tray is grouped Overdue / Due this week / Next
  actions / Follow-ups with estimates, the "due" strip shows due tasks and milestones, and a
  footer shows time so far. `s` drops a task into the first free slot before its due day.
  Migration 024 `tasks.estimate_min` (1d, 2c) (done 2026-11-22)
- [x] Top bar and palette: the top bar becomes Today | Week, a palette field and Window ▾.
  `:` opens the palette: Recent, Pages and every command with its key, all read from the
  central key tables. Go to, People, Meetings, Calendar, Time and Trash leave the bar; the
  palette must reach everything they did first (1c, 2a) (done 2026-11-22)
- [x] Navigator: Today and Week pinned at the top with counts, the Inbox count as a pill with
  File all…, a health dot and stale age on projects, note counts on folders, and a save state
  in the footer (2b) (done 2026-11-22)
- [x] Meeting capture: on save, `T:` `D:` `Q:` lines become a task, decision or question
  (`@Name`, `!day`), with an inline badge and a parse hint while typing. In a `T:` line, a
  name first in the sentence delegates the task to them ("T: @Tom send the numbers");
  anywhere else it is a task I owe them ("T: send @Tom the numbers"). A Prep box on meetings
  lists open questions with the attendees, follow-ups waiting on them, and what happened last
  time. The Meetings page is grouped by day with a Prep column (1g, 2d) (done 2026-11-22)
- [x] Note window context strip (Now block, time left, next meeting with a prep link) and
  `:t {text} [@Name] [!day]` for a quick task (1h) (done 2026-11-22)
- [x] People as 1:1 prep: "I owe them" (`tasks.for_person_id`) and "To raise next 1:1"
  (`person_topics`; `@Name ?` lines add one), plus Start 1:1 notes. The People page gets Open
  items / Everyone and counts for each. Migration 025 (1i, 2e) (done 2026-11-22)
- [x] Page refresh: question and decision page (Raise at, turn into decision), phase page
  (slip in words), full plan with date history, plan template page, folder page with Linked
  from, Inbox triage dialog, Delegate with "at our 1:1", Edit dates showing the knock-on
  effect, Trash with "Gone in", and the disconnected banner copy (only promise kept changes
  once `note-session.js` can keep them through a disconnect). New token `--fs-2xl` (2f–2m) (done 2026-11-22)
- [x] Tables like worknotes: new table, Tab / Shift-Tab / Enter between cells in insert mode
  (inside a table row only), columns kept aligned, sort by a column, align a column, a paste
  of Excel/Word cells becomes a table, copy a table for Word/Excel (done 2026-11-23)
- [x] Start a plan on a new project: the dashboard's Plan strip always shows on a project
  (empty: + Phase, Apply plan template…, Gantt gp); `gp` works anywhere on a project's or
  area's dashboard; a Plan command in the palette (done 2026-11-23)
- [x] Live preview: no blank line between a list item and its sub-bullets; the block under the
  cursor stays rendered in normal mode (a cursor marker beside it, nested bullets their own
  units) and shows raw Markdown only in insert mode (and in a visual selection or search match)
  (done 2026-11-23)
- [x] On call: paste the Excel on-call sheet (Role + one column per week) into an On call tab
  on the Week page; this week's names on Today and in the Week bar; a person's next on-call
  week on their dashboard (done 2026-11-23)
- [x] Add ability to remove folders from Project/areas and other locations where folders are added (done 2026-11-25)
- [x] Auto shutoff of the server does not work on Mac (done 2026-11-25)
- [x] A second Ctrl-C while Paradigm is stopping leaves it half-stopped (no "Paradigm stopped" in the log, the tidy-up skipped) (done 2026-11-25)
- [x] I want to have the popup window that takes up the 1/3 of my screen to be a markdown view
  of any note and the note content should be visible on the main page. The reasoning behind
  this is to get rid of the weird behavior that real time rendering in the vim windows is
  causing. The real time view on the main 2/3 screen page should show where the cursor is so
  when I share my screen with just the 2/3 window, people are able to see where I'm typing while
  I focus on the right 1/3. (done 2026-11-26)
- [x] On Chrome on windows, the heading and column on the calendar doesn't align with the content. (done 2026-11-26)
- [x] I want to remove the next task feature and show all tasks on the calendar view when
  scheduling my week and days. I should be able to filter by project / area so I can narrow in
  on what I want to work on. (done 2026-11-26)
- [x] Remove generic teams boilerplate text from agenda imports. (done 2026-11-26)
- [x] Tasks should have their own page. Subtask names should be aligned underneath and indented
  slightly under the task name. Subtasks should render with their own notes column on the task
  page. Subtasks should be able to have subtasks. (done 2026-11-26)
- [x] Moving a meeting around on the calendar always opens a new meeting dialog: bug. (done 2026-11-26)
- [x] Holiday time and PTO time should show on calendar. (done 2026-11-26)
- [x] Work display resolution is 5120x2160, the right 1/3 is slightly misaligned by default when
  it loads. (done 2026-11-26)
- [x] The "Cancel the meeting" dialog opens with the focus on its destructive button, so
  pressing Enter straight away cancels the meeting: focus the safe choice instead. (done 2026-11-26)
- [x] In the Delegate dialog, typing part of a person's name ("Dana") then Enter makes a new
  person instead of picking the existing one (Dana Northwind): too easy to make duplicates. (done 2026-11-26)
- [x] Escape on a calendar block's menu leaves the focus on the page body instead of the block. (done 2026-11-26)
- [x] The main window once jumped to the Live page instead of staying on the task page it had
  open, after a note had been trashed (seen once, not reproduced). (done 2026-11-26)
- [x] `:trash` in the main window acts on the note behind its view (the dashboard last open
  behind the Live page, the task page or Today), not on the note on screen: it can trash a
  whole hub by mistake. (done 2026-11-27)
- [x] Theme tokens, no visual change: every color moves to role tokens (surface, text, border,
  accent, state, kind, chart; list in docs/ui-audit.md), the current look becomes
  `css/themes/nord-dark.css`, plus `css/themes/_template.css` and a theme table
  (`js/theme/themes.js`, `<html data-theme>`); a gate test fails on `--nordN` or raw hex outside
  `themes/` and on a theme missing a token. Screens match before and after. (done 2026-11-27)
- [x] Nord Light, the default theme: `themes/nord-light.css` from the Figma "Paradigm UI"
  variables (Foundations page), text colors at 4.5:1 or better; dark stays as a file, out of the
  table. (done 2026-11-27)
- [x] Shared look from the redesign: status chips (state and kind tones), the key-hint bar at
  the foot of each view, one focus ring, menus and dialogs on the overlay surface. (done 2026-11-27)
- [x] People and the person page as in Figma (People, Person · Ada Park): Waiting on / I owe
  aligned on the 3-column grid; "Next 1:1" counts only meetings still to come. (done 2026-11-27)
- [x] Week as in Figma (Week · imported / not imported): calendar import is file-only. With no
  import this week, the calendar greys out under a centered Import panel (drop the .ics, or
  `i` to pick it; "Plan without it"). The `<data>/import/` folder scan goes. (done 2026-11-27)
- [x] Today as in Figma (Today): the same Import panel ("Not today"), and plain wording for
  the free time left. (done 2026-11-28)
- [x] Project page as in Figma (Project, Project history): it shows now and next (this week
  on); each section's older entries go to the project's own History page (`g h`). (done 2026-11-27)
- [x] Task page as in Figma (Task): Notes is the main column; Subtasks, Emails, Files, From and
  History in a side column, so it reads well shared at 1280 with the note window on the right
  third. (done 2026-11-27)
- [x] Capture by key (Figma: Note window · capture by key, Share · meeting capture): `\t` `\q`
  `\d` on a line open a capture sheet docked at the foot of the editor (who, I owe / they owe,
  follow-up day; Enter / Tab / Esc) and replace the `T:` `Q:` `D:` syntax; the meeting page shows
  "Agreed in this meeting". Old `T:` lines stay plain text. (done 2026-11-27)
- [x] Files: "Add file…" opens the Windows file picker (tkinter's dialog in its own process,
  starting in the hub's linked OneDrive folder) in place of the text-search picker; a file from
  a folder not linked yet offers to link it. If tkinter is missing, a folder browser inside
  Paradigm. (done 2026-11-27)
- [x] Emails on tasks: drag a .msg from Outlook onto a task (or `:attach`); our own stdlib .msg
  reader (compound file) takes subject, sender and date; "Reply needed" / "Replied" on each;
  Open / Reply opens the saved .msg in Outlook. (done 2026-11-27)
- [x] `:new` and `:child` in the main window place the new note beside or under the note on
  screen (016's `screenNoteId()`), not the hub hidden behind a page: on Today, Week or People
  they say "E: no note on this page"; on Live they use the Live note. (done 2026-11-27)
- [x] A plain note's URL opened straight in the main window (`/?note=16`) leaves the note before
  it as the note on screen, so `:trash` there trashed that one (Ada Park, in a browser check on
  sample data). The note on screen must follow what the main window shows. (done 2026-11-27)
- [x] Week, Timesheet tab at 1400 px wide: the right-hand panel ("Check before you submit", "This
  week off", "Not counted") is drawn over the hours grid's Thu, Fri and Total columns. (done 2026-11-27)
- [x] Edit a task's notes in the note window: the task page's Edit opens them there, with a
  "Live · editing in the note window" chip on the task page while they are open. (done 2026-11-28)
- [x] When a note is closed, the preview should also close. (done 2026-11-28)
- [x] Follow ups should only show up on Today if they need to be followed up on that day. They
  should appear at the top. (done 2026-11-28)
- [x] For pages that have multiple columns, h and l should work from vim key bindings to move
  left and right, not having to only use j and k. (done 2026-11-28)
- [x] If the f key is free, I want to be able to use it (or another key if it's not free) to use
  as a find key similar to vim plugins that let you hit the f key and quickly follow links. A
  letter or letters should pop up that I can type to select that item. (done 2026-11-28)
- [x] Shift H should take me to the previous page I was on, Shift L should take me forward to
  the page I was last on. (done 2026-11-28)
- [x] Move all settings into a gear icon setting. (done 2026-11-28)
- [x] Previous, This Week, and Next Week buttons shouldn't move as the width of the date's text
  adjusts. I should be able to keep clicking the same location to move forward or backward with
  ease. (done 2026-11-28)
- [x] On call entries should be editable in case someone ends up with a replacement. (done 2026-11-28)
- [x] I need a solution for mermaid diagrams on notes to insert preformatted text for all
  supported diagram types. I also need some solution for showing me possible syntax within that
  diagram type -- must be context sensitive -- to help me write diagrams quickly. (done 2026-11-28)
- [x] Mermaid help fixes (from the browser check of batch 2026-11-27d): a ‹blank› stays in the
  text until it is typed over, so a template left as inserted still draws (15 of 36 types broke
  after Esc); flowchart reads the target of an edge that has a shape (`B -->|yes| C[Do this]`);
  Ctrl-Space after a node written with its shape (`A[Again] `) offers edges; Insert diagram… with
  the cursor inside a mermaid block puts the new block after that block's closing fence. (done 2026-11-28)
- [x] Small fixes from batch 2026-11-27d: Today's Import panel says "the tray still works" (Today
  has no tray); Today's "to file" rows go stale after Don't import on the Week; switching the note
  window from a task's notes to a note drops what is typed meanwhile; the follow-up route logs on a
  done task, and a failed redraw after logging can log it twice; Settings shows time-off dates raw
  and Escape does nothing on a Note window choice; hovering a changed on-call name says "Open …",
  not "was …". (done 2026-11-28)
- [x] Code highlighting for code blocks. (Figma first)
  (Settled 2026-11-28: languages are Apex, SOQL, SOSL, Visualforce, Lightning components (Aura,
  LWC: JavaScript, HTML, CSS), Java and Python.) (done 2026-11-28)
- [x] Remove people and templates from the sidebar, but find a location to put them back on the
  UI. (Figma first) (done 2026-11-28)
- [x] Remove today and Week from the top of all the UI's, can get to that view from the
  sidebar. (Figma first) (done 2026-11-28)
- [x] Time off Kind on setting page should match the UI, the sizing is weird. (Figma first) (done 2026-11-28)
- [x] When loading a page, default to ensuring the top of the page is loaded. Sometimes pages are
  randomly loading halfway down and in other various locations. (done 2026-11-28)
- [x] I don't need toggleable dropdown in the sidebar, each link should just take me to the
  landing page for that item. I can navigate deeper from that page. (Figma first) (done 2026-11-28)
- [x] The key hints at the bottom should only show if it's toggled on in the settings. (Figma first) (done 2026-11-28)
- [x] h and l should support also going into and out of the sidebar.
  (Settled 2026-11-28: on Week, Timesheet and On call, h and l no longer change the week; [ and ]
  still do.) (done 2026-11-28)
- [x] Live view should not show the sidebar. Let's also revision what the person I'm sharing my
  screen with can see. I'm thinking notes could have a context view with a toc on the sidebar
  instead. Let's think about this. (Figma first) (done 2026-11-28)
- [x] A \ context menu on vim pages, outside of vim edit mode (normal mode): typing \ pops up a
  menu where I get to see options for commands, building onto the \ keys that are there
  (\t \q \d). Example, :diagram is a necessity because I won't always remember that. Audit other
  commands that might make sense here. (Figma first)
  (Settled 2026-11-28: the menu pops up as soon as \ is pressed, with no delay.) (done 2026-11-28)
- [x] Open the app at `http://paradigm.localhost:PORT/` as well as `127.0.0.1` and `localhost`:
  Chrome, Edge and Firefox resolve `*.localhost` to loopback themselves, so no hosts file or admin
  rights are needed on Windows. Add it to the Host/Origin allowlist (`paradigm/web/security.py`)
  make it the address the launcher opens; settings kept in browser storage stay per address. (done 2026-11-28)
- [x] Code highlighting fixes (from batch 2026-11-28b): a method name after `.` is coloured as a
  keyword (`accMap.get(id)`, `Database.update(a)`, JS `Array.from`), and a lower-case variable
  named like an Apex built-in type (`id`, `date`) is coloured as a type. (done 2026-11-28)
- [x] Back and forward: two very quick `H H` or `L L` presses can store the wrong scroll for the
  page in between, so a later Back to it opens at another page's scroll. (done 2026-11-28)
- [x] Remove the left sidebar entirely. Use icons along the top where the person, templates, and
  settings icons already are. Remove the hamburger menu icon and any code for it, it does nothing
  now. Go to or Run should change icons to a magnifying glass. (Figma first) (done 2026-11-28)
- [x] The backlinks should be front and center on the person page and the Notes section should be
  where the backlinks are: switch their places. (Figma first) (done 2026-11-28)
- [x] With the sidebar gone, there will be some more real estate on all of the pages. Look at
  reformatting layouts to take advantage of that space in a clean manner. (Figma first) (done 2026-11-28)
- [x] Look through all text on the site and use title case as much as possible. Examples on the
  Week page: To plan → To Plan, To file → To File, etc. (Settled 2026-11-28: labels only:
  headings, sections, tabs, buttons, menu items, column headers; sentences stay sentence case.) (done 2026-11-29)
- [x] Bug: some modals can't be left without selecting something. All modals should let me hit
  Esc to cancel out of them. (done 2026-11-28)
- [x] Tasks shouldn't have a late days card; instead they should be organized in subheadings:
  Late Tasks, Follow Up, etc. Time estimates don't need to show up on the project page.
  (Settled 2026-11-28: the grouping applies to every task list, not only the project page.)
  (Figma first) (done 2026-11-28)
- [x] Projects don't need a people list at the top of the page, since there is a related list in
  the right column. (Figma first) (done 2026-11-28)
- [x] Phases should be the first-class citizen of projects. Phases should have a dashboard
  similar to the project page; talk through what this could look like, with full design
  questions, before building. (Figma first) (done 2026-11-28)
- [x] Plan templates should live under an Area: it should be the templates dashboard. I should be
  able to create both kinds of templates (text and plan) from there. (Figma first) (done 2026-11-28)
- [x] Plan templates should support using text templates. Example: I make an Incident plan that
  has a 3 day SLA and a 2 day deployment plan that I can reuse on any project. (Figma first)
  (Settled 2026-11-28: both: plans built from reusable plan blocks, and phases or milestones
  that bring a note made from a text template.) (done 2026-11-28)
- [x] Clean up links on all pages: no key hints inside link and button text (e.g. "Gantt gp" for
  go to Gantt), just the label. (Figma first) (done 2026-11-29)
- [x] Gantt scheduling from estimates: when building a Gantt chart, from scratch or from a plan, I
  can add tasks with an estimate and an assignee, including placeholders (Dev 1, Dev 2) that are
  filled in with real people later, and their dates are worked out automatically from each
  piece's length. (Figma first)
  (Settled 2026-11-28: tasks run side by side unless one is given a prerequisite task, then it
  starts after that one ends; dates skip weekends and time off, but each bar is drawn through
  those days as one solid rectangle, with no gaps.) (done 2026-11-29)
- [x] The Gantt chart's today line should be one solid line, not broken up as it is now. (done 2026-11-29)
- [x] Log sick time and PTO from the Week view, with the same ways already used to add tasks and
  meetings to the calendar, instead of going into Settings. (Figma first) (done 2026-11-29)
- [x] The top bar with the icons stays visible at all times instead of scrolling away with the
  page. (done 2026-11-29)
- [x] In the top bar, the PARA icons go in their own group, and the Today / Week icons in
  theirs. (Figma first) (done 2026-11-29)
- [x] The task headings (Follow Up, Late Tasks, Due This Week, …) become dropdowns or tabs that
  shorten the task list, each with a count badge like the Today count in the top bar.
  (Figma first) (done 2026-11-29)
- [x] Remove "time so far" from the foot of the Week calendar. (Figma first) (done 2026-11-29)
- [x] Remove the Timesheet button at the bottom right of the Week page: the Timesheet toggle at
  the top already does it. (Figma first) (done 2026-11-29)
- [x] Remove the hints on the Week calendar about dragging onto the week or pressing `s`.
  (Figma first) (done 2026-11-29)
- [x] Timesheet column headers are just Mon, Tue, Wed, … (Figma first) (done 2026-11-29)
- [x] Remove the Copy for timesheet button and all the code behind it: nothing copies the
  timesheet out, and the time entry system can't take it in. (Figma first) (done 2026-11-29)
- [x] On the Timesheet, the project name doesn't need to sit next to the time code.
  (Figma first) (done 2026-11-29)
- [x] On call: the table is centered on the page, and I can move earlier and later through the
  schedule. (Figma first) (done 2026-11-29)
- [x] Inbox: remove the line at the foot of the page that starts "Newest first. F: File all…".
  (Figma first) (done 2026-11-29)
- [x] Remove the `/` hint on the project page's search bar. (Figma first) (done 2026-11-29)
- [x] Remove the help text at the foot of the project page ("Most at risk first, …"), and the
  same kind of text on the Area, Resources and Archive pages. (Figma first) (done 2026-11-29)
- [x] A UI control to archive and unarchive. (Figma first) (done 2026-11-29)
- [x] Gantt: past a certain length the chart scrolls left and right, so a long one stays
  readable. The chart takes the Gantt page's full width; its history opens in a modal instead of
  the right column. (Figma first) (done 2026-11-29)
- [x] Gantt: the dashed "where it was first planned" mark is hard to see in the current color
  scheme. (Figma first) (done 2026-11-29)
- [x] Scope creep report: show where scope creep happened at the project level, from the date moves
  logged after a project's Scope Finalized toggle is on. (Figma first) (done 2026-11-29)
- [x] Week: dragging Sick or Time Off onto the calendar works like other items: it sets the start
  time where it's dropped, and I can then drag it. Today it always ends at 5, but sometimes I need
  a doctor's appointment earlier in the day, or I take only part of the day off and work the rest.
  It shows on the calendar as a time block, so I can't schedule other things there. (Figma first) (done 2026-11-29)
- [x] Task planner widgets: Late Tasks, Follow Up, Due This Week, Later and No Due Date use icons
  with numbers. Remove All as an option from every task filter: it overloads the UI.
  (Figma first) (done 2026-11-29)
- [x] Project page: the Outcome pushes vital information down, yet it's only a simple reminder of
  what the project is about that I don't always need to read. Find ways to resolve this, perhaps
  like the Purpose on the Area page. (Figma first) (done 2026-11-29)
- [x] Project page: the Gantt chart's title still shows "Gantt g p"; remove the key binding from
  the title. (Figma first) (done 2026-11-29)
- [x] Decisions and questions sit in tabs side by side on the UI component, with icons like the
  task box uses. It shows Decisions when there are no open questions, otherwise the open
  questions. (Figma first) (done 2026-11-29)
- [x] Gantt stories: a user story is the thing planned on the Gantt. It has an ID (US1), a title,
  its story text ("As a … I want … so that …") and acceptance criteria (in its notes), and a
  place in the project's priority order. Its steps come from the project's step list: Build →
  Test by default, which a project setting can change (e.g. Design → Build → Review → Test). A
  step with 0 days is skipped. Each step is a task with its days and who (you, a person or a
  role), so it still shows in task lists and on the task page. A story's steps follow each
  other, and a story can wait for one or more other stories. Today's scheduled tasks become
  one-step stories, and Add Task becomes Add Story. (Figma first) (done 2026-11-29)
  Figma: [Stories view](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=82-2682), [Edit Story](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=85-2849), [Plan Settings](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=85-2919).
- [x] Gantt queue and capacity: each person or role works one step at a time, taking stories in
  priority order once the stories they wait for are done, so the end date is honest (in the
  roleplay Ben ran four builds at once and the plan looked on time). Each person or role has a
  capacity % for the project (100% by default), set on a Team strip (today's Roles strip,
  people and roles together), and it stretches their steps. The strip shows what each one has
  booked and when they are free: "Ben 50% · 14 d · free from Tue 5 Jan". (Figma first) (done 2026-11-29)
  Figma: [Stories view](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=82-2682), [People view](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=83-2764), [Team member](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=85-2961), [Team role](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=85-2978).
- [x] Gantt forecast against target: the plan's head says "Work ends Tue 22 Dec · Go-live Fri 11
  Dec · 7 working days late" (or "3 d spare"). A milestone stays a fixed target and is drawn
  red when the work ends after it. With no Due set, the project's Due shows the forecast.
  (Figma first) (done 2026-11-29)
  Figma: [Stories view](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=82-2682), [People view](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=83-2764).
- [x] Gantt paste stories: paste a list of stories (`P`) into a project's plan, with a copyable AI
  prompt that writes that list. Each story carries its ID, title, story text, acceptance
  criteria, days and who per step, and the IDs it waits for; the list's order is the priority.
  A second paste shows a preview first, matched by ID: "n new, n changed, n not in the paste".
  Nothing changes until I confirm, and stories not in the paste stay unless I tick "remove
  them". (Figma first) (done 2026-11-29)
  Figma: [Paste Stories](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=84-2833), [AI Prompt](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=84-2860), [Paste preview](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=84-2874).
- [x] Gantt Edit Story: `e` on a story's row, or a click on its name, opens one form with the
  whole story: ID, title, a row per step (days · who), what it waits for, its phase, story text
  and acceptance criteria. I can delete a story there. On the chart, `J`/`K` move a story up or
  down the priority. This is how I fix what the AI got wrong. (Figma first) (done 2026-11-29)
  Figma: [Edit Story](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=85-2849), [Stories view](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=82-2682).
- [x] Gantt small fixes found in the roleplay: Add Story with no phase yet opens Add Phase
  instead of showing an error. A new phase starts on the next working day, not on today when
  today is a Sunday. Who doesn't say New role "Ben" while what's typed still begins a known name. (done 2026-11-29)
- [x] Dashboards fit the window: no dashboard page scrolls down on a 1080p screen at 125%
  (about 1536×730 for the page). The head stays put and the lanes fill the rest of the height,
  their cards sharing it. A card with more rows than fit scrolls inside itself, its heading and
  tabs staying in place, as the People list and the Week tray do; Show All goes. This is the
  frame the next four items build on, for the project, area, phase, person and Templates
  dashboards and Today. Under 1100 px wide, where the lanes stack, the page may still scroll.
  (Figma first) (done 2026-11-29)
  Figma: [Project fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=88-2868), [Area fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=90-2964), [Person fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=91-3070), [Phase fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=92-3133), [Today fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=92-3498).
- [x] Project dashboard fits: the Phases row becomes one compact strip (name, state, dates)
  instead of tall cards, and the right-hand lane's sections (Meetings, Decisions, People, Notes,
  Files, Answered) become one card with tabs and count badges, like the task tabs, so they no
  longer stack down the page. (Figma first) (done 2026-11-29)
  Figma: [Project fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=88-2868).
- [x] Area dashboard fits: the Projects table keeps a set height and scrolls inside, and
  Portfolio, Weekly Digest and the other stacked sections move into tabbed cards so both lanes
  fit the window. (Figma first) (done 2026-11-29)
  Figma: [Area fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=90-2964).
- [x] Person and phase dashboards fit: a person's Backlinks and Together, and a phase's Tasks,
  Milestones and the rest, scroll inside their cards instead of growing the page. (Figma first) (done 2026-11-29)
  Figma: [Person fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=91-3070), [Phase fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=92-3133).
- [x] Today fits the window: Up Next and the day's timeline each scroll inside their own column,
  and the Projects and Inbox column the same, so the page itself never scrolls. (Figma first) (done 2026-11-29)
  Figma: [Today fits](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=92-3498).
- [x] Pare down the plan: a project's Gantt goes back to a bar per phase and a diamond per
  milestone that I drag to move. Stories, steps, waits, Paste Stories and its AI prompt, Edit
  Story, the Team strip and capacity, the queue, the forecast, Scope Finalized and Scope Creep
  all go, and so do day lengths on tasks. Tasks that were steps stay as ordinary tasks.
  A migration drops the tables and columns they used. (done 2026-11-30)
- [x] No status log: Log Status, the health chip, "Where I Am", an area's Health and Latest
  Status columns, its Status tab and Weekly Digest, and History's Status tab go. A migration
  drops status_logs. (done 2026-12-03)
- [x] No phases or Gantt: phases, the phase dashboard, milestones, the project's Gantt and
  everything built on them (the Phases strip, Portfolio, phase templates and keys) go. Tasks that
  sat under a phase stay as ordinary tasks of the project. A migration drops what they used. (done 2026-12-03)
- [x] No hint captions: lines such as "Delegate any task with d; it lands here." and "Every note
  that links or @mentions …, newest first" go from the cards they head. (done 2026-12-03)
- [x] Person page tasks: a person's page has a task list like the other pages, with the same tabs
  and keys, and it gets more room: when someone has 4 tasks I see all 4, not one at a time.
  (Figma first) (done 2026-12-03)
- [x] Backlinks go to the source: opening a backlink, on a person's page or anywhere else, opens
  the note at the line that made the link, not at the top of the note. (done 2026-12-03)
- [x] Dialog Enter on Cancel: in a dialog, Enter on the Cancel button cancels instead of
  submitting. (done 2026-12-04)
- [x] Tab stays in the cards: Tab and Shift+Tab on a dashboard cycle through its cards and never
  leave focus on the page body. (done 2026-12-04)
- [x] Together archived rows: archived rows in a person's Together keep their row buttons when
  unfolded. (done 2026-12-04)
- [x] No card toggles: card headings (Tasks and the rest) lose their ▾/▸ twisty and no longer
  fold, by click or z. Sections that started folded (Answered Questions, Past Meetings, a
  person's Archived) are drawn open, and the folds the browser remembered are dropped. (done 2026-12-04)
- [x] Images in task notes: pasting (insert mode) or dropping an image into a task's notes in
  the note window uploads it and adds its link, as in a note. The task's page in the main window
  draws it (a click opens the image viewer), and an image linked only from a task's notes is
  never swept away. (done 2026-12-06)
- [x] Security review: the security-reviewer threat-models the whole app (local server,
  Host/Origin checks, CSP, uploads and images, linked folders and files, the .msg and .ics
  imports, the vendored KaTeX and Mermaid) and writes a report in docs/security/. Each finding
  is suggested as its own backlog item. (done 2026-12-06)
- [x] Performance testing: a generator for big sample data (about 5,000 notes, 20,000 tasks,
  2,000 images, 2 years of meetings) in a temporary --data folder. Time startup, dashboards,
  Today, the Week, the palette's search, saving and typing on Live against written budgets. A
  report in docs/ says what is slow, and each problem is suggested as its own backlog item. (done 2026-12-06)
- [x] Same-origin request limits: a note can't make the server touch a path or hold a stream.
  `/api/` refuses any `Sec-Fetch-Dest` but `empty` (`/api/image` also takes `image`); Markdown
  images may only be `http(s)` or `/api/image?id=N`; folder and file paths refuse UNC and device
  paths (docs/security/app-review-2026-12-06.md SEC-001, SEC-002). (done 2026-12-06)
- [x] Safe file opening: Open File refuses programs and scripts (`.exe`, `.bat`, `.hta`, `.lnk`,
  `.ps1`, `.js` and the like), and folders can only be linked or browsed inside the OneDrive
  folders (SEC-003, SEC-004). (done 2026-12-06)
- [x] Safe .msg reading: an Outlook file is read with a cap on the bytes read across all its
  streams, and before the database is locked, so a crafted one can't freeze the app (SEC-013). (done 2026-12-06)
- [x] Fast backlinks: resolve wiki links through a title index and a reverse link index kept
  with the link index, so a person's dashboard (and its Backlinks card) no longer resolves every
  link in every note on each draw; open a dashboard with one redraw, not two. Today a busy
  person's dashboard takes 45 s on the big sample set (budget 500 ms; docs/performance.md). (done 2026-12-06)
- [x] No hidden redraws: while a page (Live, Today, the Week...) covers the dashboard, a change
  redraws only the page shown, and the dashboard is drawn when it shows again, so a save in the
  note window never stalls Live (11 s on the big sample set; docs/performance.md). (done 2026-12-06)
- [x] Shared task entries: build the task entries once per draw and group tasks and records by
  note once, so a big project's dashboard (History counts, People card) and Today's Projects
  card stop rebuilding all tasks per meeting, person and project (528 ms on the big sample set,
  budget 500 ms; docs/performance.md). (done 2026-12-06)
- [x] Full-text search: search the words inside note bodies, task notes, meetings, decisions and
  questions (SQLite FTS5, kept up to date on save), not only titles. Results show the matching
  snippet and the note or task's place, and open at the match; from the top bar's search and
  `:find`. Today `fiscal_period` or `rollback` written in a task's notes finds nothing.
  (Figma first) (done 2026-12-07)
- [x] Tasks you can find and link: tasks, done ones included, are listed in the top bar's
  search and `:find`, and `[[` in the editor completes note and task titles, so a task can be a
  wiki link target (and shows up in backlinks). (Figma first) (done 2026-12-07)
- [x] Timestamp key for work logs: a key in the editor (e.g. `\ n` or `:now`) puts in a dated
  heading such as `## 2026-12-08 Tue 14:30`, so logging steps on a task needs no typing of dates. (done 2026-12-07)
- [x] Notes marker on task rows: a task with notes says so on its row in History and in project
  and Today lists (an icon, or the notes' first line), so a done task holding a work log stands
  out from an empty one. (Figma first) (done 2026-12-07)
- [x] What I worked on: a per-day view of the notes and task notes edited and the tasks done that
  day, reachable from the Week, to answer "what did I do on Tuesday?". (Figma first) (done 2026-12-07)
- [x] Work-log fixes: in a task's notes the `\` menu hides Task, Question and Decision (they do
  nothing there today, silently); long lines in the editor wrap at word breaks, not mid-word
  ("gl.yam / l"); a done task no longer shows its Next block. (done 2026-12-07)
- [x] App window: load the app in its own window (no tabs or address bar) when the OS has a
  browser that supports it installed, otherwise as a tab in the default browser. (done 2026-12-07)
- [x] Window layout on launch: on a wide screen (any resolution, e.g. the work screen's 3840x1600)
  the app opens on the left 2/3 and notes on the right 1/3; on a laptop screen both open full
  screen. A default note page in the Inbox opens with the app, so there is always a notepad
  beside it; opening a different note takes over that window. (done 2026-12-07)
- [x] Notepad window fixes: Dashboard or Home pressed in the notepad gives the main window the
  keyboard; a notepad window that crashed or closed without saying so no longer swallows the next
  note opened (it opens a note window, or says why); a note opened in the first moments after
  launch doesn't leave later notes loading in two windows. (done 2026-12-07)
- [x] Busy notepad: a notepad that takes over 400 ms to answer (a large note, a slow PC) no longer
  leaves the note loading in two windows; a request that arrives after the main window gave up on
  it is ignored. (done 2026-12-07)
- [x] Browser driver: `tools/browser_drive.py` keeps working after the window it is driving closes
  (it moves to another open window instead of failing with "No target with given id found"). (done 2026-12-07)
