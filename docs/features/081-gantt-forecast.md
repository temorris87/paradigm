# 081 Gantt forecast against target

Status: built (2026-11-29)
Removed by 085 (2026-11-30): the plan was pared down; see docs/features/085-pare-down-plan.md.
Backlog item: "Gantt forecast against target: the plan's head says \"Work ends Tue 22 Dec · Go-live Fri 11 Dec · 7 working days late\" (or \"3 d spare\"). A milestone stays a fixed target and is drawn red when the work ends after it. With no Due set, the project's Due shows the forecast. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: frontend
Migration: none
Figma (Gantt redesign rows, Figma wins): Stories view `82:2682` (its note `82:2982`: "Forecast vs
target · the head says when the work ends against the go-live milestone; the milestone turns red
when work ends after it"), People view `83:2764` (the same head line).

## Scope
Browser only (default, approved by Tyson, 2026-11-29). Everything it needs is already in the
page: the project's Due is `note.due` in the notes tree; its milestones (`day`, `done_day`) and
every step task's `end` and `done` come from `GET /api/plan` (`ctx.plan` / `app.plan`); the
holidays are `plan.holidays`. No route, no column, no Python change.

Other features built beside this one edit the same files: 080 adds its "Ben 16 d, Dev 2 13 d … of
work, one step at a time" text and the Team strip to the Plan page head, and the queued look to
`gantt-view.js` / `gantt.css`. Keep every change here small and local (a new module for the
logic, a new element on the page, one new draw option on the chart) so the merger can keep both.

## What it does
### Words used below
- **A step is open** while its task is not done (`task.done` false). A done step's work is
  finished, so it never counts towards when work ends (default, approved by Tyson, 2026-11-29).
- **Work ends** (the forecast) = the latest `end` among the project's open step tasks on the
  Gantt (`plan.tasksOf(projectId)`, every phase of the project the plan lists — trashed phases
  aren't in it). With no open step (no stories yet, or every step done) there is **no forecast**:
  nothing below is shown (default, approved by Tyson, 2026-11-29). The ends are the server's,
  as `/api/plan` gives them; the browser works nothing out again.
- **A phase's work ends** = the latest `end` among the open step tasks in that phase
  (`plan.tasksIn(phaseId)`), or none.
- **The target** (Tyson, 2026-11-29): the project's **Due** when it is set; else its **last
  milestone** — the milestone with the latest day among the project's milestones and its phases'
  (`milestonesOf(tree, plan, projectId)`), leaving out milestones ticked done (a reached
  milestone is no longer a target; ties: the last in `milestonesOf` order) (default, approved by
  Tyson, 2026-11-29). With neither, there is no target.
- **Working days** are the Gantt's: `plan.workingDaysBetween(a, b)` (`plan-model.js`, the count
  the scheduler and the Scope Creep report use), skipping weekends and the timesheet's holidays
  from `/api/plan`'s `holidays`.
  - **Late** = `plan.workingDaysBetween(target, workEnd)` when that is above 0: how many working
    days after the target the work ends. Fri 11 Dec → Thu 24 Dec is 9 (Mon 14 – Fri 18, Mon 21 –
    Thu 24).
  - **Spare** = `plan.workingDaysBetween(workEnd, target)` otherwise (0 or more): Thu 24 Dec →
    Tue 29 Dec with Fri 25 Dec a holiday is 2.

### The Plan page's head (a project's `&plan`)
A new line under the title row (`82:2682`, `83:2764`), before the Roles strip:
- **Late:** a chip "9 working days late" (danger tone, `chip(text, "danger")`; "1 working day
  late" for one), then "Work ends Thu 24 Dec · Go-live Fri 11 Dec" in strong text.
- **On time:** a chip "3 d spare" ("0 d spare" when work ends on the target day), caution tone
  when the spare is 3 or less, success tone above that (as the last phase's "n d of slack left"
  turns warn at 3) (default, approved by Tyson, 2026-11-29); then the same "Work ends … · …".
- The target part is "Due Fri 11 Dec" when the target is the Due, "<milestone title> <day>"
  ("Go-live Fri 11 Dec") when it is a milestone (default, approved by Tyson, 2026-11-29).
- **No target** (Tyson, 2026-11-29): only "Work ends Thu 24 Dec", no chip.
- **No forecast:** the line is hidden (when 080's text shares the line after the merge, only the
  forecast part goes).
- Days are `dayText(day, { today })`: "Thu 24 Dec", with the year when it isn't this year's.
- The head always compares the **whole plan's** work end with the target, even when the target
  is a phase's milestone (default, approved by Tyson, 2026-11-29).
- Shown on an archived project too (it only reads). An area's chart has no forecast line.
- It is drawn again with the chart, so a story saved, a step ticked done or a Due changed shows
  at once.

### On the chart
- **"Work ends" line** (Figma: the dark vertical line labelled "Work ends"): one line over every
  row at the work end's day, like today's line, in `--text-strong`, its label "Work ends" at the
  top beside it. Hidden under the sticky labels as today's is. None without a forecast.
- **A milestone stays fixed**: nothing here moves it. A milestone **misses its target** when it
  is not done and the work before it ends after its day:
  - a phase's milestone: that phase's work end;
  - a project's own milestone (on the "Milestones" row): the whole plan's work end
    (default, approved by Tyson, 2026-11-29: the plan's wording).
  Its diamond is drawn **filled red** (`--state-danger-solid`, a new `gantt__mark--missed`; the
  existing `--late` red outline for past or keeps-slipping milestones stays as it is), and its
  tooltip (`detail`) gains "work ends 9 working days later" ("1 working day later").
- **The Due diamond** on the Milestones row misses in the same way against the whole plan's work
  end: filled red, detail "due Fri 11 Dec · work ends 9 working days later" (default, approved by
  Tyson, 2026-11-29).
- **The Milestones row's second line** (`row.note`, tone `late`) says the first of its marks
  (the project's own milestones and the Due) that misses, by day, as Figma's Go-live row:
  "Go-live · Fri 11 Dec · work ends 9 working days later" (the Due: "Due · Fri 18 Dec · …"); when
  more than one misses, " · +2 more" is added (default, approved by Tyson, 2026-11-29). With none
  missing, the row has no second line, as today. A phase
  row's second line is unchanged (done / slack); its missed milestone shows by the red diamond and
  its tooltip.
- The diamonds are built by `plan-rows.js`'s `mark`, which an area's chart and its Portfolio
  share: a project's milestone that misses is red there too.

### The project's dashboard: the Due fact
With **no Due set** and a forecast, the facts row's DUE shows "~ Thu 24 Dec (forecast)" (still the
"Change the due date" button). With a Due set it is as today ("Fri 11 Dec · in 15 days"). With
neither a Due nor a forecast: "—" as today. Only the dashboard's facts row changes; the project
cards, Home and an area's Projects keep `dueText` as it is (default, approved by Tyson,
2026-11-29).

## Data
None. No migration. Read from `GET /api/plan` (tasks' `end`, `done`, `phase_id`, `project_id`;
milestones' `day`, `done_day`; `holidays`) and the tree (`note.due`, the milestone notes).

## API contract
No route changes. The browser reads what `GET /api/plan` already sends:

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| GET | /api/plan | — | unchanged; used: `tasks[].{project_id, phase_id, end, done}`, `milestones[].{id, day, done_day}`, `holidays` | as today |

## Files
- Backend lane: none.
- Frontend lane:
  - new `static/js/plan/forecast-model.js` (pure; header comment lists each export):
    - `workEnd(plan, projectId)` / `phaseWorkEnd(plan, phaseId)` — the latest open step's end, or `""`;
    - `targetOf(tree, plan, project)` — `{ kind: "due" | "milestone", day, label, id }` or null;
    - `forecastOf(tree, plan, project)` — `{ end, target, late, spare }` or null (no open step);
    - `forecastChip(forecast)` — `{ text, tone }` or null;
    - `forecastText(forecast, today)` — "Work ends Thu 24 Dec · Go-live Fri 11 Dec";
    - `laterText(n)` — "work ends 9 working days later";
    - `missedBy(plan, day, end)` — working days the work ends after a day, 0 when not after;
    - `dueForecast(plan, project, today)` — "~ Thu 24 Dec (forecast)" or `""`.
  - `static/js/plan/plan-rows.js`: `mark` takes the work end to compare with (a phase's or the
    project's) and sets `missed` and the detail; the Due mark likewise; the Milestones row's note.
  - `static/js/plan/plan-page.js`: a `plan-page__forecast` line between the head and the body
    (`drawForecast`, called from `draw`), and `lines` passed to the chart.
  - `static/js/gantt/gantt-view.js`: a new draw option `lines: [{ at, label }]` (day numbers),
    each drawn like today's line (class `gantt__line`, label `gantt__line-label`, hidden under the
    labels); `mark.missed` adds `gantt__mark--missed`. Header comment updated.
  - `static/css/gantt.css` (`.gantt__line`, `.gantt__line-label`, `.gantt__mark--missed`);
    `static/css/dash-head.css` (`.plan-page__forecast`, where the other `plan-page__` rules are).
    Tokens only.
  - `static/js/hubs/project-facts.js`: `dueFact(project, today, forecastEnd = "")` gives
    "~ Thu 24 Dec (forecast)" when there is no Due and a forecast end; `static/js/hubs/dash-head.js`
    passes `workEnd(ctx.plan, project.id)` (guarded when `ctx.plan` is missing).
  - Tests: new `tests/js/test_plan_forecast.js` (imported in `tests/js/index.html`): work end with
    done steps left out, none with no open steps, target Due vs last open milestone vs none, late
    and spare counts over a weekend and a holiday, chip texts and tones (1 day, 0 spare, 3 and 4
    spare), phase vs project milestone missing; `tests/js/test_plans.js` (rows: `missed`, detail,
    the Milestones row note and "+n more", the Due diamond); `tests/js/test_gantt_view.js` (a
    `lines` entry drawn with its label; `gantt__mark--missed`; the Plan page's forecast line: late,
    spare, no target, hidden with no forecast); `tests/js/test_history.js` (`dueFact` with a
    forecast and no Due, and with a Due the forecast is ignored).

## Acceptance checks
Sample data: project "Self-service returns" with phase Build (30 Nov – 11 Dec), stories whose last
open step ends Thu 24 Dec, a milestone "Go-live" on Fri 11 Dec in Build, and Fri 25 Dec a holiday
in the timesheet.
1. With no Due set, the Plan page's head line shows a red chip "9 working days late" and "Work
   ends Thu 24 Dec · Go-live Fri 11 Dec".
2. The chart has a "Work ends" line at Thu 24 Dec, over every row.
3. The Go-live diamond is filled red; its tooltip ends "work ends 9 working days later".
4. Set the project's Due to Tue 29 Dec: the head says "2 d spare" (caution tone) and "Work ends
   Thu 24 Dec · Due Tue 29 Dec" (Fri 25 Dec, the holiday, isn't counted). The Go-live diamond
   stays red (its phase's work still ends after it).
5. Set the Due to Fri 18 Dec: "4 working days late"; the Due diamond on the Milestones row is
   filled red and the row's second line reads "Due · Fri 18 Dec · work ends 4 working days
   later". Add a project milestone "Pilot" on Mon 14 Dec (the project's own, not in a phase): it
   is filled red too and the line becomes "Pilot · Mon 14 Dec · work ends 8 working days later ·
   +1 more".
6. Clear the Due, tick Go-live done and add no other milestone: the head shows only "Work ends
   Thu 24 Dec", no chip.
7. Tick every step done: the head line and the "Work ends" line are gone.
8. On the project's dashboard, with no Due and open steps, DUE reads "~ Thu 24 Dec (forecast)";
   clicking it still opens Change the due date. With a Due set it reads as before.
9. Story rows, today's line, drags and every key behave as before; the JS tests and the gate pass.

## Not in this feature
- A Go-live row of its own per milestone (Figma's rows): milestones stay marks on their phase's
  row or the Milestones row (the views item).
- Moving or suggesting a new date for a milestone or the Due; any server-side forecast.
- The forecast on project cards, Home, an area's Projects list or its Portfolio's words (only
  the shared red diamond reaches the area chart).
- Sprints, the queue and capacity (080 and the phases/sprints item); "+9 d over" on a phase row.

## As built
- Built as planned, frontend only; no route, column or migration. `GET /api/plan` unchanged.
- The Due diamond's tooltip uses `dayText` (with the weekday), as the head does: "due Fri 18 Dec ·
  work ends 4 working days later" (browser fix round 1; it first used `shortDay`, without the
  weekday).
- `forecast-model.js` has `dueForecast(plan, project, today)` as planned, but the dashboard's
  facts row doesn't call it: `dash-head.js` passes `workEnd(ctx.plan, project.id)` (or `""`
  without a plan) to `dueFact(project, today, forecastEnd)`, which writes
  "~ Thu 24 Dec (forecast)" itself.
- `GanttView.draw`'s `lines` leaves out an entry whose day is outside the chart's days. A line
  under the sticky labels gets `gantt__line--under-labels` (hidden), as today's line does.
- The Milestones row's second line names the earliest missing mark by day (the Due included).
- Seen in the browser check, outside this feature and left as they are: a forecast change made
  outside the page (an API call reopening a step) shows on an open Plan page only after a reload
  or refocus; a small dot of the story elbow-link line shows in the sticky label column when the
  chart scrolls sideways; after Change the due date closes on the dashboard the focus goes to
  the hub list, not back to DUE (the head's dialogs already do this on purpose, hubs.md).
