# paradigm/ (the Python package)

## Layout
Paths from the repo root. Update this layout when the structure here changes.
```
paradigm.py              entry with a console: python paradigm.py [--port N] [--data DIR] [--no-browser]
                         [--tab]
paradigm.pyw             entry with no console window (Windows double-click): main(console=False)
paradigm/                Python package
  app.py                 startup / shutdown wiring (main, run, build_server)
  config.py              Config + argparse (port 8765, data ~/paradigm-notes; app_window, off
                         with --tab)
  instance.py            probe the port: free / a running Paradigm / another program
  presence.py            open tabs and the shutdown rule (pure logic, injected clock)
  stopping.py            ctrl_c_ignored: once stopping, Ctrl-C only logs "Already stopping"
  logging_setup.py       console (if any) + <data>/paradigm.log
  notify.py              startup errors: console pause, or a message box with no console
  browser/               the main window: candidates.py (the Chromium browsers installed:
                         Chrome, Edge, Brave, Chromium, by platform; which and exists
                         injected; pure), default_browser.py (the OS default's family from
                         winreg, the LaunchServices plist or xdg-settings; any error None),
                         choose.py (the default if installed, else that order; pure),
                         opener.py (open_app_window: [path, --app=URL] detached, else
                         open_in_tab: webbrowser.open, never with fallback=False; logs which)
  web/                   server.py (ThreadingHTTPServer), handler.py, router.py,
                         static.py (serves static/), responses.py, security.py
                         (headers_for: the diagram frame page's own CSP)
  api/                   JSON endpoints; session.py = /api/ping, /api/events, /api/closing;
                         about.py (/api/about: the data folder and version, for Settings);
                         notes.py (also /api/note/status|due: a project's); images.py
                         (raw-bytes upload, GET /api/image?id=N cached);
                         people.py (/api/people, /api/person/create|update|link|unlink);
                         meetings.py (/api/meetings, /api/meeting/create|update|agenda|attend|
                         unattend); records.py (/api/records, /api/record/create|date|
                         answer|reopen|with|unwith); links.py (/api/links: the wiki-link and
                         mention index and stale notes; /api/links/index: the page's catch-up);
                         search.py (/api/search: full-text search of bodies, agendas and
                         task notes);
                         trash.py (/api/trash, /api/trash/restore);
                         folders.py (/api/folders, /api/folder/create|rename|move|trash,
                         /api/note/folder: Resources' folders);
                         tasks.py (/api/tasks, /api/task/create|update|delegate|done|move|
                         remove: tasks as records, subtasks 4 levels deep; /api/sessions,
                         /api/session/add|move|remove: blocks of time);
                         templates.py (/api/template/area,
                         /api/template/create: note templates, in the templates area);
                         files.py (/api/files, /api/folders/browse, /api/folder/link|unlink|
                         scan, /api/file/attach|detach|open|pick|attach_path: OneDrive files);
                         topics.py (/api/person_topics, /api/person_topic/create|raise|
                         remove); capture.py (/api/capture, /api/captures?source=N,
                         /api/capture/remove: a line made a task, question or
                         decision by key);
                         calendar.py (the Outlook import: /api/calendar/status|upload|
                         pending|file|ignore); timesheet.py (/api/time/week, /api/time/
                         settings, holiday/add|update|remove, off/add|update|move|remove:
                         Sick and Time Off as time blocks too);
                         oncall.py (/api/oncall, /api/oncall/paste|set|clear: the on-call rota);
                         emails.py (/api/task/emails, /api/task/email/upload|reply|open|
                         remove: Outlook .msg files on tasks; the upload's own 30 MB cap);
                         task_files.py (/api/task/files, /api/task/file/attach|attach_path|
                         detach: OneDrive files linked to a task); tasks.py also has
                         /api/task/history (derived, db/task_history.py) and
                         /api/task/followed_up (db/follow_ups_repo.py);
                         worked.py (/api/worked?from=D&to=D: the days you worked on notes and
                         tasks, live ids only, for the Week's Worked On tab);
                         windows.py (POST /api/window/notepad: finds or makes the notepad
                         and opens it in a second app window, never a tab; 429 within 10 s);
                         answers.py (result or expected error -> response)
  db/                    (migrations: 001 notes, 002 images, 003 notes.kind for PARA hubs,
                         004 notes.area_id: a project's area, 005 notes.archived_at:
                         archived hubs, 006 people + hub_people: a person's fields and
                         their hub links with a role, 007 meetings + meeting_people: a
                         meeting's day, time and attendees, 008 decisions + questions +
                         record_people: their days, an answer day, the people on them,
                         009 note_links + link_index: each note's wiki-link texts as
                         written, and the note version they were read from, 010 images.note_id
                         may be NULL: an image outlives its note deleted for good, 011 pages:
                         notes.title_shared (meetings and records may share titles),
                         notes.status/due (a project's), meetings.agenda, people first/
                         last/phone, record_sources (where a record came from, the quote),
                         note_mentions; records and notes moved out from under meetings,
                         012 tasks + task_texts + task_sessions: a note's boxes, the text
                         they were read from, their blocks of time, 013 notes.time_code,
                         014 meetings end_time/cancelled/location/join_url, 015
                         meeting_sources (Outlook uid + day -> meeting), import_pending (To
                         file), import_log, 016 time_settings, holidays, time_off, 017 tasks
                         as records: tasks (note, parent, notes, due, delegate, follow-up,
                         position) + task_sessions, the text-read tasks dropped, 018 phases +
                         milestones (dates and baselines) + schedule_changes (every date
                         move, with why), 019 note_templates, plan_templates + plan_items +
                         plan_item_tasks (working days from 0), project_plans, 020
                         file_folders + files + file_links, 021 resource_folders +
                         notes.folder_id; resources holding hub things became areas,
                         022 tasks.is_next (dropped by 029), 023
                         status_logs: dated health + words on a project or area, 024
                         tasks.snoozed_until: off Today's Up next until that day, 025
                         tasks.estimate_min, 026 task_sources (a captured T: line) +
                         tasks.for_person_id (I owe them), 027 person_topics (to raise at
                         the next 1:1), 028 on_call (week's Monday, role, name as pasted),
                         029 drops tasks.is_next: the next action is gone, 030 task_emails:
                         a task's .msg files, their reply state, 031 task_files: OneDrive
                         files linked to a task, 032 follow_up_logs: each follow-up of a
                         delegated task, again with a new day or closed, 033
                         on_call.sheet_name and changed: the sheet's name and a flag when a
                         cell was changed by hand, 034 phases.done_day: a phase marked done,
                         035 special_hubs (the templates area) + plan_items rebuilt: kind
                         'block' with block_template_id, and note_template_id: a phase's or
                         milestone's text template, 036 plan_roles + tasks.plan_days/
                         assignee_id/plan_role_id/plan_after_id/plan_start/plan_end and
                         plan_item_tasks.plan_days/role_name/after_task_id: Gantt scheduling,
                         notes.scope_final_day: until a project's scope is finalized its date
                         moves carry the baseline and aren't logged; plan_repo.py stores
                         '<local day> <UTC moment>' in it and only ever hands out the day),
                         037 plan_stories + plan_story_waits + plan_settings +
                         tasks.story_id/step/step_pos: Gantt stories, old scheduled tasks made
                         one-step stories, Afters made waits), 038 time_off.start_min/
                         end_min: Sick and Time Off as a time block on one day), 039
                         plan_team (capacity per project of you, a person or an unfilled
                         role; no row: 100) + tasks.plan_ready (the day a queued step was
                         ready), 040 pares the plan down (spec 085): step tasks made
                         ordinary tasks (" · {step}" on a story's several, its text and
                         criteria atop the first one's notes, open ones' due cleared), Who
                         made delegate_id, then 036, 037 and 039's tables and columns and
                         notes.scope_final_day dropped), 041 no status log, phases or
                         Gantt (spec 086): live phases' and milestones' tasks moved to
                         their project after its own, notes under a phase moved there (a
                         clashing plain title numbered " (2)"...), the phases and
                         milestones trashed as plain notes (ones already in the Trash
                         left whole), then status_logs,
                         schedule_changes, phases, milestones, project_plans and the plan
                         template tables dropped), 042 search_text: an FTS5 trigram index
                         of note bodies, meetings' agendas and task notes (rowid ref_id*4 +
                         0 note, 1 meeting, 2 task), kept in step by triggers on notes,
                         meetings and tasks; titles not indexed), 043 worked_days (day, kind
                         note|task, ref_id): the local days a note's body, a meeting's
                         agenda, an answer's text or a task's title or notes changed, the
                         day only), 044 special_hubs rebuilt: role 'notepad' allowed too)
                         connection.py (one locked connection, transactions, VACUUM at start
                         when worth it), migrate.py
                         (migrations/NNN_name.sql, PRAGMA user_version), notes_repo.py,
                         people_repo.py (people and hub links; a people row is what
                         makes a note a person, reported as kind "person"),
                         meetings_repo.py (a meetings row makes a note a meeting, kind
                         "meeting"; directly under its hub, its name as its title; its
                         agenda saves with its own version), records_repo.py (decisions and
                         questions: a row makes a note one, kind "decision"/"question";
                         directly under its hub; source and quote: where it was made from),
                         links_repo.py (the wiki-link and mention index; store_links runs
                         inside a note save; a note whose version moved past its index is
                         stale), search_repo.py (full-text search: the only reader of
                         search_text; skips trashed notes and removed tasks; live before
                         archived, then bm25, then the note edited last),
                         trash_repo.py (the Trash: one entry per note trashed with the notes
                         trashed with it (same deleted_at); restore; purge deletes for good
                         what was trashed over Config.trash_days (7) ago, at start and stop),
                         images_repo.py (image bytes in SQLite, deduped per note by sha256;
                         add_for_task stores under the task's note; sweep_unused deletes
                         images no note, agenda or task's notes link to, at start and stop),
                         tasks_repo.py (tasks and subtasks 5 levels in all, delegation,
                         sessions; done closes the subtree, remove takes it; a task
                         with logged time is only marked removed),
                         special_hubs_repo.py (Notepad.ensure: the recorded notepad while
                         live, else an Inbox "Notepad", else a new one; unprotected, trashed
                         means a new one. The templates area: ensure() at start-up finds
                         or makes it and gathers every template; area_in for new ones; it
                         is not trashed, archived or refiled while it holds templates),
                         templates_repo.py (a note_templates row makes a note kind
                         "template", under the templates area),
                         files_repo.py (linked folders, their files, attachments to notes
                         and to tasks; scan; drop_task_files: task remove and trash purge),
                         task_history.py (a task's History events, derived from what is
                         stored, the follow-up logs included; build_events is pure),
                         follow_ups_repo.py (log a follow-up: again moves tasks.follow_up,
                         closed closes the task on the browser's day; the logs' count and list),
                         folders_repo.py (folders in Resources: nest, unique names per
                         parent, trash with their notes, back with a restored note),
                         topics_repo.py (what to raise with a person; "@Name ?" lines
                         add them through capture_repo),
                         capture_repo.py (capture by key: one line into a task, question or
                         decision on the note's nearest hub (its project or area, or the person
                         it is under), once per kind; a note's captures; remove = task remove or
                         record trash. On save only "@Name ?" topics, injected into
                         NoteRepository; T:/D:/Q: captures are refused),
                         import_repo.py (applies an Outlook .ics: new, moved,
                         cancelled, removed; series go to their hub, the rest wait in To
                         file; attendees matched or made as people; files come only by
                         upload), time_repo.py (settings, holidays,
                         time off; gathers a week for the report; holiday_dates),
                         oncall_repo.py (the rota: a paste replaces the weeks it holds, keeps
                         the rest, its changes gone; set_name: one cell by hand, the
                         sheet's name kept, changed flagged; clear),
                         emails_repo.py (a task's emails: the .msg parsed before the
                         lock is taken, then the row, and the
                         .msg saved at <data>/emails/<task>/<id>.msg in the same transaction;
                         drop_emails/remove_saved: task remove and trash purge take them),
                         worked_repo.py (the worked_days table: touch() records a day inside
                         the caller's save (notes, meetings, records, tasks repos), once per
                         day and thing; drop_worked: trash purge; WorkedRepository.days: each
                         day's live note and task ids for /api/worked)
  files/                 folders.py (a synced OneDrive folder: OneDrive roots from the
                         environment, else macOS's ~/Library/CloudStorage/OneDrive-*, else
                         home; only folders inside a root are linked or browsed; listing
                         files and folders, paths kept inside the folder, opening a file
                         with this computer's program, never a program or script
                         (PROGRAM_SUFFIXES, openable); one level of a folder for the
                         folder browser), native_pick.py (the OS file
                         dialog through tkinter in a child process; exit 3 or any failure:
                         Paradigm's folder browser; the runner injected for tests),
                         msg_reader.py (our own OLE compound-file reader for Outlook .msg:
                         subject, sender, sent time; reads only those streams, their bytes
                         together capped at the file's size; refuses broken files with
                         ValueError; pure)
  calendar/              ics.py (reads Outlook's .ics: unfolding, its own VTIMEZONE rules,
                         then this computer's local time; pure), import_rules.py (skipped,
                         cancelled, moved, title, agenda, join link, attendees; pure),
                         teams_boilerplate.py (Teams' joining block and lines out of an
                         agenda; pure)
  timesheet/             report.py (the week: each weekday exactly the working day in
                         quarter hours, overlaps shared, largest remainder, the rest to the
                         Default code; pure), holidays.py (rules like "4th Thu of Nov + 1",
                         observed Sat->Fri / Sun->Mon, the US seed list; pure)
  templates/             fill.py (a text template's body filled for a note: {{date}}, {{time}},
                         {{title}}, {{cursor}}, boxes made tasks; the twin of static/js/
                         templates/template-text.js fillTemplate; pure)
  images/                formats.py: PNG/JPEG/GIF/WebP from magic bytes + size (SVG refused)
  notes/                 titles.py (title rules), hubs.py (FILE_KINDS: project, area,
                         resource; HUB_KINDS: project, area; a project's statuses and due
                         date), people.py (person
                         fields, roles, first/last name), seed.py + welcome.md (first-run
                         note), meetings.py (day, time), records.py (decision/question
                         kinds), links.py (a save's list of link texts), mentions.py (a
                         save's list of @mentions), tasks.py (a task's fields), follow_ups.py
                         (a logged follow-up's outcome, note and next day), days.py
                         (local_today), sessions.py (a block's day, start, end),
                         search_text.py (a search's words, the FTS5 match, the hit's line
                         and marks), worked.py (clean_range: /api/worked's from and to, at
                         most 62 days apart)
```

## Migrations
- One migration per feature, `db/migrations/NNN_name.sql`, numbered one past the highest file
  there. The plan phase picks the number; the gate fails on a gap or a duplicate.

## How it launches and stops
- `paradigm.py` asks the port (`GET /api/ping`). If a Paradigm is there it opens a window on it
  and exits. If another program is there it explains and exits. Otherwise it starts the server
  and opens the browser.
- The browser (feature 109): `app.browser_opener(config)` is `open_app_window` unless `--tab`
  (`Config.app_window` False) asks for `open_in_tab`; tests inject `run`'s `open_url`. The app
  window is the OS default browser if it is Chrome, Edge, Brave or Chromium, else the first of
  those installed, run as `[path, "--app=" + url]` on its normal profile (no `--user-data-dir`)
  through `subprocess.Popen`: stdin/stdout/stderr to DEVNULL, `start_new_session` on POSIX,
  `DETACHED_PROCESS | CREATE_NO_WINDOW` on Windows (no console flash under `pythonw`), never
  waited on. No such browser, or `Popen` raising `OSError`, opens a tab with
  `webbrowser.open`. The log says "Opened in an app window (Microsoft Edge)" or "Opened in a
  browser tab", and why a fallback happened.
- The notepad window (feature 110): `app.notepad_opener(config)` gives `POST
  /api/window/notepad` `open_app_window(url, fallback=False)` only when both
  `Config.app_window` and `Config.open_browser` are on; with `--tab` or `--no-browser` it is
  None and the route answers `opened: false`. `build_server`/`install_apis` take it as
  `window_opener`, so tests never start a browser.
- The browser is sent to `http://paradigm.localhost:PORT/` (`Config.browser_url`), both on a
  fresh start and when a Paradigm is already running; the server binds and probes `127.0.0.1`
  only (`Config.url`). See `web/CLAUDE.md` for the Host allowlist and per-address storage.
- Each tab holds one Server-Sent Events stream (`/api/events?tab=ID`) and sends a beacon
  (`POST /api/closing`) on `pagehide`. When the last stream drops, `Presence` arms a stop
  60 s out (`Config.idle_seconds`): Safari sends no beacon when a tab closes, nor does a
  browser that quits or crashes. A beacon from the last tab to leave (before or after its
  stream drops) brings it in to 10 s (`Config.grace_seconds`); any other tab's beacon is
  ignored. A reconnect cancels it. Wake guard: two `should_stop` checks over 5 s apart
  (`WAKE_GAP_SECONDS`; they run every 0.25 s) mean the machine slept, so the deadline restarts
  from that check with its full period. `stop_reason` ("beacon" or "idle") picks the log line,
  "Last tab closed" or "No tab for 60 s".
- Once the stop has begun (`app.stop_server`), Ctrl-C is ignored (`stopping.ctrl_c_ignored`
  swaps the SIGINT handler, main thread only) and each press logs "Already stopping - please
  wait", so the tidy-up and closing the database always run and the log ends "Paradigm stopped".
- `paradigm.pyw` runs under `pythonw.exe`, which opens no window. `sys.stdout`, `sys.stderr`
  and `sys.stdin` are `None` there, so never `print` or `input` without checking. Startup errors
  go to a message box (`notify.show_error_box`, using ctypes `MessageBoxW`) and to the log.
- If the stream is down for over 3 s, the page shows "Paradigm has stopped" and keeps retrying.
  When the server is back it reconnects by itself.
- Static files use an explicit content-type table, not `mimetypes`: on Windows the registry can
  turn `.js` into `text/plain`, and then browsers refuse to run the modules.
- `ParadigmServer` turns off `SO_REUSEADDR` on Windows, where it would let two servers share
  a port.
