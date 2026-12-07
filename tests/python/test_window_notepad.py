"""The notepad (110-window-layout): one Inbox note, found or made, opened by the server in a
second app window at launch (POST /api/window/notepad); migration 044."""
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from helpers import RunningServer
from paradigm import app
from paradigm.api.windows import WindowsApi
from paradigm.browser.candidates import EDGE, Browser
from paradigm.browser.opener import open_app_window
from paradigm.config import Config
from paradigm.db.connection import Database
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.db.special_hubs_repo import Notepad, TemplatesArea
from paradigm.db.trash_repo import TrashRepository

from test_migrate import folder_upto


class Clock:
    def __init__(self, now: str = "2026-12-07T09:00:00.000Z") -> None:
        self.now = now

    def __call__(self) -> str:
        return self.now


class Recorder:
    def __init__(self, result=True, error=None):
        self.calls = []
        self.result = result
        self.error = error

    def __call__(self, *args, **options):
        self.calls.append((args, options))
        if self.error:
            raise self.error
        return self.result


class NotepadRepoTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name))
        migrate(self.db)
        self.clock = Clock()
        self.notes = NoteRepository(self.db, clock=self.clock)
        self.keep = self.notes.create(None, "Keep")["id"]
        self.notepad = Notepad(self.db, clock=self.clock)

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def recorded(self):
        with self.db.reading() as conn:
            row = conn.execute("SELECT note_id FROM special_hubs WHERE role = 'notepad'").fetchone()
        return row and row[0]

    def test_a_new_database_gets_an_empty_inbox_note_and_keeps_it(self) -> None:
        note_id = self.notepad.ensure()
        note = self.notes.get(note_id)
        self.assertEqual((note["title"], note["parent_id"], note["kind"], note["body"]), ("Notepad", None, None, ""))
        self.assertEqual(self.recorded(), note_id)
        self.assertEqual(self.notepad.ensure(), note_id)

    def test_an_inbox_note_already_titled_notepad_is_taken(self) -> None:
        existing = self.notes.create(None, "notepad")["id"]
        self.assertEqual(self.notepad.ensure(), existing)
        self.assertEqual(self.recorded(), existing)

    def test_a_filed_note_holding_the_title_gives_a_numbered_one(self) -> None:
        filed = self.notes.create(None, "Notepad")["id"]
        self.notes.set_kind(filed, "project")
        note_id = self.notepad.ensure()
        self.assertNotEqual(note_id, filed)
        self.assertEqual(self.notes.get(note_id)["title"], "Notepad (2)")

    def test_the_recorded_note_stays_the_notepad_wherever_it_goes(self) -> None:
        note_id = self.notepad.ensure()
        self.notes.rename(note_id, "Scratch")
        self.notes.move(note_id, self.keep)
        self.assertEqual(self.notepad.ensure(), note_id)

    def test_trashed_it_is_replaced_and_restoring_it_does_not_bring_it_back(self) -> None:
        old = self.notepad.ensure()
        self.notes.delete(old)
        new = self.notepad.ensure()
        self.assertNotEqual(new, old)
        self.assertEqual(self.notes.get(new)["title"], "Notepad")
        TrashRepository(self.db, clock=self.clock).restore(old)
        self.assertEqual(self.notepad.ensure(), new)

    def test_purge_drops_its_row(self) -> None:
        old = self.notepad.ensure()
        self.notes.delete(old)
        self.clock.now = "2026-12-20T09:00:00.000Z"
        TrashRepository(self.db, clock=self.clock).purge()
        self.assertIsNone(self.recorded())

    def test_the_templates_area_is_left_alone(self) -> None:
        area = TemplatesArea(self.db, clock=self.clock).ensure()
        self.notepad.ensure()
        with self.db.reading() as conn:
            rows = dict(tuple(row) for row in conn.execute("SELECT role, note_id FROM special_hubs"))
        self.assertEqual(rows["templates"], area)


class MigrationTest(unittest.TestCase):
    def test_044_keeps_the_templates_row_and_allows_the_notepad(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db = Database.in_folder(Path(tmp))
            try:
                migrate(db, folder_upto(Path(tmp), 43))
                with db.transaction() as conn:
                    conn.execute("INSERT INTO notes (id, title, kind, created_at, updated_at) "
                                 "VALUES (7, 'Templates', 'area', 'x', 'x')")
                    conn.execute("INSERT INTO special_hubs (role, note_id) VALUES ('templates', 7)")
                migrate(db)
                with db.transaction() as conn:
                    self.assertEqual([tuple(r) for r in conn.execute("SELECT role, note_id FROM special_hubs")],
                                     [("templates", 7)])
                    conn.execute("INSERT INTO special_hubs (role, note_id) VALUES ('notepad', 7)")
                with self.assertRaises(sqlite3.IntegrityError):
                    with db.transaction() as conn:
                        conn.execute("INSERT INTO special_hubs (role, note_id) VALUES ('other', 7)")
            finally:
                db.close()


class NotepadApiTest(unittest.TestCase):
    def start(self, opener) -> RunningServer:
        running = RunningServer(window_opener=lambda config: opener)
        self.addCleanup(running.close)
        return running

    def test_opens_the_notepad_window_at_its_url(self) -> None:
        opener = Recorder()
        running = self.start(opener)
        status, answer = running.post_json("/api/window/notepad", {})
        self.assertEqual(status, 200)
        self.assertTrue(answer["opened"])
        (args, _), = opener.calls
        self.assertEqual(args, ("{}note.html?note={}&notepad=1".format(running.config.browser_url, answer["id"]),))
        status, note = running.get_json("/api/note?id={}".format(answer["id"]))
        self.assertEqual(note["title"], "Notepad")

    def test_a_second_call_within_ten_seconds_gets_429(self) -> None:
        opener = Recorder()
        running = self.start(opener)
        running.post_json("/api/window/notepad", {})
        status, answer = running.post_json("/api/window/notepad", {})
        self.assertEqual((status, answer), (429, {"error": "already opening"}))
        self.assertEqual(len(opener.calls), 1)

    def test_no_app_window_mode_answers_not_opened(self) -> None:
        running = self.start(None)
        status, answer = running.post_json("/api/window/notepad", {})
        self.assertEqual(status, 200)
        self.assertFalse(answer["opened"])
        self.assertIsInstance(answer["id"], int)

    def test_a_failing_opener_answers_not_opened(self) -> None:
        running = self.start(Recorder(result=False))
        self.assertFalse(running.post_json("/api/window/notepad", {})[1]["opened"])

    def test_another_site_is_refused(self) -> None:
        opener = Recorder()
        running = self.start(opener)
        status, _ = running.post_json("/api/window/notepad", {}, {"Origin": "http://evil.example"})
        self.assertEqual(status, 403)
        self.assertEqual(opener.calls, [])


class FakeRequest:
    body = b"{}"


class LockTest(unittest.TestCase):
    def test_the_lock_lifts_after_ten_seconds(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db = Database.in_folder(Path(tmp))
            try:
                migrate(db)
                now = [100.0]
                api = WindowsApi(Notepad(db), "http://paradigm.localhost:8765/", None, clock=lambda: now[0])
                first = api.notepad(FakeRequest())
                now[0] = 109.9
                with self.assertRaises(Exception) as refused:
                    api.notepad(FakeRequest())
                self.assertEqual(str(refused.exception), "already opening")
                now[0] = 110.0
                self.assertEqual(api.notepad(FakeRequest()), first)
            finally:
                db.close()


class OpenerTest(unittest.TestCase):
    def test_no_browser_mode_has_no_notepad_opener(self) -> None:
        self.assertIsNone(app.notepad_opener(Config(data_dir=Path("unused"), open_browser=False)))

    def test_tab_mode_has_no_notepad_opener(self) -> None:
        self.assertIsNone(app.notepad_opener(Config(data_dir=Path("unused"), app_window=False)))

    def test_app_window_mode_opens_without_a_tab_fallback(self) -> None:
        opener = app.notepad_opener(Config(data_dir=Path("unused")))
        with mock.patch.object(app, "open_app_window", return_value=False) as window:
            self.assertFalse(opener("http://paradigm.localhost:8765/note.html?note=1&notepad=1"))
        window.assert_called_once_with("http://paradigm.localhost:8765/note.html?note=1&notepad=1", fallback=False)

    def test_no_fallback_opens_no_tab_when_no_browser_is_found(self) -> None:
        tab = Recorder()
        with self.assertLogs("paradigm", level="INFO"):
            self.assertFalse(open_app_window("u", find=lambda: None, popen=Recorder(), open_tab=tab, fallback=False))
        self.assertEqual(tab.calls, [])

    def test_no_fallback_opens_no_tab_when_the_browser_will_not_start(self) -> None:
        tab = Recorder()
        browser = Browser(EDGE, "Microsoft Edge", "/missing/msedge")
        with self.assertLogs("paradigm", level="INFO"):
            self.assertFalse(open_app_window("u", find=lambda: browser, popen=Recorder(error=OSError("gone")),
                                             open_tab=tab, fallback=False))
        self.assertEqual(tab.calls, [])


if __name__ == "__main__":
    unittest.main()
