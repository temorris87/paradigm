# 097 Same-origin request limits

Status: built (2026-12-06)
Backlog item: Same-origin request limits: a note can't make the server touch a path or hold a stream. `/api/` refuses any `Sec-Fetch-Dest` but `empty` (`/api/image` also takes `image`); Markdown images may only be `http(s)` or `/api/image?id=N`; folder and file paths refuse UNC and device paths (docs/security/app-review-2026-12-06.md SEC-001, SEC-002).
Decided with Tyson: 2026-12-06 (batch 2026-12-06; plan approved, decisions below marked Tyson)
Lanes: backend, frontend
Migration: none
Source: docs/security/app-review-2026-12-06.md and docs/performance.md

## What it does, API and acceptance checks
- **Server** (`paradigm/web/security.py`, `refusal_reason`): after the Sec-Fetch-Site check,
  an `/api/` request whose `Sec-Fetch-Dest` is set and is not `empty` gets 403 (`wrong
  request kind`).
  - `/api/image` (an exact path, like `headers_for`) also accepts `image`, and `document` (the
    image viewer's open in tab, `images/viewer.js:92`).
  - A missing header passes, since local programs such as the launcher's ping send none.
  - The app's own `fetch`, `EventSource` and `sendBeacon` requests all send `empty`.
- **Paths** (`paradigm/files/folders.py` `clean_folder`, `clean_file`, and browse's `path`): UNC
  and device paths are refused before any disk access, with 400 `network and device paths
  aren't allowed`. That covers `\\host\…`, `//host/…`, `\\?\…` and `\\.\…`.
- **Renderer** (`static/js/markdown/urls.js` `safeImageUrl`): an image is drawn only from
  `http(s)` or `^/api/image\?id=\d+$`. That regex moves from `export/assets.js:13` into
  `urls.js` and both use it. Any other image shows its alt text, as a blocked scheme does now.
  The tests that used `/i.png` and `/a.png` switch to `/api/image?id=1`.
- **Checks:**
  1. A note with `![](/api/folders/browse?path=%5C%5Chost%5Cs)` or `![](/api/events?tab=x)`
     draws alt text, and no request is sent.
  2. A request to `/api/notes` with `Sec-Fetch-Dest: image` gets 403, and `/api/image?id=N`
     as an image works.
  3. The viewer's open in tab works.
  4. The app works as before: saves, the live-update stream, the closing beacon, export with
     images.
  5. `browse?path=\\host\x` and linking a UNC path both give 400, and on Windows no
     connection is made (unit test with a fake disk).

No route, request or response shape changes; errors are the existing JSON `{"error": ...}` with the status named above.

## As built
- As planned: `refusal_reason` refuses a `Sec-Fetch-Dest` other than `empty` on `/api/`
  (403 `wrong request kind`, case-insensitive), `/api/image` alone also takes `image` and
  `document` (`EXTRA_FETCH_DESTS`); `clean_folder` and `clean_file` refuse `\\…`, `//…` and
  `\??\…` (`_refuse_network_or_device`, on the spelling alone) before any disk access;
  `OWN_IMAGE` lives in `urls.js` and `export/assets.js` imports it.
- **Different from the plan:** external images must be written `http://` or `https://`.
  The first build accepted any `http:`/`https:` scheme, and `http:/api/…` or `http:api/…` is
  read against this origin, so it still reached the API (review fix). `IMAGE_SCHEMES` is
  replaced by `EXTERNAL_IMAGE = /^https?:\/\//i`.
- **Added (browser check, both older than this feature):**
  - `/api/image` gets its own CSP from `headers_for` (exact path only): `default-src 'none';
    img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none';
    frame-ancestors 'none'`, the other security headers unchanged, so the tab the viewer's
    `o` opens has no CSP errors. A missing `/favicon.ico` is an empty 204 (`serve_static`).
    The "no response shape changes" contract above holds for the API; these two are header
    and static-file changes.
  - `SectionSheet.showMessage(text, {error})`: a `.sheet__status` line (`role="status"`)
    above the sheet's bar while it is open, red for errors, cleared after 12 s (error) or 6 s
    and on close. The note window's `app.say()` calls it too, so Link a folder…'s refusal
    (and any message) is seen without closing the sheet.
- Tests: `tests/python/test_same_origin_limits.py` (new); `test_markdown_safety.js` (the
  bypass spellings draw alt text), `test_section_sheet.js` (the sheet message); the
  `/i.png`-style test images moved to `/api/image?id=1`.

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
