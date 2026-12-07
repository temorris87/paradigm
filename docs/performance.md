# Performance

How Paradigm does with a big data set, against written budgets (spec 096). Two tools measure
it; this page holds how to run them, the budgets, the last run's numbers, and the cause and a
suggested fix for each budget missed. Nothing here changes the app: each fix is its own
backlog item, added when Tyson agrees.

## Running the tools

Both are Python standard library only and touch nothing but the folders they are given or
make. Mac and Linux use `python3`; Windows uses `py`.

```
# A big made-up data set in a new folder (refuses one holding a paradigm.db, and ~/paradigm-notes)
python3 tools/perf_data.py /tmp/paradigm-perf --scale 1.0 --seed 1
py tools\perf_data.py %TEMP%\paradigm-perf --scale 1.0 --seed 1

# Time it: starts its own Paradigm and headless Chrome, prints the table, exit 1 on a miss.
# --json writes the results too: put it in a temporary folder, never in the repo.
python3 tools/perf_run.py --data /tmp/paradigm-perf --runs 5 --json /tmp/paradigm-perf.json
py tools\perf_run.py --data %TEMP%\paradigm-perf --runs 5 --json %TEMP%\paradigm-perf.json

# With no --data, perf_run.py makes a scale-1.0 set in a temporary folder first
python3 tools/perf_run.py

# Only some steps: sweep, start, first_load, dashboards, week, palette, note_window
python3 tools/perf_run.py --data /tmp/paradigm-perf --only dashboards,palette
```

- `perf_data.py DIR [--scale S] [--seed N] [--today YYYY-MM-DD]` writes through Paradigm's
  own repositories (`paradigm/db/*_repo.py`) after the migrations, so the rows are what the app
  itself would store, and 20,000 tasks take seconds. The same seed and day give the same data.
  It also writes `perf-manifest.json` in DIR: the ids `perf_run.py` drives (the biggest
  project, an area, the busiest person, the longest notes) and the word to search for.
- `perf_run.py` never uses `tools/browser_drive.py`'s session or `.pipeline/browser.json`, so a
  browser check can run beside it. It needs Google Chrome. Its temporary folder (Chrome's
  profile, the server's logs, a generated set) is deleted at the end, and the server and Chrome
  are stopped, however it ends. It refuses a `--data` under `~/paradigm-notes` too (any case,
  through links). A run changes the set a little (a save adds a few letters to a
  long note; the first load catches up the link index), so a fresh set gives the cleanest
  numbers.
- Neither runs in CI: the run is slow and its numbers belong to the machine.
  `tests/python/test_perf_data.py` runs the generator at scale 0.01 (the counts, the same seed
  giving the same data, the refusals, the app opening the result).

### How each step is timed
Each step runs `--runs` times; the table shows the median and the worst. A step passes when
its median is within its budget. Browser times are taken inside the page with
`performance.now()`: from the key or click that starts the step (a capture listener stamps it)
to the frame after the page shows the result (a `MutationObserver` and a 10 ms poll watch for
it, then `requestAnimationFrame` and a task). Rows already on a hidden page are marked old
first, so only rows drawn by the step count. "The frame after" waits for any task the page has
queued first, so a step whose page is drawn and then stays busy is timed until the page can
take a key again: that is what a person waits for.

A sample that has not got there after 120 s shows as `>120,000` and misses its budget. A step
whose code fails (a selector gone, Chrome gone) is marked `error` in the table, the other
steps still run, the table still prints, and the exit code is 2 (1: a miss; 0: all passed).
The save step keeps a sample only when `:w`'s own request was the one save since the edit:
the note window also saves by itself a second after the last edit, and a try where that came
first is dropped and made again. The palette step waits for the list to be drawn anew for
each key, not only for the key to reach the box.

| Step | From | To |
|---|---|---|
| Server start | `paradigm.py --no-browser` spawned | the first 200 from `/api/ping` (includes the start's tidy-up and image sweep) |
| First load | navigation start of `/` | Today's Up Next rows drawn |
| Dashboard | Enter in the palette on the hub's or person's name, from Today | its head names it and its cards have rows |
| Week | `g w` from Today; a click on the Timesheet and On Call tabs | the tab's grid drawn anew |
| Palette | each key of "review" typed in the palette, from Today | the frame after the list redraws; the slowest key of the word |
| Open a note | the main window's `open` message on the windows' channel (as Enter on a row sends it) | the note window's editor holds the whole note |
| Save | Enter on `:w` after an edit of a long note | the save answered and the bar says Saved |
| Keystroke to Live | a `k` typed in the note window (insert mode, end of a long note) | the main window's Live block holding the cursor shows it |
| Image sweep | `app.sweep_images` on the set, in-process | done (all images linked: none deleted) |

## The data set (scale 1.0, seed 1)

Made in 27 s on this Mac (Apple Silicon, macOS, Python 3.13); the database is 260 MB,
nearly all of it images.

| What | How many |
|---|---|
| Areas / projects | 12 / 80 (6 projects archived, 7 on hold; each in an area, with a due date on most, a time code each) |
| People | 300, each on 3 to 12 hubs; the busiest is on every hub, at 1,248 meetings, owed or owing 887 tasks, @mentioned in 569 notes |
| Notes | 5,000 plain notes: in projects and areas (nested up to 3 deep), 618 resources (494 in 24 folders), 190 in the Inbox; 8,722 live notes in all with hubs, people, meetings and records |
| Note sizes | most 4 to 60 lines; 2% 200 to 600 lines; 3 of 2,000 lines (about 120 KB each) |
| Wiki links / @mentions | 13,562 / 21,442 |
| Tasks | 20,000: 6,214 subtasks (up to 3 deep), 55% with a due date (60 days back to 90 ahead), 7,016 done, 1,964 delegated with a follow-up day (594 follow-ups logged), 958 owed to a person, 6,345 with notes |
| Images | 2,000 PNGs made with zlib, 4 KB to 510 KB (228 MB): 1,500 on notes, 500 on tasks' notes, each linked from its text |
| Meetings | 2,500 over two years (from 2024-12-16 to this week), 11,236 attendances, an agenda each, minutes on the past ones, 3% cancelled |
| Decisions / questions | 473 / 357 (60% of the questions answered) |
| This week | the meetings of every series, 100 blocks of time over five weeks, a week off and a sick day, 50 on-call cells (25 weeks), 73 topics to raise |

The biggest project (the dashboard step's) holds 2,601 tasks, 534 notes directly under it and
104 meetings; the area (Team) holds 7 projects.

## Budgets

| Step | Budget |
|---|---|
| Server start to first 200 | 3 s |
| First load to Today drawn | 1.5 s |
| A dashboard (project, area, person) | 500 ms |
| The Week (Plan, Timesheet, On call) | 700 ms |
| Palette results | 150 ms |
| Opening a long note in the note window | 400 ms |
| A save (`:w`, round trip) | 200 ms |
| A keystroke to Live | 150 ms |
| The image sweep at start | 2 s |

They are `BUDGETS` in `tools/perf_run.py`.

## This Mac's run

Run on 2026-12-06 (a Sunday: Today had no meetings) with `--runs 5` on a fresh set, on an
Apple Silicon Mac, macOS 26, Python 3.13, headless Chrome. Milliseconds.

| Step | Median | Worst | Budget | Result |
|---|---:|---:|---:|---|
| Server start to first 200 | 58 | 60 | 3,000 | pass |
| First load to Today drawn | 1,044 | 1,087 | 1,500 | pass |
| Dashboard: the biggest project | 528 | 537 | 500 | **miss** |
| Dashboard: an area | 247 | 255 | 500 | pass |
| Dashboard: a busy person | 45,300 | 45,440 | 500 | **miss** |
| Week: Plan (cached draw) | 7 | 113 | 700 | pass |
| Week: Timesheet | 77 | 85 | 700 | pass |
| Week: On call | 16 | 18 | 700 | pass |
| Palette: a key to its results | 17 | 18 | 150 | pass |
| Open a long note (note window) | 265 | 335 | 400 | pass |
| Save `:w` (round trip) | 26 | 32 | 200 | pass |
| A keystroke to Live | 32 | **11,291** | 150 | pass (median) |
| Image sweep at start | 14 | 16 | 2,000 | pass |

`perf_run.py` exited 1 (two misses). The Week's Plan is 113 ms the first time and 7 ms after:
it draws from what it holds, then reloads. The server side is fast: in-process, the start's
work (migrations, templates area, trash purge, image sweep) took 22 ms, and the biggest
answers the page loads at start were `/api/tasks` (8 MB, 68 ms), `/api/notes` (2.6 MB,
46 ms) and `/api/links` (4 MB, 33 ms), measured through the app's own router with cProfile.

Where the first load's second goes (it passes, with a third to spare; CDP profile): about
400 ms in Today's Projects card (`projectRows`, `static/js/today/today-model.js:270`), which
counts each project's open tasks through `openCount` -> `tasksOn` -> `taskEntries`
(`static/js/tasks/tasks-model.js:144`, `:128`, `:115`): every call rebuilds the entries of all
20,000 tasks, once per project. Another 190 ms draws the dashboard that waits hidden under
Today.

## What missed, and why

Each was profiled with the CDP Profiler (sampled every 0.2 ms) around the step; the hot
functions are named with their file and line, self time first.

### 1. A busy person's dashboard: 45 s (budget 500 ms)

Nothing changes on screen for about 22 s (the first of two redraws), and the page then stays
busy another 23 s and takes no key. 98% of it is in resolving wiki links:

- `linksInto` (`static/js/notes/links.js:49`) walks every note in the link index (5,000
  notes, 13,562 link texts) and resolves each text with `resolveLink`
  (`static/js/notes/resolve.js:20`), to find the ones that reach the person. That is needed
  for every link, whoever it points at.
- Most links cross hubs, so `nearest` (`static/js/notes/resolve.js:47`) misses in the
  note's own neighbourhood and falls back to scanning every note in the tree
  (`resolve.js:59`), calling `titleKey` -> `normalTitle` (`static/js/notes/titles.js:7`, `:3`)
  on each: 13,562 x 8,722 = about 118 million title normalisations, 36 s of self time in
  `normalTitle` alone.
- It runs four times per open: `NotesApp.redraw` (`static/js/notes/app.js:734`) calls
  `linksInto` for the LinkTexts fetch (`app.js:744`) and the Backlinks card's
  `personBacklinks` calls it again (`static/js/hubs/hub-sections.js:705`, `:722`), and the
  open redraws twice (`switchTo`, `app.js:687`, then `openLeaving`, `app.js:663`). About
  11 s each.

Suggested fix: resolve each note's links once per change of the tree or the index, not per
draw: a title index (`Map` of `titleKey` to notes, built once per tree) makes the fallback a
lookup, and a reverse index (target note id -> the notes linking to it), kept with the link
index, makes `linksInto` a lookup too. Drop the second redraw on open.

### 2. Live freezes for seconds after a save while a person's dashboard waits under it (worst 11.3 s; budget 150 ms)

The keystroke-to-Live median passes (32 ms), but one of five keys took 11.3 s. The note
window's autosave sends "changed"; the main window then reloads (`refreshTree`,
`static/js/notes/app.js:580`) and redraws everything, including the person's dashboard
hidden under Live, so `personBacklinks` -> `linksInto` (above) runs another 11 s while Live
can draw nothing. Profiled: 22.5 s of a 23.8 s window in that redraw. The same freeze hits
any page shown over a person's dashboard after any change.

Suggested fix: the fix for item 1, and in `NotesApp.redraw` skip drawing the hidden
dashboard while a page (Live, Today, the Week...) covers it: draw it when it is shown again.

### 3. The biggest project's dashboard: 528 ms (budget 500 ms)

Two full redraws of about 240 ms each (`switchTo`, `static/js/notes/app.js:687`, and
`openLeaving`, `app.js:663`). In each:

- The History footer's counts (`historyCounts`, `static/js/history/history-model.js:131`)
  build a row per past meeting (`meetingRows`, `:77`), and each row's `capturedText`
  (`:98`) filters all 20,000 tasks for that meeting and calls `recordsOn` twice, which
  walks the whole tree (`allOfKind`, `static/js/records/records-model.js:51`, via
  `tree.inOrder`, `static/js/notes/tree-model.js:65`): 104 meetings x (20,000 tasks + 2 tree
  walks). 265 ms of the 564 sampled.
- The People card (`projectPeopleRows`, `static/js/hubs/hub-sections.js:936`) calls
  `waitingOn` and `owedTo` (`static/js/tasks/tasks-model.js:154`,
  `static/js/people/one-on-one.js:67`) for each person on the project; each rebuilds
  `taskEntries` for all 20,000 tasks (`tasks-model.js:115`, with `entryOf` `:110` and
  `taskTree` `:90`). 170 ms.

Suggested fix: build the task entries once per draw (or once per tasks change) and hand
them to every card; count a meeting's captured tasks and records from maps grouped by note id
made once per draw; and open with one redraw. The same shared entries take most of the first
load's 400 ms in Today's Projects card.

Built in feature 102 (2026-12-06): the task entries, each kind's records and their groupings
by note, meeting, hub and person are built once per (tree, tasks) or (tree, records), and
History's counts once per project, in `static/js/notes/memo.js`. The single redraw on open is
feature 100's. Not re-timed here yet.

## Suggested backlog items

One per miss, in `backlog.md`'s style, for Tyson to add if he agrees (they are not in the
backlog yet):

```
- [ ] Fast backlinks: resolve wiki links through a title index and a reverse link index kept
  with the link index, so a person's dashboard (and its Backlinks card) no longer resolves
  every link in every note on each draw; open a dashboard with one redraw, not two. Today a
  busy person's dashboard takes 45 s on the big sample set (budget 500 ms; docs/performance.md).
- [ ] No hidden redraws: while a page (Live, Today, the Week...) covers the dashboard, a change
  redraws only the page shown, and the dashboard is drawn when it shows again, so a save in the
  note window never stalls Live (11 s on the big sample set over a person's dashboard;
  docs/performance.md).
- [ ] Shared task entries: build the task entries once per draw and group tasks and records by
  note once, so a big project's dashboard (History counts, People card) and Today's Projects
  card stop rebuilding all tasks per meeting, person and project (528 ms on the big sample
  set, budget 500 ms; docs/performance.md).
```
