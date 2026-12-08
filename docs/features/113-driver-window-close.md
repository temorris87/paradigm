# 113 Browser driver after a window closes

Status: built (2026-12-07)
Backlog item: "Browser driver: `tools/browser_drive.py` keeps working after the window it is driving closes
(it moves to another open window instead of failing with \"No target with given id found\")."
Decided with Tyson: 2026-12-07
Lanes: backend. This feature's backend lane owns `tools/browser_drive.py` and its new test, since
the lanes list no owner for `tools/` (default, approved by Tyson, 2026-12-07). integrate: false.
Migration: none

## Why
`ChromeSession.__init__` attaches to `state["target"]`. Once that page has closed, every command
fails, `window 0` included, until `stop` and `start` are run again. `WebDriverSession` has the
same problem: commands go to the closed window's handle.

## What it does
- **Chrome.** When a command starts, if `state["target"]` is no longer in `cdp.pages(port)`, the
  driver moves to the first window still open, in the saved order (`state["windows"]`, so window
  0 if it is open). It saves that as the target and prints to stderr:
  `note: the window it was on closed; now on window N (<address>)`. Then the command runs.
- **WebDriver** (Firefox, Safari). This applies only to commands that fail with "no such window":
  the driver switches to the first handle in `driver.windows()`, says so in the same words, and
  retries the command once.
- **No window open at all:** `E: no browser window is open; stop, then start again`, exit 1.
- `windows` and `window N` work after a close. `window N` with an N that is out of range says
  `E: no window N (0..M)` and doesn't crash.
- The choice of logic is pure: `pick_target(saved_order, open_now, current)` returns
  `(handle, moved: bool)`. It is unit tested without a browser.

## Files
- Backend lane:
  - `tools/browser_drive.py`
  - `tests/python/test_browser_drive.py` (new: `pick_target` and the `window N` range, using fake
    sessions; no browser started)
- Docs: the driver's docstring and the browser-check notes in `tests/CLAUDE.md`.

## Acceptance checks
1. `pick_target`:
   - The current target still open stays, `moved` False.
   - Current gone with windows [a, b] open gives a, `moved` True.
   - Saved order [a, b, c] with a gone and current c gone gives b.
   - Nothing open gives None (Python unit).
2. `window 5` with 2 windows prints the range error and exits 1 (Python unit with a fake session).
3. Real Chrome (headless, through `start`):
   - Open a second window with `window.open`, then `window 1`.
   - Run `eval 'window.close()'`, then `text`. It prints the note line and the main window's text,
     with no "No target" error.
   - `windows` lists one window. Then `stop`.
4. The Python suite and the gate pass. Nothing outside `tools/` and the new test changes.

## Not in this feature
- A WebDriver test against a real Firefox. Only Chrome is driven here; WebDriver's retry is
  unit-tested with a fake driver.

## As built
- Built as planned; there were no fix rounds. `pick_target` also falls back to any open window
  not in the saved order, so a window opened after the last `windows` still counts.
- Chrome moves before the command (`ChromeSession.live_target`), saves the new target and the
  renumbered order, and closes its browser connection if attaching fails. The note's N is the
  window's number in `windows` order.
- WebDriver also moves when the error-catcher fails with "no such window" while connecting, as
  well as retrying a command once (`run_once_more_if_lost`); other errors are not retried.
- `window N` with N negative is out of range too.
- Tests: `tests/python/test_browser_drive.py` covers `pick_target`, `window N`, the WebDriver
  retry and the Chrome move with fake sessions.
