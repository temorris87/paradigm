# 083 Gantt Edit Story

Status: built (2026-11-29)
Removed by 085 (2026-11-30): the plan was pared down; see docs/features/085-pare-down-plan.md.
Backlog item: "Gantt Edit Story: `e` on a story's row, or a click on its name, opens one form with the whole story: ID, title, a row per step (days · who), what it waits for, its phase, story text and acceptance criteria. I can delete a story there. On the chart, `J`/`K` move a story up or down the priority. This is how I fix what the AI got wrong. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: backend, frontend
Migration: none
Figma (Figma wins, except where this spec says otherwise): Edit Story `85:2849` (note
`85:2914`), the keys line of Stories view's note `82:2982` ("J / K move the chosen story down / up
the priority (dates follow) · e Edit Story").

## Scope
Built on 076, whose Add Story / Edit Story form this one replaces with Figma's whole-story form,
adding **Delete Story**, **the click on a story's name** and **`J` / `K`** priority. The chart
still draws **one row per step** (Tyson, 2026-11-29: one-bar Stories rows are the views item,
next batch), so "a story's row" today is a step row's story part and the "no steps" row. The
form's sprint chip (`Sprint 1 → 2`) is not built (sprints are next batch).

## What it does
- **Opening Edit Story** (default, for one row per step):
  - **A click on a story's name**: on a step row the label's name is split in two, "US2 Choose
    items and reason" (the story's name: a click opens Edit Story; underlined on hover, pointer
    cursor) and " · Build" (a click only chooses the row, as today). The row is chosen first.
  - **`e` on a step row keeps Edit Task** (that step's days and Who, with Remove) (Tyson's plan:
    "On a step row, `e` keeps Edit Task").
  - **`e` on a story's own row** (today the "US1 Title · no steps" row; the views item's story
    rows later) opens Edit Story.
  - **`E`** stays as an alias on any step or story row, and so does the step row's menu
    ("Edit Story…").
  - Not on archived projects or plan templates.
- **The form** (`85:2849`; Add Story uses the same layout without Delete and the priority line):
  - Title "Edit Story · US2"; under it "Priority 2 of 8 · ends Mon 14 Dec" (its place among the
    project's live stories; "· ends …" only when it has steps with dates).
  - Row 1: **ID** (narrow), **Title** (wide), **Phase** (a select).
  - **Story** (a one-line-high textarea that grows to 3 lines; placeholder "As a … I want … so
    that …"), **Acceptance criteria** (a 3-line textarea).
  - **Steps**: a row per project step: its name (bold), days ("4 d", a number box with "d"
    after it), Who (wide, the existing Who suggestions), and on the right the step's dates
    "Mon 7 – Thu 10 Dec" (none for a step without a task, or on Add Story). Under them: "Steps
    come from the project's step list (Plan Settings). 0 d skips a step for this story."
  - **Waits for**: a chip per waited-for story, "US1 Start a return ×" (green, the × removes it),
    then **Add…**, which opens a filterable menu of the project's other live stories ("US3 Print
    a shipping label"), each picked one becoming a chip. "No other stories yet" when there are
    none. This replaces 076's checkboxes (Figma wins). A wait on a story in a trashed phase has no
    chip and is kept; removing or adding a chip while one exists is refused as today
    (`HIDDEN_WAIT`). A loop is refused in the form before saving, as today.
  - The live line (the New role words, and any other feature's lines) stays under the fields.
  - Buttons: **Delete Story** (left, Edit Story only), Cancel, **Save** (Add Story: "Add
    Story"). Esc cancels.
- **Delete Story** (default wording): a confirm "Delete US2 Choose items and reason?" with
  "Its 2 step tasks are removed (their logged time stays); stories that wait for it stop waiting." ("It has no step
  tasks." when none), Delete (red), Cancel. It uses the existing `story/remove`. Status line
  "US2 deleted". Cancel returns to the form, its edits kept.
- **Priority with `J` and `K`** (default, from `82:2982`: "J / K move the chosen story down /
  up the priority (dates follow)"):
  - On a step row or a story row of a project's chart, **`J` moves the story down** (later)
    and **`K` up** (earlier), past the next story **of the same phase** in that direction, since
    the chart groups stories by phase (default). Its positions swap with that story's, so the
    project's priority changes by the same step.
  - The dates follow (one reschedule); the chosen row stays on the same step of the moved story
    (found again by its row key after the redraw). Status line "US2 is now priority 1 of 8".
  - **At the ends** (default): `K` on the phase's first story says "US1 is first in Build
    already", `J` on its last "US8 is last in Build already"; no request is sent. `J` on the
    first story moves it down as usual.
  - On a phase, milestone or empty row: "J/K move a story: choose one of its rows". Archived
    projects and templates: nothing.
- **Help and hints:** `?` lists `J` "move the story down the priority (dates follow)" and `K`
  "move the story up the priority"; `e` reads "Edit dates…; on a step row Edit Task (its days
  and who), on a story's row Edit Story"; `E` reads "Edit Story (also a click on the story's
  name)". The template's list leaves out `J`, `K` and `E` (`view-keys.js`).

## Data
No migration. `story/move` renumbers `plan_stories.position` of every story of the project
(stories in trashed phases included, in their current `position, id` order, from 1) and then
swaps the two, in one transaction with one reschedule. Delete Story is Remove Story (076): the
step tasks are removed as task remove does (`tasks.removed_at`; not in the Trash, which lists
notes only; their logged time stays time worked), the story and its waits both ways are
deleted. Trash, restore and purge of phases are unchanged.

## API contract
| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/plan/story/move | `{"id": 43, "direction": -1}` (`-1` up / earlier, `1` down / later) | `{"story": STORY, "moved": true, "swapped_with": 41}`; at the phase's end `{"story": STORY, "moved": false, "swapped_with": null}` (nothing changes) | 400 `{"error": "direction must be -1 or 1"}`; 400 "\"Acme rollout\" is archived (restore it first)"; 404 "No such story: 43" (also a story in a trashed phase) |
| POST | /api/plan/story/remove | unchanged: `{"id": 43}` | `{"ok": true}` | 404 |
| POST | /api/plan/story/update | unchanged | unchanged | unchanged |

`STORY` is 076's, unchanged (`position` shows the new place). No other shape changes.

## Files
- Backend lane: `paradigm/db/plan_stories_repo.py` (`move(story_id, direction)`: renumber, find
  the neighbour in the same phase among live stories, swap, reschedule; archived refused as
  story create refuses it); `paradigm/api/plans.py` (the route, its docstring line). Tests:
  `tests/python/test_plan_stories_api.py` (up, down, the ends answer `moved: false` and change
  nothing, neighbours in other phases skipped, trashed-phase stories keep their order, bad
  direction, archived, dates follow).
- Frontend lane: `static/js/plan/api.js` (`moveStory(id, direction)`);
  `static/js/plan/story-dialog.js` (the Figma layout, Delete Story, priority line, step dates,
  waits chips); `static/js/ui/dialog.js` (a `chips` field type: chips with ×, an Add… menu with
  a filter, value = the picked option values; and a field `width` / shared-row use for ID ·
  Title · Phase) or, if that grows `dialog.js` too far, a new `static/js/ui/chip-picker.js` that
  `formDialog` renders for that type (default); `static/js/plan/plan-stories-model.js`
  (`priorityText(plan, story)`, `stepDates(task, today)`, `moveTarget(plan, story, direction)`
  → the neighbour or null, `endText(story, phase, direction)`; the step row's name part);
  `static/js/gantt/gantt-view.js` (a row's `nameLink` text drawn as its own span; a click on it
  calls a new `onName(row)` handler, documented in the header); `static/js/plan/plan-page.js`
  (`onName` → Edit Story, `e` on a story row, the `moveStoryDown` / `moveStoryUp` actions);
  `static/js/gantt/gantt-keys.js` (`J` → `moveStoryDown`, `K` → `moveStoryUp`, the new `e` and
  `E` help); `static/js/layout/view-keys.js` (template leaves out the two); CSS (tokens only).
  Tests: `tests/js/test_plan_stories.js` (priority text, move target at ends and across phases),
  `tests/js/test_gantt_view.js` (the name span calls `onName`, the rest only chooses),
  `tests/js/test_key_hints.js`, `tests/js/test_ui_labels.js`, a `chips` field test in the dialog
  tests.

## Acceptance checks
On generated sample data: project "Acme returns", phases Build and Launch, steps Build → Test,
Ben Ortiz on the project, role QA; in Build US1, US2, US3 (US2 waits for US1), in Launch US4.
1. A click on "US2 Choose items and reason" in US2's Build row opens "Edit Story · US2" with
   "Priority 2 of 4 · ends …"; a click on " · Build" or on the label's empty part only chooses
   the row.
2. `e` on US2's Build row opens Edit Task (Length, Who, Remove), not Edit Story; `E` there opens
   Edit Story.
3. The form shows ID, Title, Phase in one row, Story, Acceptance criteria, the Steps rows with
   "4 d", "Ben Ortiz" and the dates on the right, the hint under them, and Waits for with the
   chip "US1 … ×" and Add….
4. × on US1's chip, Add… → US3, Save: US2 now waits for US3 and its dates follow; Add… lists
   neither US2 itself nor stories already chosen.
5. Making US1 wait for US2 (Edit Story · US1, Add… → US2) is refused in the form with "That
   would make a loop: US1 waits for US2, which waits for US1".
6. Change Build to 0 d and Save: the Build row is removed (not in the Trash), Test stays.
7. Delete Story on US3: the confirm says "Its n step tasks are removed (their logged time
   stays); stories that wait for it stop waiting."; Cancel returns to the form; Delete removes US3's rows, US2 no longer
   waits, its tasks are gone from the chart, the status line says "US3 deleted".
8. On US1's Build row, `J`: US1 and US2 swap; the rows redraw with US2 first in Build, the
   chosen row is still US1's Build, and the status line says "US1 is now priority 2 of 4".
9. `K` on the first story in Build: "US2 is first in Build already" and no request is sent
   (the browser's network log has none). `J` at the top of Build moves that story down.
10. `J` on the last story in Build: "… is last in Build already"; it never moves into Launch,
    and US4 keeps its place.
11. `J` or `K` on the phase row: "J/K move a story: choose one of its rows".
12. A story with no steps ("US5 … · no steps"): `e` opens Edit Story; `J`/`K` move it.
13. An archived project: clicks on names, `e` on a story row, `J` and `K` do nothing; on a plan
    template `?` doesn't list `J`, `K` or `E`.
14. Add Story (`a`) shows the same layout without Delete Story and without the priority line.
15. A story waiting for one in a trashed phase: removing its other chip is refused with "This
    story also waits for a story in a trashed phase: restore that phase to change Waits For".

## Not in this feature
- One row per story and its segmented bar (views item, next batch): until then "a story's row"
  is the name part of a step row and the "no steps" row.
- The Edit Story sprint chip and anything else about sprints (next batch).
- Moving a story across phases with `J`/`K` (Phase in the form does that).
- Drag to reorder.

## As built
- **Step tasks are not in the Trash.** The plan said Delete Story and a step set to 0 d send
  the step tasks to the Trash, where they could be restored. They use 076's task remove
  (`tasks.removed_at`), and the Trash lists notes only, so the wording changed instead of the
  behaviour: the confirm reads "Its 2 step tasks are removed (their logged time stays); stories
  that wait for it stop waiting." ("Its step task is removed …" for one, "It has no step
  tasks." for none; `deleteStoryText`), and the Delete Story tooltip says the same. Checks 6
  and 7 and the Data section above were updated to match. A Trash for tasks is not built.
- **The split label.** A row with a clickable name draws `.gantt__name-link` (the story's
  name) and `.gantt__name-rest` (" · Build") in a flex row (`.gantt__name--split`): only the
  name shrinks and takes the ellipsis, so the step part always shows; hovering the label shows
  the full text.
- **A template's `e` help** reads "edit the chosen phase, milestone or task (its name and
  days)", since templates have no step or story rows (`view-keys.js`).
- **Bold step names** come from `.dialog__row-label` (`font-weight: 600`, `ui.css`), which only
  `story-dialog.js` uses.
- The chips field is its own module, `static/js/ui/chip-picker.js` (the spec's default), which
  `formDialog` renders for `type: "chips"`.
- No API, field or migration contract changed from the table above.
