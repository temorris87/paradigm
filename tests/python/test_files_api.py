"""The OneDrive file endpoints over HTTP: link, attach, detach, unlink and browse."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from helpers import RunningServer, only_onedrive


class FilesApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()

    def tearDown(self) -> None:
        self.running.close()

    def post(self, path, payload, status=200):
        got, body = self.running.post_json(path, payload)
        self.assertEqual(got, status, body)
        return body

    def hub(self, title, kind):
        note = self.post("/api/note/create", {"parent_id": None, "title": title})
        self.post("/api/note/kind", {"id": note["id"], "kind": kind})
        return note["id"]

    def test_files(self) -> None:
        project = self.hub("Pilot", "project")
        with tempfile.TemporaryDirectory() as folder:
            only_onedrive(self, folder)
            (Path(folder) / "Plan.xlsx").write_bytes(b"x")
            linked = self.post("/api/folder/link", {"note_id": project, "path": folder})
            self.assertEqual(linked["added"], 1)
            self.post("/api/folder/link", {"note_id": project, "path": folder}, 409)
            self.post("/api/folder/link", {"note_id": project, "path": "relative/path"}, 400)
            _, files = self.running.get_json("/api/files")
            file_id = files["files"][0]["id"]
            self.post("/api/file/attach", {"file_id": file_id, "note_id": project})
            _, files = self.running.get_json("/api/files")
            self.assertEqual(files["links"][0]["note_id"], project)
            self.post("/api/file/detach", {"file_id": file_id, "note_id": project})
            self.post("/api/folder/unlink", {"id": linked["folder"]["id"]})
            # Browse walks this computer's OneDrive, else the whole home folder: on a CI runner
            # with no OneDrive that walk outran the 5 s timeout. A temporary OneDrive keeps it
            # to this folder.
            (Path(folder) / "Contracts").mkdir()
            only = {k: v for k, v in os.environ.items() if not k.startswith("OneDrive")}
            with mock.patch.dict(os.environ, {**only, "OneDrive": folder}, clear=True):
                status, browse = self.running.get_json("/api/folders/browse")
            self.assertEqual(status, 200)
            self.assertEqual(browse["roots"], [folder])
            self.assertIn(str(Path(folder) / "Contracts"), browse["folders"])
            self.assertTrue(all(path.startswith(folder) for path in browse["folders"]))


if __name__ == "__main__":
    unittest.main()
