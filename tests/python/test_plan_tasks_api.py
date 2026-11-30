"""Gantt scheduling over HTTP (061-gantt-schedule, 076-gantt-stories): story steps with a length,
Who, waits, roles, and the dates worked out again whenever something moves them. Sample data only."""
import unittest

from helpers import RunningServer


class PlanTasksApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        # No holidays (the US seed list has 26-27 Nov 2026), as the acceptance checks say.
        _, settings = self.running.get_json("/api/time/settings")
        for holiday in settings["holidays"]:
            self.post("/api/time/holiday/remove", {"id": holiday["id"]})
        self.project = self.hub("Northwind portal", "project")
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

    def add(self, title, days, after=None, **who):
        """A one-step story (Build); after: a step task whose story it waits for. Returns its step."""
        step = dict(who, step="Build", days=days)
        payload = {"phase_id": self.build, "title": title, "steps": [step]}
        if after is not None:
            payload["waits_for"] = [after["story_id"]]
        story = self.post("/api/plan/story/create", payload)["story"]
        return self.task(story["steps"][0]["task_id"])

    def story_of(self, task):
        return next(each for each in self.plan()["stories"] if each["id"] == task["story_id"])

    def plan(self):
        return self.running.get_json("/api/plan")[1]

    def task(self, task_id):
        return next(each for each in self.plan()["tasks"] if each["id"] == task_id)

    def span(self, task_id):
        task = self.task(task_id)
        return task["start"], task["end"]

    def phase(self):
        return next(each for each in self.plan()["phases"] if each["id"] == self.build)

    def the_four(self):
        api = self.add("API contract", 3, assignee_id=self.ben)
        form = self.add("Request form UI", 8, role_name="Dev 1")
        sign_in = self.add("Sign-in page", 4, after=api)
        self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-12-04"})
        load = self.add("Load test", 5, after=form)
        return api, form, sign_in, load

    def finalize(self):
        return self.post("/api/plan/scope", {"project_id": self.project, "final": True})

    def test_the_acceptance_walk(self) -> None:
        self.finalize()
        api, form, sign_in, load = self.the_four()
        self.assertEqual((api["start"], api["end"], api["assignee_title"], api["role_id"]),
                         ("2026-11-23", "2026-11-25", "Ben Ortiz", None))
        self.assertEqual(self.span(form["id"]), ("2026-11-23", "2026-12-02"))
        self.assertEqual((form["role_name"], form["role_filled"], form["assignee_id"]), ("Dev 1", False, None))
        self.assertEqual(self.span(sign_in["id"]), ("2026-11-26", "2026-12-01"))
        self.assertEqual(self.span(load["id"]), ("2026-12-03", "2026-12-10"))    # skips your Fri 4 Dec
        self.assertEqual(self.story_of(load)["waits_for"], [form["story_id"]])
        # Build stretches to its tasks; the baseline stays, the move is logged.
        phase = self.phase()
        self.assertEqual((phase["start"], phase["end"], phase["baseline_start"], phase["baseline_end"]),
                         ("2026-11-23", "2026-12-10", "2026-11-23", "2026-12-04"))
        reasons = [each["reason"] for each in self.plan()["changes"] if each["note_id"] == self.build]
        self.assertIn("Worked out from its tasks", reasons)
        # Due follows the end.
        _, tasks = self.running.get_json("/api/tasks")
        self.assertEqual(next(each["due"] for each in tasks["tasks"] if each["id"] == load["id"]), "2026-12-10")
        roles = self.plan()["roles"]
        self.assertEqual([(each["name"], each["person_id"], each["tasks"]) for each in roles], [("Dev 1", None, 1)])

    def test_a_loop_is_refused(self) -> None:
        api, _, sign_in, load = self.the_four()
        self.post("/api/plan/story/update", {"id": sign_in["story_id"], "waits_for": [api["story_id"], load["story_id"]]})
        got = self.post("/api/plan/story/update", {"id": load["story_id"], "waits_for": [sign_in["story_id"]]}, 409)
        self.assertEqual(got["error"], "That would make a loop: US4 waits for US3, which waits for US4")
        self.post("/api/plan/story/update", {"id": load["story_id"], "waits_for": [load["story_id"]]}, 409)

    def test_filling_a_role_moves_its_tasks_to_the_person(self) -> None:
        _, form, _, _ = self.the_four()
        role_id = form["role_id"]
        got = self.post("/api/plan/role/fill", {"id": role_id, "person_id": self.grace})
        self.assertEqual(got["moved"], 1)
        self.assertEqual((got["role"]["person_id"], got["role"]["person_title"], got["role"]["tasks"]),
                         (self.grace, "Grace Liu", 0))
        task = self.task(form["id"])
        self.assertEqual((task["assignee_id"], task["assignee_title"], task["role_id"]), (self.grace, "Grace Liu", None))
        self.post("/api/plan/role/fill", {"id": 999, "person_id": self.grace}, 404)
        self.post("/api/plan/role/fill", {"id": role_id, "person_id": self.project}, 404)

    def test_filling_a_role_moves_its_tasks_into_the_persons_queue(self) -> None:
        own = self.add("Grace's own", 3, assignee_id=self.grace)
        form = self.add("Request form UI", 2, role_name="Dev 1")
        self.assertEqual((self.task(form["id"])["worker"], self.span(form["id"])),
                         ("role:{}".format(form["role_id"]), ("2026-11-23", "2026-11-24")))
        self.post("/api/plan/role/fill", {"id": form["role_id"], "person_id": self.grace})
        task = self.task(form["id"])
        self.assertEqual((task["worker"], task["start"], task["end"], task["queued_from"]),
                         ("person:{}".format(self.grace), "2026-11-26", "2026-11-27", "2026-11-23"))
        self.assertEqual(self.span(own["id"]), ("2026-11-23", "2026-11-25"))

    def test_removing_a_role_puts_its_tasks_in_your_queue(self) -> None:
        mine = self.add("Mine", 2)
        form = self.add("Request form UI", 2, role_name="Dev 1")
        self.post("/api/plan/role/remove", {"id": form["role_id"]})
        task = self.task(form["id"])
        self.assertEqual((task["worker"], task["start"], task["queued_from"]), ("you", "2026-11-25", "2026-11-23"))
        self.assertEqual(self.span(mine["id"]), ("2026-11-23", "2026-11-24"))

    def test_removing_a_task_frees_its_followers(self) -> None:
        api, _, sign_in, _ = self.the_four()
        self.post("/api/task/remove", {"id": api["id"]})
        self.assertEqual(self.task(sign_in["id"])["start"], "2026-11-23")
        # The story stays, with no steps.
        self.assertEqual(self.story_of(api)["steps"], [])

    def test_a_part_day_off_moves_nothing_and_holidays_move_everyone(self) -> None:
        _, _, sign_in, _ = self.the_four()
        self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-11-23", "hours": 4})
        self.assertEqual(self.span(sign_in["id"]), ("2026-11-26", "2026-12-01"))
        settings = self.post("/api/time/holiday/add", {"name": "Founders day", "rule": "2026-11-26"})
        self.assertEqual(self.span(sign_in["id"]), ("2026-11-27", "2026-12-02"))
        self.post("/api/time/holiday/remove", {"id": settings["holidays"][-1]["id"]})
        self.assertEqual(self.span(sign_in["id"]), ("2026-11-26", "2026-12-01"))

    def test_moving_a_phase_by_hand_moves_its_tasks(self) -> None:
        api = self.add("API contract", 3)
        # The phase shrank to its task (23-25 Nov), so a move sends both ends.
        self.post("/api/plan/dates", {"id": self.build, "start": "2026-11-30", "end": "2026-12-04",
                                      "reason": "late start"})
        self.assertEqual(self.span(api["id"]), ("2026-11-30", "2026-12-02"))
        self.assertEqual((self.phase()["start"], self.phase()["end"]), ("2026-11-30", "2026-12-02"))

    def test_done_tasks_keep_their_dates(self) -> None:
        api = self.add("API contract", 3)
        sign_in = self.add("Sign-in page", 2, after=api)
        self.post("/api/task/done", {"id": api["id"], "done": True})
        self.post("/api/plan/task/update", {"id": api["id"], "plan_days": 10})
        self.assertEqual(self.span(api["id"]), ("2026-11-23", "2026-11-25"))
        self.assertTrue(self.task(api["id"])["done"])
        self.assertEqual(self.span(sign_in["id"]), ("2026-11-26", "2026-11-27"))

    def test_who_is_a_person_or_a_role(self) -> None:
        task = self.add("API contract", 3, assignee_id=self.ben)
        role = self.post("/api/plan/role/create", {"project_id": self.project, "name": "QA"})["role"]
        changed = self.post("/api/plan/task/update", {"id": task["id"], "role_id": role["id"]})["task"]
        self.assertEqual((changed["assignee_id"], changed["role_id"], changed["role_name"]), (None, role["id"], "QA"))
        # role_name reuses a role of that name, and wins over role_id.
        changed = self.post("/api/plan/task/update", {"id": task["id"], "role_id": None, "role_name": "qa"})["task"]
        self.assertEqual(changed["role_id"], role["id"])
        changed = self.post("/api/plan/task/update", {"id": task["id"], "assignee_id": self.ben})["task"]
        self.assertEqual((changed["assignee_id"], changed["role_id"]), (self.ben, None))
        changed = self.post("/api/plan/task/update", {"id": task["id"], "assignee_id": None})["task"]
        self.assertEqual((changed["assignee_id"], changed["role_id"]), (None, None))
        self.post("/api/plan/task/update", {"id": task["id"], "assignee_id": self.ben, "role_id": role["id"]}, 400)
        # Setting Who never delegates.
        _, tasks = self.running.get_json("/api/tasks")
        self.assertIsNone(next(each["delegate_id"] for each in tasks["tasks"] if each["id"] == task["id"]))

    def test_roles(self) -> None:
        role = self.post("/api/plan/role/create", {"project_id": self.project, "name": "Dev 1"})["role"]
        self.assertEqual((role["name"], role["person_id"], role["tasks"]), ("Dev 1", None, 0))
        self.post("/api/plan/role/create", {"project_id": self.project, "name": "dev 1"}, 409)
        self.post("/api/plan/role/create", {"project_id": self.project, "name": " "}, 400)
        self.post("/api/plan/role/create", {"project_id": self.build, "name": "QA"}, 400)
        self.post("/api/plan/role/create", {"project_id": 999, "name": "QA"}, 404)
        other = self.post("/api/plan/role/create", {"project_id": self.project, "name": "Dev 2"})["role"]
        self.assertEqual(self.post("/api/plan/role/update", {"id": role["id"], "name": "Dev A"})["role"]["name"], "Dev A")
        self.post("/api/plan/role/update", {"id": other["id"], "name": "Dev A"}, 409)
        self.post("/api/plan/role/update", {"id": 999, "name": "Dev C"}, 404)
        task = self.add("Form", 2, role_id=role["id"])
        self.assertEqual(self.post("/api/plan/role/remove", {"id": role["id"]}), {"ok": True})
        self.assertEqual(self.task(task["id"])["role_id"], None)
        self.assertEqual([each["name"] for each in self.plan()["roles"]], ["Dev 2"])
        self.post("/api/plan/role/remove", {"id": role["id"]}, 404)

    def test_bad_fields(self) -> None:
        task = self.add("API contract", 3)
        self.post("/api/plan/task/update", {"id": 999, "plan_days": 2}, 404)
        for days in (0, 261, "3", None, 1.5):
            self.post("/api/plan/task/update", {"id": task["id"], "plan_days": days}, 400)
        # A step's title and what it follows are its story's.
        self.post("/api/plan/task/update", {"id": task["id"], "title": "API"}, 400)
        self.post("/api/plan/task/update", {"id": task["id"], "after_id": None}, 400)
        self.post("/api/plan/task/update", {"id": task["id"], "assignee_id": self.project}, 400)
        other = self.hub("Acme rollout", "project")
        role = self.post("/api/plan/role/create", {"project_id": other, "name": "Dev 1"})["role"]
        self.post("/api/plan/task/update", {"id": task["id"], "role_id": role["id"]}, 400)
        # Only a story's step is on the Gantt.
        plain = self.post("/api/task/create", {"note_id": self.project, "title": "Kick-off"})
        self.post("/api/plan/task/update", {"id": plain["id"], "plan_days": 2}, 400)
        top = self.post("/api/task/create", {"note_id": self.build, "title": "Docs"})
        sub = self.post("/api/task/create", {"note_id": self.build, "title": "Index", "parent_id": top["id"]})
        self.post("/api/plan/task/update", {"id": sub["id"], "plan_days": 2}, 400)
        self.post("/api/plan/task/update", {"id": top["id"], "plan_days": 2}, 400)

    def test_the_old_routes_are_gone_and_tasks_without_a_length_never_show(self) -> None:
        api = self.add("API contract", 3)
        self.post("/api/task/create", {"note_id": self.build, "title": "Not scheduled"})
        self.post("/api/plan/task/create", {"phase_id": self.build, "title": "X", "plan_days": 2}, 404)
        self.post("/api/plan/task/unplan", {"id": api["id"]}, 404)
        self.assertEqual([each["id"] for each in self.plan()["tasks"]], [api["id"]])
        _, tasks = self.running.get_json("/api/tasks")
        self.assertEqual(len(tasks["tasks"]), 2)

    def test_trashing_the_phase_takes_its_tasks_off_the_chart_until_restored(self) -> None:
        api = self.add("API contract", 3)
        self.post("/api/note/delete", {"id": self.build, "recursive": True})
        self.assertEqual(self.plan()["tasks"], [])
        self.post("/api/trash/restore", {"id": self.build})
        self.assertEqual(self.span(api["id"]), ("2026-11-23", "2026-11-25"))


class TemplateScheduleApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        _, settings = self.running.get_json("/api/time/settings")
        for holiday in settings["holidays"]:
            self.post("/api/time/holiday/remove", {"id": holiday["id"]})

    def tearDown(self) -> None:
        self.running.close()

    def post(self, path, payload, status=200):
        got, body = self.running.post_json(path, payload)
        self.assertEqual(got, status, body)
        return body

    def test_a_template_brings_lengths_roles_and_afters(self) -> None:
        template = self.post("/api/plan_template/create", {"title": "Hotfix"})
        template = self.post("/api/plan_template/item", {"template_id": template["id"], "kind": "phase",
                                                         "title": "Fix it", "start": 0, "end": 4})
        item = template["items"][0]["id"]
        template = self.post("/api/plan_template/task", {"item_id": item, "title": "Fix", "plan_days": 2,
                                                         "role_name": "Dev 1"})
        fix = template["items"][0]["tasks"][0]
        self.assertEqual((fix["plan_days"], fix["role_name"], fix["after_task_id"]), (2, "Dev 1", None))
        template = self.post("/api/plan_template/task", {"item_id": item, "title": "Verify", "plan_days": 1,
                                                         "after_task_id": fix["id"]})
        verify = template["items"][0]["tasks"][1]
        self.assertEqual((verify["role_name"], verify["after_task_id"]), ("", fix["id"]))
        got = self.post("/api/plan_template/task/update", {"id": fix["id"], "after_task_id": verify["id"]}, 409)
        self.assertEqual(got["error"], "That would make a loop")
        self.post("/api/plan_template/task/update", {"id": fix["id"], "plan_days": 0}, 400)
        self.post("/api/plan_template/task", {"item_id": item, "title": "Notes", "role_name": "QA"}, 400)
        changed = self.post("/api/plan_template/task/update", {"id": verify["id"], "title": "Verify it"})["task"]
        self.assertEqual((changed["title"], changed["plan_days"], changed["after_task_id"]), ("Verify it", 1, fix["id"]))
        _, listed = self.running.get_json("/api/plan_templates")
        self.assertEqual(listed["templates"][0]["items"][0]["tasks"][1]["after_task_id"], fix["id"])

        note = self.post("/api/note/create", {"parent_id": None, "title": "Northwind portal"})
        self.post("/api/note/kind", {"id": note["id"], "kind": "project"})
        own = self.post("/api/plan/role/create", {"project_id": note["id"], "name": "Dev 1"})["role"]
        self.post("/api/plan_template/apply", {"id": template["id"], "project_id": note["id"], "start": "2026-11-23"})
        _, plan = self.running.get_json("/api/plan")
        tasks = {each["title"]: each for each in plan["tasks"]}
        self.assertEqual((tasks["Fix"]["start"], tasks["Fix"]["end"], tasks["Fix"]["role_id"]),
                         ("2026-11-23", "2026-11-24", own["id"]))
        self.assertEqual(tasks["Verify it"]["start"], "2026-11-25")
        # One-step stories: the project's first step; the follower waits for the leader's story.
        stories = {each["title"]: each for each in plan["stories"]}
        self.assertEqual([(each["code"], each["title"]) for each in plan["stories"]], [("US1", "Fix"), ("US2", "Verify it")])
        self.assertEqual(stories["Verify it"]["waits_for"], [stories["Fix"]["id"]])
        self.assertEqual((tasks["Fix"]["step"], tasks["Fix"]["story_id"]), ("Build", stories["Fix"]["id"]))
        self.assertEqual([each["name"] for each in plan["roles"]], ["Dev 1"])
        # The phase follows its tasks.
        self.assertEqual((plan["phases"][0]["start"], plan["phases"][0]["end"]), ("2026-11-23", "2026-11-25"))

        # Saved back: a role's name, a person's task as You, the After kept.
        person = self.post("/api/person/create", {"name": "Ben Ortiz"})["note"]["id"]
        self.post("/api/plan/task/update", {"id": tasks["Verify it"]["id"], "assignee_id": person})
        saved = self.post("/api/plan_template/save", {"project_id": note["id"], "title": "Hotfix again"})
        fix_saved, verify_saved = saved["items"][0]["tasks"]
        self.assertEqual((fix_saved["plan_days"], fix_saved["role_name"]), (2, "Dev 1"))
        self.assertEqual((verify_saved["role_name"], verify_saved["after_task_id"]), ("", fix_saved["id"]))

        # Removing the leading task frees its follower.
        self.post("/api/plan_template/task/remove", {"id": fix["id"]})
        _, listed = self.running.get_json("/api/plan_templates")
        hotfix = next(each for each in listed["templates"] if each["id"] == template["id"])
        self.assertIsNone(hotfix["items"][0]["tasks"][0]["after_task_id"])
        self.post("/api/plan_template/remove", {"id": template["id"]})


if __name__ == "__main__":
    unittest.main()
