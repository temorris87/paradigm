# Navigation, windows and trash

How the app behaves. Kept up to date by each feature that changes it.

- No sidebar (Tyson, 2026-11-28; feature 054; Figma `63:1142`, `63:1203`): neither window has
  a left sidebar any more. The main window's link list (feature 045), its drawer and the ☰
  button are gone, and so are `:nav` and the sidebar's own keys; the top bar's icons (below:
  Top bar and palette) open the pages its links did. The note window's navigator (the notes
  tree, Today and Week pinned, health dots, the Inbox pill, its ☰ and the tree keys) is gone
  too: the palette (`:`, or the magnifying glass) is how notes are found there, and the editor
  takes the full width with the main window's page padding. The open note's save state moved
  from the navigator's foot to the note window's bar: Saved, Saving…, Unsaved, Not saved,
  Offline (changes stay in the window and save when the server is back), Changed elsewhere
  (`static/js/notes/save-state.js`). Meetings, decisions and questions live on their hub's
  page; while one is open, its hub stands for it.
- Wider pages (Tyson, 2026-11-28: wider, capped, centred; feature 054): every main-window page
  fills the window up to `--page-max` (90rem, 1440 px), centred, `--page-pad` (2rem) from its
  sides; columns keep their proportions (a dashboard's lanes, a person's two lanes, Today's three
  columns, the Week's tray and grid, the task page's main and side). Under 1100 px
  (`--page-stack`) the columns stack: dashboards, a person's lanes, Today, the Week's Plan (the To
  Plan tray above the day grid, at most 16rem tall, its list scrolling), the Timesheet, On
  call and the task page. No page caps itself at 60rem any more.
  `static/css/tokens.css`.
- Backlinks: the server keeps each note's `[[link]]` texts as written; the page reads them with
  the Markdown renderer (so never in code) and sends them with every save, and catches up
  notes saved without them after load. They are resolved in the page with `resolve.js`, so a
  backlink is wherever the link goes today. A person's Backlinks use them (`linksInto` in
  `links.js`: notes outside it whose links reach it or a note under it).
  - Fast (feature 100): each note's links are resolved once, not on every draw. A title index
    per tree (`title-index.js`) makes every title lookup in `resolve.js` a map lookup, with
    the same rules (exact case first, a plain note over records, live over archived, a title
    shared anywhere reaches nothing). Beside the `Links`, a resolved index (where each note's
    links go) and a reverse one (which notes reach each note) are built in full for a new tree
    (a rename can retarget links anywhere) and patched for just the saved note on a save;
    `linksInto` reads the reverse index and is kept per owner until either changes. Who an
    @mention reaches is kept per tree too. A busy person's dashboard on the big sample set
    opens in about 110 ms (it took 45 s; docs/performance.md).
  - A dashboard opens with one redraw, not two, and the link texts a person's Backlinks fetch
    redraw the page at most once per frame however many arrive.
  - Tasks as link targets (feature 104, Tyson, 2026-12-07): `[[Title]]` goes to a note first,
    by the rules above, unchanged. Only when no note has that title (live or archived) does it
    try task titles: a task on the linking note's hub first, then anywhere (exact case first
    within each), open before done, then the newest. Removed tasks and tasks on trashed notes
    are never reached; a link to a removed task is missing. A task link looks like any link
    (muted when the task is on an archived hub); a click on it in a dashboard's text, Live or a
    task's Notes opens the task's page in the main window. The reverse index keeps who links to
    each task (`linksIntoTask`), read by the task page's Linked From card (tasks.md). Links in
    task notes render but are not indexed.
  - `[[` completion (feature 104, Tyson, 2026-12-07; Figma `113:3560`): in the note window's
    editor, insert mode, typing `[[` opens the completion list of note titles (detail: where
    the note is) and task titles (detail: "Task · {hub}", " · Done" once done). The query is
    what follows the unclosed `[[` up to the cursor, spaces included; the list closes on `]]`,
    a newline, Esc, or once `#` or `|` is typed. Titles that start with the query come first,
    then those with a word starting with it, then any containing it (case ignored); on a tie
    notes before tasks, then shorter titles; at most 12. Picking one writes `Title]]` (just
    `Title` when `]]` follows the cursor already). Never inside a code fence; in a Mermaid
    fence Mermaid's own completion answers (`link-completion.js`, chained after Mermaid's
    context source). It works in a task's notes too.
- Today (Tyson, 2026-11-22; replaced Home): a page in place of the note (`&home` still), and
  the start page: a URL with no `?note=` opens on it. `:home` reaches it. Three columns
  (`static/js/today/`): the Now card (the task block on now: time left, a bar moving each
  minute, Done / Open Note / +15 min; else the next block; else "<Day> is clear.") over the
  day (meetings with their prep, blocks, free gaps of 30 min or more in the working hours;
  the "Log Status" suggestion went with the status log, feature 086, 2026-12-03; imported events still in the Week's To File show
  muted, "to file on the Week (g w)", and open the Week; one the Week files or Don't imports
  leaves them without a reload, 2026-11-28); Up Next, one list ranked across every project
  (overdue, due today, due within 5 working days, questions waiting over
  7 days; never done, on-hold, archived or snoozed; next actions left it with the flag,
  2026-11-26, and an empty list reads "Nothing urgent: nothing overdue, due soon or waiting on
  you."); Projects (each project's title and its open-task count under "open tasks"; its latest
  status went with feature 086) and the Inbox. One focus stop, starting on Up Next; `j k gg G`, `}` `{`, Space done (a
  question: Answer…), `s` into the first free slot before it is due (its estimate or 30 min,
  working days only, the timesheet's holidays skipped), `d` delegate, `z` snooze to tomorrow,
  `i` import today's calendar, `o`/Enter open, `h`/`l` and ←/→ across Now, Next and the side
  column (below: Columns) (`static/js/today/today-keys.js`, also the
  key-hint bar at the foot; `i` has no hint there, the panel shows it). From 1100 px the page
  fits the window and never scrolls down (feature 077, Figma `92:3498`; hubs.md "Dashboards
  fit the window"): each column fills the height, and the day, Up Next's rows (under its
  heading and tabs), Projects and the Inbox scroll inside; `j`/`k` scroll the part, never the
  page. Every part is a card in the dashboards' card look (feature 079, Figma `92:3498`; default,
  approved by Tyson, 2026-11-29): the day's card runs under the Now card to the column's foot,
  Up Next's card from the column's top to its foot whatever its rows, and in the side column
  Projects' card takes the height left over, On Call This Week (when shown) under it and the
  Inbox at the foot at their own height (capped, scrolling inside past it); `}` `{` follow that
  order (Up Next, the day, Projects, On Call, the Inbox). **Plan the Week ↗** at the right of
  Up Next's heading opens the Week, as `g w` does (mouse only, no key). Under 1100 px the parts
  stack (Now, Up Next, the day, Projects with On Call under it, the Inbox), each a card of its
  own height, rows capped at 20rem; the page scrolls.
- Today's Import panel (Figma Today 15:105, Tyson, 2026-11-27; feature 030): while nothing was
  imported today and Not Today (or the Week's Plan Without It) wasn't chosen today, the Week's
  Import panel sits centred over the day column, which greys out and takes no clicks; the Now
  card, Up Next and the side column stay live. "Today's calendar isn't imported", the Outlook
  steps, the drop zone ("Drop the .ics here" / "or press i to pick it"), Import a File… and
  Not Today (no caps in either since feature 071), and the "Last imported" line ("Last imported: Wed 25 Nov 08:12" or "Never imported
  yet": no tray clause, as Today has no tray; 2026-11-28). `i`, Import a File… or a drop of `.ics` files
  anywhere on Today uploads them as the Week does (`calendar/import-upload.js`): the panel goes,
  Today redraws, the status line says "Imported n meetings from {file}"; a file that won't
  parse says `E: not a calendar file: {name}` and the panel stays. Not Today sets the Week's
  `paradigm.planWithout` day, so it hides both pages' panels until tomorrow. Once imported,
  nothing is said (the side column's import chip is gone). Esc does what Not Today does, from
  the panel or the list beside it, never leaving Today as well (the button read "Not Today
  `Esc`" until feature 071, now "Not Today"); the panel takes the focus when it comes up with the focus nowhere (2026-11-28;
  feature 056).
- Today's free time left (Tyson, 2026-11-27): the day column's head says what is left from
  now, not the day's sum: "2.5 h free left today · 1.5 h meetings · 1 h focus" (free working
  time from now on, outside meetings, placed blocks and events still to file), "No free time
  left today", "Working day over" after its end, "Day off". Gap rows keep "1.5 h free"; the Now
  card says "The rest of today is free" when nothing else is on.
- Today's follow-ups (Tyson, 2026-11-27; feature 033: "There should never be any follow ups at
  the end of a day"): a follow-up (a delegated, open task with a follow-up day) shows on Today
  only once its day is today or past. Up Next starts with **Follow Up · n**, oldest first
  (Tyson, 2026-11-28; feature 057, Figma 64:1813: it replaced "Follow up today" and "Then ·
  ranked"), then **Late Tasks** (oldest due first, a quiet "was due Tue", no red chip),
  **Due This Week** (due today, then by day up to this week's Sunday), **Later** and **Open
  Questions**, each with its count and its ranking kept; a group with none hides. Task tabs over
  it (feature 065, tasks.md; `<` `>` or a click) show one group alone. Since feature 074 there
  is no All (Tyson, 2026-11-29), so Up Next always shows one tab's rows, under no subheading:
  the five icon tabs, Late Tasks · Follow Up · Due This Week · Later · No Due Date, then a sixth
  on Today only, **Questions** (a "?" in a circle, blue badge), holding the open questions All
  used to show (Tyson, 2026-11-29); `<` `>` wrap through all six. With no tab remembered it
  opens on the first with items. Follow-ups due later stay on the Week's tray and the
  person page only. One not dealt with carries to the next day: its chip is **Today** (info),
  or **from Wed** (warning; "from 20 Nov" past a week), never "N d late", and follow-ups never
  count in the top bar's Today badge (default, approved by Tyson, 2026-11-27). On a
  follow-up row the key-hint bar follows the cursor: `Space` followed up…, `c` close it, `r`
  follow up again on…, `j k` move, `o` open.
  - Space (or a click on the row's →) opens **Followed up with {person}**: "{title} · {hub} ·
    {n}th follow-up" (the logs so far plus this one), What happened (one line, optional, at
    most 500 characters: it goes in the task's History), then **Follow Up Again** (chosen) with
    a date box, or **Close it** ("done: they did it, or it no longer matters"). The date box
    starts two working days after today (default, approved by Tyson, 2026-11-27), reads
    YYYY-MM-DD, tomorrow, a weekday (the next one after today) or +3, shows the day it reads
    beside it, and must be after today; quick picks +1 tomorrow · +3 · Mon. `j k` and the
    arrows switch the choices while they have the focus; Enter logs, Esc cancels. A bad day or
    a server refusal shows inside the dialog, which stays open; a task done meanwhile is
    refused with 409 "task is done" and nothing is logged (default, approved by Tyson,
    2026-11-28). Once the log is stored the dialog closes and it is never sent again: a redraw
    that fails after it only shows its error (`c` alike). Follow Up Again moves the
    task's follow-up day (the row leaves the group); Close it ticks the task done today, as
    Space on a task does. The status line says "Logged: follow up again Tue 1 Dec" or "Logged
    and closed: {title}".
  - `c` closes it with no dialog (logged with no note); `r` opens **Follow Up Again with
    {person}** with only the date box (logged with no note). Off a follow-up row, Space still
    ticks the task done and `c` `r` do nothing. Logging is only on Today, not on the task or
    person page (`POST /api/task/followed_up`, `static/js/tasks/follow-up-dialog.js`).
- Note menu: clicking the open note's name (the last crumb, with ▾) opens its menu: rename,
  move (a picker), new note beside / under, file as, archive or restore, export, move to
  trash (with a confirm); a person's has Edit
  Details… after rename (the person details dialog: names, email, org, role). The table is
  `static/js/notes/note-menu.js`. Esc or a chosen item puts the focus back in the note (the
  editor in the note window, so a `:` typed next reaches it: fixed 2026-12-03, when it stayed
  on the crumb and Enter opened the menu again). Menus, pickers and dialogs share `static/js/ui/` and its
  keys (`ui-keys.js`).
- Every overlay closes on Esc with nothing chosen (Tyson, 2026-11-28; feature 056): form
  dialogs and confirms, pickers, popup menus, the `?` list, the follow-up dialog, Insert
  Diagram, triage, the folder browser, the palette, the image viewer, the capture sheet, the
  `\` menu, follow mode and the Import panel. The focus goes back where it was, and the Esc
  stops there: it never also closes the page behind. `tests/js/test_overlay_esc.js` checks
  each one; a new overlay is added to it.
- A red confirm (Cancel the Meeting, Move to Trash, Clear Rota, Remove a holiday, Unlink
  folder, Remove from the template, Delete task) opens on its safe
  button, so Enter or Ctrl-Enter straight away closes it and changes nothing; Tab then Enter,
  or a click, confirms. Non-red confirms (Make It a Decision) still open
  on OK, and a dialog with fields starts in its first field (Tyson, 2026-11-26).
- In any dialog, Enter or Ctrl-Enter on Cancel cancels, and on the extra left-hand button
  presses it; Ctrl-Enter anywhere else, a multi-line box included, still submits. This holds
  for every form dialog, confirm and Followed up… (Tyson, 2026-12-03; feature 090).
- Top bar and palette (Tyson, 2026-11-22; rebuilt by feature 054, Tyson, 2026-11-28; Figma
  `63:1142`): the main window's bar is, left to right, "Paradigm", the breadcrumb (it takes the
  room left and truncates first as the window narrows; the icons stay), the magnifying glass
  (a 32 px button in place of the wide "Go to or run…" field: a click or `:` opens the palette,
  Tyson, 2026-11-28), then three groups of icons with a divider before each (feature 064,
  Tyson, 2026-11-28; Figma `73:2084`): Today and Week (days); Inbox, Projects, Areas, Resources
  and Archive (PARA); People, Templates, Trash and the Settings gear (it replaced
  Window ▾, 2026-11-27; its Live Note is `gn` or `:live`). All are 32 px icon buttons with the
  gear's look and focus ring. Each opens its page: Today, the Week, a landing page (`hubs.md`:
  Landing pages), People, Templates (the Templates area's dashboard, feature 060), Trash,
  Settings. The page shown lights its icon
  (`aria-current`, the selected fill); a dashboard lights its group's, so a project (and a task,
  its History over it) lights Projects, an area Areas, a person People, an archived hub
  Archive, a folder's page Resources, and the Templates area Templates (feature 060). Today carries a danger badge with the overdue count
  and the Inbox an info badge with its notes, none at 0, redrawn as the data changes (both the
  shared `.badge` pill with white text since feature 065, the Inbox's a solid blue fill). Tooltips
  give the name, the count in words and the key where there is one ("Today · 4 overdue  g t",
  "Week  g w", "Inbox · 3 to file"). `static/js/layout/top-icons.js`. On a landing page the
  breadcrumb is its name. On Live it shows only a dim "Live · the note window's note as it is
  typed" (no brand, breadcrumb, magnifying glass or icons: Tyson, 2026-11-28); `:` still opens
  the palette. The bar stays pinned at the top of the main window while the page scrolls under
  it (feature 064, Tyson, 2026-11-28): opaque, its rule under it, over the page and under the
  menus, dialogs, the palette, follow mode's labels and the connection banner. A row reached
  with `j`/`k`, scrolled into view or restored on Back lands below the bar, never under it;
  focusing the bar's own controls (the crumb after its menu closes, an icon on Tab) never
  scrolls the page. On Live the dim line is not pinned: it scrolls away with the note as
  before. The Week page, which scrolls inside itself, looks as before. The note window's bar (Figma `63:1203`): the breadcrumb, the save state, the
  magnifying glass (the palette, to go to a note), Archive / Restore on a whole project, area,
  resource or person (feature 070, `hubs.md`) and Dashboard ↗. Opened by a click on the
  magnifying glass, the palette gives the focus back to the page or the note when it closes, so
  `j`, `i` and `:` work at once; opened by `:`, back to where the focus was. The palette
  (`static/js/palette/`; the field, Go to…, `:find`, or `:` anywhere in the main window outside
  a text box, which opens it on ":") lists Recent (the last 8 opened) and Pages with nothing
  typed; notes, tasks and pages as you type (each word in the title or path); after ":", every note
  command by its label with its usage and key (`label` in `commands.js`; keys from the key
  tables' `command` fields), then notes; the command the typed name means comes first, so
  `:time` Enter opens the Timesheet, never `:timecode` (2026-11-27). Enter opens or runs, Shift-Enter opens in the note
  window, Tab completes a command. A note opened in the window the palette is in takes the
  focus once it has loaded, not what opened the palette (Go to…), 2026-11-28; one sent to the
  note window leaves it. Buttons never show `:command` names; the palette's command
  mode is the one place they appear.
  - Tasks (feature 104, Tyson, 2026-12-07; Figma `112:3485`): a Tasks group after Notes lists
    every live task as you type, done ones and subtasks included (never with nothing typed).
    Each typed word must be in the title or the crumb of the task's note; title matches first,
    then open before done, then the most recent (done: the day it was done; open: the newest);
    at most 20. Detail: the crumb ("subtask of {parent} · " before it for a subtask), then
    " · Done Mon 7 Dec" once done (`notes/task-items.js`). Enter in the main window opens the
    task's page; Shift-Enter there, and Enter in the note window, opens its notes in the note
    window.
- Full-text search (feature 103, Tyson, 2026-12-07; Figma `112:3485`): the palette (the
  magnifying glass, `:` and `:find`, now labelled "Search…") also searches the words inside
  note bodies (every kind: notes, hubs, people, meetings' minutes, decisions, questions),
  meetings' agendas and task notes. They come as a **Text** group after Notes (and Tasks,
  feature 104), before Pages (Tyson, 2026-12-07). Titles are not in it. Each row: the note's or task's title, its place
  in the faint detail style (the crumb, "Task · {hub}", or "Meeting · Wed 9 Dec · agenda"),
  and under them the matching line in the mono font, trimmed to about 90 characters around
  the first match ("… " where cut), each typed word marked. Every word of 3 or more
  characters must be in the same field (case ignored, inside words too: `fiscal_per` finds
  `fiscal_period`); shorter words only narrow, and alone they search nothing. The line shown
  holds all the words, else one of them. Live hits come before archived ones (drawn muted),
  then the best match, then the note edited last; at most 30, then "and {n} more" (not a row:
  `j`/`k` pass it). Trashed notes and removed tasks never show; restored ones come back. The
  title groups draw on every key; the Text group comes about 120 ms after typing stops, an
  older query's reply is dropped, and a failure puts `E: search failed: {error}` on the
  status line with the other groups still there. Enter on a note or agenda hit opens it at
  that line (from the main window in the note window, as a backlink does); on a task's notes
  hit Enter opens the task's page and Shift-Enter its notes in the note window (in the note
  window Enter opens its notes there). On a Text row the foot reads "Enter open at the line".
  SQLite FTS5 with the trigram tokenizer (3.34+), kept in step on every save by triggers.
- Settings (Tyson, 2026-11-27): a main-window page, `&settings`, opened by the gear at the top
  bar's right end (lit while Settings is shown), `g ,` or `:settings` (typed in full: `:set` is
  the editor's), with its own history step, so Back returns to the page before; an old
  `&week=settings` URL opens it too. Heading **Settings**; on the left an index of its sections,
  on the right one card each, scrolling as one page: clicking an entry scrolls its card to the
  top, and the entry of the card at the top is lit (at the foot, the entry clicked stays lit).
  The cards: **Note window** (radios By screen, Right third, Whole screen; saved at once, and
  Right third moves an open note window there now; since feature 110 it places both windows,
  the main window and the notepad at the next launch), **Key Hints** (one switch, Show the
  key-hint bar, off by default; see Key-hint bar, 2026-11-28), **Codes and Hours**, **Holidays** and
  **Time Off and Sick Time** (the Week's old Settings tab, its fields, lists and Save), **Linked
  Folders** (each folder linked to a hub: the hub's title, which opens it, the path, and
  Unlink… with the Files section's confirm; "No folders linked yet. Link one from a project's
  Files section." when none), **Data Folder** (the folder the notes are kept in, read only,
  with Copy Path, and the version). No theme switcher yet: Nord Light is the only theme.
  Time off lists its days in words, as holidays do ("Time off: Mon 1 Dec to Fri 5 Dec").
  Time off's add row (Tyson, 2026-11-28): Kind, From, To, Hours and Note have one look, the
  height (33 px), font, border and radius of the other Settings fields, labels above, the fields
  sharing a bottom edge; Kind keeps the theme's native chevron. Each field has its width (Kind
  120, From and To 130, Hours 100, Note 170) and a narrow window wraps whole fields to the next
  line, never squashing one. The rule is the Timesheet's `.time-input`, so its selects and inputs
  line up the same way.
  Keys: the window's own, `Escape` back (on the Note window radios and the Observed checkbox
  too: they are not text fields, 2026-11-28), `Space` or `Enter` on a switch toggles it
  (2026-11-28), `?` all keys. After Save, Add Holiday, a Remove or an
  Unlink the card is drawn again with the focus where it was; a removed row's focus goes to
  the next row's button, else the previous one's, else the card's first field (or the Linked
  Folders card when no folder is left).
- Note commands act on the note on screen (Tyson, 2026-11-27). In the main window a page is
  drawn over the dashboard, which stays open under it, so every "this note" command (`:trash`,
  `:rename`, `:parent`, the kind commands, `:inarea`, `:archive`, `:restore`, `:export`,
  `:timecode`, `:date`, the person fields, `:addperson`, `:dropperson`, `:meeting`,
  `:attendee`, `:decision`, `:question`, `:answered`, `:reopen`, `:with`, `:task`, `:t`,
  `:dashboard`) acts on the note shown (`static/js/notes/screen-note.js`), never on the hidden
  hub: on a bare dashboard, the hub; on Live, the note window's note (the note window
  is told, so its title, place and fields follow; `:export` takes the text the Live page shows);
  on a task page they say "E: this page shows a task: x deletes it" (`x` / Delete still deletes
  the task); on Today, Week, People, Meetings, Trash or a Resources folder they say
  "E: no note on this page" and change nothing. The palette's "on {title}" label names the same
  note: none on a page without one, the Live note on Live. The note window is unchanged.
- `:new {title}` (beside) and `:child {title}` (under) take their place from the same note on
  screen (Tyson, 2026-11-27): on a dashboard, beside or under the hub; on Live, beside or
  under the Live note; on a task page the task refusal; on Today, Week, People, Meetings, Trash,
  a folder page, Home, or with no note open at all (an empty database), "E: no note
  on this page" and nothing is made. A top-level note on screen gives a top-level note with
  `:new`. In the note window they use its open note; the note menu's new beside / under are
  unchanged. Afterwards a plain note opens in the note window and a hub opens its dashboard.
  A note made this way (or a new project, area or resource from its dialog) tells the other
  window, so its palette and a dashboard's Notes count know it at once (2026-12-06, feature
  101's fix round).
- Main-window keys (`static/js/layout/main-keys.js`, read in the capture phase): `:` the palette,
  `gt` Today (on the Week page's Plan tab, the tray: week.md), `gw` the Week, `gn` the Live page (`gp` and `:plan`, the project's plan, went with the plan: feature 086,
  2026-12-03), `gh` the History of the
  project on the dashboard (2026-11-27; else `E: History is a project's`), `f` follow mode
  (below), `H` back a page and `L` forward a page (2026-11-28, below), `?` every key of the view shown (2026-11-27). `g` waits for a second key everywhere (as in Vim): `gg` is the
  first row in every list (`static/js/ui/key-sequence.js` reads two-key entries; a page-wide
  key clears a list's waiting `g`).
- Columns: `h` and `l` (Tyson, 2026-11-28; feature 039; `static/js/ui/column-target.js`). On
  Today (Now, Next, the side column), every dashboard (its lanes, a person's cards, Notes and
  Together included) and the task page (the task over its Notes, the side column), `h` moves the
  cursor to the column on the left and `l` to the one on the right; ←/→ do the same. It lands on
  the row in that column nearest in height to the one it left (a tie: the first). No wrap: `h` in
  the first column and `l` in the last do nothing, and a column with no rows is passed over. On
  a dashboard "left" and "right" are where the lanes sit on screen: only lanes beside the
  current one (sharing some of its height) count, so on a person's page `l` on To raise does
  nothing, and `h`/`l` go between Notes and Together; on an area page `l` from the full-width
  top lane does nothing. When the columns stack into one (Today, dashboards and the task page
  under 1100 px, feature 054), nothing is beside: `h` and `l` stay put. The bar
  shows `h l` columns on these pages; `?` lists them with the movement keys. From the
  leftmost column `h` does nothing (feature 054, Tyson, 2026-11-28: no sidebar to go into). The
  Week's tabs no longer change the week with `h` `l` (`[` `]` still do; settled 2026-11-28,
  feature 045), and `h` does nothing there; one-column pages (People, Meetings, Trash, History,
  the landing pages, Settings, a folder) no longer bind `h`. (A phase or milestone's date
  history moved from `h` to `t`, Tyson, 2026-11-28; `t` went with the plan in feature 086.)
- Follow mode (Tyson, 2026-11-28; feature 040): `f` in the main window (outside text boxes, the
  editor and dialogs) puts a key-cap label on everything clickable in view:
  list rows, row buttons, top-bar, crumb and dashboard-head buttons, links, tabs, the top bar's icons,
  Week blocks and tray items; hidden, inert, disabled or covered ones get none,
  and a button inside a row gets its own, a row button shown only on hover too (Timesheet's
  remove, On call's change: following it focuses it, which shows it). A row scrolled part way
  out of its list gets its label on the part still in the list, never over the bar above it;
  one part way under the pinned top bar gets its label just below the bar, one wholly under it
  none (feature 064).
  Text boxes and selects get one too, and following one puts the focus in it. Two labels never
  sit on each other: one that would (a row's and the checkbox at its corner) moves right.
  With 9 or fewer each label is one home-row letter
  (`asdfghjkl`); with more, two letters from `asdfghjkl` then `qwertyuiop` (at most 361), in
  reading order, top to bottom, left to right, their first letters spread evenly over up to 19
  letters so the first one typed leaves few labels. Each letter typed hides the labels that don't
  start with it and marks the typed letters; a full label clicks its target (a list row moves
  its list's cursor there and opens it as Enter would; a Week block or tray item is pressed), and
  the focus goes where a mouse click would leave it (the target, or the focusable thing around
  it), even when the click does nothing.
  Shift is ignored. Esc, a key that matches no label, Backspace with nothing typed (else it takes
  back a letter), a mouse press, a scroll, a resize or a Ctrl/Alt/Cmd shortcut ends it; Tab ends
  it and still moves the focus on, and a function key, F1–F24 (F5, F12), ends it and still does what the
  browser does with it. Esc, Backspace and Tab are follow mode's own table
  (`ui/ui-keys.js`, scope `follow`), and `f`'s help in the `?` list names them from it. While it
  is on it takes every key, so no page key fires; a held `f`'s repeats type nothing, so holding
  `f` a moment too long never clicks a label. If the page is drawn again while it is on, the
  labels are drawn again for what is now in view, keeping the letters typed while they still
  start a label (else it ends); a label never clicks something no longer on the page. Every bar shows `f follow` before
  `? all keys`, and the `?` list has it under "Anywhere in this window". No view binds `f`
  (Today's File All… is `F`). The note window has none: `f` is Vim's find-character there.
  `static/js/ui/follow-hints.js` (pure), `follow-overlay.js`, `static/css/follow-hints.css`.
- Back and forward (Tyson, 2026-11-28; feature 041): `H` goes back a page and `L` forward one,
  anywhere in the main window outside text boxes, the editor and dialogs (there `H` types an
  `H`). They are the browser's Back and Forward (`history.back()` / `forward()`), so they go
  exactly where those go and the page opens as it opens from its URL (its default cursor;
  Back also returns to the scroll the page was left at, see "Pages open at the top"). Every page change is its own history step (Tyson,
  2026-11-28): Today → People → Meetings → a dashboard is four steps, and `H` and the browser's
  Back walk back through each. Escape on a page keeps its old way: back over the run of pages to
  the note under them, except that Escape from a task page or Settings returns to the page it was
  opened from, and from a page opened from History returns to History (each step carries how far
  Escape goes, `leave`). With nothing earlier `H` shows `E: no earlier page` and does nothing; at
  the forward end `L` shows `E: no later page`. The app knows the ends from a step number it
  keeps in every history entry it makes (`static/js/layout/page-history.js`); the first page of
  the tab is where it counts from. A reload keeps the entry's step, and the furthest step reached
  is kept in the tab's `sessionStorage` (`paradigm.lastPageStep`), so after a reload `H` and `L`
  still reach the earlier and later pages, as the browser's Back and Forward would (in a window
  that refuses storage, the page loaded counts as the last). `H H H` typed quickly runs each
  press once the page the one before went to is drawn, and the ends count from where pending
  moves will land, so it never steps out of Paradigm; Escape pressed right after `H` or `L` also
  waits, and leaves from the page landed on (a Back that has not landed within a second counts
  as skipped, and the keys that waited on it are dropped). A same-page `#` link (a footnote on Live, a
  `[x](#heading)` link) moves on the page, never opens the note the page's URL names (fixed
  2026-11-28; it used to open the dashboard), and is a step of its own, one on from the page it was clicked on (also a page
  `H` or `L` went to): `H` goes back from it to that page and on through the ones before. In a tab open across the update that
  brought H and L, the browser's own Back onto a page from before it counts that page as the
  earliest: `H` there says `E: no earlier page`, and `L` comes forward again; Forward onto such
  a page counts it as later, so `L` reaches it again. Live keeps its
  own history rules; `H` on Live goes back to the page before it, and a page that comes back
  when Live closes keeps Live's way back for Escape. The `?` list shows both under "Anywhere in
  this window"; the bar shows `H L back / forward` only on Live (the one bar with the window's
  own hints).
- Look (Tyson, 2026-11-26): both windows open in Nord Light, the default and only theme
  (Snow Storm backgrounds, Frost accents, dark text; native scrollbars and checkboxes light),
  and Mermaid diagrams and `:export` follow it. Every text colour reaches 4.5:1 on the
  surfaces it sits on, and things dimmed for being muted (cancelled or past blocks,
  on-hold projects) wash the fill and keep the text readable. Headings stand out by
  weight, not colour. Nord Dark stays on disk for a switcher later; there is no switcher yet.
  One focus ring (Tyson, 2026-11-27): every button-like control (top bar, crumb menu,
  dashboard head, hub-line controls, dialog buttons, fields,
  segmented buttons, the palette's field) shows a 2 px `--border-focus` outline 1 px outside it
  on keyboard focus; a tint is for hover only. A control in a box that scrolls draws it 2 px
  inside instead, so the box can't clip it (Tyson, 2026-11-27). List rows keep their inset ring. `tests/js/test_focus_ring.js`
  fails on any other ring.
- Shared look (2026-11-27; feature 019): status shows as one chip everywhere, a short label on
  its tone's tint (an on-hold project's chip with a dot, Today's Up Next reasons, the
  hub-line question and decision badges, Live's highlights, the list
  pages' filter pills: the one on is info). Missed due dates, late and blocked are danger;
  at risk warning; due today or soon caution; on track success; follow-ups and waiting on info,
  however late (the text says how late: Tyson, 2026-11-27), but for Today's carried follow-up
  ("from Wed": warning, feature 033); on hold neutral; tasks, decisions,
  questions and meetings their kind's colour (`static/js/ui/chip-tones.js`). Calendar chips and
  the tree's count pills are not status and keep their look. One key cap (mono, boxed) is used,
  and only where keys are the point (feature 071, Tyson, 2026-11-29): the hint bar, the `?`
  list, the palette's key column and foot, the `\` menu's key column, triage's key column, the
  capture sheet's foot strip, the folder browser's hints and the `f` labels. Menus, dialogs, the palette, the
  picker, triage, the `?` list, the editor's completion list and the status line all float on
  the overlay surface with a thin border and a strong shadow; a dialog also dims the page.
- Labels (Tyson, 2026-11-29; feature 071): every label is in Title Case: headings, section
  titles, tabs, buttons, menu items (note menu, right-click menu, `\` menu, ▾ menus, block
  menu), column headers, dialog titles and the label part of dialog fields, Settings card
  titles, picker names (the Mermaid types too) and palette command names. Every word is
  capitalised but a, an, the, and, or, but, nor, of, in, on, to, for, by, at, with, from, into
  and as, unless one comes first or last ("It", "Off" and "Up" are capitalised): To Plan, Agreed
  in This Meeting, Move to Trash…, Week: On Call, Codes and Hours. A bracketed note after a field
  label stays lowercase ("Due Date (leave it empty for none)"). Sentence case stays for
  sentences (help, empty lines, errors, confirmations, the "…is gone" headings, the Week bar's
  stat line), dialog titles phrased as questions ("Back to planning?", `When is "X" due?`; their
  buttons convert), status chips ("Due today"), dropdown values ("Hub: any ▾"), tooltips,
  aria-only text and the hint bar's words ("move", "all keys"). No label carries a key cap or a
  literal key ("History", not "History g h"): keys show in the
  hint surfaces above, in tooltips ("History (g h)") and in prose hints. `tests/python/test_ui_labels.py` fails on a key cap drawn outside the hint surfaces, and
  `tests/js/test_ui_labels.js` checks the label tables' Title Case.
- No hint captions (Tyson, 2026-12-03; feature 087): no card has a caption line under its rows,
  and an empty card says what is empty and nothing more, as a sentence with a full stop: no
  keys, no how-to ("Nothing delegated.", "Nothing to raise.", "No notes.", "No files yet.",
  "No decisions yet.", "No open questions.", "Nothing captured yet."). History and Live carry
  no hint line under their lists. Kept: the On Call paste instructions and the field hints over
  text boxes (`hubs/fields.js`), which explain a form. Still there, outside 087: "No status yet
  · S to log" in a dashboard head, Today's "press s on an item to fill" and "or press i to pick
  it", and the task head's "None · s finds …".
- Key-hint bar (Tyson, 2026-11-27): a 35 px bar at the foot of the page shows the main keys of
  the view on screen, each as a key cap and a word or two, and changes with the view (Today,
  each Week tab, People, Meetings, a dashboard, a task page, a folder, Live,
  Trash). It shows only keys the view's key table binds (the entries with `hint:`), and in the
  main window ends with `f follow` and `? all keys` (2026-11-28). The Trash leaves out New and calls Enter "restore".
  Live has no keys of its own; its bar (`g t` Today, `g w` Week, `:` command,
  `H L back / forward`, `f follow`, `? all keys`) is hidden while Live shows (2026-11-28),
  and `?` still lists them. `?` (outside text boxes, the editor
  and dialogs) opens a read-only list of every key of the view, grouped as its table groups
  them, then "Anywhere in this window" (less any key the view already lists, so each key shows
  once, in the view's words: a project's `g h`, Tyson, 2026-11-27); Esc or Close shuts it and
  the focus goes back where it was. On the Week, a tab that redrew while it was open (the other
  window saved) gets the focus back on its cursor (feature 107), so `j` `k` work without a click. The note window's bar has no `?` (there it is the editor's
  search backwards): `\ t` line → task, `\ q` → question, `\ d` → decision, `v … \ t` from a
  selection, `\ u` uncapture, `@` person, `:w` save, and `Tab` sheet when the note has its
  sections sheet (capture by key, 2026-11-27; it had `i`, `Esc` and `/` before). The status line
  sits just above the bar. `static/js/ui/key-hints.js`,
  `static/js/layout/view-keys.js`.
  Off unless switched on (Tyson, 2026-11-28): Settings' **Key Hints** card ("The bar of keys at
  the foot of each window. ? lists every key either way.") has one switch, **Show the key-hint
  bar**, dim beside it "Off (the default): the page gets the room". A checkbox drawn as a switch
  (role `switch`), with the one focus ring; `Space` or `Enter` toggles it. Off, the bar is hidden
  in both windows and its row takes no room, so the page and the note editor reach the window's
  foot; on, it shows as above. Kept per browser (localStorage `paradigm.keyHints`, `"on"` /
  `"off"`, missing or unreadable means off); both windows follow a change at once, the note
  window without a reload. `?` still opens the all-keys list with the bar off.
  `static/js/ui/key-hints-pref.js`.
- The address (Tyson, 2026-11-28; feature 051): the launcher opens `http://paradigm.localhost:PORT/`
  (Chrome, Edge and Firefox resolve `*.localhost` to loopback themselves, so Windows needs no
  hosts file or admin rights); `127.0.0.1:PORT` and `localhost:PORT` still work. Browser
  storage (key hints, recent notes, window placement) is kept per address, so the first visit
  to a new address starts with defaults and nothing is copied over. The note window opens on
  the main window's address, so the two stay in step. A blocked note window says `E: the
  browser blocked the note window: allow popups for this address`.
- The app window (feature 109, Tyson, 2026-12-07): `python paradigm.py` or `paradigm.pyw`
  opens the main window as an app window, with no tab strip and no address bar, and a second
  launch while Paradigm runs does the same. The browser is the OS default if it is Chrome,
  Edge, Brave or Chromium, else the first of those installed (Tyson, 2026-12-07); Firefox and
  Safari can't open one. It uses the browser's normal profile, so sign-ins, extensions and
  Paradigm's browser-held settings carry over (Tyson, 2026-12-07). With none of them
  installed, or when it won't start, Paradigm opens in a tab of the default browser as before.
  `--tab` always opens a tab (Tyson, 2026-12-07); `--no-browser` opens nothing. The note
  window still opens as a popup window, links that open in a new tab go to that browser's
  normal window, and closing the app window stops Paradigm as closing the last tab does. The
  log says `Opened in an app window (Microsoft Edge)` or `Opened in a browser tab`. Since
  feature 110 the app window places itself at launch (below: Window layout on launch).
- Window layout on launch (feature 110, Tyson, 2026-12-07): on a wide screen (the note
  window's rule: `availWidth >= 2400` CSS px and over 2.1 times as wide as tall, so any
  resolution and scaling, e.g. the work screen's 3840×1600) the main window moves to the left
  2/3 of the available area, full height, its right edge on the note window's left edge (the
  same device-pixel rounding, no gap); a notepad opens on the right third. On a laptop the
  main window fills the available area: a maximised look with the taskbar and title bar, not
  F11 full screen, and no notepad opens at launch (Tyson, 2026-12-07); the first note opened
  opens the note window full screen, as before. Settings' Note Window card drives both
  windows: Right Third always gives the 2/3 + 1/3 split and the notepad, Whole Screen both
  windows full size and no notepad. The main window is placed only in an app window (a normal
  tab can't move itself) and only on its first load in the session, so a window moved by hand
  stays and a reload doesn't move it back; each launch places it again (nothing remembered
  across launches).
  - The notepad (Tyson, 2026-12-07): one Inbox note titled "Notepad", made the first time it is
    needed ("Notepad (2)" if the title is taken by a filed note). It is recorded as the
    notepad wherever it goes and isn't protected: it can be renamed, filed, moved or trashed
    like any note (Tyson, 2026-12-07); trashed, the next launch makes a new one, and restoring
    the old one doesn't make it the notepad again.
  - The server opens it (Tyson, 2026-12-07): a page can't open a window nobody clicked for, so
    the main window, when the windows split and no note window answers, calls
    `POST /api/window/notepad`, and the server opens a second app window at
    `/note.html?note=ID&notepad=1`, which places itself on the right third. A second call
    within 10 s is refused, so a reload loop can't stack windows. With `--tab`, `--no-browser`,
    or no app-window browser, nothing is placed and no notepad opens; it never opens as a tab.
  - Opening another note takes over the notepad window: Enter on a note in the main window
    sends it there (it loads the note and comes forward) and no third window appears. The
    windows find each other by message (`static/js/windows/note-presence.js`), as they are
    in separate browser groups. Its Dashboard, Home and the other main-window pages go to the
    main window that is there and never open a second one, and give it the keyboard (feature
    111: the main window calls `window.focus()`; Chrome may still refuse to raise it). Closing
    the notepad window is fine: the next note opened opens a note window as before.
  - A note window that is gone without saying so (feature 111, 2026-12-07): a crashed notepad,
    or one closed without its `note-gone`, no longer swallows the next note. Each open sent to
    a note window the main window didn't open asks it to answer; with no answer within 400 ms
    (Tyson, 2026-12-07) the main window forgets it and opens a note window itself. If the
    browser blocks that, the main window stays where it is and the status line shows only
    `E: the browser blocked the note window: allow popups for this address`; the "is open in
    the note window" message and the switch to Live come only once a window has the note.
  - A busy notepad (feature 112, 2026-12-07): one that is slow to answer (a large note, a slow
    PC) no longer loads the note as well as the main window's own note window. An asked open
    carries the time it was sent; a note window acts on it only within 300 ms and drops a later
    one unanswered, so only the main window's fallback window shows the note and the notepad
    keeps its old one (accept within 300 ms, wait 400 ms: Tyson, 2026-12-07).
  - One note window per open (feature 111): if the first moments after launch leave two note
    windows (the notepad and one the main window opened), each open names one of them, so a
    note never loads in both. The one that wins (Tyson, 2026-12-07): the note window this main
    window opened, while it is open; else the one heard from last. The other keeps its note and
    isn't closed.
- Two windows (Tyson, 2026-11-22): the main window (`/`, left 2/3 of the ultrawide) shows
  dashboards and pages and never edits text; the note window (`/note.html`) is where notes
  are written. Opening any note in the main window that isn't a hub or a person (tree, a
  section row, Go to, the calendar) shows it in the one note window, reused. Its
  place: the right third, full height, on a wide screen (`availWidth >= 2400` CSS px and
  over 2.1 times as wide as tall), else the whole screen (the laptop); the main window's
  Settings' Note window card can force either. The main window places itself only as an app
  window at launch (feature 110, above); in a normal tab it stays where it is. Once
  `note.html` has loaded, the note window places itself again (first load only, so a second
  note opened in it doesn't move it), and choosing Right third in Settings re-places an open window, so
  a misplaced one is fixed without closing it (Tyson, 2026-11-26). The left edge falls on a
  whole device pixel under display scaling (not when the page is zoomed); the box is exactly
  the right third, not grown by Windows' invisible border, as Chrome keeps every window inside
  the screen (Tyson checks it on the 5120×2160 work screen). In the note
  window, Dashboard (or `:dashboard`) shows the note's hub in the main window; Home,
  `:people`, `:calendar`... show there too (`showMainWindow`; Chrome may refuse to raise it).
  A hub's dashboard: its head and card, its text rendered
  (Edit ↗ opens it in the note window), full width, then its sections in two fixed lanes
  (Tyson, 2026-11-22; `DASHBOARD_LAYOUT` in `hub-sections.js`, `wide` over both): Act on the
  left (Tasks, Open Questions) and Know on the right (Meetings, Decisions, Answered
  Questions, Notes, Files, People; Where I Am, Portfolio and the Weekly Digest went with
  feature 086; the Templates area has a layout of its own, hubs.md); an area's Projects table spans both. No boxes: a heading with a rule; each row's date in a right-aligned column;
  empty sections share one "Nothing yet:" line at the foot of their lane (in the note window
  too). Since feature 078 (Tyson, 2026-11-29) a project's and an area's dashboards
  in the main window hold Tasks on the left and one tabbed card on the right (an area's
  Projects a plain card over both, with no tabs since feature 086), each card with its own empty line and no
  "Nothing yet:" line (hubs.md, Tabbed cards); the note window keeps the sections. `h`/`l` (and ←/→) cross between the lanes (below: Columns). Under 1100 px the lanes stack. A hub's linked folders
  are read again when its dashboard opens.
- A plain note's URL in the main window (Tyson, 2026-11-27; `mainFromUrl` in
  `static/js/notes/app.js`): `/?note=<id>` of a note that is neither a hub nor a person (a
  bookmark, a typed URL, Back or Forward) shows that note's hub dashboard, or Home when it has
  no hub; never the first dashboard found. The address is rewritten (`replaceState`, after Back
  and Forward too) to what is shown, so it never names a note that isn't on screen, and the
  status line says `"<title>" is a note: Enter on it opens the note window`; the cursor goes to
  the note's row where the hub's Notes section lists it. The main window doesn't open the note
  window itself: the browser blocks a popup no key asked for. The note on screen, the
  session's note and the address agree, so `:trash` acts on the hub shown, or says "E: no note
  on this page" on Home. An unknown or trashed id shows Home; a page flag in the URL (a task's
  `&task`) keeps its page. A hub's or a person's own URL opens it quietly, as before. Back and
  Forward clear the main window's status line before the page they show sets its own, so a
  message about the page left behind (an error on it) doesn't stay.
- Pages open at the top (Tyson, 2026-11-28; feature 047): a page gone to in the main window
  opens scrolled to its top, even one opened before: a link, a top-bar icon, the
  palette, a key such as `gt`, Enter on a row, follow hints, and Forward (`L`, the browser's
  Forward). Back (`H`, the browser's Back) returns to the scroll that page was left at (Tyson,
  2026-11-28); a page that scrolls in its own box (a list page such as People, Meetings, Trash)
  gets its list's scroll and cursor back too, and the Timesheet's box opens at its top. A redraw
  of the page shown (data changed, a save from the note window, a tab chosen) keeps its scroll. A
  page's first draw or a redraw never scrolls to its cursor's row (dashboards, Today, list pages,
  the task page); only a move by a key, a click or a filter brings it into view.
  Inner boxes keep their own ways: the Week grid still opens at the working hours and Settings'
  cards scroll their own box; a dashboard's and Today's cards keep their scroll across a
  redraw, and another note's dashboard opens with them at the top (feature 077). Live keeps its own scroll (Tyson, 2026-11-28): opening it (`gn`,
  `:live`, Back or Forward) never resets it to the top nor restores a stored value; it scrolls
  to the caret, as before. Not kept across a reload; the note window is unchanged. Each history
  entry left keeps its scroll in its state (`scroll`), so Back after a reload in the same tab
  still finds it. `static/js/layout/scroll-memory.js` (pure), `layout/page-history.js`,
  `NotesApp.placeScroll` (`notes/app.js`).
- No hidden redraws (feature 101, 2026-12-06): while a page (Live, Today, the Week, People...)
  covers the main window's dashboard, a change (a save in the note window, an edit made on the
  page) redraws only the page shown; the dashboard is drawn once, when it shows again (`H`,
  Escape, a note opened), with the change in it. A save in the note window over a busy person's
  Live page no longer stalls Live (11 s on the big sample set, docs/performance.md). The first
  load of a page's URL (Today on start) sets the page before opening the note, so the dashboard
  isn't drawn hidden under it. The dashboard's cards keep their scroll across a page: it is held
  when a page first covers them (a page's CSS stops the rows scrolling, which drops it) and put
  back when the dashboard shows again, deep scrolls included and through several pages
  (`gn gt H H`); another note's dashboard still opens at the top. The note window is unchanged.
  `PageViews`' `onDashboardCovered` / `onDashboardShown`, `NotesApp.redraw` / `dashboardShown`
  (`notes/app.js`), `HubPanel.holdScrolls` / `releaseScrolls`.
- Fast Back and Forward keep each page's own scroll (feature 053): `H H`, `L L` or the
  browser's Back and Forward pressed quickly never store a scroll for the page passed through
  other than its own, so a later Back to it opens where it was left. A page just landed on and
  not yet settled keeps the scroll it was meant to get, not the live one; a waiting `H` or `L`
  runs after the frame that re-applies the scroll. A page left within half a second of landing
  (about a double click), its scroller not moved since, counts as passed through and keeps its
  earlier scroll; a slower press, or a page scrolled after landing, stores the live scroll as
  before. Only the latest of several quick popstates places its scroll. The main window sets
  `history.scrollRestoration = "manual"`, so the browser never moves the scroller itself.
- Live page (Tyson, 2026-11-26; `&live`, `static/js/live/`): the main window shows the note
  open in the note window, rendered as on a dashboard (math, Mermaid, images, links) under its
  breadcrumb title, updated as it is typed (every keystroke, not on save, at most every 50 ms),
  so a screen share of the main window alone shows the typing. A caret in the Live caret color (`--live-caret`) sits where the
  cursor is: a thin bar in insert and replace mode, a block in every other mode; the block
  holding the cursor gets a band with a `--live-caret` bar at its left edge. Where no caret can sit in
  rendered text (a fence line, a table's `|---|` row, a rule, a link's URL or an image's path,
  maths, a diagram's source, a blank line) only the band shows; on a heading, list or quote
  marker the caret goes to the start of the text. It scrolls only to keep the caret in its
  middle third. A meeting shows Agenda, then Notes, each under its label. Every note opened in
  the note window, any way, switches the main window to its Live page; hubs and people too
  (their live text, not the dashboard; Dashboard ↗ or `:dashboard` still shows that). Typing
  alone never switches it, nor does the note that opens by itself after a trash. Back to it:
  `gn` or `:live`. Links open as on a dashboard, an image click opens the
  image viewer, and the page has no keys of its own. A main window opened after the note
  window asks it what it shows. No note open: "No note open in the note window." with an
  Open Note window button; the note window closed: the last view stays, with "The note window
  is closed"; trashed: "Moved to trash"; empty: "Empty note". Unchanged blocks are not drawn
  again, so math and diagrams don't redraw on each keystroke. A task's notes in the note window
  (tasks.md) are not shown here: their `live` messages carry `task` and go to the task page.
  Closing the note window closes the Live page (Tyson, 2026-11-27): about 2 s after the note
  window goes, the main window shows again the page it showed when Live took over (a dashboard,
  Today, People and so on), in Live's own history step, so Back never lands on a dead Live page.
  Live reached again by Back or Forward still goes back to that page. A reload of the note window
  (F5: a new note within the 2 s) keeps Live up. If the main window has moved off Live by then,
  it stays where it is; if the page under Live has gone (its note trashed), it shows Today. Live
  opened by hand with no note window (`gn`) still shows "The note window is closed" (defaults
  approved by Tyson, 2026-11-27).
- Live shows only the note and its context (Tyson, 2026-11-28; Figma `58:1346`): no key-hint bar,
  and the trimmed top bar above. A context column stands at the window's left, 240 px wide on
  the raised surface: the kind in small caps (MEETING, PROJECT, NOTE…) and the title under
  it; the hub's title ("Customer portal v2"; none without a hub, nor when the note is the hub
  itself: its health dot and word went with feature 086, 2026-12-03); for a meeting its day and time ("Wed 2 Dec · 13:00–14:00") and "With" its attendees.
  Then ON THIS NOTE: the note's H1 to H3 headings (default approved by Tyson, 2026-11-28),
  indented by level, a `#` line in a code fence left out; a meeting lists Agenda and Notes
  first with their headings inside, then "Agreed in This Meeting". The heading the note
  window's cursor is under is marked (selected fill, accent bar, 600 weight) and follows the
  typing; a click on one scrolls Live to it, and the next caret move scrolls back as before. A
  note with no headings (or empty, or trashed) has no ON THIS NOTE list. No hint line at
  its foot (feature 087). Below 1000 px the column folds away and the note takes the width. Leaving Live (any page,
  or the note window closing) brings back the full top bar and the hint bar,
  if it is switched on. Only on Live, not on
  dashboards (Tyson, 2026-11-28).
- Trash: trashing a note (its menu, or `:trash!`) takes the notes under it too; `:trash` on a
  note with notes under it says "E: The note has notes under it: :trash! deletes them too"
  without asking the server (which refuses it as well, but the browser's console would list
  that as a failed load; the server still decides the rest). Trashed notes stay in the
  Trash for a week, then are deleted for good (with their person, meeting, record rows and
  links) when Paradigm starts or stops. The Trash page (`&trash`; the Trash button at the foot
  of the notes panel, or `:trashed`) lists them; Enter or a click restores one with the notes
  trashed with it and opens it: under its old parent, or at the top when that is still
  trashed (a meeting, decision or question waits for its hub). A title taken meanwhile gets
  " (restored)".
  Trashing or restoring a note tells the other window, so a task page on it there redraws
  ("Its note is in the trash"). When the main window shows the bare dashboard of a note
  trashed from the note window, it moves to the dashboard of its parent (or the first
  top-level dashboard) and says '"Title" was moved to the Trash'; it is never left empty and
  never reports "No such note".
  A trash never pulls the main window to the Live page (Tyson, 2026-11-26): trashing from the
  note window, even with a key pressed while it is under way, keeps the main window where it
  is (a task page on the note says "Its note is in the trash"), and so does a note trashed
  elsewhere that the note window was showing. Trashing from the main window (`:trash`, a
  crumb's note menu; on Live, `:trash` trashes the Live note, not the hub under it, whose
  unsaved edits are kept, and the URL leaves `&live` so a reload shows the dashboard) goes to the dashboard of the note's parent (or its hub, else the first
  top-level one), never to a plain note; with no dashboard left it goes Home, and the note
  window empties and takes no typing until a note opens. With no note open in the main window
  (every hub trashed), `:trash` says "E: no note is open". A trashed note restored and opened
  again shows on the Live page as usual.
- An image is deleted from the database once no note (trashed ones included), agenda or task's
  notes (deleted tasks included; feature 094, tasks.md) links to it any more, but only when
  Paradigm starts or stops: while a tab is open, `u` or `p` can bring a
  deleted link back.
- Which images a note draws (Tyson, 2026-12-06; feature 097): a Markdown image is drawn only
  from `http://` or `https://` (the `//` is required) or Paradigm's own `/api/image?id=N`.
  Anything else, `data:` images and any other path on this address included (such as
  `![](/api/events?tab=x)` or `![](http:/api/notes)`), shows its alt text and the browser
  sends no request, so a note can't make the server browse a path or hold a stream open.
  Export with images is unchanged. The server refuses an `/api/` request the app's own
  scripts didn't make (403 `wrong request kind`, from its `Sec-Fetch-Dest`); `/api/image` may
  also be drawn as an image or opened in a tab, as the image viewer's `o` does. A program
  that sends no such header, like the launcher's ping, is unaffected. The image opened in a
  tab shows with no console errors.
- Paradigm stops by itself once no tab is open. Close the last tab and it stops 10 s later,
  when the tab's closing beacon got out (Chrome, Edge). With no beacon (Safari closing a tab,
  a browser that quits or crashes) it stops once no tab has been open for 60 s (Tyson,
  2026-11-25). A tab that comes back first (a reload, Undo Close Tab) keeps it running, and
  after the machine sleeps the wait starts again from the wake. The log says "Last tab closed"
  or "No tab for 60 s"; there is no flag for either wait.
- Ctrl-C in the console stops Paradigm ("Stopping (Ctrl-C)"). Once it is stopping, for any
  reason, a further Ctrl-C is ignored and only logs "Already stopping - please wait", so the
  tidy-up always runs and the log ends "Paradigm stopped"; there is no force-quit on a third
  press (Tyson, 2026-11-25). Ctrl-C during startup, Ctrl-Break and closing the console window
  are unchanged.
