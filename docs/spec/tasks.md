# Tasks

How the app behaves. Kept up to date by each feature that changes it.

- Note window strip and `:t` (2026-11-22): under the note window's breadcrumb, NOW (the task
  block on now: its time, what is left, a bar moving each minute) and Next: the meeting starting
  within 2 h (a link to it and its Prep); hidden when neither is near. `:t {text} [@Name]
  [!day]` puts a task on the open note's hub without leaving the note, its words read as the
  old T: lines were (a name first: theirs to do; later: I owe them; `:t` keeps this reading
  since T: lines went, 2026-11-27); while it is typed a hint over the command line
  says what it will make (`editor.hints`, pd-editor.js).
- Tasks (Tyson, 2026-11-22: records, not text; this replaced the `- [ ]` tasks): a task
  belongs to one note (a project, an area, a meeting, any note) and is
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
  counts (open tasks, decisions, open questions).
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
    Fri 08:00", the slot `s` would take, worked out now; "None" when archived or no room). A
    done task has no NEXT BLOCK fact at all; its blocks stay on the Week, and Reopen brings the
    fact back (default, approved by Tyson, 2026-12-07; feature 108).
  - Two columns: Notes, the main one, a card (Notes, Edit (`e`): the notes in the note window,
    below) with the task's notes rendered (maths, diagrams, note links), or "No notes yet."
    (Tyson, 2026-11-27; no "e to write them." since feature 087); and
    a side column about 24rem wide of cards, in this order (`task-side.js`):
    Subtasks "1 of 2 done", + Subtask (`a`): each row ☐ and the title, a tree (each box under the
    start of its parent's title), on the right "done Thu 26 Nov", "→ Ben · follow up Mon" or
    "due Fri"; done ones struck through and muted. The Subtask | Notes table is gone: a
    subtask's own notes are on its own page. Emails "n to answer", + Attach (below). Files "n",
    + Add file… (below). Empty, they read "No subtasks yet.", "No emails yet." and "No files
    yet." ("No subtasks", "No emails", "No files" when read-only; feature 087). From a meeting, only for a task with a source in `task_sources`: a
    chip "From a meeting" (or "From a note"), the source's title and day as a link, the quote in
    `--font-mono` with a left rule. The link opens the source note at the line the task was
    captured from, found by its quote, read again at the key press (Tyson, 2026-12-03, feature
    089); with no quote, or the quote gone from the note, it opens at the top. History: the task's life newest first, each row a day and a
    line: "Captured in {meeting}" or "Created", "Placed 10:00–12:00 (2 h)" per block, "Done",
    and "Delegated to {name} · follow up {day}", which is undated and listed first (it is how
    the task stands now: the delegation's day is not stored). Derived from what is stored, with
    no event log (Tyson, 2026-11-27; `paradigm/db/task_history.py`, `GET /api/task/history`).
    The one stored log is the follow-ups logged on Today (feature 033, `follow_up_logs`): each
    is a row on its day, "Followed up: {note}" (or "Followed up") then "· next Tue 1 Dec" or
    "· closed", newest first. The logs stay with a task through trash and restore, and go
    when the task is removed.
    Linked From (feature 104, Tyson, 2026-12-07; Figma `113:3483`), after History: the notes
    whose `[[links]]` reach the task (navigation.md, Backlinks), with their count. Each row is
    like a person's Backlinks row: the line around the link as plain words (the note's title
    until its text has loaded), then "{kind} · {hub} · {day}" (" · archived", muted and last,
    for a note in an archived hub). Enter or a click opens the note in the note window at that
    line; with none, "No links.". Links written in a task's notes are not counted: task notes
    have no link index.
  - Width: at 1280 px (the main window's share with the note window on the right third) Notes
    and the side column sit side by side and nothing scrolls sideways; under 1100 px (feature 054) the
    side column goes under Notes.
  - Schedule (`s` or the button): the task's estimate (or 30 min) in the first free slot from
    now, before its due day (`firstFreeSlot`, as the Week's `s`): `"{title}" placed Mon 30 Nov
    10:00–10:30`, or `E: No free 30 min before it is due` (`… in the next two weeks` with no due
    day); Next block then shows it.
  - Keys (`task-page-keys.js`), one listbox: the head is the first row, then the side column's
    rows top to bottom (subtasks, emails, files, From, History, Linked From). `j`/`k`/↑↓, `gg`/`G`; `h`/`l`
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
    Today keep opening the note (the block menu has Open Task). The palette lists tasks (feature
    104, Tyson, 2026-12-07; it listed none before; navigation.md, Top bar and palette), and,
    under Text, tasks whose notes hold the words typed (feature 103, `navigation.md`).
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
  `\ n` and `:now` put a dated work-log heading there as in a note (feature 105, Tyson,
  2026-12-07; `meetings.md`, the \ menu).
  A task on an archived note is read-only there too (feature 094): reached by its address or
  Back, its notes show but take no typing, paste or drop, and the status line says `"{title}" is
  on an archived note: read-only` once; archiving or restoring it in the main window locks or
  unlocks it at once.
- Images in a task's notes (2026-12-06, feature 094; `static/js/notes/images.js`): in the note
  window, pasting an image in insert mode, or dropping one on the text in any mode, works as in
  a note: "Uploading image…", downscaled above 1600 px, `![image](/api/image?id=N)` typed (a
  drop: `![file name](…)` on its own line below the line it was dropped on), then "Image added
  (W×H, size)". The image is stored under the task's note (`POST /api/image/upload?task=N`).
  Opening another note or task before the upload ends adds the link to neither and says `E:
  another note or task was opened while the image uploaded, so its link was not added`; with
  nothing open, `E: no note or task is open`. Paste stays insert-mode only (default, approved by
  Tyson, 2026-12-06). The task page's Notes card draws the image as on Live, saved and as typed,
  and a click on one not inside a link opens the image viewer (default, approved by Tyson,
  2026-12-06); no new keys, dashboards unchanged. An image linked from any task's notes, deleted
  tasks and tasks on trashed notes included, is never swept away (default, approved by Tyson,
  2026-12-06).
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
  the sender and the sent date and time, dim. Newest sent first; with none, "No emails yet."
  (feature 087; it used to teach the drag and `:attach`; "No emails" when read-only). A new
  email starts as Reply needed: the .msg can't say (Tyson, 2026-11-27). Keys on an email row:
  `j`/`k` go through subtasks and emails as one list; `r` Reply needed → Replied (today) → No
  reply; Enter, `o`, or the ↗ link opens the saved .msg in Outlook (this computer's program for
  .msg; we can't start a reply); `x`/Delete asks `Remove "<subject>" from this task? The saved
  copy is deleted.` (it opens on Cancel). An archived note's task still opens its emails; `r`,
  `x`, drops and `:attach` are refused as read-only. The .msg is read by our own stdlib
  compound-file reader (no third-party tool at work): subject, sender name and email, sent time
  (submit time, else delivery time), as local time; a broken, truncated or looping file is
  refused. It reads only the streams it uses, together capped at the file's own size, so a
  crafted file with thousands of entries sharing one big chain is refused at once as not an
  Outlook message; and it is read before the database is locked, so other requests go on while
  it parses (feature 099, SEC-013). The bytes are saved as `<data>/emails/<task>/<id>.msg` with the row; a task deleted
  (`x`) or purged with its note from the trash takes its emails' rows and that folder; a
  trashed note's tasks keep theirs. A saved file gone by hand: `E: the saved email is missing`.
- Task groups (Tyson, 2026-11-28; feature 057, Figma 64:1117; it replaced the "n d late"
  chips): every task list is grouped under subheadings, in this order, a group with no tasks
  hidden: **Late Tasks** (open, not delegated, due before today; its subheading in the danger
  text tone), **Follow Up** (delegated, by follow-up day, no day last), **Due This Week**
  (today to this week's Sunday), **Later**, **No Due Date**. Each subheading shows its count.
  It applies to a project's, an area's and a plain note's Tasks (subtasks stay
  nested under their parent, not grouped; a note's done tasks come last under **Done**), the
  Week's To Plan tray (week.md), Today's Up Next (navigation.md) and, since feature 088, a
  person page's Tasks (people.md; the note window's They Owe Me and I Owe stay ungrouped); not
  a task page's subtasks. Rows say what their group asks: a late one a quiet "was due
  Tue" ("was due 20 Nov" over 6 days ago; no red dot, though the note window's bar still
  counts it in "1 late"), a follow-up "Ben Ortiz · Fri", the others "due Thu". `j`/`k` move
  over the rows and pass the subheadings; `{` `}` still go section to section (no Show All
  limit since feature 077: a long list scrolls inside its card, hubs.md). After a tick, a
  delegation or a new due date the list regroups and the cursor stays on the same task. `static/js/tasks/task-groups.js`.
- Task tabs (Tyson, 2026-11-28; feature 065, Figma 73:2149, 73:2550, 74:2225; tabs, not a
  dropdown): a grouped task list has a row of tabs under its heading, **Late Tasks · Follow Up ·
  Due This Week · Later · No Due Date**, on a project's, an area's, a resource's, a
  meeting's and a plain note's Tasks (both windows), Today's Up Next and the Week tray's To Plan
  (the row wraps onto two lines there; To Plan / To File above it stay). There is no All tab on
  any task list: it overloaded the UI (Tyson, 2026-11-29; feature 074). The one exception is a
  person page's Tasks, which has **All** first and opens on it (Tyson, 2026-12-03; feature 088,
  people.md); its tabs show even with no tasks, All's badge 0. A group's tab shows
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
  (`paradigm.hub.folds`, `tab:<hub id>:<section>`; each choice is set on the store as it
  is then, so the two windows don't undo each other's), `paradigm.today.upNextTab` for Today,
  `paradigm.week.trayTab` for the tray. With none remembered, or a stored `"all"` from before
  074, a list opens on the first group with tasks in the order above; all empty, Late Tasks. A
  page's Tasks shows its tabs while it has rows or a tab is remembered; with neither, it shows
  its empty line ("No open tasks") with no tabs. `>` chooses the next tab and `<` the previous
  one, wrapping round (No Due Date back to Late Tasks), of the list the cursor is in (on Today,
  Up Next; on the Week's Plan tab, the tray). A click
  chooses a tab too; either way the cursor goes to the first row shown. The tabs are no focus
  stop: `j`/`k` pass them. The chosen tab is never drawn as the list's cursor row, and keeps its
  underline while the list has the focus. `role="tablist"`, each tab `role="tab"` with
  `aria-selected`. `static/js/tasks/task-tabs.js`.
- Notes marker (Tyson, 2026-12-07; feature 106, Figma 113:3589): a task whose notes aren't blank
  (more than spaces and newlines) shows a small document icon right after its title, 14 px in the
  faint text colour, so a done task holding a work log stands out from an empty one. It shows on
  a dashboard's task rows on every tab (a project's, an area's, a plain note's Tasks; a person's
  Tasks, Waiting On and I Owe), Today's Up Next, History's Done rows and the Week tray; not on
  the subtask lines inside an opened row, the task page or the palette. Hovering it shows "Has
  notes"; a screen reader hears "has notes". It is no link, button or focus stop: Tab, `j`/`k`
  and follow mode pass it. A long title ellipsises before the icon does (on a person's lanes the
  title wraps and the icon follows its last word). It follows saves: notes cleared or written in
  the note window add or drop it in the main window with no reload. `static/js/tasks/task-marker.js`.
- No next action (Tyson, 2026-11-26; it replaced the NEXT flag): a Tasks section keeps its
  tasks in their own order within each task group, with no NEXT badge, no Make next and no `n`. A page opened shows
  its first task selected, even when the tasks load after the first draw, until you move, press
  a key or click; another page starts on its first task again. `tasks.is_next` was dropped
  (migration 029) and `POST /api/task/next` is gone. Planning from everything open is the
  Week tray's job (week.md). Questions and decisions roll up the same way as tasks. `- [ ]` in a note is plain Markdown again (a click still ticks it).
- No plan (feature 086, Tyson, 2026-12-03; scope pare-down, 2026-11-30: Paradigm manages Tyson
  and his team, not projects). The plan of 2026-11-22 (phases and milestones as notes, dates
  with a baseline and every move logged, the Gantt on the Plan page, phase dashboards, plan
  templates) and feature 085's pared-down version of it are gone: `gp`, `:plan`, `:phase`, the
  Gantt keys, `t` date history, Edit dates…, Make It a Phase… / Make It a Plain Note, the Phases
  strip, NEXT MILESTONE, the Week's ◆ chips, History's milestone rows and the area's Portfolio.
  A project's tasks are simply its own. Migration 041:
  - every task on a live phase or milestone (removed ones too) moved to that phase's project (a
    milestone in a phase: its grandparent), after the project's own tasks, in the plan's order
    (phase start or milestone day), then their own; subtasks moved with their parents;
  - every note under a live phase (meetings, decisions, questions, plain notes) moved to the
    project; a live plain note whose title clashed there, case-insensitively, became "Notes (2)",
    "(3)" and so on;
  - the phase and milestone notes, then empty, went to the Trash as plain notes (a restore
    brings one back as a plain note; a purge clears it as any note);
  - `status_logs`, `schedule_changes`, `phases`, `milestones`, `project_plans`,
    `plan_item_tasks`, `plan_items` and `plan_templates` were dropped. The `/api/plan`,
    `/api/phase/...`, `/api/milestone/...` and `/api/plan_template/...` routes answer 404, and
    `/api/meeting/create` and `/api/record/create` ignore a `phase_id`.
- No status log (feature 086, Tyson, 2026-12-03). The status log of 2026-11-22 (dated health and
  a few words on a project or area, `status_logs`) is gone with everything built on it: Log
  Status… and Log Area Status… (`S`, `:log`, the `\` menu's `l`, the note menu's item), the
  project head's health chip and status line, the area head's badge and "No update for n d",
  "Where I Am", the area's Status tab and Weekly Digest, the Health, Latest Status and Updated
  columns and the most-at-risk-first sort (hubs.md, Landing pages), History's Status rows,
  Today's "Log Status" suggestion and its Projects' latest status, and Live's health dot.
  `Config.stale_days` went too; `/api/status_logs` and `/api/status_log/...` answer 404. Active /
  On Hold stays.
