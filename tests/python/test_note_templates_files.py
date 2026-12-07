"""Note templates, OneDrive files, and the Trash purging their rows."""
import tempfile
import unittest
from pathlib import Path

from helpers import only_onedrive
from paradigm.db.connection import Database
from paradigm.db.files_repo import FileRepository
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.db.people_repo import PeopleRepository
from paradigm.db.special_hubs_repo import TemplatesArea
from paradigm.db.tasks_repo import TaskRepository
from paradigm.db.templates_repo import TemplateRepository
from paradigm.db.trash_repo import TrashRepository
from paradigm.files.folders import BadFolder, inside


class Clock:
    def __init__(self) -> None:
        self.now = "2026-11-21T12:00:00.000Z"

    def __call__(self) -> str:
        return self.now


class Repos(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        only_onedrive(self, self.tmp.name)
        self.db = Database.in_folder(Path(self.tmp.name) / "data")
        migrate(self.db)
        self.clock = Clock()
        self.notes = NoteRepository(self.db, clock=self.clock)
        self.notes.create(None, "Keep")
        self.tasks = TaskRepository(self.db, clock=self.clock, today=lambda: "2026-11-21")

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def hub(self, title, kind):
        note = self.notes.create(None, title)
        self.notes.set_kind(note["id"], kind)
        return note["id"]


class NoteTemplateTest(Repos):
    def test_a_template_is_its_own_kind(self) -> None:
        templates = TemplateRepository(self.db, clock=self.clock)
        note_id = templates.create("Site visit", "# Site visit {{date}}\n- [ ] Photos\n")
        note = self.notes.get(note_id)
        area = TemplatesArea(self.db, clock=self.clock).templates_area()
        self.assertEqual((note["kind"], note["parent_id"]), ("template", area["id"]))
        project = self.hub("Pilot", "project")
        for change in (lambda: self.notes.move(note_id, project), lambda: self.notes.set_kind(note_id, "project")):
            with self.assertRaises(Exception):
                change()


class FilesTest(Repos):
    def test_folder_scan_attach_and_open(self) -> None:
        folder = Path(self.tmp.name) / "OneDrive" / "Pilot"
        (folder / "Design").mkdir(parents=True)
        (folder / "Design" / "Load study.xlsx").write_bytes(b"x")
        (folder / "~$Load study.xlsx").write_bytes(b"lock")
        (folder / "Quote.pdf").write_bytes(b"pdf")
        opened = []
        files = FileRepository(self.db, clock=self.clock, opener=opened.append)
        project = self.hub("Pilot", "project")
        result = files.link_folder(project, str(folder))
        self.assertEqual(result["added"], 2)
        listed = files.all()
        self.assertEqual(sorted(f["rel_path"] for f in listed["files"]), ["Design/Load study.xlsx", "Quote.pdf"])
        quote = next(f for f in listed["files"] if f["name"] == "Quote.pdf")
        meeting_note = self.notes.create(project, "Kickoff notes")["id"]
        files.attach(quote["id"], meeting_note)
        files.attach(quote["id"], project)
        self.assertEqual(len(files.all()["links"]), 2)
        files.open(quote["id"])
        self.assertEqual(opened, [(folder / "Quote.pdf").resolve()])
        (folder / "Quote.pdf").unlink()
        (folder / "New.docx").write_bytes(b"d")
        rescanned = files.scan(result["folder"]["id"])
        self.assertEqual((rescanned["added"], rescanned["missing"]), (1, 1))
        self.assertTrue(next(f for f in files.all()["files"] if f["id"] == quote["id"])["missing"])
        with self.assertRaises(BadFolder):
            files.link_folder(project, str(folder / "nope"))
        with self.assertRaises(BadFolder):
            inside(folder, "../escape.txt")


class PurgeTest(Repos):
    def test_purge_removes_every_row(self) -> None:
        project = self.hub("Pilot", "project")
        area = self.hub("Ops", "area")
        self.notes.set_area(project, area)
        sketches = self.notes.create(project, "Sketches")["id"]
        task = self.tasks.create(sketches, "Study")
        self.tasks.create(sketches, "Sub", task["id"])
        person, _ = PeopleRepository(self.db, clock=self.clock).create("Priya Shah")
        self.tasks.delegate(task["id"], person)
        folder = Path(self.tmp.name) / "Folder"
        folder.mkdir()
        (folder / "a.txt").write_bytes(b"a")
        files = FileRepository(self.db, clock=self.clock)
        files.link_folder(project, str(folder))
        files.attach(files.all()["files"][0]["id"], sketches)
        self.notes.delete(project, recursive=True)
        self.notes.delete(area, recursive=True)
        self.notes.delete(person, recursive=True)
        trash = TrashRepository(self.db, clock=self.clock, keep_days=7)
        self.clock.now = "2026-12-01T12:00:00.000Z"
        self.assertGreater(trash.purge(), 0)
        with self.db.reading() as conn:
            for table in ("tasks", "file_folders", "files", "file_links"):
                self.assertEqual(conn.execute("SELECT count(*) FROM " + table).fetchone()[0], 0, table)


if __name__ == "__main__":
    unittest.main()
