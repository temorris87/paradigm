"""Days worked on (042_worked_days.sql): which writes record one, and the purge."""
import tempfile
import unittest
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.meetings_repo import MeetingRepository
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.db.records_repo import RecordRepository
from paradigm.db.tasks_repo import TaskRepository
from paradigm.db.trash_repo import TrashRepository
from paradigm.db.worked_repo import WorkedRepository, touch
from paradigm.notes.worked import BadRange, BadWhen, clean_range


class Clock:
    def __init__(self) -> None:
        self.now = "2026-12-07T12:00:00.000Z"

    def __call__(self) -> str:
        return self.now


class Today:
    def __init__(self) -> None:
        self.day = "2026-12-07"

    def __call__(self) -> str:
        return self.day


class WorkedRepositoryTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name))
        migrate(self.db)
        self.clock, self.today = Clock(), Today()
        self.notes = NoteRepository(self.db, clock=self.clock, today=self.today)
        self.meetings = MeetingRepository(self.db, clock=self.clock, today=self.today)
        self.records = RecordRepository(self.db, clock=self.clock, today=self.today)
        self.tasks = TaskRepository(self.db, clock=self.clock, today=self.today)
        self.trash = TrashRepository(self.db, clock=self.clock, keep_days=7)
        self.worked = WorkedRepository(self.db)
        self.hub = self.notes.create(None, "Rollout")["id"]
        self.notes.set_kind(self.hub, "project")

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def week(self):
        return self.worked.days("2026-12-07", "2026-12-13")

    def save(self, note_id: int, body: str) -> None:
        self.notes.save(note_id, body, self.notes.get(note_id)["version"])

    def test_a_body_change_records_the_day(self) -> None:
        note = self.notes.create(self.hub, "Plan")["id"]
        self.save(note, "First draft")
        self.assertEqual(self.week(), [{"day": "2026-12-07", "notes": [note], "tasks": []}])

    def test_a_save_with_the_same_body_rename_and_move_record_nothing(self) -> None:
        note = self.notes.create(self.hub, "Plan", "Same")["id"]
        self.save(note, "Same")
        self.notes.rename(note, "Plan B")
        self.notes.move(note, None)
        self.notes.set_archived(self.hub, True)
        self.assertEqual(self.week(), [])

    def test_the_same_day_is_recorded_once_and_other_days_apart(self) -> None:
        note = self.notes.create(self.hub, "Plan")["id"]
        self.save(note, "One")
        self.save(note, "Two")
        self.today.day = "2026-12-09"
        self.save(note, "Three")
        with self.db.reading() as conn:
            count = conn.execute("SELECT count(*) FROM worked_days").fetchone()[0]
        self.assertEqual(count, 2)
        self.assertEqual([each["day"] for each in self.week()], ["2026-12-07", "2026-12-09"])
        self.assertEqual(self.worked.days("2026-12-08", "2026-12-08"), [])

    def test_touch_ignores_a_repeat_inside_a_transaction(self) -> None:
        note = self.notes.create(self.hub, "Plan")["id"]
        with self.db.transaction() as conn:
            touch(conn, "note", note, "2026-12-08")
            touch(conn, "note", note, "2026-12-08")
        self.assertEqual(self.week(), [{"day": "2026-12-08", "notes": [note], "tasks": []}])

    def test_a_meeting_agenda_change_records_the_meeting(self) -> None:
        meeting_id = self.meetings.create(self.hub, "Kickoff", "2026-12-07", "10:00")[0]
        version = self.notes.get(meeting_id)["agenda_version"]
        self.meetings.save_agenda(meeting_id, "Agenda", version)
        self.assertEqual(self.week(), [{"day": "2026-12-07", "notes": [meeting_id], "tasks": []}])

    def test_an_unchanged_agenda_records_nothing(self) -> None:
        meeting_id = self.meetings.create(self.hub, "Kickoff", "2026-12-07", "10:00")[0]
        self.meetings.save_agenda(meeting_id, "", self.notes.get(meeting_id)["agenda_version"])
        self.assertEqual(self.week(), [])

    def test_task_title_or_notes_changes_record_the_task(self) -> None:
        first = self.tasks.create(self.hub, "Write plan")["id"]
        second = self.tasks.create(self.hub, "Book room")["id"]
        self.tasks.update(first, {"notes": "Some thoughts"})
        self.tasks.update(second, {"title": "Book the big room"})
        self.assertEqual(self.week(), [{"day": "2026-12-07", "notes": [], "tasks": [first, second]}])

    def test_other_task_changes_record_nothing(self) -> None:
        task = self.tasks.create(self.hub, "Write plan", notes="Same")["id"]
        self.tasks.update(task, {"due": "2026-12-10", "title": "Write plan", "notes": "Same"})
        self.tasks.set_done(task, True)
        self.assertEqual(self.week(), [])

    def test_an_answer_with_text_records_the_question_on_today(self) -> None:
        question = self.records.create(self.hub, "question", "Who owns the feed?", "2026-12-01")[0]
        self.records.answer(question, "2026-12-03", "Northwind does")
        self.assertEqual(self.week(), [{"day": "2026-12-07", "notes": [question], "tasks": []}])

    def test_an_answer_without_text_records_nothing(self) -> None:
        question = self.records.create(self.hub, "question", "Who owns the feed?", "2026-12-01")[0]
        self.records.answer(question, "2026-12-07")
        self.assertEqual(self.week(), [])

    def test_trashed_notes_removed_tasks_and_tasks_on_trashed_notes_are_left_out(self) -> None:
        note = self.notes.create(self.hub, "Plan")["id"]
        other = self.notes.create(self.hub, "Other")["id"]
        on_note = self.tasks.create(note, "On the plan")["id"]
        removed = self.tasks.create(self.hub, "Gone")["id"]
        kept = self.tasks.create(self.hub, "Kept")["id"]
        self.save(note, "Text")
        self.save(other, "Text")
        for task in (on_note, removed, kept):
            self.tasks.update(task, {"notes": "Edited"})
        self.tasks.remove(removed)
        self.notes.delete(note)
        self.assertEqual(self.week(), [{"day": "2026-12-07", "notes": [other], "tasks": [kept]}])
        self.trash.restore(note)
        self.assertEqual(self.week(), [{"day": "2026-12-07", "notes": [note, other], "tasks": [on_note, kept]}])

    def test_archived_notes_stay_in(self) -> None:
        note = self.notes.create(self.hub, "Plan")["id"]
        self.save(note, "Text")
        self.notes.set_archived(self.hub, True)
        self.assertEqual(self.week()[0]["notes"], [note])

    def test_purge_clears_the_rows_of_notes_and_their_tasks(self) -> None:
        note = self.notes.create(self.hub, "Plan")["id"]
        task = self.tasks.create(note, "On the plan")["id"]
        kept = self.notes.create(self.hub, "Kept")["id"]
        self.save(note, "Text")
        self.save(kept, "Text")
        self.tasks.update(task, {"notes": "Edited"})
        self.notes.delete(note)
        self.clock.now = "2026-12-20T12:00:00.000Z"
        self.trash.purge()
        with self.db.reading() as conn:
            rows = [tuple(row) for row in conn.execute("SELECT kind, ref_id FROM worked_days")]
        self.assertEqual(rows, [("note", kept)])


class CleanRangeTest(unittest.TestCase):
    def test_a_week_and_62_days_are_fine(self) -> None:
        self.assertEqual(clean_range("2026-12-07", "2026-12-13"), ("2026-12-07", "2026-12-13"))
        self.assertEqual(clean_range("2026-12-07", "2026-12-07"), ("2026-12-07", "2026-12-07"))
        self.assertEqual(clean_range("2026-11-01", "2027-01-02"), ("2026-11-01", "2027-01-02"))

    def test_bad_days_and_ranges_are_refused(self) -> None:
        for first, last in (("", "2026-12-07"), ("2026-12-07", None), ("2026-02-30", "2026-03-01")):
            with self.assertRaises(BadWhen):
                clean_range(first, last)
        with self.assertRaises(BadRange):
            clean_range("2026-12-08", "2026-12-07")
        with self.assertRaises(BadRange):
            clean_range("2026-11-01", "2027-01-03")


if __name__ == "__main__":
    unittest.main()
