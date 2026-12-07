# 096 Performance testing

Status: built (2026-12-06)
Decided with Tyson: 2026-12-06. Run outside the feature pipeline, side by side in the main tree
(Tyson, 2026-12-06): tools under tools/, which no build lane owns.
The generator writes through the repositories, not the HTTP API (Tyson, 2026-12-06). The budgets below are the proposed ones (Tyson, 2026-12-06).

Backlog item (exact): "Performance testing: a generator for big sample data (about 5,000 notes,
20,000 tasks, 2,000 images, 2 years of meetings) in a temporary --data folder. Time startup,
dashboards, Today, the Week, the palette's search, saving and typing on Live against written
budgets. A report in docs/ says what is slow, and each problem is suggested as its own backlog
item."
Lanes: one, tools (built by one agent, then gate and review). Migration: none.

**What it does**
- `tools/perf_data.py DIR [--scale 1.0] [--seed 1]` fills a new data folder with made-up data:
  the same set from the same seed, with Acme/Northwind-style names. It writes through
  Paradigm's own repositories (`paradigm.db.*`, migrations run first), not the HTTP API, so
  20,000 tasks take seconds, not minutes. It refuses a folder that already holds a
  `paradigm.db`, and refuses anywhere under `~/paradigm-notes`.
  - At scale 1.0 it makes: 12 areas, 80 projects, 300 people, 5,000 notes (in hubs and
    folders, with wiki links and @mentions in the bodies), 20,000 tasks (with subtasks,
    due dates, follow-ups and notes), 2,000 PNG images (made with zlib, linked from notes),
    and 2 years of meetings (about 2,500, with attendees, agendas, decisions and questions).
    Plus a week of calendar events, timesheet entries and an on-call rota.
- `tools/perf_run.py [--data DIR] [--browser chrome] [--runs 5] [--json out.json]` starts
  Paradigm on that folder and drives headless Chrome through `tools/cdp.py`. Each step runs
  several times and reports the median and the worst:
  - server start to first 200; the main window's first load to Today drawn; opening a big
    project's, an area's and a busy person's dashboard; the Week (Plan, Timesheet, On call);
    the palette's search for a common word; opening a long note in the note window; a save
    (`:w`, round trip); one keystroke in the note window until Live draws it; the image
    sweep at start.
  - It compares each against `BUDGETS` (in the tool, listed in the report) and exits 1 when
    any budget is missed.
- **Budgets** (default; measured on the Mac):
  - start under 3 s;
  - first load to Today under 1.5 s;
  - a dashboard under 500 ms;
  - the Week under 700 ms;
  - palette results under 150 ms;
  - opening a note under 400 ms;
  - a save under 200 ms;
  - a keystroke to Live under 150 ms;
  - the sweep under 2 s.
- **Report:** `docs/performance.md`: how to run both tools (Mac and `py` on Windows), the
  budgets, the timings of the first run, what missed and why (measured with a CDP profile and
  Python's cProfile), and the suggested fix. Each miss is suggested in chat as a backlog line,
  added only when Tyson agrees. No app code is changed in this item.
- Tests: `tests/python/test_perf_data.py` runs the generator at `--scale 0.01` in a temporary
  folder. It checks the counts, that the same seed makes the same data, the refusals, and that
  the app opens the result. `perf_run.py` is not run in CI (it is slow and its timings depend
  on the machine).

**Acceptance checks**
1. `perf_data.py` at scale 1.0 builds the set in a temporary folder, and Paradigm opens it with
   no error. Today, a project's dashboard and the Week draw.
2. The same seed gives the same data, and it refuses an existing database and
   `~/paradigm-notes`.
3. `perf_run.py` prints a table with each step's median, worst and budget, and pass or miss,
   and exits 1 on a miss.
4. `docs/performance.md` has the budgets, the measured numbers and a cause for each miss.
5. The gate passes: stdlib only, 3.11 syntax, no outside URLs.
