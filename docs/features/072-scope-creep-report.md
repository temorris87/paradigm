# 072 Scope creep report

Status: built (2026-11-29)
Removed by 085 (2026-11-30): the plan was pared down; see docs/features/085-pare-down-plan.md.
Backlog item: "Scope creep report: show where scope creep happened at the project level, from the date moves logged after a project's Scope Finalized toggle is on. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: backend, frontend
Migration: none
Figma (Batch 2026-11-29 row, Figma wins): Scope Creep modal `97:3437`, note `97:3501`.

## What it does
A project's Gantt (`&plan`, the project's chart) gets a **Scope Creep** head button, next to the
Scope Finalized switch. It is shown only while Scope Finalized is on. A click on it, `c` on the
Gantt or `:scope` in the palette opens the **Scope Creep** modal, styled like the Date History
modal (`history-dialog.js`):

- Title: "Scope Creep · <project title>".
- Summary line: "Scope finalized <Ddd d Mon>. Since then <n> dates moved, <m> times. Work ends
  <k> working days later than first planned." When work ends at or before the first plan:
  "… Work ends on time." (or "<k> working days early").
- One card per phase or milestone with at least one logged move dated on or after the finalize
  day, the biggest slip first (ties: title order). Each card shows:
  - its title, and its kind in muted text ("Phase" or "Milestone");
  - a slip badge on the right: "+6 d" (danger tone) for later, "−2 d" (neutral tone) for earlier,
    "0 d" (neutral) when it moved and came back;
  - "First planned <baseline span> · now <current span>" (a milestone shows one day);
  - each logged move after finalizing, newest first, in the same row shape as Date History:
    day, "End +4 d → Thu 10 Dec" (Start / End / Day), and the reason under it. A move worked out by
    the scheduler shows "Worked out from its tasks".
- Slip is measured in working days (the same working-day count the Gantt uses) between the
  baseline end (a milestone: its baseline day) and the current end.
- Esc or Close shuts it; focus returns to the Gantt.
- Scope not finalized (opened by `c` or `:scope`): the modal says "Turn on Scope Finalized to
  start counting moves." with Close only.
- Finalized but nothing moved: "Nothing has moved since the scope was finalized on <day>."
- `:scope` outside a project's Gantt says "Open a project's Gantt first" in the status line.

All of this is Tyson's approved design (Figma `97:3437`, Tyson, 2026-11-29).

## Data
None new. The report reads `schedule_changes` rows (`note_id, field, old, new, changed_at,
reason`) for the project's live phases and milestones with `changed_at` on or after
`notes.scope_final_day`, plus each note's baseline and current dates from `phases` /
`milestones`. A worked-out move is one whose reason is `WORKED_OUT_REASON`
(`paradigm/notes/schedule.py`). Trashed phases and milestones are left out. Task-level moves are
not logged today and this feature does not add that logging.

## API contract

| Method | Path | Request | Response JSON | Errors |
|---|---|---|---|---|
| GET | /api/plan/scope-creep?project_id=12 | query `project_id` | see below | 400 missing/bad id, 404 not a live project |

```json
{"project_id": 12, "project_title": "Customer portal v2", "scope_final_day": "2026-11-09",
 "moved_count": 3, "move_count": 4, "end_slip_days": 6,
 "items": [{"note_id": 40, "kind": "phase", "title": "Build",
            "baseline_start": "2026-11-23", "baseline_end": "2026-12-04",
            "start": "2026-11-23", "end": "2026-12-14", "slip_days": 6,
            "changes": [{"changed_at": "2026-11-26T09:12:00Z", "field": "end",
                         "old": "2026-12-04", "new": "2026-12-10", "delta_days": 4,
                         "reason": "Worked out from its tasks", "worked_out": true}]}]}
```
- Not finalized: `scope_final_day` is `""` and `items` is `[]`, counts 0, `end_slip_days` 0.
- A milestone item has `kind: "milestone"`, `baseline_start == baseline_end` = its baseline day,
  `start == end` = its day, and changes with `field: "day"`.
- `end_slip_days` = the latest current end among the project's phases and milestones minus the
  latest baseline end, in working days (signed).
- `delta_days` is signed working days between `old` and `new`.

## Files
- Backend lane:
  - new pure module `paradigm/notes/scope_creep.py` (build the report from rows; working-day
    deltas via `paradigm/notes/days.py`);
  - `paradigm/db/plan_repo.py` (a query for the project's changes since finalize with baselines);
  - `paradigm/api/plans.py` (the route), `paradigm/app.py` wiring if needed;
  - tests: `tests/python/test_scope_creep.py` (pure) and route tests (extend
    `test_plan_scope_api.py` or a new `test_scope_creep_api.py`).
- Frontend lane:
  - new `static/js/plan/scope-creep-dialog.js` (+ model function for the summary text, pure and
    tested);
  - `static/js/plan/api.js` (`scopeCreep(projectId)`), `static/js/plan/plan-page.js` (head
    button shown only when finalized), `static/js/gantt/gantt-keys.js` (`c` → Scope Creep),
    `static/js/notes/commands.js` (`:scope`), CSS beside the history dialog's;
  - tests: `tests/js/test_scope_creep.js` (imported in `tests/js/index.html`), and label/key
    tests if they list head buttons or keys.

## Acceptance checks
1. On sample data, a project with Scope Finalized off: no Scope Creep button on its Gantt; `c`
   opens the modal with "Turn on Scope Finalized to start counting moves."
2. Turn Scope Finalized on: the button appears. With no moves, the modal says "Nothing has moved
   since the scope was finalized on …".
3. Move a phase's end 2 working days later with a reason (Edit dates…). Scope Creep lists that
   phase with "+2 d", its first-planned and current spans, and the move with the reason.
4. Add a scheduled task that pushes the phase further: the report shows a second move whose
   reason is "Worked out from its tasks", and the slip badge grows.
5. The summary line's counts and "Work ends <k> working days later" match the cards.
6. Esc closes the modal and the Gantt keeps the chosen row.
7. `:scope` from the palette on the Gantt opens it; elsewhere it says "Open a project's Gantt
   first".
8. `GET /api/plan/scope-creep?project_id=<area id>` returns 404; a missing id returns 400.

## Not in this feature
- Logging task-level date moves (only phases and milestones are logged today).
- A scope creep section on the project page or History page.
- Charts of slip over time.

## As built
- As planned: the head button (only while Scope Finalized is on), `c`, `:scope`, the modal's
  words and cards, and the API shape above, unchanged. No migration.
- Finalize moment: `notes.scope_final_day` now holds "<local day> <UTC moment>" (for example
  "2026-11-30 2026-11-29T22:00:00.000Z"), stamped by the clock that stamps
  `schedule_changes.changed_at`. A move counts when its `changed_at` is at or after that moment,
  not "on or after the finalize day": comparing a UTC stamp with a local day dropped moves made
  just after finalizing in zones ahead of UTC, and a same-day re-finalize now resets the count.
  A bare day (from migration 036) is still read, by comparing each move's local day. Only the
  day ever leaves `plan_repo.py` (`scopes()`, `set_scope()`, `scope_creep()`), so the API
  shapes are unchanged. Finalizing a project already final keeps its first day and moment.
- `move_count` counts each item's moves by distinct `(changed_at, reason)`, as the Gantt does: a
  start and end moved in one edit count once. A card's `changes` still lists one row per
  logged field, so it can show more rows than the moves it adds.
- Move rows use a true minus ("End −2 d → Wed 2 Dec"), the same as the slip badge.
- `:scope` reaches the report through `scopeCreep` on main.js's `plan` page wrapper.
- `c` and `:scope` off a project's Gantt (an area's Gantt included) are refused with
  "E: Open a project's Gantt first"; an area's Gantt has no button.
- Open question for Tyson: the report counts working days, while the Gantt's row label
  ("+4 d, moved 1×") and Edit dates…'s live text count calendar days, so the same move can read
  "+4 d" on the chart and "+2 d" in the report.
