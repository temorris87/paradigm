# 048 Key hints off unless switched on

Status: built (2026-11-28)
Backlog item: "The key hints at the bottom should only show if it's toggled on in the settings. (Figma first)"
Decided with Tyson: 2026-11-28
Lanes: frontend
Migration: none

Figma (Paradigm UI, Redesign, row "Round 4"): Settings `59:1995`, the "Key hints" card. Every Round 4 frame shows no hint bar, as it is off by default.

## What it does
**A Key hints card on Settings.** It sits after Note window and has its own index entry "Key hints".
- The card reads: "Key hints. The bar of keys at the foot of each window. ? lists every key either way."
- It has one switch: **Show the key-hint bar**. Next to it, dim: "Off (the default): the page gets the room".
- The switch is a real checkbox styled as a switch (role `switch`, Space toggles it), with the one focus ring.

**Off by default** (Tyson's backlog item; default, approved by Tyson, 2026-11-28).
- When off, the `<footer class="key-hints">` is hidden in both windows, and its grid row collapses, so the page and the note editor get the 35 px.
- When on, the bar shows exactly as today.

**Stored in the browser:** localStorage `paradigm.keyHints` = `"on"` or `"off"`. A missing value means off. Access is guarded like `paradigm.noteWindow`, since storage can be off.
- Both windows follow a change at once: the other window hears the `storage` event, and the window that changed applies it directly.

**`?` still opens the all-keys list** in the main window with the bar off. The note window's fixed hints follow the same switch.

**Settings keys:** the card is reached like the others (index, `j`/`k`, `f` letters), and Space or Enter on the switch toggles it.

## Data
None (localStorage only).

## API contract
None.

## Files
- Frontend lane:
  - `static/js/settings/settings-model.js` (the section and its index entry)
  - `static/js/settings/settings-page.js` (the card)
  - new `static/js/ui/key-hints-pref.js` (get, set and listen; pure apart from storage)
  - `static/js/ui/key-hints.js` or the two windows' wiring (`main.js`, `note-main.js`) to hide or show the footer
  - `static/css/base.css` (the hints grid row collapses when hidden, both windows)
  - `static/css/key-hints.css`, `static/css/settings.css` (the switch)
  - tests: the pref's default and guard, and the settings model's new section
- No backend lane, `integrate: false`.

## Acceptance checks
1. In a fresh browser profile, the main window and the note window show no key-hint bar, and the page reaches the window's foot.
2. Settings shows a Key hints card with its switch off, and the index lists Key hints.
3. Turning the switch on shows the bar in the main window at once and in an open note window without a reload. Turning it off hides both.
4. The choice survives a reload.
5. With the bar off, `?` still opens the all-keys list.
6. The switch works by keyboard (Space) and shows the focus ring.

## Not in this feature
Hiding the bar per view; Live's own hiding (049 hides it on Live whatever the switch says).

## As built
- Built as planned, frontend only; no fix rounds.
- The switch is drawn by `settings-page.js` from words kept in `settings-model.js`
  (`KEY_HINTS_WORDS`), and the card sits second in the index, after Note window.
- `key-hints.js` is untouched: `key-hints-pref.js` sets `<html data-key-hints="on|off">`, and the
  CSS does the rest. `key-hints.css` hides `.key-hints` and sets `--key-hints-height` to 0 unless
  the attribute is `"on"`, and `base.css` collapses the main window's grid row. With no attribute
  yet, the bar counts as off, so it never flashes up while a page loads.
- `main.js` and `note-main.js` each call `followKeyHints()` once. That window's own
  `setKeyHints` reaches it through a listener, and the other window's change reaches it through
  the `storage` event (a cleared storage means off).
- Enter on the switch toggles it through a new `toggle` action in `settings-keys.js`, which
  fires only on a `role="switch"` checkbox. Enter on a button or on the Observed checkbox
  stays theirs. Space is the checkbox's own.
- Tests: `tests/js/test_key_hints_pref.js` (new) and `tests/js/test_settings.js` (the section,
  its words, Enter on a switch, the switch turning the attribute on and off).
