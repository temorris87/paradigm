"""GET /api/search (paradigm/api/search.py) on a running server."""
import unittest
from urllib.parse import quote

from helpers import RunningServer


class SearchApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        self.hub = self.post("/api/note/create", {"parent_id": None, "title": "Data warehouse migration"})["id"]
        self.post("/api/note/kind", {"id": self.hub, "kind": "project"})

    def tearDown(self) -> None:
        self.running.close()

    def post(self, path: str, payload):
        status, answer = self.running.post_json(path, payload)
        self.assertEqual(status, 200, answer)
        return answer

    def search(self, query: str, extra: str = ""):
        return self.running.get_json("/api/search?q={}{}".format(quote(query), extra))

    def test_a_saved_body_and_a_tasks_notes_are_found(self) -> None:
        note = self.post("/api/note/create", {"parent_id": self.hub, "title": "Mapping"})["id"]
        self.post("/api/note/save", {"id": note, "body": "intro\nsee the finance mapping", "version": 1})
        task = self.post("/api/task/create", {"note_id": self.hub, "title": "Check"})["id"]
        self.post("/api/task/update", {"id": task, "notes": "finance fiscal_period"})
        status, answer = self.search("finance")
        self.assertEqual(status, 200, answer)
        self.assertEqual(answer["more"], 0)
        hits = {hit["kind"]: hit for hit in answer["hits"]}
        self.assertEqual(hits["note"], {"kind": "note", "id": note, "note_id": note, "field": "body", "line": 1,
                                        "text": "see the finance mapping", "marks": [[8, 15]], "archived": False})
        self.assertEqual(hits["task"], {"kind": "task", "id": task, "note_id": self.hub, "field": "notes",
                                        "line": 0, "text": "finance fiscal_period", "marks": [[0, 7]],
                                        "archived": False})

    def test_limit_and_more(self) -> None:
        for number in range(4):
            self.post("/api/note/create", {"parent_id": self.hub, "title": "N{}".format(number),
                                           "body": "rollback {}".format(number)})
        status, answer = self.search("rollback", "&limit=3")
        self.assertEqual((status, len(answer["hits"]), answer["more"]), (200, 3, 1))

    def test_no_long_word_is_an_empty_answer(self) -> None:
        self.assertEqual(self.search("ab c"), (200, {"hits": [], "more": 0}))
        self.assertEqual(self.running.get_json("/api/search"), (200, {"hits": [], "more": 0}))

    def test_a_long_query_or_a_bad_limit_is_a_400(self) -> None:
        self.assertEqual(self.search("x" * 201), (400, {"error": "q is too long"}))
        self.assertEqual(self.search("x" * 200)[0], 200)
        for limit in ("0", "101", "ten", "-1", "²"):
            status, answer = self.search("rollback", "&limit=" + quote(limit))
            self.assertEqual(status, 400, (limit, answer))
            self.assertIn("limit", answer["error"])
        self.assertEqual(self.search("rollback", "&limit=100")[0], 200)


if __name__ == "__main__":
    unittest.main()
