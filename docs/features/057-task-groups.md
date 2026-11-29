# 057 Task lists grouped under subheadings

Status: built (2026-11-28)
Backlog item: "Tasks shouldn't have a late days card; instead they should be organized in subheadings: Late Tasks, Follow Up, etc. Time estimates don't need to show up on the project page. (Settled 2026-11-28: the grouping applies to every task list, not only the project page.) (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma (Round 5 row; Figma wins): Project `64:1117`, Today `64:1813`, Week `64:2168`, Phase dashboard `65:1903`.

## What it does

### The groups
Every task list is grouped under subheadings, in this order (Tyson, 2026-11-28). A group with no tasks is hidden.

1. **Late Tasks.** Open, not delegated, with a due date before today.
2. **Follow Up.** Delegated tasks, ordered by follow-up day (no day last).
3. **Due This Week.** Open, due from today to the end of this week (Sunday).
4. **Later.** Due after this week.
5. **No Due Date.**

The grouping lives in a new pure module, `static/js/tasks/task-groups.js`: `groupTasks(tasks, today) → [{key, label, tasks}]`, which keeps each group's own order and is fully tested. Labels are exactly as above. Each subheading shows its count, and "Late Tasks" is in the danger text tone.

### Where it applies (Tyson, 2026-11-28: every task list)
- **Hub and note task sections:** a project's Tasks (`openTasks`), an area's and a plain note's Tasks (`tasks`), and a phase's Tasks when the phase dashboard exists (059 uses the same section). Subtasks stay nested under their parent and are not grouped.
- **Week tray:** the To plan tray (`week/tray-model.js`, `calendar/task-sidebar.js`) uses the same names and order. "Overdue" becomes Late Tasks, "Follow-ups" becomes Follow Up and moves to second, "Due later" becomes Later. Its filter and search stay.
- **Today's Up next:** grouped as Follow Up (follow-ups due today first), Late Tasks, Due This Week, Later, then its Open questions group (Figma `64:1813`). Its ranking is kept inside each group.

The person page's cards (They owe me, I owe, To raise) and the task page's subtasks are not task lists in this sense. They stay as they are.

### Rows
- **No red "n d late" chips in grouped lists.** A Late row shows a quiet "was due Tue" (a date over 6 days ago: "was due 20 Nov").
- **Follow Up rows** show "Name · Fri", the delegate and the follow-up day.
- **Due This Week and Later rows** show "due Thu".
- **Other chips stay:** the Week tray's chips and Today's day chips that are not lateness ("Today", "Fri") stay.
- **No estimates on the project page.** Project rows show no estimate and no "placed" text: `effortText` (`hub-sections.js`) is dropped from project rows. Subtask counts ("1/2 subtasks") stay. Estimates stay on the task page and in the Week.

### Keys
- `j`/`k` move over task rows and skip subheadings.
- `{`/`}` still go section to section; groups are not sections.
- Space, `d`, `e` and Enter work on rows as before.
- After a change (a tick, delegating, a new due date) the list regroups and the cursor stays on the same task.

## Data
None.

## API contract
None (`GET /api/tasks` fields as now: `due`, `follow_up`, `delegate_id`, `done`, ...).

## Files
- Frontend lane: `static/js/tasks/task-groups.js` (new), `hubs/hub-sections.js` (task sections, row texts, the estimate removal), `hubs/hub-panel.js` (subheading rows and skipping them), `week/tray-model.js`, `calendar/task-sidebar.js`, `today/today-model.js`, `today/today-page.js`, CSS for the subheading (`css/dashboard.css`, `today.css`, `week.css` or `calendar.css`), and tests (`tests/js/`: grouping boundaries such as today, Sunday, no due date and delegated with no day; tray and Up next order; `j`/`k` skipping headings).
- `integrate: false`.

## Acceptance checks
1. **Project page:** on sample data, a project with a task due 2 days ago, one delegated with a follow-up on Friday, one due later this week, one due next month and one with no date shows the subheadings Late Tasks 1, Follow Up 1, Due This Week 1, Later 1, No Due Date 1, in that order.
2. **Rows:** no row on it shows an estimate or "placed". The late row says "was due …".
3. **Regrouping:** ticking the late task removes it, and the Late Tasks heading goes. `j`/`k` never stop on a heading.
4. **Week tray:** the To plan tray shows Late Tasks, Follow Up, Due This Week, Later, in that order.
5. **Today's Up next:** it shows Follow Up, then Late Tasks, then Due This Week, then Later.
6. **Area page:** an area's Tasks are grouped the same way.

## Not in this feature
Title case elsewhere (next batch); grouping subtasks.

## As built
- Built as planned, frontend only, no fix rounds. `groupTasks(items, today, { taskOf, sunday })`
  takes an optional `taskOf` (so sections can group their entries, not bare tasks) and
  `sunday`; the module also has `groupOf`, `weekSunday`, `wasDueText`, `dueText`, `followText`,
  and `limitRows` / `rowCount` so Show all's limit counts rows and never subheadings.
- A delegated task is always Follow Up, even when it is past its due date; Late Tasks is only
  mine.
- A note's or area's Tasks section (`tasks`) lists its done tasks last, under a **Done**
  subheading. The project's `openTasks` shows open ones only, as before.
- A Follow Up row's detail drops "→ Name, follow up …", since its date column now says
  "Name · Fri".
- Late rows have no red dot, but the note window's section bar still counts them as late
  ("1 late": `overdue` on the row), and a follow-up past its day counts there too, as before.
- Today's Up next: "Due today" items go into Due This Week; its open questions keep their own
  last group, **Open questions**. The subheadings show "· n".
- The Week tray's Late Tasks rows keep their "was due Fri 20 Nov" text and the tray keeps its
  estimates and placement; only the names, order and counts changed.
- The plan said `css/dashboard.css`; the subheading's style went in `css/hub.css`
  (`.hub__subheading`), with `today.css` and `week.css` for the other two lists.
- Ticking a task moves the cursor to the next task (Tyson, 2026-11-28).
- Where done tasks stay (an area's or a note's Tasks, under Done), a ticked task counts as gone for the cursor: it goes to the next open task, else the one above, else the section's item (`hub-panel.js` `againIndex`, `doneRows`); reopening a task keeps the cursor on it.
