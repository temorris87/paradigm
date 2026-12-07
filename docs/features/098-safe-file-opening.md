# 098 Safe file opening

Status: built (2026-12-06)
Backlog item: Safe file opening: Open File refuses programs and scripts (`.exe`, `.bat`, `.hta`, `.lnk`, `.ps1`, `.js` and the like), and folders can only be linked or browsed inside the OneDrive folders (SEC-003, SEC-004).
Decided with Tyson: 2026-12-06 (batch 2026-12-06; plan approved, decisions below marked Tyson)
Lanes: backend
Migration: none
Source: docs/security/app-review-2026-12-06.md and docs/performance.md

## What it does, API and acceptance checks
- **Open** (`folders.py` `open_file`, used by files and by saved emails) refuses programs and
  scripts with 400 `"<name>" is a program or script: Paradigm won't open it`. The front end
  already shows server errors as `E: …`. Saved `.msg` emails still open.
- **Link and browse** (`clean_folder`, `link_folder`, `browse`, typed or pasted paths
  included) must be inside a OneDrive root. Otherwise 400 `only folders inside OneDrive can be
  linked`.
- **OneDrive roots:** also found under macOS's `~/Library/CloudStorage/OneDrive-*`. With none
  found, the home folder is still the root, as today.
- **Checks:**
  1. Opening a `.exe`, `.hta` or `.lnk` in a linked folder is refused, while `.docx`, `.pdf`
     and a saved `.msg` open.
  2. Linking or browsing `C:\Windows` or `/etc` gives 400.
  3. A folder under the root links and lists as before.

No route, request or response shape changes; errors are the existing JSON `{"error": ...}` with the status named above.

## Batch decisions (Tyson, 2026-12-06)
- **098:** Open refuses a fixed list of programs and scripts:
  `.exe .com .bat .cmd .ps1 .vbs .vbe .js .jse .wsf .wsh .hta .msi .msp .scr .pif .cpl .lnk .url
  .reg .jar .app .command .sh`. Everything else opens as now.
- **098:** folders already linked from outside OneDrive keep working, still under the programs
  rule. Only new links must be inside OneDrive.
- **097:** `data:` images are not drawn. Only `http(s)` and `/api/image?id=N` are.

## Overlaps with the other features in this batch
- **097 and 098:** both change `paradigm/files/folders.py` (`clean_folder`, `clean_file`),
  `paradigm/api/files.py` (browse) and `tests/python/test_file_pick.py`. 097 adds the UNC
  refusal and 098 adds the OneDrive-root rule, as separate checks in order: UNC first.
- **100 and 101:** both change `static/js/notes/app.js`. 100 changes `switchTo`/`openLeaving`
  (one redraw) and `app.js:744`. 101 changes the `hubPage.show` line in `redraw`, plus
  `mainFromUrl`. They also share `tests/js/test_person_backlinks.js`.
- **100 and 102:** both change `static/js/hubs/hub-sections.js`, in different functions
  (backlinks against people, history and facts).
- **101 and 102:** share tests only (`test_history.js`, `test_people.js`, `test_landing.js`,
  `test_task_page.js`).
- No key, route or migration clashes. No item depends on another.

## Not in this feature
Anything listed under another feature of this batch.

## As built
- `paradigm/files/folders.py`: `PROGRAM_SUFFIXES` and `openable(path)` refuse a program or
  script by the name on its row and by what a link points to, ignoring Windows' trailing dots
  and spaces (`setup.exe. `). `open_file` calls it, and so does `FileRepository.open` before
  the opener, so a stand-in opener in tests is held to it too. Saved emails go through
  `open_file`, so `/api/task/email/open` answers 400 for one (`BadFolder` mapped in
  `api/emails.py`).
- Fix round 1: a link `Report.pdf` pointing to `Setup.exe` was refused with the target's name.
  `FileRepository.open` now gives `openable()` the unresolved path, so the message names the
  file as its row shows it; `inside()` still returns the resolved path that is opened.
- `within_roots(path, roots)` resolves both sides, so a link inside OneDrive to a folder
  outside is outside, and a folder whose name only starts like the root is outside.
  `clean_folder(raw, roots)` checks it after the existing checks (097's UNC refusal first).
  `FileRepository` takes `roots` (default `onedrive_roots`), asked on each link.
- `onedrive_roots(environ, home)`: the environment's roots, else `~/Library/CloudStorage/
  OneDrive-*` sorted by name, else home.
- Not in the plan: `POST /api/file/pick` starts the dialog at the first root when the hub's
  oldest linked folder is outside OneDrive (a link kept from before), since that folder can
  no longer be browsed.
- Tests: `tests/python/test_safe_file_opening.py`, and `helpers.only_onedrive` (a temporary
  folder as the only OneDrive root), used by the existing file tests that link folders under a
  temporary folder. Symlink tests are skipped on Windows.
- Known, not fixed here: in the note window a sheet's error, this refusal included, goes to
  the editor's status bar under the open sheet, so it can't be seen. Older than this feature
  and true of every sheet error; suggested as a follow-up backlog item.
