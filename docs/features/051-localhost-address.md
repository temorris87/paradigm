# 051 Open the app at paradigm.localhost

Status: built (2026-11-28)
Backlog item: "Open the app at `http://paradigm.localhost:PORT/` as well as `127.0.0.1` and `localhost`: Chrome, Edge and Firefox resolve `*.localhost` to loopback themselves, so no hosts file or admin rights are needed on Windows. Add it to the Host/Origin allowlist (`paradigm/web/security.py`) make it the address the launcher opens; settings kept in browser storage stay per address."
Decided with Tyson: 2026-11-28
Lanes: backend, frontend
Migration: none

## What it does
- **New address.** The server answers at `http://paradigm.localhost:PORT/` as well as at `127.0.0.1` and `localhost`. `paradigm.localhost` joins `LOCAL_HOSTS` in `paradigm/web/security.py`, so both the Host check and the Origin check accept it, with or without the port as now.
- **The launcher opens it.** The launcher opens `http://paradigm.localhost:PORT/`, both on a fresh start and when a Paradigm is already running.
  - A new `Config.browser_url` property (`paradigm/config.py`) gives that address.
  - `Config.url` stays the bind/probe address on `127.0.0.1`.
  - `paradigm/app.py` opens `browser_url` where it opened `url`.
  - The server still binds `127.0.0.1` only, and `instance.py`'s probe still uses `127.0.0.1`.
- **Popup messages.** The two "allow popups" messages that name `127.0.0.1` (`static/js/notes/app.js`, `static/js/tasks/task-commands.js`) say "allow popups for this address" instead.
- **Storage is per address (default, approved by Tyson, 2026-11-28).** Browser storage (key hints, recent notes, window placement) is kept per address. The first visit to the new address starts with defaults, and nothing is migrated. `paradigm/web/CLAUDE.md` says so. Both windows open on the same address, because the main window opens the note window relative to itself, so BroadcastChannel keeps working.

## Data
None.

## API contract
No new routes. Security behaviour:

| Request | Result |
|---|---|
| any GET with `Host: paradigm.localhost:PORT` | served as for `127.0.0.1:PORT` |
| POST with `Origin: http://paradigm.localhost:PORT` | accepted |
| `Host: evil.localhost:PORT` or `Host: example.com` | 403, as now |
| POST with `Origin: http://other.localhost:PORT` | 403 |

## Files
- Backend lane:
  - `paradigm/web/security.py`, `paradigm/config.py`, `paradigm/app.py`, `paradigm/web/CLAUDE.md` (the address and per-address storage).
  - Tests: `tests/python/test_security*.py` (Host and Origin for `paradigm.localhost`, with refusals for other `*.localhost` names) and a config test for `browser_url`.
- Frontend lane: `static/js/notes/app.js`, `static/js/tasks/task-commands.js` (message text only).
- `integrate: false`: no API between the lanes.

## Acceptance checks
1. Start on sample data (`--data` temp, `--no-browser` if there is one). `GET http://paradigm.localhost:PORT/` in a real browser shows the app.
2. A POST from that page (e.g. creating a note) succeeds. A request with `Host: evil.localhost:PORT` gets 403.
3. The URL the launcher would open (logged or tested) is `http://paradigm.localhost:PORT/`.
4. Opening the note window from the main window at that address keeps both windows in step: an edit in the note window redraws the main window.

## Not in this feature
Copying localStorage from the old address; changing the bind address.

## As built
- Built as planned, with no fix rounds. `BROWSER_HOST = "paradigm.localhost"` in
  `paradigm/config.py` backs `Config.browser_url`; the startup and "already running" log lines
  name `browser_url` too. `LOCAL_HOSTS` in `paradigm/web/security.py` gains `paradigm.localhost`;
  any other `*.localhost` Host or Origin is refused. Tests: `tests/python/test_security.py`,
  `test_config.py`, `test_app.py`.
- No new files and no migration.
