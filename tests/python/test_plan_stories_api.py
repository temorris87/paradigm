"""Gantt stories over HTTP (076-gantt-stories): stories and their steps, waits, the project's
step list, and what task lists see of the steps. Sample data only."""
import unittest

from helpers import RunningServer


class StoriesApiBase(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        # No holidays (the US seed list has 26-27 Nov 2026).
        _, settings = self.running.get_json("/api/time/settings")
        for holiday in settings["holidays"]:
            self.post("/api/time/holiday/remove", {"id": holiday["id"]})
        self.project = self.hub("Northwind portal", "project")
        self.build = self.phase("Build", "2026-11-23", "2026-12-04")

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

    def phase(self, title, start, end, project=None):
        return self.post("/api/phase/create", {"project_id": project or self.project, "title": title, "start": start,
                                               "end": end})["note"]["id"]

    def create(self, title, steps, status=200, **fields):
        payload = dict(fields, title=title, steps=steps)
        payload.setdefault("phase_id", self.build)
        body = self.post("/api/plan/story/create", payload, status)
        return body.get("story", body)

    def update(self, story_id, status=200, **fields):
        body = self.post("/api/plan/story/update", dict(fields, id=story_id), status)
        return body.get("story", body)

    def request_form(self, **fields):
        """Acceptance check 2: Build 3 days You, Test 2 days role QA."""
        return self.create("Request form", [{"step": "Build", "days": 3}, {"step": "Test", "days": 2, "role_name": "QA"}],
                           **fields)

    def plan(self):
        return self.running.get_json("/api/plan")[1]

    def story(self, story_id):
        return next(each for each in self.plan()["stories"] if each["id"] == story_id)

    def spans(self, story):
        return [(each["step"], each["start"], each["end"]) for each in story["steps"]]

    def settings(self, status=200, **payload):
        body = self.post("/api/plan/settings", dict(payload, project_id=payload.get("project_id", self.project)), status)
        return body.get("settings", body)


class StoryTest(StoriesApiBase):
    def test_a_storys_steps_follow_each_other(self) -> None:
        story = self.request_form(story_text="As a clerk I want a form", criteria="- It saves")
        self.assertEqual((story["code"], story["title"], story["position"], story["phase_id"], story["project_id"]),
                         ("US1", "Request form", 1, self.build, self.project))
        self.assertEqual((story["story_text"], story["criteria"], story["waits_for"]),
                         ("As a clerk I want a form", "- It saves", []))
        self.assertEqual(self.spans(story), [("Build", "2026-11-23", "2026-11-25"), ("Test", "2026-11-26", "2026-11-27")])
        self.assertEqual((story["start"], story["end"], story["done"]), ("2026-11-23", "2026-11-27", False))
        build, test = story["steps"]
        self.assertEqual((build["days"], build["step_pos"], build["assignee_id"], build["role_id"]), (3, 0, None, None))
        self.assertEqual((test["days"], test["step_pos"], test["role_name"]), (2, 1, "QA"))
        plan = self.plan()
        self.assertEqual(plan["settings"][str(self.project)], ["Build", "Test"])
        rows = {each["id"]: each for each in plan["tasks"]}
        self.assertEqual((rows[test["task_id"]]["story_id"], rows[test["task_id"]]["step"], rows[test["task_id"]]["step_pos"],
                          rows[test["task_id"]]["title"]), (story["id"], "Test", 1, "Request form"))
        self.assertNotIn("after_id", rows[test["task_id"]])

    def test_a_story_waits_for_others_and_a_loop_is_refused(self) -> None:
        first = self.request_form()
        other = self.create("Docs", [{"step": "Build", "days": 4, "role_name": "Dev 2"}])   # not your queue
        second = self.create("Sign-in", [{"step": "Build", "days": 1}], waits_for=[first["id"], other["id"]])
        # After the latest of them: the first story's Test ends Fri 27 Nov.
        self.assertEqual(self.spans(second), [("Build", "2026-11-30", "2026-11-30")])
        self.assertEqual(second["waits_for"], sorted([first["id"], other["id"]]))
        got = self.update(first["id"], 409, waits_for=[second["id"]])
        self.assertEqual(got["error"], "That would make a loop: US1 waits for US3, which waits for US1")
        self.update(first["id"], 409, waits_for=[first["id"]])
        # Waits replaced: second now waits for Docs only, which ends Thu 26 Nov.
        self.assertEqual(self.spans(self.update(second["id"], waits_for=[other["id"]])),
                         [("Build", "2026-11-27", "2026-11-27")])
        self.assertEqual(self.update(second["id"], waits_for=None)["waits_for"], [])

    def test_a_step_at_0_days_has_no_task_and_codes_count_up(self) -> None:
        story = self.create("Hotfix", [{"step": "Build", "days": 0}, {"step": "test", "days": 1}])
        self.assertEqual([(each["step"], each["step_pos"]) for each in story["steps"]], [("Test", 1)])
        self.assertEqual(len(self.plan()["tasks"]), 1)
        self.update(story["id"], code="US7")
        self.assertEqual(self.create("Next", [])["code"], "US8")
        got = self.create("Clash", [], 409, code="us7")
        self.assertEqual(got["error"], "us7 is already used")
        self.update(story["id"], code="US7")                     # its own code is free to it

    def test_editing_a_story(self) -> None:
        story = self.request_form()
        build, test = (each["task_id"] for each in story["steps"])
        sub = self.post("/api/task/create", {"note_id": self.build, "title": "Field list", "parent_id": build})
        self.post("/api/task/update", {"id": build, "notes": "Keep these"})
        ben = self.post("/api/person/create", {"name": "Ben Ortiz"})["note"]["id"]
        later = self.phase("Later", "2026-11-30", "2026-12-11")
        changed = self.update(story["id"], title="Request form v2", phase_id=later,
                              steps=[{"step": "Build", "days": 5, "assignee_id": ben}])
        self.assertEqual((changed["title"], changed["phase_id"]), ("Request form v2", later))
        self.assertEqual([(each["task_id"], each["days"], each["assignee_id"]) for each in changed["steps"]],
                         [(build, 5, ben)])
        self.assertEqual(self.spans(changed), [("Build", "2026-11-30", "2026-12-04")])
        _, listed = self.running.get_json("/api/tasks")
        tasks = {each["id"]: each for each in listed["tasks"]}
        self.assertNotIn(test, tasks)                           # 0 days now: removed
        self.assertEqual((tasks[build]["title"], tasks[build]["note_id"], tasks[build]["notes"]),
                         ("Request form v2", later, "Keep these"))
        self.assertEqual(tasks[sub["id"]]["note_id"], later)     # its subtask came along
        # A new step gets a new task; the existing one is kept.
        again = self.update(story["id"], steps=[{"step": "Build", "days": 5}, {"step": "Test", "days": 1}])
        self.assertEqual(again["steps"][0]["task_id"], build)
        self.assertEqual(again["steps"][0]["assignee_id"], None)  # no Who given: yours again
        self.assertNotIn(again["steps"][1]["task_id"], (build, test))
        other = self.phase("Pilot", "2026-11-23", "2026-11-27", project=self.hub("Acme rollout", "project"))
        self.update(story["id"], 400, phase_id=other)
        self.update(999, 404, title="X")

    def test_a_step_keeps_a_person_trashed_since(self) -> None:
        # Edit Story sends every step's Who as it is, so the step's own person, trashed since,
        # is not refused; a new step given to them is.
        ben = self.post("/api/person/create", {"name": "Ben Ortiz"})["note"]["id"]
        story = self.create("Request form", [{"step": "Build", "days": 3, "assignee_id": ben}])
        self.post("/api/note/delete", {"id": ben, "recursive": True})
        kept = self.update(story["id"], title="Request form v2",
                           steps=[{"step": "Build", "days": 4, "assignee_id": ben}])
        self.assertEqual([(each["days"], each["assignee_id"]) for each in kept["steps"]], [(4, ben)])
        got, _ = self.running.post_json("/api/plan/story/update", {
            "id": story["id"], "steps": [{"step": "Build", "days": 4, "assignee_id": ben},
                                         {"step": "Test", "days": 1, "assignee_id": ben}]})
        self.assertGreaterEqual(got, 400)

    def test_done_comes_from_the_steps_and_a_removed_step_leaves_the_story(self) -> None:
        story = self.request_form()
        build, test = (each["task_id"] for each in story["steps"])
        self.post("/api/task/done", {"id": build, "done": True})
        self.assertFalse(self.story(story["id"])["done"])
        self.post("/api/task/done", {"id": test, "done": True})
        self.assertTrue(self.story(story["id"])["done"])
        self.post("/api/task/remove", {"id": build})
        self.post("/api/task/remove", {"id": test})
        left = self.story(story["id"])
        self.assertEqual((left["steps"], left["done"], left["start"]), ([], False, ""))

    def test_removing_a_story(self) -> None:
        first = self.request_form()
        second = self.create("Sign-in", [{"step": "Build", "days": 1}], waits_for=[first["id"]])
        self.assertEqual(self.post("/api/plan/story/remove", {"id": first["id"]}), {"ok": True})
        self.assertEqual([each["id"] for each in self.plan()["stories"]], [second["id"]])
        self.assertEqual(self.story(second["id"])["waits_for"], [])
        self.assertEqual(self.spans(self.story(second["id"])), [("Build", "2026-11-23", "2026-11-23")])
        _, listed = self.running.get_json("/api/tasks")
        self.assertEqual([each["title"] for each in listed["tasks"]], ["Sign-in"])
        self.post("/api/plan/story/remove", {"id": first["id"]}, 404)

    def test_a_trashed_phase_hides_its_stories_until_restored(self) -> None:
        story = self.request_form()
        self.post("/api/note/delete", {"id": self.build, "recursive": True})
        self.assertEqual(self.plan()["stories"], [])
        self.update(story["id"], 404, title="X")
        self.post("/api/trash/restore", {"id": self.build})
        self.assertEqual(len(self.story(story["id"])["steps"]), 2)

    def test_a_phase_moved_to_another_project_takes_its_stories(self) -> None:
        acme = self.hub("Acme rollout", "project")
        pilot = self.phase("Pilot", "2026-11-30", "2026-12-11", project=acme)
        theirs = self.create("Theirs", [{"step": "Build", "days": 1}], phase_id=pilot)
        self.settings(project_id=acme, steps=["Design", "build"])
        form = self.request_form()
        stay = self.create("Stays", [{"step": "Build", "days": 1, "role_name": "Dev"}],
                           phase_id=self.phase("Pilot B", "2026-11-23", "2026-12-04"))
        self.settings(steps=["Build", "Review", "Test"])
        form = self.update(form["id"], waits_for=[stay["id"]])
        self.assertEqual(self.spans(form)[0], ("Build", "2026-11-24", "2026-11-26"))
        review = self.create("Reviewed", [{"step": "Review", "days": 1}], waits_for=[form["id"]])
        self.post("/api/note/move", {"id": self.build, "parent_id": acme})
        plan = self.plan()
        moved = {each["id"]: each for each in plan["stories"] if each["project_id"] == acme}
        self.assertEqual(sorted(moved), sorted([theirs["id"], form["id"], review["id"]]))
        # US1 is taken in Acme: the newcomer gets the next number, last in Acme's priority.
        self.assertEqual([(moved[form["id"]]["code"], moved[form["id"]]["position"]),
                          (moved[review["id"]]["code"], moved[review["id"]]["position"])], [("US2", 2), ("US3", 3)])
        # The wait across projects goes; the one inside the moved phase stays.
        self.assertEqual((moved[form["id"]]["waits_for"], moved[review["id"]]["waits_for"]), ([], [form["id"]]))
        # Acme's list gains Review and Test, in Acme's own spelling for build.
        self.assertEqual(plan["settings"][str(acme)], ["Design", "build", "Review", "Test"])
        self.assertEqual([(each["step"], each["step_pos"]) for each in moved[form["id"]]["steps"]],
                         [("build", 1), ("Test", 3)])
        # QA is now Acme's role, so Edit Story sending the steps as they are still works.
        test = moved[form["id"]]["steps"][1]
        self.assertEqual(next(each for each in plan["roles"] if each["id"] == test["role_id"])["project_id"], acme)
        # The phase had moved to cover its steps (from the 24th, after the wait), and keeps that start.
        self.assertEqual(self.spans(moved[form["id"]]), [("build", "2026-11-24", "2026-11-26"),
                                                         ("Test", "2026-11-27", "2026-11-30")])
        steps = [{"step": each["step"], "days": each["days"], "role_id": each["role_id"]}
                 for each in moved[form["id"]]["steps"]]
        self.assertEqual(len(self.update(form["id"], steps=steps, title="Request form 2")["steps"]), 2)
        self.update(form["id"], code="US1", status=409)
        # Its old ID is free again in Northwind.
        later = self.phase("Later", "2026-11-23", "2026-12-04")
        self.assertEqual(self.create("New", [], phase_id=later, code="US1")["code"], "US1")

    def test_bad_requests(self) -> None:
        self.create(" ", [], 400)
        for days in (-1, 261, "3", None, 1.5, True):
            self.create("X", [{"step": "Build", "days": days}], 400)
        self.create("X", [{"step": "Review", "days": 1}], 400)
        self.create("X", [{"step": "Build", "days": 1}, {"step": "build", "days": 2}], 400)
        self.create("X", "Build", 400)
        self.create("X", [], 400, phase_id=999)
        self.create("X", [], 400, phase_id=self.project)
        self.create("X", [], 400, phase_id=None)
        self.create("X", [{"step": "Build", "days": 1, "assignee_id": self.project}], 400)
        self.create("X", [{"step": "Build", "days": 1, "role_id": "2"}], 400)
        self.create("X", [], 400, code=" ")
        self.create("X", [], 400, story_text=5)
        other = self.phase("Pilot", "2026-11-23", "2026-11-27", project=self.hub("Acme rollout", "project"))
        theirs = self.create("Theirs", [], phase_id=other)
        self.create("X", [], 400, waits_for=[theirs["id"]])
        self.create("X", [], 400, waits_for=[999])
        self.create("X", [], 400, waits_for=theirs["id"])
        self.assertEqual([each["title"] for each in self.plan()["stories"]], ["Theirs"])


class StoryMoveTest(StoriesApiBase):
    """083-gantt-edit-story: J / K move a story past the next one of its phase."""

    def move(self, story_id, direction, status=200):
        return self.post("/api/plan/story/move", {"id": story_id, "direction": direction}, status)

    def positions(self):
        return {each["code"]: each["position"] for each in self.plan()["stories"]}

    def three(self):
        return [self.create(title, [{"step": "Build", "days": 1}]) for title in ("Start", "Choose", "Print")]

    def test_down_and_up_swap_with_the_next_story(self) -> None:
        one, two, three = self.three()
        got = self.move(one["id"], 1)
        self.assertEqual((got["moved"], got["swapped_with"], got["story"]["id"], got["story"]["position"]),
                         (True, two["id"], one["id"], 2))
        self.assertEqual(self.positions(), {"US1": 2, "US2": 1, "US3": 3})
        got = self.move(three["id"], -1)
        self.assertEqual((got["moved"], got["swapped_with"], got["story"]["position"]), (True, one["id"], 2))
        self.assertEqual(self.positions(), {"US1": 3, "US2": 1, "US3": 2})

    def test_at_the_ends_nothing_changes(self) -> None:
        one, _, three = self.three()
        before = self.plan()
        for story, direction in ((one, -1), (three, 1)):
            got = self.move(story["id"], direction)
            self.assertEqual((got["moved"], got["swapped_with"], got["story"]["id"]), (False, None, story["id"]))
        self.assertEqual(self.plan(), before)

    def test_stories_of_other_phases_are_skipped(self) -> None:
        launch = self.phase("Launch", "2026-11-23", "2026-12-04")
        first = self.create("Start", [{"step": "Build", "days": 1}])
        other = self.create("Ship", [{"step": "Build", "days": 1}], phase_id=launch)
        second = self.create("Choose", [{"step": "Build", "days": 1}])
        self.assertEqual(self.move(first["id"], 1)["swapped_with"], second["id"])
        self.assertEqual(self.positions(), {"US1": 3, "US2": 2, "US3": 1})
        # Last in Build now: it never moves into Launch.
        self.assertFalse(self.move(first["id"], 1)["moved"])
        got = self.move(other["id"], -1)
        self.assertEqual((got["moved"], got["story"]["position"]), (False, 2))

    def test_stories_in_a_trashed_phase_keep_their_order(self) -> None:
        old = self.phase("Old", "2026-11-23", "2026-12-04")
        gone = self.create("Gone", [])
        first = self.create("Start", [{"step": "Build", "days": 1}])
        hidden = self.create("Hidden", [], phase_id=old)
        second = self.create("Choose", [{"step": "Build", "days": 1}])
        # Positions 1 to 4 with a gap at 1 once Gone is removed.
        self.post("/api/plan/story/remove", {"id": gone["id"]})
        self.post("/api/note/delete", {"id": old, "recursive": True})
        self.move(hidden["id"], 1, 404)
        self.assertEqual(self.move(second["id"], -1)["swapped_with"], first["id"])
        self.post("/api/trash/restore", {"id": old})
        self.assertEqual({each["id"]: each["position"] for each in self.plan()["stories"]},
                         {second["id"]: 1, hidden["id"]: 2, first["id"]: 3})

    def test_dates_follow(self) -> None:
        one, two, _ = self.three()
        got = self.move(two["id"], -1)["story"]
        self.assertEqual(self.spans(got), self.spans(self.story(two["id"])))
        self.assertEqual(self.spans(got), [("Build", "2026-11-23", "2026-11-23")])
        # One worker takes one step at a time in priority order (080): US1 now goes second.
        self.assertEqual(self.spans(self.story(one["id"])), [("Build", "2026-11-24", "2026-11-24")])

    def test_bad_requests(self) -> None:
        one, _, _ = self.three()
        before = self.positions()
        for direction in (0, 2, -2, "1", None, True, 1.0):
            got = self.move(one["id"], direction, 400)
            self.assertEqual(got["error"], "direction must be -1 or 1")
        self.post("/api/plan/story/move", {"id": one["id"]}, 400)
        self.assertEqual(self.move(999, 1, 404)["error"], "No such story: 999")
        self.assertEqual(self.positions(), before)

    def test_an_archived_project_is_refused(self) -> None:
        one, _, _ = self.three()
        self.post("/api/note/archive", {"id": self.project, "archived": True})
        got = self.move(one["id"], 1, 400)
        self.assertEqual(got["error"], '"Northwind portal" is archived (restore it first)')
        self.post("/api/note/archive", {"id": self.project, "archived": False})
        self.assertEqual(self.positions(), {"US1": 1, "US2": 2, "US3": 3})


class StepListTest(StoriesApiBase):
    def test_the_step_list_shapes_new_stories(self) -> None:
        story = self.request_form()
        got = self.settings(steps=["Design", "Build", "Review", "Test"])
        self.assertEqual(got, {"project_id": self.project, "steps": ["Design", "Build", "Review", "Test"]})
        self.assertEqual(self.plan()["settings"][str(self.project)], ["Design", "Build", "Review", "Test"])
        # The steps' places follow the list.
        self.assertEqual([(each["step"], each["step_pos"]) for each in self.story(story["id"])["steps"]],
                         [("Build", 1), ("Test", 3)])
        made = self.create("Review it", [{"step": "Design", "days": 1, "role_name": "Dev 2"},
                                         {"step": "Review", "days": 1, "role_name": "Dev 2"}])
        self.assertEqual(self.spans(made), [("Design", "2026-11-23", "2026-11-23"), ("Review", "2026-11-24", "2026-11-24")])
        # Reordered: Test before Build now runs first.
        self.settings(steps=["Design", "Test", "Build", "Review"])
        self.assertEqual(self.spans(self.story(story["id"])), [("Test", "2026-11-23", "2026-11-24"),
                                                               ("Build", "2026-11-25", "2026-11-27")])

    def test_a_used_step_is_not_removed(self) -> None:
        first = self.request_form()
        self.create("Unused", [{"step": "Test", "days": 1}])
        self.create("Also", [{"step": "Build", "days": 2}])
        got = self.settings(409, steps=["Test"])
        self.assertEqual(got["error"], "Used by US1, US3 — move their days to 0 first.")
        self.update(first["id"], steps=[{"step": "Test", "days": 2}])
        self.settings(409, steps=["Test"])
        self.assertEqual(self.plan()["settings"][str(self.project)], ["Build", "Test"])

    def test_a_step_used_in_a_trashed_phase_is_not_removed(self) -> None:
        # The story comes back with its phase, and an edit then would drop that step's task.
        self.settings(steps=["Build", "Review", "Test"])
        self.create("Reviewed", [{"step": "Review", "days": 1}])
        self.post("/api/note/delete", {"id": self.build, "recursive": True})
        got = self.settings(409, steps=["Build", "Test"])
        self.assertEqual(got["error"], "Used by US1 — move their days to 0 first.")

    def test_renaming_a_step_renames_it_on_every_step_task(self) -> None:
        story = self.request_form()
        got = self.settings(rename={"from": "build", "to": "Develop"})
        self.assertEqual(got["steps"], ["Develop", "Test"])
        self.assertEqual([each["step"] for each in self.story(story["id"])["steps"]], ["Develop", "Test"])
        # A rename with the new list, and a change of case only.
        got = self.settings(rename={"from": "Develop", "to": "Code"}, steps=["Design", "Code", "test"])
        self.assertEqual(got["steps"], ["Design", "Code", "test"])
        self.assertEqual([(each["step"], each["step_pos"]) for each in self.story(story["id"])["steps"]],
                         [("Code", 1), ("test", 2)])
        _, listed = self.running.get_json("/api/tasks")
        self.assertEqual(sorted(each["step"] for each in listed["tasks"]), ["Code", "test"])

    def test_bad_step_lists(self) -> None:
        for steps in ([], ["Build", "build"], [" "], ["x" * 41], ["S{}".format(n) for n in range(13)], "Build"):
            self.settings(400, steps=steps)
        self.settings(400)
        self.settings(400, rename={"from": "Review", "to": "QA"})
        self.settings(400, rename={"from": "Build", "to": "test"})
        self.settings(400, rename="Build")
        self.settings(404, project_id=self.build, steps=["Build"])
        self.settings(404, project_id=999, steps=["Build"])


class MineTest(StoriesApiBase):
    def test_task_lists_know_which_steps_are_mine(self) -> None:
        story = self.request_form()
        build, test = (each["task_id"] for each in story["steps"])
        plain = self.post("/api/task/create", {"note_id": self.project, "title": "Kick-off"})
        _, listed = self.running.get_json("/api/tasks")
        tasks = {each["id"]: each for each in listed["tasks"]}
        self.assertEqual((tasks[build]["story_id"], tasks[build]["step"], tasks[build]["mine"]),
                         (story["id"], "Build", True))
        self.assertEqual((tasks[test]["step"], tasks[test]["mine"]), ("Test", False))
        self.assertEqual((tasks[plain["id"]]["story_id"], tasks[plain["id"]]["step"], tasks[plain["id"]]["mine"]),
                         (None, "", True))
        ben = self.post("/api/person/create", {"name": "Ben Ortiz"})["note"]["id"]
        self.post("/api/plan/task/update", {"id": build, "assignee_id": ben})
        _, listed = self.running.get_json("/api/tasks")
        self.assertFalse(next(each for each in listed["tasks"] if each["id"] == build)["mine"])


if __name__ == "__main__":
    unittest.main()
