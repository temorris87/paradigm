"""Scope Finalized and the review nits made required (061-gantt-schedule, changes after the batch
merge): date moves aren't logged until a project's scope is finalized; a template's filled role
gives its task to the person; trash, unmake, archive, the observed setting and follow-ups work
the Gantt out again. Sample data only."""
import unittest
from datetime import date

from helpers import RunningServer


class ScopeApiBase(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        # No holidays (the US seed list has 26-27 Nov 2026), as the acceptance checks say.
        _, settings = self.running.get_json("/api/time/settings")
        for holiday in settings["holidays"]:
            self.post("/api/time/holiday/remove", {"id": holiday["id"]})
        self.project = self.hub("Northwind portal", "project")
        self.build = self.phase_in(self.project, "Build", "2026-11-23", "2026-12-04")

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

    def phase_in(self, project, title, start, end):
        return self.post("/api/phase/create", {"project_id": project, "title": title, "start": start,
                                               "end": end})["note"]["id"]

    def add(self, title, days, phase=None, after=None, **who):
        """A one-step story (Build); after: a step task whose story it waits for. Returns its step."""
        payload = {"phase_id": phase or self.build, "title": title, "steps": [dict(who, step="Build", days=days)]}
        if after is not None:
            payload["waits_for"] = [after["story_id"]]
        story = self.post("/api/plan/story/create", payload)["story"]
        return next(each for each in self.plan()["tasks"] if each["id"] == story["steps"][0]["task_id"])

    def plan(self):
        return self.running.get_json("/api/plan")[1]

    def span(self, task_id):
        task = next(each for each in self.plan()["tasks"] if each["id"] == task_id)
        return task["start"], task["end"]

    def phase(self, phase_id=None):
        return next(each for each in self.plan()["phases"] if each["id"] == (phase_id or self.build))

    def changes(self, note_id=None):
        return [each for each in self.plan()["changes"] if each["note_id"] == (note_id or self.build)]

    def finalize(self, final=True, project=None):
        return self.post("/api/plan/scope", {"project_id": project or self.project, "final": final})


class ScopeFinalizedTest(ScopeApiBase):
    def test_a_new_project_is_not_finalized_and_logs_no_moves(self) -> None:
        self.assertEqual(self.plan()["scope"][str(self.project)], "")
        self.add("API contract", 3)
        self.add("Load test", 12, role_name="Dev 2")     # another queue: side by side
        phase = self.phase()
        # Build follows its tasks, and its baseline with it: nothing logged, nothing slipped.
        self.assertEqual((phase["start"], phase["end"], phase["baseline_start"], phase["baseline_end"]),
                         ("2026-11-23", "2026-12-08", "2026-11-23", "2026-12-08"))
        self.assertEqual(self.changes(), [])
        moved = self.post("/api/plan/dates", {"id": self.build, "start": "2026-11-30"})
        self.assertEqual(moved["changes"], [])
        self.assertEqual(self.phase()["baseline_start"], "2026-11-30")

    def test_finalizing_rebaselines_and_then_every_move_is_logged(self) -> None:
        self.add("API contract", 3)
        got = self.finalize()
        today = date.today().isoformat()
        self.assertEqual(got, {"project_id": self.project, "scope_final_day": today})
        self.assertEqual(self.plan()["scope"][str(self.project)], today)
        phase = self.phase()
        self.assertEqual((phase["baseline_start"], phase["baseline_end"]), ("2026-11-23", "2026-11-25"))
        self.add("Load test", 5, role_name="Dev 2")
        phase = self.phase()
        self.assertEqual((phase["end"], phase["baseline_end"]), ("2026-11-27", "2026-11-25"))
        self.assertEqual([(each["field"], each["reason"]) for each in self.changes()],
                         [("end", "Worked out from its tasks")])
        # Finalizing again keeps its day and its baseline.
        self.assertEqual(self.finalize()["scope_final_day"], today)
        self.assertEqual(self.phase()["baseline_end"], "2026-11-25")

    def test_a_milestone_moved_by_hand_is_logged_only_once_finalized(self) -> None:
        milestone = self.post("/api/milestone/create", {"owner_id": self.build, "title": "Go-live",
                                                        "day": "2026-12-04"})["note"]["id"]
        self.post("/api/plan/dates", {"id": milestone, "day": "2026-12-07"})
        row = next(each for each in self.plan()["milestones"] if each["id"] == milestone)
        self.assertEqual((row["day"], row["baseline_day"]), ("2026-12-07", "2026-12-07"))
        self.assertEqual(self.changes(milestone), [])
        self.finalize()
        made = self.post("/api/plan/dates", {"id": milestone, "day": "2026-12-09", "reason": "vendor late"})["changes"]
        self.assertEqual([(each["old"], each["new"], each["reason"]) for each in made],
                         [("2026-12-07", "2026-12-09", "vendor late")])
        row = next(each for each in self.plan()["milestones"] if each["id"] == milestone)
        self.assertEqual(row["baseline_day"], "2026-12-07")

    def test_turning_it_off_keeps_the_history(self) -> None:
        self.finalize()
        self.post("/api/plan/dates", {"id": self.build, "end": "2026-12-11", "reason": "late"})
        self.assertEqual(self.finalize(False), {"project_id": self.project, "scope_final_day": ""})
        self.assertEqual(len(self.changes()), 1)
        self.post("/api/plan/dates", {"id": self.build, "end": "2026-12-14"})
        self.assertEqual(len(self.changes()), 1)
        self.assertEqual(self.plan()["scope"][str(self.project)], "")

    def test_a_template_apply_before_finalizing_logs_nothing(self) -> None:
        template = self.post("/api/plan_template/create", {"title": "Hotfix"})
        template = self.post("/api/plan_template/item", {"template_id": template["id"], "kind": "phase",
                                                         "title": "Fix it", "start": 0, "end": 9})
        self.post("/api/plan_template/task", {"item_id": template["items"][0]["id"], "title": "Fix", "plan_days": 2})
        self.post("/api/plan_template/apply", {"id": template["id"], "project_id": self.project, "start": "2026-11-23"})
        self.assertEqual(self.plan()["changes"], [])

    def test_bad_requests(self) -> None:
        self.post("/api/plan/scope", {"project_id": self.build, "final": True}, 404)
        self.post("/api/plan/scope", {"project_id": 999, "final": True}, 404)
        self.post("/api/plan/scope", {"project_id": self.project}, 400)
        self.post("/api/plan/scope", {"project_id": self.project, "final": "yes"}, 400)
        self.post("/api/plan/scope", {"final": True}, 400)
        area = self.hub("Ops", "area")
        self.post("/api/plan/scope", {"project_id": area, "final": True}, 404)
        self.assertNotIn(str(area), self.plan()["scope"])


class ReplanHooksTest(ScopeApiBase):
    def test_a_template_role_already_filled_gives_the_task_to_its_person(self) -> None:
        grace = self.post("/api/person/create", {"name": "Grace Liu"})["note"]["id"]
        role = self.post("/api/plan/role/create", {"project_id": self.project, "name": "Dev 1"})["role"]
        self.post("/api/plan/role/fill", {"id": role["id"], "person_id": grace})
        self.post("/api/plan/role/create", {"project_id": self.project, "name": "QA"})
        template = self.post("/api/plan_template/create", {"title": "Hotfix"})
        template = self.post("/api/plan_template/item", {"template_id": template["id"], "kind": "phase",
                                                         "title": "Fix it", "start": 0, "end": 4})
        item = template["items"][0]["id"]
        self.post("/api/plan_template/task", {"item_id": item, "title": "Fix", "plan_days": 2, "role_name": "Dev 1"})
        self.post("/api/plan_template/task", {"item_id": item, "title": "Check", "plan_days": 1, "role_name": "QA"})
        self.post("/api/plan_template/apply", {"id": template["id"], "project_id": self.project, "start": "2026-11-23"})
        tasks = {each["title"]: each for each in self.plan()["tasks"]}
        self.assertEqual((tasks["Fix"]["assignee_id"], tasks["Fix"]["assignee_title"], tasks["Fix"]["role_id"]),
                         (grace, "Grace Liu", None))
        self.assertEqual((tasks["Check"]["assignee_id"], tasks["Check"]["role_name"], tasks["Check"]["role_filled"]),
                         (None, "QA", False))

    def test_trashing_a_phase_frees_the_tasks_following_its_tasks(self) -> None:
        later = self.phase_in(self.project, "Later", "2026-11-30", "2026-12-11")
        api = self.add("API contract", 8)
        self.add("Docs", 1, phase=later, role_name="Dev 2")  # holds Later's start on 30 Nov (not in your queue)
        sign_in = self.add("Sign-in page", 2, phase=later, after=api)
        self.assertEqual(self.span(sign_in["id"]), ("2026-12-03", "2026-12-04"))
        self.post("/api/note/delete", {"id": self.build, "recursive": True})
        self.assertEqual(self.span(sign_in["id"]), ("2026-11-30", "2026-12-01"))
        self.post("/api/trash/restore", {"id": self.build})
        self.assertEqual(self.span(sign_in["id"]), ("2026-12-03", "2026-12-04"))

    def test_unmaking_a_phase_frees_the_tasks_following_its_tasks(self) -> None:
        later = self.phase_in(self.project, "Later", "2026-11-30", "2026-12-11")
        api = self.add("API contract", 8)
        self.add("Docs", 1, phase=later, role_name="Dev 2")  # holds Later's start on 30 Nov (not in your queue)
        sign_in = self.add("Sign-in page", 2, phase=later, after=api)
        self.post("/api/phase/unmake", {"id": self.build})
        self.assertEqual(self.span(sign_in["id"]), ("2026-11-30", "2026-12-01"))

    def test_an_archived_project_does_not_move_when_a_holiday_is_added(self) -> None:
        api = self.add("API contract", 3)
        self.post("/api/note/archive", {"id": self.project, "archived": True})
        self.post("/api/time/holiday/add", {"name": "Founders day", "rule": "2026-11-24"})
        self.post("/api/note/archive", {"id": self.project, "archived": False})
        self.assertEqual(self.span(api["id"]), ("2026-11-23", "2026-11-25"))

    def test_the_observed_setting_reschedules(self) -> None:
        load = self.add("Load test", 10)
        # Sat 5 Dec observed on Fri 4 Dec.
        self.post("/api/time/holiday/add", {"name": "Founders day", "rule": "Dec 5"})
        self.assertEqual(self.span(load["id"]), ("2026-11-23", "2026-12-07"))
        self.post("/api/time/settings", {"observed": False})
        self.assertEqual(self.span(load["id"]), ("2026-11-23", "2026-12-04"))

    def test_a_follow_up_closing_a_task_works_the_plan_out(self) -> None:
        ben = self.post("/api/person/create", {"name": "Ben Ortiz"})["note"]["id"]
        api = self.add("API contract", 3)
        self.add("Sign-in page", 2, after=api)
        self.post("/api/task/delegate", {"id": api["id"], "person_id": ben, "follow_up": "2026-11-25"})
        self.assertEqual(self.phase()["start"], "2026-11-23")
        self.post("/api/task/followed_up", {"id": api["id"], "outcome": "closed", "today": "2026-11-25"})
        # Done tasks are out of the phase's span: Build now starts with its open task.
        self.assertEqual(self.phase()["start"], "2026-11-26")

    def test_fill_role_moves_only_live_tasks(self) -> None:
        grace = self.post("/api/person/create", {"name": "Grace Liu"})["note"]["id"]
        later = self.phase_in(self.project, "Later", "2026-11-30", "2026-12-11")
        live = self.add("Form", 2, role_name="Dev 1")
        trashed = self.add("Polish", 2, phase=later, role_name="Dev 1")
        self.post("/api/note/delete", {"id": later})
        got = self.post("/api/plan/role/fill", {"id": live["role_id"], "person_id": grace})
        self.assertEqual(got["moved"], 1)
        self.post("/api/trash/restore", {"id": later})
        tasks = {each["id"]: each for each in self.plan()["tasks"]}
        self.assertEqual(tasks[live["id"]]["assignee_id"], grace)
        self.assertEqual((tasks[trashed["id"]]["assignee_id"], tasks[trashed["id"]]["role_id"]),
                         (None, live["role_id"]))
        self.assertTrue(tasks[trashed["id"]]["role_filled"])


if __name__ == "__main__":
    unittest.main()
