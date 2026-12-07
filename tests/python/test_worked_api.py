"""GET /api/worked: the range rules, and what it leaves out."""
import unittest
from datetime import date, timedelta
from urllib.parse import urlencode

from helpers import RunningServer
from paradigm.notes.days import local_today


def around_today():
    today = date.fromisoformat(local_today())
    return (today - timedelta(days=3)).isoformat(), (today + timedelta(days=3)).isoformat()


class WorkedApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()

    def tearDown(self) -> None:
        self.running.close()

    def post(self, path, payload):
        status, answer = self.running.post_json(path, payload)
        self.assertEqual(status, 200, answer)
        return answer

    def worked(self, first, last):
        return self.running.get_json("/api/worked?" + urlencode({"from": first, "to": last}))

    def edited_note(self, title):
        note = self.post("/api/note/create", {"parent_id": None, "title": title})
        self.post("/api/note/save", {"id": note["id"], "body": "Notes on " + title, "version": note["version"]})
        return note["id"]

    def test_edits_show_on_today_and_trashed_ones_are_left_out(self) -> None:
        kept, trashed = self.edited_note("Acme rollout"), self.edited_note("Northwind")
        task = self.post("/api/task/create", {"note_id": kept, "title": "Write plan"})["id"]
        self.post("/api/task/update", {"id": task, "notes": "First thoughts"})
        on_trashed = self.post("/api/task/create", {"note_id": trashed, "title": "Call"})["id"]
        self.post("/api/task/update", {"id": on_trashed, "title": "Call back"})
        self.post("/api/note/delete", {"id": trashed, "recursive": True})
        status, payload = self.worked(*around_today())
        self.assertEqual(status, 200, payload)
        self.assertEqual(payload, {"days": [{"day": local_today(), "notes": [kept], "tasks": [task]}]})

    def test_an_empty_range_has_no_days(self) -> None:
        status, payload = self.worked("2020-01-06", "2020-01-12")
        self.assertEqual((status, payload), (200, {"days": []}))

    def test_62_days_apart_is_fine_and_63_is_refused(self) -> None:
        status, payload = self.worked("2026-11-01", "2027-01-02")
        self.assertEqual(status, 200, payload)
        status, payload = self.worked("2026-11-01", "2027-01-03")
        self.assertEqual(status, 400, payload)
        self.assertIn("error", payload)

    def test_bad_days_and_from_after_to_are_refused(self) -> None:
        for query in ("from=2026-12-08&to=2026-12-07", "from=2026-12-07", "to=2026-12-07",
                      "from=2026-13-01&to=2026-12-07", "from=monday&to=2026-12-07", ""):
            status, payload = self.running.get_json("/api/worked?" + query)
            self.assertEqual(status, 400, query)
            self.assertIn("error", payload)


if __name__ == "__main__":
    unittest.main()
