# Week, calendar, on call and timesheet

How the app behaves. Kept up to date by each feature that changes it.

- Week (Tyson, 2026-11-22; the calendar and the timesheet became one page): `&week` in the main
  window (`:calendar`, `gw`; `:time` opens its Timesheet; old `&calendar` / `&time` URLs still
  land there). Its bar: the week (‹ This week ›, `[` `]` `t`), Plan | Timesheet | On call |
  Worked On (feature 107), and
  the week's totals (focus planned, meetings, free). ‹ This week › come first, at the bar's left
  edge, then the range ("23–29 Nov 2026") in a fixed width that fits the longest one ("28 Dec
  2026 – 3 Jan 2027"), left-aligned: the buttons and the tabs stay put as the week changes, so
  `›` can be clicked again and again without moving the mouse; the same on every tab, and when a
  narrow window wraps the bar the three stay together at its start (Tyson, 2026-11-27). Plan: Monday to Sunday (Saturday and Sunday
  only when something is on them, or with Show Weekend); each day's head has its free hours
  (under the date when the column is narrow, never into the next day's head: 2026-11-28)
  and a capacity bar (meetings, then focus blocks, as parts of the working day, lunch out);
  the "due" strip holds tasks due that day ("not placed" when no block comes before it)
  and untimed meetings (its ◆ milestone chips went with the plan: feature 086, 2026-12-03). Meetings (an end time, else 30 min; cancelled struck
  through) and task blocks. The tray ("To Plan · N", counting every row) holds every open,
  top-level task of mine in a live hub that isn't on hold, and on notes outside any hub, each
  once, in the first group that takes it (Tyson, 2026-11-26; it replaced Next actions):
  Late Tasks (oldest first, "was due Fri 20 Nov"), Follow Up (delegated, follow-up on or
  before Sunday), Due This Week (today to the Sunday shown, "due
  Wed" or "due today"; due before the Monday shown, as when next week is shown: "due Fri 27
  Nov"), Later (soonest first, "due Tue 8 Dec"), No Due Date (by hub title, then the hub's
  own order): every task list's names and order, each subheading with its count (Tyson,
  2026-11-28; feature 057: it renamed Overdue, Follow-ups and Due later, and moved Follow Up
  up from last). Each row has where it is,
  when due, how much is placed from today on ("1.5 h placed", "placed Mon", "not placed": a
  block on a past day doesn't count) and its estimate ("est?"; set in Edit…: "1.5 h",
  "45 min"). Done, delegated-without-follow-up, archived, on-hold, trashed tasks and subtasks
  stay out. The filter by project or area offers every hub with a row, follow-ups included
  (an area once one of its projects is; never on hold), "Title (Project/Area)" by title,
  after "All projects and areas", and last "Other Notes" (only tasks on notes outside any
  hub); an area includes its projects. The choice is remembered (`localStorage`
  `paradigm.week.trayHub`: reloads, week changes, the other window) and falls back to All once
  that hub has nothing in the tray; the search box isn't remembered and narrows inside the
  filter. Both show on To Plan only (fixed 2026-11-28: they also showed on To File). Empty: "No open task matches" with a filter or search, else "Nothing to plan: every
  task is done or delegated." Task tabs (features 065, 074, tasks.md: icons with counts,
  no All) sit over the tasks, under the filters, and wrap onto two lines; `<` `>` on the Plan tab change them wherever the
  focus is, and a chosen group with no task shows "Nothing here". Drag one onto the week for a 30-minute block; `s` on a tray
  row drops its estimate into the first free slot before its due day (no due date: within
  the next two weeks). `gw` (or opening Plan) puts the focus on the calendar, so `[` `]` `t`
  and `s` work at once. Drag a block to move it, its bottom edge to resize (15-minute
  steps); dropping or resizing a block, or Escape mid-drag (which puts it back), never opens
  New Meeting (Tyson, 2026-11-26). A press that moves less than 4 px is a click; click (or right-click) for its menu: open, Open Task (a task's own page, tasks.md),
  done, Edit Time…, remove or cancel. Escape on the menu puts the focus back on the block,
  even when the week was redrawn under it (an import, another window's change, a resize). A choice with no dialog (open, done, Not Cancelled, Join ↗, Don't Import) leaves
  the focus on the block; Remove from Calendar leaves it on the calendar. A redraw keeps the
  focus on a focused block (on the calendar if the block is gone) and leaves focus elsewhere
  alone. An
  empty slot makes a meeting there (or logs time off or sick time: below). A block that has
  passed is time worked. Plan has no footer and the tray no standing hint (Tyson,
  2026-11-28; feature 066, as in Figma): the calendar reaches the bottom of the card, the Timesheet tab at the top is the way to the
  hours by code (the "Time so far" row, "Projected week…" and Timesheet ↗ are gone), and the
  tray's "Drag onto the week, or `s`…" line is gone (its list reads "Tasks to plan", a row's
  grip "Open Its Note"); dragging, `s` and the hint bar's `s schedule` stay. Its keys live in
  `js/calendar/calendar-keys.js`: `[` `]` the week (`h` `l` no longer do, settled 2026-11-28; `h` does nothing, as on Timesheet
  and On call: no sidebar since feature 054), `t` this week, `w` the
  weekend, `g t` the tray (its focused row, else the first; on To File it shows To Plan
  first), `g c` the calendar (the chosen block, else the first), `j` `k` the next or previous
  tray row or block (by day, then time), `s` schedule, Enter the block's menu (on a button,
  the button's own), `i` import, `x` / Delete take a task block off, `u` undo the
  day off just dropped from the tray (feature 063; since feature 073 also a day off's block
  just moved or removed), Esc choose none. The hint
  bar, as in Figma: `[ ]` week, `g t` tray, `g c` calendar, `j k` move, `s` schedule, `Enter`
  block menu, `? all keys`. On the Plan tab `g t` is the tray's, not Today: the tab's table
  is read before the window's, wherever the focus is on the Week page (its bar, tabs, arrows,
  or nowhere in particular), and the `?` list leaves the window's `g t` out there. The keys
  reach the calendar from anywhere on the Week page; on the top bar, on the other Week tabs
  and everywhere else `g t` is still Today (Figma wins, Tyson, 2026-11-27).
- Days off on Plan (Tyson, 2026-11-26): a holiday, time off or a sick day gets a chip first in
  its "due" cell: the holiday's name ("Thanksgiving"), "Time Off" or "Sick" (capitalised so
  since feature 063); a part day adds its hours ("Time Off · 4 h"), and the chip's title shows
  the note. Time off and sick chips are drawn in their kinds' colours (warning, caution); a
  holiday's is a label. A whole day off (its hours
  cover the working day) is shaded (head, due cell and column), its head says "Off" in place of
  "N h free", and it has no capacity bar; meetings and blocks on it still show, and dragging
  onto it still works, but `s` skips it and the week's free total leaves it out. A part day
  off without times (from Settings or the New… dialog) is hours off the day, not a time
  range: its free hours, capacity bar and room for `s` shrink by them; one dropped on a time is
  a time block (below, feature 073). The days come from `/api/time/week`'s `pto` for the week shown, so a past
  week shows its own holidays; beyond it (where `s` may look), the upcoming holidays and the
  time off in Settings (`&settings`). Today's `s` and free gaps don't count time off yet.
- Sick and Time Off as time blocks (feature 073, Tyson, 2026-11-29; Figma Week `96:3411`, note
  `97:3431`):
  - A Days Off chip dropped on a time in a day column makes a time block from the drop (snapped
    to 15 minutes) to the working day's end, drawn in the hours grid like a meeting, with no
    chip in the all-day cell. It looks like the chip it came from: Time Off on the warning tint,
    Sick on the caution tint, a dashed border all round (thicker on the left). It reads "Sick"
    over "14:00–17:00 · 3 h" (under an hour "45 min"), the note after a further " · ". The
    status line says "Sick logged Mon 23 Nov" with Undo, as for a whole day.
  - Dropped on a day's head or all-day cell it is still a whole day, a chip (Tyson, 2026-11-29).
  - A block is dragged to another time or day (its length kept) and its foot dragged to change
    its end, in 15-minute steps, as meeting and task blocks are. The status line says "Sick
    moved to Tue 24 Nov 10:00–13:00" with Undo ("Put it back", `u`), which moves it back.
  - Refused, as a drop: a weekend or a holiday ("That's not a working day"), a time at or after
    the day's end ("That's after the working day"), and a day already off as a whole ("That's
    already a whole day off"). The other way round, a whole day off (Settings or a chip's
    Edit…) over a day with a block is refused with "Mon Nov 23 has a time block: move or remove
    it first".
  - A click or Enter on a block opens its menu: Edit… and Remove. Edit… opens "Edit on Mon 23
    Nov" with Time Off · Sick, Date, Starts, Ends and Note; Save changes the entry in place (it
    keeps its id, so the focus stays on the block). Both or neither of Starts and Ends ("Give
    both Starts and Ends"), Ends after Starts. Remove says "Time Off removed" with Undo ("Bring
    it back", `u`), which logs it again with its times and note.
  - A block is busy time, as a meeting is: the head's free hours and capacity bar (its working
    minutes, lunch out, come off the day), `s` (`firstFreeSlot`) and free gaps never use it.
    `j` `k` stop on it as on other blocks. A day can hold several blocks, and one untimed day
    off beside them.
  - The Timesheet gives a block its working hours (lunch out) under its code; a day's entries
    take their hours in turn, so the day never passes the working day.
  - A block is one day only. The Settings card still adds days and part days without times,
    which stay all-day chips; the New… dialog's Time Off and Sick also log by Hours a day.
  - API: `/api/time/off/add` and the new `/api/time/off/update` take `start` and `end`
    ("HH:MM"; with them `last` must be `first` and the hours are worked out on the server);
    `/api/time/off/move` `{id, day, start, end}` moves a block (409 for an untimed or
    several-day entry); all three answer with the settings plus the entry as `off`. The
    settings' `time_off` rows and the week's `pto` rows carry `start` and `end` (`""` untimed),
    and `pto` may list several entries a day (the untimed one, then the blocks by start).
    Stored in `time_off.start_min`/`end_min` (migration 038); a block is never a whole day off.
- Time Off and Sick Time from the Week (feature 063, Tyson, 2026-11-28; Figma Week `74:2225`,
  dialog `74:2687`): two of the calendar's ways log them too, clicking an empty slot and
  dragging from the tray; the Settings card "Time Off and Sick Time" stays as the full list
  (Tyson, 2026-11-28).
  - Clicking an empty slot, or now an all-day cell, opens "New on Fri 27 Nov" with a choice at
    its top, Meeting · Time Off · Sick; Meeting is chosen first and makes a meeting as before
    (from the all-day row with Starts empty: a meeting with no time). Time Off and Sick swap the
    fields to From, To (both the day), "Hours a day (empty: the whole day)" (0.25–24) and
    "Note (optional)", and the button to Save. From the all-day row Hours is empty (a whole
    day); from a time slot it is the working hours from there to the day's end (lunch out, to
    the quarter hour). Tab stops on each of the three choices; Esc cancels.
  - The tray's To Plan tab ends with Days Off: a Time Off and a Sick chip (their kinds'
    colours, dashed, a grip), dragged as a task is. On a day's head or all-day cell (lit as the
    target) it logs a whole day; on a time (a ghost to the day's end) a time block from there to
    the day's end (since feature 073, above; before it, that day's hours with no time). The
    status line says "Time Off logged Fri 27 Nov" (or "Sick logged…") with an Undo button (`u`; no cap in it since feature 071);
    `u` on the Plan tab removes it ("Time Off on Fri 27 Nov undone"). A weekend or a holiday
    refuses it with "That's not a working day", a time after the working day with "That's
    after the working day".
  - A time off or sick day's chip (first in its all-day cell, "Time Off" or "Sick · 4 h") is a
    button: a click opens Edit… and Remove. Edit… opens "Edit on Mon 23 Nov" with Time Off ·
    Sick and the same fields filled in; Save adds the new entry, then removes the old one.
    Remove says "Time Off removed". Both act on the whole entry, every day it spans. The
    day's free hours and capacity bar follow, as for time off from Settings.
  - `/api/time/week`'s `pto` entries carry `id` (the time_off row's; null for a holiday),
    `first` and `last` (the whole entry's days).
- The day heads, the all-day row and the hour grid keep the same columns whatever scroll bar
  the system draws (Windows' classic one, the Mac's overlay, a wide one under high contrast or
  scaling): above the hour grid's scroll bar the heads leave an empty strip in their own
  background, kept even when the day fits without scrolling; on the Mac it has no width
  (Tyson, 2026-11-26). When Edit Time… or Cancel the Meeting closes (Esc, Cancel or Save), the
  focus goes back to the block, and stays on it when the week redraws after (on the calendar
  if the block is gone); so does Not Cancelled, which has no dialog. Cancel the Meeting opens
  on "Keep the Meeting" (its safe button, not "Cancel"), so Enter straight away keeps it
  (Tyson, 2026-11-26).
- Outlook import (worknotes' rules; file-only, Tyson, 2026-11-27): each morning, Outlook File ›
  Save Calendar, Next 7 days, Full details, then import that file: the bar's Import
  button, `i`, the Import panel's Import a File…, or a drop of `.ics` files anywhere on the
  Plan tab. The picker takes `.ics`, several at once; each file is its own
  `POST /api/calendar/upload`. The status line says "Imported n meetings from week.ics" (or
  "from 2 files"); a file that won't parse says `E: not a calendar file: notes.ics` (a 400),
  in the error colour, also after the part that went in. There is no `<data>/import/` folder
  any more: nothing is read at start or on window focus, Paradigm doesn't make the folder,
  and files left in an old one stay there, never deleted; `POST /api/calendar/import` is gone
  (404). An event is its uid + day:
  known ones follow Outlook (time, end, place, Join link; a moved day; cancelled, declined or
  gone from an export that covers it: cancelled; back on), new ones of a series with meetings
  go into that hub, the rest wait in the tray's To File tab (hub guessed from the newest
  meeting of that name; File, File All, Don't Import; each tells Today, whose "to file" rows
  follow without a reload; the focus goes to the same button on the next row left, else the
  one before, else the list, and File All skips the rows filed with it, 2026-11-28) and show
  muted on the week. Skipped:
  all-day, free, tentative, out of office, working elsewhere. Attendees are matched by email,
  then name, else made as people (rooms, groups and you left out; none past 20). A trashed
  imported meeting is never made again. Today shows the same Import panel until today's import
  (2026-11-27; feature 030, which replaced its "Week (g w) to import" chip).
- Import panel (Figma "Week · not imported", Tyson, 2026-11-27): on the Plan tab, while the
  week shown holds today and nothing was imported today, the grid greys out (its blocks wash
  with the page; no clicks or drags) under a raised panel centred over it: "Today's calendar
  isn't imported", "In Outlook: File › Save Calendar › Next 7 days, Full details. Then import
  that file.", a dashed drop zone ("Drop the .ics here" / "or press i to pick it"), Import a
  File… and Plan Without It (no caps in either since feature 071), and "Last imported: Wed 25 Nov 08:12 · the tray still works"
  ("Never imported yet · the tray still works"; only the Week's panel names the tray, Today's
  leaves it out, 2026-11-28). Past and future weeks never grey (`]` hides
  it, `[` brings it back). The tray stays live; `g c` goes to the panel's Import a File…, and
  `j` `k` do nothing in the grid while it shows. Once a file goes in, the panel goes, the grid
  redraws and the focus stays on the page; a failed file leaves it up. Plan Without It hides it
  for the rest of today in this browser (`localStorage` `paradigm.planWithout`, the day), so
  tomorrow it is back; Today's Not Today sets the same day, so either hides both (Tyson,
  2026-11-27); meanwhile the bar keeps a quiet "Not imported today · i" on the right.
  Esc does what Plan Without It does (Tyson, 2026-11-28; feature 056), and until feature 071
  (2026-11-29) the button showed it as "Plan without it `Esc`"; now it reads "Plan Without It". The panel takes the focus when it comes up on the page on screen, so
  Esc reaches it; Esc from the tray beside it closes it too. Esc from a text box in the panel
  (none yet) stays the text box's, and the page behind never takes the same Esc.
  `/api/calendar/status` gives `imported_today`, `last_day` and `last_at` (null when never).
- Imported agenda (Tyson, 2026-11-26): the invite's text, without Teams' joining text. A section
  between underscore rules is Teams' block when one of its lines is wholly a Teams phrase
  ("Microsoft Teams meeting", "Microsoft Teams Need help?", "Join the meeting now", "Join on your
  computer, mobile app or room device", "Click here to join the meeting", "Download Teams | Join
  on the web", "Learn More | Meeting options") or holds a Teams join link (`/l/meetup-join/`,
  `/meet/`); it goes with its dial-in half (the section after Outlook's shorter inner rule), to
  the end when no rule closes it. A rule as long as the opening one closes it, and the text after
  stays. Elsewhere only the boilerplate lines go (Meeting ID, Passcode, Dial in by phone, `,,digits#`
  numbers, Find a local number, Phone conference ID, Tenant key, Video ID, More info, For
  organizers, Reset dial-in PIN …), in any case, with or without Outlook's `<link>`. Sections
  between rules with no Teams text, lines that only mention Teams ("Microsoft Teams rollout plan")
  and Teams channel or file links are kept; the rules themselves go. Also dropped: `** CAUTION`
  banners and "You don't often get email from … Learn why this is important". `<url>` becomes
  `url`, `* ` bullets `- `. The Join button still comes from the uncleaned invite. Only new
  imports and events waiting in To File get it; meetings already made keep their agenda, and
  only Teams is cleaned, not Zoom, Webex or Meet (Tyson, 2026-11-26).
- On call (Tyson, 2026-11-23): the Week page's third tab (`:oncall`, the palette's Pages; URL
  `&week=oncall`). Copy the Excel sheet (Role, then one column per week, a date in each header)
  and Ctrl-V on the tab, or Paste Sheet… (`p`): a dialog shows the sheet and a preview ("3 roles ×
  6 weeks … replaces 2 weeks already in · 1 name not in People: …"), then Save Rota. Each column
  is the week (Mon–Sun) holding its date (11/23, 11/23/26, 2026-11-23, 23-Nov, Nov 23, "Week of
  …"; numbers month/day; no year: the nearest); a paste replaces the weeks it holds, all roles,
  and keeps the rest; Clear Rota… empties it. Names are kept as pasted and matched in the page
  ("First Last", "Last, First", a first name only one live person has; a cell split on / & , ;
  and), so a person added later gets linked; an unknown name stays text, never made a person.
  The grid: roles × weeks, the week shown lit, `[` `]` `t` move the week. The Week bar names who is on call the week shown (two roles, then +N),
  on every tab; Today has "On Call This Week" under Projects (over it until feature 079) (rows in its listbox: Enter opens
  the person, or the rota for an unknown name); a person's head has "On Call This Week
  (Role)" / "On call from Mon 7 Dec (Role)". Firefox sends a paste outside a text box to the
  body, so the tab listens on the document while it shows.
- The On call window (Tyson, 2026-11-28): the tab is centred on the page and shows 8 weeks,
  from the week before the week shown (so the shown week is the second column; a rota with
  fewer weeks shows what it has). Over the table, centred, a pager: ‹ Earlier · "16 Nov – 10 Jan"
  (the window's first Monday to its last Sunday; with years when it starts in another year) ·
  Later ›. Each moves the Week page's week by one, as `[` `]` do, so the Plan tab moves too;
  `t` goes back to this week. Earlier is disabled once the rota's first week is in the window,
  Later once its last is. A window holding none of the rota's weeks says "No weeks of the rota
  here: page with ‹ Earlier or Later ›, or paste the next sheet." The "Earlier (n)" fold and its
  `e` key are gone. Paste Sheet…, Clear Rota… and the paste hint below are centred with it; this
  week keeps its "This Week" mark.
- Changing an on-call name (a replacement, Tyson, 2026-11-27): every rota cell takes the focus
  (Tab) and holds a ✎ Change… button, shown on hover and focus ("Change {role}, week of {day}").
  Enter on the cell, or ✎, opens a dialog under the cell: "{Role} · week of 30 Nov", "On the
  sheet: {name}" (or "no one"), a name box suggesting People (any text allowed), "Only this week
  and role change. Empty puts the sheet's name back.", Save and Cancel (Enter and Esc; no caps in the
  buttons since feature 071). A changed
  cell shows the new name with a "changed" chip, its tooltip "was {sheet's name}" ("was no
  one" for a cell the sheet left empty), on the person link in it too (a click still opens the
  person; an unchanged name's link says "Open {name}", 2026-11-28); changing it again keeps the sheet's name. The Week
  bar, Today and a person's head use the new name. Saving an empty name or the sheet's own puts
  the sheet's back, without the chip. A paste over a week holding a change says so in its
  preview, on a line of its own: "Replaces 1 changed name: Primary 30 Nov (Farid Haddad → Hugo
  Martin)" (the name shown → the sheet's); a sheet that now holds the stand-in's name is not
  counted. Save Rota writes the sheet's names (no chip), Cancel pastes nothing; a paste that
  leaves that week out keeps the change; Clear Rota… takes changes too. After a save, or `]`
  `[` `t` on a cell, the focus stays on that cell. A change made in another main window shows
  in an open On call tab without a reload (it redraws on the "changed" message).
- Worked On (feature 107, Tyson, 2026-12-07; Figma Week Worked On `114:3493`): the Week's
  fourth tab, to answer "what did I do on Tuesday?". URL `&week=worked`, `:worked` (`:work`
  and up), the palette's page "Worked On"; the week bar (`[` `]` `t`) works as on the other tabs.
  - One column per day of the week shown: Mon–Fri always, Sat and Sun only when they have rows.
    The head reads "Mon 7 Dec", with a "Today" tag (the info tone) on today. A day with nothing
    says "Nothing recorded.", also in a week with nothing at all. The columns share the width and
    each scrolls inside itself; the page never scrolls.
  - Rows sit under their hub's title (projects, then areas, resources, Inbox; people and meetings
    under their own hub, else "People" / "Meetings"), sorted by title within the group, numbers
    as numbers ("Ops log 2" before "Ops log 10"). Each row is a chip, then the title: **Done**
    (a task done that day; solid success, so it never looks like Notes), **Notes** (a task whose
    title or notes you edited), **Edited** (a note's body or a meeting's agenda), **Met** (a
    meeting that day, not cancelled), **Decided** (a decision of that day), **Answered** (a
    question answered that day). Each thing shows once a day: a task edited and done is Done, a
    meeting with minutes written is Met, an answered question is Answered, not Edited.
  - Trashed notes, removed tasks and tasks on trashed notes are left out; archived ones are
    muted, "(archived)" in the title. Trash a note and its rows go; restore it and they come
    back.
  - Keys (`js/week/worked-keys.js`): `j` `k` the row within the day, `h` `l` the day before or
    after with rows (the nearest row), Enter (or a click) opens: a task's page, a note in the note
    window, a meeting or a record as Plan opens them; `[` `]` `t` the week, `?` all keys. The
    rows are listbox options (a listbox per day, named by its head), so `f` reaches them.
  - It fetches `/api/worked` again when the other window saves, and the new rows show without a
    reload; the cursor row, each column's scroll and the focus stay where they were (feature
    107's fix rounds: a redraw no longer jumps a long column to the top).
  - Edits are kept as days only (no times, counts or text history), from the day this shipped
    on: no backfill from older edits (Tyson, 2026-12-07). The days come from the table
    `worked_days` (migration 043), written by the save of a note's body, a meeting's agenda, an
    answer's text, or a task's title or notes; a rename, move, status, due date, archive or trash
    writes none. Purging from the Trash takes them. `GET /api/worked?from=D&to=D` (at most 62
    days apart, else 400) gives `{"days":[{"day","notes":[ids],"tasks":[ids]}]}`, days with
    something only, live ids only; Done, Met, Decided and Answered come from the tasks, meetings
    and records the page already holds.
- Timesheet (the Week page's Timesheet, `:time`): a code per row x Mon-Fri, each
  day exactly the working day (8.00 h) in quarter hours: holidays, time off and sick time first,
  then meetings and task blocks inside the working hours (not lunch), overlaps shared evenly,
  largest-remainder rounding, the rest to the Default code (its total orange past 30% of the
  week). Days after today are projected (italic). Beside it (1600 px wide or more, the panel
  at most 20rem) or under it at full width with its blocks in a row that wraps (below 1600 px):
  Check before you submit, This week off, Not counted, how it counts; under the grid, what made
  the chosen code (click a row). The whole grid (Code, Mon-Fri, Total) fits with no sideways
  scroll at 1280 px and wider: number cells about 4.5rem with tabular figures, codes never
  wrap, a very long one cut with "…" and its full code as its title (2026-11-27). Clicking a
  tab or a row leaves the focus on the Timesheet, where `[` `]` `t` are heard. The column
  heads read just Mon, Tue, Wed, Thu, Fri (the Week head has the dates), the full date ("Mon 23
  Nov") on hover and for screen readers; each code stands alone, with no project name beside it.
  There is no copy of the grid: no Copy for timesheet button and no `c`, since the time entry
  system can't take it in (Tyson, 2026-11-28). Its settings (the
  codes, the working day and lunch, holiday rules (US federal ones seeded; observed Sat->Fri,
  Sun->Mon), time off and sick days) moved from the Week's Settings tab to the Settings page
  (the gear, `g ,`, `:settings`; Tyson, 2026-11-27; see `navigation.md`). Its keys live in `js/timesheet/time-keys.js`.
