"""The templates area (060): made at start-up, holding every text and plan template, guarded;
plan blocks (loops refused, expanded on apply); notes filled from text templates; the filling
itself (the twin of static/js/templates/template-text.js); the migration keeping old rows."""
import shutil
import sqlite3
import tempfile
import unittest
from datetime import date
from pathlib import Path

from helpers import RunningServer
from paradigm.db.connection import Database
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import IsAPerson, NoteRepository, TemplatesLiveHere
from paradigm.db.plan_blocks import TemplateLoop
from paradigm.db.plan_repo import PlanRepository
from paradigm.db.plan_templates_repo import BlockInUse, NotFound, PlanTemplateRepository
from paradigm.db.special_hubs_repo import TemplatesArea
from paradigm.db.tasks_repo import TaskRepository
from paradigm.db.templates_repo import TemplateRepository
from paradigm.db.trash_repo import TrashRepository
from paradigm.templates.fill import FilledTask, day_text, fill_template

MIGRATIONS = Path(__file__).resolve().parents[2] / "paradigm" / "db" / "migrations"


class Clock:
    def __init__(self) -> None:
        self.now = "2026-11-28T12:00:00.000Z"

    def __call__(self) -> str:
        return self.now


# The cases static/js/templates/template-text.js fillTemplate is held to as well:
# (body, values, text, tasks as (title, done, parent), cursor_at).
FILL_CASES = [
    ("## Incident {{title}}\nOpened {{date}} at {{time}}",
     {"date": "2026-11-30", "time": "09:15", "title": "Triage"},
     "## Incident Triage\nOpened 2026-11-30 at 09:15", [], None),
    ("Notes\n- [ ] Page on-call\n- [x] Open a bridge\n\nEnd", {},
     "Notes\n\nEnd", [("Page on-call", False, None), ("Open a bridge", True, None)], None),
    ("- [ ] Fix\n  - [ ] Patch\n    - [ ] Deeper\n- [ ] Verify", {},
     "", [("Fix", False, None), ("Patch", False, 0), ("Deeper", False, 0), ("Verify", False, None)], None),
    ("Intro\n\n{{cursor}}\n- [ ] One\n", {},
     "Intro", [("One", False, None)], 2),
    ("- plain\n  - [ ] Under a bullet", {},
     "- plain", [("Under a bullet", False, None)], None),
    ("```\n- [ ] not a task\n```\n* [ ] Star\n1. [ ] Numbered", {},
     "```\n- [ ] not a task\n```", [("Star", False, None), ("Numbered", False, None)], None),
    ("Line one\r\nLine two\r\n\r\n", {}, "Line one\nLine two", [], None),
    ("- [ ]\n- [ ]   spaced    words  ", {}, "", [("(no text)", False, None), ("spaced words", False, None)], None),
    ("- [ ] **Bold** *em* `code` ~~gone~~ snake_case a*b\n- [ ] [[Page|shown]] [[Plain]] [text](http://example.test)",
     {}, "", [("Bold em code gone snake_case a*b", False, None), ("shown Plain text", False, None)], None),
    ("Para\n  - [ ] after a paragraph\n\n    - [ ] nested after a blank", {},
     "Para", [("after a paragraph", False, None), ("nested after a blank", False, 0)], None),
    ("Text\n\n    - [ ] indented code", {}, "Text\n\n    - [ ] indented code", [], None),
]


class FillTest(unittest.TestCase):
    def test_the_shared_cases(self) -> None:
        for body, values, text, tasks, cursor_at in FILL_CASES:
            with self.subTest(body=body):
                filled = fill_template(body, **values)
                self.assertEqual(filled.text, text)
                self.assertEqual(filled.tasks, [FilledTask(*task) for task in tasks])
                self.assertEqual(filled.cursor_at, cursor_at)

    def test_a_day_is_iso(self) -> None:
        self.assertEqual(day_text(date(2026, 11, 23)), "2026-11-23")
        self.assertEqual(day_text(date(2027, 1, 3)), "2027-01-03")


class Repos(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name) / "data")
        migrate(self.db)
        self.clock = Clock()
        self.notes = NoteRepository(self.db, clock=self.clock)
        self.notes.create(None, "Keep")
        self.area = TemplatesArea(self.db, clock=self.clock)
        self.tasks = TaskRepository(self.db, clock=self.clock, today=lambda: "2026-11-28")
        self.plans = PlanTemplateRepository(self.db, self.tasks, clock=self.clock, local_time=lambda: "09:15",
                                            today=lambda: "2026-11-28")
        self.texts = TemplateRepository(self.db, clock=self.clock)
        self.plan = PlanRepository(self.db, clock=self.clock, today=lambda: "2026-11-28")

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def hub(self, title, kind):
        note = self.notes.create(None, title)
        self.notes.set_kind(note["id"], kind)
        return note["id"]

    def raw(self, sql, values=()):
        with self.db.transaction() as conn:
            return conn.execute(sql, values).lastrowid

    def old_text_template(self, title, body=""):
        """A text template as made before this feature: at the top level."""
        note_id = self.raw("INSERT INTO notes (parent_id, title, body, created_at, updated_at) VALUES (NULL, ?, ?, 'x', 'x')",
                           (title, body))
        self.raw("INSERT INTO note_templates (note_id) VALUES (?)", (note_id,))
        return note_id

    def old_plan_template(self, area_id, title):
        return self.raw("INSERT INTO plan_templates (area_id, title, created_at) VALUES (?, ?, 'x')", (area_id, title))


class EnsureTest(Repos):
    def test_a_new_area_gathers_every_template(self) -> None:
        ops, grid = self.hub("Ops", "area"), self.hub("Grid", "area")
        plans = [self.old_plan_template(ops, "Rollout"), self.old_plan_template(grid, "Audit")]
        texts = [self.old_text_template(title) for title in ("Standup", "Retro", "Site visit")]
        area_id = self.area.ensure()
        area = self.notes.get(area_id)
        self.assertEqual((area["title"], area["kind"], area["parent_id"]), ("Templates", "area", None))
        self.assertEqual({t["id"]: t["area_id"] for t in self.plans.list()}, {plan: area_id for plan in plans})
        self.assertEqual({self.notes.get(note)["parent_id"] for note in texts}, {area_id})
        self.assertEqual(self.area.ensure(), area_id)   # idempotent
        self.assertEqual(sum(1 for n in self.notes.tree() if n["title"].startswith("Templates")), 1)

    def test_an_area_called_templates_is_adopted(self) -> None:
        existing = self.hub("templates", "area")
        self.assertEqual(self.area.ensure(), existing)

    def test_a_note_holding_the_title_leaves_it(self) -> None:
        self.notes.create(None, "Templates")
        area_id = self.area.ensure()
        self.assertEqual(self.notes.get(area_id)["title"], "Templates area")

    def test_a_clashing_text_template_gets_a_number(self) -> None:
        area_id = self.area.ensure()
        self.notes.create(area_id, "Standup")
        moved = self.old_text_template("Standup")
        self.area.ensure()
        self.assertEqual((self.notes.get(moved)["title"], self.notes.get(moved)["parent_id"]), ("Standup (2)", area_id))

    def test_new_templates_go_in_the_area(self) -> None:
        area_id = self.area.ensure()
        self.assertEqual(self.area.templates_area(), {"id": area_id, "title": "Templates"})
        note = self.notes.get(self.texts.create("Incident note"))
        self.assertEqual((note["kind"], note["parent_id"]), ("template", area_id))
        other = self.hub("Ops", "area")
        self.assertEqual(self.plans.create("Deployment")["area_id"], area_id)
        project = self.hub("Pilot", "project")
        self.notes.set_area(project, other)
        self.plan.create_phase(project, "Design", "2026-11-30", "2026-12-01")
        self.assertEqual(self.plans.save_from(project, "From Pilot")["area_id"], area_id)


class GuardTest(Repos):
    def test_the_area_holding_templates_stays(self) -> None:
        area_id = self.area.ensure()
        template = self.plans.create("Deployment")
        project = self.hub("Pilot", "project")
        refusals = [lambda: self.notes.delete(area_id, recursive=True), lambda: self.notes.delete(area_id),
                    lambda: self.notes.set_archived(area_id, True), lambda: self.notes.set_kind(area_id, "project"),
                    lambda: self.notes.move(area_id, project)]
        for refuse in refusals:
            with self.assertRaises(TemplatesLiveHere) as caught:
                refuse()
            self.assertEqual(str(caught.exception), "Templates live here: move or delete them first")
        self.assertEqual(self.notes.rename(area_id, "Playbooks")["title"], "Playbooks")
        self.plans.remove(template["id"])
        text = self.texts.create("Standup")
        with self.assertRaises(TemplatesLiveHere):
            self.notes.delete(area_id, recursive=True)
        self.notes.delete(text)
        self.notes.set_archived(area_id, True)   # empty now
        self.notes.set_archived(area_id, False)
        self.notes.delete(area_id)

    def test_a_template_moves_only_into_the_area(self) -> None:
        area_id = self.area.ensure()
        note_id = self.old_text_template("Loose")
        project = self.hub("Pilot", "project")
        with self.assertRaises(IsAPerson):
            self.notes.move(note_id, project)
        self.assertEqual(self.notes.move(note_id, area_id)["parent_id"], area_id)

    def rows(self):
        with self.db.reading() as conn:
            return (conn.execute("SELECT count(*) FROM notes").fetchone()[0],
                    [tuple(r) for r in conn.execute("SELECT role, note_id FROM special_hubs")])

    def test_asking_for_a_gone_area_changes_nothing(self) -> None:
        area_id = self.area.ensure()
        self.notes.delete(area_id)   # empty, so allowed
        before = self.rows()
        with self.assertRaises(NotFound):
            self.area.templates_area()
        self.assertEqual(self.rows(), before)
        made = self.texts.create("Standup")   # a new template brings an area back
        self.assertEqual(self.area.templates_area()["id"], self.notes.get(made)["parent_id"])

    def test_an_archived_empty_area_comes_back_for_a_new_template(self) -> None:
        area_id = self.area.ensure()
        self.notes.set_archived(area_id, True)
        self.plans.create("Deployment")
        self.assertIsNone(self.notes.get(area_id)["archived_at"])


class BlocksTest(Repos):
    def build(self):
        """The spec's example: Deployment (Deploy, Verify, a day each) placed at day 4 of
        Incident response (Triage 0, Fix 1-3, SLA met 3)."""
        self.area.ensure()
        deployment = self.plans.create("Deployment")["id"]
        self.plans.add_item(deployment, "phase", "Deploy", 0, 0)
        self.plans.add_item(deployment, "phase", "Verify", 1, 1)
        incident = self.plans.create("Incident response")["id"]
        self.plans.add_item(incident, "phase", "Triage", 0, 0)
        fix = self.plans.add_item(incident, "phase", "Fix", 1, 3)["items"][-1]["id"]
        self.plans.add_item(incident, "milestone", "SLA met", 3, phase_id=fix)
        return deployment, incident, self.plans.add_item(incident, "block", None, 4, block_template_id=deployment)

    def test_a_block_counts_its_template(self) -> None:
        deployment, incident, shown = self.build()
        self.assertEqual((shown["days"], shown["blocks"], shown["used_as_block"]), (6, 1, 0))
        block = next(item for item in shown["items"] if item["kind"] == "block")
        self.assertEqual((block["title"], block["block_title"], block["block_template_id"], block["start"], block["end"]),
                         ("Deployment", "Deployment", deployment, 4, 5))
        self.assertIsNone(block["note_template_id"])
        self.assertEqual(self.plans.get(deployment)["used_as_block"], 1)
        moved = self.plans.update_item(block["id"], {"start": 6})
        self.assertEqual(moved["days"], 8)
        self.plans.rename(deployment, "Deploy plan")
        self.assertEqual(next(i for i in self.plans.get(incident)["items"] if i["kind"] == "block")["title"], "Deploy plan")

    def test_loops_are_refused(self) -> None:
        deployment, incident, _ = self.build()
        for outer, inner in ((deployment, incident), (incident, incident)):
            with self.assertRaises(TemplateLoop) as caught:
                self.plans.add_item(outer, "block", None, 0, block_template_id=inner)
            self.assertEqual(str(caught.exception), "A template can't contain itself")
        major = self.plans.create("Major incident")["id"]
        self.plans.add_item(major, "block", None, 0, block_template_id=incident)
        with self.assertRaises(TemplateLoop):   # deeper: Deployment would hold Major, which holds Deployment
            self.plans.add_item(deployment, "block", None, 0, block_template_id=major)
        with self.assertRaises(NotFound):
            self.plans.add_item(major, "block", None, 0, block_template_id=999)

    def test_a_template_used_as_a_block_is_not_removed(self) -> None:
        deployment, incident, _ = self.build()
        with self.assertRaises(BlockInUse) as caught:
            self.plans.remove(deployment)
        self.assertEqual(str(caught.exception), "Used as a block in Incident response")
        self.plans.remove(incident)
        self.plans.remove(deployment)

    def test_apply_expands_blocks_and_fills_notes(self) -> None:
        deployment, incident, shown = self.build()
        body = "## Incident {{title}}\nOpened {{date}}\n{{cursor}}\n- [ ] Page on-call\n  - [ ] Call the lead\n"
        note_template = self.texts.create("Incident note", body)
        triage = next(item for item in shown["items"] if item["title"] == "Triage")
        shown = self.plans.update_item(triage["id"], {"note_template_id": note_template})
        triage = next(item for item in shown["items"] if item["title"] == "Triage")
        self.assertEqual((triage["note_template_id"], triage["note_template_title"]), (note_template, "Incident note"))
        project = self.hub("Outage", "project")
        made = self.plans.apply(incident, project, "2026-11-30")
        self.assertEqual({k: made[k] for k in ("phases", "milestones", "tasks")}, {"phases": 4, "milestones": 1, "tasks": 2})
        plan = self.plan.plan()
        phases = {self.notes.get(p["id"])["title"]: (p["start"], p["end"]) for p in plan["phases"]}
        self.assertEqual(phases, {"Triage": ("2026-11-30", "2026-11-30"), "Fix": ("2026-12-01", "2026-12-03"),
                                  "Deploy": ("2026-12-04", "2026-12-04"), "Verify": ("2026-12-07", "2026-12-07")})
        self.assertEqual([m["day"] for m in plan["milestones"]], ["2026-12-03"])
        triage_note = next(p["id"] for p in plan["phases"] if p["start"] == "2026-11-30")
        self.assertEqual(made["notes"], [triage_note])
        self.assertEqual(self.notes.get(triage_note)["body"], "## Incident Triage\nOpened 2026-11-30")
        tasks = [t for t in self.tasks.list() if t["note_id"] == triage_note]
        self.assertEqual([t["title"] for t in tasks], ["Page on-call", "Call the lead"])
        self.assertEqual(tasks[1]["parent_id"], tasks[0]["id"])

    def test_blocks_inside_blocks_shift_again(self) -> None:
        deployment, incident, _ = self.build()
        major = self.plans.create("Major incident")["id"]
        self.plans.add_item(major, "milestone", "Declared", 0)
        self.plans.add_item(major, "block", None, 2, block_template_id=incident)
        self.assertEqual(self.plans.get(major)["days"], 8)
        project = self.hub("Big outage", "project")
        self.plans.apply(major, project, "2026-11-30")
        phases = {self.notes.get(p["id"])["title"]: p["start"] for p in self.plan.plan()["phases"]}
        # Day 2 + 4 + 1 = 7 working days from Mon 30 Nov: Wed 9 Dec.
        self.assertEqual(phases["Verify"], "2026-12-09")

    def test_a_trashed_text_template_is_skipped_and_one_gone_for_good_is_cleared(self) -> None:
        self.area.ensure()
        note_template = self.texts.create("Kickoff note", "Hello {{title}}\n- [ ] Book a room")
        template = self.plans.create("Kickoff")["id"]
        item = self.plans.add_item(template, "milestone", "Started", 0, note_template_id=note_template)["items"][0]
        self.notes.delete(note_template)
        self.assertIsNone(self.plans.get(template)["items"][0]["note_template_title"])
        made = self.plans.apply(template, self.hub("Pilot", "project"), "2026-11-30")
        self.assertEqual((made["notes"], made["tasks"]), ([], 0))
        self.clock.now = "2026-12-20T12:00:00.000Z"
        TrashRepository(self.db, clock=self.clock, keep_days=7).purge()
        self.assertIsNone(self.plans.get(template)["items"][0]["note_template_id"])
        with self.assertRaises(NotFound):
            self.plans.update_item(item["id"], {"note_template_id": note_template})

    def test_an_item_whose_text_template_is_trashed_can_still_change(self) -> None:
        self.area.ensure()
        note_template = self.texts.create("Incident note")
        template = self.plans.create("Incident")["id"]
        item = self.plans.add_item(template, "phase", "Triage", 0, 0, note_template_id=note_template)["items"][0]
        self.notes.delete(note_template)
        moved = self.plans.update_item(item["id"], {"title": "Triage first", "start": 1, "end": 3})["items"][0]
        self.assertEqual((moved["title"], moved["start"], moved["end"], moved["note_template_id"]),
                         ("Triage first", 1, 3, note_template))
        with self.assertRaises(NotFound):   # choosing a trashed one is still refused
            self.plans.update_item(item["id"], {"note_template_id": note_template})

    def test_a_milestone_note_is_filled_too(self) -> None:
        self.area.ensure()
        note_template = self.texts.create("Sign-off note", "Signed {{date}} at {{time}}\n- [x] Done already")
        template = self.plans.create("Sign-off")["id"]
        self.plans.add_item(template, "milestone", "Signed", 1, note_template_id=note_template)
        made = self.plans.apply(template, self.hub("Pilot", "project"), "2026-11-30")
        self.assertEqual(self.notes.get(made["notes"][0])["body"], "Signed 2026-12-01 at 09:15")
        task = next(t for t in self.tasks.list() if t["note_id"] == made["notes"][0])
        self.assertEqual((task["title"], task["done"]), ("Done already", True))


class MigrationTest(unittest.TestCase):
    def test_plan_items_keep_their_ids_and_take_blocks(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            old = Path(tmp) / "old"
            old.mkdir()
            for path in MIGRATIONS.glob("*.sql"):
                if int(path.name[:3]) < 34:
                    shutil.copy(path, old)
            db = Database.in_folder(Path(tmp) / "data")
            try:
                migrate(db, old)
                with db.transaction() as conn:
                    conn.execute("INSERT INTO notes (id, title, body, created_at, updated_at, kind) "
                                 "VALUES (1, 'Ops', '', 'x', 'x', 'area')")
                    conn.execute("INSERT INTO plan_templates (id, area_id, title, created_at) VALUES (1, 1, 'T', 'x')")
                    conn.execute("INSERT INTO plan_items (id, template_id, kind, title, start, end, position) "
                                 "VALUES (5, 1, 'phase', 'P', 0, 2, 1)")
                    conn.execute("INSERT INTO plan_items (id, template_id, kind, title, start, end, phase_id, position) "
                                 "VALUES (6, 1, 'milestone', 'M', 2, 2, 5, 2)")
                    conn.execute("INSERT INTO plan_item_tasks (id, item_id, title) VALUES (3, 5, 't')")
                    conn.execute("INSERT INTO plan_item_tasks (id, item_id, parent_id, title) VALUES (4, 5, 3, 's')")
                migrate(db)
                with db.transaction() as conn:
                    self.assertEqual([tuple(r) for r in conn.execute("SELECT id, phase_id FROM plan_items ORDER BY id")],
                                     [(5, None), (6, 5)])
                    self.assertEqual([tuple(r) for r in conn.execute("SELECT id, item_id, parent_id FROM plan_item_tasks")],
                                     [(3, 5, None), (4, 5, 3)])
                    conn.execute("INSERT INTO plan_items (template_id, kind, title, start, end, block_template_id) "
                                 "VALUES (1, 'block', 'T', 0, 0, 1)")
                    self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])
                    with self.assertRaises(sqlite3.IntegrityError):
                        conn.execute("INSERT INTO plan_items (template_id, kind, title, start, end) "
                                     "VALUES (1, 'other', 'T', 0, 0)")
            finally:
                db.close()


class TemplatesAreaApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()

    def tearDown(self) -> None:
        self.running.close()

    def post(self, path, payload, status=200):
        got, body = self.running.post_json(path, payload)
        self.assertEqual(got, status, body)
        return body

    def test_a_gone_area_is_404_and_not_made_by_a_get(self) -> None:
        status, area = self.running.get_json("/api/template/area")
        self.post("/api/note/delete", {"id": area["id"]})
        for _ in range(2):
            self.assertEqual(self.running.get_json("/api/template/area")[0], 404)

    def test_the_area_and_its_templates_over_http(self) -> None:
        status, area = self.running.get_json("/api/template/area")
        self.assertEqual((status, area["title"]), (200, "Templates"))
        note = self.post("/api/template/create", {"title": "Incident note", "body": "Opened {{date}}\n- [ ] Page"})["note"]
        self.assertEqual(note["parent_id"], area["id"])
        other = self.post("/api/note/create", {"parent_id": None, "title": "Ops"})
        self.post("/api/note/kind", {"id": other["id"], "kind": "area"})
        deployment = self.post("/api/plan_template/create", {"title": "Deployment", "area_id": other["id"]})
        self.assertEqual(deployment["area_id"], area["id"])
        self.post("/api/plan_template/item", {"template_id": deployment["id"], "kind": "phase", "title": "Deploy",
                                              "start": 0, "end": 0, "note_template_id": note["id"]})
        incident = self.post("/api/plan_template/create", {"title": "Incident response"})
        shown = self.post("/api/plan_template/item", {"template_id": incident["id"], "kind": "block",
                                                      "block_template_id": deployment["id"], "start": 4})
        self.assertEqual((shown["days"], shown["items"][0]["block_title"]), (5, "Deployment"))
        loop = self.post("/api/plan_template/item", {"template_id": deployment["id"], "kind": "block",
                                                     "block_template_id": incident["id"], "start": 0}, 400)
        self.assertEqual(loop["error"], "A template can't contain itself")
        self.post("/api/plan_template/item", {"template_id": incident["id"], "kind": "block",
                                              "block_template_id": 999, "start": 0}, 404)
        item = shown["items"][0]["id"]
        self.post("/api/plan_template/item/update", {"id": item, "note_template_id": note["id"]}, 400)
        inner = self.running.get_json("/api/plan_templates")[1]["templates"]
        deploy_item = next(t for t in inner if t["id"] == deployment["id"])["items"][0]
        cleared = self.post("/api/plan_template/item/update", {"id": deploy_item["id"], "note_template_id": None})
        self.assertIsNone(cleared["items"][0]["note_template_id"])
        self.post("/api/plan_template/item/update", {"id": deploy_item["id"], "note_template_id": note["id"]})
        used = self.post("/api/plan_template/remove", {"id": deployment["id"]}, 409)
        self.assertEqual(used["error"], "Used as a block in Incident response")
        project = self.post("/api/note/create", {"parent_id": None, "title": "Outage"})
        self.post("/api/note/kind", {"id": project["id"], "kind": "project"})
        made = self.post("/api/plan_template/apply", {"id": incident["id"], "project_id": project["id"],
                                                      "start": "2026-11-30"})
        self.assertEqual((made["phases"], made["tasks"], len(made["notes"])), (1, 1, 1))
        filled = self.running.get_json("/api/note?id={}".format(made["notes"][0]))[1]
        self.assertEqual(filled["body"], "Opened 2026-12-04")
        for path, payload in (("/api/note/delete", {"id": area["id"], "recursive": True}),
                              ("/api/note/archive", {"id": area["id"], "archived": True})):
            refused = self.post(path, payload, 409)
            self.assertEqual(refused["error"], "Templates live here: move or delete them first")


if __name__ == "__main__":
    unittest.main()
