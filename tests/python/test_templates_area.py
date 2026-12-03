"""The templates area (060): made at start-up, holding every text template, guarded; the
filling itself (the twin of static/js/templates/template-text.js)."""
import tempfile
import unittest
from datetime import date
from pathlib import Path

from helpers import RunningServer
from paradigm.db.connection import Database
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import IsAPerson, NoteRepository, NotFound, TemplatesLiveHere
from paradigm.db.special_hubs_repo import TemplatesArea
from paradigm.db.templates_repo import TemplateRepository
from paradigm.templates.fill import FilledTask, day_text, fill_template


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
        self.texts = TemplateRepository(self.db, clock=self.clock)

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


class EnsureTest(Repos):
    def test_a_new_area_gathers_every_template(self) -> None:
        texts = [self.old_text_template(title) for title in ("Standup", "Retro", "Site visit")]
        area_id = self.area.ensure()
        area = self.notes.get(area_id)
        self.assertEqual((area["title"], area["kind"], area["parent_id"]), ("Templates", "area", None))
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


class GuardTest(Repos):
    def test_the_area_holding_templates_stays(self) -> None:
        area_id = self.area.ensure()
        text = self.texts.create("Standup")
        project = self.hub("Pilot", "project")
        refusals = [lambda: self.notes.delete(area_id, recursive=True), lambda: self.notes.delete(area_id),
                    lambda: self.notes.set_archived(area_id, True), lambda: self.notes.set_kind(area_id, "project"),
                    lambda: self.notes.move(area_id, project)]
        for refuse in refusals:
            with self.assertRaises(TemplatesLiveHere) as caught:
                refuse()
            self.assertEqual(str(caught.exception), "Templates live here: move or delete them first")
        self.assertEqual(self.notes.rename(area_id, "Playbooks")["title"], "Playbooks")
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
        self.texts.create("Deployment")
        self.assertIsNone(self.notes.get(area_id)["archived_at"])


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
        for path, payload in (("/api/note/delete", {"id": area["id"], "recursive": True}),
                              ("/api/note/archive", {"id": area["id"], "archived": True})):
            refused = self.post(path, payload, 409)
            self.assertEqual(refused["error"], "Templates live here: move or delete them first")


if __name__ == "__main__":
    unittest.main()
