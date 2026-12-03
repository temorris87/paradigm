"""086-no-status-phases over HTTP: the status log, plan and plan template routes are gone,
meetings and records go directly under their hub (a phase_id is ignored), and a meeting or
record stays out of a plain note in its project."""
import unittest

from helpers import RunningServer

GONE_GETS = ["/api/status_logs", "/api/plan", "/api/plan_templates"]
GONE_POSTS = ["/api/status_log/create", "/api/status_log/update", "/api/status_log/remove",
              "/api/phase/create", "/api/phase/make", "/api/phase/unmake", "/api/phase/done",
              "/api/milestone/create", "/api/milestone/done", "/api/plan/dates",
              "/api/plan_template/create", "/api/plan_template/rename", "/api/plan_template/remove",
              "/api/plan_template/item", "/api/plan_template/item/update", "/api/plan_template/item/remove",
              "/api/plan_template/task", "/api/plan_template/task/update", "/api/plan_template/task/remove",
              "/api/plan_template/apply", "/api/plan_template/save"]


class NoStatusPhasesApiTest(unittest.TestCase):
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

    def test_the_removed_routes_answer_404(self) -> None:
        for path in GONE_GETS:
            status, _ = self.running.get_json(path)
            self.assertEqual(status, 404, path)
        for path in GONE_POSTS:
            self.post(path, {}, 404)

    def test_meetings_and_records_go_under_the_hub_and_ignore_a_phase_id(self) -> None:
        project = self.hub("Pilot", "project")
        sketches = self.post("/api/note/create", {"parent_id": project, "title": "Sketches"})["id"]
        meeting = self.post("/api/meeting/create", {"hub_id": project, "name": "Kickoff", "day": "2026-12-03",
                                                    "phase_id": sketches})
        self.assertEqual((meeting["note"]["parent_id"], meeting["note"]["kind"]), (project, "meeting"))
        record = self.post("/api/record/create", {"parent_id": project, "kind": "decision", "title": "Use Acme",
                                                  "day": "2026-12-03", "phase_id": sketches})
        self.assertEqual((record["note"]["parent_id"], record["note"]["kind"]), (project, "decision"))
        # A plain note is no place for them, even in their own project.
        for note in (meeting["note"], record["note"]):
            self.post("/api/note/move", {"id": note["id"], "parent_id": sketches}, 400)
        kinds = {note["kind"] for note in self.running.get_json("/api/notes")[1]["notes"]}
        self.assertFalse({"phase", "milestone"} & kinds)


if __name__ == "__main__":
    unittest.main()
