"""Full-text search through the repositories: every write path keeps search_text in step
(042_search_index.sql's triggers), and SearchRepository finds, narrows, orders and counts."""
import tempfile
import unittest
from pathlib import Path

from paradigm.db.capture_repo import CaptureRepository
from paradigm.db.connection import Database
from paradigm.db.meetings_repo import MeetingRepository
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.db.records_repo import RecordRepository
from paradigm.db.search_repo import SearchRepository
from paradigm.db.tasks_repo import TaskRepository
from paradigm.db.trash_repo import TrashRepository
from paradigm.notes.search_text import query_words


class Clock:
    """Each reading a second later, so updated_at orders the notes as they were written."""

    def __init__(self) -> None:
        self.seconds = 0
        self.day = 1

    def __call__(self) -> str:
        self.seconds += 1
        return "2026-11-{:02d}T{:02d}:{:02d}:{:02d}.000Z".format(
            self.day, self.seconds // 3600 % 24, self.seconds // 60 % 60, self.seconds % 60)


class SearchRepositoryTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name))
        migrate(self.db)
        self.clock = Clock()
        self.notes = NoteRepository(self.db, clock=self.clock)
        self.tasks = TaskRepository(self.db, clock=self.clock)
        self.meetings = MeetingRepository(self.db, clock=self.clock)
        self.records = RecordRepository(self.db, clock=self.clock)
        self.trash = TrashRepository(self.db, clock=self.clock, keep_days=7)
        self.search_repo = SearchRepository(self.db)
        self.hub = self.notes.create(None, "Data warehouse migration")["id"]
        self.notes.set_kind(self.hub, "project")

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def search(self, query: str, limit: int = 30):
        return self.search_repo.search(query_words(query), limit)

    def found(self, query: str):
        return [(hit["kind"], hit["id"], hit["field"]) for hit in self.search(query)["hits"]]

    def note(self, title: str, body: str, parent=None) -> int:
        return self.notes.create(self.hub if parent is None else parent, title, body)["id"]

    def index_rows(self):
        with self.db.reading() as conn:
            return sorted(tuple(row) for row in conn.execute("SELECT kind, ref_id, field FROM search_text"))

    # ---- write paths ----

    def test_a_created_note_is_found_with_its_line_and_marks(self) -> None:
        note = self.note("Mapping", "intro\n\n- see the Finance mapping")
        self.assertEqual(self.search("finance")["hits"], [
            {"kind": "note", "id": note, "note_id": note, "field": "body", "line": 2,
             "text": "- see the Finance mapping", "marks": [[10, 17]], "archived": False}])

    def test_a_saved_body_replaces_the_old_text(self) -> None:
        note = self.note("Mapping", "the old words")
        self.notes.save(note, "the rollback plan", 1)
        self.assertEqual(self.found("old words"), [])
        self.assertEqual(self.found("rollback"), [("note", note, "body")])
        self.notes.save(note, "", 2)
        self.assertEqual(self.found("rollback"), [])
        self.assertNotIn(("note", note, "body"), self.index_rows())

    def test_a_renamed_title_alone_is_not_found(self) -> None:
        note = self.note("Mapping", "")
        self.notes.rename(note, "Quarterly rollback")
        self.assertEqual(self.found("rollback"), [])
        self.assertEqual(self.found("Quarterly"), [])

    def test_a_meetings_agenda_and_minutes_are_found(self) -> None:
        meeting, _ = self.meetings.create(self.hub, "Kickoff", "2026-12-09")
        self.meetings.save_agenda(meeting, "welcome\nreview the cutover", 1)
        self.notes.save(meeting, "agreed the cutover", 1)
        self.assertEqual(self.found("cutover"), [("note", meeting, "body"), ("note", meeting, "agenda")])
        hit = [hit for hit in self.search("cutover")["hits"] if hit["field"] == "agenda"][0]
        self.assertEqual((hit["line"], hit["note_id"]), (1, meeting))
        self.meetings.save_agenda(meeting, "", 2)
        self.assertEqual(self.found("cutover"), [("note", meeting, "body")])

    def test_a_tasks_notes_are_found_on_create_and_update(self) -> None:
        task = self.tasks.create(self.hub, "Check the feed", notes="look at fiscal_period first")["id"]
        self.assertEqual(self.search("fiscal_per")["hits"], [
            {"kind": "task", "id": task, "note_id": self.hub, "field": "notes", "line": 0,
             "text": "look at fiscal_period first", "marks": [[8, 18]], "archived": False}])
        self.tasks.update(task, {"notes": "now a\nrollback note"})
        self.assertEqual(self.found("fiscal"), [])
        self.assertEqual(self.search("rollback")["hits"][0]["line"], 1)
        self.tasks.update(task, {"title": "Check the fiscal feed"})
        self.assertEqual(self.found("fiscal"), [])

    def test_a_record_and_a_captured_decision_and_task_are_found(self) -> None:
        source = self.note("Standup", "D: use the warehouse")
        record, _ = self.records.create(self.hub, "question", "Who owns it?", "2026-12-01")
        self.notes.save(record, "the reconciliation owner", 1)
        captures = CaptureRepository(self.db, self.tasks, self.notes, clock=self.clock)
        decision = captures.create(source, {"kind": "decision", "title": "Use the warehouse",
                                            "hub_id": self.hub, "quote": "use the warehouse"})["id"]
        self.notes.save(decision, "because of reconciliation", 1)
        task = captures.create(source, {"kind": "task", "title": "Book it", "hub_id": self.hub,
                                        "quote": "book it"})["id"]
        self.tasks.update(task, {"notes": "reconciliation slot"})
        self.assertEqual(sorted(self.found("reconciliation")),
                         sorted([("note", record, "body"), ("note", decision, "body"), ("task", task, "notes")]))

    # ---- trash, archive, removed ----

    def test_trash_hides_restore_brings_back_purge_drops_the_rows(self) -> None:
        note = self.note("Mapping", "rollback here")
        task = self.tasks.create(note, "Do it", notes="rollback there")["id"]
        self.clock.day = 2
        self.notes.delete(note)
        self.assertEqual(self.found("rollback"), [])
        self.trash.restore(note)
        self.assertEqual(sorted(self.found("rollback")), [("note", note, "body"), ("task", task, "notes")])
        self.notes.delete(note)
        self.clock.day = 20
        self.trash.purge()
        self.assertEqual(self.index_rows(), [])

    def test_a_removed_task_never_shows(self) -> None:
        task = self.tasks.create(self.hub, "Do it", notes="rollback there")["id"]
        self.tasks.remove(task)
        self.assertEqual(self.found("rollback"), [])

    def test_archived_hits_come_after_live_ones(self) -> None:
        other = self.notes.create(None, "Old project")["id"]
        self.notes.set_kind(other, "project")
        old = self.note("Old", "rollback rollback rollback", parent=other)
        live = self.note("Live", "rollback once among many other words in a much longer line of text")
        self.notes.set_archived(other, True)
        hits = self.search("rollback")["hits"]
        self.assertEqual([(hit["id"], hit["archived"]) for hit in hits], [(live, False), (old, True)])

    def test_equal_matches_go_by_the_note_edited_last(self) -> None:
        first = self.note("First", "rollback")
        second = self.note("Second", "rollback")
        self.assertEqual([hit["id"] for hit in self.search("rollback")["hits"]], [second, first])
        self.notes.rename(first, "First again")
        self.assertEqual([hit["id"] for hit in self.search("rollback")["hits"]], [first, second])

    # ---- matching ----

    def test_every_word_in_the_same_field(self) -> None:
        both = self.note("Both", "rollback old_dw today")
        apart = self.note("Apart", "rollback first\nthen old_dw")
        self.note("One", "rollback only")
        self.tasks.create(both, "Split", notes="rollback")
        hits = {hit["id"]: hit for hit in self.search("rollback old_dw")["hits"]}
        self.assertEqual(set(hits), {both, apart})
        self.assertEqual(hits[both]["line"], 0)
        self.assertEqual(hits[apart]["text"], "rollback first")

    def test_short_words_only_narrow(self) -> None:
        keep = self.note("Keep", "rollback on dw")
        self.note("Drop", "rollback elsewhere")
        self.assertEqual(self.found("rollback dw"), [("note", keep, "body")])
        self.assertEqual(self.search("rollback dw")["hits"][0]["marks"], [[0, 8], [12, 14]])
        self.assertEqual(self.search("dw"), {"hits": [], "more": 0})
        self.assertEqual(self.search(""), {"hits": [], "more": 0})

    def test_fts_syntax_is_only_text(self) -> None:
        note = self.note("Odd", 'say "NEAR" (x) OR* not')
        self.assertEqual(self.found('"NEAR" (x) OR*'), [("note", note, "body")])

    def test_more_counts_what_is_past_the_limit(self) -> None:
        for number in range(5):
            self.note("Note {}".format(number), "rollback {}".format(number))
        result = self.search("rollback", limit=3)
        self.assertEqual((len(result["hits"]), result["more"]), (3, 2))
        self.assertEqual(self.search("rollback", limit=5)["more"], 0)


if __name__ == "__main__":
    unittest.main()
