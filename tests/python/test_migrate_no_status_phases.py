"""Migration 041 (086-no-status-phases): phases and milestones become plain notes in the Trash,
what they held moves to their project, and the status log and plan tables go."""
import tempfile
import unittest
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.migrate import migrate, migrations
from paradigm.db.notes_repo import NoteRepository
from paradigm.db.trash_repo import TrashRepository

from test_migrate import folder_upto

PROJECT, PHASE_ONE, PHASE_TWO, MILESTONE = 1, 2, 3, 4
OWN_NOTES, MEETING, DECISION, PHASE_NOTES, PHASE_TWO_NOTES, TRASHED_CHILD, OLD_PHASE = 10, 11, 12, 13, 14, 15, 16
DROPPED = ("status_logs", "status_logs_note", "schedule_changes", "schedule_changes_note", "phases", "milestones",
           "project_plans", "plan_item_tasks", "plan_items", "plan_templates")


def upto40_with_a_plan(db: Database, tmp: Path) -> None:
    """A database at 040: a project with two phases. Phase one holds two tasks (one with a
    subtask), a removed task, a meeting, a decision and a plain note "Notes" (the project has
    "notes" already). Phase two holds a milestone with a task, another "Notes" and a note
    trashed on its own. A phase trashed earlier keeps its task. A status log, a plan template
    with a block, a project plan and a schedule change."""
    migrate(db, folder_upto(tmp, 40))
    with db.transaction() as conn:
        for note_id, parent, title, kind, shared, deleted in [
                (PROJECT, None, "Pilot", "project", 0, None),
                (PHASE_ONE, PROJECT, "Design", None, 0, None),
                (PHASE_TWO, PROJECT, "Build", None, 0, None),
                (MILESTONE, PHASE_TWO, "Go-live", None, 1, None),
                (OWN_NOTES, PROJECT, "notes", None, 0, None),
                (MEETING, PHASE_ONE, "Kickoff", None, 1, None),
                (DECISION, PHASE_ONE, "Use the Acme form", None, 1, None),
                (PHASE_NOTES, PHASE_ONE, "Notes", None, 0, None),
                (PHASE_TWO_NOTES, PHASE_TWO, "Notes", None, 0, None),
                (TRASHED_CHILD, PHASE_TWO, "Scratch", None, 0, "2026-11-30T09:00:00.000Z"),
                (OLD_PHASE, PROJECT, "Old phase", None, 0, "2026-11-30T10:00:00.000Z"),
                (50, None, "Templates", "area", 0, None)]:
            conn.execute("INSERT INTO notes (id, parent_id, title, kind, title_shared, created_at, updated_at, deleted_at) "
                         "VALUES (?, ?, ?, ?, ?, 'x', 'x', ?)", (note_id, parent, title, kind, shared, deleted))
        for phase, start in [(PHASE_ONE, "2026-11-02"), (PHASE_TWO, "2026-11-16"), (OLD_PHASE, "2026-10-01")]:
            conn.execute("INSERT INTO phases (note_id, start, end, baseline_start, baseline_end) VALUES (?, ?, ?, ?, ?)",
                         (phase, start, "2026-12-31", start, "2026-12-31"))
        conn.execute("INSERT INTO milestones (note_id, day, baseline_day) VALUES (?, '2026-12-18', '2026-12-18')",
                     (MILESTONE,))
        conn.execute("INSERT INTO meetings (note_id, day) VALUES (?, '2026-11-03')", (MEETING,))
        conn.execute("INSERT INTO decisions (note_id, day) VALUES (?, '2026-11-04')", (DECISION,))
        # (id, note, parent, title, position, removed_at)
        for task in [(100, PROJECT, None, "Own task", 1, None),
                     (101, PHASE_ONE, None, "Sketch", 1, None),
                     (102, PHASE_ONE, 101, "Ask Ana", 1, None),
                     (103, PHASE_ONE, None, "Gone", 2, "2026-11-20T09:00:00.000Z"),
                     (104, PHASE_ONE, None, "Review", 3, None),
                     (105, MILESTONE, None, "Sign off", 1, None),
                     (106, OLD_PHASE, None, "Old work", 1, None)]:
            conn.execute("INSERT INTO tasks (id, note_id, parent_id, title, position, created_at, removed_at) "
                         "VALUES (?, ?, ?, ?, ?, 'x', ?)", task)
        conn.execute("INSERT INTO status_logs (note_id, day, health, text, created_at) "
                     "VALUES (?, '2026-11-20', 'at_risk', 'Vendor late', 'x')", (PROJECT,))
        conn.execute("INSERT INTO schedule_changes (note_id, field, old, new, changed_at) "
                     "VALUES (?, 'end', '2026-12-04', '2026-12-31', 'x')", (PHASE_ONE,))
        conn.execute("INSERT INTO plan_templates (id, area_id, title, created_at) VALUES (1, 50, 'Launch', 'x')")
        conn.execute("INSERT INTO plan_templates (id, area_id, title, created_at) VALUES (2, 50, 'Rollout', 'x')")
        conn.execute("INSERT INTO plan_items (id, template_id, kind, title, start, end) VALUES (1, 1, 'phase', 'Build', 0, 4)")
        conn.execute("INSERT INTO plan_items (id, template_id, kind, title, start, end, phase_id) "
                     "VALUES (2, 1, 'milestone', 'Done', 4, 4, 1)")
        conn.execute("INSERT INTO plan_items (id, template_id, kind, title, start, end, block_template_id) "
                     "VALUES (3, 2, 'block', 'Launch', 0, 0, 1)")
        conn.execute("INSERT INTO plan_item_tasks (id, item_id, title) VALUES (1, 1, 'Draft')")
        conn.execute("INSERT INTO plan_item_tasks (id, item_id, parent_id, title) VALUES (2, 1, 1, 'Sub')")
        conn.execute("INSERT INTO project_plans (project_id, template_id, title, applied_at) VALUES (?, 2, 'Rollout', 'x')",
                     (PROJECT,))


class NoStatusPhasesMigrationTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name) / "data")
        upto40_with_a_plan(self.db, Path(self.tmp.name))
        self.assertEqual(migrate(self.db), migrations()[-1][0])

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def notes(self):
        with self.db.reading() as conn:
            return {row["id"]: row for row in conn.execute("SELECT * FROM notes")}

    def test_tasks_move_to_the_project_after_its_own_in_order(self) -> None:
        with self.db.reading() as conn:
            tasks = {row["id"]: row for row in conn.execute("SELECT * FROM tasks")}
        for task_id in (100, 101, 102, 103, 104, 105):
            self.assertEqual(tasks[task_id]["note_id"], PROJECT, task_id)
        self.assertEqual(tasks[102]["parent_id"], 101)       # the subtask stays under its task
        self.assertIsNotNone(tasks[103]["removed_at"])
        top = sorted((row for row in tasks.values() if row["note_id"] == PROJECT and row["parent_id"] is None),
                     key=lambda row: (row["position"], row["id"]))
        self.assertEqual([row["title"] for row in top], ["Own task", "Sketch", "Gone", "Review", "Sign off"])
        self.assertEqual(tasks[106]["note_id"], OLD_PHASE)    # a phase already in the Trash keeps its own

    def test_notes_move_to_the_project_and_a_clash_is_numbered(self) -> None:
        notes = self.notes()
        for note_id in (MEETING, DECISION, PHASE_NOTES, PHASE_TWO_NOTES, TRASHED_CHILD, MILESTONE):
            self.assertEqual(notes[note_id]["parent_id"], PROJECT, note_id)
        self.assertEqual(notes[OWN_NOTES]["title"], "notes")
        self.assertEqual(notes[PHASE_NOTES]["title"], "Notes (2)")
        self.assertEqual(notes[PHASE_TWO_NOTES]["title"], "Notes (3)")
        self.assertEqual((notes[MEETING]["title"], notes[DECISION]["title"]), ("Kickoff", "Use the Acme form"))
        self.assertIsNone(notes[MEETING]["deleted_at"])
        self.assertEqual(notes[TRASHED_CHILD]["deleted_at"], "2026-11-30T09:00:00.000Z")
        self.assertEqual(notes[OLD_PHASE]["deleted_at"], "2026-11-30T10:00:00.000Z")   # left as it was

    def test_phases_and_milestones_are_in_the_trash_and_restore_as_plain_notes(self) -> None:
        notes = self.notes()
        for note_id in (PHASE_ONE, PHASE_TWO, MILESTONE):
            self.assertIsNotNone(notes[note_id]["deleted_at"], note_id)
        trash = TrashRepository(self.db)
        entries = {entry["id"]: entry for entry in trash.entries()}
        for note_id in (PHASE_ONE, PHASE_TWO, MILESTONE):
            self.assertEqual(entries[note_id]["inside"], 0, note_id)     # nothing left under them
            self.assertIsNone(entries[note_id]["kind"], note_id)
        repo = NoteRepository(self.db)
        for note_id in (PHASE_ONE, MILESTONE):
            trash.restore(note_id)
            note = repo.get(note_id)
            self.assertEqual((note["kind"], note["parent_id"]), (None, PROJECT))
        self.assertEqual(repo.create(MILESTONE, "Under it")["parent_id"], MILESTONE)   # a plain note holds notes
        tree = {note["id"]: note for note in repo.tree()}
        self.assertEqual(tree[MEETING]["kind"], "meeting")
        self.assertEqual(tree[DECISION]["kind"], "decision")

    def test_the_tables_are_gone_and_the_keys_hold(self) -> None:
        with self.db.reading() as conn:
            names = {row[0] for row in conn.execute("SELECT name FROM sqlite_master")}
            self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])
        for gone in DROPPED:
            self.assertNotIn(gone, names)
        self.assertIn("special_hubs", names)
        self.assertIn("note_templates", names)
        self.assertFalse(any(name.startswith(("plan_notes", "moved_", "taken", "renames", "free_numbers"))
                             for name in names))


if __name__ == "__main__":
    unittest.main()
