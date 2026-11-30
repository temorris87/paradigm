"""Pasting stories over HTTP (082-gantt-paste): a first paste, a second matched by ID, the dry
run keeping nothing, remove_missing, the priority merge, waits, problems and the end shift.
Sample data only."""
import sqlite3
import unittest

from helpers import RunningServer

PATH = "/api/plan/story/paste"

FIRST = """## US1 · Start a return
As a buyer, I want to start a return.
Criteria:
- It opens from an order
Build: 5 d · Ben Ortiz
Test: 2 d · QA

## US2 · Choose items and reason
Build: 4 d · Ben Ortiz
Test: 2 d · QA
Waits for: US1

## US3 · Print a shipping label
Build: three d
Test: 1 d · QA
"""

SECOND = """## US1 · Start a return
As a buyer, I want to start a return.
Criteria:
- It opens from an order
Build: 5 d · Ben Ortiz
Test: 2 d · QA

## US2 · Choose items and reason
Build: 6 d · Ben Ortiz
Test: 2 d · QA
Waits for: US1

## US4 · Partial refunds
Build: 3 d · Dev 3
Test: 1 d · QA
Waits for: US2
"""


class PasteApiBase(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()
        _, settings = self.running.get_json("/api/time/settings")
        for holiday in settings["holidays"]:
            self.post("/api/time/holiday/remove", {"id": holiday["id"]})
        self.project = self.hub("Acme returns", "project")
        self.build = self.post("/api/phase/create", {"project_id": self.project, "title": "Build",
                                                     "start": "2026-11-30", "end": "2026-12-11"})["note"]["id"]
        self.ben = self.post("/api/person/create", {"name": "Ben Ortiz"})["note"]["id"]
        self.post("/api/plan/role/create", {"project_id": self.project, "name": "QA"})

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

    def paste(self, text, status=200, **fields):
        payload = dict(fields, project_id=fields.get("project_id", self.project), text=text)
        payload.setdefault("phase_id", self.build)
        return self.post(PATH, payload, status)

    def plan(self):
        return self.running.get_json("/api/plan")[1]

    def stories(self):
        return [each for each in self.plan()["stories"] if each["project_id"] == self.project]

    def by_code(self):
        return {each["code"]: each for each in self.stories()}

    def roles(self):
        return [each["name"] for each in self.plan()["roles"] if each["project_id"] == self.project]

    def spans(self, story):
        return [(each["step"], each["days"], each["start"], each["end"]) for each in story["steps"]]


class FirstPasteTest(PasteApiBase):
    def test_a_first_paste_adds_the_stories(self) -> None:
        dry = self.paste(FIRST, dry_run=True)
        self.assertEqual((dry["applied"], dry["stories"], dry["steps"]), (False, 3, 5))
        self.assertEqual(dry["problems"], [{"line": 14, "code": "US3", "message":
                                            'US3 · Build: "three d": days must be a whole number from 0 to 260'}])
        self.assertEqual([each["summary"] for each in dry["new"]],
                         ["Build 5 d · Ben Ortiz → Test 2 d · QA", "Build 4 d · Ben Ortiz → Test 2 d · QA",
                          "Test 1 d · QA"])
        self.assertEqual((dry["changed"], dry["missing"], dry["unchanged"], dry["removed"]), ([], [], 0, 0))
        self.assertEqual((dry["plan_end_before"], dry["plan_end"]), ("", "2026-12-16"))
        self.assertEqual(dry["end_shift"], 0)
        self.assertEqual(self.stories(), [])

        done = self.paste(FIRST)
        self.assertEqual((done["applied"], done["stories"]), (True, 3))
        stories = self.stories()
        self.assertEqual([(each["code"], each["position"], each["phase_id"]) for each in stories],
                         [("US1", 1, self.build), ("US2", 2, self.build), ("US3", 3, self.build)])
        first, second, third = stories
        self.assertEqual((first["story_text"], first["criteria"]),
                         ("As a buyer, I want to start a return.", "- It opens from an order"))
        self.assertEqual(self.spans(first), [("Build", 5, "2026-11-30", "2026-12-04"), ("Test", 2, "2026-12-07", "2026-12-08")])
        self.assertEqual(first["steps"][0]["assignee_id"], self.ben)
        self.assertEqual(first["steps"][1]["role_name"], "QA")
        self.assertEqual(second["waits_for"], [first["id"]])
        self.assertEqual(self.spans(second)[0], ("Build", 4, "2026-12-09", "2026-12-14"))
        self.assertEqual(self.spans(third), [("Test", 1, "2026-11-30", "2026-11-30")])

    def test_windows_line_endings_paste_the_same(self) -> None:
        unix = self.paste(FIRST, dry_run=True)
        self.assertEqual(self.paste(FIRST.replace("\n", "\r\n"), dry_run=True), unix)

    def test_a_dry_run_keeps_nothing_and_a_new_role_comes_on_apply(self) -> None:
        text = "## US1 · Refunds\nBuild: 3 d · Dev 3\nTest: 1 d · dev 3"
        dry = self.paste(text, dry_run=True)
        self.assertEqual(dry["new"][0]["summary"], "Build 3 d · Dev 3 (new role) → Test 1 d · Dev 3 (new role)")
        self.assertEqual(self.roles(), ["QA"])
        self.assertEqual(self.stories(), [])
        self.paste(text)
        self.assertEqual(self.roles(), ["QA", "Dev 3"])
        steps = self.stories()[0]["steps"]
        self.assertEqual({each["role_id"] for each in steps}, {steps[0]["role_id"]})

    def test_nothing_to_add(self) -> None:
        nothing = "Nothing to add: paste at least one story, starting with ## US1 · Title"
        for text in ("", "   \n", "Just some words", "## US1"):
            self.assertEqual(self.paste(text, 400)["error"], nothing)
            # A dry run answers 200, so the dialog's typing never logs a failed load.
            got = self.paste(text, dry_run=True)
            self.assertEqual((got["error"], got["applied"], got["stories"], got["new"]), (nothing, False, 0, []))
        self.assertEqual(self.paste("", 400)["problems"], [])
        self.assertEqual(self.paste("", dry_run=True)["problems"], [])
        problem = [{"line": 1, "code": "US1", "message": "Line 1: a story starts with ## US1 · Title"}]
        self.assertEqual(self.paste("## US1", 400)["problems"], problem)
        self.assertEqual(self.paste("## US1", dry_run=True)["problems"], problem)

    def test_bad_requests(self) -> None:
        self.assertEqual(self.paste(None, 400)["error"], "text must be text")
        self.assertEqual(self.paste("x" * 200001, 400)["error"], "A paste is at most 200000 characters")
        many = "\n".join("## US{} · S".format(n) for n in range(201))
        self.assertEqual(self.paste(many, 400)["error"], "At most 200 stories in one paste")
        self.assertEqual(self.paste(FIRST, 400, phase_id="x")["error"], "phase_id must be a phase's id")
        self.assertEqual(self.paste(FIRST, 400, phase_id=99999)["error"], "No such phase: 99999")
        other = self.hub("Northwind portal", "project")
        self.assertEqual(self.paste(FIRST, 400, project_id=other)["error"], "That phase is in another project")
        inbox = self.post("/api/note/create", {"parent_id": None, "title": "Inbox"})["id"]
        self.assertEqual(self.paste(FIRST, 404, project_id=inbox)["error"], '"Inbox" is not a project')
        self.post("/api/note/archive", {"id": self.project, "archived": True})
        self.assertEqual(self.paste(FIRST, 400)["error"], '"Acme returns" is archived (restore it first)')
        self.assertEqual(self.paste(FIRST, 400, dry_run="yes")["error"], "dry_run must be true or false")

    def test_two_people_with_one_name(self) -> None:
        # The notes' unique titles keep this from happening; the paste copes if it ever does.
        other = self.post("/api/person/create", {"name": "Ben Ortiz Two"})["note"]["id"]
        with sqlite3.connect(str(self.running.config.data_dir / "paradigm.db")) as conn:
            conn.execute("UPDATE notes SET title = 'Ben Ortiz', title_shared = 1 WHERE id = ?", (other,))
        conn.close()
        got = self.paste("## US1 · A\nBuild: 2 d · ben ortiz")
        self.assertEqual([each["message"] for each in got["problems"]], ["US1 · Build: two people are called Ben Ortiz"])
        step = self.stories()[0]["steps"][0]
        self.assertEqual((step["assignee_id"], step["role_id"]), (None, None))


class WaitsTest(PasteApiBase):
    def test_a_loop_is_dropped(self) -> None:
        got = self.paste("## US1 · A\nBuild: 1 d\nWaits for: US2\n## US2 · B\nBuild: 1 d\nWaits for: US1")
        self.assertEqual(got["problems"], [{"line": 6, "code": "US2", "message":
                                            "US2 · Waits for US1: That would make a loop: US2 waits for US1, "
                                            "which waits for US2"}])
        first, second = self.stories()
        self.assertEqual((first["waits_for"], second["waits_for"]), ([second["id"]], []))

    def test_unknown_and_own_waits_are_dropped(self) -> None:
        got = self.paste("## US1 · A\nBuild: 1 d\nWaits for: US42, US1\nDeploy: 2 d · Ben\n## US2 · B\nBuild: 1 d")
        self.assertEqual([each["message"] for each in got["problems"]], [
            "US1 · Waits for US42: there is no story US42 in the paste or the plan",
            "US1 · Waits for US1: That would make a loop: US1 waits for US1",
            'US1 · Deploy: there is no step "Deploy" in this plan (Build, Test)'])
        self.assertEqual(got["stories"], 2)
        self.assertEqual([each["waits_for"] for each in self.stories()], [[], []])

    def test_a_loop_through_a_kept_story(self) -> None:
        self.paste("## US1 · A\nBuild: 1 d\n## US2 · B\nBuild: 1 d\nWaits for: US1")
        got = self.paste("## US1 · A\nBuild: 1 d\nWaits for: US2", dry_run=True)
        self.assertEqual(got["problems"][0]["message"],
                         "US1 · Waits for US2: That would make a loop: US1 waits for US2, which waits for US1")


class SecondPasteTest(PasteApiBase):
    def setUp(self) -> None:
        super().setUp()
        self.paste(FIRST)

    def test_a_second_paste_previews_then_applies(self) -> None:
        before = self.by_code()
        dry = self.paste(SECOND, dry_run=True)
        self.assertEqual(dry["new"], [{"code": "US4", "title": "Partial refunds",
                                       "summary": "Build 3 d · Dev 3 (new role) → Test 1 d · QA"}])
        self.assertEqual(dry["changed"], [{"id": before["US2"]["id"], "code": "US2", "title": "Choose items and reason",
                                           "changes": ["Build 4 d → 6 d"]}])
        self.assertEqual(dry["missing"], [{"id": before["US3"]["id"], "code": "US3", "title": "Print a shipping label",
                                           "steps": 1}])
        self.assertEqual((dry["unchanged"], dry["removed"], dry["applied"]), (1, 0, False))
        # US2's Build 2 days longer (its Test ends Fri 18 Dec), then US4 (3 + 1): Thu 24 Dec.
        self.assertEqual((dry["plan_end_before"], dry["plan_end"], dry["end_shift"]), ("2026-12-16", "2026-12-24", 6))
        self.assertEqual(self.by_code(), before)
        self.assertEqual(self.roles(), ["QA"])

        done = self.paste(SECOND)
        self.assertTrue(done["applied"])
        after = self.by_code()
        self.assertEqual(list(after), ["US1", "US2", "US3", "US4"])
        self.assertEqual(after["US2"]["steps"][0]["days"], 6)
        self.assertEqual(after["US2"]["steps"][0]["task_id"], before["US2"]["steps"][0]["task_id"])
        self.assertEqual(after["US4"]["waits_for"], [after["US2"]["id"]])
        self.assertEqual(self.roles(), ["QA", "Dev 3"])

    def test_remove_missing(self) -> None:
        us3 = self.by_code()["US3"]
        kept = self.paste(SECOND, dry_run=True)
        dry = self.paste(SECOND, dry_run=True, remove_missing=True)
        self.assertEqual((dry["removed"], len(dry["missing"])), (1, 1))
        self.assertEqual(kept["removed"], 0)
        self.assertIn("US3", self.by_code())
        done = self.paste(SECOND, remove_missing=True)
        self.assertEqual(done["removed"], 1)
        self.assertNotIn("US3", self.by_code())
        task_ids = {each["id"] for each in self.plan()["tasks"]}
        self.assertNotIn(us3["steps"][0]["task_id"], task_ids)

    def test_every_kind_of_change(self) -> None:
        text = """## US2 · Choose the items
Story: As a buyer, I pick items.
Criteria:
- One
- Two
Build: 4 d · QA
Test: 0 d
Waits for: —
## US1 · Start a return
As a buyer, I want to start a return.
Criteria:
- It opens from an order
Build: 5 d · Ben Ortiz
Test: 2 d · QA
"""
        dry = self.paste(text, dry_run=True)
        changed = {each["code"]: each["changes"] for each in dry["changed"]}
        self.assertEqual(changed["US2"], ["Build: Ben Ortiz → QA", "Test dropped (its task is removed)",
                                          "Title: Choose items and reason → Choose the items", "Story text changed",
                                          "2 criteria changed", "Waits for: US1 → —", "Priority 2 → 1"])
        # US3, not in the paste, stays right after US2, the story before it.
        self.assertEqual(changed["US1"], ["Priority 1 → 3"])
        self.assertEqual([each["code"] for each in dry["changed"]], ["US2", "US1"])
        self.paste(text)
        self.assertEqual(list(self.by_code()), ["US2", "US3", "US1"])
        us2 = self.by_code()["US2"]
        self.assertEqual((us2["title"], us2["criteria"], len(us2["steps"])), ("Choose the items", "- One\n- Two", 1))
        added = self.paste(text.replace("Test: 0 d", "Test: 2 d · QA"), dry_run=True)
        self.assertEqual(added["changed"][0]["changes"], ["Test 2 d · QA added"])

    def test_an_identical_paste_changes_nothing(self) -> None:
        text = FIRST.replace("Build: three d", "")
        dry = self.paste(text, dry_run=True)
        self.assertEqual((dry["new"], dry["changed"], dry["missing"], dry["unchanged"], dry["end_shift"]),
                         ([], [], [], 3, 0))

    def test_kept_stories_keep_their_place(self) -> None:
        # Old order US1, US2, US3; the paste names US3 then US1, and US2 goes after US1.
        self.paste("## US3 · Print a shipping label\nTest: 1 d · QA\n## US1 · Start a return\nBuild: 5 d · Ben Ortiz")
        self.assertEqual([(each["code"], each["position"]) for each in self.stories()],
                         [("US3", 1), ("US1", 2), ("US2", 3)])
        # Paste without the first: it stays first.
        self.paste("## US1 · Start a return\nBuild: 5 d · Ben Ortiz\n## US2 · Choose items and reason\nBuild: 1 d")
        self.assertEqual([each["code"] for each in self.stories()], ["US3", "US1", "US2"])

    def test_matching_is_by_id_in_any_case(self) -> None:
        dry = self.paste("## us1 · Start a return\nBuild: 5 d · Ben Ortiz\nTest: 2 d · QA\n"
                         "As a buyer, I want to start a return.\nCriteria:\n- It opens from an order", dry_run=True)
        self.assertEqual((dry["new"], dry["changed"], dry["unchanged"]), ([], [], 1))

    def test_an_id_in_a_trashed_phase(self) -> None:
        later = self.post("/api/phase/create", {"project_id": self.project, "title": "Later",
                                                "start": "2026-12-14", "end": "2026-12-18"})["note"]["id"]
        self.paste("## US9 · Later work\nBuild: 1 d", phase_id=later)
        self.post("/api/note/delete", {"id": later, "recursive": True})
        got = self.paste("## US9 · Again\nBuild: 1 d\n## US10 · New\nBuild: 1 d", dry_run=True)
        self.assertEqual(got["problems"][0]["code"], "US9")
        self.assertIn("trashed phase", got["problems"][0]["message"])
        self.assertEqual([each["code"] for each in got["new"]], ["US10"])
        self.post("/api/trash/restore", {"id": later})
        self.assertEqual(self.by_code()["US9"]["position"], 4)

    def test_next_codes_count_stories_in_trashed_phases(self) -> None:
        self.assertEqual(self.plan()["next_codes"][str(self.project)], "US4")
        later = self.post("/api/phase/create", {"project_id": self.project, "title": "Later",
                                                "start": "2026-12-14", "end": "2026-12-18"})["note"]["id"]
        self.paste("## US9 · Later work\nBuild: 1 d", phase_id=later)
        self.post("/api/note/delete", {"id": later, "recursive": True})
        plan = self.plan()
        self.assertNotIn("US9", [each["code"] for each in self.stories()])
        self.assertEqual(plan["next_codes"][str(self.project)], "US10")
        got = self.paste("## US9 · Again\nBuild: 1 d", 400)
        self.assertIn("trashed phase", got["problems"][0]["message"])
        got = self.paste("## US9 · Again\nBuild: 1 d", dry_run=True)
        self.assertEqual(got["stories"], 0)
        self.assertIn("trashed phase", got["problems"][0]["message"])

    def test_an_earlier_end(self) -> None:
        text = FIRST.replace("Build: 4 d · Ben Ortiz", "Build: 2 d · Ben Ortiz").replace("Build: three d", "")
        dry = self.paste(text, dry_run=True)
        self.assertEqual((dry["plan_end_before"], dry["plan_end"], dry["end_shift"]), ("2026-12-16", "2026-12-14", -2))


if __name__ == "__main__":
    unittest.main()
