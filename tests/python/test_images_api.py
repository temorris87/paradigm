import json
import os
import unittest

from helpers import RunningServer
from image_samples import png
from paradigm.app import build_server
from paradigm.presence import Presence


class ImagesApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        status, payload = self.running.get_json("/api/notes")
        self.note_id = payload["notes"][0]["id"]

    def tearDown(self) -> None:
        self.running.close()

    def upload(self, data, note_id=None, headers=None):
        all_headers = {"Content-Type": "image/png"}
        all_headers.update(headers or {})
        path = "/api/image/upload?note={}".format(self.note_id if note_id is None else note_id)
        status, _, body = self.running.request("POST", path, all_headers, data)
        return status, json.loads(body.decode("utf-8"))

    def test_upload_then_fetch(self) -> None:
        data = png(6, 4)
        status, added = self.upload(data)
        self.assertEqual(status, 200, added)
        self.assertEqual((added["width"], added["height"]), (6, 4))
        status, headers, body = self.running.request("GET", added["url"])
        self.assertEqual((status, body), (200, data))
        self.assertEqual(headers["Content-Type"], "image/png")
        self.assertIn("immutable", headers["Cache-Control"])
        self.assertEqual(headers["Content-Disposition"], "inline")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")

    def test_the_browser_type_is_ignored(self) -> None:
        status, added = self.upload(png(2, 2), headers={"Content-Type": "text/html"})
        self.assertEqual((status, added["mime"]), (200, "image/png"))

    def test_bad_uploads(self) -> None:
        cases = [
            (b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", None, 400),
            (b"", None, 400),
            (png(2, 2), 999, 404),
        ]
        for data, note_id, expected in cases:
            with self.subTest(expected=expected, data=data[:10]):
                status, payload = self.upload(data, note_id)
                self.assertEqual(status, expected)
                self.assertIn("error", payload)
        status, _, _ = self.running.request("POST", "/api/image/upload?note=x", {}, png(2, 2))
        self.assertEqual(status, 400)

    def test_unknown_image_is_404(self) -> None:
        for path, expected in (("/api/image?id=999", 404), ("/api/image?id=a", 400), ("/api/image", 400)):
            with self.subTest(path):
                self.assertEqual(self.running.request("GET", path)[0], expected)

    def test_a_cross_site_upload_is_refused(self) -> None:
        status, _ = self.upload(png(2, 2), headers={"Origin": "http://evil.example", "Sec-Fetch-Site": "cross-site"})
        self.assertEqual(status, 403)

    def test_get_with_post_is_405(self) -> None:
        self.assertEqual(self.running.request("POST", "/api/image?id=1", {}, b"")[0], 405)


class TaskImagesApiTest(unittest.TestCase):
    """POST /api/image/upload?task=N: a task's notes upload, stored under the task's note."""

    def setUp(self) -> None:
        self.running = RunningServer()
        status, note = self.running.post_json("/api/note/create", {"title": "Acme rollout"})
        self.assertEqual(status, 200, note)
        self.note_id = note["id"]
        self.task_id = self.make_task(self.note_id, "Send the Acme report")

    def tearDown(self) -> None:
        self.running.close()

    def make_task(self, note_id: int, title: str) -> int:
        status, task = self.running.post_json("/api/task/create", {"note_id": note_id, "title": title})
        self.assertEqual(status, 200, task)
        return task["id"]

    def upload(self, query: str, data: bytes):
        status, _, body = self.running.request("POST", "/api/image/upload?" + query,
                                               {"Content-Type": "image/png"}, data)
        return status, json.loads(body.decode("utf-8"))

    def test_upload_for_a_task_then_fetch(self) -> None:
        data = png(6, 4)
        status, added = self.upload("task={}".format(self.task_id), data)
        self.assertEqual(status, 200, added)
        self.assertEqual(set(added), {"id", "url", "mime", "width", "height", "size"})
        self.assertEqual((added["width"], added["height"], added["size"]), (6, 4, len(data)))
        self.assertEqual(self.running.request("GET", added["url"])[2], data)
        # Stored under the task's note: the same bytes from the note give the same row.
        status, again = self.upload("note={}".format(self.note_id), data)
        self.assertEqual((status, again["id"]), (200, added["id"]))

    def test_a_task_that_is_not_live_is_404(self) -> None:
        gone = self.make_task(self.note_id, "Gone")
        self.assertEqual(self.running.post_json("/api/task/remove", {"id": gone})[0], 200)
        _, other = self.running.post_json("/api/note/create", {"title": "Northwind"})
        on_trashed = self.make_task(other["id"], "On a trashed note")
        self.assertEqual(self.running.post_json("/api/note/delete", {"id": other["id"]})[0], 200)
        for task_id in (999, gone, on_trashed):
            with self.subTest(task_id=task_id):
                status, payload = self.upload("task={}".format(task_id), png(2, 2))
                self.assertEqual((status, payload["error"]), (404, "No such task: {}".format(task_id)))

    def test_note_or_task_not_both(self) -> None:
        both = "note={}&task={}".format(self.note_id, self.task_id)
        for query in (both, "", "other=1"):
            with self.subTest(query=query):
                status, payload = self.upload(query, png(2, 2))
                self.assertEqual((status, payload["error"]), (400, "give note or task, not both"))

    def test_bad_task_uploads_are_400(self) -> None:
        for query, data in (("task=x", png(2, 2)), ("task=-1", png(2, 2)),
                            ("task={}".format(self.task_id), b""),
                            ("task={}".format(self.task_id), b"<svg></svg>")):
            with self.subTest(query=query, data=data[:6]):
                status, payload = self.upload(query, data)
                self.assertEqual(status, 400)
                self.assertIn("error", payload)


class UnusedImagesTest(unittest.TestCase):
    """Images with no link left go when the server stops (no tab open) or starts."""

    def setUp(self) -> None:
        self.running = RunningServer()

    def tearDown(self) -> None:
        self.running.close()

    def restart(self) -> None:
        if not self.running.server.stop_event.is_set():
            self.running.server.stop()
        self.running.server = build_server(self.running.config, Presence(0.2, 60.0))
        self.running.port = self.running.server.port
        self.running.server.start_in_thread()

    def test_an_unlinked_image_is_gone_after_a_restart(self) -> None:
        _, payload = self.running.get_json("/api/notes")
        note_id = payload["notes"][0]["id"]
        kept, dropped = [], []
        for target, size in ((kept, 3), (dropped, 4)):
            status, _, body = self.running.request("POST", "/api/image/upload?note={}".format(note_id), {}, png(size, size))
            target.append(json.loads(body.decode("utf-8"))["url"])
        _, note = self.running.get_json("/api/note?id={}".format(note_id))
        body = "![a]({})".format(kept[0])
        status, _ = self.running.post_json("/api/note/save", {"id": note_id, "body": body, "version": note["version"]})
        self.assertEqual(status, 200)
        # While the server runs, nothing goes: an undo could still bring the link back.
        self.assertEqual(self.running.request("GET", dropped[0])[0], 200)
        self.restart()
        self.assertEqual(self.running.request("GET", kept[0])[0], 200)
        self.assertEqual(self.running.request("GET", dropped[0])[0], 404)

    def test_an_image_linked_from_a_tasks_notes_survives_a_restart(self) -> None:
        _, note = self.running.post_json("/api/note/create", {"title": "Acme rollout"})
        urls = {}
        for name in ("kept", "deleted_task", "dropped"):
            _, task = self.running.post_json("/api/task/create", {"note_id": note["id"], "title": name})
            size = 2 + len(urls)
            _, _, body = self.running.request("POST", "/api/image/upload?task={}".format(task["id"]), {},
                                              png(size, size))
            urls[name] = json.loads(body.decode("utf-8"))["url"]
            if name != "dropped":
                status, _ = self.running.post_json("/api/task/update", {
                    "id": task["id"], "notes": "![shot]({})".format(urls[name])})
                self.assertEqual(status, 200)
            if name == "deleted_task":
                self.assertEqual(self.running.post_json("/api/task/remove", {"id": task["id"]})[0], 200)
        self.restart()
        self.assertEqual(self.running.request("GET", urls["kept"])[0], 200)
        self.assertEqual(self.running.request("GET", urls["deleted_task"])[0], 200)
        self.assertEqual(self.running.request("GET", urls["dropped"])[0], 404)

    def test_deleted_at_stop_then_the_file_shrinks_at_the_next_start(self) -> None:
        _, payload = self.running.get_json("/api/notes")
        note_id = payload["notes"][0]["id"]
        # A PNG header and 2 MB of noise: only the header is read, and noise doesn't compress.
        big = png(1000, 1000)[:33] + os.urandom(2_000_000)
        status, _, _ = self.running.request("POST", "/api/image/upload?note={}".format(note_id), {}, big)
        self.assertEqual(status, 200)
        db_file = self.running.config.data_dir / "paradigm.db"
        self.running.server.stop()  # no tab open: the stop deletes the unlinked image
        self.assertGreater(db_file.stat().st_size, 2_000_000, "the stop doesn't vacuum")
        self.restart()  # this start deletes nothing, but the file is mostly free space
        self.assertLess(db_file.stat().st_size, 400_000)


if __name__ == "__main__":
    unittest.main()
