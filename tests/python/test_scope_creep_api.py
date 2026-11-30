"""GET /api/plan/scope-creep: a project's moves since its scope was finalized. Sample data only."""
import unittest
from datetime import date

from test_plan_scope_api import ScopeApiBase


class ScopeCreepApiTest(ScopeApiBase):
    def report(self, project=None, status=200):
        got, body = self.running.get_json("/api/plan/scope-creep?project_id={}".format(project or self.project))
        self.assertEqual(got, status, body)
        return body

    def test_not_finalized(self) -> None:
        self.post("/api/plan/dates", {"id": self.build, "end": "2026-12-08"})
        self.assertEqual(self.report(), {"project_id": self.project, "project_title": "Northwind portal",
                                         "scope_final_day": "", "moved_count": 0, "move_count": 0,
                                         "end_slip_days": 0, "items": []})

    def test_finalized_with_nothing_moved(self) -> None:
        self.finalize()
        got = self.report()
        self.assertEqual((got["scope_final_day"], got["items"], got["move_count"], got["end_slip_days"]),
                         (date.today().isoformat(), [], 0, 0))

    def test_a_move_by_hand_then_one_worked_out(self) -> None:
        milestone = self.post("/api/milestone/create", {"owner_id": self.build, "title": "Go-live",
                                                        "day": "2026-12-04"})["note"]["id"]
        self.finalize()
        self.post("/api/plan/dates", {"id": self.build, "end": "2026-12-08", "reason": "Vendor late"})
        got = self.report()
        self.assertEqual((got["moved_count"], got["move_count"], got["end_slip_days"]), (1, 1, 2))
        item = got["items"][0]
        self.assertEqual((item["note_id"], item["kind"], item["title"], item["baseline_end"], item["end"],
                          item["slip_days"]), (self.build, "phase", "Build", "2026-12-04", "2026-12-08", 2))
        self.assertEqual([(c["field"], c["old"], c["new"], c["delta_days"], c["reason"], c["worked_out"])
                          for c in item["changes"]],
                         [("end", "2026-12-04", "2026-12-08", 2, "Vendor late", False)])
        # A task longer than the phase pushes its end out: a worked-out move, newest first.
        self.add("Load test", 14)
        item = self.report()["items"][0]
        self.assertEqual(item["end"], "2026-12-10")
        self.assertEqual(item["slip_days"], 4)
        self.assertEqual([(c["reason"], c["worked_out"], c["delta_days"]) for c in item["changes"]],
                         [("Worked out from its tasks", True, 2), ("Vendor late", False, 2)])
        # The milestone in the phase moves too, and is listed after the bigger slip.
        self.post("/api/plan/dates", {"id": milestone, "day": "2026-12-07"})
        got = self.report()
        self.assertEqual([(each["note_id"], each["kind"], each["slip_days"]) for each in got["items"]],
                         [(self.build, "phase", 4), (milestone, "milestone", 1)])
        self.assertEqual(got["items"][1]["changes"][0]["field"], "day")
        self.assertEqual((got["moved_count"], got["move_count"], got["end_slip_days"]), (2, 3, 4))

    def test_trashed_phases_are_left_out(self) -> None:
        later = self.phase_in(self.project, "Later", "2026-12-07", "2026-12-11")
        self.finalize()
        self.post("/api/plan/dates", {"id": later, "end": "2026-12-18"})
        self.assertEqual([each["note_id"] for each in self.report()["items"]], [later])
        self.post("/api/note/delete", {"id": later})
        got = self.report()
        self.assertEqual((got["items"], got["end_slip_days"]), ([], 0))

    def test_bad_requests(self) -> None:
        self.assertEqual(self.running.get_json("/api/plan/scope-creep")[0], 400)
        self.assertEqual(self.running.get_json("/api/plan/scope-creep?project_id=abc")[0], 400)
        self.assertEqual(self.running.get_json("/api/plan/scope-creep?project_id=-1")[0], 400)
        area = self.hub("Ops", "area")
        self.report(area, 404)
        self.report(self.build, 404)
        self.report(99999, 404)
        self.post("/api/note/delete", {"id": self.project, "recursive": True})
        self.report(self.project, 404)


if __name__ == "__main__":
    unittest.main()
