# 086 No status log, phases or Gantt

Status: built (2026-12-03)
Backlog item: "No status log: Log Status, the health chip, "Where I Am", an area's Health and Latest Status columns, its Status tab and Weekly Digest, and History's Status tab go. A migration drops status_logs." + "No phases or Gantt: phases, the phase dashboard, milestones, the project's Gantt and everything built on them (the Phases strip, Portfolio, phase templates and keys) go. Tasks that sat under a phase stay as ordinary tasks of the project. A migration drops what they used."
Decided with Tyson: 2026-12-03
Lanes: backend, frontend
Migration: 041_no_status_phases.sql

Both items are built as one feature because they edit the same code: the project and area heads,
the area's Projects columns, History, Today, the landing pages, and the next migration number
(Tyson, 2026-12-03). Background: Paradigm manages Tyson and his team, not projects (scope
pare-down, 2026-11-30). Feature 085 already removed stories, steps, the queue, the forecast and
the Gantt's extra columns. This feature removes the rest of the plan layer and the status log.

## What it does
Each of these goes from every view, key, command, menu, palette entry, `?` help, hint bar and
doc.

**Status log**
- Log Status… and Log Area Status…: the `S` key on dashboards, `:log[!]`, the `\` menu's `l`,
  and the note-menu item.
- The health chip and status line in the project head: tone, text, age, "No status yet · S to
  log" and the Log Status button.
- The area head's health badge, "No update for n d", "No status logged yet", Log Area Status
  and Copy Weekly Digest.
- Where I Am, the area's Status tab, Weekly Digest, and the status history dialog.
- The Health, Latest Status and Updated columns, and the most-at-risk-first sort:
  - in the area's Projects table (`PROJECT_CELLS`);
  - on the Projects and Areas landing pages. Their sort becomes the order they had before health
    existed: by title, with on-hold projects last as now.
- In History's Everything: the status rows. History has no Status tab, so its tabs `1`–`5`
  are unchanged.
- On Today: the "Log Status" suggestion, and the Projects card's latest status. The card keeps
  each project's title and open-task count.
- The Live context column's health dot and word.
- Kept: the project Outcome line (075). It is now always on its own line under the title; the
  rule that let it share a line with the status goes. Active / On Hold (`PROJECT_STATUSES`) stays.

**Phases, milestones, Gantt, plan templates**
- The plan page and Gantt: `gp` / `g p`, `:plan`, the Gantt keys, date history (`t`), Edit
  dates… with its preview, and slip text.
- Phases:
  - the Phases strip on the project page;
  - the phase dashboard and its keys `c`, `[` and `]`;
  - `:phase`;
  - the note-menu items Make It a Phase… and Make It a Plain Note;
  - the kind ▾ phase option;
  - Esc from a phase to its project;
  - the "Build · …" phase prefix on task meta.
- Milestones:
  - the NEXT MILESTONE fact;
  - History's milestone rows;
  - the Week's ◆ milestone chips in the day's due strip;
  - the "Milestone:" hub line;
  - Space (milestone reached) on the Gantt.
- Portfolio: the area's wide card goes back to a plain Projects card with no tabs, keeping its
  set height and scrolling inside.
- Plan templates:
  - plan blocks (template inside template) and Note from template on apply;
  - the `template` page view (`template-page.js`);
  - the Templates area's Plan Templates lane, "+ Plan Template", and "used by n plan items" on
    text templates;
  - the "Delete plan template" and "Used as a block in…" refusals;
  - the head line "Area · every text and plan template lives here", which becomes
    "Area · every text template lives here".
- The Templates area stays as the home of text templates. Insert Template… and `:template` work
  as before. The area can't be trashed while it holds text templates.
- `addDays`, `daysBetween` and `shortDay` move out of `static/js/plan/plan-model.js` into a
  small date module (`static/js/ui/days.js` or similar) before `static/js/plan/` is deleted. Six
  modules import them.
- The `portfolio` and `status` icons leave `static/js/ui/icons.js`. `tests/CLAUDE.md`'s icon
  count is updated.
- Kept: the Mermaid "gantt" diagram type (`diagrams/*`), the "capture phase" event comments, and
  text templates (`paradigm/templates/fill.py` and `note_templates`).

## Data
Migration `041_no_status_phases.sql`, in this order:
1. **Tasks.** Every task on a phase note or a milestone note (removed ones too) moves to that
   phase's project. A milestone may sit under a phase, so its project is its grandparent. Moved
   tasks take positions after the project's existing tasks, keeping their order. Subtasks move
   with their parents, so `parent_id` stays on the same note.
2. **Notes under a phase** (meetings, decisions, questions, milestones' siblings, plain notes,
   and files linked to the phase through `parent_id` children) move to the project
   (`parent_id` = the phase's parent).
   - A plain note (`title_shared = 0`) whose title clashes, case-insensitively, with a live
     sibling under the project is renamed with " (2)", or " (3)" and so on, so it meets the
     `notes_sibling_title` unique index.
   - Records with `title_shared = 1` need no rename.
3. **The phase and milestone notes**, now childless, are deleted the way the app deletes a note:
   they go to the Trash. The backend lane reads `trash_repo.py` and mirrors exactly how a delete
   marks a note (`deleted_at` and any trash-root marker), in SQL. A restore brings one back as a
   plain note. Purging it clears its links, images and sources as for any note. (Tyson chose to
   delete them, 2026-12-03; Trash keeps them recoverable until purged.)
4. **Drop** `status_logs` (and index `status_logs_note`), `schedule_changes` (and index
   `schedule_changes_note`), `phases`, `milestones`, `project_plans`, `plan_item_tasks`,
   `plan_items` and `plan_templates`. The order must leave nothing pointing at a table being
   dropped. `special_hubs` and `note_templates` stay.
   - No column outside these tables refers to them, so no `DROP COLUMN` is needed.
   - `PRAGMA foreign_key_check` must be clean afterwards.

Trash, restore and purge: `trash_repo` loses its `phases`, `milestones`, `schedule_changes` and
`project_plans` own-rows, `_purge_plan_templates` and the `plan_items.note_template_id` clearing.
Restore and purge of every other kind are unchanged.

## API contract
No routes are added. These routes are removed and answer 404 like any unknown route:

| Method | Path | Now |
|---|---|---|
| GET | /api/status_logs | removed |
| POST | /api/status_log/create, /update, /remove | removed |
| GET | /api/plan | removed |
| POST | /api/phase/create, /make, /unmake, /done | removed |
| POST | /api/milestone/create, /done | removed |
| POST | /api/plan/dates | removed |
| GET | /api/plan_templates | removed |
| POST | /api/plan_template/create, /rename, /remove, /item, /item/update, /item/remove, /task, /task/update, /task/remove, /apply, /save | removed |

Also:
- `POST /api/meeting/create` and `POST /api/record/create` no longer accept `phase_id`. An unknown
  field is ignored, as for other routes.
- Note kinds `phase` and `milestone` are no longer reported (`notes_repo` `is_phase` /
  `is_milestone`).
- `config.stale_days` goes.

## Files
- **Backend lane**
  - Delete:
    - `paradigm/api/status.py`, `paradigm/db/status_repo.py`, `paradigm/notes/status.py`
    - `paradigm/api/plans.py`, `paradigm/db/plan_repo.py`, `paradigm/db/plan_templates_repo.py`,
      `paradigm/db/plan_blocks.py`, `paradigm/notes/plans.py`
    - `paradigm/notes/days.py`, if nothing else uses it once the plan code is gone
  - Edit:
    - `paradigm/app.py`, `paradigm/config.py`
    - `paradigm/db/notes_repo.py`: the `is_phase`/`is_milestone` joins, `_RECORD_KINDS`,
      `_LEAF_KINDS`, `_check_hub_place`, `_phase_in`/`phase_in_hub`, the `_refuse_hub_things`
      subquery, and the `plan_templates` count
    - `paradigm/db/trash_repo.py`
    - `paradigm/db/meetings_repo.py`, `paradigm/api/meetings.py`
    - `paradigm/db/records_repo.py`, `paradigm/api/records.py`
    - `paradigm/db/special_hubs_repo.py`
    - stale comments in `paradigm/db/import_repo.py` and the `paradigm/templates/fill.py`
      docstring
    - `paradigm/CLAUDE.md`
  - New: `paradigm/db/migrations/041_no_status_phases.sql`
  - Tests:
    - Delete `tests/python/test_status_api.py` and `tests/python/test_plans_api.py`; move the
      latter's `test_files` into a files test.
    - In `test_plans.py`: delete `PlanTest`, `PhaseHoldsMeetingsAndRecordsTest`,
      `PlanTemplateTest`, `PhasesKeepTheirDatesTest` and `WorkingDaysTest` (if `days.py` goes).
      Keep `NoteTemplateTest` and `FilesTest`. Rewrite `PurgeTest` without the plan tables. If
      what's left is only templates and files, rename the file to match.
    - In `test_templates_area.py`: delete `BlocksTest` and `MigrationTest`, and drop the plan
      parts of `GuardTest` and of the HTTP test.
    - Delete `test_task_nesting.py::test_a_saved_plan_template_keeps_one_level` and
      `test_calendar_import.py::test_a_series_in_a_phase_stays_there…`.
    - `test_migrate.py`: the 040 test migrates to `migrations()[:40]` and no further.
    - New 041 migration test: acceptance check 1, on a database built up to 040.
- **Frontend lane**
  - Delete:
    - `static/js/status/`, `static/js/gantt/`, `static/js/plan/`
    - `static/js/hubs/phase-cards.js`
    - `static/css/gantt.css`, `static/css/phase-cards.css`, `static/css/plan-template.css`
  - Edit:
    - Hubs: `hub-sections.js`, `hub-panel.js`, `hub-page.js`, `hub-actions.js`, `hub-keys.js`,
      `hub-line.js`, `hub-line-controls.js`, `dash-head.js`, `dashboard.js`, `project-facts.js`,
      `fields.js`
    - Layout: `view-keys.js`, `main-keys.js`, `top-icons.js`
    - App shell: `main.js`, `boot.js`, `index.html`
    - Notes: `notes/app.js`, `commands.js`, `leader-menu.js`, `page-views.js`, `screen-note.js`,
      `note-menu.js`, `note-actions.js`, `hub-groups.js`, `backlink-context.js` (kindLabel)
    - Other views: `history/history-model.js`, `history/history-page.js`, `pages/landing-*`,
      `today/today-*`, `week/tray-model.js`, `calendar/calendar-page.js`, `live/live-context.js`,
      `live/context-column.js`
    - Shared: `tasks/task-groups.js`, `templates/templates-model.js`, `ui/icons.js`
    - CSS: `hub.css`, `dashboard.css`, `dash-head.css`, `today.css`, `landing.css`, `live.css`,
      `ui.css`
  - Tests:
    - Delete `test_status.js`, `test_phases.js`, `test_plans.js`, `test_gantt_view.js`, and
      their imports in `tests/js/index.html`.
    - Trim the status, phase and milestone parts of these:
      - Layout and keys: `test_tabbed_cards.js`, `test_dashboard_fit.js`, `test_key_hints.js`,
        `test_column_target.js`, `test_page_scroll.js`
      - Pages: `test_history.js`, `test_hubs.js`, `test_today.js`, `test_landing.js`,
        `test_live_context.js`, `test_week_tray.js`, `test_templates_area.js`
      - Menus and labels: `test_ui_labels.js`, `test_leader_menu.js`, `test_note_menu.js`,
        `test_palette.js`
      - Other: `test_page_history.js`, `test_people.js`, `test_archive_control.js`
    - `tests/python/test_ui_labels.py` fixtures, if any name a deleted file.

## Acceptance checks
1. **Migration.** A sample database at 040 holds:
   - a project with two phases;
   - on phase one: two tasks (one with a subtask) and one removed task, a meeting, a decision,
     and a plain note titled "Notes", where the project already has a plain note titled "notes";
   - a milestone under phase two, with a task;
   - a status log on the project, a plan template with a block, and a schedule change.

   After migrating to 041:
   - every task, subtask, meeting and decision is under the project;
   - the moved note is titled "Notes (2)";
   - the phase and milestone notes are in the Trash and restore as plain notes;
   - the dropped tables are gone;
   - `foreign_key_check` is clean.
2. **Project page.**
   - It shows no Phases strip, no health chip or status line, and no NEXT MILESTONE.
   - The Outcome shows on its own line.
   - `S`, `g p` and `t` do nothing, and `:log`, `:plan` and `:phase` are unknown commands.
   - The project's tasks include the former phase tasks, in order.
3. **Area page.**
   - The Projects card has no tabs, and no Health, Latest Status or Updated columns.
   - The right card's tabs read Meetings · Questions · Decisions · People · Notes · Files, with
     no Status tab.
   - There is no Log Area Status or Copy Weekly Digest.
4. **Landing pages.** Projects and Areas have no Health or Last Status column.
5. **Today, Week, History.**
   - Today has no Log Status suggestion, and its Projects show no status.
   - The Week's due strip shows no ◆ chips.
   - History's Everything has no status or milestone rows.
6. **Templates area.**
   - It lists text templates only, with no Plan Templates lane and no "+ Plan Template".
   - Insert Template… still fills a note from a text template.
7. **Menus.**
   - The note menu has no Log Status, Make It a Phase or Make It a Plain Note.
   - The `\` menu has no `l`.
   - The palette lists none of the removed commands.
8. **Gate and fit.**
   - Every dashboard still fits at 1536×730, and the `?` help lists no removed key.
   - `python3 tools/pipeline_gate.py` passes, including the stdlib, URL and migration-number
     checks.
9. **Stale.** A meeting created from the other window under the project still shows after the
   migration, and nothing asks for `/api/plan` or `/api/status_logs` (no 404s in the console).

## Not in this feature
- No new status, health or reporting feature.
- No change to text templates beyond removing their plan-template links.
- Mermaid gantt diagrams stay.
- The person page (088), hint captions (087) and backlinks (089) are separate features in this
  batch.

## As built
- **Migration 041 takes apart only live phases and milestones.** One already in the Trash keeps
  its tasks and notes and, if restored, comes back as a plain note holding them. Notes under a
  live phase that were in the Trash move to the project too, so a restore brings them back
  there. A milestone's `title_shared` is cleared as it becomes a plain note, so a restore finds
  it a free title. Moved tasks are ordered by the plan (a phase's start, a milestone's day),
  then by their own position.
- **Project head:** an on-hold project shows an "On Hold" chip before its Outcome line, on the
  same line (the health chip used to carry On Hold). The head's buttons are Open in Note
  Window ↗, History, Archive and ···.
- **Area head:** its name and Purpose, then Archive; nothing else. The Templates area's head
  keeps one button, + Text Template, and its Text Templates card spans both lanes.
- **Landing pages:** an on-hold project says "on hold" under its name, where the phase used to
  be. Areas sort by title.
- **Today's Projects card** reads "open tasks" in its heading and gives each project its
  open-task count.
- **Live context column (browser fix, round 1):** with the hub itself open, the hub line is
  left out (`hubLine` returns null), so it no longer reads "PROJECT / Acme Pilot / Acme Pilot".
- **Note window crumb menu (browser fix, round 1; older than this feature):** the note window
  now opens the crumb menu with `back: () => this.focusNote()`, as the main window did, so Esc
  or a choice puts the focus back in the editor. Before, focus stayed on the crumb button, and
  a typed `:meeting … 14:00 …` opened Rename.
- **Theme tokens (browser fix, round 2):** `--chart-gantt-bar`, `--chart-gantt-project`,
  `--chart-gantt-done`, `--chart-milestone` and `--chart-today-line` were removed from
  `nord-light.css`, `nord-dark.css` and `_template.css`, and `_template.css`'s comments no
  longer name the Gantt, Portfolio, digest or plan bars. `--chart-now-line` stays (the
  calendar's now line).
- **`:meeting` from the other window (browser fix, round 3; older than this feature):**
  `makeMeeting` in `static/js/meetings/meetings-commands.js` now sends
  `changes.send({type: "changed", what: ["meetings"]})` after making the meeting, as
  `setMeetingWhen` already did. A meeting made in the note window (or the meeting dialog) now
  shows on the main window's project Meetings tab without a reload.
- `paradigm/notes/days.py` stayed, down to `local_today`. The new date module is
  `static/js/ui/days.js`. `tests/python/test_plans.py` became
  `test_note_templates_files.py`, and `test_files_api.py` holds the moved HTTP file test.
- The API contract is as planned. No fix round changed it.
