# 076 Gantt stories (the foundation)

Status: built (2026-11-29)
Removed by 085 (2026-11-30): the plan was pared down; see docs/features/085-pare-down-plan.md.
Backlog item: "Gantt stories: a user story is the thing planned on the Gantt. It has an ID (US1), a title, its story text ("As a … I want … so that …") and acceptance criteria (in its notes), and a place in the project's priority order. Its steps come from the project's step list: Build → Test by default, which a project setting can change (e.g. Design → Build → Review → Test). A step with 0 days is skipped. Each step is a task with its days and who (you, a person or a role), so it still shows in task lists and on the task page. A story's steps follow each other, and a story can wait for one or more other stories. Today's scheduled tasks become one-step stories, and Add Task becomes Add Story. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: backend, frontend
Migration: 037_gantt_stories.sql (the merger renumbers it after 073's 037)
Figma (Gantt redesign rows, Figma wins): Stories view `82:2682` (note `82:2982`), Edit Story
`85:2849` (note `85:2914`), Plan Settings `85:2919` (note `85:2958`).

## Scope (Tyson, 2026-11-29: foundation only)
This feature builds what the seven later Gantt items stand on: stories, steps, waits, the project
step list, the scheduler change, the migration, the API, **Add Story** and the steps part of
**Plan Settings**. The chart still draws **one row per step**. Left to later items: Edit Story's
full form with Delete and `J`/`K` priority (Edit Story item), one-bar Stories rows and the People
view (views item), the Team strip and capacity (queue item), sprints and fixed phases, the
forecast, paste.

## What it does
- **A story** belongs to a project and sits in one of its phases. It has:
  - an **ID** like `US1` — unique in the project, editable; a new story gets `US<n+1>` where n is
    the highest number among the project's `US<number>` IDs;
  - a **title**;
  - **story text** ("As a … I want … so that …") and **acceptance criteria**, both plain text
    (Markdown allowed), empty allowed;
  - a **place in the project's priority order** (`position`; a new story goes last). Nothing in
    this feature changes it except order of creation and the migration; `J`/`K` come later.
  - **steps** from the project's step list. Each step with days > 0 is a **task** in the story's
    phase: title = the story's title, `step` = the step's name, days and **Who** (You, a project
    person, a role, or a new role — the existing Who choices). A step with 0 days makes no task.
  - **waits for**: zero or more other stories in the same project. A loop is refused ("That would
    make a loop: …", the existing `LOOP_MESSAGE` style).
- **Scheduling:** a story's steps follow each other in step-list order; its first step starts
  after the last step of every story it waits for has ended (and not before its phase's start, as
  today). Everything else is as today: working days, holidays, my time off for my own steps,
  phases stretch to their tasks, steps still run in parallel (the queue is a later item).
- **Step tasks are ordinary tasks**: they open their task page (Enter, `t`), they can be ticked
  done, they keep subtasks and notes. The task page shows a chip "US1 · Build" in its head.
- **My lists show only my steps** (Tyson, 2026-11-29): Today, the Week tray and the open-task
  lists (`openTasks` in `tasks-model.js`) leave out tasks whose `mine` is false — a step (or old
  scheduled task) given to a person (`assignee_id`) or to a role (`plan_role_id`). They still show
  on the Gantt, the task page and the phase's and project's Tasks cards.
- **Add Story** replaces Add Task: the head button "Add Story" and `a` on the Gantt. With no phase
  yet it says what it said before for Add Task (the "opens Add Phase" fix is the Small fixes item).
  The form follows Edit Story (`85:2849`) minus Delete and minus anything about sprints/queue:
  ID (prefilled), Title, Phase (the chosen row's phase or the first), one row per project step
  (`<step> · [days] · [Who]`, days default 0 except the first step's default 1), Waits For (a
  multi-select of the project's other stories, shown as "US3 Title"), Story Text, Acceptance
  Criteria. Save makes the story; the chart re-plans.
- **Editing in this feature:** `e` on a step row keeps today's Edit Task dialog for that one step
  (days, Who). The story's own fields can be edited through the same Add Story form opened as
  "Edit Story" from the step row's menu or `E` — no Delete. (The full Edit Story item later adds
  Delete, `J`/`K` and the click on the name.)
- **Plan Settings** (head button, frame `85:2919`, steps part only): the project's step list as
  rows you can add, rename, remove and reorder (↑ ↓ buttons). Default for every project: Build,
  Test. Removing a step that stories use is refused: "Used by US1, US4 — move their days to 0
  first." Renaming a step renames it on every step task of the project. The sprints controls of the
  frame are not built (a later item).
- **Rows:** one per step, as today's task rows, titled "US1 Request form · Build". After elbows go
  from a step to the next step of the same story and from a waited-for story's last step to the
  story's first step.
- **Templates:** applying a plan template makes one-step stories from its scheduled tasks (step =
  the project's first step); saving a plan as a template saves each step task as a template task,
  as today (template stories come later).

## Data
Migration `037_gantt_stories.sql`:
```sql
CREATE TABLE plan_stories (
    id          INTEGER PRIMARY KEY,
    project_id  INTEGER NOT NULL REFERENCES notes (id),
    phase_id    INTEGER NOT NULL REFERENCES notes (id),
    code        TEXT    NOT NULL,
    title       TEXT    NOT NULL,
    story_text  TEXT    NOT NULL DEFAULT '',
    criteria    TEXT    NOT NULL DEFAULT '',
    position    INTEGER NOT NULL DEFAULT 0,
    UNIQUE (project_id, code)
);
CREATE TABLE plan_story_waits (
    story_id     INTEGER NOT NULL REFERENCES plan_stories (id),
    waits_for_id INTEGER NOT NULL REFERENCES plan_stories (id),
    PRIMARY KEY (story_id, waits_for_id)
);
CREATE TABLE plan_settings (
    project_id  INTEGER PRIMARY KEY REFERENCES notes (id),
    steps       TEXT NOT NULL DEFAULT 'Build
Test'                     -- newline-separated step names, in order
);
ALTER TABLE tasks ADD COLUMN story_id INTEGER REFERENCES plan_stories (id);
ALTER TABLE tasks ADD COLUMN step     TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN step_pos INTEGER NOT NULL DEFAULT 0;
```
Then, in pure SQL, every existing scheduled task (`plan_days IS NOT NULL`, top-level, on a phase
note — trashed phases included) becomes a one-step story:
- `plan_stories.id` = the task's id; `project_id` = the phase's parent; `phase_id` = the task's
  `note_id`; `title` = the task's title; `code` = `'US' || ROW_NUMBER() OVER (PARTITION BY
  project ORDER BY plan_start, id)`; `position` = the same number.
- `tasks.story_id = id`, `step = 'Build'` (the default list's first step — Tyson, 2026-11-29:
  the project's first step), `step_pos = 0`.
- `plan_after_id` → a `plan_story_waits` row when both ends became stories. `plan_after_id` is
  then left unused (kept as a column; no code reads it).
- No `plan_settings` rows are inserted; a missing row means the default `Build\nTest`.

Trash, restore and purge: stories follow their phase. Trashing a phase hides its stories (the
existing live-phase filter); purging deletes the stories, their waits (both directions) and the
step tasks as today. Removing a step task (task remove) leaves the story; a story with no step
tasks stays and shows a single placeholder row "US1 Title · no steps" (so it isn't lost).
Done: a story is done when all its step tasks are done (derived, not stored).

## API contract
All under `paradigm/api/plans.py`. Who fields per step are exactly today's task fields
(`assignee_id` | `role_id` | `role_name`, none = You).

| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/plan/story/create | `{"phase_id": 40, "title": "Request form", "code?": "US9", "story_text?": "", "criteria?": "", "steps": [{"step": "Build", "days": 3, "assignee_id?": 7, "role_id?": 2, "role_name?": "QA"}], "waits_for?": [41, 42]}` | `{"story": STORY}` | 400 bad/empty title, bad days (0–260), unknown step name, bad phase; 409 code taken (`{"error": "US9 is already used"}`), loop (`LOOP_MESSAGE`) |
| POST | /api/plan/story/update | `{"id": 43, ...same fields, all optional except id}` | `{"story": STORY}` | 400, 404, 409 as above |
| POST | /api/plan/story/remove | `{"id": 43}` | `{"ok": true}` (step tasks go to the Trash with the existing task-remove path) | 404 |
| POST | /api/plan/settings | `{"project_id": 12, "steps": ["Design", "Build", "Test"]}` (a rename is sent as `{"rename": {"from": "Build", "to": "Develop"}}` alongside or alone) | `{"settings": {"project_id": 12, "steps": ["Design", "Build", "Test"]}}` | 400 empty list, blank or duplicate names (case-insensitive), >12 steps or a name >40 chars; 409 removing a used step (`{"error": "Used by US1, US4 — move their days to 0 first."}`) |
| GET | /api/plan | — | gains `"stories": [STORY...]`, `"settings": {"<project_id>": ["Build", "Test"]}` (every project with a plan), and each `tasks[]` entry gains `story_id`, `step`, `step_pos` | as today |
| GET | /api/tasks | — | each task gains `story_id` (or null), `step` (`""`), `mine` (bool: false when `assignee_id` or `plan_role_id` is set) | as today |

`STORY` = `{"id", "project_id", "phase_id", "code", "title", "story_text", "criteria",
"position", "waits_for": [ids], "steps": [{"task_id", "step", "step_pos", "days", "assignee_id",
"role_id", "role_name", "start", "end", "done"}], "start", "end", "done"}`.

`story/update` with `steps` replaces the set: a step whose name already has a task keeps that task
(its id, notes, subtasks, done) with new days/Who; a step now at 0 days sends its task to the
Trash; a new step makes a task. Changing `phase_id` moves every step task's `note_id` too.

Retired: `POST /api/plan/task/create` and `POST /api/plan/task/unplan` (remove routes and
callers). Kept: `POST /api/plan/task/update` for one step's days and Who (no `after_id` any more;
sending it is a 400). Role routes are unchanged.

## Scheduler
`paradigm/notes/schedule.py`: `Piece.after_id` becomes `after_ids: Tuple[int, ...]`; a piece
starts after the latest end among its afters. The repository builds pieces: each step's afters =
the previous step task of its story (by `step_pos`), and a story's first step's afters = the last
step task of each story it waits for. `would_loop` becomes a check over the stories' waits graph
(`would_loop(waits: Mapping[int, Collection[int]], story_id, waits_for) -> bool`). Everything else
(`work_out`, `phase_spans`, settling loop, `clean_plan_days` now allowing 0 for steps — 0 means
"no task", so a stored task still has days ≥ 1) stays.

## Files
- Backend lane: `paradigm/db/migrations/037_gantt_stories.sql`; new
  `paradigm/db/plan_stories_repo.py` (stories, waits, settings, step tasks) or a split of
  `plan_tasks_repo.py` so no file grows into a god file; `paradigm/notes/schedule.py`;
  `paradigm/db/plan_tasks_repo.py` (pieces from stories, reschedule); `paradigm/db/plan_templates_repo.py`
  (apply makes one-step stories); `paradigm/db/tasks_repo.py` (`/api/tasks` fields `story_id`,
  `step`, `mine`); `paradigm/db/trash_repo.py` (purge); `paradigm/api/plans.py`; `paradigm/app.py`
  wiring. Tests: `tests/python/test_schedule.py`, `test_plan_tasks_api.py`,
  `test_plan_scope_api.py`, `test_migrate.py` (the 037 migration of old scheduled tasks, waits,
  codes), new `tests/python/test_plan_stories_api.py`.
- Frontend lane: `static/js/plan/api.js`, `static/js/plan/plan-model.js` (stories, settings),
  `static/js/plan/plan-tasks-model.js` (rows "US1 Title · Build", elbows from step afters and
  waits), `static/js/plan/plan-task-commands.js` (Add Story / Edit Story form, Plan Settings
  dialog; maybe split into `plan/story-dialog.js` and `plan/plan-settings-dialog.js`),
  `static/js/plan/plan-page.js` (head: Add Story, Plan Settings), `static/js/gantt/gantt-keys.js`
  (`a` Add Story help, `E` Edit Story), the template page if it calls retired routes, the "mine"
  filters in `static/js/today/today-model.js`, `static/js/week/tray-model.js`,
  `static/js/tasks/tasks-model.js`, the task page head chip. Tests: `tests/js/test_plan_tasks.js`,
  `tests/js/test_plans.js`, `tests/js/test_ui_labels.js`, `tests/js/test_key_hints.js`, new
  `tests/js/test_plan_stories.js` (imported in `tests/js/index.html`).

## Acceptance checks
1. On a sample data folder made before this migration (with scheduled tasks and one After), start
   the app: the Gantt shows each old task as "US<n> <title> · Build" with the same dates; the After
   elbow is still drawn.
2. Add Story (`a`) in a phase: title "Request form", Build 3 days You, Test 2 days role QA. Two
   rows appear, Test starting the working day after Build ends.
3. Add a second story that waits for the first: its first step starts after the first story's
   Test ends.
4. Making the first story wait for the second is refused with the loop message.
5. A step with 0 days makes no row.
6. Plan Settings: change the list to Design → Build → Review → Test; Add Story shows four step
   rows. Removing Build (used) is refused with "Used by US1 …".
7. Today and the Week tray list my Build step but not QA's Test step; the phase's Tasks card on
   the phase dashboard lists both.
8. Enter on a step row opens its task page with a "US1 · Build" chip; ticking it done there marks
   the row done on the Gantt.
9. Edit Story (`E` on a step row) changes the title; both step rows show the new title.
10. Applying a plan template makes one-step stories.
11. The labels and key-hints tests pass with "Add Story" and the new keys.

## Not in this feature
- Delete Story in the form, `J`/`K` priority, click-on-name to edit (Edit Story item).
- One row per story with segmented bars; People view; sticky axis (views item).
- One step at a time per person, capacity, Team strip (queue and capacity item).
- Fixed phases, sprints and their settings (phases and sprints item).
- Forecast head (forecast item). Paste and the AI prompt (paste item).
- Add Story with no phase opening Add Phase, Sunday start, New role wording (small fixes item).

## As built
- **Waits For** is a checkbox per other story ("US3 Title"), not a multi-select; `formDialog`
  (`static/js/ui/dialog.js`) gained a `checks` field type and side-by-side `row` fields for the
  step rows.
- **Plan Settings** saves each change at once (as Roles does): a row per step with ↑ ↓,
  Rename… (its own small dialog) and Remove, an Add Step box, Close. The last step can't be
  removed.
- **Edit Task** (`e` on a step row) has only Length and Who, with Remove (the task goes, the
  story stays); `POST /api/plan/task/update` refuses `title` as well as `after_id` (400): both
  are the story's.
- **The prefilled ID** is a guess, since the browser never gets stories in trashed phases: left
  as it is, Add Story sends no `code` and the server picks the next free US number (counting
  trashed ones); a typed ID is sent. The status line uses the code the server returns.
- **Hidden waits:** Edit Story sends `waits_for` only when the ticked boxes differ from the
  story's visible waits, so a wait on a story in a trashed phase survives. Changing Waits For
  while one exists is refused in the form: "This story also waits for a story in a trashed
  phase: restore that phase to change Waits For".
- **A step's menu:** a right-click (or the context-menu key) on a step row's label opens a menu
  with "Edit Story…" (`GanttView`'s new `onMenu`); other rows keep the browser's menu. Not on
  archived projects.
- **Removing a used step** counts every story of the project, those in trashed phases too.
- **Moving a phase to another project** (not in the plan): `NoteRepository` takes an injected
  `phase_moved` hook, wired to `plan_stories_repo.follow_phase`, run in the move's transaction.
  The phase's stories go to the new project, last in its priority; an ID that clashes there
  (case-insensitive) becomes its next US number; waits across the two projects are dropped,
  waits inside the phase kept; steps the new list lacks are added to its end (a case-only
  difference takes the new project's spelling) and every step's place follows the new list;
  the tasks get the new project's role of the same name, made if needed; both projects re-plan
  unless trashed or archived.
- **The template page** keeps `a` as + Task (its action is now `addStory`); its `?` list leaves
  out `E` as well as `t`.
- Pure helpers live in `paradigm/notes/stories.py` (codes, texts, step lists) and the step-list
  reading in `paradigm/db/plan_steps.py`, beside `plan_stories_repo.py`. Tests: also
  `tests/python/test_stories.py`.
