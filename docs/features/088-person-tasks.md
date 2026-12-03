# 088 Person page tasks

Status: built (2026-12-03)
Backlog item: "Person page tasks: a person's page has a task list like the other pages, with the same tabs and keys, and it gets more room: when someone has 4 tasks I see all 4, not one at a time. (Figma first)"
Decided with Tyson: 2026-12-03
Lanes: frontend
Migration: none
Figma: [Person tasks](https://www.figma.com/design/WiWq1ftWbEclRLbUyhcwKi/Paradigm-UI?node-id=104-3402)
(`104:3402`, page Redesign 1:4), approved by Tyson 2026-12-03. Figma wins on layout and look.

## Why
Today the person page's top row of three cards is fixed at 10.5rem (168 px). Each task row takes
two lines, so They Owe Me shows about one task and I Owe {First} about two; the rest scroll.

## What it does
**Layout** (Tyson, 2026-12-03: one tabbed list as the main card, the rest tabbed on the right):
- The head is unchanged: avatar, name, Role · Org, email, NEXT 1:1, Before that, on call, Start
  1:1 Notes.
- **Left lane, two-thirds wide:** one **Tasks** card, the page's main card, filling all the
  height below the head.
  - Its head reads "Tasks", the open count ("4 open"), and the buttons **+ Delegate** and
    **+ Task**. + Delegate makes a task delegated to them, as + Delegate does now. + Task makes
    a task I owe them, as + Task on I Owe does now.
  - It holds the tasks they owe me (delegated to them, `waitingOn`) and the tasks I owe them
    (`owedTo`, `for_person_id`), with no duplicates.
- **Tabs:** an **All** tab first, then the shared task tabs with icons and count badges: Late
  Tasks, Follow Up, Due This Week, Later and No Due Date (074's `taskTabs`).
  - The page opens on All, which shows every one of their open tasks (Tyson, 2026-12-03).
  - All exists on the person page only; project, area and Today tabs are unchanged.
  - The chosen tab is remembered per person like other tabbed cards (`hub-folds.js`).
  - Grouping uses `tasks/task-groups.js` as everywhere else. A delegated task with a follow-up
    falls in Follow Up.
- **Rows** keep the person-card row look from the Figma frame:
  - the box and title on the first line, with the title using the full width;
  - under it, a neutral chip "They owe" or "I owe", then the existing follow-up or due chip,
    then the hub (and placement, as now).
  - In All, rows are ordered late first, then follow-ups, this week, later and undated (the
    group order), and by due date within a group.
- **Right lane, one-third wide:**
  - **To Raise Next 1:1** on top. Its height follows its rows, capped at `--card-cap`; past that
    it scrolls inside.
  - Under it, one **tabbed card** with **Backlinks · Notes · Together**, filling the rest of the
    height, with the tab look of 078's tabbed cards. Backlinks has a count badge.
    - Backlinks shows the rows it shows now.
    - Notes shows the person's notes with Edit ↗.
    - Together shows Team, Last Together, Meetings This Month and "Archived n".
- The page doesn't scroll at 1536×730. Under 1100 px the lanes stack as on other dashboards,
  each card capped at 20rem.
- The three-card top row, They Owe Me and I Owe {First} as separate cards, and the Backlinks
  card's place in the left lane all go.

**Keys** (default, approved by Tyson, 2026-12-03). The task keys are the same as a project's
task list:
- `j` / `k` move.
- `<` / `>` change tab, All included.
- Space ticks a task, and the cursor goes to the next open task.
- `d` delegates, `e` edits, `z` snoozes, Enter opens the task page.
- `a` on the Tasks card is + Delegate. `a` on To Raise adds a topic, `r` marks a topic raised, and
  `a` does nothing on the tabbed card.
- `n` stays Start 1:1 Notes on the person page.
- Tab and Shift+Tab move between the cards: Tasks, To Raise, then the tabbed card.

The `?` help and hint bar list these.

## Data
None. Tasks come from `GET /api/tasks`, as now.

## API contract
None. No routes change.

## Files
- Frontend lane:
  - `static/js/hubs/hub-sections.js`:
    - `DASHBOARD_LAYOUT.person`;
    - a `personTasks` section with `tabs: true`, built from `waitingOn` and `owedTo` through
      `groupedTaskRows`, with an All tab on this section only;
    - the right-hand tabbed card from `personBacklinks`, `personNotes`, `together` and
      `togetherArchived`;
    - removal of the `waiting` and `owe` cards.
  - `static/js/tasks/task-tabs.js`, if All needs an option there.
  - `static/js/hubs/`: `hub-page.js` (opening tab), `hub-panel.js` and `hub-keys.js`, if needed.
  - CSS: `static/css/person-cards.css`, `static/css/dashboard.css` (the person grid rows).
  - Docs: the `tasks.md` line "not the person page's cards" is for the docs step.
- Tests: `tests/js/test_people.js`, `tests/js/test_dashboard_fit.js` (person at 1536×730),
  `tests/js/test_tabbed_cards.js` and `tests/js/test_person_backlinks.js` (where the card now
  sits).

## Acceptance checks
1. A person with 4 open tasks:
   - Two are delegated: one with a follow-up Monday, one with a follow-up Thursday.
   - Two I owe: one overdue, one due Friday.

   The page opens on All and shows all 4 at 1536×730, each with its "They owe" or "I owe" chip,
   in group order.
2. The All tab's badge is 4, and the group tabs' badges match their groups. `>` moves to Late
   Tasks, which shows only the overdue task. `<` goes back to All.
3. Space on a task ticks it, and the cursor moves to the next open task. The counts update.
4. + Delegate (and `a` on Tasks) makes a new task delegated to this person, which appears under
   All with "They owe". + Task makes one I owe them, with "I owe".
5. Tab moves from Tasks to To Raise to the tabbed card. `a` on To Raise adds a topic. The tabbed
   card switches between Backlinks, Notes and Together, and Enter on a backlink opens its note.
6. The page itself doesn't scroll at 1536×730 with 12 tasks; the Tasks card scrolls inside.
7. A person with no open tasks shows the empty line "No tasks." in Tasks, and All shows no badge, as other tabs hide a zero count (Tyson, 2026-12-03).
8. A task delegated to them that is also for them appears once. A task changed in the other
   window (ticked there) disappears here on refresh.
9. Project and area task tabs still have no All tab.

## Not in this feature
- No change to how tasks are stored. A person still holds no tasks of their own.
- Hint captions are 087, and backlinks opening at the line are 089.

## As built
Built as planned, frontend only; no data, routes or contracts changed. Where it differs from
or adds to the plan:
- `a` on a person's page is now the same `add` key as elsewhere, pressing the card's add
  button only on Tasks (+ Delegate) and To Raise (a topic); the old `addTopic` key (a topic
  from any card) is gone. + Task is a heading tool (`oweTask` command).
- `z` on a person's task snoozes it to tomorrow (`snoozeTask`, as on a project's list); on a
  heading or a non-task row it still folds. Elsewhere `z` is unchanged.
- The bar reads: j k move, < > tabs, h l columns, Tab next card, Space done, d delegate,
  e edit, z snooze, a add, r raised, n 1:1 notes, o open, f follow, ? all keys.
- All: `ALL_TAB` and `PERSON_TASK_TABS` in `tasks/task-groups.js`, with `allRows` (every open
  group's rows, no subheadings) and `withAllCount`; a section opts in with `allTab: true`.
  Tasks' tabs always show, even with no tasks (All hides a zero badge, like the other tabs; Tyson, 2026-12-03). New icons `all` (a list) and
  `backlinks` (two chain links) in `ui/icons.js`; Notes and Together tabs have no badge.
- Tab stops: a dashboard layout can set `stops: "sections"` so Tab / Shift+Tab stop at each
  section and tabbed card rather than each lane (the person's layout alone uses it).
- Together's "Archived n" now unfolds its list inside the Together tab (`ctx.revealed`); the
  separate `togetherArchived` section is gone.
- Fix round 1 (browser): + Delegate sat mid-heading, apart from + Task, because both took an
  auto left margin. `static/css/hub.css` now gives a tool right after the add button (as a
  `···` menu) a small gap, so the two sit together on the right. Not re-checked in a browser
  or against Figma `104:3402` after the fix.
- The note window's person sections (They Owe Me, I Owe, ...) are unchanged.
