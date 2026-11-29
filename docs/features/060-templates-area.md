# 060 Templates area: both kinds in one place, plan blocks, notes from text templates

Status: built (2026-11-28)
Backlog items (built as one feature, Tyson, 2026-11-28):
- "Plan templates should live under an Area: it should be the templates dashboard. I should be able to create both kinds of templates (text and plan) from there. (Figma first)"
- "Plan templates should support using text templates. Example: I make an Incident plan that has a 3 day SLA and a 2 day deployment plan that I can reuse on any project. (Figma first) (Settled 2026-11-28: both: plans built from reusable plan blocks, and phases or milestones that bring a note made from a text template.)"

Decided with Tyson: 2026-11-28
Lanes: backend, frontend
Migration: 035_templates_area.sql (renumbered from 034 by the batch merge)
Figma (Round 5 row; Figma wins): Templates area `66:1952`, Plan template page `66:2093`.

## What it does

### One Templates area (Tyson, 2026-11-28)
An Area called **Templates** holds every text template and every plan template.

**Making the area.** It is made once, at start-up after the migrations (`TemplatesArea.ensure()`, idempotent, one transaction):
- If a top-level area titled "Templates" exists, it becomes the templates area. Otherwise a new top-level note "Templates" with kind `area` is created.
- If the title is taken by a top-level note that is not an area, the new one is "Templates area".
- The area is recorded in the `special_hubs` table (below).
- Every plan template's `area_id` is set to it.
- Every text template note (with a `note_templates` row) that sits at the top is moved under it. `notes_repo`'s rule that refuses moving a template under another note allows the templates area, and only it.

**Protecting the area.** It can't be trashed or archived while it holds templates: the API answers 409 "Templates live here: move or delete them first". It can be renamed.

**Making templates.**
- `POST /api/template/create` makes the new text template under the templates area.
- `POST /api/plan_template/create` without an `area_id` uses the templates area; a given `area_id` is ignored.

### Its dashboard is the templates dashboard (Figma `66:1952`)
The area's dashboard (main window) is drawn with its own layout, `DASHBOARD_LAYOUT.templates` (`hub-sections.js`), used when the area is the templates area.

**Head:**
- "Templates", with "Area · every text and plan template lives here" under it.
- Buttons **+ Text template** and **+ Plan template**. Each asks for a name and then opens the new template: a text template in the note window, a plan template on its page.

**Left lane, Plan Templates n.** Each row shows:
- the name and a one-line summary (its phases, then "then the {block} block");
- "n working days", "n phases · n blocks";
- "used by n projects", or "used as a block in n".

Enter opens its page; + Plan template is the section's `a`.

**Right lane, Text Templates n.** Each row shows its name, its first line(s) in faint mono, and "used by n plan items" when some use it. Enter opens it in the note window; + Text template is `a`.

**Foot:** "The area can't be trashed while it holds templates."

**Ways in:**
- The top-bar Templates icon and `:templates` open this dashboard. The `&templates` landing page goes, and its route redirects to the area.
- Other areas no longer show a Plan templates section.
- "Save as plan template…" (from a project) saves into the templates area.

### Plan blocks (Tyson, 2026-11-28: template inside template)
- **Adding a block.** On a plan template's page, **+ Block** opens a dialog: Plan template (a picker of the others) and At day (a working day from 0). Enter adds it; Esc cancels.
- **How a block looks.** A block is a plan item of kind `block` that points at another plan template and starts at a day. Its length is that template's length.
  - On the chart it is a dashed bar in the warning tone, labelled with the template's name and kind "Block".
  - The block's own phases show under it, indented and faint, read-only.
- **Editing a block.** Its item card offers At day, Open the template ↗ and Remove.
- **Applying.** A plan template is applied by expanding each block in place: its items are shifted by the block's day, recursively. Its phases, milestones and tasks become real ones, as the template's own do.
- **Loops are refused.** Adding a block that would contain itself, directly or deeper, answers 400 "A template can't contain itself".
- **Counts.** A template's length and counts include its blocks.

### Notes from text templates (Tyson, 2026-11-28: fills the phase note)
- **Choosing one.** A phase or milestone item in a plan template can carry **Note from template**: a picker of the text templates, or none. It shows in the item card and on the chart as "📄 {template}".
- **On apply**, in the same transaction as the rest, the new phase's or milestone's note body is that text template filled:
  - `{{date}}` becomes the item's start day as YYYY-MM-DD ("2026-11-23"; Tyson, 2026-11-28: ISO everywhere);
  - `{{title}}` becomes the new note's title;
  - `{{time}}` becomes the time of applying;
  - `{{cursor}}` is removed.
  - Each `- [ ] text` line becomes a task under that phase or milestone note; indented ones become subtasks of the one above, as "Insert template" does.
  - This is done in Python: `paradigm/templates/fill.py`, a twin of `static/js/templates/template-text.js` `fillTemplate`. The same cases are tested on both sides.
- **Apply returns the new notes** (ids), so the page can say "Applied: 3 phases, 2 milestones, 11 tasks, 2 notes filled".

### Plan template page (Figma `66:2093`)
- **Head buttons:** + Phase, + Milestone, + Block, + Task, Apply to a project….
- **Summary:** "Plan template · n working days · n phases · n blocks · used by n projects".
- **Item card (right):** Kind, Start, Length, Note from template ▾ (phases and milestones), and Standard tasks.
- There are no new single keys on this page: it has buttons only, as now.

## Data
Migration `035_templates_area.sql`:
```sql
-- Hubs with a job: the one area that holds the templates.
CREATE TABLE special_hubs (
    role     TEXT    PRIMARY KEY CHECK (role IN ('templates')),
    note_id  INTEGER NOT NULL REFERENCES notes (id)
);
-- A plan item can be a block (another plan template, placed at `start`) ...
ALTER TABLE plan_items ADD COLUMN block_template_id INTEGER REFERENCES plan_templates (id);
-- ... and a phase or milestone can bring a note made from a text template.
ALTER TABLE plan_items ADD COLUMN note_template_id INTEGER REFERENCES notes (id);
```
The `plan_items.kind` CHECK allows only 'phase' and 'milestone'. To add 'block', the migration rebuilds `plan_items`: create the new table, copy the rows, drop the old one and rename, keeping the ids. A block row has `end = start + length - 1`, worked out when read, and `block_template_id` set.

**Rules for the data:**
- **Deleting a plan template** that others use as a block answers 409 "Used as a block in {names}".
- **Deleting a text template** clears `note_template_id` on the items that use it.
- **Trash** keeps the text template notes as notes do; a trashed one is skipped on apply.

## API contract
| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| GET | /api/template/area | — | `{"id": 7, "title": "Templates"}` | — |
| POST | /api/template/create | `{"title": "Incident note", "body": ""}` | `{"note": {...}}`, parent = templates area | 400, 409 as now |
| GET | /api/plan_templates | — | as now; each template also has `"days": n`, `"blocks": n`, `"used_as_block": n`, and its items carry `"block_template_id"`, `"block_title"`, `"note_template_id"`, `"note_template_title"` | — |
| POST | /api/plan_template/create | `{"title": "Incident response"}` (`area_id` ignored) | as now | as now |
| POST | /api/plan_template/item | as now plus `{"kind": "block", "block_template_id": 4, "start": 4}` or `{"kind": "phase", ..., "note_template_id": 31}` | as now (the item, with the fields above) | 400 loop "A template can't contain itself"; 404 unknown template |
| POST | /api/plan_template/item/update | `{"id": 9, "start": 4}` and/or `{"id": 9, "note_template_id": 31 or null}` | as now | 400 loop; 404 |
| POST | /api/plan_template/remove | as now | as now | 409 "Used as a block in …" |
| POST | /api/plan_template/apply | as now | as now plus `"notes": [ids of filled notes]` | as now; 400 loop |
| POST | /api/note/delete and /api/note/archive (existing) | — | — | 409 "Templates live here: move or delete them first" for the templates area while it holds templates |

## Files
- **Backend lane:**
  - Migration and repositories: `paradigm/db/migrations/035_templates_area.sql`, `paradigm/db/special_hubs_repo.py` (new: `templates_area()`, `ensure()`), `paradigm/db/templates_repo.py`, `paradigm/db/plan_templates_repo.py` (blocks, loop check, expand on apply, note fill), `paradigm/db/notes_repo.py` (move rule, trash/archive guard).
  - Filling: `paradigm/templates/fill.py` (new; the box-to-task parsing).
  - Routes: `paradigm/api/templates.py`, `paradigm/api/plans.py`.
  - Start-up: `paradigm/app.py` (calls `ensure()` at start-up).
  - Tests: `tests/python/` (ensure in all its cases, loops, nested expand dates, filling and tasks, guards).
- **Frontend lane:**
  - Templates dashboard: `static/js/hubs/hub-sections.js` (`DASHBOARD_LAYOUT.templates` and its sections; the area Plan templates section removed elsewhere), `hubs/hub-panel.js`.
  - Pages and routing: `pages/landing-page.js` and `pages/landing-model.js` (`&templates` removed or redirected), `notes/page-views.js`, `main.js` (the Templates icon target).
  - Template code: `templates/template-commands.js` (create under the area), `plan/template-page.js` (+ Block, block bars, Note from template), `plan/plan-commands.js` (block dialog, apply message), `plan/api.js`.
  - Groups: `notes/hub-groups.js` (templates no longer top-level).
  - Tests: `tests/js/`, including the `fillTemplate` shared cases.

## Acceptance checks
1. **Start-up:** on sample data with two plan templates on different areas and three text templates, start the app. An area "Templates" exists, holding all five. The Templates icon opens its dashboard with both sections.
2. **Creating:** + Text template makes "Incident note" and opens it in the note window. + Plan template makes "Deployment" and opens its page.
3. **Blocks:** build Deployment (two phases, 1 day each) and Incident response (Triage day 0, Fix days 1–3, milestone SLA met day 3, then + Block Deployment at day 4). The chart shows the dashed block with Deploy and Verify under it, and the summary says 6 working days.
4. **Note from template:** on Triage set Note from template = Incident note, whose text has `## Incident {{title}}`, `Opened {{date}}` and two `- [ ]` lines. Apply Incident response to a project from Mon 30 Nov 2026:
   - the project gets Triage (30 Nov), Fix (1–3 Dec), SLA met (3 Dec), Deploy (4 Dec) and Verify (7 Dec);
   - Triage's note reads "## Incident Triage", "Opened 2026-11-30";
   - Triage has the two tasks.
5. **Refusals:**
   - Adding Incident response as a block inside Deployment is refused with "A template can't contain itself".
   - Trashing the Templates area is refused.

## Not in this feature
- Blocks that start mid-phase of another.
- Editing a block's contents from inside the outer template.
- Text templates in other areas.

## As built
- **`{{date}}` is ISO everywhere** (Tyson, 2026-11-28). `fillTemplate` fills `{{date}}` as given, so Insert template and New note from template write the day as before this feature ("2026-11-24"); on apply the server fills it with the item's start day as YYYY-MM-DD (`paradigm/templates/fill.py` `day_text`, which replaced the locale-free "Mon 30 Nov 2026" words). The shared JS/Python fill cases use the ISO day.
- **Note from template message:** "Triage's note will come from "Incident note"" (the item's name bare, so no quote-apostrophe clash), or ""Triage" brings no note"; `templates-model.js` `noteChoiceText`.
- **Focus:** Esc or Cancel on the Apply to a project… dialog of a plan template page goes back to the Apply button (found again by `data-focus-key` when the head was redrawn), as the At day dialog does; tested in `tests/js/test_templates_area.js`.
- **Focus after a redraw (post-merge re-check):** the page keeps the focused control's `data-focus-key` across `show()`, so a Note from template pick stays on its select (`note-template-<item id>`) and Enter on Apply to a project… lands back on Apply.
- **API table:** the guarded routes are `/api/note/delete` and `/api/note/archive` (there is no `/api/note/trash` or `/api/hub/archive`).
- **Review findings confirmed:** `update_item` checks `note_template_id` only when the change carries it, so an item whose text template is in the Trash can still be moved and renamed (choosing a trashed one is still refused); `GET /api/template/area` only reads and answers 404 when the area is gone, the area being made only by `ensure()` at start-up and by the create paths.
- **Files beyond the plan:** `paradigm/db/plan_blocks.py` (reading through blocks: length, loop check, expand), `static/js/templates/templates-model.js` (counts, outline, use, loops, the apply and refusal messages; pure) and `static/js/templates/template-lines.js` (the text templates' first lines for the dashboard); the guard also touches `paradigm/api/notes.py` and `paradigm/db/trash_repo.py`. Tests: `tests/python/test_templates_area.py`, `tests/js/test_templates_area.js`.
- **Plan Templates rows:** the detail line is "n working days · n phases · n blocks · used by n projects" (or "used as a block in n"), and the outline (its phases, then "then the {block} block") is a line under the row.
- **Note window tree:** the Templates group is gone; text templates show under the Templates area in Areas.
- **Migration:** `035_templates_area.sql` (built as 034; the batch merge renumbered it, as 059 took 034).
