# 050 The \ menu

Status: built (2026-11-28)
Backlog item: "A \ context menu on vim pages, outside of vim edit mode (normal mode): typing \ pops up a menu where I get to see options for commands, building onto the \ keys that are there (\t \q \d). Example, :diagram is a necessity because I won't always remember that. Audit other commands that might make sense here. (Figma first)"
  (Settled 2026-11-28: the menu pops up as soon as \ is pressed, with no delay.)
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

Figma (Paradigm UI, Redesign, row "Round 4"): `59:1335` (Note window · \ menu).

## What it does
**`\` opens the menu at once.** In the note window's editor, in normal mode, `\` opens a menu just under the cursor's line, left-aligned near the cursor (Figma `59:1335`).
- Visual mode does the same: the capture lines act on the selection, as `\t` `\q` `\d` do now.
- Insert mode types `\` as always.

**The menu's lines.** Each line is a key cap, the command's words and the command, dim, on the right (`\t`, `:diagram`...), in three groups (the audit, approved by Tyson, 2026-11-28):

| Group | Key | Words | Runs | Shown when |
|---|---|---|---|---|
| CAPTURE | `t` | Task… | `\t` capture (the sheet) | always |
| CAPTURE | `q` | Question… | `\q` | always |
| CAPTURE | `d` | Decision… | `\d` | always |
| CAPTURE | `u` | Take capture back | `\u` | the line has a capture |
| INSERT | `D` | Diagram… | `:diagram` | always |
| INSERT | `T` | Table… | `:table` | not inside a table or fence |
| INSERT | `p` | Template… | `:template` | always |
| INSERT | `m` | Meeting… | `:meeting` | the note has a hub |
| THIS NOTE | `a` | Attendees… | `:attendee` | a meeting |
| THIS NOTE | `w` | With people… | `:with` | a decision or question |
| THIS NOTE | `l` | Log status… | `:log` | a project or area |
| THIS NOTE | `s` | Sort the table | `:tsort` | the cursor is in a table |
| THIS NOTE | `c` | Copy table | `:tcopy` | the cursor is in a table |
| THIS NOTE | `e` | Export as a web page | `:export` | always |

- **Lines that don't apply are left out**, never greyed. The command table's own `onNote`, `noteOnly` and kind checks, plus the editor's table and fence test, decide.
- A command that takes words (`:meeting`, `:with`, `:attendee`, `:template`) opens the same picker or dialog its menu or palette entry opens today, or the ex line pre-filled (`:meeting `) when it has none.

**Keys in the menu.** They go in `ui/ui-keys.js`, in a new `leader` scope, so the ? list and tests read them.
- **A line's key runs it at once,** so `\t`, `\q` and `\d` typed fast behave exactly as now.
- **j/k or ↓/↑** move the highlight, and **Enter** runs the highlighted line.
- **Esc**, `\` again, or a key with no line closes the menu with nothing done. The text, cursor and mode are unchanged, and there is no bell.
- **The 1 s leader timeout** no longer applies while the menu is open.
- A click on a line runs it. A click outside closes the menu.

**The foot line**, dim: "type a key · j k Enter · Esc closes".

**One source.** The lines come from `notes/commands.js`: each command shown gets a `menu: { key, group, words? }` field, and the capture rows come from the editor's leader table (`editor/keys.js` `CAPTURE_KEYS`, plus `\u`). So `:`, the palette and `\` never disagree.

**Editor side.** `<pd-editor>` stays notes-agnostic.
- On `\` in normal or visual mode, it emits a new `leader` event, `{ phase: "open", rect }`, where rect is the cursor's box in viewport px, and waits for the host's answer.
- The host shows the menu and takes the keys while it is open. It then either calls `editor.leaderKey(key)`, which runs the editor's own `\t`/`\q`/`\d`/`\u` as today (capture events unchanged), or runs the note command itself. Either way it closes with `editor.leaderDone()`.
- **A host with no listener** keeps today's behaviour: the 1 s timeout and quiet cancel. So other uses of `<pd-editor>` are unaffected.

## Data
None.

## API contract
None.

## Files
- Frontend lane:
  - `static/js/editor/keys.js`, `static/js/editor/vim.js`, `static/js/editor/pd-editor.js` (the `leader` event, `leaderKey` and `leaderDone`)
  - new `static/js/notes/leader-menu.js` (the menu's lines for a note and cursor place, pure) and `static/js/notes/leader-menu-view.js` (drawing it at the rect)
  - `static/js/notes/capture-actions.js` (wire it)
  - `static/js/notes/commands.js` (the `menu:` fields)
  - `static/js/ui/ui-keys.js` (the `leader` scope)
  - `static/css/leader-menu.css`
  - tests: the lines per kind and place, the keys, and the editor's leader event with and without a host
- No backend lane, `integrate: false`.

## Acceptance checks
1. In the note window's normal mode on a meeting note, `\` shows the menu at once, under the cursor line, with CAPTURE t q d, INSERT D T p m and THIS NOTE a e. There is no l (not a project) and no s or c (not in a table).
2. `\t` typed fast opens the capture sheet for the line, exactly as before; the same for `\q` and `\d`.
3. `\` then `D` opens Insert diagram…, and the block goes in below the cursor.
4. With the cursor in a table, the menu shows "Sort the table" and "Copy table", and leaves out "Table…".
5. `\` then `j`, `j`, Enter runs the third line.
6. `\` then Esc closes the menu: the text, cursor and normal mode are unchanged, and no capture happens.
7. In insert mode `\` types a backslash.
8. In visual mode, `\` then `t` captures the selection, as before.
9. On a project note the menu shows "Log status…", and `l` opens it.

## Not in this feature
A `\` menu in the main window (Tyson, 2026-11-28: note window only); user-defined entries.

## As built
- Built as planned, frontend only; no API or data changes. The editor's `leader` event is
  cancelable: a host that calls `preventDefault()` on it holds the leader with no timeout; with
  no host taking it, the 1 s timeout and quiet cancel stay.
- `menu.when` values in `commands.js`: `hub`, `meeting`, `record`, `status` (the note is itself
  a live, unarchived project or area, as the note menu's Log status…), `table`, `notTable`
  (neither in a table nor in a fence). `menu.ask` gives Meeting…, Attendees… and With people…
  their card's dialog or picker (`newMeetingDialog`, `hubLineControls`), so no line falls back
  to a pre-filled ex line. `:template` and `:diagram` open their own dialogs with no argument.
- Capture lines carry their words in `editor/keys.js` (`CAPTURE_KEYS`, now exported, and
  `\u`, a `words` field on each).
- Browser fix round 1: the highlight is no longer taken by `pointerenter`. Only a `pointermove`
  with real movement inside the menu moves it, so a menu opening under a resting pointer starts
  on the first line and `\ j j Enter` runs the third line. And when the menu fits neither below
  nor above the cursor's line, it goes on the side with more room with its max-height cut to
  that room (it scrolls), so it never covers the cursor's line.
