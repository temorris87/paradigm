"""Spec 097: a note can't make the server touch a path or hold a stream. /api/ takes only the
app's own script requests (Sec-Fetch-Dest: empty; /api/image also image and document), and
folder and file paths refuse UNC and device paths before any disk access."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import quote

from helpers import RunningServer
from image_samples import png
from paradigm.db.connection import Database
from paradigm.db.files_repo import FileRepository
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.files import folders
from paradigm.files.folders import NETWORK_PATH_MESSAGE, BadFolder, clean_file, clean_folder
from paradigm.web.security import SECURITY_HEADERS, headers_for, refusal_reason

PORT = 8765
HOST = "127.0.0.1:{}".format(PORT)
IMAGE_CSP = ("default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; "
             "form-action 'none'; frame-ancestors 'none'")

NETWORK_PATHS = (
    "\\\\host\\share", "\\\\host\\share\\Projects", "//host/share", "//host/share/a.txt",
    "\\\\?\\C:\\Users", "\\\\?\\UNC\\host\\share", "\\\\.\\PhysicalDrive0", "\\\\.\\pipe\\x",
    "\\??\\C:\\Users", "/??/UNC/host/share", "\\/host/share", "/\\host\\share",
    '  "\\\\host\\share"  ', "//",
)


def dest_reason(path: str, dest=None, site=None):
    headers = {"Host": HOST}
    if dest is not None:
        headers["Sec-Fetch-Dest"] = dest
    if site is not None:
        headers["Sec-Fetch-Site"] = site
    return refusal_reason(path, headers, PORT)


class FetchDestTest(unittest.TestCase):
    def test_script_requests_pass(self) -> None:
        for path in ("/api/notes", "/api/events", "/api/closing", "/api/image"):
            for dest in ("empty", "EMPTY", " empty "):
                with self.subTest(path=path, dest=dest):
                    self.assertIsNone(dest_reason(path, dest, site="same-origin"))

    def test_a_missing_header_is_a_local_program(self) -> None:
        self.assertIsNone(dest_reason("/api/ping"))
        self.assertIsNone(dest_reason("/api/notes"))

    def test_other_kinds_are_refused_on_the_api(self) -> None:
        for path in ("/api/notes", "/api/events", "/api/folders/browse", "/api/closing"):
            for dest in ("image", "document", "iframe", "script", "style", "video", "audio",
                         "object", "embed", "font", "worker", ""):
                with self.subTest(path=path, dest=dest):
                    self.assertEqual(dest_reason(path, dest), "wrong request kind")

    def test_the_image_path_also_takes_image_and_document(self) -> None:
        for dest in ("image", "document", "Image"):
            with self.subTest(dest=dest):
                self.assertIsNone(dest_reason("/api/image", dest))
        for dest in ("iframe", "script", "video", "embed"):
            with self.subTest(dest=dest):
                self.assertIsNotNone(dest_reason("/api/image", dest))

    def test_the_image_exception_is_an_exact_path(self) -> None:
        for path in ("/api/image/upload", "/api/image/", "/api/images", "/api/image%2F", "/api//image"):
            with self.subTest(path=path):
                self.assertIsNotNone(dest_reason(path, "image"))

    def test_static_files_skip_the_check(self) -> None:
        for dest in ("image", "document", "script", "style"):
            with self.subTest(dest=dest):
                self.assertIsNone(dest_reason("/js/main.js", dest))


class FetchDestServerTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        self.addCleanup(self.running.close)
        self.host = "127.0.0.1:{}".format(self.running.port)

    def get(self, path: str, dest: str):
        headers = {"Host": self.host, "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": dest}
        return self.running.request("GET", path, headers)

    def test_an_image_tag_on_the_api_gets_403(self) -> None:
        status, _, body = self.get("/api/notes", "image")
        self.assertEqual(status, 403)
        self.assertIn("error", json.loads(body.decode("utf-8")))
        status, _, _ = self.get("/api/events?tab=x", "image")
        self.assertEqual(status, 403)
        status, _, _ = self.get("/api/folders/browse?path=" + quote("\\\\host\\s"), "image")
        self.assertEqual(status, 403)

    def test_the_app_own_fetch_works(self) -> None:
        status, _, body = self.get("/api/notes", "empty")
        self.assertEqual(status, 200, body)

    def test_an_image_draws_and_opens_in_a_tab(self) -> None:
        _, payload = self.running.get_json("/api/notes")
        note_id = payload["notes"][0]["id"]
        status, _, body = self.running.request(
            "POST", "/api/image/upload?note={}".format(note_id),
            {"Content-Type": "image/png", "Sec-Fetch-Dest": "empty"}, png(3, 3))
        self.assertEqual(status, 200, body)
        image_id = json.loads(body.decode("utf-8"))["id"]
        for dest in ("image", "document", "empty"):
            with self.subTest(dest=dest):
                status, headers, _ = self.get("/api/image?id={}".format(image_id), dest)
                self.assertEqual(status, 200)
                self.assertEqual(headers["Content-Type"], "image/png")
                # The browser's own image page styles itself inline; nothing else is allowed.
                self.assertEqual(headers["Content-Security-Policy"], IMAGE_CSP)
                self.assertEqual(headers["X-Frame-Options"], "DENY")

    def test_only_the_exact_image_path_gets_the_image_policy(self) -> None:
        self.assertEqual(dict(headers_for("/api/image"))["Content-Security-Policy"], IMAGE_CSP)
        for path in ("/api/image/", "/api/image/upload", "/API/IMAGE", "/api/images", "/"):
            with self.subTest(path=path):
                self.assertIs(headers_for(path), SECURITY_HEADERS)

    def test_the_favicon_is_an_empty_answer(self) -> None:
        # The browser's image page asks for it; a 404 would show in the console.
        status, _, body = self.get("/favicon.ico", "image")
        self.assertEqual(status, 204)
        self.assertEqual(body, b"")


class NetworkPathTest(unittest.TestCase):
    def test_network_and_device_paths_are_refused(self) -> None:
        for clean in (clean_folder, clean_file):
            for raw in NETWORK_PATHS:
                with self.subTest(clean=clean.__name__, raw=raw):
                    with self.assertRaises(BadFolder) as caught:
                        clean(raw)
                    self.assertEqual(str(caught.exception), NETWORK_PATH_MESSAGE)

    def test_no_disk_is_touched(self) -> None:
        # The fake disk: any look at it fails the test, so a refusal comes from the spelling.
        def touched(*args, **kwargs):
            raise AssertionError("the disk was touched")
        with mock.patch.object(folders.Path, "is_dir", touched), \
                mock.patch.object(folders.Path, "is_file", touched), \
                mock.patch.object(folders.Path, "resolve", touched), \
                mock.patch.object(folders.os.path, "expanduser", touched):
            for raw in NETWORK_PATHS:
                for clean in (clean_folder, clean_file):
                    with self.subTest(clean=clean.__name__, raw=raw):
                        with self.assertRaises(BadFolder):
                            clean(raw)

    def test_local_paths_still_work(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            root = Path(name).resolve()
            (root / "a.txt").write_bytes(b"a")
            self.assertEqual(clean_folder(str(root), [root]), root)
            self.assertEqual(clean_file(str(root / "a.txt")), root / "a.txt")
            # One slash, then a doubled one further in, is a local path.
            self.assertEqual(clean_folder(str(root) + "//", [root]), root)


class NetworkPathRepoTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = Database.in_folder(Path(self.tmp.name).resolve() / "data")
        self.addCleanup(self.db.close)
        migrate(self.db)
        notes = NoteRepository(self.db)
        hub = notes.create(None, "Pilot")
        notes.set_kind(hub["id"], "project")
        self.hub_id = hub["id"]
        self.files = FileRepository(self.db)

    def test_linking_or_attaching_a_unc_path_is_refused(self) -> None:
        for raw in ("\\\\host\\share\\Pilot", "//host/share/Pilot"):
            with self.subTest(raw=raw):
                with self.assertRaisesRegex(BadFolder, NETWORK_PATH_MESSAGE):
                    self.files.link_folder(self.hub_id, raw)
                with self.assertRaisesRegex(BadFolder, NETWORK_PATH_MESSAGE):
                    self.files.attach_path(self.hub_id, raw + "\\Plan.xlsx")


class NetworkPathApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        self.addCleanup(self.running.close)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        only = {k: v for k, v in os.environ.items() if not k.startswith("OneDrive")}
        patcher = mock.patch.dict(os.environ, {**only, "OneDrive": str(Path(tmp.name).resolve())}, clear=True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_browse_a_unc_path_is_400(self) -> None:
        for raw in ("\\\\host\\x", "//host/x", "\\\\?\\C:\\", "\\\\.\\pipe\\x"):
            with self.subTest(raw=raw):
                status, body = self.running.get_json("/api/folders/browse?path=" + quote(raw))
                self.assertEqual(status, 400)
                self.assertEqual(body, {"error": NETWORK_PATH_MESSAGE})

    def test_link_a_unc_path_is_400(self) -> None:
        status, note = self.running.post_json("/api/note/create", {"parent_id": None, "title": "Pilot"})
        self.assertEqual(status, 200, note)
        self.running.post_json("/api/note/kind", {"id": note["id"], "kind": "project"})
        status, body = self.running.post_json("/api/folder/link", {"note_id": note["id"], "path": "\\\\host\\x"})
        self.assertEqual(status, 400)
        self.assertEqual(body, {"error": NETWORK_PATH_MESSAGE})
        status, body = self.running.post_json("/api/file/attach_path",
                                              {"note_id": note["id"], "path": "//host/x/a.txt"})
        self.assertEqual(status, 400)
        self.assertEqual(body, {"error": NETWORK_PATH_MESSAGE})


if __name__ == "__main__":
    unittest.main()
