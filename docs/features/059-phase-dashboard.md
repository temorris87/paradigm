# 059 Phases first: phase cards and a phase dashboard

Status: built (2026-11-28)
Backlog item: "Phases should be the first-class citizen of projects. Phases should have a dashboard similar to the project page; talk through what this could look like, with full design questions, before building. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: backend, frontend
Migration: 034_phase_done.sql
Figma (Round 5 row; Figma wins): Project `64:1117` (Phases row), Phase dashboard `65:1903`.

## What it does

### Project page: a Phases row (Tyson, 2026-11-28: phase cards row)
The Plan strip (`static/js/hubs/plan-strip.js`) becomes a **Phases** card at the top of the project dashboard, under the facts.

**Head:** "Phases n · {current} is current", then "+ Phase" and "Apply plan template…" (as the strip had them), and "Gantt g p" on the right.

**One card per phase,** in date order, side by side; they wrap at narrow widths. Each card shows:
- the name and a state chip: **Done** (success), **Current · week n of m** (info), **Upcoming** (neutral) or **Late** (danger);
- its dates ("Mon 23 Nov – Fri 4 Dec");
- "Tasks done/total", counting the tasks under the phase and its milestones, subtasks not counted;
- the next milestone ("Next: API frozen · Wed 2 Dec") or the last one reached ("… ✓");
- its slip, in faint text, or danger text when it moved later ("+2 d, moved 1×" / "on time").

The current phase's card is lit (selected fill, focus border).

**Keys:**
- `j`/`k` reach the cards row as one row of the section; `h`/`l` move between cards while it is the cursor row. Enter opens the phase's dashboard.
- `t` (date history) and Space (milestone) keep their meanings elsewhere.
- **No phases:** "No phases yet" with + Phase and Apply plan template…, as now.

**Project Tasks** stay project-wide, and each row shows its phase's name first in its quiet meta text ("Build · …").

### The phase dashboard (Tyson, 2026-11-28: project-like)
A phase opens in the **main window** as a dashboard, like a project: `isDashboard` in `notes/app.js` covers phases, and `DASHBOARD_LAYOUT.phase` is added in `hub-sections.js`. Its URL follows the project dashboard's pattern.

- **Breadcrumb:** Projects › {project} › {phase}.
- **Head:**
  - the name, a state chip, "dates · Tasks done/total done" and the slip;
  - buttons **Mark phase done `c`** ("Reopen phase `c`" when done), **Open in note window ↗**, and **‹ {previous} `[`  {next} › `]`**, which go to the previous and next phase of the project.
- **Facts:** PROJECT (link), START, END (with "(was …)" when it moved), NEXT MILESTONE.
- **Left lane:**
  - **Tasks:** the tasks under the phase and its milestones, grouped as task lists are (057 when merged; until then, as the area Tasks section shows them). + Task `n` adds one under the phase.
  - **Milestones:** each with ◆, its day and "was …" when it moved. Space marks one reached, `t` shows its date history, + Milestone adds one.
- **Right lane:**
  - **Outcome:** the first lines of the phase note's own text, with Edit ↗ in the note window.
  - **Meetings, Decisions, Open questions, Files:** the ones under the phase note (descendants), the same sections the project uses, with + buttons that create under the phase.
  - Empty ones share the "Nothing yet:" line.
- **Esc and the breadcrumb** go back to the project.
- **Key-hint bar:** move, done, new task, delegate, phase done `c`, prev/next phase `[ ]`, Gantt `g p`, all keys.

### Phase state (Tyson, 2026-11-28: dates + Mark done)
- **Done:** `done_day` is set.
- **Late:** not done and its end is before today.
- **Current:** its start ≤ today ≤ its end.
- **Upcoming:** its start is after today.

**Mark phase done** (`c` on the phase dashboard, the head button, `:phase done` in the palette while a phase is shown) sets `done_day` to today. Doing it again clears it. Phases have no health or status log of their own; the project's stays.

The Gantt (`&plan`) shows a done phase's bar in `chart/gantt-done`.

### Keys added (`hub-keys.js`, rows with `page: "phase"`)
`[` previous phase, `]` next phase, `c` mark done or reopen. None of these keys is bound on dashboards today.

## Data
Migration `034_phase_done.sql`:
```sql
ALTER TABLE phases ADD COLUMN done_day TEXT NOT NULL DEFAULT '';  -- '' while not done
```
Trash, restore and archive keep it with the phase row; purge deletes it with the row, as now. The merger may renumber the file.

## API contract
| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| GET | /api/plan | — | as now; each phase also has `"done_day": "YYYY-MM-DD" or ""`, `"tasks_done": n`, `"tasks_total": n` | — |
| POST | /api/phase/done | `{"id": 12, "done": true}` | `{"ok": true, "done_day": "2026-11-28"}` (`""` when `done` is false) | 400 bad body; 404 not a phase |

The task counts include tasks under the phase note and under its milestones, open plus done, not counting subtasks. The repository is `paradigm/db/plan_repo.py` (`set_phase_done`, plus counts in `plan()`) and the route is in `paradigm/api/plans.py`.

## Files
- **Backend lane:** `paradigm/db/migrations/034_phase_done.sql`, `paradigm/db/plan_repo.py`, `paradigm/api/plans.py`, `tests/python/test_plan*.py` (done and reopen, counts, 404 for a non-phase, `/api/plan` fields).
- **Frontend lane:**
  - Dashboard: `static/js/hubs/plan-strip.js` (becomes the Phases cards; rename allowed, e.g. `hubs/phase-cards.js`), `hubs/hub-sections.js` (`DASHBOARD_LAYOUT.phase` and phase sections), `hubs/dash-head.js` (phase head and facts), `hubs/hub-keys.js`, `hubs/hub-panel.js`.
  - Routing and commands: `notes/app.js` (`isDashboard`), `notes/page-views.js` (routing), `notes/commands.js` (`:phase done`), `plan/api.js` (`phaseDone`).
  - Gantt: `gantt/*` (done colour).
  - Model and styles: a pure `plan/phase-state.js` (state and week n of m, tested), and CSS (`css/dashboard.css` or a new `css/phase-cards.css`).
  - Tests: phase state boundaries, cards, the phase layout and keys.

## Acceptance checks
1. **Phases row:** on sample data with a project with three phases (one past and done, one current, one upcoming), the project page shows the Phases row with three cards and the right chips. The current card is lit.
2. **Opening a phase:** Enter on the Build card opens its dashboard in the main window. It shows the facts, its Tasks and Milestones, and Outcome from the phase note.
3. **Prev/next:** `]` opens Pilot and `[` comes back.
4. **Mark done:** `c` marks Build done; its chip and the project's card both say Done. `c` again reopens it.
5. **Adding:** + Task on the phase dashboard makes a task under the phase. It shows there and on the project page with "Build ·".
6. **Esc** goes back to the project.
7. **Late:** a phase whose end has passed, not done, shows Late on its card.

## Not in this feature
- Status logs and health on phases.
- Reordering phases.
- Phase owners.

## As built
- **Meetings, decisions and questions under a phase (review fix, Tyson approved 2026-11-28).**
  The phase dashboard's + Meeting, + Decision and + Question used to create in the project and
  then `/api/note/move` under the phase, which the server always refused. Now they are made
  under the phase in one request (one transaction, nothing left behind on a refusal):
  `POST /api/meeting/create` and `POST /api/record/create` take an optional `phase_id`, which
  must be a live phase directly in that hub (else 400). `notes_repo._check_hub_place` also lets
  a meeting, decision or question move under a phase of its own hub (and back), and every other
  refusal stays. A phase holding any of them is not turned back into a plain note
  (`/api/phase/unmake` 400, as with milestones). The Outlook import keeps a series in the phase
  its last meeting is in (unless its project is archived), and its hub guess names the project,
  not the phase. On the client, `meetingsApi.create(..., { phaseId })` and
  `recordsApi.create(..., { phaseId })` carry it (`makeMeeting` / `makeRecord` `under`), and a
  phase's (or note's) Decisions and Open questions list the records under it as well as those
  made from text in it.
- **Archived project:** `/api/phase/done` refuses (400) a phase whose project is archived, as a
  new milestone there is refused; `c` / `:phase done` say "… is archived (restore it first)" and
  do not call the server.
- **Phase tasks:** the Tasks list, the cards' and the head's fallback counts all cover the phase
  note and its milestones only (`phaseTaskEntries`), the scope of `plan_repo._phase_task_counts`.
- **Files:** `plan-strip.js` is gone; the row is `static/js/hubs/phase-cards.js` with
  `static/css/phase-cards.css`, and the state, cards' texts and neighbours are in the pure
  `static/js/plan/phase-state.js` (tests in `tests/js/test_phases.js`). The phase dashboard's
  URL is the project dashboard's (the note's id); its hint bar is `PHASE` in
  `layout/view-keys.js`, without `S` and `g h`. Esc on a phase's sections opens its project
  (`NotesApp.leaveSections`).
