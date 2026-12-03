import tempfile
import unittest
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.migrate import SchemaTooNew, migrate, migrations, schema_version


def folder_upto(tmp: Path, last: int) -> Path:
    """A migrations folder holding 001 to last only."""
    folder = tmp / "upto{}".format(last)
    folder.mkdir()
    for number, path in migrations()[:last]:
        (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
    return folder


def upto39_with_stories(db: Database, tmp: Path) -> None:
    """A database at 039: a two-step story, a one-step story and a two-step story on a trashed
    phase; tasks for a person, a filled role, an unfilled role, You, and one delegated already."""
    migrate(db, folder_upto(tmp, 39))
    with db.transaction() as conn:
        for note_id, parent, title, kind, deleted in [(1, None, "Acme returns", "project", None),
                                                      (2, 1, "Build", None, None), (3, 1, "Old phase", None, "x"),
                                                      (20, None, "Ana Example", None, None),
                                                      (21, None, "Ben Example", None, None),
                                                      (22, None, "Cy Example", None, None),
                                                      (50, None, "Templates", "area", None)]:
            conn.execute("INSERT INTO notes (id, parent_id, title, kind, created_at, updated_at, deleted_at) "
                         "VALUES (?, ?, ?, ?, 'x', 'x', ?)", (note_id, parent, title, kind, deleted))
        conn.execute("UPDATE notes SET scope_final_day = '2026-11-20' WHERE id = 1")
        for phase in (2, 3):
            conn.execute("INSERT INTO phases (note_id, start, end, baseline_start, baseline_end) "
                         "VALUES (?, '2026-11-23', '2026-12-04', '2026-11-23', '2026-12-04')", (phase,))
        conn.execute("INSERT INTO schedule_changes (note_id, field, old, new, changed_at, reason) "
                     "VALUES (2, 'end', '2026-12-03', '2026-12-04', 'x', 'Worked out from its tasks')")
        conn.execute("INSERT INTO plan_roles (id, project_id, name, person_id) VALUES (30, 1, 'Dev 1', 21)")
        conn.execute("INSERT INTO plan_roles (id, project_id, name, person_id) VALUES (31, 1, 'QA', NULL)")
        for story in [(40, 2, "US1", "Request form", "As a clerk I file a request", "Given a form, it saves", 1),
                      (41, 2, "US2", "Sign-in", "", "", 2),
                      (42, 3, "US3", "Old work", "As an admin I see old work", "", 3)]:
            conn.execute("INSERT INTO plan_stories (id, project_id, phase_id, code, title, story_text, criteria, "
                         "position) VALUES (?, 1, ?, ?, ?, ?, ?, ?)", story)
        conn.execute("INSERT INTO plan_story_waits (story_id, waits_for_id) VALUES (41, 40)")
        conn.execute("INSERT INTO plan_settings (project_id, steps) VALUES (1, 'Build\nTest')")
        conn.execute("INSERT INTO plan_team (project_id, role_id, capacity) VALUES (1, 30, 50)")
        conn.execute("INSERT INTO plan_team (project_id, person_id, capacity) VALUES (1, 20, 80)")
        conn.execute("INSERT INTO plan_team (project_id, you, capacity) VALUES (1, 1, 100)")
        # (id, note, title, notes, due, done, done_day, story, step, step_pos, days, assignee, role, delegate)
        for task in [(100, 2, "Request form", "Call Ana first", "2026-12-01", 0, "", 40, "Build", 0, 3, 20, None, None),
                     (101, 2, "Request form", "", "2026-12-03", 1, "2026-12-02", 40, "Test", 1, 1, None, 30, None),
                     (102, 2, "Sign-in", "", "2026-12-04", 0, "", 41, "Build", 0, 2, None, 31, None),
                     (103, 3, "Old work", "", "2026-12-01", 0, "", 42, "Build", 0, 2, None, 30, 22),
                     (104, 3, "Old work", "", "2026-12-02", 0, "", 42, "Test", 1, 1, None, None, None),
                     (105, 2, "Plain task", "", "2026-12-05", 0, "", None, "", 0, None, None, None, None)]:
            conn.execute("INSERT INTO tasks (id, note_id, title, notes, due, done, done_day, story_id, step, step_pos, "
                         "plan_days, assignee_id, plan_role_id, delegate_id, plan_start, plan_end, created_at) "
                         "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-11-23', '2026-11-25', 'x')", task)
        conn.execute("UPDATE tasks SET plan_after_id = 100 WHERE id = 102")
        conn.execute("INSERT INTO plan_templates (id, area_id, title, created_at) VALUES (1, 50, 'Launch', 'x')")
        conn.execute("INSERT INTO plan_items (id, template_id, kind, title, start, end) "
                     "VALUES (1, 1, 'phase', 'Build', 0, 4)")
        conn.execute("INSERT INTO plan_item_tasks (id, item_id, title, plan_days, role_name) "
                     "VALUES (1, 1, 'Draft the form', 3, 'Dev 1')")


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

    def test_days_off_come_untimed(self) -> None:
        folder = Path(self.tmp.name) / "upto37"
        folder.mkdir()
        for number, path in migrations()[:37]:
            (folder / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        self.assertEqual(migrate(self.db, folder), 37)
        with self.db.transaction() as conn:
            conn.execute("INSERT INTO time_off (kind, first, last, minutes) VALUES ('sick', '2026-11-23', '2026-11-23', 0)")
        migrate(self.db)
        with self.db.reading() as conn:
            row = conn.execute("SELECT kind, minutes, start_min, end_min FROM time_off").fetchone()
        self.assertEqual(tuple(row), ("sick", 0, None, None))

    def test_paring_down_the_plan_keeps_step_tasks_as_ordinary_tasks(self) -> None:
        upto39_with_stories(self.db, Path(self.tmp.name))
        self.assertEqual(migrate(self.db, folder_upto(Path(self.tmp.name), 40)), 40)
        with self.db.reading() as conn:
            tasks = {row["id"]: row for row in conn.execute("SELECT * FROM tasks")}
            tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type IN ('table', 'index')")}
            task_columns = {row[1] for row in conn.execute("PRAGMA table_info(tasks)")}
            template_columns = {row[1] for row in conn.execute("PRAGMA table_info(plan_item_tasks)")}
            note_columns = {row[1] for row in conn.execute("PRAGMA table_info(notes)")}
            changes = conn.execute("SELECT count(*) FROM schedule_changes").fetchone()[0]
            template_task = conn.execute("SELECT id, title FROM plan_item_tasks").fetchone()
        # A two-step story's tasks get their step; a one-step story's keeps its title.
        self.assertEqual(tasks[100]["title"], "Request form · Build")
        self.assertEqual(tasks[101]["title"], "Request form · Test")
        self.assertEqual(tasks[102]["title"], "Sign-in")
        # The story's text and criteria head its first step's notes, above the notes it had.
        self.assertEqual(tasks[100]["notes"], "Story:\nAs a clerk I file a request\n\n"
                                              "Acceptance criteria:\nGiven a form, it saves\n\nCall Ana first")
        self.assertEqual(tasks[101]["notes"], "")
        self.assertEqual(tasks[102]["notes"], "")
        # Open step tasks lose the scheduler's due; a done one and a plain task keep theirs.
        self.assertEqual(tasks[100]["due"], "")
        self.assertEqual(tasks[102]["due"], "")
        self.assertEqual((tasks[101]["due"], tasks[101]["done"], tasks[101]["done_day"]), ("2026-12-03", 1, "2026-12-02"))
        self.assertEqual(tasks[105]["due"], "2026-12-05")
        # Who: a person and a filled role become the delegate; an unfilled role and You don't;
        # an already delegated task keeps its delegate.
        self.assertEqual(tasks[100]["delegate_id"], 20)
        self.assertEqual(tasks[101]["delegate_id"], 21)
        self.assertIsNone(tasks[102]["delegate_id"])
        self.assertEqual(tasks[103]["delegate_id"], 22)
        self.assertIsNone(tasks[104]["delegate_id"])
        self.assertEqual(tasks[100]["follow_up"], "")
        # A trashed phase's step tasks are converted too.
        self.assertEqual((tasks[103]["title"], tasks[104]["title"]), ("Old work · Build", "Old work · Test"))
        self.assertEqual(tasks[103]["notes"], "Story:\nAs an admin I see old work")
        self.assertEqual(tasks[104]["due"], "")
        # Everything the plan layer used is gone; its date history stays.
        for gone in ("plan_story_waits", "plan_team", "plan_team_person", "plan_team_role", "plan_team_you",
                     "plan_roles", "plan_stories", "plan_settings"):
            self.assertNotIn(gone, tables)
        self.assertFalse({"story_id", "step", "step_pos", "plan_days", "assignee_id", "plan_role_id", "plan_after_id",
                          "plan_start", "plan_end", "plan_ready"} & task_columns)
        self.assertFalse({"plan_days", "role_name", "after_task_id"} & template_columns)
        self.assertNotIn("scope_final_day", note_columns)
        self.assertEqual(changes, 1)
        self.assertEqual(tuple(template_task), (1, "Draft the form"))
        with self.db.reading() as conn:
            self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_foreign_keys_are_on(self) -> None:
        with self.db.reading() as conn:
            self.assertEqual(conn.execute("PRAGMA foreign_keys").fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main()
