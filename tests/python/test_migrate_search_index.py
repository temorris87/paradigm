"""Migration 042 (103-full-text-search): a database built to 041 gets its note bodies,
meetings' agendas and task notes indexed, and the triggers keep the index in step after."""
import tempfile
import unittest
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.migrate import migrate
from paradigm.db.search_repo import SearchRepository
from paradigm.notes.search_text import query_words

from test_migrate import folder_upto

HUB, PLAIN, MEETING, EMPTY, TRASHED = 1, 2, 3, 4, 5


def upto41_with_text(db: Database, tmp: Path) -> None:
    migrate(db, folder_upto(tmp, 41))
    with db.transaction() as conn:
        for note_id, parent, title, body, deleted in [
                (HUB, None, "Acme rollout", "hub text about cutover", None),
                (PLAIN, HUB, "Plan", "line one\nthe rollback plan", None),
                (MEETING, HUB, "Kickoff", "minutes", None),
                (EMPTY, HUB, "Empty", "", None),
                (TRASHED, HUB, "Scratch", "rollback scratch", "2026-11-30T09:00:00.000Z")]:
            conn.execute("INSERT INTO notes (id, parent_id, title, body, created_at, updated_at, deleted_at) "
                         "VALUES (?, ?, ?, ?, 'x', 'x', ?)", (note_id, parent, title, body, deleted))
        conn.execute("INSERT INTO meetings (note_id, day, agenda) VALUES (?, '2026-12-09', 'review the cutover')",
                     (MEETING,))
        for task_id, notes in [(10, "check fiscal_period"), (11, "")]:
            conn.execute("INSERT INTO tasks (id, note_id, title, notes, created_at) VALUES (?, ?, 'Task', ?, 'x')",
                         (task_id, PLAIN, notes))


class MigrateSearchIndexTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name))
        upto41_with_text(self.db, Path(self.tmp.name))
        migrate(self.db)

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def found(self, query: str):
        hits = SearchRepository(self.db).search(query_words(query), 30)["hits"]
        return sorted((hit["kind"], hit["id"], hit["field"]) for hit in hits)

    def test_the_existing_text_is_indexed_and_empty_text_has_no_row(self) -> None:
        with self.db.reading() as conn:
            rows = sorted(tuple(row) for row in conn.execute("SELECT kind, ref_id, field FROM search_text"))
        self.assertEqual(rows, [("meeting", MEETING, "agenda"), ("note", HUB, "body"), ("note", PLAIN, "body"),
                                ("note", MEETING, "body"), ("note", TRASHED, "body"), ("task", 10, "notes")])

    def test_it_is_searchable_and_trashed_notes_stay_hidden(self) -> None:
        self.assertEqual(self.found("rollback"), [("note", PLAIN, "body")])
        self.assertEqual(self.found("cutover"), [("note", HUB, "body"), ("note", MEETING, "agenda")])
        self.assertEqual(self.found("fiscal_per"), [("task", 10, "notes")])

    def test_the_triggers_follow_later_writes(self) -> None:
        with self.db.transaction() as conn:
            conn.execute("UPDATE tasks SET notes = 'now the rollback' WHERE id = 11")
            conn.execute("UPDATE notes SET body = '' WHERE id = ?", (PLAIN,))
        self.assertEqual(self.found("rollback"), [("task", 11, "notes")])


if __name__ == "__main__":
    unittest.main()
