# 080 Gantt queue and capacity

Status: built (2026-11-29)
Removed by 085 (2026-11-30): the plan was pared down; see docs/features/085-pare-down-plan.md.
Backlog item: "Gantt queue and capacity: each person or role works one step at a time, taking stories in priority order once the stories they wait for are done, so the end date is honest (in the roleplay Ben ran four builds at once and the plan looked on time). Each person or role has a capacity % for the project (100% by default), set on a Team strip (today's Roles strip, people and roles together), and it stretches their steps. The strip shows what each one has booked and when they are free: \"Ben 50% · 14 d · free from Tue 5 Jan\". (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: backend, frontend
Migration: 039_plan_team.sql
Figma (Figma wins, except where this spec says otherwise): Stories view `82:2682` (its head line,
legend and Team strip only; note `82:2982`), Team member `85:2961`, Team role `85:2978`.

## Scope
Built on 076 (stories, steps, waits). This feature changes **how dates are worked out** (one step
at a time per worker, stretched by capacity), adds **capacity per project**, the **Team strip**
in place of the Roles strip, the **head line** of booked work and the **"waiting in the queue"**
look. The chart still draws **one row per step** (Tyson, 2026-11-29: the Stories/People views,
one-bar rows and sprints are not in this batch). The forecast chip ("n working days late", "Work
ends …") is 081's, built beside this one.

## What it does
- **Who works on a step** (the "worker"): You, a person, or a role of the project.
  - A **filled role shares its person's queue** (Tyson, 2026-11-29): a step given to role QA,
    filled with Grace Liu, is in Grace Liu's queue and uses her capacity.
  - An **unfilled role has its own queue** (Tyson, 2026-11-29): "Dev 2" works one step at a
    time like a person, at the role's own capacity.
  - Queues are per project: a person's steps in another project don't hold these up (capacity
    is how that is modelled) (default, approved by Tyson, 2026-11-29).
- **The queue** (default, approved by Tyson, 2026-11-29): each worker works one step at a time.
  When a worker is free they take, of their steps that are **ready** (every step it follows has
  ended, and its phase has started), the one with the highest priority: the story's place in
  the project's priority (`plan_stories.position`), then the step's place in the step list
  (`step_pos`), then the task id. With none ready, they wait for the first that becomes ready.
  Different workers still work side by side.
- **Capacity** (default, approved by Tyson, 2026-11-29): a whole percentage 1–100 for the
  project, 100 by default. A step of `days` at capacity `cap` takes `ceil(days × 100 / cap)`
  working days (rounded **up**: 1 d at 30% takes 4; 5 d at 50% takes 10) (default: rounding).
  Its stored `plan_days` stays the estimate; only its dates stretch.
- **Everything else stays**: working days skip weekends and holidays, and your own steps your
  whole days off; done steps keep their dates and don't occupy the queue; phases stretch to their
  steps; a loop in stored waits is broken where it closes (now: when no worker has a ready step
  but steps remain, the highest-priority one left goes as if ready).
- **Waiting in the queue** (Figma legend "Waiting in the queue"): a step that was ready before
  its worker was free has, in front of its bar, a hollow outlined span (`--border-default`
  1 px, no fill, the bar's height less 4 px) from the day it became ready to the day before it
  starts. A thin grey line joins that span to the bar. The legend gains "waiting in the queue"
  when the chart has one. The bar's tooltip and the row's `detail` add "waited n working days for
  Ben Ortiz" (default).
- **Team strip** (replaces the Roles strip over the chart; Figma `82:2682`): the label "Team",
  then one chip per worker, in this order: You, then people by name, then unfilled roles by
  their order (default):
  - A person or You: **"Ben Ortiz 100% · 16 d · free from Tue 22 Dec"**: capacity, the open
    days booked (the sum of `plan_days` of their open steps in this project, unstretched), and
    the working day after their last open step ends. With nothing open: "Ben Ortiz 100% · 0 d".
  - An unfilled role: **"Dev 2 100% · 13 d · free from Wed 23 Dec · not filled · Fill…"**,
    dashed (as the role chips are today).
  - A filled role: **"QA → Grace Liu"** (no numbers: they are on Grace Liu's chip, whose days
    count the role's steps too).
  - Who is on it: You when you have a step or a team row; each person with a step (directly or
    through a filled role) or a team row; every role of the project. Hidden with nobody on it.
  - A click (or Enter/Space on the focused chip) opens **Team member** (You, a person) or **Team
    role** (a role). Not on archived projects (chips disabled, as the role pills are today). A
    chip keeps the focus across redraws (its `data-focus-key`, as today).
- **Team member** dialog (Figma `85:2961`): title "Ben Ortiz on Self-service returns" ("You on
  …"); field **Capacity on this project** (number 1–100, "%" after it); a live line "Ben's 4
  steps (16 d of work) take 32 working days at 50%: free from Thu 21 Jan." and, when the plan's
  end moves, a red line "The plan ends Thu 24 Dec → Thu 21 Jan." (both from a dry run of the
  team route, asked 300 ms after typing stops; the last answer to arrive is shown; a bad value
  shows "Capacity is a whole number from 1 to 100" and blocks Save). Buttons: **Remove from
  Team** (left; only for a person, and only when they have no open steps here, else it is
  disabled with the title "Give their n steps to someone else first"), Cancel, Save. Esc
  cancels. Save shows "Ben Ortiz at 50% on Self-service returns" in the status line.
- **Team role** dialog (Figma `85:2978`): title "Dev 2 on Self-service returns"; the line "Not
  filled: its 4 steps are planned for whoever fills it." (filled: "Filled by Grace Liu: its
  steps are in her queue, at her capacity."); fields **Name** (rename), **Fill with** (a person,
  the existing Fill Role suggestions and matching; empty leaves it unfilled), **Capacity on this
  project** (unfilled only; hidden when filled); the same live lines as Team member. Buttons:
  **Remove Role** (left; the existing confirm "Its n tasks become yours."), Cancel, Save. Save
  sends, in this order and only what changed: rename (`role/update`), fill (`role/fill`),
  capacity (`plan/team`). The first refusal shows in the dialog and stops the rest.
- **Filling a role** (`role/fill`, unchanged route): its steps move to the person as today, so
  they join the person's queue. If the person has no team row of their own in the project, the
  role's capacity becomes theirs; either way the role's own row goes (default).
- **The Roles head button and dialog go** (Figma's head has no Roles; a role is made by typing
  a new name in Who, renamed, filled and removed in Team role) (default).
- **Head line** (Figma `82:2682`, under the title): "Ben 16 d, Dev 2 13 d, QA 13 d of work, one
  step at a time": the strip's order, people by first name, You as "You", roles by name, only
  those with open days; hidden when no one has any. It sits in its own element
  (`plan-page__work`) so 081's forecast chip can stand before it.
- **Who capacity hint** in Add Story / Edit Story: the live line under the fields gains, for
  each step with days whose Who is at less than 100%, "Build: Ben Ortiz at 50%, 4 d take 8"
  (joined with " · " after any New role line) (default).

## Data
Migration `039_plan_team.sql`:
```sql
-- Each one's capacity on a project (080-gantt-queue). No row: 100%.
CREATE TABLE plan_team (
    id          INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES notes (id),
    person_id   INTEGER REFERENCES notes (id),
    role_id     INTEGER REFERENCES plan_roles (id),
    you         INTEGER NOT NULL DEFAULT 0,          -- 1: you yourself (no note stands for you)
    capacity    INTEGER NOT NULL DEFAULT 100 CHECK (capacity BETWEEN 1 AND 100),
    CHECK ((person_id IS NOT NULL) + (role_id IS NOT NULL) + (you = 1) = 1)
);
CREATE UNIQUE INDEX plan_team_person ON plan_team (project_id, person_id) WHERE person_id IS NOT NULL;
CREATE UNIQUE INDEX plan_team_role   ON plan_team (role_id) WHERE role_id IS NOT NULL;
CREATE UNIQUE INDEX plan_team_you    ON plan_team (project_id) WHERE you = 1;
-- The first working day a step could have started had its worker been free ('' = it never
-- waited, or not worked out yet): the "waiting in the queue" span.
ALTER TABLE tasks ADD COLUMN plan_ready TEXT NOT NULL DEFAULT '';
```
- **How You is keyed** (default): `you = 1`, `person_id` and `role_id` NULL; one such row per
  project.
- **Saving 100%** deletes the row (a missing row means 100%), so the table only holds the
  exceptions (default).
- **On first start after the migration** `app.py` re-plans every live, unarchived project once
  (`reschedule_all`), since their stored dates were worked out without queues: it reads
  `schema_version` before `migrate` and runs it when that was below 39 (the merger renumbers both
  if 039 is taken).
- **Trash and restore:** nothing changes in `plan_team`. A trashed person's row and steps stay
  (their chip keeps their name, as their steps do today); restored, all is as before. A trashed
  phase's steps leave the queues (the live-phase filter) and come back with it.
- **Removing a role** (`role/remove`): its row goes with it, its steps become yours (your queue).
- **Remove from Team** deletes the person's row (refused while they have open steps here).
- **Purge:** a person purged deletes their rows in every project (their steps already become
  yours); a project purged deletes its rows (with its roles, before `plan_roles` rows go).
- **Archive:** archiving changes nothing; an archived project isn't re-planned and its team
  can't be changed.

## Scheduler
`paradigm/notes/schedule.py` (pure):
- `Piece` gains `worker: str = "you"` (`"you"`, `"person:7"`, `"role:3"`), `capacity: int = 100`
  and `rank: Tuple[int, int, int] = (0, 0, 0)` (story position, step_pos, task id).
- `work_out` becomes a list-scheduling pass (default): repeatedly, for each worker with steps
  left, its candidates are the open steps whose afters all have dates; its next time is the
  later of when it is free and the earliest a candidate can start; its choice is the best-ranked
  candidate that can start by then. The worker with the earliest next time (ties: the better
  rank) gets its choice: start = the first working day on or after max(free, ready), end = start
  + `stretched(days, capacity)` − 1 working days; it is then free the next working day. A
  piece's ready day = the first working day after its afters' latest end, else its phase's start.
  Done pieces keep their dates and are not queued.
- `Schedule` gains `ready: Dict[int, date]` (only pieces that waited: ready < start).
- New pure `stretched(days, capacity) -> int` (`ceil(days * 100 / capacity)`), exported.
- `schedule()`'s settling loop over phase starts stays.
- `reschedule_project` builds pieces with the worker (a filled role → `person:<its person>`), its
  capacity (the `plan_team` row of that person, unfilled role or You; else 100) and the rank, and
  writes `plan_ready` (`''` when the step didn't wait) with `plan_start`, `plan_end` and `due`.

## API contract
| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/plan/team | `{"project_id": 12, "person_id": 7, "capacity": 50}` or `{"project_id": 12, "role_id": 3, "capacity": 80}` or `{"project_id": 12, "you": true, "capacity": 60}`; optional `"dry_run": true` | `{"member": MEMBER, "plan_end_before": "2026-12-24", "plan_end": "2027-01-21", "saved": true}` (`saved` false on a dry run, where nothing is kept; `plan_end*`: the latest end of the project's open steps, `""` with none) | 400 `{"error": "Capacity is a whole number from 1 to 100"}`; 400 "Give one of person_id, role_id or you"; 400 "That role belongs to another project"; 400 "QA is filled by Grace Liu: set Grace Liu's capacity"; 400 "\"Acme rollout\" is archived (restore it first)"; 404 "No such project: 12" / "No such person: 7" / "No such role: 3" |
| POST | /api/plan/team/remove | `{"project_id": 12, "person_id": 7}` | `{"ok": true}` | 409 `{"error": "Ben Ortiz still has 4 steps here: give them to someone else first"}`; 400 archived; 404 no such project or person |
| GET | /api/plan | — | gains `"team": {"12": [MEMBER, ...]}` (every live project with stories, roles or team rows), and each `tasks[]` entry gains `"worker": "person:7"` and `"queued_from": "2026-12-09"` (`""` when it didn't wait) | as today |
| POST | /api/plan/role/fill | unchanged | unchanged (also moves or drops the role's team row) | unchanged |
| POST | /api/plan/role/remove | unchanged | unchanged (also drops the role's team row) | unchanged |

`MEMBER` = `{"kind": "you" | "person" | "role", "id": 7 (null for you), "name": "Ben Ortiz"
("You" for you), "capacity": 50, "steps": 4, "booked_days": 16, "work_days": 32,
"free_from": "2027-01-21" ("" with no open steps), "filled_by": {"id": 9, "name": "Grace Liu"} |
null (roles only), "roles": [3] (a person: the filled roles whose steps are in their queue; else
[])}`, in the strip's order (You, people by name, then roles by position; filled roles listed
too, with their numbers 0, so the strip can show "QA → Grace Liu"). `steps`, `booked_days`,
`work_days` (the sum of each open step's stretched days) and `free_from` count open steps in
live phases only. Every other shape is unchanged; new keys only.

Routes go in `paradigm/api/plans.py` (or a new `paradigm/api/plan_team.py` registered beside it,
to keep plans.py from growing; default: the new module).

## Files
- Backend lane: `paradigm/db/migrations/039_plan_team.sql`; `paradigm/notes/schedule.py`
  (worker, capacity, rank, list scheduling, `stretched`, `ready`); new
  `paradigm/db/plan_team_repo.py` (team rows, members with booked days and free-from, set and
  remove, the dry run: same code in a transaction rolled back by a private exception);
  `paradigm/db/plan_tasks_repo.py` (pieces with worker, capacity and rank; `plan_ready`;
  `task_dict` gains `worker` and `queued_from`; `fill_role` and `remove_role` move or drop the
  role's team row); `paradigm/db/trash_repo.py` (purge: a person's and a project's team rows);
  new `paradigm/api/plan_team.py` (or `plans.py`), and `/api/plan`'s `team`; `paradigm/app.py`
  (wiring, the one-off re-plan after 039). Tests: `tests/python/test_schedule.py` (one step at a
  time, priority order, waiting for afters, capacity rounding, two workers side by side, a
  filled role's steps in its person's queue, done steps, a stored loop), `test_plan_tasks_api.py`
  (fill moves the queue; remove role), new `tests/python/test_plan_team_api.py` (routes, errors,
  dry run keeps nothing, members, free-from), `test_migrate.py` (039), the trash purge test.
  Existing tests that expect two steps of one worker side by side are updated to the queue.
- Frontend lane: `static/js/plan/api.js` (`setCapacity`, `removeFromTeam`); `plan-model.js`
  (`plan.teamOf(projectId)`, `plan.member(projectId, kind, id)`); new
  `static/js/plan/plan-team-model.js` (pure: `memberText(member, today)`, `workLine(team)` for
  the head, `capacityText`, `capacityHint(plan, projectId, who, days)`, `memberLine(member,
  answer)` and `endLine(answer)` for the dialogs, `checkCapacity(text)`); new
  `static/js/plan/team-dialogs.js` (Team member, Team role; `rolesDialog` and its CSS leave
  `plan-task-commands.js` when nothing else calls them, `fillRoleDialog` stays if still used);
  `static/js/plan/plan-page.js` (Team strip in place of `drawRoles`, the head line, no Roles
  tool, the legend's "waiting in the queue"); `static/js/plan/plan-stories-model.js` (`stepRow`
  passes `queuedFrom` and the waited words); `static/js/gantt/gantt-view.js` (a row's
  `queued: { start, end }` drawn as the hollow span with its joining line; documented in its
  header); `static/js/plan/story-dialog.js` (the capacity hint in `live`, one line);
  `static/css/gantt.css` and the plan page's CSS (strip chips, the queued span; tokens only). Tests:
  new `tests/js/test_plan_team.js` (imported in `tests/js/index.html`), `tests/js/test_plan_stories.js`
  (queued rows), `tests/js/test_gantt_view.js` (the span), `tests/js/test_ui_labels.js` (no Roles
  button).

## Acceptance checks
On generated sample data (`--data` in a temp folder), project "Acme returns" with phase Build
from a Monday, steps Build → Test, person Ben Ortiz on the project, roles Dev 2 and QA:
1. Add US1 (Build 5 d Ben, Test 2 d QA) and US2 (Build 4 d Ben, Test 2 d QA), US1 first in
   priority. US2's Build starts the working day after US1's Build ends, not with it; a hollow
   "waiting in the queue" span runs from the phase's start to the day before US2's Build starts,
   and the legend lists "waiting in the queue".
2. QA's two Tests don't overlap either: US2's Test waits for US1's Test even though US2's Build
   ended in time.
3. Give US3 Build 3 d to Dev 2: it runs side by side with Ben's steps (another queue).
4. The Team strip shows "You …" only if you have a step, "Ben Ortiz 100% · 9 d · free from
   <day after US2 Build>", "Dev 2 100% · 3 d · free from … · not filled · Fill…" (dashed) and
   "QA 100% · 4 d · … · not filled · Fill…"; there is no Roles button in the head.
5. The head line reads "Ben 9 d, Dev 2 3 d, QA 4 d of work, one step at a time".
6. Click Ben's chip, type 50: the live line says "Ben's 2 steps (9 d of work) take 18 working
   days at 50%: free from …" (rounded per step: 5 d → 10, 4 d → 8) and the red line shows the
   plan's end moving later; nothing
   on the chart has changed yet. Cancel: still 100%. Again, Save: the bars stretch, the chip
   reads "Ben Ortiz 50% · 9 d · free from …", the status line "Ben Ortiz at 50% on Acme returns".
7. Capacity 0, 101, 33.5 or "abc" shows "Capacity is a whole number from 1 to 100" and Save is
   blocked; a 1-day step at 30% takes 4 working days.
8. Set Ben back to 100: the team row is gone (the chip says 100%) and the dates are as in check 1.
9. Fill Dev 2 with Ben (Team role → Fill with "Ben Ortiz", Save): US3's Build joins Ben's queue
   and starts after his earlier-priority steps; the Dev 2 chip becomes "Dev 2 → Ben Ortiz" and
   Ben's chip counts 12 d. Dev 2's capacity (if set before) became Ben's when he had none.
10. Rename QA to "Tester" in Team role: the step rows' role chips say Tester. Remove Role on
    Tester: its steps become yours ("You …" chip appears) and run in your queue, skipping your
    whole days off.
11. Move US2 above US1 (positions in the data, or 083's `K` once merged): Ben does US2's Build
    first.
12. Remove from Team on Ben while he has steps: the button is disabled with "Give their n steps
    to someone else first"; the route answers 409 with that message if called.
13. Mark US1's Build done: it keeps its dates and Ben's next step starts as soon as it is ready,
    not after the done one.
14. Trash phase Build: its steps leave the queues and the strip's days drop; restore: back.
15. An archived project's Team chips are disabled.
16. Add Story with Build 4 d for Ben at 50%: the live line says "Build: Ben Ortiz at 50%, 4 d
    take 8".
17. A data folder made before 039, opened: the plan's dates are worked out with the queue on
    the first start (US2's Build no longer runs beside US1's).

## Not in this feature
- One row per story with segmented bars, the People view (`v`), the sticky axis (views item,
  next batch).
- Sprints, fixed phases, overflow (phases and sprints item, next batch).
- The forecast chip and "Work ends … · Go-live …" (081), red milestones (081).
- Queues across projects; part-day capacity; capacity that changes over time.

## As built
- **Phase start and queue waits** (review fix): `phase_spans` takes the round's ready days, so a
  phase runs from its open steps' earliest **ready** day, not their earliest start. A queue wait
  never pushes a phase's start later (nor logs "Worked out from its tasks" for it); a step ready
  on the phase's start keeps its waiting span. A step with an After in another phase can still
  move the start, as before.
- **Who is on the Team strip** (review and browser fixes), narrower and wider than planned:
  only **open** steps (directly or through a filled role) or a `plan_team` row put You or a
  person on it, so done steps alone no longer do; and **every person who fills one of the
  project's roles** is on it, with 0 d when none of theirs is live, so "Dev 2 → Ben Ortiz"
  always has a Ben chip beside it (a trashed phase drops his days to 0, check 14).
- **Remove from Team gains a second refusal** on the existing `/api/plan/team/remove` route: 409
  "Grace Liu fills QA here: fill it with someone else or remove it first" (same error type as
  "still has n steps"). The dialog greys the button out with "They fill a role here: fill it
  with someone else or remove it first", from `member.roles`. No new fields; the rest of the
  contract and migration 039 are as planned. Remove from Team is offered for a person only.
- **Focus after a Team dialog** (browser fix): `teamDialog(app, project, member, { back })`
  takes a `back()` fallback; `plan-page.js` passes `focusMember(key)`, which finds the redrawn
  chip by its focus key (the chart only when the chip is gone). Save, Esc, Remove from Team and
  the Remove Role confirm's Cancel and Esc all return to the chip.
- **Wording:** the Team dialogs' line says "takes" for one step ("Dev 2's 1 step (3 d of work)
  takes 3 working days …"). The filled-role line reads "its steps are in their queue, at their
  capacity" (the app knows no pronouns), not "her".
- `formDialog` (`static/js/ui/dialog.js`) gained `suffix` (words after a box), `preview` (lines
  asked 300 ms after typing stops, the newest answer shown) and `extra.disabled`.
- `rolesDialog` and `fillRoleDialog` left `plan-task-commands.js`: nothing else calls them.
- `_write_capacity` picks a fixed (DELETE, INSERT) pair per kind from `_CAPACITY_SQL`; no SQL is
  built from strings.
