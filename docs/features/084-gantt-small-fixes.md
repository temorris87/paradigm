# 084 Gantt small fixes

Status: built (2026-11-29)
Backlog item: "Gantt small fixes found in the roleplay: Add Story with no phase yet opens Add Phase instead of showing an error. A new phase starts on the next working day, not on today when today is a Sunday. Who doesn't say New role \"Ben\" while what's typed still begins a known name."
Decided with Tyson: 2026-11-29
Lanes: frontend
Migration: none

## Scope
Three small fixes in the browser, no route or data change. Other features built beside this one
edit the same files: 083 (`story-dialog.js`: the whole form, Delete), 080 (`story-dialog.js`:
the Who capacity hint; `plan-tasks-model.js`: the team), 081/082/083 (`plan-page.js`). Keep each
change small and local: the no-phase branch at the top of `storyDialog`, one new function in
`plan-tasks-model.js` beside `whoLine`, two new day helpers in `plan-model.js`.

## What it does
### 1. Add Story with no phase opens Add Phase
- On a project's Gantt with no phase yet, Add Story (the head button, `a`) no longer says
  "E: add a phase first: a task on the chart belongs to one". It opens the **New Phase** dialog
  instead (`newPhaseDialog`, its usual fields and defaults), with the words "A story belongs to a
  phase: add the first one, and Add Story opens in it." in place of its usual text (default,
  approved by Tyson, 2026-11-29).
- **After the phase is added, Add Story opens in it** at once (the new phase chosen), so one `a`
  takes him through both (default, approved by Tyson, 2026-11-29). Cancel (or Esc) on New Phase
  ends there: no Add Story, nothing made, the focus back on the chart.
- An archived project is unchanged (Add Story isn't offered there).
- `newPhaseDialog` returns the new phase's note from its `run` (so the `formDialog` promise
  resolves to it; `null` on Cancel) and takes an optional `{ text }`. Its other callers (the
  head's Add Phase, `p`, the dashboard's + Phase) ignore the result.

### 2. A new phase starts on a working day
- **New Phase's Starts:** the first working day after the **latest end** among the project's
  phases (not the last by start, so an overlapping earlier phase that ends later counts); with
  no phase, the first working day **on or after today** — today itself when it is a working day,
  the Monday when today is a Saturday or Sunday (the backlog's "not on today when today is a
  Sunday"; default, approved by Tyson, 2026-11-29).
- Working days skip weekends and the timesheet's holidays from `/api/plan` (`app.plan.holidays`),
  the Gantt's own working days (`plan-model.js`).
- **Ends:** 10 working days long, so it never ends on a weekend: Starts plus 9 working days
  (a Monday start ends the Friday of the next week; a holiday in between pushes it a day). It was
  Starts + 13 calendar days (`PHASE_DAYS = 14`), which ended on a Sunday (default, approved by
  Tyson, 2026-11-29). `PHASE_DAYS` becomes `PHASE_WORKING_DAYS = 10`.
- **Make It a Phase** (a plain note made a phase, `makePhaseDialog`, the second 14-day default):
  the same — Starts the first working day on or after today, Ends 10 working days later
  (default, approved by Tyson, 2026-11-29).
- A phase that ended in the past still gives the day after its end (the plan isn't moved to
  today); the dates stay editable in the dialog as now.
- New helpers in `static/js/plan/plan-model.js` (pure, listed in its header comment):
  `firstWorkingDay(day, holidays)` — the day itself when it is a working day, else the next one;
  `addWorkingDays(day, n, holidays)` — the day n working days after a working day. The private
  `isWorkingDay` / `firstWorkingDay` on day numbers stay as they are (rename the private one if
  the names clash).

### 3. Who doesn't say New role while a known name is being typed
- The live line under Add Story / Edit Story's step rows and Edit Task's Who box (spec 061/076)
  is worked out by a new `whoHint(text, choices)` in `plan-tasks-model.js`, which both dialogs
  call instead of `whoLine(resolveWho(…))`:
  - empty, "You", or an exact name (a person or role, as `resolveWho` finds it): no line (as now);
  - **the typed text is the start of one or more known names** (case-insensitive, leading and
    trailing spaces ignored; the names are every choice — You, the project's people, its roles,
    and everyone else a typed name already finds): the matches, never New role.
    - one: "Ben Ortiz?"
    - several: "Matches: Dev 1, Dev 2, Dev 3" — at most 3 names, in the choices' order (You, the
      project's people, its roles, everyone else), then " +2 more" (default, approved by Tyson,
      2026-11-29); a name shared by a person and a role is listed once.
  - **nothing starts with it**: 'New role "Bex"', as now.
- Matching is on the start of the whole name, not of a later word: "Ort" isn't a match for "Ben
  Ortiz" (the backlog's "begins a known name").
- **Save is unchanged** (default, approved by Tyson, 2026-11-29): what is typed is resolved by
  `resolveWho` as today, so saving "Ben" still makes a role "Ben" — the line has said "Ben
  Ortiz?" first. The picker's suggestions are unchanged.
- In a story with several steps the line still joins the distinct lines with " · ".
- `whoLine` stays (exported, its tests kept) for any other caller.

## Data
None. No migration.

## API contract
No route changes. `POST /api/phase/create`, `/api/phase/make`, `/api/plan/story/create` and
`GET /api/plan` (`holidays`) are used as they are.

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| — | — | — | — | — |

## Files
- Backend lane: none.
- Frontend lane:
  - `static/js/plan/story-dialog.js`: no phase → `newPhaseDialog(app, project, { text })`, then
    `storyDialog(app, project, { phaseId: note.id })` with the new phase, or `null` on Cancel;
    `NO_PHASE` goes; the live line uses `whoHint`. Header comment updated.
  - `static/js/plan/plan-commands.js`: `newPhaseDialog` (start, end, `{ text }`, returns the
    note), `makePhaseDialog` (start, end), `PHASE_WORKING_DAYS`. Header comment updated.
  - `static/js/plan/plan-model.js`: `firstWorkingDay`, `addWorkingDays` over a holidays Set.
  - `static/js/plan/plan-tasks-model.js`: `whoHint(text, choices)`, listed in the header comment.
  - `static/js/plan/plan-task-commands.js`: Edit Task's live line uses `whoHint`.
  - Tests: `tests/js/test_plan_stories.js` (the no-phase test: New Phase opens with the new words;
    Cancel resolves `null` with nothing sent; Add Phase then opens "Add Story to <phase>" with
    the new phase chosen); `tests/js/test_plan_tasks.js` (`whoHint`: "", exact, one match,
    several with "+n more", a person and role of one name listed once, case and spaces, a later
    word not matched, nothing → New role); `tests/js/test_plans.js` (`firstWorkingDay` over a
    Saturday, a Sunday and a holiday; `addWorkingDays` across a weekend and a holiday; New Phase's
    Starts/Ends after a phase ending on a Friday, before a holiday, with no phase on a Sunday and
    on a Wednesday; Make It a Phase the same).

## Acceptance checks
1. A new project with no phases: on its Gantt, Add Story (and `a`) opens New Phase with "A story
   belongs to a phase: add the first one, and Add Story opens in it." No error in the status line.
2. Cancel there: nothing is made, the focus is back on the chart.
3. Add the phase "Build": Add Story opens at once, titled "Add Story to Build"; saving it adds
   its rows under Build.
4. With no phases, New Phase's Starts is today when today is a working day, else the next
   working day (on a Saturday or Sunday: the Monday); Ends is 10 working days after-and-including
   it, never a Saturday or Sunday.
5. With a phase ending Fri 4 Dec, New Phase starts Mon 7 Dec and ends Fri 18 Dec. With Mon 7
   Dec a holiday in the timesheet, it starts Tue 8 Dec and ends Mon 21 Dec.
6. Make It a Phase on a plain note in the project: its Starts and Ends follow check 4.
7. In Add Story, typing "Be" in a step's Who (the project has Ben Ortiz) shows "Ben Ortiz?";
   "Ben Ortiz" shows no line; "Bex" shows 'New role "Bex"'. With roles Dev 1 and Dev 2, "Dev"
   shows "Matches: Dev 1, Dev 2". Edit Task (`e` on a step row) behaves the same.
8. The JS tests and the gate pass.

## Not in this feature
- Refusing or asking on Save when Who is still the start of a name.
- Matching later words of a name ("Ortiz" → Ben Ortiz) or a fuzzy match.
- Moving a phase that would start in the past; any change to how the server schedules a
  phase's tasks.
- The Who capacity hint (080), the whole Edit Story form and Delete (083).

## As built
Built as planned, no fix rounds. Notes:
- The private day-number helper in `plan-model.js` that clashed with the new exported
  `firstWorkingDay` was renamed `firstWorkingNumber`; `isWorkingDay` stays private.
- `PHASE_WORKING_DAYS` is exported from `plan-commands.js`; both dialogs share one private
  `phaseDates(app, from)` and New Phase a private `latestEnd(app, project)`.
- `whoHint` drops empty names and lists a name once whatever choice kinds share it (a `Set`
  over the choices' texts); a typed text that resolves to an exact choice gives no line.
