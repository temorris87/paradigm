# tests/

## Layout
```
tests/python/            unittest; helpers.py runs a real server on a free port
                         (only_onedrive: a temp folder as the only OneDrive root)
                         (test_safe_file_opening.py: programs and scripts never opened,
                         links named like documents included; folders linked and browsed
                         only inside a OneDrive root, older links kept;
                         test_theme_tokens.py: no --nordN or raw colour outside
                         static/css/themes/, every theme has every _template.css token,
                         every var() defined, every themes.js file exists;
                         test_ui_labels.py: no keyCap( or kbd in static/js outside the
                         hint surfaces (the capture sheet's foot strip only), file:line;
                         test_theme_contrast.py: nord-light's text at 4.5:1 on its surfaces,
                         focus at 3:1, TEXT_SOLIDS equal to the fills --text-on-solid is on,
                         the --code-* tokens at 4.5:1 on --surface-sunken in nord-light
                         and nord-dark;
                         test_migrate_no_status_phases.py: migration 041 on a database
                         built to 040: phase and milestone tasks and notes moved to the
                         project in order, "Notes (2)", the phases and milestones in the
                         Trash and restored as plain notes, a trashed phase left whole,
                         the tables gone, foreign_key_check clean;
                         test_no_status_phases_api.py: the status log, plan and plan
                         template routes answer 404, a phase_id ignored;
                         test_search_text.py, test_search_repo.py, test_search_api.py:
                         full-text search (103): words, line and marks, every write path
                         kept in the index, trash, restore, purge, archived last,
                         fiscal_per, short words narrowing, more, the route's 400s;
                         test_migrate_search_index.py: migration 042 indexes a database
                         built to 041;
                         test_note_templates_files.py (was test_plans.py): text templates,
                         files, purge; test_files_api.py: the file routes over HTTP;
                         test_same_origin_limits.py: Sec-Fetch-Dest refusals on /api/
                         (/api/image also image and document), UNC and device paths
                         refused with no disk access, /api/image's own CSP on its exact
                         path only, /favicon.ico an empty 204;
                         test_browser_candidates.py, test_browser_default.py,
                         test_browser_opener.py: the app window (109): Chromium browsers
                         found per platform, the default's family (a missing key, bad
                         plist, no xdg-settings: None), the choice, the --app command and
                         detach flags, a tab when none is found or Popen fails;
                         test_window_notepad.py: the notepad (110): found or made in the
                         Inbox, "Notepad (2)", a new one once trashed, migration 044 keeping
                         the templates row, opened false with --tab, --no-browser or a
                         failing opener and never a tab, 429 within 10 s; helpers.py's
                         RunningServer opens no window (window_opener);
                         test_browser_drive.py: the browser driver after its window closes
                         (113): pick_target, `window N` out of range, the move to an open
                         window (Chrome before the command, WebDriver retried once), none
                         open; fake sessions, no browser started;
                         msg_fixture.py: writes sample Outlook .msg compound files, made-up
                         senders and subjects only, never a real email; shared_chain_msg:
                         the crafted SEC-013 file, thousands of entries on one big chain)
tests/js/                index.html runner, harness.js, fakes.js, editor-helpers.js,
                         highlight-helpers.js (a code
                         block's tokens as kind:text strings), reveals.js,
                         worked-helpers.js (a made-up sample week and /api/worked's answer
                         for the Worked On tab's tests), test_*.js
                         (test_editor_vim_cases.js: key sequences checked against real Vim;
                         test_key_hints.js: every hint: key bound in its table;
                         test_key_hints_pref.js: the bar off unless "on" is stored, storage
                         that throws, both windows following a change;
                         test_ui_labels.js: Title Case over the label tables (commands,
                         hub sections and add buttons, note menu, settings, landing
                         columns, task groups, Mermaid names, hub groups' add labels);
                         test_follow_hints.js: f's labels and matching, and on a small
                         fixture: labels drawn, a label typed clicks, Esc clears, a redraw
                         draws them again, the focus left where a click would, a held
                         f's repeats click nothing, Tab ends it, a row half scrolled out
                         of its list labelled inside it, a hover-only row button labelled,
                         F5/F12 end it and stay the browser's, labels never on each
                         other, a text box and a select followed to the focus;
                         test_import_panel.js: the Import panel's show rule and texts,
                         its Esc (not from a text box) and the key cap on its second button;
                         test_overlay_esc.js: the overlay Esc audit: every overlay (dialogs,
                         picker, menu, keys list, follow-up, Insert Diagram, triage, folder
                         browser, palette, image viewer, capture sheet, \ menu, follow
                         mode, Import panel) closes on Esc with nothing chosen, the focus
                         back, and no Esc reaching the page behind;
                         test_task_groups.js: the task groups' boundaries (today, Sunday,
                         delegated with no day), the rows' words, a project's and an
                         area's Tasks, j k over them;
                         test_notes_marker.js: the notes marker (106): hasNotes (blank
                         notes none), the span (tooltip, hidden glyph, no focus), the
                         row models' hasNotes (not on subtask lines), drawn after the
                         title on a dashboard, Today's Up Next, History and the tray;
                         test_task_tabs.js: the task tabs' counts, filter, wrap and
                         opening tab (no All; a stored "all" opens on the first group
                         with tasks), the icon tab row, its badges, faint empty tabs and
                         "Follow Up · 1" tooltips, a project's Tasks (a click, a reload,
                         < > wrapping, j k past the row, a tab gone empty kept chosen, an
                         area's own tab, an old Tasks fold dropped, the other window's
                         save), the chosen tab not drawn as the cursor's row;
                         test_icons.js: ui/icons.js's twelve icons in the top bar's style,
                         icon() sized and hidden from screen readers, unknown: null;
                         test_live_context.js: Live's context column: headings (fences
                         skipped, the renderer's ids), the marked heading, kind, hub,
                         a meeting's facts, the column hidden on leaving;
                         test_top_icons.js: the top bar's icons in order, the lit one per
                         view (a dashboard its group's), the Today and Inbox badges,
                         tooltips, a click's page, index.html with no sidebar or ☰, the
                         note window's bar with no navigator, every page breakpoint
                         --page-stack and no 60rem cap;
                         test_calendar_import_wiring.js: a real CalendarPage on a fake API
                         and storage: the panel, Plan Without It, its Esc (also from the
                         tray), the panel taking the focus, uploads, gt/gc/j/k;
                         test_today_import.js: Today's panel, Not Today, its Esc (also
                         from the list), the panel taking the focus, its uploads, the
                         free time left, To File events on the day;
                         test_focus_ring.js: every :focus-visible rule one of the two rings;
                         test_settings.js: the Settings page, and the focus kept after
                         Save, Add Holiday, a holiday's Remove and an Unlink, the Key Hints
                         switch (Enter toggles it);
                         test_time_off_form.js: Settings' time-off add row drawn with
                         the real stylesheets: one height, one bottom edge, each field
                         its width, in both themes and wrapped in a narrow card;
                         test_week_time_off.js: time off and sick time from the Week: the
                         New… dialog's Time Off and Sick (hours to the day's end, the
                         all-day row a whole day, Meeting as before, Esc), the tray's Days
                         Off drops and refusals, Undo u, a day-off chip's Edit… and Remove;
                         test_week_time_blocks.js: Sick and Time Off as time blocks (073):
                         timed pto rows, their busy range (free hours, gaps, s), the block
                         and its line, no chip, and the page's drop, move, Edit…, Remove, Undo;
                         test_page_history.js: H and L over a fake tab history, a step
                         per page, the ends' messages, quick H H H, reloads, Escape's
                         runs of pages, a footnote link's step (also on a page H
                         went back to), Forward onto an older build's entry ahead,
                         Escape and H / L waiting for a pending Back, S doing nothing;
                         test_leader_menu.js: the \ menu's lines per kind and place, its
                         keys, a resting pointer, and the editor's leader event with and
                         without a host; in a task's notes no Capture lines, no Template
                         and no empty heading;
                         test_row_breaks.js: soft wrap at word breaks (rowBreaks): words
                         kept whole, a long word cut at the width, spaces at a break, an
                         empty line, width 1, an insert cursor's cell (lineRows, textRows);
                         test_timestamp.js: :now and \ n (105): the heading's day, weekday
                         and padded time, where it goes (a line with text, a blank line, an
                         empty note), insert mode on the empty line, one undo step;
                         test_archive_control.js: which heads have Archive / Restore (none
                         on the Templates area or a nested note), a click flipping it, a
                         409 shown with nothing redrawn, the Archive rows' Restore and r;
                         test_person_backlinks.js: a person's Backlinks: the context line
                         (mention and link, trimmed), kind · hub · day, a meeting's own
                         day, LinkTexts fetched once per change, the layout, Tab and l;
                         test_fast_backlinks.js: the title index per tree (live apart
                         from archived), resolve's rules kept, the reverse index after a
                         rename and a save, ties in the index's order, oncePerFrame,
                         mentions kept per tree; links to tasks (104): a note first, the
                         linking hub's task, open over done, trashed and removed never;
                         test_link_completion.js: [[ completion (104): the unclosed [[,
                         never in a fence, ranking, notes before tasks, Title]] once,
                         chained after Mermaid's; a task link's data-task and its click;
                         test_palette.js: also the Text group (103) on a fake API: the
                         delay, an older query's reply dropped, a prefix's hits kept,
                         "and n more", opening at the line, a failed search;
                         test_search_snippet.js: a hit's line trimmed around its first
                         mark, the marks split out;
                         test_page_scroll.js: a page gone to opens at its top, Back to
                         where it was left, a redraw keeps it, Live left alone, first
                         draws never scroll to the cursor and a move does, quick H H,
                         L L and fast browser Forward keep the page passed through its
                         own scroll, a slow H stores the live one; reveals.js
                         counts scrollIntoView calls for it);
                         test_hidden_redraws.js: a change while a page covers the
                         dashboard redraws only the page, the dashboard drawn once when
                         it shows again (H, Escape, a note opened), the first load's
                         page set before the note, cards' deep scrolls held and put back
                         (gn gt H H too), never onto another note's cards;
                         test_dashboard_fit.js: dashboards and Today at 1536×730 in a
                         frame with the real stylesheets: the page never scrolls, each
                         card's rows scroll under its heading and tabs, the main card,
                         floors (an area's lanes), a
                         person's cards (Notes and Together two cards), j k
                         scrolling the card never the page, a redraw keeping scrolls and
                         another note opening at the top, stacked at 1000 px, no
                         scrollbars with 2 tasks, Today's parts as cards (Up Next to the
                         column's foot, the Inbox at the side column's foot, Projects
                         filling above it);
                         test_tabbed_cards.js: a dashboard's tabbed cards (078): the
                         layout's card entries, icons, tones and counts, the opening tab
                         (remembered, stale key, Questions while open, else Decisions),
                         Next / Last meetings (cancelled ones never lead), an area's
                         plain Projects card, < > wrapping, a and m following the tab, a click
                         remembered, the cursor kept in the card, z not folding it, trashed
                         rows, selectNote, an area's, the note window;
                         test_shared_entries.js: the shared task entries and records
                         (102): built once per (tree, tasks) or (tree, records), new lists
                         after a refresh, frozen (a caller that edits one throws), the
                         groupings by note, meeting, hub and person, openCount agreeing
                         with tasksOn, waitingOn / owedTo lists a caller may sort,
                         History's counts shared by the four footers;
                         test_note_presence.js: the window layout at launch (110):
                         mainWindowBox meeting noteWindowBox at full height on wide,
                         scaled and laptop screens, an app window placed on its first load
                         only and a tab never, the notepad placing itself, presence over
                         fake channels (open sent, not window.open; no second main
                         window), the notepad asked for once; and the notepad fixes
                         (111): focus on show/view, a silent note window forgotten after
                         400 ms and a note window opened (onBlocked, onOpened), the open
                         named for one window (target) of two;
                         markdown-sample.html: dev-only page rendering every Markdown construct
```

## Testing (every feature, before reporting it done)
1. Python: `python -m unittest discover tests/python` passes (add `-W error::ResourceWarning`
   to catch unclosed sockets).
2. JS: browsers won't load ES modules from `file://`, so serve the repo root:
   `python -m http.server 8766 --bind 127.0.0.1`, then open `http://127.0.0.1:8766/tests/js/`.
   The page title becomes `PASS n` or `FAIL n/m`. Headless on Linux:
   `firefox --headless -no-remote -profile <fresh dir> --screenshot out.png <url>`. Use a fresh
   profile every time, because a reused one serves cached JS. The screenshot can fire before
   async tests end: instead put `user_pref("devtools.console.stdout.content", true);` in the
   profile's `user.js`, run `firefox --headless -no-remote -profile <dir> <url>` under a
   timeout, and read the `TESTS PASS n` / `FAIL ...` lines the harness logs.
3. Check the behaviour in a real browser on sample data, including the keys:
   `python tools/browser_drive.py start`, then `api`, `keys`, `click`, `text`, `focus`,
   `console`, `shot`, `windows`, `window N`, `stop` (its docstring has them all). When the
   window it drives closes, the next command moves to the first window still open and prints a
   `note:` line on stderr; with none open, `stop` and `start` again. It drives
   Google Chrome by default, through Chrome's own DevTools port (`tools/cdp.py`), so there is no
   chromedriver to install or keep in step with Chrome's updates. Without Chrome it falls back
   to Firefox, which needs geckodriver (`brew install geckodriver` on a Mac,
   `winget install Mozilla.GeckoDriver` on Windows). The JS tests run in Chrome first too
   (`run_js_tests.py`; CI runs Chrome and Firefox).
4. Report what was tested and what wasn't, such as Windows-specific behaviour Tyson must check
   at work.

## Performance (by hand, not in CI)
`python tools/perf_data.py DIR [--scale 1.0] [--seed 1]` fills a new data folder with a big
made-up set through the repositories (5,000 notes, 20,000 tasks, 2,000 images, two years of
meetings at 1.0; it refuses a folder holding a paradigm.db and ~/paradigm-notes).
`python tools/perf_run.py [--data DIR] [--runs 5] [--json <temp>/out.json] [--only ...]` starts its own
Paradigm and headless Chrome (never browser_drive's session), times each step against its
`BUDGETS` and exits 1 on a miss. `tests/python/test_perf_data.py` runs the generator at scale
0.01. How to read the results, and the last run's: `docs/performance.md`.
