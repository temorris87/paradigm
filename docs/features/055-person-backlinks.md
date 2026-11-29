# 055 Person page: Backlinks front and centre

Status: built (2026-11-28)
Backlog item: "The backlinks should be front and center on the person page and the Notes section should be where the backlinks are: switch their places. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none
Figma: Person `64:3083` (Round 5 row). Figma wins.

## What it does
- **Backlinks take the wide left column.** On a person's dashboard (main window), Backlinks takes the wide left column where Notes was. It is unfolded.
  - Its head reads "Backlinks n".
  - Rows: every note that links to the person or @mentions them, newest first. Each row shows its title (a link), a meta line ("Meeting · Customer portal v2 · Wed 25 Nov": kind, hub, date) and one context line, the text around the link or mention, trimmed.
  - The foot reads "Every note that links or @mentions {first}, newest first · Enter opens". Enter opens the row's note as Backlinks did.
  - When there are none: "No notes link here yet."
- **Notes moves to the top of the right column**, above Together. It is unchanged otherwise: rendered text, Edit ↗.
- **Together keeps its rows.** Its quiet "Backlinks n · Archived n" line becomes "Archived n" (unfolds as before). Backlinks no longer folds there.
- **Layout:** `DASHBOARD_LAYOUT.person` (`static/js/hubs/hub-sections.js`): act = `["personBacklinks"]`; know = `["personNotes", "together", "togetherArchived"]`. A new `personBacklinks` section (unfolded, with context lines) reuses `notes/links.js` `linksInto` and `notes/mentions.js`. Column widths are those of `css/person-cards.css`: act spans two card columns, know one.
- **Keys:** Tab order is the three cards, Backlinks, Notes, then Together. `h`/`l` move between Backlinks and the right column. The help text in `hub-keys.js` (Tab row) says so.
- **Note window unchanged:** a person in the note window keeps its section order.

## Data
None. Backlinks are worked out in the browser as now.

## API contract
None (reads `/api/notes`, `/api/links`, `/api/people` as now).

## Files
- Frontend lane: `static/js/hubs/hub-sections.js`, `hubs/hub-panel.js` (if the context line needs a row type), `css/person-cards.css`, `hubs/hub-keys.js` (help text), and a pure helper for the context line, e.g. `notes/backlink-context.js` (tested).
- Tests: layout order, the context line (link and @mention, trimmed), and the empty text.
- `integrate: false`.

## Acceptance checks
1. On sample data, open a person who is @mentioned in two meetings and linked from one note. The left column shows Backlinks 3, newest first, each with its context line.
2. The right column shows Notes (rendered, Edit ↗) above Together. Together's quiet line says "Archived n".
3. Tab goes: cards, then Backlinks, Notes, Together. `l` from a Backlinks row goes to Notes.
4. Enter on a backlink opens that note.
5. A person with no backlinks shows "No notes link here yet."

## Not in this feature
Backlinks on other dashboards; the People page.

## As built
- Layout, keys, foot, empty text and Together's "Archived n" line as planned. Archived notes
  that link or mention the person are in Backlinks too, last and muted, with "archived" on
  the meta line.
- **The link context line is fetched (differs from "Data: none / API: none").** The tree has
  no bodies and `/api/links` sends only link texts, so a `[[link]]` row's line could not be
  worked out in the browser. Instead of a new column and migration, the main window fetches
  each linking note's text with the existing `GET /api/note?id=N` when a person's dashboard
  shows (`static/js/notes/link-texts.js`, `LinkTexts`: once per `updated_at`, a failure not
  asked again until the note changes; a redraw when it arrives). `linkLine` in
  `notes/backlink-context.js` finds the first agenda, then body, line with a `[[link]]` to the
  person (`#heading` and `|label` ignored, case-insensitive) and trims it like a mention's.
  Until the text arrives, or when no line is found, the row reads "Links to {name}". No new
  route or field; Tyson may still want to rule on fetching here.
- **The meta line's day** is a meeting's own day (from `ctx.meetings`); other notes show
  their last-change day. Rows sort newest first by that day, then by last change.
- Rows got `meta` and `context` fields and sections a `caption` (the foot) in
  `hubs/hub-sections.js` / `hub-panel.js`; styles in `css/hub.css` and `css/person-cards.css`.
