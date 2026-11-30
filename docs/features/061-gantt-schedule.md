# 061 Gantt scheduling from estimates

Status: built 2026-11-28; the changes after the batch merge built 2026-11-29
Removed by 085 (2026-11-30): the plan was pared down; see docs/features/085-pare-down-plan.md.
Backlog item: "Gantt scheduling from estimates: when building a Gantt chart, from scratch or from a plan, I can add tasks with an estimate and an assignee, including placeholders (Dev 1, Dev 2) that are filled in with real people later, and their dates are worked out automatically from each piece's length. (Figma first) (Settled 2026-11-28: tasks run side by side unless one is given a prerequisite task, then it starts after that one ends; dates skip weekends and time off, but each bar is drawn through those days as one solid rectangle, with no gaps.)"
Decided with Tyson: 2026-11-28
Lanes: backend, frontend
Migration: 036_gantt_schedule.sql
Figma (Round 6 row, Figma wins): Gantt `76:2610`, Add Task `77:2675`, Fill Role `77:2701`.

## What it does

### Scheduled tasks
A task under a phase can be given a **length in working days** (`plan_days`, 1–260). This is a
new field, separate from the hour estimate (`estimate_min`), which stays for calendar blocks
(Tyson, 2026-11-28). Only tasks with a length are drawn on the Gantt; all other tasks are
untouched by this feature.

**Who** does a scheduled task (Tyson, 2026-11-28):
- nobody set: **you**;
- a person (`assignee_id`, a person note): separate from `delegate_id`. Setting Who never
  delegates, and delegation is not changed;
- a **role** of the project (`plan_role_id`), such as "Dev 1", "Dev 2" or "QA". Roles belong to
  one project (`plan_roles`). A role is *filled* when it has a person, and *not filled* until
  then. A task can't have both a person and a role.

**After**: a task may name one other scheduled task of the same project that it follows
(`plan_after_id`). A loop (A after B after A) is refused with 409 "That would make a loop".

### Working out the dates (settled, Tyson, 2026-11-28)
A pure scheduler (`paradigm/notes/schedule.py`, no I/O) works out each scheduled task's
`plan_start` and `plan_end` (both 'YYYY-MM-DD'):
- A task with no After starts on its phase's start, or the next working day if that isn't one.
  So tasks with no After run side by side.
- A task with an After starts on the first working day after that task's end.
- It then runs for `plan_days` working days: its end is the last of them.
- Working days skip weekends and the timesheet's holidays (`time_repo.holiday_dates`), for
  everyone. Tasks that are **yours** (no person, no role) also skip your own `time_off` days of
  either kind, but only whole days (`minutes = 0`); part days still count as working days.
  Other people's time off isn't known, so it isn't used (Tyson, 2026-11-28).
- Each bar is drawn from start to end as one solid block, through the weekends and days off
  inside it (settled).
- A task's `due` is set to its `plan_end` whenever the schedule is worked out.

**Phases follow their tasks** (Tyson, 2026-11-28). A phase with at least one scheduled, not-done task
stretches or shrinks to run from its earliest task's start to its latest task's end. The move is
written through the usual date-change path, so it lands in `schedule_changes` with the reason
"Worked out from its tasks", and the baseline is kept. A phase with no scheduled tasks keeps the
dates you gave it. The phase's own start is still where tasks with no After begin, so a phase
moved by hand (`/api/plan/dates`, start) moves its tasks too.

**When it runs:** the whole project's schedule is worked out again, in the same transaction,
after each of these:
- the plan-task routes below;
- `/api/task/remove`, `/api/task/done` and `/api/task/move` on a scheduled task (a removed
  task's followers lose their After and start with their phase);
- `/api/plan/dates` on a phase;
- `/api/plan_template/apply`;
- `/api/time/off/add|remove` and `/api/time/holiday/add|update|remove`, for every project that
  has scheduled tasks.

Done tasks keep the dates they had and still count as an After.

### On the Gantt page (`&plan`, `g p`)
Figma `76:2610`.
- **Task rows.** Each phase is followed by its scheduled tasks, indented, in the order start,
  then title.
  - The label shows the title, then "8 d · Ben Ortiz", "8 d · You" or "8 d", and "· after API contract".
  - A task that has a role shows a role chip ("Dev 1"), dashed when not filled.
  - The bar uses `--kind-task-solid`. A role not filled draws `--kind-task-bg` with a dashed
    `--kind-task-solid` border. A done task uses the done colour.
  - An After is drawn as a thin elbow line from the end of the task it follows to its own start.
- **Roles strip** above the chart: "Roles", then one pill per role: "Dev 1 · not filled ·
  Fill…" (dashed) or "QA → Grace Liu". Clicking a pill opens Fill Role.
- **Buttons** in the head: Add Phase, Add Milestone, **Add Task**, **Roles**. Roles opens a
  dialog listing roles, where you can add, rename, remove or fill one.
- **Add Task** (button, or key `a` on the Gantt) opens a dialog (Figma `77:2675`), "Add Task to
  {phase}". The phase is the chosen row's phase, or the first phase.
  - **Task**: required.
  - **Length in working days**: a whole number 1–260.
  - **Who**: a picker listing You, the project's people, then its roles. Typing a name that
    matches nothing offers "New role "Dev 3"".
  - **After**: none ("Nothing: starts with the phase"), or one of the project's scheduled tasks.
  - **Add Task** saves; Esc or Cancel closes.
- **`e` on a task row** opens the same dialog, filled in, titled "Edit Task". It has a Remove
  button that removes the task the usual way.
- **Fill Role** (Figma `77:2701`): "Fill Dev 1". The text reads "Its n tasks move to the person
  you pick." It has a Person picker. Filling a role moves each of its tasks to that person
  (`assignee_id`, role cleared), keeps the role filled with that person, and works the dates
  out again.
- **Enter on a task row** opens the task's own page.

### From a plan template
- Template tasks (`plan_item_tasks`) gain three things:
  - `plan_days` (NULL = not scheduled);
  - `role_name` ('' = You);
  - `after_task_id`, another task of the same template.
- On the template page each task line shows "· 3 d · Dev 1 · after X", and the task dialog
  there has the same fields: Who offers You or a role name, not people.
- `apply` creates tasks with these fields. It makes each role by name in the project, reusing a
  role of the same name if there is one, sets After by mapping the template ids, then works the
  schedule out.
- `save_from` writes them back: a role's name, and a person-assigned task as You.

### Keys
Only `a` (Add Task) is added to `gantt-keys.js`; it is free there. `e`, Enter and `t` keep their
meaning, and on a task row `t` opens its task page history.

## Data
Migration `036_gantt_schedule.sql`:
```sql
CREATE TABLE plan_roles (
    id          INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES notes (id),
    name        TEXT    NOT NULL,
    person_id   INTEGER REFERENCES notes (id),      -- NULL: not filled
    position    INTEGER NOT NULL DEFAULT 0,
    UNIQUE (project_id, name)
);
ALTER TABLE tasks ADD COLUMN plan_days     INTEGER;          -- NULL: not on the Gantt
ALTER TABLE tasks ADD COLUMN assignee_id   INTEGER REFERENCES notes (id);
ALTER TABLE tasks ADD COLUMN plan_role_id  INTEGER REFERENCES plan_roles (id);
ALTER TABLE tasks ADD COLUMN plan_after_id INTEGER REFERENCES tasks (id);
ALTER TABLE tasks ADD COLUMN plan_start    TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN plan_end      TEXT NOT NULL DEFAULT '';
ALTER TABLE plan_item_tasks ADD COLUMN plan_days     INTEGER;
ALTER TABLE plan_item_tasks ADD COLUMN role_name     TEXT NOT NULL DEFAULT '';
ALTER TABLE plan_item_tasks ADD COLUMN after_task_id INTEGER REFERENCES plan_item_tasks (id);
```

- Only top-level tasks (`parent_id IS NULL`) directly in a phase can be scheduled; anything else
  is refused with 400.
- **Trash:** a trashed phase's tasks leave the chart with it, and come back on restore. Roles stay
  with the project.
- **Trash purge:** deleting a project for good deletes its `plan_roles`. A person deleted for good
  clears `assignee_id` and `plan_roles.person_id`, so the task becomes yours and the role not
  filled.
- **Archive:** nothing changes.

## API contract

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| GET | /api/plan | — | as now, plus `"tasks": [Task]`, `"roles": [Role]` | — |
| POST | /api/plan/task/create | `{"phase_id": 5, "title": "Request form UI", "plan_days": 8, "assignee_id": null, "role_id": 2, "role_name": null, "after_id": null}` | `{"task": Task}` | 400 bad field, 404 phase, 409 loop |
| POST | /api/plan/task/update | `{"id": 9, ...any of title, plan_days, assignee_id, role_id, role_name, after_id}` (`null` clears) | `{"task": Task}` | 400, 404, 409 loop |
| POST | /api/plan/task/unplan | `{"id": 9}` | `{"ok": true}` (length cleared: off the chart, the task stays) | 404 |
| POST | /api/plan/role/create | `{"project_id": 3, "name": "Dev 3"}` | `{"role": Role}` | 400, 409 name taken |
| POST | /api/plan/role/update | `{"id": 2, "name": "Dev A"}` | `{"role": Role}` | 400, 404, 409 |
| POST | /api/plan/role/fill | `{"id": 2, "person_id": 14}` | `{"role": Role, "moved": 2}` | 404 role/person |
| POST | /api/plan/role/remove | `{"id": 2}` | `{"ok": true}` (its tasks become yours) | 404 |
| POST | /api/plan_template/task | as now, plus `"plan_days"`, `"role_name"`, `"after_task_id"` | as now | as now, 409 loop |
| POST | /api/plan_template/task/update | `{"id": 4, "title"?, "plan_days"?, "role_name"?, "after_task_id"?}` | `{"task": TemplateTask}` | 400, 404, 409 |

- `role_name` on create/update makes a new role by that name in the phase's project (or reuses
  the same name). It wins over `role_id`. Giving `assignee_id` clears the role, and giving a
  role clears `assignee_id`.
- **Task:** `{"id", "phase_id", "project_id", "title", "plan_days", "assignee_id",
  "assignee_title", "role_id", "role_name", "role_filled": bool, "after_id", "start", "end",
  "done": bool}`.
- **Role:** `{"id", "project_id", "name", "person_id", "person_title", "tasks": n}`.
- **Template tasks** in `/api/plan_templates` gain `"plan_days"`, `"role_name"` and `"after_task_id"`.

## Files
- **Backend lane:**
  - new: `paradigm/notes/schedule.py` (pure), `paradigm/db/plan_tasks_repo.py`,
    `paradigm/db/migrations/036_gantt_schedule.sql`
  - changed: `paradigm/api/plans.py`, `paradigm/db/plan_repo.py`,
    `paradigm/db/plan_templates_repo.py`, `paradigm/db/tasks_repo.py` (the hooks that run the
    schedule again), `paradigm/db/time_repo.py`, `paradigm/db/trash_repo.py`, `paradigm/app.py`
  - tests: `tests/python/test_schedule.py`, `test_plan_tasks_api.py`, plus updates to
    `test_plans*.py` and `test_migrate.py`
- **Frontend lane:**
  - `static/js/plan/plan-rows.js` (task rows), `plan-page.js` (roles strip and buttons),
    `plan-commands.js` (the Add or Edit Task, Roles and Fill Role dialogs),
    `plan/api.js` (or wherever `/api/plan` is called), `gantt/gantt-view.js` (task bars, dashed
    role bars, After lines), `gantt/gantt-keys.js` (`a`), `plan/template-page.js` and its
    commands (length, role, After), `css/gantt.css`
  - tests: `tests/js/test_plans.js`, a new `tests/js/test_plan_tasks.js` (imported in
    `tests/js/index.html`)

## Acceptance checks
Run them with no holidays in Settings: remove the seeded ones first, because 26–27 Nov 2026 are
Thanksgiving holidays in the US seed list. Check 15 covers holidays.
1. On a project with phase Build (Mon 23 Nov–Fri 4 Dec 2026), Add Task "API contract", 3 d,
   Who = Ben Ortiz: the bar runs 23–25 Nov and the label reads "3 d · Ben Ortiz".
2. Add "Request form UI", 8 d, Who = new role "Dev 1": it runs 23 Nov–2 Dec, drawn as one
   solid, dashed-border bar through the weekend of 28–29 Nov. The roles strip shows "Dev 1 ·
   not filled".
3. Add "Sign-in page", 4 d, After = API contract: it starts Thu 26 Nov and ends Tue 1 Dec. An
   elbow line joins the two.
4. Add "Load test", 5 d, Who = You, After = Request form UI, with a whole day of time off on
   Fri 4 Dec: it runs Thu 3 Dec–Thu 10 Dec (it skips Fri 4), and the bar has no gap.
5. Build stretches to 23 Nov–10 Dec. Its history (`t`) shows a change with the reason "Worked out
   from its tasks", and the first-planned mark still shows 23 Nov–4 Dec.
6. Setting "Sign-in page" After = "Load test", then "Load test" After = "Sign-in page", is
   refused with "That would make a loop".
7. Fill Role Dev 1 with Grace Liu: Request form UI's label reads "8 d · Grace Liu", the bar turns
   solid, and the strip reads "Dev 1 → Grace Liu".
8. Removing "API contract" (task remove): "Sign-in page" moves to start with the phase.
9. A task's Due on its task page equals its Gantt end.
10. A part day off (4 h) on a working day does not move your tasks.
11. A plan template with a task "Fix", 2 d, role "Dev 1", and a task "Verify", 1 d, After Fix,
    applied to a project: the project gains the role Dev 1 (or reuses its own Dev 1). Fix starts
    on the phase's start, and Verify starts the working day after Fix ends.
12. Trashing the phase takes its tasks off the chart; restoring it brings them back with their
    dates.
13. Esc closes the Add Task, Roles and Fill Role dialogs without saving.
15. Adding a holiday on Thu 26 Nov moves "Sign-in page" one working day later at once (and
    removing it moves it back).
16. Tasks with no length still show on the project page and in the task lists as before, and
    never appear on the Gantt.

## Not in this feature
- Other people's time off, and per-person working days (Tyson, 2026-11-28: holidays plus your own only).
- More than one After per task, and lag days.
- Dragging bars to change length, and drawing subtasks on the chart.

## As built
- Built as planned: the API contract, fields and migration 036 are unchanged.
- **Files.** The task dialogs (Add / Edit Task, Roles, Fill Role) live in a new
  `static/js/plan/plan-task-commands.js`, not in `plan-commands.js`, and their pure part
  (rows, labels, roles' words, Who and After choices) in a new `plan/plan-tasks-model.js`.
  `gantt/gantt-model.js`, `plan/plan-model.js` and `db/plan_blocks.py` (a block's template
  tasks carry the three new fields) changed too. `ui/dialog.js` gained an `extra` button
  option, on the left (Edit Task's Remove, styled in `ui.css`).
- **Who picker (fix round 3).** It lists only You, the project's people and its roles, as the
  spec says. Each choice has a `listed` flag, and `whoSuggestions()` gives the picker its names;
  a person outside the project is still found when their name is typed, so typing a known name
  never makes a new role by mistake.
- **Dashed unfilled chips (fix round 1).** The role chip in a row label and the strip pill are
  `.chip.gantt__role--unfilled` (`gantt.css`) and `.chip.plan-page__role--unfilled`
  (`dash-head.css`), so `chip.css`, which loads later, doesn't draw them solid.
- **A loop refused** shows in the dialog; the browser also logs the 409 in its console, which
  the page can't stop.
- **Open questions for Tyson** (left as the spec reads, not changed):
  - Done tasks are left out of their phase's span (`phase_spans`), so a phase moved by hand
    takes only its open tasks. The cost: marking a phase's first task done moves the phase's
    start to its next open task (logged "Worked out from its tasks"), the done bar is drawn
    before its phase bar, and a new task with no After starts at the new start. Counting done
    tasks in the span is the other reading.
  - Every automatic recompute is a logged move, so adding tasks one by one, or adding and
    taking back a holiday or day off, counts in "moved n×" and can turn on "keeps slipping"
    (Build reached "moved 9×" in the browser check). Possible follow-ups: skip a move whose net
    effect is zero, or leave automatic moves out of the count and the flag.
  - A task given an already-filled role by a template apply shows the role chip, not the
    person: only Fill Role moves tasks to a person.
- Seen in passing, not from this feature: dialogs don't keep focus inside them (Shift+Tab then
  Tab reaches the page body); there is no focus trap in `static/js/ui`.

## Changes after the batch merge (Tyson, 2026-11-29)
Decided after the browser re-check of batch 2026-11-28d. These are built on this branch, then
merged again.

### Scope Finalized (Tyson, 2026-11-29)
A project's plan has a **Scope Finalized** toggle. Until it is on, the plan is still being
shaped, so no date move is logged or counted. Once it is on, every move counts (Tyson, 2026-11-29).

- **Data.** `notes.scope_final_day TEXT NOT NULL DEFAULT ''` holds the day it was finalized
  ('' = not yet). It goes in migration `036_gantt_schedule.sql`, which isn't on `main` yet.
  - The migration sets `scope_final_day` to today for every project that already has a
    phase or a milestone, so their plans behave as before. As built (fix round), that includes
    projects in the Trash: one restored after the upgrade logs its next move and keeps its
    first-planned baseline.
  - New projects start not finalized.
- **Not finalized.** Any date change to a phase or milestone in that project moves its baseline
  with it, and writes no `schedule_changes` row. That covers a hand edit (`/api/plan/dates`), a
  phase that follows its tasks, and a template apply. So the "moved n×" badges, "keeps
  slipping", the first-planned mark and the Date History stay empty.
  - The Edit Dates dialog doesn't ask "Why?" when an end moves later.
- **Turning it on** sets `scope_final_day` to the day, and re-baselines every phase and
  milestone of the project at its current dates (baseline = current). From then on, every move
  is logged and counted, hand edits and worked-out moves alike, as before this change.
- **Turning it off** asks first: "Back to planning? Date moves stop being logged until you
  finalize again; the history so far is kept." Then it clears the day. The history rows already
  written stay.
- **Milestones** owned by an area (not a project) are always treated as finalized, as now.
- **On the Gantt page head** (project plans only, not area plans or templates), a switch labelled
  **Scope Finalized**:
  - It shows "· since 29 Nov" when on.
  - It is a real checkbox (`role="switch"`), reached with Tab, and Space toggles it.
  - It has no key of its own.
- **Phase dashboards and project cards** need no change: with no rows logged they show no slip.
- **The Date History modal:** while the scope isn't finalized, it says "Scope not finalized: date
  moves aren't logged yet."
- A scope creep report is a separate backlog item (Tyson, 2026-11-29); not in this feature.

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/plan/scope | `{"project_id": 3, "final": true}` | `{"project_id": 3, "scope_final_day": "2026-11-29"}` (`""` when turned off) | 400, 404 not a project |
| GET | /api/plan | — | as before, plus `"scope": {"3": "2026-11-29", "7": ""}`: every live project's `scope_final_day`, keyed by id | — |

### A template's role that is already filled (Tyson, 2026-11-29)
Applying a plan template onto a project whose role of that name is already **filled** gives the
task to that person (`assignee_id` = the role's person, role cleared), just as Fill Role does. An
unfilled role keeps the task on the role.

### Review nits made required
- **Trash and unmake.** Trashing or restoring a phase, and unmaking one, work the project's
  schedule out again, so followers of its tasks don't keep stale dates. Purging one does too.
- **Archived projects.** `reschedule_all` skips archived projects (archive changes nothing).
- **The "observed" holiday setting.** Changing it (`/api/time/settings`) reschedules, as the
  holiday routes do.
- **Follow-ups.** A follow-up logged with the outcome "closed" (`close_task`) runs the replan hook,
  as `/api/task/done` does.
- **Fill Role** moves only live tasks: none in trashed notes. Its `moved` count matches what it
  moved.
- **Edit Task's Who.** A person who isn't among the choices (trashed, say) is never turned into a
  new role on save: Who keeps that person unless it is changed.
- **Dates.** On-screen dates in the task labels and dialogs go through `static/js/ui/dates.js`,
  not `plan-model.js`'s `shortDay`.
- **Role chips.** `.gantt__role` really is the smaller size: raise its specificity above
  `chip.css`'s `.chip`.

### More acceptance checks
17. A new project with phase Build: adding tasks one by one stretches Build, but its badge never
    shows "moved", `t` says "Scope not finalized…", and there is no first-planned mark.
18. Turning on Scope Finalized: the switch reads "Scope Finalized · since {today}". Adding a
    5 d task that stretches Build now shows "+n d, moved 1×", one history row "Worked out from
    its tasks", and the first-planned mark at the dates Build had when finalized.
19. A hand edit of a milestone's day before finalizing logs nothing and asks no "Why?"; after
    finalizing, it asks and logs.
20. Turning the switch off asks "Back to planning?". Cancel leaves it on; confirming turns it off
    and keeps the history rows.
21. Existing projects with phases (made before migration 036) open finalized, and their old
    history still shows.
22. A template whose task has role Dev 1, applied to a project where Dev 1 → Grace Liu: the task
    reads "· Grace Liu".
23. Trashing a phase whose task is another phase's task's After: that follower starts with its
    own phase at once.
24. An archived project's tasks don't move when a holiday is added.

### As built (changes after the batch merge, 2026-11-29)
- Built as specified: `/api/plan/scope`, `scope` in `/api/plan` and `notes.scope_final_day` in
  migration 036 are as the table above says, with one change: the migration finalizes every
  project with a plan, trashed ones too (not only live ones).
- **Where.** `plan_repo.py` holds the scope: `scopes()`, `set_scope()`, `scope_is_final()` (an
  area's milestone: always true) and `_rebaseline()`; `write_dates` moves the baseline instead
  of logging while the scope isn't final. Front end: `plan-model.js` gained `scopeOf`,
  `scopeFinal` (a plan read without `scope` counts as finalized), `movesLogged` and
  `savedText`; `plan-commands.js` gained `setScopeFinal` and `SCOPE_NOT_FINAL`; the switch is
  in `plan-page.js`, styled in `dash-head.css`. `moveImpact` leaves out "nth move later" before
  finalizing.
- **The status line after a date save (fix round).** Before the scope is finalized nothing is
  logged, so the line is worked out from the dates before and after the save
  (`savedText`): `"Build": end Fri 4 Dec → Fri 11 Dec`, and `"Build" kept its dates` only when
  nothing moved. Once finalized it shows the logged changes as before.
- **Review nits.** Trash, restore and purge replan through
  `plan_tasks_repo.reschedule_for_notes`, injected into `NoteRepository`, `TrashRepository`
  (purge also makes a purged person's tasks yours) and `/api/phase/unmake`;
  `FollowUpRepository` takes a `replan` hook for "closed"; `/api/plan/dates` on a phase replans
  whenever a date really moved, logged or not. The open question above about a template's
  filled role is settled: the task goes to the role's person.
- **Focus.** A redraw keeps the focus on the Gantt's tool button or Roles pill that had it,
  and the plan template page's head buttons keep it too.
