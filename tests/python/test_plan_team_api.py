"""The Gantt's queues and Team over HTTP (080-gantt-queue): one step at a time per worker,
capacity per project, the Team members, dry runs and the errors. Sample data only."""
import sqlite3
import unittest
from contextlib import closing

from helpers import RunningServer

CAPACITY_MESSAGE = "Capacity is a whole number from 1 to 100"


class PlanTeamApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        # No holidays (the US seed list has 26-27 Nov 2026), as the acceptance checks say.
        _, settings = self.running.get_json("/api/time/settings")
        for holiday in settings["holidays"]:
            self.post("/api/time/holiday/remove", {"id": holiday["id"]})
        self.project = self.hub("Acme returns", "project")
        self.build = self.post("/api/phase/create", {"project_id": self.project, "title": "Build",
                                                     "start": "2026-11-23", "end": "2026-12-04"})["note"]["id"]
        self.ben = self.person("Ben Ortiz")
        self.grace = self.person("Grace Liu")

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

    def person(self, name):
        return self.post("/api/person/create", {"name": name})["note"]["id"]

    def story(self, title, *steps):
        return self.post("/api/plan/story/create", {"phase_id": self.build, "title": title,
                                                    "steps": list(steps)})["story"]

    def plan(self):
        return self.running.get_json("/api/plan")[1]

    def tasks(self):
        return {each["id"]: each for each in self.plan()["tasks"]}

    def span(self, step):
        task = self.tasks()[step["task_id"]]
        return task["start"], task["end"]

    def team(self):
        return self.plan()["team"][str(self.project)]

    def member(self, kind, member_id):
        return next(each for each in self.team() if each["kind"] == kind and each["id"] == member_id)

    def capacity(self, status=200, **payload):
        return self.post("/api/plan/team", dict(payload, project_id=payload.get("project_id", self.project)), status)

    def rows(self):
        with closing(sqlite3.connect(str(self.running.config.data_dir / "paradigm.db"))) as conn:
            return conn.execute("SELECT person_id, role_id, you, capacity FROM plan_team ORDER BY id").fetchall()

    def two_stories(self):
        """US1 (Build 5 d Ben, Test 2 d QA) and US2 (Build 4 d Ben, Test 2 d QA), US1 first."""
        us1 = self.story("Returns form", {"step": "Build", "days": 5, "assignee_id": self.ben},
                         {"step": "Test", "days": 2, "role_name": "QA"})
        us2 = self.story("Refund rules", {"step": "Build", "days": 4, "assignee_id": self.ben},
                         {"step": "Test", "days": 2, "role_name": "QA"})
        return us1, us2

    def test_one_step_at_a_time_and_another_queue_side_by_side(self) -> None:
        us1, us2 = self.two_stories()
        self.assertEqual(self.span(us1["steps"][0]), ("2026-11-23", "2026-11-27"))
        self.assertEqual(self.span(us2["steps"][0]), ("2026-11-30", "2026-12-03"))
        tasks = self.tasks()
        waited = tasks[us2["steps"][0]["task_id"]]
        self.assertEqual((waited["worker"], waited["queued_from"]), ("person:{}".format(self.ben), "2026-11-23"))
        self.assertEqual(tasks[us1["steps"][0]["task_id"]]["queued_from"], "")
        # QA's two Tests don't overlap.
        first_test, second_test = self.span(us1["steps"][1]), self.span(us2["steps"][1])
        self.assertLess(first_test[1], second_test[0])
        self.assertTrue(tasks[us1["steps"][1]["task_id"]]["worker"].startswith("role:"))
        us3 = self.story("Label printing", {"step": "Build", "days": 3, "role_name": "Dev 2"})
        self.assertEqual(self.span(us3["steps"][0]), ("2026-11-23", "2026-11-25"))

    def test_the_team_members(self) -> None:
        us1, _ = self.two_stories()
        self.story("Label printing", {"step": "Build", "days": 3, "role_name": "Dev 2"})
        team = self.team()
        self.assertEqual([(each["kind"], each["name"]) for each in team],
                         [("person", "Ben Ortiz"), ("role", "QA"), ("role", "Dev 2")])
        ben = team[0]
        self.assertEqual(ben, {"kind": "person", "id": self.ben, "name": "Ben Ortiz", "capacity": 100, "steps": 2,
                               "booked_days": 9, "work_days": 9, "free_from": "2026-12-04", "filled_by": None,
                               "roles": []})
        qa = team[1]
        self.assertEqual((qa["id"], qa["steps"], qa["booked_days"], qa["filled_by"], qa["free_from"]),
                         (us1["steps"][1]["role_id"], 2, 4, None, "2026-12-08"))
        self.assertEqual(team[2]["free_from"], "2026-11-26")
        # You appear once you have a step.
        self.story("Sign-off", {"step": "Build", "days": 1})
        you = self.team()[0]
        self.assertEqual((you["kind"], you["id"], you["name"], you["steps"], you["free_from"]),
                         ("you", None, "You", 1, "2026-11-24"))

    def test_a_dry_run_keeps_nothing_and_saving_stretches(self) -> None:
        us1, us2 = self.two_stories()
        before = self.tasks()
        got = self.capacity(person_id=self.ben, capacity=50, dry_run=True)
        self.assertEqual((got["saved"], got["plan_end_before"], got["plan_end"]), (False, "2026-12-07", "2026-12-18"))
        self.assertEqual((got["member"]["capacity"], got["member"]["steps"], got["member"]["booked_days"],
                          got["member"]["work_days"], got["member"]["free_from"]), (50, 2, 9, 18, "2026-12-17"))
        self.assertEqual(self.tasks(), before)
        self.assertEqual(self.rows(), [])
        self.assertEqual(self.member("person", self.ben)["capacity"], 100)
        got = self.capacity(person_id=self.ben, capacity=50)
        self.assertTrue(got["saved"])
        self.assertEqual(self.span(us1["steps"][0]), ("2026-11-23", "2026-12-04"))     # 5 d at 50%: 10
        self.assertEqual(self.span(us2["steps"][0]), ("2026-12-07", "2026-12-16"))     # 4 d at 50%: 8
        self.assertEqual(self.rows(), [(self.ben, None, 0, 50)])
        # Back to 100: the row goes and the dates are as before.
        self.capacity(person_id=self.ben, capacity=100)
        self.assertEqual(self.rows(), [])
        self.assertEqual(self.span(us2["steps"][0]), ("2026-11-30", "2026-12-03"))

    def test_capacity_rounds_up_and_bad_values_are_refused(self) -> None:
        us1 = self.story("Tiny", {"step": "Build", "days": 1, "assignee_id": self.ben})
        self.capacity(person_id=self.ben, capacity=30)
        self.assertEqual(self.span(us1["steps"][0]), ("2026-11-23", "2026-11-26"))
        for bad in (0, 101, 33.5, "abc", "50", True, None):
            self.assertEqual(self.capacity(400, person_id=self.ben, capacity=bad), {"error": CAPACITY_MESSAGE})

    def test_you_and_an_unfilled_role_have_capacities(self) -> None:
        mine = self.story("Mine", {"step": "Build", "days": 2})
        theirs = self.story("Theirs", {"step": "Build", "days": 2, "role_name": "Dev 2"})
        role = theirs["steps"][0]["role_id"]
        self.assertEqual(self.capacity(you=True, capacity=50)["member"]["kind"], "you")
        self.capacity(role_id=role, capacity=25)
        self.assertEqual(self.span(mine["steps"][0]), ("2026-11-23", "2026-11-26"))
        self.assertEqual(self.span(theirs["steps"][0]), ("2026-11-23", "2026-12-02"))
        self.assertEqual(self.rows(), [(None, None, 1, 50), (None, role, 0, 25)])
        self.assertEqual(self.member("role", role)["capacity"], 25)

    def test_who_is_named_and_errors(self) -> None:
        self.assertEqual(self.capacity(400, capacity=50), {"error": "Give one of person_id, role_id or you"})
        self.capacity(400, person_id=self.ben, you=True, capacity=50)
        self.capacity(400, you=False, capacity=50)
        self.assertEqual(self.capacity(404, project_id=999, person_id=self.ben, capacity=50),
                         {"error": "No such project: 999"})
        self.capacity(404, project_id=self.build, person_id=self.ben, capacity=50)
        self.assertEqual(self.capacity(404, person_id=self.project, capacity=50),
                         {"error": "No such person: {}".format(self.project)})
        self.assertEqual(self.capacity(404, role_id=999, capacity=50), {"error": "No such role: 999"})
        other = self.hub("Northwind portal", "project")
        role = self.post("/api/plan/role/create", {"project_id": other, "name": "Dev 1"})["role"]["id"]
        self.assertEqual(self.capacity(400, role_id=role, capacity=50), {"error": "That role belongs to another project"})
        qa = self.post("/api/plan/role/create", {"project_id": self.project, "name": "QA"})["role"]["id"]
        self.post("/api/plan/role/fill", {"id": qa, "person_id": self.grace})
        self.assertEqual(self.capacity(400, role_id=qa, capacity=50),
                         {"error": "QA is filled by Grace Liu: set Grace Liu's capacity"})
        self.post("/api/note/archive", {"id": self.project, "archived": True})
        self.assertEqual(self.capacity(400, person_id=self.ben, capacity=50),
                         {"error": '"Acme returns" is archived (restore it first)'})
        self.post("/api/plan/team/remove", {"project_id": self.project, "person_id": self.ben}, 400)

    def test_remove_from_team(self) -> None:
        self.two_stories()
        got = self.post("/api/plan/team/remove", {"project_id": self.project, "person_id": self.ben}, 409)
        self.assertEqual(got, {"error": "Ben Ortiz still has 2 steps here: give them to someone else first"})
        self.capacity(person_id=self.grace, capacity=60)
        self.assertEqual(self.member("person", self.grace)["steps"], 0)
        self.assertEqual(self.post("/api/plan/team/remove", {"project_id": self.project, "person_id": self.grace}),
                         {"ok": True})
        self.assertNotIn(self.grace, [each["id"] for each in self.team() if each["kind"] == "person"])
        self.post("/api/plan/team/remove", {"project_id": self.project, "person_id": 999}, 404)
        self.post("/api/plan/team/remove", {"project_id": 999, "person_id": self.ben}, 404)

    def test_open_steps_a_row_or_a_filled_role_put_someone_on_the_strip(self) -> None:
        us1 = self.story("Returns form", {"step": "Build", "days": 2, "assignee_id": self.ben})
        self.post("/api/task/done", {"id": us1["steps"][0]["task_id"], "done": True})
        qa = self.post("/api/plan/role/create", {"project_id": self.project, "name": "QA"})["role"]["id"]
        self.post("/api/plan/role/fill", {"id": qa, "person_id": self.grace})
        # "QA → Grace Liu" points at Grace's chip, at 0 d; done steps put no one on it.
        self.assertEqual([(each["kind"], each["name"], each["booked_days"]) for each in self.team()],
                         [("person", "Grace Liu", 0), ("role", "QA", 0)])
        got = self.post("/api/plan/team/remove", {"project_id": self.project, "person_id": self.grace}, 409)
        self.assertEqual(got, {"error": "Grace Liu fills QA here: fill it with someone else or remove it first"})
        self.capacity(person_id=self.ben, capacity=50)
        self.assertEqual(self.member("person", self.ben)["steps"], 0)
        self.post("/api/plan/team/remove", {"project_id": self.project, "person_id": self.ben})
        self.assertEqual([each["kind"] for each in self.team()], ["person", "role"])

    def test_a_trashed_phase_keeps_the_filled_roles_person_on_the_strip(self) -> None:
        self.two_stories()
        qa = next(each["id"] for each in self.team() if each["kind"] == "role")
        self.post("/api/plan/role/fill", {"id": qa, "person_id": self.grace})
        self.post("/api/note/delete", {"id": self.build, "recursive": True})
        self.assertEqual([(each["name"], each["booked_days"]) for each in self.team()], [("Grace Liu", 0), ("QA", 0)])

    def test_a_wait_in_another_phase_leaves_its_start_alone(self) -> None:
        launch = self.post("/api/phase/create", {"project_id": self.project, "title": "Launch",
                                                 "start": "2026-11-23", "end": "2026-12-04"})["note"]["id"]
        self.story("Returns form", {"step": "Build", "days": 5, "assignee_id": self.ben})
        later = self.post("/api/plan/story/create", {"phase_id": launch, "title": "Refund rules", "steps": [
            {"step": "Build", "days": 3, "assignee_id": self.ben}]})["story"]
        self.assertEqual(self.span(later["steps"][0]), ("2026-11-30", "2026-12-02"))
        self.assertEqual(self.tasks()[later["steps"][0]["task_id"]]["queued_from"], "2026-11-23")
        phase = next(each for each in self.plan()["phases"] if each["id"] == launch)
        self.assertEqual(phase["start"], "2026-11-23")
        # Ben at 50% and back: the dates are as before.
        self.capacity(person_id=self.ben, capacity=50)
        self.capacity(person_id=self.ben, capacity=100)
        self.assertEqual(self.span(later["steps"][0]), ("2026-11-30", "2026-12-02"))
        self.assertEqual(self.tasks()[later["steps"][0]["task_id"]]["queued_from"], "2026-11-23")

    def test_filling_a_role_joins_the_persons_queue_and_hands_on_its_capacity(self) -> None:
        us1, us2 = self.two_stories()
        us3 = self.story("Label printing", {"step": "Build", "days": 3, "role_name": "Dev 2"})
        dev2 = us3["steps"][0]["role_id"]
        self.capacity(role_id=dev2, capacity=80)
        self.post("/api/plan/role/fill", {"id": dev2, "person_id": self.ben})
        self.assertEqual(self.rows(), [(self.ben, None, 0, 80)])
        build1, build2, build3 = (self.span(each["steps"][0]) for each in (us1, us2, us3))
        self.assertLess(build2[1], build3[0])
        self.assertLess(build1[1], build2[0])
        ben = self.member("person", self.ben)
        self.assertEqual((ben["capacity"], ben["booked_days"], ben["steps"], ben["roles"]), (80, 12, 3, [dev2]))
        role = self.member("role", dev2)
        self.assertEqual((role["filled_by"], role["steps"], role["booked_days"], role["free_from"]),
                         ({"id": self.ben, "name": "Ben Ortiz"}, 0, 0, ""))

    def test_filling_a_role_keeps_the_persons_own_capacity(self) -> None:
        self.capacity(person_id=self.ben, capacity=40)
        role = self.post("/api/plan/role/create", {"project_id": self.project, "name": "Dev 2"})["role"]["id"]
        self.capacity(role_id=role, capacity=80)
        self.post("/api/plan/role/fill", {"id": role, "person_id": self.ben})
        self.assertEqual(self.rows(), [(self.ben, None, 0, 40)])

    def test_removing_a_role_drops_its_row_and_its_steps_queue_as_yours(self) -> None:
        mine = self.story("Mine", {"step": "Build", "days": 2})
        theirs = self.story("Theirs", {"step": "Build", "days": 2, "role_name": "Tester"})
        role = theirs["steps"][0]["role_id"]
        self.capacity(role_id=role, capacity=50)
        self.assertEqual(self.span(theirs["steps"][0]), ("2026-11-23", "2026-11-26"))
        self.post("/api/plan/role/remove", {"id": role})
        self.assertEqual(self.rows(), [])
        self.assertEqual(self.span(mine["steps"][0]), ("2026-11-23", "2026-11-24"))
        self.assertEqual(self.span(theirs["steps"][0]), ("2026-11-25", "2026-11-26"))
        self.assertEqual(self.team()[0]["steps"], 2)

    def test_a_done_step_holds_no_queue(self) -> None:
        us1, us2 = self.two_stories()
        self.post("/api/task/done", {"id": us1["steps"][0]["task_id"], "done": True})
        self.assertEqual(self.span(us1["steps"][0]), ("2026-11-23", "2026-11-27"))
        self.assertEqual(self.span(us2["steps"][0]), ("2026-11-23", "2026-11-26"))
        self.assertEqual(self.member("person", self.ben)["booked_days"], 4)

    def test_priority_order_decides_who_goes_first(self) -> None:
        us1, us2 = self.two_stories()
        with closing(sqlite3.connect(str(self.running.config.data_dir / "paradigm.db"))) as conn, conn:
            conn.execute("UPDATE plan_stories SET position = 3 - position WHERE id IN (?, ?)", (us1["id"], us2["id"]))
        # Any change works the plan out again: set Ben's capacity to what it is.
        self.capacity(person_id=self.ben, capacity=100)
        self.assertEqual(self.span(us2["steps"][0]), ("2026-11-23", "2026-11-26"))
        self.assertEqual(self.span(us1["steps"][0]), ("2026-11-27", "2026-12-03"))

    def test_a_trashed_phase_leaves_the_queues_until_restored(self) -> None:
        self.two_stories()
        self.post("/api/note/delete", {"id": self.build, "recursive": True})
        # Nothing of Ben's is left in a live phase, so he is off the strip; the role stays, at 0.
        self.assertEqual([(each["name"], each["booked_days"]) for each in self.team()], [("QA", 0)])
        self.post("/api/trash/restore", {"id": self.build})
        self.assertEqual(self.member("person", self.ben)["booked_days"], 9)


if __name__ == "__main__":
    unittest.main()
