# 075 The Outcome as one line in the head

Status: built (2026-11-29)
Backlog item: "Project page: the Outcome pushes vital information down, yet it's only a simple reminder of what the project is about that I don't always need to read. Find ways to resolve this, perhaps like the Purpose on the Area page. (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: frontend
Migration: none
Figma (Fit row, Figma wins): Project fits `88:2868` (note `88:3320`: "Outcome: one quiet line in
the head, like an area's Purpose (the Outcome backlog item); e still edits it"), Phase fits
`92:3133` (note `92:3847`).

## What it does
On the **project** and **phase** dashboards (Tyson, 2026-11-29: both):

- The Outcome card (`outcome` in the project's know lane, `phaseOutcome` on the phase) is no
  longer a section in the lanes.
- The head gets one quiet line under the title row, as an area's Purpose does today
  (`.dash-head__outcome`): "**Outcome:** <the first line of the note body>", one line, with an
  ellipsis when it is too long. In the Figma frame it sits on the status line after the status
  chip and the latest status text, separated by " · ": "On track · Build started… · 7 d ago ·
  Outcome: Customers file and track requests without email." Follow the frame: on the status line
  when the project has a status; on its own line under the title when it has none.
- Hovering the line shows the whole first line as a tooltip.
- `e` on the dashboard still edits the Outcome (`editOutcome`), unchanged. A click on the line
  does the same.
- An empty Outcome shows "Outcome: none yet" in muted text (no key names in labels, per 071).
- The rest of the note body (past the first line) is no longer shown on the dashboard; it is still
  in the note itself.
- The lanes keep their order otherwise; the space the card used goes to the next sections.

## Data
None.

## API contract
None (the Outcome is the note body, read through `/api/note`).

## Files
- Frontend lane: `static/js/hubs/dash-head.js` (project and phase heads draw `outcomeLine(body)`;
  `showProject` branch), `static/css/dash-head.css`, `static/js/hubs/hub-sections.js` (remove
  `outcome` and `phaseOutcome` from `DASHBOARD_LAYOUT`; keep `outcomeRows` only if something else
  uses it), `static/js/hubs/project-facts.js` if `outcomeLine` needs a tweak,
  `static/css/dashboard.css` (the bordered-card rule for the outcome section), tests under
  `tests/js/` (head and layout tests).

## Acceptance checks
1. A sample project with an Outcome of two lines: its dashboard has no Outcome card; the head shows
   "Outcome: <first line>" on one line.
2. A long first line ends in an ellipsis; hovering shows the whole line.
3. `e` opens the Outcome editor; after saving a new first line, the head shows it.
4. A project with no Outcome shows the muted empty line.
5. A phase dashboard does the same with the phase's Outcome.
6. An area dashboard's Purpose line is unchanged.

## Not in this feature
- The Phases strip and tabbed right lane (Project dashboard fits item).
- Fitting the page to the window (077).

## As built
- Frontend lane only, as planned; no API or migration change.
- The head shows the **whole** first line (a new `outcomeText(body)` in `project-facts.js`,
  heading and list marks stripped); `outcomeLine(body)` keeps its first sentence for its other
  users. The line is a button (`.dash-head__outcome--line`): its tooltip is the whole line
  (empty: "What done looks like: a click (or e) writes it in the note window"), a click calls
  `onOutcome` (`onEdit` by default), which runs `editOutcome`.
- With no status, the Outcome's own line (`.dash-head__outcome-row`) sits under the name and
  above "No status yet · S to log".
- `outcome`, `phaseOutcome` and `outcomeRows` left `hub-sections.js`; `row.outcome` left
  `hub-page.js`. `e` (`hub-panel.js` `editRowOrOutcome`) edits the row when it has an Edit
  action (a task), and anywhere else on a project's or a phase's page edits the Outcome; it used
  to need the Outcome section. The `e` help text in `hub-keys.js` says so.
- Fix round 1 (browser): with a long status and a long Outcome on one line, both were cut, since
  flex weights shrink in proportion to width. `.dash-head__outcome--line` is now `flex: 1 1 0`,
  `max-width: max-content`, `min-width: 6em`: the Outcome only takes the room the status text
  leaves, so it is cut first, and "Outcome: …" stays visible when the status text is cut too.
- Tests: `test_status.js`, `test_phases.js`, `test_hubs.js`, `test_history.js` (the head lines,
  the empty line, no Outcome section, `e` on a task against elsewhere).
