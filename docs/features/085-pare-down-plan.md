# 085 Pare down the plan

Status: built (2026-11-30)
Backlog item: "Pare down the plan: a project's Gantt goes back to a bar per phase and a diamond per
milestone that I drag to move. Stories, steps, waits, Paste Stories and its AI prompt, Edit
Story, the Team strip and capacity, the queue, the forecast, Scope Finalized and Scope Creep
all go, and so do day lengths on tasks. Tasks that were steps stay as ordinary tasks.
A migration drops the tables and columns they used."
Decided with Tyson: 2026-11-30
Lanes: backend, frontend (integrate: yes, since routes and the /api/plan and /api/tasks shapes shrink)
Migration: 040_pare_down_plan.sql. Spec file: docs/features/085-pare-down-plan.md

## Context
Paradigm is for managing Tyson and his team, not for running projects; other tools do that
(Tyson, 2026-11-30: "I need this to just be a way to manage myself and my team"). This is the first of three pare-down items. It removes the layer that
features 061, 072, 076 and 080–084 built on the Gantt. Baselines, Date History and the status
log stay for now: the next two backlog items remove them.

## What it does
**The project Gantt (`&plan`, `g p`)** goes back to how it was before 061, keeping 062's chart
chrome (one today line, full width with sideways scroll, the Date History modal, the dashed
first-planned mark):
- One row per phase in date order, its bar from start to end, its milestones as diamonds on it.
  The last row holds the project's own milestones and the Due diamond. Each label keeps its slip
  ("+9 d, moved 3×") and its second line ("done" / "n d of slack left").
- **No task or story rows at all.** Tasks under a phase are never drawn.
- Drag a bar to move it, drag either end to resize it, drag a diamond to move it.
- The head keeps + Phase and + Milestone. Removed from the head: Add Story, Paste Stories, Plan
  Settings, the Scope Finalized switch, the Scope Creep button, the forecast chip, the "Work ends"
  line and the Team strip.
- The legend keeps Bar, First Planned, Today and Due. Queued, Task and Role go.
- Keys kept: `e` Edit Dates…, `t` Date History, Space marks a milestone done, `p` / `m` new
  phase or milestone, Enter opens the note window. Keys removed: `E`, `J`, `K`, `c`, `P`, and
  `e`'s step-row meaning. `:scope` leaves the palette. The hint bar loses "a story".
- No red "missed" diamonds and no "missed target" line, on the project chart, the area chart or
  Portfolio. The older red outline on a late or keeps-slipping milestone stays.

**Every date move is logged, as before 061.** Without Scope Finalized there is no "still
planning" period in which moves carry the baseline. The "Scope not finalized…" notice in Date
History and in Edit Dates goes.

**Phases keep the dates they have and no longer follow their tasks.** Moving a phase to another
project carries nothing extra along. Holidays, time off, done tasks and follow-ups no longer
replan anything.

**The project head's DUE fact** goes back to "—" when no Due is set. The "~ … (forecast)" text
goes.

**Tasks everywhere** (Today, the Week tray, the task page and every task list) lose the
"US1 · Build" chip. The "my lists show only my steps" filter goes, because nothing is assigned
outside delegation any more.

**Plan templates:** a template task is a plain task again. Its dialog loses Length, Who and
After, and its line loses "· 3 d · Dev 1 · after X". Applying a template makes phases,
milestones and plain tasks (and subtasks), as before 061.

**Kept as they are:** the Phases strip, the phase dashboard, Portfolio, the area chart (a bar
per project), and a new phase starting on the next working day and running 10 working days (084).

## What happens to existing data (migration 040)
In this order, inside the migration's one transaction:
1. **Step tasks become ordinary tasks on their phase note.** They are already on it.
   - Title: when a story has more than one step, each step task's title gets " · {step}"
     ("Request form · Build", "Request form · Test"). A one-step story's task keeps its title.
   - The story's text and acceptance criteria go at the top of its first step task's notes,
     under "Story:" and "Acceptance criteria:" lines, above any notes it had.
   - Open tasks with a length (`plan_days` set) lose the due date the scheduler wrote. Done
     tasks keep everything.
2. **Who becomes delegation.** A task assigned to a person (`assignee_id`), or to a role filled by
   a person, becomes delegated to them (`delegate_id`, no follow-up day), unless it was already
   delegated. A task for an unfilled role, or for you, is simply yours.
3. **Drops, in an order the foreign keys allow** (checked on SQLite: `DROP TABLE` with rows still
   pointing at it fails while foreign keys are on):
   - `plan_story_waits`;
   - the `tasks` columns `story_id`, `step`, `step_pos`, `plan_days`, `assignee_id`,
     `plan_role_id`, `plan_after_id`, `plan_start`, `plan_end`, `plan_ready`;
   - `plan_team` (and its three indexes);
   - `plan_roles`, `plan_stories`, `plan_settings`;
   - the `plan_item_tasks` columns `plan_days`, `role_name`, `after_task_id`;
   - `notes.scope_final_day`.
   
   `DROP COLUMN` follows 029's precedent: Python 3.11 bundles SQLite 3.35 or later, and no
   index, trigger or view uses these columns.
4. `schedule_changes` rows with the reason "Worked out from its tasks" stay as history.

Trash, restore, archive and purge: no plan-layer rows are left to clean. Purge loses its story,
role and team steps.

## API contract
**Removed routes** (they answer 404):
- `/api/plan/scope`, `/api/plan/scope-creep`
- `/api/plan/story/create|update|remove|move|paste`, `/api/plan/settings`
- `/api/plan/task/update`, `/api/plan/role/create|update|fill|remove`
- `/api/plan/team`, `/api/plan/team/remove`

**Changed:**

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| GET | /api/plan | – | `{"phases":[{"id","start","end","baseline_start","baseline_end","done_day","tasks_done","tasks_total"}], "milestones":[{"id","day","baseline_day","done_day"}], "changes":[…unchanged], "applied":[…unchanged], "holidays":[…unchanged]}`. No more `tasks`, `roles`, `scope`, `stories`, `next_codes`, `settings` or `team`. | unchanged |
| GET | /api/tasks | – | each task loses `story_id`, `step` and `mine` | unchanged |
| POST | /api/plan_template/task, /api/plan_template/task/update | no `plan_days`, `role_name` or `after_task_id` (ignored if sent) | template task without those three fields | unchanged |

Every other plan route (`/api/phase/*`, `/api/milestone/*`, `/api/plan/dates`,
`/api/plan_template/*`) is unchanged, except that `/api/plan/dates` always logs the move.

## Files
**Backend lane** (`paradigm/`, `tests/python/`):
- **Delete:**
  - `api/plan_team.py`
  - `db/plan_tasks_repo.py`, `plan_stories_repo.py`, `plan_steps.py`, `plan_team_repo.py`, `story_paste_repo.py`
  - `notes/schedule.py`, `stories.py`, `story_paste.py`, `scope_creep.py`
- **Trim:**
  - `app.py`: wiring, the replan and phase_moved injections, `QUEUES_SCHEMA` and
    `replan_for_queues`. The last one must go, because it would read the dropped columns.
  - `api/plans.py`: routes, `_answer` error types, template fields, docstring.
  - `db/plan_repo.py`: scope, `replan`, the not-logged branch of `write_dates`, `_rebaseline` and friends.
  - `db/plan_templates_repo.py` and `db/plan_blocks.py`: the three template fields, roles and afters.
  - The replan hooks in `db/tasks_repo.py`, `notes_repo.py`, `follow_ups_repo.py`, `time_repo.py` and `trash_repo.py`.
  - `tasks_repo._task`: drop `story_id`, `step` and `mine`.
  - `api/answers.py`'s error `details`: keep only if something still uses it.
- **Migration:** `db/migrations/040_pare_down_plan.sql`.
- **Tests:**
  - Delete `test_schedule`, `test_stories`, `test_story_paste`, `test_story_paste_api`,
    `test_plan_stories_api`, `test_plan_tasks_api`, `test_plan_team_api`, `test_scope_creep`,
    `test_scope_creep_api` and `test_plan_scope_api`.
  - Trim `test_plans`, `test_plans_api`, `test_trash_repo`, `test_migrate` (remove the 036/037/039
    data tests that read dropped columns) and `test_app` (`QueuesReplanTest`).
  - Add a 040 migration test that builds a database at version 39 with a two-step story, a
    one-step story, an assignee, a filled role and an unfilled role, then checks every
    conversion rule above.

**Frontend lane** (`static/`, `tests/js/`):
- **Delete:** `plan/paste-dialog.js`, `paste-model.js`, `story-dialog.js`,
  `plan-settings-dialog.js`, `team-dialogs.js`, `plan-team-model.js`, `plan-stories-model.js`,
  `plan-task-commands.js`, `plan-tasks-model.js`, `forecast-model.js`, `scope-creep-dialog.js`
  and `scope-creep-model.js`.
- **Trim:**
  - `plan/plan-page.js`, `plan-rows.js`, `plan-model.js`, `plan-commands.js` (drop `setScopeFinal`
    and the `movesLogged` branches), `history-dialog.js` (the notice), `template-page.js` and `api.js`.
  - `gantt/gantt-view.js` (task and story rows, elbows, queued spans, lines, the context menu,
    the name link, missed), `gantt-model.js` and `gantt-keys.js`.
  - `layout/view-keys.js`.
  - The step chip and `isMine` in `hubs/hub-sections.js`, `today/today-model.js`,
    `today-page.js`, `week/tray-model.js`, `calendar/task-sidebar.js`,
    `tasks/task-page-model.js` and `tasks-model.js`.
  - The forecast in `hubs/dash-head.js` and `project-facts.js`.
  - `:scope` in `notes/commands.js`, and the `scopeCreep` hook in `main.js`.
- **CSS:** remove the rules listed for the removed parts in `css/dash-head.css`, `css/gantt.css` and `css/ui.css`.
- **Dialog features only the removed dialogs used:** `ui/dialog.js`'s `chips`, `row`, `suffix`,
  `preview`, `subtitle` and `wide`, and `ui/chip-picker.js`. These go only after a grep shows
  nothing else uses them.
- **Tests:**
  - Delete `test_paste_stories`, `test_plan_forecast`, `test_plan_stories`, `test_plan_team`,
    `test_scope_creep` and `test_plan_tasks`, along with their imports in `tests/js/index.html`.
    First move `test_plan_tasks`'s "a redraw keeps the focus on the tool button" test into
    `test_gantt_view`.
  - Trim `test_gantt_view`, `test_plans`, `test_key_hints`, `test_ui_labels`, `test_history`, and
    `test_ui` if the dialog features go.

**Docs step:**
- `docs/spec/tasks.md`: rewrite the Plan bullet, and delete the Gantt scheduling, stories, queue,
  Scope Finalized, Scope Creep and forecast bullets. Move the rules "slips count working days"
  and "/api/plan sends holidays" into Plan.
- `docs/spec/hubs.md`: the DUE fact, scheduled template tasks, the Gantt chart and Date History passages.
- The `paradigm/CLAUDE.md` and `static/CLAUDE.md` layouts.
- A "Removed by 085 (2026-11-30)" line under the status of specs 061, 072, 076, 080, 081, 082
  and 083.

## Acceptance checks
1. A project with phases, milestones and a Due opens on `g p`. Its chart shows only phase rows and
   the Milestones row with the Due diamond: no task or story rows. The head has + Phase and
   + Milestone and none of the removed controls. The legend shows Bar, First Planned, Today and Due.
2. Dragging a phase bar, each of its ends and a milestone's diamond saves the new dates. Date
   History lists each move, even on a project that was never finalized, with no "Scope not
   finalized" notice. Edit Dates… (`e`) does the same.
3. On the Gantt, `P`, `J`, `K`, `E` and `c` do nothing. `:scope` is not in the palette, and the
   hint bar has no "a story".
4. A project with no Due shows DUE "—" in its head facts, never "(forecast)".
5. Today, the Week tray, a project's Tasks and a task page show no "US1 · Build" chip. A task
   delegated to someone is in Waiting On, not in Today's Up Next.
6. In a plan template, the task dialog has no Length, Who or After, and task lines carry no
   "· n d". Applying the template to a project makes its phases, milestones and tasks, with no error.
7. The area chart and Portfolio draw a bar per project with no red "missed" diamonds.
8. The Phases strip, the phase dashboard (Tasks done/total, ‹ ›, Mark Phase Done) and + Phase
   (starts on the next working day and runs 10 working days) work as before.
9. With a project that has phases: adding a holiday, adding time off, marking a task done,
   closing a follow-up, moving a phase to another project, and trashing, restoring and purging
   the project all succeed without errors, and the phase dates don't change.
10. Every removed route answers 404. `GET /api/plan` has only the five keys, and `/api/tasks`
    rows have no `story_id`, `step` or `mine`.
11. Migration 040 on a version-39 database (Python test): a two-step story's tasks are titled
    "… · Build" and "… · Test". The first step's notes start with the story text and criteria. An
    open step task has no due date, and a done one keeps its due. The assignee and the filled
    role become `delegate_id`; the unfilled role and you give no delegate. An already-delegated
    task keeps its delegate. All the dropped tables and columns are gone. A trashed phase's
    step tasks are converted too.
12. `python3 tools/pipeline_gate.py` passes: no import of a deleted module anywhere, and every
    JS test file is imported.

## Not in this feature
- Baselines, slip text, Why It Moved, Date History and `schedule_changes`: the next backlog item.
- The status log, health and Weekly Digest: the item after that.
- Generic helpers born in these features that something else now uses (`dialog.js`'s `extra`
  button, task-list `J`/`K` on subtasks): kept.
- The Figma frames for the removed views stay in Figma, untouched.

## Design decisions
1. **Step tasks' titles:** when a story had more than one step, each step task's title gets
   " · {step}" so they are not duplicates (default, approved by Tyson, 2026-11-30).
2. **Story text and acceptance criteria:** kept, at the top of the story's first step task's
   notes (default, approved by Tyson, 2026-11-30).
3. **Due dates the scheduler wrote on open step tasks:** cleared. They were never chosen, and
   left in place they would show the tasks as late in Today (default, approved by Tyson, 2026-11-30).
4. **Who:** a task assigned to a person (directly or through a filled role) becomes delegated to
   them with no follow-up day, so it shows in Waiting On and on their page (default, approved by Tyson, 2026-11-30).
5. **Every date move is logged from the start, as before 061** (default, approved by Tyson, 2026-11-30). The next item removes
   logging anyway.
6. **Phase bar ends:** both ends still resize as well as move, as before 061 (default, approved by Tyson, 2026-11-30).
7. **Dialog features only the removed dialogs used** (`chips`, `chip-picker.js`, `row`,
   `suffix`, `preview`, `subtitle`, `wide`): removed once a grep shows nothing else uses them (default, approved by Tyson, 2026-11-30).

## Verification
- `python3 tools/pipeline_gate.py` (Python and JS tests, the 3.11 syntax check, imports, migrations).
- The browser check (`tools/browser_drive.py`) on sample data in a temporary `--data` folder,
  walking checks 1 to 10.
- Check 11 is covered by the 040 migration test in `tests/python/test_migrate.py`.

## As built
- Built as planned: the routes, modules, tests and CSS listed above are gone, and migration
  040 converts and drops as described (its test is
  `test_paring_down_the_plan_keeps_step_tasks_as_ordinary_tasks` in `tests/python/test_migrate.py`).
  The API contract is as specified: `/api/plan` sends only phases, milestones, changes,
  applied and holidays, and `/api/plan/dates` always logs.
- The dialog features only the removed dialogs used went, after a grep: `dialog.js`'s `chips`,
  `row` / `rowLabel`, `suffix`, `width`, `after`, `below`, `heading`, `preview`, `subtitle`
  and `wide`, and `ui/chip-picker.js`. `extra` and `KEEP_OPEN` stay.
- `api/answers.py` no longer sends an error's `details` dict: nothing left used it.
- Added in fix round 1 (browser check): a drag on the Gantt now makes the dragged row the chosen
  one before the drop is saved, so `e` or `t` right after a drag acts on that row (it stayed
  on the old row before, already so before this feature). `GanttView.startDrag`; JS test "a
  drag on a bar chooses its row before the drop is reported".
- Kept as it was, by design: a drag that moves only a start earlier saves without asking why
  (only a later end or milestone day asks, as before 061); it is still logged.
- Seen in the browser check, not this feature's: Esc on the note menu's Move to Trash… dialog
  sends the focus to the sections list, not the crumb button. A candidate backlog item.
