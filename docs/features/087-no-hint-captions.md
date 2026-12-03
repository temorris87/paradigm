# 087 No hint captions

Status: built (2026-12-03)
Backlog item: "No hint captions: lines such as "Delegate any task with d; it lands here." and "Every note that links or @mentions …, newest first" go from the cards they head."
Decided with Tyson: 2026-12-03
Lanes: frontend
Migration: none

## What it does
- **Captions go.** The card caption mechanism is removed:
  - the `caption(owner, ctx)` section option;
  - the call in `hub-page.js` (about line 180);
  - the `.hub__caption` line in `hub-panel.js` (about line 281);
  - `.hub__caption` in `css/hub.css`.

  Its only two uses go with it:
  - They Owe Me's "Delegate any task with d; it lands here.";
  - Backlinks' "Every note that links or @mentions {First}, newest first · Enter opens · Archived
    n in Together". The "Archived n" count still shows in Together itself.
- **Key-teaching empty texts become plain lines** (Tyson, 2026-12-03: these go too). An empty
  card says what is empty and nothing more:
  - They Owe Me: "Delegate any task with d; it lands here." → "Nothing delegated."
  - Where I Am: "Nothing logged yet: Log status (S) says where it stands" → "Nothing logged yet."
    If 086 has removed Where I Am, this text goes with it.
  - Decisions, questions and the other record sections: "…Select text in a note and right-click
    to add one." → "No decisions yet.", "No open questions.", "Nothing answered yet." (the
    section's own noun).
  - Plan: "No phases yet. Add one, or apply a plan template on the dashboard." → "No phases yet."
    It goes with 086.
  - Captures: "Nothing captured yet: \t \q \d on a line of the notes" → "Nothing captured yet."
  - To Raise: "Nothing to raise. a adds a topic." → "Nothing to raise."
  - Notes: "No notes. Edit ↗ to add some." → "No notes."
  - Files: "No files yet. Link a OneDrive folder, then add its files here." → "No files yet."
  - Plan templates: "No plan templates yet. + Plan template, or save a project's plan as one." →
    "No plan templates yet." It goes with 086.
  - Text templates: "No text templates yet. + Text template makes one to write." → "No text
    templates yet."
  - Mentions: "No note mentions X yet. Write @X in any note." → "No note mentions X yet."
  - Task page:
    - Subtasks: "No subtasks yet. a adds one." → "No subtasks yet." (`task-side.js`)
    - Emails: EMAIL_HINT → "No emails yet." (`emails-model.js`)
    - Files: FILES_HINT → "No files yet." (`task-page-model.js`)
- **Page hint lines go:**
  - History: "Older weeks load as you scroll. Every row opens its note; Back returns to the
    project." (`history-page.js`)
  - Live: "Everyone sees what was agreed as you capture it." (`live/agreed-card.js`)
  - Live: "The marked heading follows the caret in the note window." (`live/context-column.js`)
- **Kept** (default, approved by Tyson, 2026-12-03): the On Call paste instructions and the field
  hints over text boxes (`hubs/fields.js`), because they explain a form rather than head a card.
  The out-of-date meeting field hint that still says "lines starting T: D: Q:" is corrected to
  `\t \q \d`.
- Heading details (`hub__count` texts such as "plans side by side") stay unless 086 removes their
  section.

## Data
None.

## API contract
None. No routes change.

## Files
- Frontend lane:
  - `static/js/hubs/`: `hub-sections.js` (texts and the two captions only), `hub-page.js`,
    `hub-panel.js`, `fields.js`
  - `static/css/hub.css`
  - `static/js/tasks/`: `task-side.js`, `emails-model.js`, `task-page-model.js`
  - `static/js/history/history-page.js`
  - `static/js/live/`: `agreed-card.js`, `context-column.js`
- Tests:
  - JS: `tests/js/test_person_backlinks.js` (the caption tests), `tests/js/test_people.js`, and
    any test asserting an old empty text
  - Python: the `tests/python/test_ui_labels.py` fixtures, if one names a caption

## Acceptance checks
1. Neither the person page nor any project, area or Today card shows a caption line under its
   rows.
2. A person with nothing delegated shows "Nothing delegated." in They Owe Me (or in 088's Tasks
   card once merged), and an empty To Raise reads "Nothing to raise."
3. A task with no subtasks, emails or files shows "No subtasks yet.", "No emails yet." and "No
   files yet."
4. A project with no notes shows "No notes." on its Notes tab, and one with no files shows "No
   files yet."
5. History's page has no hint line under its tabs. The Live context column and the agreed card
   show no hint line.
6. The meeting's field hint names `\t \q \d`, not "T: D: Q:".
7. The gate passes, and `test_ui_labels` still finds no key caps in labels.

## Not in this feature
- On Call paste instructions and form field hints stay.
- The person page layout is 088.

## As built
- Built as planned, frontend lane only: no routes, no migration. The caption option, its call,
  its `.hub__caption` line and CSS are gone, and so are History's `.history__note`, Live's
  `.live-agreed__foot` and `.live-context__foot` (with `FOOT_TEXT`) and their CSS.
- The meeting field hint now reads "\t \q \d on a line make it a task, question or decision ·
  @name assigns · !wed sets due".
- Beyond the list, from the fix rounds:
  - A project's or area's Notes tab read "No notes in this {kind} yet"; it now reads "No
    notes.", like the person's Notes card (check 4).
  - The task page's Notes card read "No notes yet. e to write them."; it now reads "No notes
    yet." (review finding).
  - Every empty text ends with a full stop: the project's and phase's tabbed cards read "No
    decisions yet." and "No open questions.", the Live agreed card "Nothing captured yet.",
    like the area's tabs and the hub's Captures section.
  - The answered-questions section reads "Nothing answered yet." (it was "No answered
    questions yet"), as the spec's noun list gave.
- Left for Tyson, outside the spec (not card captions or listed texts): "No status yet · S to
  log" in a dashboard head (`hubs/dash-head.js`), Today's "press s on an item to fill"
  (`today-model.js`) and "or press i to pick it" (`calendar/import-panel.js`), and the task
  head's "None · s finds …". The Plan page's "No phases yet: Add Phase, or Apply Plan
  Template…" (`plan/plan-page.js`) goes with 086. A follow-up backlog item could take them.

## After the merge (Tyson, 2026-12-03)
- Every dashboard empty text now ends with a full stop, the project and area ones included
  ("No meetings yet.", "No open tasks.", "No people on this project yet.", "Nothing here.").
  Pickers ("No note matches") are unchanged.
- An empty text box on a dashboard (a meeting's or record's main field) reads "Nothing written
  yet." instead of "{hint}: Edit ↗ to write it".
- The Week's due chips lose their ◆: a placed due task reads "Due · {title}".
