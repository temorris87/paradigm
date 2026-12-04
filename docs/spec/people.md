# People

How the app behaves. Kept up to date by each feature that changes it.

- People: a person is a top-level note (free text, notes under it) plus a `people` row with
  first and last name (the note's title is "First Last": changing either renames it, and the
  @mentions of the old name can follow after a confirm), email, phone, organisation and job
  title (`:org`, `:job`, `:email`, `:phone`), never written into the note. New Person asks
  first and last name; `:newperson {name}` splits at the first space. On a hub,
  `:addperson[!] {name}[, {role}]` puts them on it (again: changes the role; `!` adds someone
  new) and `:dropperson {name}` takes them off. A person can't be filed or nested. Hubs have a
  People section (an area's includes its projects' people). A person's sections in the note
  window: Active (live hubs with their role, meetings attended, decisions and questions
  they're on), Archived (the same, archived), Backlinks (notes that @mention them, with the
  lines, or [[link]] to them); the main window's person page is below (2026-11-27).
  `:people`, the palette or the top bar's People icon (it left the sidebar, Tyson,
  2026-11-28, feature 045; with Templates, Trash and the gear after the page icons since
  feature 054) opens the People page (filters: hub, organisation, sort,
  name); its keys live in `static/js/pages/page-keys.js`. Archived people leave the People
  page and are muted; links survive trash and archive.
- @mentions: `@PriyaShah` (the full name without spaces) or `@Priya` (a first name only one
  live person has) in any note or agenda links to that person; case is ignored, `@` must start
  a word (an email is never one), code never holds one, and an unknown name stays text. The
  page reads them with the renderer and sends them with every save beside the wiki links
  (`note_mentions`: name, line, field, and context: the line and the lines indented under it).
  Typing `@` in insert mode offers people (`completion.js`), except inside a fenced code block,
  where `@isTest` or `@api` is code (044); Enter puts in the full form; the last row adds
  someone new. A click on a rendered mention opens the person.
- People as 1:1 prep (2026-11-22): a person's dashboard: their head and Start 1:1 Notes (that
  meeting's agenda gets the topics still to raise, then it opens in the note window, or New
  Meeting "1:1 First" with them), then what they owe me (Waiting on), what I owe them (my
  tasks for them: `tasks.for_person_id`, set by capture by key's "I owe {First}", `:t`, or
  Edit…'s For), To Raise Next 1:1 (topics: + Topic, or an "@Name ?" line in any note; Raised, x; then
  the open questions they are on). Enter on a task row opens that task's own page (tasks.md),
  not its note (2026-11-26). The page and the People page as drawn now: the next bullet
  (since feature 088 both task lists are one Tasks card on the main window's page).
- The person page and the People page as in Figma (2026-11-27; Figma wins where it and the
  old behaviour differ, Tyson, 2026-11-27):
  - Still to come: a meeting counts until it has ended (its day and end time, else its time,
    else the whole day), by the clock, not the day; cancelled and archived ones never count.
    This holds for Next 1:1, Before that, Next Together and Start 1:1 Notes' choice of
    meeting. When a counted meeting ends while the page stays open, it redraws within a
    minute. A 1:1 is a meeting they attend alone with me, or with "1:1" in its title (case
    ignored). Start 1:1 Notes takes the next 1:1, else the next meeting with them.
  - Person head: initials in a circle, the name, "Role · Org" and the email (a mailto link);
    on the right NEXT 1:1 over "Tue 1 Dec · 10:00–10:30" (or "None planned"), "Before that:
    {title}, {Fri 09:00}" when another meeting with them comes first, their next on-call
    week, and the primary Start 1:1 Notes. The old card under the head ("Person · email · Org
    · Role ✎") is gone from the main window; the note menu's Edit Details… opens the same
    person details dialog (Tyson, 2026-11-27).
  - Layout since feature 088 (Tyson, 2026-12-03: one tabbed list as the main card, the rest
    tabbed on the right; Figma `104:3402`): under the head, a **Tasks** card two-thirds wide
    on the left, filling the height; on the right To Raise Next 1:1 over one tabbed card of
    Backlinks · Notes · Together. It replaced the three equal cards in a row (They Owe Me, I
    Owe {first name}, To Raise, 168 px tall, so a person with 4 tasks showed about one) with
    Backlinks wide under them and Notes over Together beside it (features 055, 077, 078). The
    note window keeps its own sections (They Owe Me, I Owe, ...).
  - Tasks: "Tasks", "n open", then **+ Delegate** (a new task on their note, delegated to
    them, with an optional follow-up; `a` too) and **+ Task** (a new task of mine for them,
    optional due day), side by side at the right of the heading. It holds the open tasks
    delegated to them (they owe me) and the ones I owe them (`tasks.for_person_id`), a task
    that is both once. Tabs under the heading: **All** first, then the five group tabs of every
    task list (tasks.md Task tabs), each an icon with its count badge; All's icon is a list and
    its badge counts every open task (0 shows no badge). The page opens on All, which shows
    every open task with no subheadings, in the groups' order (late, follow-up, this week,
    later, no due date) and by due day within a group (Tyson, 2026-12-03). A group tab shows
    only its group ("Nothing here" when empty); a delegated task with a follow-up falls in
    Follow Up. The chosen tab is remembered per person (hub folds store), as on other task
    lists; All exists on this card only. None open: "No tasks.". Rows are separated by a
    hairline and show their detail whether selected or not, a long title wrapping (Tyson,
    2026-11-27): ☐ title on the first line, the full width to itself; under it a neutral
    "They owe" or "I owe" chip, then "Follow up Mon" / "Follow up · 4 d late" (info) for theirs
    or "Overdue 1 d" (danger) / "Due Mon" (caution) for mine, then the hub and "not placed" /
    "45 min placed Mon". No date column.
  - To Raise Next 1:1 n (+ Topic): ○ topic, "added by hand" or "from {meeting}"; empty: "Nothing
    to raise." (feature 087). Its height follows its rows up to `--card-cap`, then it scrolls
    inside.
  - The tabbed card under it fills the rest of the right column, with the tab look of a
    dashboard's tabbed cards (hubs.md, feature 078): **Backlinks** (a chain icon, a count badge),
    **Notes** and **Together** (no badges).
    - Backlinks (Tyson, 2026-11-28, feature 055, Figma `64:3083`: front and centre then, a tab
      since 088): a row per note that @mentions or [[links]] to them, newest first by the day
      shown (a meeting's own day, else the note's last change), archived ones last and muted.
      Each row: its title (a link), a meta line ("Meeting · Customer portal v2 · Wed 25 Nov":
      kind, hub, day, "archived" if so) and one context line, the plain text of the line around
      the first mention or link, trimmed to about 160 characters at word ends with "…". A
      link's line comes from the note's text, fetched on demand (`GET /api/note`, once per
      change); until it arrives, or if the line can't be found, it reads "Links to {name}".
      No caption at its foot (feature 087, Tyson, 2026-12-03; the archived count shows in
      Together); none: "No notes link here yet.". Enter opens the row's note in the note
      window at the line that made the link (Tyson, 2026-12-03, feature 089): an @mention's or a
      `[[link]]`'s, the first when there are several (the one its context line shows), in the
      agenda editor for a meeting's agenda, the cursor at the line's start and scrolled into
      view; a line past the end (the note shortened since) opens at its last line. The note
      window's own Backlinks section, on a person note, does the same. A source that is a
      project, area or person also opens in the note window at that line, as Edit ↗ does, and
      the main window stays on the person's page (no Live page). Until a link's note text has
      loaded, its row opens at the top; the row keeps its place (and the cursor) as the line
      arrives.
    - Notes: the person's text rendered; Edit ↗ or Enter writes it in the note window; none:
      "No notes.".
    - Together (+ Add to a hub): a row per live hub they are on ("{kind} · {role}"; Role… r,
      Remove x), Last Together ("{title} · Tue 24 Nov", the last meeting that has ended),
      Meetings This Month (this calendar month's, cancelled left out), and a quiet "Archived n"
      line that Enter or a click unfolds into the archived list under it, inside the same tab
      (it read "Backlinks n · Archived n" before feature 055). The unfolded rows are muted and
      keep the buttons they have elsewhere: an archived hub keeps Role… (r) and Remove (x), and
      a meeting or question has none (feature 092). After Remove the cursor goes to the next
      archived row, not to Last Together, which opens the same meeting note.
  - From 1100 px the page fits the window and doesn't scroll at 1536×730, even with 12 tasks:
    Tasks scrolls inside (hubs.md "Dashboards fit the window"). Under 1100 px the lanes stack
    into one column, each card at most 20rem tall (feature 054).
  - Person keys (`static/js/hubs/hub-keys.js`, rows with page: "person"; since feature 088
    Tasks' keys are a project's, default approved by Tyson, 2026-12-03): `j` `k` move in a card;
    `<` `>` change Tasks' tab (All included) or the tabbed card's, wrapping; Tab / Shift+Tab
    the next / previous card: Tasks, To Raise, then the tabbed card, wrapping round past the
    last or first and never leaving the cards (since feature 091, as on every dashboard,
    hubs.md "Tab stays in the cards"); `h` `l` (and ← →) move
    across the two columns (2026-11-28; feature 039, navigation.md's Columns); Space ticks a
    task done, the cursor going to the next open task; `d` delegate; `e` edit; `z` snoozes the
    task to tomorrow (off Today's Up Next; on any other row it does nothing); `a` is
    the card's add button on Tasks (+ Delegate) and To Raise (a topic), nothing on the tabbed
    card (it added a topic from any card before 088); `r` marks the topic raised (on a hub row
    in Together, Role…); `n` Start 1:1 Notes; `o` and Enter open the row's task page or note;
    `?` all keys. Bar: j k move, < > tabs, h l columns, Tab next card, Space done, d delegate,
    e edit, z snooze, a add, r raised, n 1:1 notes, o open, f follow, ? all keys. Elsewhere a, r and z
    keep their old meanings (the section's add button, the row's other button, open a task in place), and n on
    a project is its new task (feature 026).
  - People page bar: "People", pills "Something Open · n" (the default: anyone with
    something in They Owe Me, I Owe Them or To Raise) / "Everyone · n", then one-line dropdowns
    "Hub: any ▾" (live projects and areas), "Organisation: any ▾", "Sort: most overdue ▾"
    (most overdue, name, next together), the label inside the control (Tyson, 2026-11-27),
    then "Filter by name /" and + New Person. Columns: Name (initials, name, "Role · Org"),
    They Owe Me and I Owe Them (one chip "{count} · {earliest}": "1 d late" danger, else a
    day, info for They Owe Me and neutral for I Owe Them; a second "n soon" caution chip when some
    are late and others due soon; nothing: "—"), To Raise (a count or "—"), Next Together
    (the next meeting still to come, "Tue 1 Dec 15:00" over its title, "1:1" for a 1:1), On
    (live hubs, comma-separated). Most overdue: most days late first, then the earliest
    follow-up or due day, then name. A footnote under the list: "Showing people with
    something open, most overdue first. {names} have nothing open (o shows everyone)", past
    three names "and n others".
  - People keys: j k move, Enter open, / filter by name, o Something Open / Everyone, n new
    person (as + New Person; a still works but is not in the bar), ? all keys.
- Person fields (2026-11-26): every dialog field that names one person and makes them when
  they are new (Delegate's To, Add Attendee, Add with, the hub's other person dialogs, Edit…'s
  For) and `:attendee` / `:with` take part of a name: an exact title wins, else every typed
  word must start a word of one live person's name ("Dana", "dan nor", "north": Dana
  Northwind; archived and trashed people don't count). One match: the button names them
  ("Delegate to Dana Northwind") and Enter picks them. Two or more: the button reads "2 people
  match: type more", dimmed, and Enter does nothing (a command says the same as an error).
  None: "Delegate to a New Person" / "Add New Person", as before. To make someone whose name
  starts like another's, type the full name ("Dana Smith" matches no Dana Northwind). Nothing
  is typed into the box for you (default, approved by Tyson, 2026-11-26).
