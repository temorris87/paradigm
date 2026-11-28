# 046 Time off Kind sizing

Status: built (2026-11-28)
Backlog item: "Time off Kind on setting page should match the UI, the sizing is weird. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

Figma (Paradigm UI, Redesign, row "Round 4"): Settings `59:1995`, the "Time off and sick time" card.

## What it does
On Settings, in "Time off and sick time", the add row's fields all have one look:
- Kind (select), From, To (dates), Hours and Note.
- **The same height** (the `--sp`-based control height the other Settings inputs use: 33 px in the Figma), font (`--font-ui`, `--fs-sm`), border (`--border-control`), radius, padding and background.
- The labels sit above the fields as in Codes and hours, and the fields line up along their bottom edge.
- **Kind** shows the standard chevron at its right (the theme's `color-scheme` native arrow, or the app's chevron if Settings already uses one elsewhere), with padding matching the text inputs.
- **Widths** follow the Figma: Kind 120, From 130, To 130, Hours 100, Note 170. Add follows the row.
- **On a narrow window** (Settings' cards at 1000 px), the row wraps whole fields to the next line, never squashing one.

The shared rule goes on `.time-input` (`box-sizing: border-box`, `height`, `line-height`, `padding`), so the Timesheet's own selects and inputs line up the same way (default, approved by Tyson, 2026-11-28).

## Data
None.

## API contract
None.

## Files
- Frontend lane:
  - `static/css/timesheet.css` (`.time-inline`, `.time-input`, `.time-field`)
  - `static/js/timesheet/time-settings.js`, only if a class or wrapper is needed
  - a JS test that draws the time-off form and checks every control's computed height is equal, including after a theme switch
- No backend lane, `integrate: false`.

## Acceptance checks
1. At 1600 px on Settings, Time off and sick time: Kind, From, To, Hours and Note have the same computed height (within 1 px) and share a bottom edge.
2. The same holds at 1000 px, where the row may wrap but no field shrinks below its width.
3. Kind's chevron shows, and its text is not clipped.
4. Adding a time-off entry still works: kind, dates, hours and note are saved and listed.
5. On the Timesheet, the selects and inputs still line up with each other. The grid is unchanged.

## Not in this feature
Any change to what time off stores or how it is listed.

## As built
- `.time-input` is `box-sizing: border-box`, `height: calc(var(--sp-6) + 1px)` (33 px), `padding: 0 var(--sp-2)`, `line-height: calc(var(--sp-6) - 1px)`, `--radius-sm`, `--font-ui` at `--fs-sm`. Kind keeps the native select arrow drawn for the theme's `color-scheme` (Settings has no app chevron of its own).
- The add form is `.time-inline time-inline--off`; its fields are `flex: none` with `.time-field--kind` (7.5rem), `--date` (8.125rem), `--hours` (6.25rem) and `--note` (10.625rem), and the input fills its field. A label wider than its field wraps; the fields still share a bottom edge.
- `time-settings.js`'s `field()` takes an optional size class as its last argument.
- Test: `tests/js/test_time_off_form.js`, which draws the form in an iframe with the real stylesheets, at a wide and a narrow card width and in both themes.
- No fix rounds.
