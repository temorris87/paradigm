# 082 Gantt paste stories

Status: built (2026-11-29)
Removed by 085 (2026-11-30): the plan was pared down; see docs/features/085-pare-down-plan.md.
Backlog item: "Gantt paste stories: paste a list of stories (`P`) into a project's plan, with a copyable AI prompt that writes that list. Each story carries its ID, title, story text, acceptance criteria, days and who per step, and the IDs it waits for; the list's order is the priority. A second paste shows a preview first, matched by ID: \"n new, n changed, n not in the paste\". Nothing changes until I confirm, and stories not in the paste stay unless I tick \"remove them\". (Figma first)"
Decided with Tyson: 2026-11-29
Lanes: backend, frontend
Migration: none
Figma (Figma wins, except where this spec says otherwise): Paste Stories `84:2833`, AI Prompt
`84:2860`, Paste preview `84:2874`; the head's Paste Stories button in Stories view `82:2682`.

## Scope
Built on 076 (stories, steps, waits, `insert_story`, `_write_steps`, `_set_waits`). Adds a
paste dialog, the AI prompt and one server route that parses, previews and applies. **Only the
server parses** (Tyson, 2026-11-29): a pure parser in `paradigm/notes/story_paste.py`; the
dialog's counts, problems and the preview are all a `dry_run` of the same route, so there is one
grammar and no JS parser. The route takes the pasted **text** (not parsed stories), which follows
from that decision; the plan's `stories: […]` is replaced by `text`.

## What it does
- **Opening it:** the head button **Paste Stories** (between Add Milestone and Add Story, as in
  `82:2682`) or `P` on a project's Gantt opens **Paste Stories into {Project}** (`84:2833`). Not
  on an archived project, an area's chart or a plan template. With no phase yet it says what Add
  Story says ("add a phase first"; 084 changes both to open Add Phase).
- **The Paste dialog** (`84:2833`):
  - The line "One block per story, most important first. Steps: Build → Test (Plan Settings).
    Who: You, Ben Ortiz, Dev 2, QA, or a new role." (the project's step list; Who: the listed
    Who choices, `whoSuggestions`), then "New stories go into {phase}." (the chosen row's phase,
    else the first, as Add Story) (default).
  - **Copy AI Prompt…** (top right) opens the AI Prompt dialog.
  - A monospace text box, about 18 lines, empty, focused.
  - Under it, from a dry run asked 400 ms after typing stops (the last answer to arrive wins):
    a green chip "8 stories · 16 steps", and, when there are problems, a red chip "1 problem"
    ("n problems") and the problems, one line each (the first 5, then "and n more"), the first
    ending "Fix it here, or add the rest and fix US6 after." Nothing pasted yet: no chips. When
    no block survives, the refusal "Nothing to add: …" is shown with the problems that left
    the blocks out (the first 5, then "and n more") (Tyson, 2026-11-29).
  - Buttons: Cancel, and the submit: **Add 8 Stories** ("Add 1 Story") when the project has no
    live stories; **Preview…** when it has (default). Disabled while there are 0 stories.
    Ctrl-Enter submits (the text box takes Enter). A submit already under way ignores another,
    so two quick submits open one Preview (Tyson, 2026-11-29). The Preview's own Ctrl-Enter is
    ignored (and swallowed) for `PREVIEW_SETTLE_MS` (400 ms) after it opens and on key repeat,
    so a double Ctrl-Enter never applies an unseen Preview (browser fix round 2).
- **Problems don't block** (default, from `84:2833`'s "add the rest and fix US6 after"): the
  problem part is left out and the rest goes in. What each problem leaves out:
  - a bad step line (days not a whole number 0–260, an unknown step, a step given twice): that
    step (0 days: no task);
  - a bad wait (an ID neither in the paste nor a live story of the project, the story itself, or
    one that would close a loop): that wait;
  - a bad block (no ID or no title on its `##` line, an ID given twice in the paste, an ID a
    story in a trashed phase has, a title over the limit): the whole block;
  - text before the first `##` line: that text.
- **First paste** (the project has no live stories): Add n Stories adds them at once, in the
  paste's order of priority, after any stories in trashed phases. Status line "8 stories added
  to Build". The chart re-plans.
- **Second paste** (the project has live stories): Preview… opens **Paste into {Project} ·
  Preview** (`84:2874`), matched by ID (case-insensitive) against the project's live stories:
  - chips "2 new" (green), "3 changed" (blue), "3 not in the paste" (grey);
  - **New**: "US9 Partial refunds · Build 3 d · Dev 2 → Test 1 d · QA" (a new role named
    "Dev 3 (new role)");
  - **Changed**: one line per story, its changes joined with " · ": "Build 4 d → 5 d", "Build:
    Ben Ortiz → Dev 2", "Test 2 d · QA added", "Test dropped (its task is removed)" (Tyson, 2026-11-29),
    "Title: Agent approves or rejects → Agent reviews a return", "Story text changed", "2
    criteria changed" (n = the larger of the lines added and removed), "Waits for: US5 → US5,
    US9" ("—" for none), "Priority 4 → 2";
  - **Not in the Paste (kept)**: "US3 Print a shipping label", one per line;
  - the box **"Remove them (3 stories, 6 steps; their tasks are removed)"** (Tyson, 2026-11-29), off by default;
    ticking it asks a new dry run and the heading reads "Not in the Paste (removed)";
  - the end line, red when later: "Ends Thu 24 Dec → Tue 5 Jan (+7 working days)", green when
    earlier ("−2 working days"), plain "Ends Thu 24 Dec (no change)";
  - stories identical to the paste (place included) aren't listed; with nothing new, changed
    or missing: "Nothing changes: the plan already matches the paste." and Apply is disabled;
  - the problems (as in the Paste dialog) under the lists;
  - Cancel (back to the Paste dialog with its text), **Apply**. **Nothing changes until Apply.**
    Status line "2 added, 3 changed, 3 removed" (removed only when ticked).
- **Priority** (default): the pasted stories' order is their priority. Stories kept (not in the
  paste) are merged in: each goes right after the story that was just before it in the old
  order (or first, if it was first), so a partial paste never jumps stories it doesn't name.
  Stories in trashed phases keep their place after the live ones. Positions are renumbered 1..n
  in the project.
- **A changed story**: its title, story text, criteria, steps (the set is replaced, as Edit
  Story does: a step not given goes to 0, its task removed (Tyson, 2026-11-29); a step kept keeps its task, its
  notes, subtasks and done) and waits (replaced) take the paste's. Its phase stays. A new story
  goes into the dialog's phase.
- **AI Prompt** dialog (`84:2860`): title "AI Prompt for {Project}", the line "Paste this into
  an AI chat, describe the build at the end, then paste its answer into Paste Stories.", the
  prompt in a read-only monospace box, Close and **Copy Prompt** (copies the plain text; status
  "AI prompt copied"; a refused clipboard says "Couldn't copy: select the text and copy it"). Esc
  or Close goes back to the Paste dialog. The prompt (default, built in the browser from the
  project, its steps and its Who choices; `{…}` filled in):
  ```
  Write the user stories for "{Project}".

  Give them in priority order, most important first, in exactly this format, one
  block per story and nothing else:

  ## US1 · <short title>
  As a <who>, I want <what>, so that <why>.
  Criteria:
  - <a testable acceptance criterion>
  Build: <whole working days> d · <who>
  Test: <whole working days> d · <who>
  Waits for: <story IDs, comma-separated, or —>

  Steps, in this order: Build, Test.
  Who is one of: You, Ben Ortiz, Dev 2, QA.
  Number the stories US{n}, US{n+1}, … and use each ID once.
  Keep stories small: no step longer than 10 days.

  The build:
  <describe it here>
  ```
  One step line per project step, in the list's order. `{n}` is the next free US number (1 on
  an empty plan), so a second prompt doesn't reuse IDs: the server's `next_codes` for the
  project, which counts stories in trashed phases too (their IDs are taken), else one past the
  live stories' highest (Tyson, 2026-11-29). The project's outcome isn't put in the
  prompt (default: "The build:" is where it is described).

## The paste format
Parsed by `paradigm/notes/story_paste.py` (pure; default grammar, from `84:2833` and `84:2860`):
- **Line endings** `\r\n` and `\r` read as `\n`. Blank lines separate nothing on their own; a
  block runs to the next story line.
- **A story line** starts a block: one to three `#`, then the ID, then a separator (`·`, `-`,
  `–`, `—`, `:` or `.`, spaces around it optional) or just a space, then the title:
  `## US1 · Start a return`, `# US1 - Start a return`, `### US1: Start a return`, `## US1 Start a
  return`. The ID is one word, at most 20 characters (`clean_code`); the title is a task title
  (`clean_task_title`). A `##` line with no title is a problem ("Line 12: a story starts with
  ## US1 · Title"), and its block is left out.
- **Keys** (case-insensitive, at the line's start, spaces allowed before the colon):
  - `Criteria:` or `Acceptance criteria:`: the lines after it, up to the next key line or the
    next story, are the criteria (text after the colon on the same line too).
  - `Story:`: the rest of the line starts the story text (optional; unkeyed lines before
    `Criteria:` are story text too).
  - `Waits for:` (or `Waits on:`): IDs separated by commas or spaces; `—`, `-`, `none` or
    nothing: none.
  - `<step>: …` where `<step>` is one of the project's steps (any case, `find_step`): a step
    line. Its value is `<days>` then optionally `d`, `day` or `days`, then optionally a
    separator (`·`, `-`, `–`, `—`, `,`, `/`) or the word `by`, and the Who: `Build: 5 d · Ben
    Ortiz`, `Build: 5 d`, `build:5 days, QA`, `Test: 0 d`. Days: a whole number 0–260 (0 skips
    the step); anything else is a problem ("US6 · Build: \"three d\": days must be a whole
    number from 0 to 260"). A step given twice: "US6 · Build is given twice: the second is left
    out".
  - A line `<word(s)>: <number> d…` whose name isn't a step is a problem ("US6 · Deploy: there
    is no step \"Deploy\" in this plan (Build, Test)"); any other line with a colon is ordinary
    text (criteria often have colons).
- **Story text and criteria**: their lines kept as written (Markdown), trimmed at both ends,
  `clean_story_text` limits.
- **Who** (resolved by the server, default): empty or `You` (any case) is you; then a role of
  the project by name (any case); then a live person by title (any case); else a **new role** by
  that name (`clean_role_name`), made only on apply. Two live people with that title: a problem
  ("US2 · Build: two people are called Ben Ortiz"), the step goes to you.
- **Steps not given** are 0 days.
- **Limits**: at most 200,000 characters and 200 stories in one paste (400 past them).
- **Waits**: checked after every block is read, in paste order, against the waits of the
  project's kept stories plus the pasted ones; a wait that would close a loop is dropped with the
  loop message ("US4 · Waits for US3: That would make a loop: US4 waits for US3, which waits for
  US4").

## Data
No migration. A paste writes only what Add Story, Edit Story and Remove Story write today
(`plan_stories`, `plan_story_waits`, the step tasks, new `plan_roles`), all in **one
transaction with one reschedule**. A dry run runs the same code in a transaction rolled back
at its end (a private exception), so nothing is kept, roles included. Removed stories (the
"remove them" box) go by Remove Story's path: their step tasks are marked removed (as task
remove does; they never show in the Trash) with their saved emails, their waits both ways
deleted (Tyson, 2026-11-29). Trash, restore and purge of phases and projects are unchanged.

## API contract
| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/plan/story/paste | `{"project_id": 12, "phase_id": 40, "text": "## US1 · Start a return\n…", "remove_missing": false, "dry_run": true}` (`remove_missing`, `dry_run` default false) | `PASTE` | 400 `{"error": "Nothing to add: paste at least one story, starting with ## US1 · Title"}` (empty text, or no block survives; with `"problems"`, the `PASTE` problems that left the blocks out, `[]` for empty text (Tyson, 2026-11-29)); a **dry run** answers this refusal 200 instead, as `PASTE` with zeros and empty lists plus the same `"error"` and `"problems"`, so typing never logs a failed load (integration, browser fix round 1); 400 "text must be text"; 400 "At most 200 stories in one paste" / "A paste is at most 200000 characters"; 400 "phase_id must be a phase's id" / "No such phase: 40" / "That phase is in another project"; 400 "\"Acme rollout\" is archived (restore it first)"; 404 "\"Inbox\" is not a project" / no such note |

`PASTE` =
```json
{"applied": false,
 "stories": 8, "steps": 16,
 "problems": [{"line": 23, "code": "US6", "message": "US6 · Build: \"three d\": days must be a whole number from 0 to 260"}],
 "new": [{"code": "US9", "title": "Partial refunds", "summary": "Build 3 d · Dev 2 → Test 1 d · QA"}],
 "changed": [{"id": 43, "code": "US2", "title": "Choose items and reason", "changes": ["Build 4 d → 5 d"]}],
 "missing": [{"id": 45, "code": "US3", "title": "Print a shipping label", "steps": 2}],
 "unchanged": 1,
 "removed": 0,
 "plan_end_before": "2026-12-24", "plan_end": "2027-01-05", "end_shift": 7}
```
- `stories` / `steps`: the blocks and step lines (days > 0) that go in. `problems` in line order
  (`code` `""` when the line has none). `new`, `changed`, `missing` in priority / paste order.
- `removed`: how many missing stories were (or, dry, would be) removed: 0 unless
  `remove_missing`. `missing` is listed either way.
- `plan_end_before` / `plan_end`: the latest end of the project's open steps before and after
  (`""` with none); `end_shift`: working days between them (`working_days_between`, holidays
  skipped; negative when earlier; 0 when either is `""`).
- `applied`: true when not a dry run; the same lists say what was done.

| GET | /api/plan | — | as today, plus `"next_codes": {"12": "US8"}`: for every project with a story, the ID a new story would get (`next_code` over all its stories, trashed phases' included) (Tyson, 2026-11-29) | — |

No other route or shape changes. The route lives in `paradigm/api/plans.py` beside the other
story routes (one handler; default) or a new `paradigm/api/story_paste.py` if plans.py would
grow too long.

## Files
- Backend lane: new `paradigm/notes/story_paste.py` (pure: `parse_paste(text, steps) ->
  Parsed` with blocks `{line, code, title, story_text, criteria, steps: {name: (days, who_text)},
  waits: [codes]}` and problems; Who text is resolved by the repository); new
  `paradigm/db/story_paste_repo.py` (resolve Who, match by code, the change lists, priority merge,
  waits with the loop check, remove missing, one reschedule, the dry run's rollback; reuses
  `insert_story`, `_write_steps`, `_set_waits`, `_free_code`, `_story_row`, and Remove Story's
  path — made importable from `plan_stories_repo.py` without changing their behaviour);
  `paradigm/api/plans.py` (route and docstring); `paradigm/app.py` (wiring). Tests: new
  `tests/python/test_story_paste.py` (the grammar: separators, keys in any case, criteria with
  colons, `\r\n`, every problem kind, limits) and `tests/python/test_story_paste_api.py` (first
  paste, second paste matched by ID, dry run keeps nothing (roles too), remove_missing, priority
  merge, loop, unknown wait, duplicate ID, trashed-phase ID, new role, end shift, archived).
- Frontend lane: `static/js/plan/api.js` (`pasteStories(projectId, phaseId, text, { removeMissing,
  dryRun })`); new `static/js/plan/paste-dialog.js` (Paste, Preview; the dry run on typing) and
  new pure `static/js/plan/paste-model.js` (`pasteCounts(answer)`, `problemLines(answer)`,
  `previewSections(answer)`, `endText(answer, today)`, `submitText(answer, hasStories)`,
  `aiPrompt(project, steps, who, nextNumber)`); `static/js/plan/plan-page.js` (the Paste Stories
  tool and the `pasteStories` action); `static/js/gantt/gantt-keys.js` (`P` → `pasteStories`,
  help "Paste Stories: add or update stories from a pasted list (a preview first when the plan
  has some)"); `static/js/layout/view-keys.js` (the template's list leaves out `pasteStories`);
  the template page ignores the action; CSS for the dialogs (tokens only). Tests: new
  `tests/js/test_paste_stories.js` (imported in `tests/js/index.html`), `tests/js/test_key_hints.js`,
  `tests/js/test_ui_labels.js`.

## Acceptance checks
On generated sample data: project "Acme returns", phase Build, steps Build → Test, Ben Ortiz on
the project, role QA, no stories.
1. `P` on the Gantt opens "Paste Stories into Acme returns"; its line lists "Build → Test" and
   "You, Ben Ortiz, QA, or a new role", and "New stories go into Build". The head has Paste
   Stories between Add Milestone and Add Story.
2. With the box empty there are no chips and the submit is disabled; submitting by Ctrl-Enter
   does nothing.
3. Copy AI Prompt… shows the prompt with "Build: <whole working days> d · <who>", "Test: …",
   "Who is one of: You, Ben Ortiz, QA." and "US1, US2, …"; Copy Prompt puts it on the clipboard
   and says "AI prompt copied"; Close goes back to the paste.
4. Paste 3 blocks (US1 Build 5 d · Ben Ortiz, Test 2 d · QA; US2 Build 4 d · Ben Ortiz, Test
   2 d · QA, waits for US1; US3 "Build: three d", "Test: 1 d · QA"): after a moment the chips read "3 stories · 5 steps" and "1 problem", with
   "US3 · Build: \"three d\": …. Fix it here, or add the rest and fix US3 after."
5. Add 3 Stories: US1–US3 appear in that order under Build, US2 after US1's Test, US3 with only
   its Test; the status line says "3 stories added to Build".
6. A Who "Dev 3" makes a new role Dev 3 on apply, and no role appears after a dry run alone
   (Cancel, then the Roles dialog, or the Team strip once 080 is merged, has no Dev 3).
7. Paste again with US2 changed (Build 4 d → 6 d), US4 new, US3 left out: the button reads
   Preview…; the preview shows "1 new", "1 changed", "1 not in the paste", "Build 4 d → 6 d",
   "US3 …" under "Not in the Paste (kept)", the box off, and an "Ends …" line. The chart has not
   changed.
8. Cancel goes back with the text kept; Preview… then Apply: US4 added, US2's Build is 6 d,
   US3 still there.
9. Paste again without US3 and tick "Remove them (1 story, n steps; …)": the end line updates;
   Apply removes US3: its step tasks are removed and no longer show on the Gantt or in task
   lists (they are not in the Trash) (Tyson, 2026-11-29).
10. Waits loop: US1 "Waits for: US2" and US2 "Waits for: US1" in one paste: a problem "US2 ·
    Waits for US1: That would make a loop: …"; US1 waits for US2, US2 waits for nothing.
11. Unknown step "Deploy: 2 d · Ben" and unknown wait "Waits for: US42": each a problem; the
    rest goes in.
12. Two blocks "## US5 · A" and "## us5 · B": "US5 is given twice: the second is left out"; only
    A goes in.
13. An ID used by a story in a trashed phase: a problem, that block left out. The AI Prompt then
    numbers from past that ID (not reusing it) (Tyson, 2026-11-29).
14. Reordered paste (US2 before US1) re-pasted: the preview lists "Priority 2 → 1" and "Priority
    1 → 2"; after Apply, US2 is first under Build.
15. A paste identical to the plan: "Nothing changes: the plan already matches the paste." and
    Apply is disabled.
16. Windows line endings (`\r\n`) paste the same as `\n`.
17. `P` on an archived project's chart and on a plan template does nothing; `?` on a template
    doesn't list `P`.

## Not in this feature
- A JS parser or a browser-side preview (Tyson, 2026-11-29: server only).
- Pasting into several phases at once (a block has no Phase key; moving a story is Edit Story's).
- Sprints in the preview; the queue's effect beyond the end line.
- Importing files (CSV, Jira exports).

## As built
- The route is in `paradigm/api/plans.py` (one handler). `paradigm/api/answers.py`'s
  `answering` now sends an error's `details` dict beside `error`, which is how the 400 refusal
  carries `problems`. Remove Story's path, `_write_steps`, `_set_waits`, `_free_code`,
  `_story_row`, `_story_phase` and `_check_project` are exported from `plan_stories_repo.py`
  (`remove_stories`, `write_steps`, …) with their behaviour unchanged; `next_codes()` there
  feeds `GET /api/plan`.
- Front end: `Plan.nextCodeOf(projectId)` reads `next_codes`; `paste-model.js` also has
  `pasteIntro`, `leftOutLines`, `addedText`, `appliedText` and `promptNumber`; the dialog's
  CSS is in `static/css/gantt.css`. `story-dialog.js` exports `NO_PHASE` for the paste.
- Browser fix round 1: the Paste box and the AI Prompt box are monospace at `--fs-sm` (the
  selector is `.dialog__input.paste-dialog__text`, since `ui.css`'s `.dialog__input { font:
  inherit }` overrode it). A **dry run** with no surviving block now answers 200 with the
  zero `PASTE` shape plus `error` and `problems` (the API contract above says so); a real
  paste still gets the 400. The dialog draws an answer with `error` as the refusal; in the
  Preview a refused re-check (ticking "remove them") shows the error and keeps the last
  preview.
- Browser fix round 2: two quick Ctrl-Enters (or a held key) applied the paste, because the
  first opened the Preview from the dry run already in hand and the second hit its focused
  Apply. The Preview now ignores Ctrl-Enter for `PREVIEW_SETTLE_MS = 400` after opening (a
  `settle` option of `pasteStoriesDialog`) and on `event.repeat`; focus still goes to Apply
  and a click on Apply is not delayed.
