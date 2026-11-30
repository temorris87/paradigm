"""The plan, template and file endpoints over HTTP."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from helpers import RunningServer


class PlansApiTest(unittest.TestCase):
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

    def test_plan_and_templates(self) -> None:
        area = self.hub("Ops", "area")
        project = self.hub("Pilot", "project")
        self.post("/api/note/area", {"id": project, "area_id": area})
        phase = self.post("/api/phase/create", {"project_id": project, "title": "Design", "start": "2026-11-02",
                                                "end": "2026-11-13"})["note"]
        self.assertEqual(phase["kind"], "phase")
        milestone = self.post("/api/milestone/create", {"owner_id": phase["id"], "title": "Sign-off",
                                                        "day": "2026-11-13"})["note"]
        changes = self.post("/api/plan/dates", {"id": phase["id"], "end": "2026-11-20", "reason": "late"})["changes"]
        self.assertEqual(changes[0]["reason"], "late")
        self.post("/api/plan/dates", {"id": phase["id"], "start": "2026-12-01"}, 400)  # after its end
        self.post("/api/milestone/done", {"id": milestone["id"], "done": True})
        _, plan = self.running.get_json("/api/plan")
        self.assertEqual((len(plan["phases"]), len(plan["milestones"]), len(plan["changes"])), (1, 1, 1))
        template = self.post("/api/plan_template/save", {"project_id": project, "title": "Standard"})
        self.assertEqual(len(template["items"]), 2)
        made = self.post("/api/plan_template/apply", {"id": template["id"], "project_id": project, "start": "2027-01-04"})
        self.assertEqual(made["phases"], 1)
        _, templates = self.running.get_json("/api/plan_templates")
        self.assertEqual(templates["templates"][0]["title"], "Standard")
        self.post("/api/plan_template/remove", {"id": template["id"]})
        note = self.post("/api/template/create", {"title": "Site visit", "body": "- [ ] Photos"})["note"]
        self.assertEqual(note["kind"], "template")

    def test_bug_2_the_plan_lists_the_holidays_its_working_days_skip(self) -> None:
        # The Gantt's slips and Edit dates' live text count working days: the front end needs
        # the timesheet's holidays over the plan's days.
        project = self.hub("Pilot", "project")
        self.post("/api/phase/create", {"project_id": project, "title": "Build", "start": "2026-11-16",
                                        "end": "2026-12-04"})
        _, plan = self.running.get_json("/api/plan")
        self.assertIn("2026-11-26", plan["holidays"])          # Thanksgiving, in the seeded list
        self.assertIn("2026-12-25", plan["holidays"])          # past the plan's end, for a move there
        self.assertEqual(plan["holidays"], sorted(plan["holidays"]))

    def test_the_pared_down_plan_085(self) -> None:
        project = self.hub("Pilot", "project")
        phase = self.post("/api/phase/create", {"project_id": project, "title": "Build", "start": "2026-11-16",
                                                "end": "2026-12-04"})["note"]
        # A move on a project never finalized is logged.
        changes = self.post("/api/plan/dates", {"id": phase["id"], "end": "2026-12-07"})["changes"]
        self.assertEqual([(c["field"], c["old"], c["new"]) for c in changes], [("end", "2026-12-04", "2026-12-07")])
        _, plan = self.running.get_json("/api/plan")
        self.assertEqual(set(plan), {"phases", "milestones", "changes", "applied", "holidays"})
        self.post("/api/task/create", {"note_id": phase["id"], "title": "Write the API"})
        _, tasks = self.running.get_json("/api/tasks")
        self.assertFalse({"story_id", "step", "mine"} & set(tasks["tasks"][0]))
        for path in ("/api/plan/scope", "/api/plan/story/create", "/api/plan/story/update", "/api/plan/story/remove",
                     "/api/plan/story/move", "/api/plan/story/paste", "/api/plan/settings", "/api/plan/task/update",
                     "/api/plan/role/create", "/api/plan/role/update", "/api/plan/role/fill", "/api/plan/role/remove",
                     "/api/plan/team", "/api/plan/team/remove"):
            self.post(path, {"project_id": project}, 404)
        got, _ = self.running.get_json("/api/plan/scope-creep?project_id={}".format(project))
        self.assertEqual(got, 404)

    def test_a_template_task_is_a_plain_task(self) -> None:
        template = self.post("/api/plan_template/create", {"title": "Launch"})
        template = self.post("/api/plan_template/item", {"template_id": template["id"], "kind": "phase",
                                                         "title": "Build", "start": 0, "end": 4})
        item = template["items"][0]["id"]
        # The old scheduling fields are ignored if sent.
        template = self.post("/api/plan_template/task", {"item_id": item, "title": "Draft", "plan_days": 3,
                                                         "role_name": "Dev 1", "after_task_id": None})
        task = template["items"][0]["tasks"][0]
        self.assertEqual(set(task), {"id", "parent_id", "title"})
        updated = self.post("/api/plan_template/task/update", {"id": task["id"], "title": "Draft it", "plan_days": 2,
                                                                "role_name": "QA"})["task"]
        self.assertEqual(updated, {"id": task["id"], "parent_id": None, "title": "Draft it"})
        project = self.hub("Pilot", "project")
        made = self.post("/api/plan_template/apply", {"id": template["id"], "project_id": project, "start": "2027-01-04"})
        self.assertEqual((made["phases"], made["tasks"]), (1, 1))

    def test_phase_done_and_its_plan_fields(self) -> None:
        project = self.hub("Pilot", "project")
        phase = self.post("/api/phase/create", {"project_id": project, "title": "Build", "start": "2026-11-16",
                                                "end": "2026-12-04"})["note"]
        self.post("/api/task/create", {"note_id": phase["id"], "title": "Write the API"})
        _, plan = self.running.get_json("/api/plan")
        entry = plan["phases"][0]
        self.assertEqual((entry["done_day"], entry["tasks_done"], entry["tasks_total"]), ("", 0, 1))
        done = self.post("/api/phase/done", {"id": phase["id"], "done": True})
        self.assertTrue(done["ok"])
        self.assertRegex(done["done_day"], r"^\d{4}-\d{2}-\d{2}$")
        _, plan = self.running.get_json("/api/plan")
        self.assertEqual(plan["phases"][0]["done_day"], done["done_day"])
        self.assertEqual(self.post("/api/phase/done", {"id": phase["id"], "done": False}),
                         {"ok": True, "done_day": ""})
        self.post("/api/phase/done", {"id": project, "done": True}, 404)
        self.post("/api/phase/done", {"id": 9999, "done": True}, 404)
        self.post("/api/phase/done", {"id": phase["id"], "done": "yes"}, 400)
        self.post("/api/phase/done", {"done": True}, 400)

    def test_meetings_and_records_made_under_a_phase(self) -> None:
        project = self.hub("Pilot", "project")
        phase = self.post("/api/phase/create", {"project_id": project, "title": "Build", "start": "2026-11-16",
                                                "end": "2026-12-04"})["note"]
        made = self.post("/api/meeting/create", {"hub_id": project, "name": "Build sync", "day": "2026-11-24",
                                                 "phase_id": phase["id"]})
        self.assertEqual((made["note"]["parent_id"], made["note"]["kind"]), (phase["id"], "meeting"))
        for kind in ("decision", "question"):
            made = self.post("/api/record/create", {"parent_id": phase["id"], "kind": kind, "title": "On " + kind,
                                                    "day": "2026-11-24", "phase_id": phase["id"]})
            self.assertEqual((made["note"]["parent_id"], made["note"]["kind"]), (phase["id"], kind))
        other = self.hub("Rollout", "project")
        self.post("/api/meeting/create", {"hub_id": other, "name": "Sync", "day": "2026-11-24",
                                          "phase_id": phase["id"]}, 400)       # not a phase of that hub
        self.post("/api/record/create", {"parent_id": other, "kind": "decision", "title": "Nope",
                                         "day": "2026-11-24", "phase_id": phase["id"]}, 400)
        self.post("/api/meeting/create", {"hub_id": project, "name": "Sync", "day": "2026-11-24",
                                          "phase_id": "Build"}, 400)
        meeting = self.post("/api/meeting/create", {"hub_id": project, "name": "Kickoff", "day": "2026-11-16"})["note"]
        moved = self.post("/api/note/move", {"id": meeting["id"], "parent_id": phase["id"]})
        self.assertEqual(moved["parent_id"], phase["id"])

    def test_an_archived_projects_phase_is_not_marked_done(self) -> None:
        project = self.hub("Pilot", "project")
        phase = self.post("/api/phase/create", {"project_id": project, "title": "Build", "start": "2026-11-16",
                                                "end": "2026-12-04"})["note"]
        self.post("/api/note/archive", {"id": project, "archived": True})
        self.post("/api/phase/done", {"id": phase["id"], "done": True}, 400)
        _, plan = self.running.get_json("/api/plan")
        self.assertEqual(plan["phases"][0]["done_day"], "")

    def test_files(self) -> None:
        project = self.hub("Pilot", "project")
        with tempfile.TemporaryDirectory() as folder:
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
