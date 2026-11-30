# Tasks, plans and status

How the app behaves. Kept up to date by each feature that changes it.

- Note window strip and `:t` (2026-11-22): under the note window's breadcrumb, NOW (the task
  block on now: its time, what is left, a bar moving each minute) and Next: the meeting starting
  within 2 h (a link to it and its Prep); hidden when neither is near. `:t {text} [@Name]
  [!day]` puts a task on the open note's hub without leaving the note, its words read as the
  old T: lines were (a name first: theirs to do; later: I owe them; `:t` keeps this reading
  since T: lines went, 2026-11-27); while it is typed a hint over the command line
  says what it will make (`editor.hints`, pd-editor.js).
- Tasks (Tyson, 2026-11-22: records, not text; this replaced the `- [ ]` tasks): a task
  belongs to one note (a project, an area, a phase, a milestone, a meeting, any note) and is
  made in that page's Tasks section (+ New Task, `a`, or `:task [!]{text}`, ! due today).
  Subtasks nest (2026-11-26): a task plus at most 4 levels under it (deeper: "Subtasks go 4
  levels deep"). A Tasks section lists a task once with "2/5 subtasks", counting every level;
  Enter (or a click on its title) opens its own page (below), `z` (or a click on its ▸) opens
  it in place: its notes, every level of subtasks, each box under the start of the title above
  it, and + Add Subtask for direct ones (deeper ones are added on the task page). Row buttons:
  Done (Space), Edit… (`e`: text, due; no notes field since 2026-11-27, the notes are written
  in the note window from the task's page), Delegate… / Take Back (`d`), Delete (`x`; it
  takes every subtask under it, and its confirm says how many and opens on Cancel; a task
  with logged time keeps its row, so the timesheet doesn't change). Marking a task done marks
  every open subtask under it done too, at every level, delegated ones included, with today's
  done day; ones already done keep theirs (Tyson, 2026-11-26). Reopening reopens that task
  alone, and ticking the last open subtask leaves its parent open. A subtask keeps its parent:
  no indent or outdent. A delegated task shows "→ Name, follow up …" (red past
  the follow-up day), leaves the Week tray (but for Follow-ups, when its follow-up day is in
  the week shown or before), and is listed in Waiting on (Home) and
  They Owe Me (the person's page). Roll-up: a project lists its tasks and those of the notes inside it;
  an area lists its own only, and each of its projects in Projects with that project's
  counts (open tasks, decisions, open questions, next milestone).
- Task page (2026-11-26; laid out as in Figma, Tyson, 2026-11-27, where Figma wins over the old
  page; `?note=HUB&task=ID`, `static/js/tasks/task-page.js`): a task's own page in the main
  window, over its note's dashboard (or its hub's); from the note window's sheet Enter shows it
  in the main window. The breadcrumb is the hub › each parent task › this task, each a link.
  - Head (`task-head.js`): ☐/☑ and the title (`--fs-xl`), under it a row of chips: due ("2 d
    late · was due Tue 24 Nov" danger; "Due today", "Due tomorrow" or "Due Fri" within 6 days,
    caution; "Due Fri 4 Dec" further off, neutral; none once done), "2 h estimate" (neutral),
    and one "2 h placed Mon" per block of time, "· done" once over (success). On the right the
    buttons Done (primary; Reopen once done), Schedule, Delegate (Take Back on a delegated
    task, as in hub sections), Edit… (title, due date, estimate, for whom: no notes field;
    it was `e`, Tyson, 2026-11-27), and ··· (the other task actions). The buttons carry no key
    caps since feature 071 (Tyson, 2026-11-29); Space, `s`, `d` and `E` still do them.
  - Facts row, small caps labels over values: PROJECT (AREA or PERSON on those hubs; a link to
    the hub), FOR (I owe it to them, or "—"), DELEGATED TO ("Ben Ortiz · follow up Mon", or
    "—"), NEXT BLOCK (the next block not over: "Mon 30 Nov 10:00–12:00"; else "None · s finds
    Fri 08:00", the slot `s` would take, worked out now; "None" when done, archived or no room).
  - Two columns: Notes, the main one, a card (Notes, Edit (`e`): the notes in the note window,
    below) with the task's notes rendered (maths, diagrams, note links), or "No notes yet. e
    to write them." (Tyson, 2026-11-27); and
    a side column about 24rem wide of cards, in this order (`task-side.js`):
    Subtasks "1 of 2 done", + Subtask (`a`): each row ☐ and the title, a tree (each box under the
    start of its parent's title), on the right "done Thu 26 Nov", "→ Ben · follow up Mon" or
    "due Fri"; done ones struck through and muted. The Subtask | Notes table is gone: a
    subtask's own notes are on its own page. Emails "n to answer", + Attach (below). Files "n",
    + Add file… (below). From a meeting, only for a task with a source in `task_sources`: a
    chip "From a meeting" (or "From a note"), the source's title and day as a link, the quote in
    `--font-mono` with a left rule. History: the task's life newest first, each row a day and a
    line: "Captured in {meeting}" or "Created", "Placed 10:00–12:00 (2 h)" per block, "Done",
    and "Delegated to {name} · follow up {day}", which is undated and listed first (it is how
    the task stands now: the delegation's day is not stored). Derived from what is stored, with
    no event log (Tyson, 2026-11-27; `paradigm/db/task_history.py`, `GET /api/task/history`).
    The one stored log is the follow-ups logged on Today (feature 033, `follow_up_logs`): each
    is a row on its day, "Followed up: {note}" (or "Followed up") then "· next Tue 1 Dec" or
    "· closed", newest first. The logs stay with a task through trash and restore, and go
    when the task is removed.
  - Width: at 1280 px (the main window's share with the note window on the right third) Notes
    and the side column sit side by side and nothing scrolls sideways; under 1100 px (feature 054) the
    side column goes under Notes.
  - Schedule (`s` or the button): the task's estimate (or 30 min) in the first free slot from
    now, before its due day (`firstFreeSlot`, as the Week's `s`): `"{title}" placed Mon 30 Nov
    10:00–10:30`, or `E: No free 30 min before it is due` (`… in the next two weeks` with no due
    day); Next block then shows it.
  - Keys (`task-page-keys.js`), one listbox: the head is the first row, then the side column's
    rows top to bottom (subtasks, emails, files, From, History). `j`/`k`/↑↓, `gg`/`G`; `h`/`l`
    and ←/→ across: the head (over the Notes) is the left column, the side column's rows the
    right, landing on the row nearest in height (2026-11-28; feature 039);
    Space done or reopen, `E` Edit…, `d` delegate or take back, `s` schedule (each on the
    selected subtask, else the page's task); `e` the page's task's notes in the note window;
    `a` adds a subtask under the row (elsewhere: a
    direct one); Enter opens the row (a subtask's page, the email, the file, the meeting or
    note); `o`, `r` and `x`/Delete on emails and files (below); `x`/Delete on a subtask deletes
    it; `J`/`K` move a subtask among its siblings; Escape back to the dashboard. The hint bar:
    `Space` done, `e` edit notes, `d` delegate, `s` schedule, `a` add subtask, `j k` move, `h l` columns, `Esc` back,
    `f` follow, `?` all keys; the rest are in `?`.
  - Notes are written in the note window, never on the page (the main window never edits
    text). The chip "Live · editing in the note window" was first dropped, as the note window
    couldn't open a task's notes (Tyson, 2026-11-27); 031 brought both back (Figma wins, Tyson,
    2026-11-27; below). It redraws when another window changes something; a
    deleted task shows "This task is gone", one on a trashed note "Its note is in the trash" (a
    link to Trash), each with Back; a task on an archived note is read-only (no buttons, "No
    files", "No emails"). Waiting on and I owe rows open it too; the calendar, the Week tray and
    Today keep opening the note (the block menu has Open Task); the palette lists no tasks.
- A task's notes in the note window (Tyson, 2026-11-27; `note.html?task=ID`,
  `static/js/tasks/task-notes-session.js`, `task-notes-live.js`): on a task's page, the Notes
  card's Edit (or `e`) opens the task's notes in the note window, placed as it always
  is, and says `"{title}" notes are open in the note window` (popups blocked: `E: the browser
  blocked the note window: …`). The note window's crumb reads Task › {project or hub} › {task};
  there is no note menu, sheet, captures or note Live page, and its hint bar has only `@` and
  `:w`. The editor holds the notes as Markdown with `@` completion; they save about 1 s after
  typing stops, on `:w` ("{title}" notes saved), and on leaving or closing the window, with
  `POST /api/task/update {id, notes}`. No versions: the last write wins (Tyson, 2026-11-27). A
  failed save keeps the text and says `E: notes not saved: {error}`. Opening another note or
  task there saves them first (`:e!` drops a note's edits, never the task's notes), and again
  once the note has loaded, just before they close, so text typed during the load is kept; if
  that save fails the switch stops, the task's notes stay open and the error shows
  (2026-11-28). A task gone
  says `E: that task is gone (deleted in another window?)`.
  While the note window holds them, the task page shows the info chip **Live · editing in the
  note window** (with its dot) in the Notes card's head, left of Edit, and the card renders the
  notes as they are typed with the caret where the cursor is (the Live page's throttled `live`
  message, carrying `task`). A task page opened later asks (`live-ask`) and shows the chip at
  once. When the note window closes or opens something else the chip goes and the card reads
  the saved notes again (once more a second later, for a save sent as the window closed). A
  task's notes never switch the main window to its Live page.
- Files on tasks (2026-11-27; `static/js/tasks/task-files.js`, `paradigm/api/task_files.py`,
  `task_files`, migration 031): + Add file… on the task page's Files card opens 020's native
  picker starting in the task's hub's linked folder (without tkinter, the folder browser), and
  links the file to this task, not the hub. A file from a folder not linked offers to link its
  folder to the task's hub, as on a hub. Each row: a file icon, the name as a link (Enter, `o`
  or a click opens it with this computer's program), "OneDrive · {folder}" on the right, "·
  from {hub}" when the folder is another hub's. Oldest added first; with none, the hint "Add
  file… opens the file picker in the project's OneDrive folder". `x`/Delete unlinks it from
  the task (`"<name>" unlinked from the task (it stays in OneDrive)`); the file itself is never
  touched. A file gone from its folder is kept, flagged, while a task has it. Deleting a task
  (its subtasks too), unlinking a folder, or purging a hub from the trash drops those links.
- Emails on tasks (2026-11-27; `static/js/tasks/task-emails.js`, `paradigm/files/msg_reader.py`):
  a task's page has an Emails card in its side column, under Subtasks. Drag one or more Outlook
  .msg files onto the page (from classic Outlook, Explorer or Finder), or `:att[ach]` there for
  the file picker. Only the task page in the main window takes them: `:attach` anywhere else (Today, the
  note window) says `E: open the task's page to attach`, and a task row on a dashboard or Today
  takes no drop (Tyson, 2026-11-27). A file that is not a .msg says `E: not an Outlook message
  (.msg): <name>`, one over 30 MB `E: over 30 MB: <name>`, the same email (subject, sender,
  sent time) again `E: already on this task`; the others in the drop still go in. Each row:
  ✉ subject, a chip ("Reply needed", caution; "Replied Fri", or "Replied 20 Nov" past six
  days, success; none for No reply), Reply ↗ while a reply is needed, else Open ↗, and under it
  the sender and the sent date and time, dim. Newest sent first; with none, the hint `Drag an
  email (.msg) from Outlook onto the task, or :attach` ("No emails" when read-only). A new
  email starts as Reply needed: the .msg can't say (Tyson, 2026-11-27). Keys on an email row:
  `j`/`k` go through subtasks and emails as one list; `r` Reply needed → Replied (today) → No
  reply; Enter, `o`, or the ↗ link opens the saved .msg in Outlook (this computer's program for
  .msg; we can't start a reply); `x`/Delete asks `Remove "<subject>" from this task? The saved
  copy is deleted.` (it opens on Cancel). An archived note's task still opens its emails; `r`,
  `x`, drops and `:attach` are refused as read-only. The .msg is read by our own stdlib
  compound-file reader (no third-party tool at work): subject, sender name and email, sent time
  (submit time, else delivery time), as local time; a broken, truncated or looping file is
  refused. The bytes are saved as `<data>/emails/<task>/<id>.msg` with the row; a task deleted
  (`x`) or purged with its note from the trash takes its emails' rows and that folder; a
  trashed note's tasks keep theirs. A saved file gone by hand: `E: the saved email is missing`.
- Task groups (Tyson, 2026-11-28; feature 057, Figma 64:1117; it replaced the "n d late"
  chips): every task list is grouped under subheadings, in this order, a group with no tasks
  hidden: **Late Tasks** (open, not delegated, due before today; its subheading in the danger
  text tone), **Follow Up** (delegated, by follow-up day, no day last), **Due This Week**
  (today to this week's Sunday), **Later**, **No Due Date**. Each subheading shows its count.
  It applies to a project's, an area's, a phase's and a plain note's Tasks (subtasks stay
  nested under their parent, not grouped; a note's done tasks come last under **Done**), the
  Week's To Plan tray (week.md) and Today's Up Next (navigation.md); not the person page's
  cards or a task page's subtasks. Rows say what their group asks: a late one a quiet "was due
  Tue" ("was due 20 Nov" over 6 days ago; no red dot, though the note window's bar still
  counts it in "1 late"), a follow-up "Ben Ortiz · Fri", the others "due Thu". `j`/`k` move
  over the rows and pass the subheadings; `{` `}` still go section to section (no Show All
  limit since feature 077: a long list scrolls inside its card, hubs.md). After a tick, a
  delegation or a new due date the list regroups and the cursor stays on the same task. `static/js/tasks/task-groups.js`.
- Task tabs (Tyson, 2026-11-28; feature 065, Figma 73:2149, 73:2550, 74:2225; tabs, not a
  dropdown): a grouped task list has a row of tabs under its heading, **Late Tasks · Follow Up ·
  Due This Week · Later · No Due Date**, on a project's, a phase's, an area's, a resource's, a
  meeting's and a plain note's Tasks (both windows), Today's Up Next and the Week tray's To Plan
  (the row wraps onto two lines there; To Plan / To File above it stay). There is no All tab on
  any task list: it overloaded the UI (Tyson, 2026-11-29; feature 074). A group's tab shows
  only its rows, under no subheading (a long one scrolls inside its card, feature 077); the
  Done tasks are on the page's History link. Each tab is an icon with its count badge, not a
  text label (feature 074, Figma 96:3340; icons from `static/js/ui/icons.js`, the top bar's
  line style): Late Tasks an alert circle, Follow Up a reply arrow, Due This Week a calendar,
  Later a clock, No Due Date a calendar with a dash. The badge is the shared `.badge` pill,
  white text: Late Tasks red, Follow Up blue, the rest grey. A group with none has a faint icon
  and no badge, and can still be chosen: it shows "Nothing here". The chosen tab is underlined,
  its icon in the strong text colour. Hovering a tab shows its name and count ("Follow Up · 1",
  the `title`), which is also its accessible name. The chosen tab is remembered per list, and a
  tab gone empty stays chosen: per hub and section in the hub folds store
  (`paradigm.hub.folds`, `tab:<hub id>:<section>`; each choice or fold is set on the store as it
  is then, so the two windows don't undo each other's), `paradigm.today.upNextTab` for Today,
  `paradigm.week.trayTab` for the tray. With none remembered, or a stored `"all"` from before
  074, a list opens on the first group with tasks in the order above; all empty, Late Tasks. A
  page's Tasks shows its tabs while it has rows or a tab is remembered; with neither, it shows
  its empty line ("No open tasks") with no tabs. `>` chooses the next tab and `<` the previous
  one, wrapping round (No Due Date back to Late Tasks), of the list the cursor is in (on Today,
  Up Next; on the Week's Plan tab, the tray); in a folded section they do nothing. A click
  chooses a tab too; either way the cursor goes to the first row shown. The tabs are no focus
  stop: `j`/`k` pass them. The chosen tab is never drawn as the list's cursor row, and keeps its
  underline while the list has the focus. `role="tablist"`, each tab `role="tab"` with
  `aria-selected`. `static/js/tasks/task-tabs.js`.
- No next action (Tyson, 2026-11-26; it replaced the NEXT flag): a Tasks section keeps its
  tasks in their own order within each task group, with no NEXT badge, no Make next and no `n`. A page opened shows
  its first task selected, even when the tasks load after the first draw, until you move, press
  a key or click; another page starts on its first task again. `tasks.is_next` was dropped
  (migration 029) and `POST /api/task/next` is gone. Planning from everything open is the
  Week tray's job (week.md). Questions and decisions roll up the same way as tasks. `- [ ]` in a note is plain Markdown again (a click still ticks it).
- Plan (Tyson, 2026-11-22): a project's phases are notes (kind "phase", directly under the
  project, with notes under them) with a start and an end day; its
  milestones are notes (kind "milestone", under the project or a phase)
  with a day and reached or not. Not every note is on the plan: "Make It a Phase…" on a
  plain note's menu (and "Make It a Plain Note"). New Phase starts on the first working day
  after the latest end among the project's phases (with none, the first working day on or after
  today: the Monday on a weekend), and Make It a Phase on the first working day on or after
  today; both are 10 working days long, so they end on a Friday unless a holiday is in them
  (weekends and the timesheet's holidays skipped; feature 084; Tyson, 2026-11-29; it was 14
  calendar days from today or the last phase's end). The first dates are the baseline; every
  move is kept in `schedule_changes` with when and why ("Why it moved" in Edit dates…; a
  drag that ends later asks). The slip shows as "+9 d, moved 3×", red ("keeps slipping")
  once moved later 3 times; History lists the moves. The main window's Plan page (`&plan`,
  `gp`) draws a project's plan as a Gantt chart (weeks, today, the baseline as a dashed outline): drag a bar, either
  end, or a diamond; Enter opens it in the note window, a click on a phase's bar or a diamond its Date History
  (feature 062), a click on a step's bar its task page (061, 076), a click on a label only chooses the row (except a story's
  name, which opens Edit Story, feature 083); its keys are in
  `static/js/gantt/gantt-keys.js` (`e` Edit dates…, `t` Date History (it was `h`, 2026-11-28), Space a milestone done,
  `p` / `m` new, `P` Paste Stories). An area's chart has a bar per project; a click on one opens the project. The note window lists the same as
  the project's Plan section; a phase's page has Tasks, Milestones, Files, Notes. A phase can be
  marked done (`phases.done_day`, migration 034; `POST /api/phase/done`; Tyson, 2026-11-28),
  and in the main window it has a dashboard of its own (hubs.md, Phase dashboard).
- Gantt scheduling (feature 061; settled, Tyson, 2026-11-28): a top-level task directly in a
  phase can be given a length in working days (`plan_days`, 1–260), separate from its hour
  estimate; only tasks with a length are on the Gantt. Who does it: nobody set is you, or a
  person (`assignee_id`, never a delegation), or a role of the project ("Dev 1", "QA";
  `plan_roles`), not filled until it has a person. Since feature 076 every scheduled task is a
  step of a user story (Gantt stories, below), and the one After became the story's waits.
  Dates are worked out (`paradigm/notes/schedule.py`): a task with nothing before it is ready on
  the phase's start (or the next working day); one that follows is ready the working day after
  the latest of what it follows ends; since feature 080 its worker takes it in priority order
  once free (Gantt queue and capacity, below), and it runs `plan_days` working days stretched
  by the worker's capacity. Working days skip weekends and the timesheet's holidays,
  and for your own tasks your whole days off (part days count; other people's time off isn't
  used). Each bar is one solid block through the days it skips. `due` follows the end. A phase
  with a scheduled, open task stretches or shrinks to its tasks' span, logged "Worked out from
  its tasks" in `schedule_changes` (baseline kept) once the scope is finalized, so these moves
  count in "moved n×" and "keeps slipping"; done tasks keep their dates, still count for what follows them, but are left out of
  the span. It is all worked out again after each story or plan-task change, a step task's remove,
  done or move, a closed follow-up, a phase's dates, trashing, restoring, unmaking or purging
  a phase, a template apply, and any time-off, holiday or "observed" setting change (archived
  projects are left alone). On
  `&plan`: each phase is followed by its stories' steps, a row each, indented ("8 d · Ben
  Ortiz", "8 d · You"; a role chip, dashed when not filled); the bar is task-coloured, with a
  dashed border while its role isn't filled; an elbow line joins a step to what it follows. A
  Team strip over the chart (the Roles strip and the head's Roles button until feature 080;
  below), and Paste Stories (feature 082), Add Story and Plan Settings in the head (Add Task
  until feature 076). Who choices: You, the project's people, then its roles; anyone can still be
  typed, and a name that matches nothing offers New role. The line under a Who box (Add Story,
  Edit Story, Edit Task) says nothing for empty, You or an exact name; while what's typed is the
  start of known names (the whole name's start, case and outer spaces ignored: "Ort" isn't Ben
  Ortiz) it names them, "Ben Ortiz?" or "Matches: Dev 1, Dev 2, Dev 3 +2 more" (at most 3, in
  the choices' order), never New role; only when nothing starts with it, 'New role "Bex"'
  (feature 084; Tyson, 2026-11-29). Save is unchanged: "Ben" saved still makes a role "Ben".
  `e` on a step row is Edit Task: that
  step's Length in working days and Who (with Remove: the task goes, its story stays); Enter
  opens its page, `t` its history. Filling a role (Team role's Fill With) moves the role's live
  tasks to the person and keeps the role filled. Trashing a phase takes its stories and steps off the chart, and the
  stories waiting for them start with their own phase at once; roles stay with the project.
- Gantt stories (feature 076; Tyson, 2026-11-29: the foundation only; Figma `82:2682`, Edit
  Story `85:2849`, Plan Settings `85:2919`): a user story is what is planned on the Gantt. It
  belongs to a project and sits in one of its phases, with an ID (`US1`, unique in the project
  whatever the case, editable; a new one gets `US<n+1>`, n the highest `US<number>` of the
  project, stories in trashed phases counted), a title, story text ("As a … I want … so that
  …") and acceptance criteria (plain text, Markdown allowed, empty allowed), and a place in the
  project's priority order (a new story goes last). Its steps come from the project's step list
  (Build → Test unless Plan Settings change it): each step with days > 0 is an ordinary task in
  the story's phase, titled as the story, with its step, days and Who; a step at 0 days makes no
  task. A story's steps follow each other in step-list order, and its first step starts after
  the last step of every story it waits for (zero or more of the project's other stories; a
  loop is refused, "That would make a loop: US1 waits for US2, which waits for US1"). Steps of
  different workers run side by side across stories (one worker's, one at a time: feature 080). A story is done when all its steps are done. Rows
  read "US1 Request form · Build"; a story with no step tasks keeps one row, "US1 Request
  form · no steps", so it isn't lost. Elbows go from a step to the story's next step and from
  a waited-for story's last step to the waiting story's first.
  - Add Story (the head button, `a`) in the chosen row's phase, else the first. With no phase
    yet it opens New Phase instead, with "A story belongs to a phase: add the first one, and Add
    Story opens in it."; once the phase is added, Add Story opens in it at once; Cancel (or Esc)
    there makes nothing and gives the focus back to the chart (feature 084; Tyson, 2026-11-29;
    it was the error "add a phase first"). The form is Edit Story's (below) without Delete Story and the
    priority line: ID prefilled (left as it is, the server picks the next free ID), the first
    step 1 day, the rest 0, no step dates; Add Story saves it and the chart re-plans.
  - Edit Story (feature 083; Tyson, 2026-11-29; Figma `85:2849`): a click on a story's name
    (a step row's label is split: "US2 Choose items and reason" opens it, underlined on hover;
    " · Build" only chooses the row; a long name is cut short, never the step part, and the
    label's tooltip has it whole), `e` on a story's own row (the "no steps" row), `E` on any
    step or story row, or "Edit Story…" on a step row's menu (a right-click on its label, or
    the context-menu key / Shift+F10 on the chart, for the chosen row; other rows keep the
    browser's menu; Esc gives the focus back to the chart, the row still chosen). `e` on a
    step row stays Edit Task (Tyson, 2026-11-29). Not on archived projects or plan templates.
    The form, titled "Edit Story · US2" with "Priority 2 of 8 · ends Mon 14 Dec" under it (its
    place among the project's live stories; the end only when its steps have dates): ID,
    Title and Phase in one row; Story (grows to 3 lines, "As a … I want … so that …") and
    Acceptance Criteria; Steps, a row per project step with its name in bold, days ("4 d"),
    Who and its dates on the right ("Mon 7 – Thu 10 Dec"), then "Steps come from the
    project's step list (Plan Settings). 0 d skips a step for this story."; Waits For, a
    green chip per waited-for story ("US1 Start a return ×", × removes it) and Add…, a
    filtered menu of the project's other live stories not yet chosen ("No other stories yet"
    when none). Buttons Delete Story (left), Cancel, Save; Esc cancels. Saving keeps a step's
    task (its id, notes, subtasks, done) while it has days, removes a step now at 0 days as
    task remove does (`tasks.removed_at`: not in the Trash, which lists notes only; its
    logged time stays) and makes a new step's task; a new phase moves every step task. A
    loop is refused before saving. Waits on a story in a trashed phase have no chip and are
    kept; changing Waits For while one exists is refused in the form ("This story also waits
    for a story in a trashed phase: restore that phase to change Waits For").
  - Delete Story (feature 083): a confirm "Delete US2 Choose items and reason?", "Its 2 step
    tasks are removed (their logged time stays); stories that wait for it stop waiting." ("It
    has no step tasks." when none), Delete (red) and Cancel (back to the form, its edits
    kept). It is `story/remove`: the step tasks removed as above, the story and its waits
    both ways deleted; status line "US2 deleted".
  - Priority with `J` / `K` (feature 083; Figma `82:2982`): on a step or story row, `J`
    moves the story down the priority (later) and `K` up, past the next story of the same
    phase, swapping their places (`POST /api/plan/story/move`, one reschedule, so the dates
    follow); the chosen row stays on the moved story's step; "US2 is now priority 1 of 8".
    At the phase's ends "US1 is first in Build already" / "US8 is last in Build already" and
    nothing is sent; it never moves a story into another phase (Phase in the form does). On a
    phase, milestone or empty row: "J/K move a story: choose one of its rows". Archived
    projects and templates: nothing, and a template's `?` lists neither `J`, `K` nor `E`.
  - Paste Stories (feature 082; Tyson, 2026-11-29; Figma Paste Stories `84:2833`, AI Prompt
    `84:2860`, Paste preview `84:2874`): the head button (between Add Milestone and Add Story)
    or `P` on a project's Gantt opens "Paste Stories into {Project}"; not on an archived
    project, an area's chart or a plan template (whose `?` leaves `P` out); with no phase yet
    the error "add a phase first" (Add Story opens New Phase instead since feature 084). Its line names the step list ("Steps: Build → Test (Plan
    Settings)"), the Who choices ("… or a new role") and "New stories go into {phase}" (the
    chosen row's phase, else the first). A monospace text box takes one block per story, most
    important first:
    `## US1 · Title` (one to three `#`; `·`, `-`, `–`, `—`, `:`, `.` or a space after the ID),
    story text, `Criteria:` (or `Acceptance criteria:`) and its lines, a line per step
    (`Build: 5 d · Ben Ortiz`; 0 days skips the step, a step not given is 0) and `Waits for:
    US1, US2` (`—` for none); keys in any case, `\r\n` read as `\n`, at most 200 stories and
    200,000 characters. **Only the server parses** (Tyson, 2026-11-29): 400 ms after typing
    stops the dialog asks a dry run (`POST /api/plan/story/paste`, `dry_run`) and shows a green
    chip "8 stories · 16 steps", a red "n problems" and the first 5 problems ("and n more"),
    the first ending "Fix it here, or add the rest and fix US6 after." Problems don't block:
    a bad step line loses that step, a bad wait (unknown ID, itself, a loop) that wait, a bad
    block (no ID or title, an ID given twice, an ID a trashed phase's story has) the whole
    block. With nothing valid: "Nothing to add: …" and the problems that left the blocks out
    (Tyson, 2026-11-29). Who: You (or empty), a project role, a live person by name, else a
    new role made only on apply. Ctrl-Enter submits (the box takes Enter); a submit under way
    ignores another. Copy AI Prompt… opens "AI Prompt for {Project}": a read-only monospace
    prompt asking for exactly this format, with the project's steps, its Who choices and IDs
    from the next free US number (stories in trashed phases counted, Tyson, 2026-11-29); Copy
    Prompt copies it ("AI prompt copied"; refused: "Couldn't copy: select the text and copy
    it"); Close or Esc goes back to the paste.
    - First paste (no live stories): **Add n Stories** adds them in the paste's order, "8
      stories added to Build".
    - Later pastes: **Preview…** opens "Paste into {Project} · Preview", matched by ID (any
      case): chips "n new", "n changed", "n not in the paste"; New lines ("US9 Partial refunds ·
      Build 3 d · Dev 2 → Test 1 d · QA"), Changed lines ("Build 4 d → 5 d · Waits for: US5 →
      US5, US9 · Priority 4 → 2", "Test dropped (its task is removed)", Tyson, 2026-11-29), Not
      in the Paste (kept); the box "Remove them (n stories, n steps; their tasks are removed)",
      off by default (Tyson, 2026-11-29), which re-asks the dry run and makes the heading
      "(removed)"; the end line "Ends Thu 24 Dec → Tue 5 Jan (+7 working days)" (red later,
      green earlier, "(no change)"); "Nothing changes: the plan already matches the paste." with
      Apply off. **Nothing changes until Apply**; Cancel goes back with the text. Apply's
      Ctrl-Enter is ignored for 400 ms after the Preview opens and on key repeat, so a double
      Ctrl-Enter never applies an unseen Preview (a click on Apply is not delayed). Status "2
      added, 3 changed, 3 removed".
    - The paste's order is the priority; kept stories go right after the story before them in
      the old order; trashed phases' stories stay after the live ones. A changed story takes
      the paste's title, texts, steps (as Edit Story: a step not given goes to 0 and its task
      is removed, Tyson, 2026-11-29; a kept step keeps its task) and waits; its phase stays.
      Removed stories go Remove Story's way. One transaction, one re-plan; a dry run rolls back
      (no role is made). Grammar: `paradigm/notes/story_paste.py`; apply:
      `paradigm/db/story_paste_repo.py`; dialog: `static/js/plan/paste-dialog.js`,
      `paste-model.js`.
  - Plan Settings (head button): the project's step list (default Build, Test; up to 12, names
    up to 40 characters, no blanks or twins whatever the case), a row each with ↑ ↓, Rename…
    and Remove, and an Add Step box; each change saves at once. Renaming a step renames it on
    every step task of the project. Removing a step a story has days on (stories in trashed
    phases too) is refused: "Used by US1, US4 — move their days to 0 first." The last step
    can't be removed.
  - My lists show only my steps (Tyson, 2026-11-29): Today, the Week tray and the open-task
    lists leave out tasks given to a person or a role (`mine` false in `/api/tasks`); they
    still show on the Gantt, the task page and the phase's and project's Tasks cards. A step's
    task page has a "US1 · Build" chip in its head, and so does its row wherever tasks are
    listed (Today's Up Next, the Week tray, the Tasks cards, I Owe), after the title: two steps
    of one story share its title (2026-11-29).
  - A story follows its phase: trashed with it (hidden), restored with it, deleted with its
    waits and step tasks when the phase is purged. A phase moved to another project takes its
    stories there, last in that project's priority; an ID the new project already has becomes
    its next US number; waits across the two projects are dropped (waits inside the phase
    stay); a step the new project's list lacks is added to its end; each step task's role
    becomes the new project's role of that name (made if needed); both projects re-plan.
  - Migration 037 made every old scheduled task a one-step story on the project's first step
    (Build; Tyson, 2026-11-29), numbered US1… by start day, and its After a wait. A plan
    template's apply makes one-step stories from its scheduled tasks; saving a plan as a
    template saves each step task as a template task.
- Gantt queue and capacity (feature 080; Tyson, 2026-11-29; Figma Stories view `82:2682`, Team
  member `85:2961`, Team role `85:2978`): each worker (You, a person, or an unfilled role of the
  project) works one step at a time, so the end date is honest.
  - A filled role shares its person's queue and capacity; an unfilled role has its own queue
    (Tyson, 2026-11-29). Queues are per project: other projects' steps don't hold these up.
  - The queue (Tyson, 2026-11-29): when free, a worker takes, of their ready steps (every step it
    follows has ended and its phase has started), the one first in the project's story priority,
    then the step's place in the step list, then the task id; with none ready they wait for the
    first that becomes ready. Done steps keep their dates and hold no queue. A loop in stored
    waits: when no worker has a ready step, the highest-priority one left goes as if ready.
  - Capacity (Tyson, 2026-11-29): a whole percentage 1–100 per project (`plan_team`, migration
    039; no row is 100%, so saving 100 deletes the row). A step takes `ceil(days × 100 / cap)`
    working days (1 d at 30% takes 4; 5 d at 50% takes 10); its `plan_days` stays the estimate.
  - A phase still stretches to its open steps, from their earliest ready day: a queue wait
    never pushes its start later.
  - Waiting in the queue: a step that was ready before its worker was free has a hollow outlined
    span in front of its bar, from the day it was ready to the day before it starts, joined to
    the bar by a thin grey line (`tasks.plan_ready`; `queued_from` in `/api/plan`); the legend
    gains "waiting in the queue", and the bar's tooltip and row detail "waited n working days
    for Ben Ortiz".
  - Head line under the title: "Ben 16 d, Dev 2 13 d, QA 13 d of work, one step at a time" (the
    strip's order, people by first name, only those with open days; hidden with none).
  - Team strip over the chart: "Team", then a chip each for You, people by name, then roles by
    their order. A person or You: "Ben Ortiz 100% · 16 d · free from Tue 22 Dec" (open days
    booked, unstretched; the working day after their last open step ends), "Ben Ortiz 100% ·
    0 d" with nothing open; an unfilled role, dashed: "Dev 2 100% · 13 d · free from Wed 23 Dec
    · not filled · Fill…"; a filled role: "QA → Grace Liu". On it: You and each person with an
    open step (directly or through a filled role) or a team row, every person who fills one of
    the project's roles (0 d when none of theirs is live), and every role; hidden with nobody.
    Done steps alone don't keep someone on it. Click, Enter or Space opens Team member (You, a
    person) or Team role; disabled on archived projects. A chip keeps the focus across redraws,
    and when a dialog closes the focus goes back to the chip (the chart when it is gone).
  - Team member: "Ben Ortiz on Self-service returns", Capacity on This Project (1–100, "%"),
    and live lines from a dry run asked 300 ms after typing stops: "Ben's 4 steps (16 d of
    work) take 32 working days at 50%: free from Thu 21 Jan." ("1 step … takes") and, in red,
    "The plan ends Thu 24 Dec → Thu 21 Jan."; a bad value says "Capacity is a whole number from
    1 to 100" and blocks Save. Remove from Team (a person only) is disabled while they have open
    steps here ("Give their n steps to someone else first") or fill a role here ("They fill a
    role here: fill it with someone else or remove it first"); the route refuses both with 409. Esc cancels; Save says "Ben Ortiz at 50%
    on Self-service returns".
  - Team role: "Dev 2 on Self-service returns", "Not filled: its 4 steps are planned for
    whoever fills it." (filled: "Filled by Grace Liu: its steps are in their queue, at their
    capacity."; the app knows no pronouns), Name, Fill With (a person; empty leaves it unfilled), Capacity on This Project
    (unfilled only), the same live lines; Remove Role ("Its n tasks become yours."), Cancel,
    Save. Save sends only what changed, rename, then fill, then capacity, stopping at the first
    refusal. Filling a role gives its capacity to the person when they have none of their own;
    the role's row goes either way. A role is made by typing a new name in Who.
  - Add Story / Edit Story's live line adds, for a step whose Who is under 100%, "Build: Ben
    Ortiz at 50%, 4 d take 8".
  - Trash and restore leave `plan_team` alone; a trashed phase's steps leave the queues and come
    back with it. Purging a person or project deletes their rows. On the first start after 039
    every live, unarchived project is worked out again once with the queue.
- Scope Finalized (feature 061; Tyson, 2026-11-29): a project's plan is still being shaped until
  its Scope Finalized switch is on (`notes.scope_final_day`, '' = not yet; new projects start
  off, projects that had a plan before migration 036 start on). Until then a date move of its
  phases or milestones (a hand edit, a drag, a phase following its tasks, a template apply)
  carries the baseline with it and is not logged, so there is no "moved n×", "keeps slipping",
  first-planned mark or "nth move later", Edit dates… doesn't ask why, the status line names
  the move ("Build": end Fri 4 Dec → Fri 11 Dec), and Date History (`t`) says "Scope not
  finalized: date moves aren't logged yet." Turning it on (`POST /api/plan/scope`) sets the day
  and re-baselines every phase and milestone at its current dates; from then on every move is
  logged and counted. Turning it off asks "Back to planning?" and keeps the history so far. The
  switch is on `&plan`'s head for projects only: a real checkbox (`role="switch"`, Tab, Space),
  "Scope Finalized · since 29 Nov", no key of its own. An area's milestones are always logged.
- Scope Creep (feature 072; Figma `97:3437`, Tyson, 2026-11-29): while a project's Scope
  Finalized switch is on, `&plan`'s head has a Scope Creep button beside it; the button, `c` on
  the Gantt or `:scope` opens the Scope Creep modal (styled as Date History; Esc or Close shuts
  it, the chosen row kept). "Scope Creep · Customer portal v2", then "Scope finalized Mon 9 Nov.
  Since then 3 dates moved, 4 times. Work ends 6 working days later than first planned." (or "…
  on time." / "… 2 working days early."; the latest current end of the project's phases and
  milestones against the latest baseline end). One card per live phase or milestone with a move
  logged since finalizing, the biggest slip first (ties: title order): title, "Phase" or
  "Milestone" muted, a slip badge ("+6 d" danger, "−2 d" or "0 d" neutral, baseline end to
  current end), "First planned 23 Nov – 4 Dec · now 23 Nov – 14 Dec" (a milestone one day), and
  its moves newest first as in Date History ("End +4 d → Thu 10 Dec", true minus for earlier; the
  reason under it, "Worked out from its tasks" for the scheduler's). Slips and shifts count
  working days everywhere, the Gantt's row label, Date History and Edit dates…' live text (its
  shift and slack) included (approved by Tyson, 2026-11-29): `GET /api/plan` sends the
  timesheet's `holidays` over the plan's days. A move is dated by the local day it was made on
  (`changed_at` is a UTC moment). A start and end
  moved in one edit count as one move, as on the Gantt. Not finalized: "Turn on Scope Finalized
  to start counting moves." (Close only); nothing moved: "Nothing has moved since the scope was
  finalized on …"; `:scope` or `c` off a project's Gantt (an area's included): "E: Open a
  project's Gantt first". `GET /api/plan/scope-creep?project_id=N` (400 bad id, 404 not a live
  project). Finalizing stores the local day and the UTC moment, and a move counts from that
  moment, so moves before a same-day re-finalize are left out.
- Gantt forecast (feature 081; Tyson, 2026-11-29; Figma `82:2682`, `83:2764`): browser only,
  read from `/api/plan`. **Work ends** is the latest end among the project's open step tasks (a
  done step never counts); with no open step there is no forecast and nothing below shows. **The
  target** (Tyson, 2026-11-29) is the project's Due when set, else its last milestone not ticked
  done (the project's own or its phases'; ties: the last), else none. Late and spare are
  counted in the Gantt's working days (weekends and the timesheet's holidays skipped).
  - `&plan`'s head has a line under the title row, before the Roles strip: a chip "9 working
    days late" (danger; "1 working day late"), or "3 d spare" ("0 d spare" on the day; caution at
    3 or less, success above), then "Work ends Thu 24 Dec · Go-live Fri 11 Dec" in strong text
    (a Due target: "Due Tue 29 Dec"). No target (Tyson, 2026-11-29): only "Work ends Thu 24 Dec",
    no chip. It always compares the whole plan's work end, shows on archived projects too, and
    is drawn again with the chart (a story save, a step done, a Due change). An area's chart has
    no forecast line.
  - The chart has a dark "Work ends" line (`--text-strong`) over every row at that day, labelled
    at the top, hidden under the sticky labels as today's is.
  - A milestone stays a fixed target. One not done that the work before it ends after (a phase's
    milestone against its phase's open steps, a project's own and the Due against the whole
    plan's) is a filled red diamond (`gantt__mark--missed`; the red outline for past or
    keeps-slipping ones stays), its tooltip ending "work ends 9 working days later"; the Due's
    reads "due Fri 18 Dec · work ends 4 working days later". The red diamond shows on an area's
    chart too. The Milestones row's second line names the earliest mark that misses: "Pilot · Mon
    14 Dec · work ends 8 working days later", " · +1 more" when others do; none missing, no
    second line. A phase row's second line is unchanged.
  - The project dashboard's DUE with no Due set shows the forecast, "~ Thu 24 Dec (forecast)"
    (hubs.md, facts row). Project cards, Home and an area's Projects keep the plain Due.
- Status log (Tyson, 2026-11-22): a project or area keeps dated entries with a health (on
  track, at risk, blocked; shown as "Off Track" everywhere since 2026-11-27, Figma's word,
  still stored as `blocked`) and a few words (`status_logs`), never in its text. Log Status… (the
  head's button, `S` in the sections (`L` until 2026-11-28), `:log`, first on its note menu) has the health as three
  buttons, On Track / At Risk / Off Track (`1` `2` `3` pick them; no 1 2 3 drawn in them since
  feature 071), the words, and "since last log" lines to click in (date moves,
  decisions, answers, done tasks); Ctrl-Enter or Log It logs it (the button read "Log it
  (Ctrl-Enter)" until feature 071). Escape from it or its history puts the
  focus back on the page, even when the menu item that opened it is gone. The newest entry is
  its health: the
  dashboard head's badge, "Where I Am" first in Act (the newest boxed, two older, History),
  an area's Projects table (Health, Latest Status, Updated, Next Milestone, Open; the Next
  action column went with the next action, 2026-11-26). On Hold beats it; none logged reads "—" / "log one"; stale at `Config.stale_days`
  (14). An area's dashboard: Projects across both lanes, then Portfolio (a bar per project),
  Tasks; Weekly Digest on the right (Copy: Markdown + HTML). Since feature 078 (Tyson,
  2026-11-29) Projects and Portfolio are two tabs of one card over the lanes, Tasks is the left
  lane alone, and "Where I Am" and the Weekly Digest are the right card's Status tab (hubs.md,
  Tabbed cards).
