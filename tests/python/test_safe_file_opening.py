"""Safe file opening (spec 098, SEC-003 and SEC-004): Open refuses programs and scripts, and
folders are linked and browsed only inside the OneDrive roots. Sample folders only, in a
temporary folder."""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import quote

from helpers import RunningServer, only_onedrive
from paradigm.db.connection import Database
from paradigm.db.files_repo import FileRepository
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.files.folders import BadFolder, clean_folder, onedrive_roots, open_file, openable, within_roots

OUTSIDE = "only folders inside OneDrive can be linked"


def system_folder() -> Path:
    if sys.platform == "win32":
        return Path(os.environ.get("SystemRoot", "C:\\Windows"))
    return Path("/etc")


def make_files(folder: Path, names) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    for name in names:
        (folder / name).write_bytes(b"sample")
    return folder


class OpenableTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_programs_and_scripts_are_refused(self) -> None:
        names = ["Setup.exe", "tool.HTA", "Shortcut.lnk", "run.ps1", "build.js", "install.msi", "go.sh",
                 "Run.command", "link.url", "keys.reg", "app.jar", "start.bat", "start.cmd", "x.vbs", "x.scr"]
        for name in names:
            with self.assertRaises(BadFolder, msg=name) as caught:
                openable(self.root / name)
            self.assertEqual(str(caught.exception), '"{}" is a program or script: Paradigm won\'t open it'.format(name))

    def test_windows_trailing_dots_and_spaces_do_not_hide_a_program(self) -> None:
        for name in ["Setup.exe.", "Setup.exe ", "Setup.exe. ."]:
            with self.assertRaises(BadFolder, msg=repr(name)):
                openable(self.root / name)

    def test_documents_and_saved_emails_open(self) -> None:
        for name in ["Plan.docx", "Quote.pdf", "Budget.xlsx", "Saved.msg", "README", "notes.json", "page.jsx"]:
            self.assertEqual(openable(self.root / name), self.root / name)

    @unittest.skipIf(sys.platform == "win32", "symlinks need extra rights on Windows")
    def test_a_link_named_like_a_document_to_a_program_is_refused(self) -> None:
        make_files(self.root, ["Setup.exe"])
        (self.root / "Report.pdf").symlink_to(self.root / "Setup.exe")
        with self.assertRaises(BadFolder):
            openable(self.root / "Report.pdf")

    def test_open_file_never_starts_a_program(self) -> None:
        make_files(self.root, ["Setup.exe", "Plan.docx"])
        ran = []
        with self.assertRaises(BadFolder):
            open_file(self.root / "Setup.exe", platform="darwin", runner=ran.append)
        self.assertEqual(ran, [])
        open_file(self.root / "Plan.docx", platform="darwin", runner=ran.append)
        self.assertEqual(ran, [["open", str(self.root / "Plan.docx")]])


class OneDriveRootsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name).resolve()

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_the_environment_first(self) -> None:
        work = make_files(self.home / "OneDrive - Acme", [])
        (self.home / "Library" / "CloudStorage" / "OneDrive-Acme").mkdir(parents=True)
        self.assertEqual(onedrive_roots({"OneDriveCommercial": str(work)}, home=self.home), [work])

    def test_macs_cloud_storage_folders(self) -> None:
        storage = self.home / "Library" / "CloudStorage"
        for name in ["OneDrive-Personal", "OneDrive-Acme", "Dropbox"]:
            (storage / name).mkdir(parents=True)
        (storage / "OneDrive-NotAFolder").write_bytes(b"x")
        self.assertEqual(onedrive_roots({}, home=self.home), [storage / "OneDrive-Acme", storage / "OneDrive-Personal"])

    def test_none_found_is_the_home_folder(self) -> None:
        self.assertEqual(onedrive_roots({"OneDrive": str(self.home / "gone")}, home=self.home), [self.home])


class CleanFolderTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name).resolve()
        self.root = base / "OneDrive"
        self.inner = make_files(self.root / "Pilot", ["Plan.docx"])
        self.elsewhere = make_files(base / "Elsewhere", [])

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_inside_a_root_is_kept(self) -> None:
        self.assertEqual(clean_folder(str(self.inner), [self.root]), self.inner)
        self.assertEqual(clean_folder(str(self.root), [self.root]), self.root)
        self.assertTrue(within_roots(self.inner, [self.elsewhere, self.root]))

    def test_outside_every_root_is_refused(self) -> None:
        for folder in [self.elsewhere, system_folder(), self.root / ".." / "Elsewhere"]:
            with self.assertRaises(BadFolder, msg=str(folder)) as caught:
                clean_folder(str(folder), [self.root])
            self.assertEqual(str(caught.exception), OUTSIDE)

    def test_a_name_that_merely_starts_like_the_root_is_outside(self) -> None:
        twin = make_files(self.root.parent / "OneDrive2", [])
        with self.assertRaises(BadFolder):
            clean_folder(str(twin), [self.root])

    @unittest.skipIf(sys.platform == "win32", "symlinks need extra rights on Windows")
    def test_a_link_in_onedrive_to_a_folder_outside_is_outside(self) -> None:
        (self.root / "Shortcut").symlink_to(self.elsewhere, target_is_directory=True)
        with self.assertRaises(BadFolder):
            clean_folder(str(self.root / "Shortcut"), [self.root])


class RepoTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name).resolve()
        self.db = Database.in_folder(base / "data")
        migrate(self.db)
        self.notes = NoteRepository(self.db)
        self.root = base / "OneDrive"
        self.pilot = make_files(self.root / "Pilot", ["Plan.docx", "Quote.pdf", "Setup.exe", "tool.hta", "Go.lnk"])
        self.legacy = make_files(base / "Old share", ["Notes.docx", "Run.bat"])
        self.roots = [self.root]
        self.opened = []
        self.files = FileRepository(self.db, opener=self.opened.append, roots=lambda: self.roots)
        note = self.notes.create(None, "Pilot")
        self.notes.set_kind(note["id"], "project")
        self.project = note["id"]

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def file_id(self, name: str) -> int:
        return next(f["id"] for f in self.files.all()["files"] if f["name"] == name)

    def test_open_refuses_programs_even_with_a_stand_in_opener(self) -> None:
        self.files.link_folder(self.project, str(self.pilot))
        for name in ["Setup.exe", "tool.hta", "Go.lnk"]:
            with self.assertRaises(BadFolder, msg=name):
                self.files.open(self.file_id(name))
        self.assertEqual(self.opened, [])
        self.files.open(self.file_id("Plan.docx"))
        self.files.open(self.file_id("Quote.pdf"))
        self.assertEqual(self.opened, [self.pilot / "Plan.docx", self.pilot / "Quote.pdf"])

    @unittest.skipIf(sys.platform == "win32", "symlinks need extra rights on Windows")
    def test_a_refused_link_is_named_as_on_its_row(self) -> None:
        (self.pilot / "Report.pdf").symlink_to(self.pilot / "Setup.exe")
        self.files.link_folder(self.project, str(self.pilot))
        with self.assertRaises(BadFolder) as caught:
            self.files.open(self.file_id("Report.pdf"))
        self.assertEqual(str(caught.exception), '"Report.pdf" is a program or script: Paradigm won\'t open it')
        self.assertEqual(self.opened, [])

    def test_only_new_links_must_be_inside_onedrive(self) -> None:
        with self.assertRaises(BadFolder):
            self.files.link_folder(self.project, str(self.legacy))
        # A folder linked from outside before the rule: still scanned and opened.
        self.roots = [self.root, self.legacy]
        folder_id = self.files.link_folder(self.project, str(self.legacy))["folder"]["id"]
        self.roots = [self.root]
        (self.legacy / "New.xlsx").write_bytes(b"x")
        self.assertEqual(self.files.scan(folder_id)["added"], 1)
        self.files.open(self.file_id("Notes.docx"))
        self.assertEqual(self.opened, [self.legacy / "Notes.docx"])
        with self.assertRaises(BadFolder):
            self.files.open(self.file_id("Run.bat"))


class ApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name).resolve()
        self.root = base / "OneDrive"
        self.pilot = make_files(self.root / "Pilot", ["Plan.docx", "Setup.exe"])
        self.elsewhere = make_files(base / "Elsewhere", ["Other.docx"])
        only_onedrive(self, self.root)
        note = self.post("/api/note/create", {"parent_id": None, "title": "Pilot"})
        self.post("/api/note/kind", {"id": note["id"], "kind": "project"})
        self.project = note["id"]

    def tearDown(self) -> None:
        self.running.close()
        self.tmp.cleanup()

    def post(self, path, payload, status=200):
        got, body = self.running.post_json(path, payload)
        self.assertEqual(got, status, body)
        return body

    def test_open_refuses_a_program_and_opens_a_document(self) -> None:
        self.post("/api/folder/link", {"note_id": self.project, "path": str(self.pilot)})
        files = {f["name"]: f["id"] for f in self.running.get_json("/api/files")[1]["files"]}
        with mock.patch("paradigm.files.folders.open_file") as opener:
            refused = self.post("/api/file/open", {"id": files["Setup.exe"]}, 400)
            self.assertEqual(refused, {"error": '"Setup.exe" is a program or script: Paradigm won\'t open it'})
            opener.assert_not_called()
            self.assertEqual(self.post("/api/file/open", {"id": files["Plan.docx"]}), {})
        opener.assert_called_once_with(self.pilot / "Plan.docx")

    def test_link_and_browse_outside_onedrive_give_400(self) -> None:
        for folder in [system_folder(), self.elsewhere]:
            body = self.post("/api/folder/link", {"note_id": self.project, "path": str(folder)}, 400)
            self.assertEqual(body, {"error": OUTSIDE})
            status, body = self.running.get_json("/api/folders/browse?path=" + quote(str(folder)))
            self.assertEqual((status, body), (400, {"error": OUTSIDE}))

    def test_a_folder_under_the_root_links_and_lists_as_before(self) -> None:
        linked = self.post("/api/folder/link", {"note_id": self.project, "path": str(self.pilot)})
        self.assertEqual(linked["added"], 2)
        status, body = self.running.get_json("/api/folders/browse?path=" + quote(str(self.pilot)))
        self.assertEqual(status, 200, body)
        self.assertEqual([f["name"] for f in body["files"]], ["Plan.docx", "Setup.exe"])
        self.assertEqual(body["parent"], str(self.root))

    def test_the_browser_starts_at_a_root_when_the_linked_folder_is_outside(self) -> None:
        # Linked while the old share counted, then OneDrive alone again.
        with mock.patch.dict(os.environ, {"OneDrive": str(self.elsewhere)}):
            self.post("/api/folder/link", {"note_id": self.project, "path": str(self.elsewhere)})
        with mock.patch.dict(os.environ, {"PARADIGM_FILE_PICKER": "browser"}):
            body = self.post("/api/file/pick", {"note_id": self.project})
        self.assertEqual(body, {"path": None, "fallback": "browser", "start": str(self.root)})


if __name__ == "__main__":
    unittest.main()
