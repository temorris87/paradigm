# 109 App window

Status: built (2026-12-07)
Backlog item: "App window: load the app in its own window (no tabs or address bar) when the OS has a
browser that supports it installed, otherwise as a tab in the default browser."
Decided with Tyson: 2026-12-07
Lanes: backend only (no route, no page change: `integrate: false`)
Migration: none

## Why
Today the launcher calls `webbrowser.open(config.browser_url)` (`paradigm/app.py` `run`), so the
main window is always a tab among other tabs. Chromium browsers (Chrome, Edge, Brave, Chromium) can
open a URL as a bare app window with `--app=URL`. Firefox and Safari no longer can. Edge ships with
Windows, so the work PC will always get the window. If there is no such browser, or starting one
fails, the app opens in a tab as it does today.

## What it does
- `python paradigm.py` / double-clicking `paradigm.pyw` opens `http://paradigm.localhost:PORT/` in
  an app window: no tab strip and no address bar. A second launch while Paradigm is already
  running opens it the same way.
- **Which browser** (Tyson, 2026-12-07): the OS default browser if it can do app windows, else
  the first installed of Chrome, Edge, Brave, Chromium.
- **Profile** (Tyson, 2026-12-07): the browser's normal profile (no `--user-data-dir`), so
  sign-ins, extensions and Paradigm's browser-held settings carry over.
- The note window keeps working as it does now. It already opens with `window.open(..., "popup=yes,...")`
  (`static/js/windows/note-window.js`), and from an app window that gives a popup window. The
  main/note names, the BroadcastChannel and Presence (the SSE stream plus the `pagehide` beacon)
  all work the same in an app window, so closing the app window stops the server as closing the
  last tab does.
- Links that open in a new tab (`_blank`) go to that browser's normal window, as before.
- `--tab` (Tyson, 2026-12-07) forces today's behaviour. `--no-browser` opens nothing, as before.
- The log says which one was used: `Opened in an app window (Microsoft Edge)` or
  `Opened in a browser tab`.

## How it finds the browser (backend, pure where possible)
New package `paradigm/browser/`:
- `candidates.py` (pure). Given the platform, the environment, a `which` and an `exists`
  (all injected), it returns the Chromium browsers installed, as (name, path) pairs:
  - Windows: `%ProgramFiles%`, `%ProgramFiles(x86)%` and `%LOCALAPPDATA%` …
    `Google\Chrome\Application\chrome.exe`, `Microsoft\Edge\Application\msedge.exe`,
    `BraveSoftware\Brave-Browser\Application\brave.exe`, `Chromium\Application\chrome.exe`.
  - macOS: `/Applications` and `~/Applications` … `Google Chrome.app/Contents/MacOS/Google Chrome`,
    `Microsoft Edge.app/…/Microsoft Edge`, `Brave Browser.app/…`, `Chromium.app/…`.
  - Linux: `which` of `google-chrome`, `google-chrome-stable`, `microsoft-edge`,
    `microsoft-edge-stable`, `brave-browser`, `chromium`, `chromium-browser`.
- `default_browser.py`. It reads which browser is the OS default, using the stdlib only, and
  returns a family key (`chrome`, `edge`, `brave`, `chromium`, `other`) or None. Any error gives
  None.
  - Windows: `winreg`, `HKCU\…\Shell\Associations\UrlAssociations\http\UserChoice` `ProgId`
    (ChromeHTML, MSEdgeHTM, BraveHTML…).
  - macOS: `plistlib` on `~/Library/Preferences/com.apple.LaunchServices/com.apple.launchservices.secure.plist`,
    the `LSHandlerRoleAll` for URL scheme `http`.
  - Linux: `xdg-settings get default-web-browser` (5 s timeout).
- `choose.py` (pure): it picks the default's family if that family is installed, else the first
  installed of chrome, edge, brave, chromium.
- `opener.py`: `open_app_window(url, …)` runs `[path, "--app=" + url]` with `subprocess.Popen`.
  It sends stdin, stdout and stderr to DEVNULL and detaches the browser
  (`start_new_session` on POSIX, `DETACHED_PROCESS | CREATE_NO_WINDOW` on Windows), so `pythonw`
  flashes no console and closing Paradigm's console doesn't close the browser. Paradigm doesn't
  wait on the browser. If the browser is already running it hands the window to that process and
  quits. When no candidate is found, or `Popen` raises `OSError`, it falls back to
  `webbrowser.open(url)`.
- `paradigm/config.py`: `Config.app_window: bool = True`; `--tab` sets it False.
- `paradigm/app.py`: `run`'s default `open_url` is now a function that uses `open_app_window`
  when `config.app_window` is set and `webbrowser.open` when it isn't. Tests still inject
  `open_url`.

## API contract
None. No route is added or changed.

## Files
- Backend lane: new `paradigm/browser/{__init__,candidates,default_browser,choose,opener}.py`;
  `paradigm/config.py`, `paradigm/app.py`; tests `tests/python/test_browser_*.py` and
  `test_config.py` (`--tab`).
- Frontend lane: none (the note window needs no change). Docs: `paradigm/CLAUDE.md` (layout,
  "How it launches"), `docs/spec/navigation.md` (two windows), README launch line.

## Acceptance checks
1. Windows with Edge only: candidates give Edge, and the command is
   `[msedge.exe, "--app=http://paradigm.localhost:8765/"]` with the detach flags (unit test, injected).
2. Default browser Chrome with Edge also installed: Chrome is chosen. Default Firefox with Edge
   installed: Edge is chosen (unit tests).
3. No Chromium browser (Linux with only Firefox): falls back to `webbrowser.open` with the
   same URL (unit test).
4. `Popen` raising `OSError` (the browser was moved or deleted): falls back to a tab and logs
   why (unit test).
5. A broken or missing default-browser lookup (a bad plist, no `xdg-settings`, a missing
   registry key) gives None, and the order still picks a browser (unit tests).
6. `--tab` opens a tab; `--no-browser` opens nothing; with Paradigm already running, the second
   launch opens an app window too (unit tests on `run` with `open_url` injected).
7. On this Mac with Chrome: `python3 paradigm.py --data <tmp>` opens an app window (no address
   bar), and Enter on a note opens the note window as a popup. Closing the app window stops the
   server within ~10 s ("Last tab closed" in the log). This is a manual check: the browser
   verifier drives headless Chrome and can't see the window chrome, so it checks that the app
   loads in `--app` mode and that the launcher's log names the window.
8. Windows: Tyson checks on the work PC (`paradigm.pyw`): an Edge or Chrome app window, and
   no console flash.

## Not in this feature
- Placing or sizing the main window from the launcher. Chrome and Edge remember an app window's
  last size and place themselves.
- A Settings toggle. The flag is the opt-out.
- Firefox kiosk/SSB and Safari "Add to Dock" web apps.
- A PWA manifest ("Install Paradigm").

## As built
- Built as planned; backend only, no route, no page change, no migration (the latest is still
  `043_worked_days.sql`). The integrate step and fix round 1 found nothing to change.
- `find_browser` (installed candidates, then the default's family, then `choose`) lives in
  `opener.py`; `default_browser.py` reads the default only once a Chromium browser is found.
- `candidates.installed` returns `Browser(family, name, path)` records, one per family, in the
  order chrome, edge, brave, chromium. On Windows the environment names are matched ignoring
  case; on macOS `/Applications` is searched before `~/Applications`.
- `default_browser.family_of` maps ProgIds, bundle ids and `.desktop` names by prefix
  (Chromium's before Chrome's); anything else is `other`, an empty value None. On macOS the
  plist's `LSHandlers` entry with `LSHandlerURLScheme` `http` gives `LSHandlerRoleAll`; none
  (Safari) is None.
- `app.browser_opener(config)` picks `open_app_window` or `open_in_tab`; `run`'s `open_url`
  defaults to None and is filled from it, so tests still inject their own.
- Extra log lines beside the two planned: "No Chrome, Edge, Brave or Chromium found for an app
  window", "Could not start <name> (<path>): <error>" on an `OSError`, and "No browser could be
  opened: go to <url>" when `webbrowser.open` also fails.
- The `--no-browser` help now reads "start the server without opening a browser".
- Tests: `tests/python/test_browser_candidates.py` (candidates and choose),
  `test_browser_default.py`, `test_browser_opener.py`, and `test_app.py` / `test_config.py`
  for `--tab`, `--no-browser` and the second launch. Checks 7 and 8 stay manual.
