import tempfile
import unittest
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.migrate import SchemaTooNew, migrate, migrations, schema_version


class MigrateTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name))

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def test_fresh_database_reaches_the_newest_version(self) -> None:
        newest = migrations()[-1][0]
        self.assertEqual(migrate(self.db), newest)
        self.assertEqual(schema_version(self.db), newest)
        with self.db.reading() as conn:
            tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        self.assertIn("notes", tables)
        self.assertIn("images", tables)

    def test_running_again_changes_nothing(self) -> None:
        first = migrate(self.db)
        self.assertEqual(migrate(self.db), first)

    def test_a_newer_database_is_refused(self) -> None:
        with self.db.transaction() as conn:
            conn.execute("PRAGMA user_version = 999")
        with self.assertRaises(SchemaTooNew):
            migrate(self.db)

    def test_a_failing_migration_leaves_nothing_behind(self) -> None:
        folder = Path(self.tmp.name) / "migrations"
        folder.mkdir()
        (folder / "001_good.sql").write_text("CREATE TABLE a (x INTEGER);\n", encoding="utf-8")
        (folder / "002_bad.sql").write_text("CREATE TABLE b (x INTEGER);\nNOT SQL;\n", encoding="utf-8")
        with self.assertRaises(Exception):
            migrate(self.db, folder)
        self.assertEqual(schema_version(self.db), 1)
        with self.db.reading() as conn:
            names = {row[0] for row in conn.execute("SELECT name FROM sqlite_master")}
        self.assertEqual(names, {"a"})

    def test_numbering_gaps_are_an_error(self) -> None:
        folder = Path(self.tmp.name) / "gappy"
        folder.mkdir()
        (folder / "001_a.sql").write_text("SELECT 1;\n", encoding="utf-8")
        (folder / "003_c.sql").write_text("SELECT 1;\n", encoding="utf-8")
        with self.assertRaises(RuntimeError):
            migrations(folder)

    def test_hub_kind_comes_to_an_existing_database_as_the_inbox(self) -> None:
        # A database at schema 2 (before hubs), with a note in it.
        folder = Path(self.tmp.name) / "upto2"
        folder.mkdir()
        for number, path in migrations()[:2]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        migrate(self.db, folder)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO notes (title, created_at, updated_at) VALUES ('Acme', 'x', 'x')")
        migrate(self.db)
        with self.db.reading() as conn:
            self.assertIsNone(conn.execute("SELECT kind FROM notes").fetchone()[0])
        with self.assertRaises(Exception):
            with self.db.transaction() as conn:
                conn.execute("UPDATE notes SET kind = 'archive'")

    def test_project_areas_come_to_an_existing_database_empty(self) -> None:
        folder = Path(self.tmp.name) / "upto3"
        folder.mkdir()
        for number, path in migrations()[:3]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        migrate(self.db, folder)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO notes (title, kind, created_at, updated_at) VALUES ('Acme', 'project', 'x', 'x')")
        migrate(self.db)
        with self.db.reading() as conn:
            self.assertIsNone(conn.execute("SELECT area_id FROM notes").fetchone()[0])

    def test_archive_comes_to_an_existing_database_with_nothing_archived(self) -> None:
        folder = Path(self.tmp.name) / "upto4"
        folder.mkdir()
        for number, path in migrations()[:4]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        migrate(self.db, folder)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO notes (title, kind, created_at, updated_at) VALUES ('Acme', 'project', 'x', 'x')")
        migrate(self.db)
        with self.db.reading() as conn:
            self.assertIsNone(conn.execute("SELECT archived_at FROM notes").fetchone()[0])

    def test_images_keep_their_rows_and_may_lose_their_note(self) -> None:
        folder = Path(self.tmp.name) / "upto9"
        folder.mkdir()
        for number, path in migrations()[:9]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        migrate(self.db, folder)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO notes (id, title, created_at, updated_at) VALUES (1, 'Acme', 'x', 'x')")
            conn.execute("INSERT INTO images (id, note_id, mime, width, height, size, sha256, data, created_at) "
                         "VALUES (5, 1, 'image/png', 1, 1, 3, 'abc', x'010203', 'x')")
        migrate(self.db)
        with self.db.transaction() as conn:
            self.assertEqual(tuple(conn.execute("SELECT id, note_id, size FROM images").fetchone()), (5, 1, 3))
            conn.execute("UPDATE images SET note_id = NULL")
            conn.execute("DELETE FROM notes")

    def test_dropping_the_next_action_keeps_every_task(self) -> None:
        # A database at schema 28 with flagged next actions, a done task and a subtask.
        folder = Path(self.tmp.name) / "upto28"
        folder.mkdir()
        for number, path in migrations()[:28]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        self.assertEqual(migrate(self.db, folder), 28)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO notes (id, title, kind, created_at, updated_at) "
                         "VALUES (1, 'Northwind', 'project', 'x', 'x')")
            conn.execute("INSERT INTO tasks (id, note_id, title, due, position, is_next, created_at) "
                         "VALUES (1, 1, 'Draft', '2026-12-01', 1, 1, 'x')")
            conn.execute("INSERT INTO tasks (id, note_id, title, done, done_day, position, created_at) "
                         "VALUES (2, 1, 'Review', 1, '2026-11-20', 2, 'x')")
            conn.execute("INSERT INTO tasks (id, note_id, parent_id, title, position, created_at) "
                         "VALUES (3, 1, 1, 'Outline', 1, 'x')")
        self.assertEqual(migrate(self.db), migrations()[-1][0])
        with self.db.reading() as conn:
            columns = {row[1] for row in conn.execute("PRAGMA table_info(tasks)")}
            rows = [tuple(row) for row in conn.execute(
                "SELECT id, parent_id, title, due, done, done_day FROM tasks ORDER BY id")]
        self.assertNotIn("is_next", columns)
        self.assertEqual(rows, [(1, None, "Draft", "2026-12-01", 0, ""),
                                (2, None, "Review", "", 1, "2026-11-20"),
                                (3, 1, "Outline", "", 0, "")])

    def test_gantt_scheduling_comes_to_existing_tasks_unscheduled(self) -> None:
        folder = Path(self.tmp.name) / "upto35"
        folder.mkdir()
        for number, path in migrations()[:35]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        self.assertEqual(migrate(self.db, folder), 35)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO notes (id, title, kind, created_at, updated_at) "
                         "VALUES (1, 'Northwind', 'project', 'x', 'x')")
            conn.execute("INSERT INTO tasks (id, note_id, title, due, position, created_at) "
                         "VALUES (1, 1, 'Draft', '2026-12-01', 1, 'x')")
        migrate(self.db)
        with self.db.reading() as conn:
            row = conn.execute("SELECT plan_days, assignee_id, plan_role_id, plan_after_id, plan_start, plan_end, due "
                               "FROM tasks").fetchone()
            template_columns = {each[1] for each in conn.execute("PRAGMA table_info(plan_item_tasks)")}
            roles = conn.execute("SELECT count(*) FROM plan_roles").fetchone()[0]
        self.assertEqual(tuple(row), (None, None, None, None, "", "", "2026-12-01"))
        self.assertTrue({"plan_days", "role_name", "after_task_id"} <= template_columns)
        self.assertEqual(roles, 0)

    def test_projects_with_a_plan_come_finalized_trashed_or_not_and_the_rest_not(self) -> None:
        folder = Path(self.tmp.name) / "upto35"
        folder.mkdir()
        for number, path in migrations()[:35]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        migrate(self.db, folder)
        with self.db.transaction() as conn:
            for note_id, parent, title, kind, deleted in [(1, None, "Northwind", "project", None),
                                                          (2, 1, "Build", None, None),
                                                          (3, None, "Acme", "project", None),
                                                          (4, None, "Old", "project", "x"),
                                                          (5, 4, "Design", None, "x"),
                                                          (6, None, "Pilot", "project", None),
                                                          (7, 6, "Go-live", None, None)]:
                conn.execute("INSERT INTO notes (id, parent_id, title, kind, created_at, updated_at, deleted_at) "
                             "VALUES (?, ?, ?, ?, 'x', 'x', ?)", (note_id, parent, title, kind, deleted))
            for phase in (2, 5):
                conn.execute("INSERT INTO phases (note_id, start, end, baseline_start, baseline_end) "
                             "VALUES (?, '2026-11-02', '2026-11-13', '2026-11-02', '2026-11-13')", (phase,))
            conn.execute("INSERT INTO milestones (note_id, day, baseline_day) VALUES (7, '2026-12-18', '2026-12-18')")
        migrate(self.db)
        with self.db.reading() as conn:
            days = dict(conn.execute("SELECT id, scope_final_day FROM notes WHERE parent_id IS NULL").fetchall())
        self.assertEqual(len(days[1]), 10)                  # today, YYYY-MM-DD
        self.assertEqual(days[6], days[1])                  # a milestone alone counts
        self.assertEqual(days[3], "")                       # no plan
        self.assertEqual(days[4], days[1])                  # trashed, so a restore logs its moves

    def test_days_off_come_untimed(self) -> None:
        folder = Path(self.tmp.name) / "upto36"
        folder.mkdir()
        for number, path in migrations()[:36]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        self.assertEqual(migrate(self.db, folder), 36)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO time_off (kind, first, last, minutes) VALUES ('sick', '2026-11-23', '2026-11-23', 0)")
        migrate(self.db)
        with self.db.reading() as conn:
            row = conn.execute("SELECT kind, minutes, start_min, end_min FROM time_off").fetchone()
        self.assertEqual(tuple(row), ("sick", 0, None, None))

    def test_foreign_keys_are_on(self) -> None:
        with self.db.reading() as conn:
            self.assertEqual(conn.execute("PRAGMA foreign_keys").fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
