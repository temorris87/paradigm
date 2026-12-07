# 110 Window layout on launch

Status: built (2026-12-07)
Backlog item: "Window layout on launch: on a wide screen (any resolution, e.g. the work screen's
3840x1600) the app opens on the left 2/3 and notes on the right 1/3; on a laptop screen both open
full screen. A default note page in the Inbox opens with the app, so there is always a notepad
beside it; opening a different note takes over that window."
Decided with Tyson: 2026-12-07
Lanes: backend, frontend (integrate: yes, one new route)
Migration: 044_notepad.sql

## Why
109 opens the main window as a Chromium `--app` window, but the browser puts it wherever it was
last. The note window already goes to the right third on a wide screen (`noteWindowBox`,
`static/js/windows/note-window.js`). Tyson wants the main window on the left two thirds, and
a notepad open on the right from the start.

## What it does
- **Wide screen.** The rule is the existing `isWideScreen`: available width ≥ 2400 CSS px and
  over 2.1 times the height. So it follows any resolution and scaling. The main window moves itself to the left 2/3 of the
  available area, at full height. Its right edge meets the note window's left edge exactly; the
  same `toDevicePixel` rounding is used. The notepad window opens on the right 1/3.
- **Laptop screen** (not wide). The main window fills the available area. That is a maximised
  look, keeping the taskbar and title bar, not F11 full screen (Tyson, 2026-12-07). No notepad
  opens at launch (Tyson, 2026-12-07). The first note opened opens the note window full screen,
  as today.
- **Settings' Note Window card** (By Screen / Right Third / Whole Screen) now drives both
  windows. Right Third gives the 2/3 + 1/3 split; Whole Screen gives full size and no notepad at
  launch.
- **When it happens.** It happens only in an app window (`window.locationbar.visible === false`;
  a normal tab can't move itself), and only on the window's first load in the session
  (sessionStorage mark, like `placeOnFirstLoad`). After that, moving the window by hand sticks;
  reloading doesn't move it back.
- **The notepad.** It is one note in the Inbox titled "Notepad", made the first time it is
  needed.
- **Opening the notepad at launch** (Tyson, 2026-12-07). The main window starts. If the screen
  is wide and no note window answers on the BroadcastChannel, it calls
  `POST /api/window/notepad`. The server finds or makes the Notepad note, then opens a second app
  window at `/note.html?note=ID&notepad=1`. The browser won't let a page open a window nobody
  clicked for, so the server opens it. That window places itself on the right 1/3: the existing
  first-load placement, allowed now when `notepad=1` is set, not only with an opener.
- **Opening another note takes over the notepad window.** The notepad wasn't opened by the main
  page, so `window.open("", "paradigm-note")` can't find it: the windows are in separate browser
  groups. A new `static/js/windows/note-presence.js` follows the live-ask/live pattern:
  - The note window announces `note-here` on load and answers `note-ask`.
  - It sends `note-gone` on `pagehide`.
  - The main window asks once at start and keeps a flag.
  - `openNoteWindow`: when the flag says a note window is there and it isn't one this page
    opened, it sends the `open` message (the note window loads the note and calls
    `window.focus()`) and doesn't call `window.open`. Otherwise it works as today.
  - `showMainWindow` (Dashboard, Home… from the note window): with no opener, it sends its
    message, and it opens a new main window only when no main answers `main-here` the same way.
    So it never makes a second main window.
- Closing the notepad window is fine. The next note opened opens a note window as today.
- With `--tab`, or when no app-window browser was found, nothing is placed and no notepad opens;
  it behaves as today. The server answers `{opened: false}` and never opens a tab for the notepad.

## Data
Migration 044 rebuilds `special_hubs` so that `role` allows `'templates'` and `'notepad'`. It
copies the rows across.
- The notepad is the note recorded under role `notepad`. Find-or-make, in
  `paradigm/db/special_hubs_repo.py` (a `Notepad` class beside `TemplatesArea`):
  1. the recorded note, if it is live;
  2. else a live top-level Inbox note titled "Notepad";
  3. else a new Inbox note "Notepad", numbered "(2)" if the title is taken.
- It isn't protected. It can be renamed, filed, moved or trashed like any note (Tyson, 2026-12-07).
  When it is trashed, the next launch makes a new one. Restoring the old one doesn't make it the
  notepad again. Purge deletes its `special_hubs` row, as it already does for any role.

## API contract
| Method | Path | Request JSON | Response JSON | Errors |
|---|---|---|---|---|
| POST | /api/window/notepad | `{}` | `{"id": 12, "opened": true}` | 429 `{"error": "already opening"}` within 10 s of the last one |

- `opened` is false when the launcher isn't in app-window mode (`--tab`), was started with
  `--no-browser` (added in the fix round, see As built), or the browser couldn't be started. It never falls back to a tab. `id` is always the notepad's note id, so the page may
  use it.
- The server opens the window with `open_app_window(url, fallback=False)`, a new keyword on
  `paradigm/browser/opener.py`. The URL is `Config.browser_url + "note.html?note=ID&notepad=1"`.
  The existing Host, Origin and Sec-Fetch checks apply. The 10 s lock stops a reload loop from
  opening a stack of windows.

## Files
- Backend lane: `paradigm/db/migrations/044_notepad.sql`, `paradigm/db/special_hubs_repo.py`
  (Notepad), `paradigm/api/windows.py` (new, `WindowsApi`), `paradigm/browser/opener.py`
  (`fallback=` keyword), `paradigm/app.py` (`install_apis` gets the opener and config), and
  tests under `tests/python/`.
- Frontend lane: `static/js/windows/note-window.js` (`mainWindowBox`, `placeMainOnFirstLoad`,
  `placeOnFirstLoad` for `notepad=1`, `openNoteWindow` and `showMainWindow` with presence),
  `static/js/windows/note-presence.js` (new), `static/js/main.js` (place, ask, request the
  notepad), `static/js/note-main.js` (announce, focus on open),
  `static/js/settings/settings-page.js` (help text: the setting places both windows), and tests in
  `tests/js/test_tasks_calendar.js` or a new `tests/js/test_note_presence.js` (imported in
  `tests/js/index.html`).

## Acceptance checks
1. `mainWindowBox` on 3840×1600 (and 5120×2160, a 150% scaled 2560×1067, 3440×1440): the main
   box's right edge equals `noteWindowBox`'s left edge, at full height. On 1280×690 (laptop) it is
   the whole available area. Right Third and Whole Screen force either (JS unit).
2. In an app window, the first load moves the main window to its box. A reload doesn't. A normal
   tab never calls `moveTo` (JS unit with a fake window).
3. `POST /api/window/notepad` on a new database makes an Inbox note "Notepad" and returns its id.
   A second call returns the same id. If "Notepad" is taken by a filed note, it makes
   "Notepad (2)". If the recorded notepad is trashed, it makes a new one (Python unit).
4. With `app_window` false, or the opener failing: `{opened: false}`, and no tab is opened
   (Python unit with an injected opener). A second call within 10 s gets 429.
5. Migration 044 keeps an existing templates row (Python migration test).
6. Presence: a note window that answers `note-ask` makes `openNoteWindow` send `open` and not
   call `window.open`. With no answer it calls `window.open` as today. `showMainWindow` with no
   opener and a main that answers doesn't open a window (JS unit with fake channels).
7. Browser check (headless Chrome, sample data): the main page with `notepad`-style startup calls the
   route once. `/note.html?note=ID&notepad=1` loads the notepad. An `open` message sent to it
   loads another note in that window. Trashing the notepad and calling the route again gives a
   new id.
8. By hand on this Mac with real Chrome (left for Tyson if the driver can't see real windows):
   `python3 paradigm.py --data <tmp>` with the setting on Right Third gives the main window on the
   left 2/3 and the notepad on the right 1/3. Enter on a note in the main window opens it in the
   notepad window, and no third window appears.
9. On Windows (Tyson, the work PC at 3840×1600): the same, plus the note window comes forward
   when a note is opened from the main window.

## Not in this feature
- A tab-mode notepad (with `--tab`).
- Remembering where Tyson moved the windows across launches. Each launch places them again.
- Several monitors: the screen the main window is on is the one used.
- Protecting the notepad from trash.

## Decisions
- The server opens the notepad as a second app window at launch (Tyson, 2026-12-07).
- The notepad is the recorded note wherever it goes; trashed means a new one at the next launch
  (Tyson, 2026-12-07).
- Title "Notepad" (Tyson, 2026-12-07).
- Laptop: only the main window at launch; "full screen" = the available area, not F11 (Tyson, 2026-12-07).

## As built
- Two more frontend files than planned: `static/js/windows/launch-layout.js`
  (`startWindowLayout`, called from `main.js`: announces the main window, follows the note
  window, places the main window on its first load, and on a split screen with no note window
  answering within 400 ms asks for the notepad; a 429 or a server away is swallowed) and
  `static/js/windows/api.js` (`windowsApi.notepad`). `main.js` gets one call instead of the
  logic.
- `note-window.js` exports `splitsScreen(screen, mode)` (was the private `isSplit`) and
  `isAppWindow(win)`; the main window's first-load mark is its own sessionStorage key
  (`paradigm.mainWindowPlaced`). `openNoteWindow` sends the `open` message only while the note
  window that answered isn't the one this page opened (`openedHere`).
- Presence messages carry `from`, one id per window, so two main windows (two tabs) are told
  apart; a page back from the back-forward cache announces itself again.
- Settings' Note Window card: the three help texts now describe both windows, and choosing one
  says "Windows: …", with the main window and the notepad taking their place at the next launch.
- Backend: `app.notepad_opener(config)` gives the route its opener; `build_server` and
  `install_apis` take it as `window_opener`, and `tests/python/helpers.py`'s `RunningServer`
  passes one that opens nothing, so no test starts a real browser.
- Fix round 1 (browser check): with `--no-browser` the route still opened a real Chrome app
  window, as `--no-browser` leaves `app_window` on. `notepad_opener` now returns None unless both
  `config.app_window` and `config.open_browser` are on, so `--no-browser` answers
  `{"id": N, "opened": false}` like `--tab`. Same route, method, fields and 429; a test covers it.
