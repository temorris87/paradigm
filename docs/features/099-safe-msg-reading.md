# 099 Safe .msg reading

Status: built (2026-12-06)
Backlog item: Safe .msg reading: an Outlook file is read with a cap on the bytes read across all its streams, and before the database is locked, so a crafted one can't freeze the app (SEC-013).
Decided with Tyson: 2026-12-06 (batch 2026-12-06; plan approved, decisions below marked Tyson)
Lanes: backend
Migration: none
Source: docs/security/app-review-2026-12-06.md and docs/performance.md

## What it does, API and acceptance checks
- `msg_reader.py` reads only the streams it uses: subject, sender name and email (each in
  `001F` or `001E` form), and `__properties_version1.0`. It also caps the bytes read across
  all streams at the file's size.
- `emails_repo.add` parses before opening the transaction. A parse failure is still a 400
  `not an Outlook message (.msg)`, never a 500.
- **Checks:**
  1. A crafted `.msg` with 20,000 entries sharing one big chain is refused or read quickly,
     with memory bounded (a test using `msg_fixture.py`).
  2. Real-shaped messages still read.
  3. Other requests aren't blocked while a file parses.

No route, request or response shape changes; errors are the existing JSON `{"error": ...}` with the status named above.

## As built
- Built as planned; no route, request, response or migration changes.
- `msg_reader.py`: `root_streams(wanted)` takes only the names in `_WANTED` (subject, sender
  name, the sender email tags, each in `001F` and `001E`, plus `__properties_version1.0`). A
  name met twice keeps its first entry. Each stream's claimed size is checked against what is
  left of the budget (the file's size) before it is read, so a crafted size never costs the
  memory it claims; over budget is a ValueError, so the upload is a 400 `not an Outlook
  message (.msg)`.
- How the crafted file of check 1 ends: entries naming streams the reader uses are refused
  (more bytes than the file); entries naming one stream again keep its first and read; entries
  naming streams it doesn't use are skipped. Each case is timed (under 5 s) and its peak memory
  bounded with `tracemalloc` (`tests/python/test_msg_reader.py`).
- `emails_repo.add` calls `read_msg` before `self._db.transaction()`; a test runs another
  thread's `list` during the parse and sees it answered (`tests/python/test_emails_api.py`).
- `tests/python/msg_fixture.py` gained `shared_chain_msg(names)`, which builds the crafted file.
- Found in the browser check, from before this feature and outside its scope: a valid but huge
  subject (500,000 characters) is stored and shown in full, and the duplicate refusal `E:
  already on this task` doesn't name the file. Both left as they are; backlog items suggested
  to Tyson in chat (a cap on stored subject and sender length; naming the file in the
  duplicate refusal).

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
