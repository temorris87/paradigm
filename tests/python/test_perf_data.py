"""tools/perf_data.py at a tiny scale: its counts, the same set from the same seed, its
refusals, and that Paradigm opens what it makes (spec 096). perf_run.py is not run here."""
import datetime
import hashlib
import http.client
import json
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
import perf_data  # noqa: E402

from paradigm.app import build_server  # noqa: E402
from paradigm.config import Config  # noqa: E402
from paradigm.presence import Presence  # noqa: E402

SCALE = 0.01
TODAY = datetime.date(2026, 12, 7)
# What a fingerprint reads: the rows the generator writes, in a fixed order.
TABLES = {
    "notes": "SELECT id, parent_id, title, body, kind, area_id, folder_id, status, due, time_code, archived_at FROM notes",
    "people": "SELECT note_id, first, last, email, org, job FROM people",
    "hub_people": "SELECT hub_id, person_id, role FROM hub_people",
    "meetings": "SELECT note_id, day, time, end_time, agenda, cancelled FROM meetings",
    "meeting_people": "SELECT meeting_id, person_id FROM meeting_people",
    "tasks": "SELECT id, note_id, parent_id, title, notes, due, done, done_day, delegate_id, follow_up, for_person_id FROM tasks",
    "images": "SELECT id, note_id, sha256 FROM images",
    "note_links": "SELECT note_id, target FROM note_links",
    "note_mentions": "SELECT note_id, field, line, name FROM note_mentions",
    "on_call": "SELECT week, role, name FROM on_call",
    "task_sessions": "SELECT id, task_id, day, start, end FROM task_sessions",
    "decisions": "SELECT note_id, day FROM decisions",
    "questions": "SELECT note_id, day, answered FROM questions",
    "record_people": "SELECT note_id, person_id FROM record_people",
    "record_sources": "SELECT note_id, source_id, quote FROM record_sources",
    "person_topics": "SELECT id, person_id, text FROM person_topics",
    "follow_up_logs": "SELECT id, task_id, day, note, outcome, next_day FROM follow_up_logs",
    "time_off": "SELECT id, kind, first, last, minutes, note FROM time_off",
    "resource_folders": "SELECT id, parent_id, title FROM resource_folders",
}


def rows(db: Path, sql: str, params: tuple = ()) -> list:
    conn = sqlite3.connect(str(db))
    try:
        return conn.execute(sql, params).fetchall()
    finally:
        conn.close()


def count(db: Path, sql: str, params: tuple = ()) -> int:
    return rows(db, sql, params)[0][0]


def home_at(folder: str):
    """~ is folder, for Path.home() and expanduser alike, on any system."""
    return mock.patch.dict(os.environ, {"HOME": folder, "USERPROFILE": folder})


def fingerprint(folder: Path) -> str:
    digest = hashlib.sha256()
    for name, sql in TABLES.items():
        digest.update(name.encode("utf-8"))
        digest.update(repr(sorted(rows(folder / "paradigm.db", sql), key=repr)).encode("utf-8"))
    return digest.hexdigest()


class PerfDataTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        root = Path(cls.tmp.name)
        cls.one = root / "one"
        cls.again = root / "again"
        cls.other = root / "other"
        cls.manifest = perf_data.build(cls.one, SCALE, seed=3, today=TODAY)
        perf_data.build(cls.again, SCALE, seed=3, today=TODAY)
        perf_data.build(cls.other, SCALE, seed=4, today=TODAY)
        cls.db = cls.one / "paradigm.db"
        cls.plan = perf_data.plan(SCALE)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_counts(self):
        hubs = "SELECT count(*) FROM notes WHERE kind = ? AND deleted_at IS NULL"
        self.assertEqual(count(self.db, hubs, ("area",)), self.plan["areas"])
        self.assertEqual(count(self.db, hubs, ("project",)), self.plan["projects"])
        self.assertEqual(count(self.db, "SELECT count(*) FROM people"), self.plan["people"])
        self.assertEqual(count(self.db, "SELECT count(*) FROM tasks"), self.plan["tasks"])
        self.assertEqual(count(self.db, "SELECT count(*) FROM images"), self.plan["images"])
        self.assertEqual(count(self.db, "SELECT count(*) FROM meetings"), self.plan["meetings"])
        plain = count(self.db, "SELECT count(*) FROM notes WHERE (kind IS NULL OR kind = 'resource') AND id NOT IN "
                               "(SELECT note_id FROM people UNION SELECT note_id FROM meetings "
                               "UNION SELECT note_id FROM decisions UNION SELECT note_id FROM questions)")
        self.assertEqual(plain, self.plan["notes"])

    def test_bodies_link_and_mention(self):
        self.assertGreater(count(self.db, "SELECT count(*) FROM note_links"), 0)
        self.assertGreater(count(self.db, "SELECT count(*) FROM note_mentions"), 0)
        self.assertGreater(count(self.db, "SELECT count(*) FROM tasks WHERE parent_id IS NOT NULL"), 0)
        self.assertGreater(count(self.db, "SELECT count(*) FROM tasks WHERE delegate_id IS NOT NULL AND follow_up != ''"), 0)
        self.assertGreater(count(self.db, "SELECT count(*) FROM meeting_people"), 0)
        # Every image is linked from a note or a task's notes, so the sweep at start keeps it.
        texts = [row[0] for row in rows(self.db, "SELECT body FROM notes UNION ALL SELECT notes FROM tasks")]
        for (image_id,) in rows(self.db, "SELECT id FROM images"):
            self.assertTrue(any(f"/api/image?id={image_id})" in text for text in texts), image_id)

    def test_the_manifest_names_what_perf_run_drives(self):
        stored = json.loads((self.one / perf_data.MANIFEST).read_text(encoding="utf-8"))
        self.assertEqual(stored["project"], self.manifest["project"])
        self.assertGreaterEqual(len(stored["long_notes"]), 2)
        kind = rows(self.db, "SELECT kind FROM notes WHERE id = ?", (stored["project"],))[0][0]
        self.assertEqual(kind, "project")

    def test_the_same_seed_makes_the_same_data(self):
        self.assertEqual(fingerprint(self.one), fingerprint(self.again))
        self.assertNotEqual(fingerprint(self.one), fingerprint(self.other))

    def test_refuses_a_folder_with_a_database(self):
        with self.assertRaises(SystemExit):
            perf_data.build(self.one, SCALE, seed=3, today=TODAY)

    def test_refuses_the_real_notes_folder(self):
        with tempfile.TemporaryDirectory() as home, home_at(home):
            real = Path(home) / "paradigm-notes"
            real.mkdir()
            places = [real, real / "perf", Path("~/paradigm-notes"), Path("~") / "paradigm-notes" / "perf",
                      # macOS and Windows ignore case: the same folder there.
                      Path(home) / "Paradigm-Notes", Path(home) / "PARADIGM-NOTES" / "perf"]
            for place in places:
                with self.subTest(place=str(place)), self.assertRaises(SystemExit):
                    perf_data.build(place, SCALE, seed=3, today=TODAY)
            self.assertEqual(list(real.iterdir()), [])

    def test_refuses_a_link_to_the_real_notes_folder(self):
        with tempfile.TemporaryDirectory() as home, home_at(home):
            real = Path(home) / "paradigm-notes"
            real.mkdir()
            link = Path(home) / "elsewhere"
            try:
                link.symlink_to(real, target_is_directory=True)
            except OSError:
                self.skipTest("this system makes no symlinks for this user (Windows without the right)")
            for place in (link, link / "perf"):
                with self.subTest(place=str(place)), self.assertRaises(SystemExit):
                    perf_data.build(place, SCALE, seed=3, today=TODAY)
            self.assertEqual(list(real.iterdir()), [])

    def test_a_folder_under_the_home_folder_by_tilde(self):
        with tempfile.TemporaryDirectory() as home, home_at(home):
            manifest = perf_data.build(Path("~") / "perf-set", SCALE, seed=3, today=TODAY)
            made = (Path(home) / "perf-set").resolve()
            self.assertEqual(manifest["dir"], str(made))
            self.assertTrue((made / "paradigm.db").is_file())
            self.assertTrue((made / perf_data.MANIFEST).is_file())
            self.assertFalse(Path("~").exists())

    def test_the_app_opens_it(self):
        config = Config(data_dir=self.other, port=0, open_browser=False)
        server = build_server(config, Presence(config.grace_seconds, config.idle_seconds))
        server.start_in_thread()
        try:
            for path, key in (("/api/notes", "notes"), ("/api/tasks", "tasks"), ("/api/meetings", "meetings"),
                              ("/api/people", "people")):
                conn = http.client.HTTPConnection("127.0.0.1", server.port, timeout=10)
                try:
                    conn.request("GET", path)
                    response = conn.getresponse()
                    self.assertEqual(response.status, 200, path)
                    self.assertTrue(json.loads(response.read().decode("utf-8"))[key], path)
                finally:
                    conn.close()
        finally:
            server.stop()
        # The start's image sweep found every image linked.
        self.assertEqual(count(self.other / "paradigm.db", "SELECT count(*) FROM images"), self.plan["images"])


if __name__ == "__main__":
    unittest.main()
