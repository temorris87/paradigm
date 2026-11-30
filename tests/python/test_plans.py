"""Phases, milestones and their date history; plan templates; note templates; OneDrive files;
and the Trash purging all of their rows."""
import tempfile
import unittest
from datetime import date
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.files_repo import FileRepository
from paradigm.db.meetings_repo import MeetingRepository
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NotFound, NoteRepository, NoNotesUnder, StaysInAHub
from paradigm.db.people_repo import PeopleRepository
from paradigm.db.plan_repo import HasMilestones, NotInAProject, PlanRepository, scope_is_final
from paradigm.db.plan_stories_repo import PlanStoryRepository
from paradigm.db.plan_tasks_repo import PlanTaskRepository, reschedule_for_notes
from paradigm.db.plan_templates_repo import BadPlan, PlanTemplateRepository
from paradigm.db.records_repo import RecordRepository
from paradigm.db.special_hubs_repo import TemplatesArea
from paradigm.db.tasks_repo import TaskRepository
from paradigm.db.templates_repo import TemplateRepository
from paradigm.db.time_repo import TimeRepository
from paradigm.db.trash_repo import TrashRepository
from paradigm.files.folders import BadFolder, inside
from paradigm.notes.days import add_working_days, working_days_between
from paradigm.notes.meetings import BadWhen


class Clock:
    def __init__(self) -> None:
        self.now = "2026-11-21T12:00:00.000Z"

    def __call__(self) -> str:
        return self.now


class Repos(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name) / "data")
        migrate(self.db)
        self.clock = Clock()
        self.notes = NoteRepository(self.db, clock=self.clock)
        self.notes.create(None, "Keep")
        self.plan = PlanRepository(self.db, clock=self.clock, today=lambda: "2026-11-21")
        self.tasks = TaskRepository(self.db, clock=self.clock, today=lambda: "2026-11-21")
        self.templates = PlanTemplateRepository(self.db, self.tasks, clock=self.clock)

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def hub(self, title, kind):
        note = self.notes.create(None, title)
        self.notes.set_kind(note["id"], kind)
        return note["id"]

    def story(self, phase, title, days, waits_for=(), **who):
        """A one-step story (Build) in a phase: (the story, its step task's id)."""
        made = PlanStoryRepository(self.db, clock=self.clock).create(
            {"phase_id": phase, "title": title, "steps": [dict(who, step="Build", days=days)],
             "waits_for": list(waits_for)})
        return made, made["steps"][0]["task_id"]


class WorkingDaysTest(unittest.TestCase):
    def test_counting(self) -> None:
        friday = date(2026, 11, 20)
        self.assertEqual(add_working_days(friday, 1), date(2026, 11, 23))
        self.assertEqual(add_working_days(date(2026, 11, 21), 0), date(2026, 11, 23))    # Saturday -> Monday
        thanksgiving = {date(2026, 11, 26), date(2026, 11, 27)}
        self.assertEqual(add_working_days(date(2026, 11, 25), 1, thanksgiving), date(2026, 11, 30))
        self.assertEqual(working_days_between(date(2026, 11, 23), date(2026, 11, 30), thanksgiving), 3)
        self.assertEqual(working_days_between(date(2026, 11, 30), date(2026, 11, 23)), -5)


class PlanTest(Repos):
    def test_phases_milestones_and_their_history(self) -> None:
        project = self.hub("Pilot", "project")
        design = self.plan.create_phase(project, "Design", "2026-11-02", "2026-11-13")
        self.notes.create(design, "Sketches")                                   # a phase holds notes
        live = self.plan.create_milestone(design, "Go-live", "2026-12-18")
        self.plan.create_milestone(project, "Go-live", "2027-01-08")            # titles may repeat
        with self.assertRaises(NoNotesUnder):
            self.notes.create(live, "Under a milestone")
        with self.assertRaises(BadWhen):
            self.plan.create_phase(project, "Backwards", "2026-11-13", "2026-11-02")
        area = self.hub("Ops", "area")
        with self.assertRaises(NotInAProject):
            self.plan.create_phase(area, "Nope", "2026-11-02", "2026-11-03")
        with self.assertRaises(StaysInAHub):
            self.notes.move(design, area)
        self.assertEqual(self.notes.get(design)["kind"], "phase")
        self.assertEqual(self.notes.get(live)["kind"], "milestone")

        self.plan.set_dates(design, {"start": "2026-11-03"})                    # not finalized: not logged
        self.assertEqual(self.plan.plan()["changes"], [])
        self.plan.set_dates(design, {"start": "2026-11-02"})
        self.assertEqual(self.plan.set_scope(project, True), "2026-11-21")      # moves are logged from here
        self.clock.now = "2026-11-10T09:00:00.000Z"
        made = self.plan.set_dates(design, {"end": "2026-11-20"}, "vendor late")
        self.assertEqual([(c["field"], c["old"], c["new"], c["reason"]) for c in made],
                         [("end", "2026-11-13", "2026-11-20", "vendor late")])
        self.assertEqual(self.plan.set_dates(design, {"end": "2026-11-20"}), [])  # no change, nothing logged
        self.plan.set_dates(live, {"day": "2026-12-23"})
        plan = self.plan.plan()
        phase = next(p for p in plan["phases"] if p["id"] == design)
        self.assertEqual((phase["baseline_end"], phase["end"]), ("2026-11-13", "2026-11-20"))
        self.assertEqual(len(plan["changes"]), 2)
        self.assertEqual(self.plan.set_milestone_done(live, True)["done_day"], "2026-11-21")
        with self.assertRaises(HasMilestones):
            self.plan.unmake_phase(design)

    def test_an_areas_milestone_is_always_finalized(self) -> None:
        area = self.hub("Ops", "area")
        project = self.hub("Pilot", "project")
        design = self.plan.create_phase(project, "Design", "2026-11-02", "2026-11-13")
        with self.db.transaction() as conn:
            owned = conn.execute("INSERT INTO notes (parent_id, title, body, created_at, updated_at, title_shared) "
                                 "VALUES (?, 'Audit', '', 'x', 'x', 1)", (area,)).lastrowid
            conn.execute("INSERT INTO milestones (note_id, day, baseline_day) VALUES (?, '2026-12-01', '2026-12-01')",
                         (owned,))
            self.assertTrue(scope_is_final(conn, owned))
            self.assertFalse(scope_is_final(conn, design))
        self.assertEqual(len(self.plan.set_dates(owned, {"day": "2026-12-02"})), 1)
        self.plan.set_scope(project, True)
        with self.db.reading() as conn:
            self.assertTrue(scope_is_final(conn, design))
        self.assertEqual(self.plan.set_scope(project, False), "")

    def test_a_plain_note_becomes_a_phase(self) -> None:
        project = self.hub("Pilot", "project")
        note = self.notes.create(project, "Testing")["id"]
        self.plan.make_phase(note, "2026-12-01", "2026-12-10")
        self.assertEqual(self.notes.get(note)["kind"], "phase")
        self.plan.unmake_phase(note)
        self.assertIsNone(self.notes.get(note)["kind"])

    def phase_entry(self, phase_id):
        return next(each for each in self.plan.plan()["phases"] if each["id"] == phase_id)

    def test_mark_a_phase_done_and_reopen_it(self) -> None:
        project = self.hub("Pilot", "project")
        build = self.plan.create_phase(project, "Build", "2026-11-16", "2026-12-04")
        self.assertEqual(self.phase_entry(build)["done_day"], "")
        self.assertEqual(self.plan.set_phase_done(build, True), "2026-11-21")
        self.plan._today = lambda: "2026-11-23"
        self.assertEqual(self.plan.set_phase_done(build, True), "2026-11-21")     # done again keeps its day
        self.assertEqual(self.phase_entry(build)["done_day"], "2026-11-21")
        self.assertEqual(self.plan.set_phase_done(build, False), "")
        self.assertEqual(self.phase_entry(build)["done_day"], "")
        self.plan.set_phase_done(build, True)
        self.notes.set_archived(project, True)                                   # archive keeps it
        self.notes.set_archived(project, False)
        self.assertEqual(self.phase_entry(build)["done_day"], "2026-11-23")
        trash = TrashRepository(self.db, clock=self.clock, keep_days=7)
        self.notes.delete(build, recursive=True)
        trash.restore(build)                                                     # trash and restore keep it
        self.assertEqual(self.phase_entry(build)["done_day"], "2026-11-23")

    def test_only_a_phase_is_marked_done(self) -> None:
        project = self.hub("Pilot", "project")
        build = self.plan.create_phase(project, "Build", "2026-11-16", "2026-12-04")
        milestone = self.plan.create_milestone(build, "API frozen", "2026-12-02")
        for not_a_phase in (project, milestone, self.notes.create(project, "Notes")["id"], 9999):
            with self.assertRaises(NotFound):
                self.plan.set_phase_done(not_a_phase, True)

    def test_task_counts_take_the_phase_and_its_milestones(self) -> None:
        project = self.hub("Pilot", "project")
        build = self.plan.create_phase(project, "Build", "2026-11-16", "2026-12-04")
        empty = self.plan.create_phase(project, "Pilot run", "2026-12-07", "2026-12-18")
        frozen = self.plan.create_milestone(build, "API frozen", "2026-12-02")
        gone = self.plan.create_milestone(build, "Dropped", "2026-12-03")
        self.plan.create_milestone(project, "Go-live", "2026-12-18")
        on_phase = self.tasks.create(build, "Write the API")
        self.tasks.create(build, "A step", parent_id=on_phase["id"])          # a subtask: not counted
        done = self.tasks.create(frozen, "Freeze it")
        self.tasks.set_done(done["id"], True)
        removed = self.tasks.create(build, "Changed my mind")
        self.tasks.remove(removed["id"])                                       # removed: not counted
        self.tasks.create(gone, "On a trashed milestone")
        self.notes.delete(gone)
        self.tasks.create(project, "Project-wide")                             # the project's own
        self.tasks.create(self.notes.create(build, "Sketches")["id"], "In a note under it")
        self.assertEqual((self.phase_entry(build)["tasks_done"], self.phase_entry(build)["tasks_total"]), (1, 2))
        self.assertEqual((self.phase_entry(empty)["tasks_done"], self.phase_entry(empty)["tasks_total"]), (0, 0))


class PhaseHoldsMeetingsAndRecordsTest(Repos):
    """A phase's dashboard makes its meetings, decisions and questions under the phase."""

    def setUp(self) -> None:
        super().setUp()
        self.meetings = MeetingRepository(self.db, clock=self.clock)
        self.records = RecordRepository(self.db, clock=self.clock)
        self.project = self.hub("Pilot", "project")
        self.build = self.plan.create_phase(self.project, "Build", "2026-11-16", "2026-12-04")

    def parent_of(self, note_id):
        return self.notes.get(note_id)["parent_id"]

    def test_made_under_a_phase_in_one_step(self) -> None:
        meeting, _ = self.meetings.create(self.project, "Build sync", "2026-11-24", "10:00", phase_id=self.build)
        decision, record = self.records.create(self.build, "decision", "REST, not gRPC", "2026-11-24",
                                               phase_id=self.build)
        question, _ = self.records.create(self.project, "question", "Who owns the schema?", "2026-11-24",
                                          phase_id=self.build)
        self.assertEqual([self.parent_of(each) for each in (meeting, decision, question)], [self.build] * 3)
        self.assertEqual(self.notes.get(meeting)["kind"], "meeting")
        self.assertEqual(record["source_id"], self.build)                   # made from the phase
        made, _ = self.meetings.create(self.project, "Kickoff", "2026-11-16")
        self.assertEqual(self.parent_of(made), self.project)                # no phase_id: the hub, as before

    def test_only_a_phase_of_that_hub(self) -> None:
        other = self.hub("Rollout", "project")
        elsewhere = self.plan.create_phase(other, "Train", "2026-12-07", "2026-12-18")
        milestone = self.plan.create_milestone(self.build, "API frozen", "2026-12-02")
        plain = self.notes.create(self.project, "Sketches")["id"]
        before = self.notes.count()
        for not_here in (elsewhere, milestone, plain, self.project):
            with self.assertRaises(StaysInAHub):
                self.meetings.create(self.project, "Sync", "2026-11-24", phase_id=not_here)
            with self.assertRaises(StaysInAHub):
                self.records.create(self.project, "decision", "Nope", "2026-11-24", phase_id=not_here)
        with self.assertRaises(NotFound):
            self.meetings.create(self.project, "Sync", "2026-11-24", phase_id=9999)
        self.assertEqual(self.notes.count(), before)                    # a refusal leaves nothing made

    def test_moves_into_a_phase_of_its_own_hub_only(self) -> None:
        meeting, _ = self.meetings.create(self.project, "Build sync", "2026-11-24")
        decision, _ = self.records.create(self.project, "decision", "REST", "2026-11-24")
        for note_id in (meeting, decision):
            self.notes.move(note_id, self.build)
            self.assertEqual(self.parent_of(note_id), self.build)
            self.notes.move(note_id, self.project)                          # and back to the hub
            self.assertEqual(self.parent_of(note_id), self.project)
        other = self.hub("Rollout", "project")
        elsewhere = self.plan.create_phase(other, "Train", "2026-12-07", "2026-12-18")
        plain = self.notes.create(self.project, "Sketches")["id"]
        milestone = self.plan.create_milestone(self.build, "API frozen", "2026-12-02")
        for refused in (elsewhere, plain, milestone, None):
            with self.assertRaises((StaysInAHub, NoNotesUnder)):
                self.notes.move(meeting, refused)
        self.notes.move(meeting, self.build)
        self.notes.move(meeting, other)                                     # another hub, directly: as before
        self.assertEqual(self.parent_of(meeting), other)

    def test_a_phase_holding_them_stays_a_phase(self) -> None:
        self.meetings.create(self.project, "Build sync", "2026-11-24", phase_id=self.build)
        with self.assertRaises(HasMilestones):
            self.plan.unmake_phase(self.build)
        self.assertEqual(self.notes.get(self.build)["kind"], "phase")

    def test_an_archived_project_takes_none_and_keeps_its_phase_done_day(self) -> None:
        self.notes.set_archived(self.project, True)
        with self.assertRaises(NotInAProject):
            self.plan.set_phase_done(self.build, True)
        self.assertEqual(self.phase_entry_done(), "")
        self.notes.set_archived(self.project, False)
        self.plan.set_phase_done(self.build, True)
        self.notes.set_archived(self.project, True)
        with self.assertRaises(NotInAProject):
            self.plan.set_phase_done(self.build, False)                     # nor reopened
        self.assertEqual(self.phase_entry_done(), "2026-11-21")

    def phase_entry_done(self):
        return next(each for each in self.plan.plan()["phases"] if each["id"] == self.build)["done_day"]


class PlanTemplateTest(Repos):
    def test_apply_and_save(self) -> None:
        area = self.hub("Grid ops", "area")
        template = self.templates.create("Substation upgrade")
        template = self.templates.add_item(template["id"], "phase", "Design", 0, 4)
        design = template["items"][0]["id"]
        template = self.templates.add_item(template["id"], "milestone", "Sign-off", 4, phase_id=design)
        template = self.templates.add_item(template["id"], "phase", "Build", 5, 14)
        template = self.templates.add_task(design, "Load study")
        parent = template["items"][0]["tasks"][0]["id"]
        template = self.templates.add_task(design, "Collect data", parent)
        with self.assertRaises(BadPlan):
            self.templates.add_item(template["id"], "phase", "Bad", 5, 2)

        project = self.hub("Pilot", "project")
        self.notes.set_area(project, area)
        counts = self.templates.apply(template["id"], project, "2026-11-23")   # Thanksgiving week
        self.assertEqual(counts, {"phases": 2, "milestones": 1, "tasks": 2, "notes": []})
        plan = self.plan.plan()
        days = sorted((p["start"], p["end"]) for p in plan["phases"])
        # Mon 23, Tue 24, Wed 25, (Thu 26 + Fri 27 off), Mon 30, Tue 1 Dec: day 4.
        self.assertEqual(days[0], ("2026-11-23", "2026-12-01"))
        self.assertEqual(plan["milestones"][0]["day"], "2026-12-01")
        tasks = self.tasks.list()
        self.assertEqual([t["title"] for t in tasks], ["Load study", "Collect data"])
        self.assertEqual(tasks[1]["parent_id"], tasks[0]["id"])
        self.assertEqual(self.templates.applied()[0]["title"], "Substation upgrade")
        # Applied again: the phases get free titles, nothing is replaced.
        self.templates.apply(template["id"], project, "2027-01-04")
        titles = {self.notes.get(p["id"])["title"] for p in self.plan.plan()["phases"]}
        self.assertIn("Design (2)", titles)

        saved = self.templates.save_from(project, "From Pilot")
        self.assertEqual(saved["area_id"], template["area_id"])   # the templates area
        first = min(item["start"] for item in saved["items"])
        self.assertEqual(first, 0)
        self.assertEqual(sum(len(item["tasks"]) for item in saved["items"]), 4)


class NoteTemplateTest(Repos):
    def test_a_template_is_its_own_kind(self) -> None:
        templates = TemplateRepository(self.db, clock=self.clock)
        note_id = templates.create("Site visit", "# Site visit {{date}}\n- [ ] Photos\n")
        note = self.notes.get(note_id)
        area = TemplatesArea(self.db, clock=self.clock).templates_area()
        self.assertEqual((note["kind"], note["parent_id"]), ("template", area["id"]))
        project = self.hub("Pilot", "project")
        for change in (lambda: self.notes.move(note_id, project), lambda: self.notes.set_kind(note_id, "project")):
            with self.assertRaises(Exception):
                change()


class FilesTest(Repos):
    def test_folder_scan_attach_and_open(self) -> None:
        folder = Path(self.tmp.name) / "OneDrive" / "Pilot"
        (folder / "Design").mkdir(parents=True)
        (folder / "Design" / "Load study.xlsx").write_bytes(b"x")
        (folder / "~$Load study.xlsx").write_bytes(b"lock")
        (folder / "Quote.pdf").write_bytes(b"pdf")
        opened = []
        files = FileRepository(self.db, clock=self.clock, opener=opened.append)
        project = self.hub("Pilot", "project")
        result = files.link_folder(project, str(folder))
        self.assertEqual(result["added"], 2)
        listed = files.all()
        self.assertEqual(sorted(f["rel_path"] for f in listed["files"]), ["Design/Load study.xlsx", "Quote.pdf"])
        quote = next(f for f in listed["files"] if f["name"] == "Quote.pdf")
        meeting_note = self.notes.create(project, "Kickoff notes")["id"]
        files.attach(quote["id"], meeting_note)
        files.attach(quote["id"], project)
        self.assertEqual(len(files.all()["links"]), 2)
        files.open(quote["id"])
        self.assertEqual(opened, [(folder / "Quote.pdf").resolve()])
        (folder / "Quote.pdf").unlink()
        (folder / "New.docx").write_bytes(b"d")
        rescanned = files.scan(result["folder"]["id"])
        self.assertEqual((rescanned["added"], rescanned["missing"]), (1, 1))
        self.assertTrue(next(f for f in files.all()["files"] if f["id"] == quote["id"])["missing"])
        with self.assertRaises(BadFolder):
            files.link_folder(project, str(folder / "nope"))
        with self.assertRaises(BadFolder):
            inside(folder, "../escape.txt")


class PurgeTest(Repos):
    def test_purge_removes_every_row(self) -> None:
        project = self.hub("Pilot", "project")
        area = self.hub("Ops", "area")
        self.notes.set_area(project, area)
        phase = self.plan.create_phase(project, "Design", "2026-11-02", "2026-11-13")
        self.plan.set_dates(phase, {"end": "2026-11-20"})
        self.plan.create_milestone(phase, "Done", "2026-11-20")
        task = self.tasks.create(phase, "Study")
        self.tasks.create(phase, "Sub", task["id"])
        person, _ = PeopleRepository(self.db, clock=self.clock).create("Priya Shah")
        self.tasks.delegate(task["id"], person)
        template = self.templates.create("Plan")
        self.templates.add_item(template["id"], "phase", "Design", 0, 3)
        self.templates.remove(template["id"])
        folder = Path(self.tmp.name) / "Folder"
        folder.mkdir()
        (folder / "a.txt").write_bytes(b"a")
        files = FileRepository(self.db, clock=self.clock)
        files.link_folder(project, str(folder))
        files.attach(files.all()["files"][0]["id"], phase)
        self.notes.delete(project, recursive=True)
        self.notes.delete(area, recursive=True)
        self.notes.delete(person, recursive=True)
        trash = TrashRepository(self.db, clock=self.clock, keep_days=7)
        self.clock.now = "2026-12-01T12:00:00.000Z"
        self.assertGreater(trash.purge(), 0)
        with self.db.reading() as conn:
            for table in ("phases", "milestones", "schedule_changes", "tasks", "plan_templates", "plan_items",
                          "file_folders", "files", "file_links"):
                self.assertEqual(conn.execute("SELECT count(*) FROM " + table).fetchone()[0], 0, table)

    def test_purge_takes_a_projects_roles_and_frees_a_persons_tasks(self) -> None:
        plan_tasks = PlanTaskRepository(self.db, clock=self.clock)
        kept = self.hub("Northwind", "project")
        gone = self.hub("Acme", "project")
        kept_phase = self.plan.create_phase(kept, "Build", "2026-11-23", "2026-12-04")
        gone_phase = self.plan.create_phase(gone, "Build", "2026-11-23", "2026-12-04")
        person, _ = PeopleRepository(self.db, clock=self.clock).create("Ben Ortiz")
        role = plan_tasks.create_role(kept, "QA")
        plan_tasks.fill_role(role["id"], person)
        _, mine = self.story(kept_phase, "API", 2, assignee_id=person)
        lead, _ = self.story(gone_phase, "Spec", 2, role_name="Dev 1")
        self.story(gone_phase, "Form", 2, waits_for=[lead["id"]])
        self.notes.delete(gone, recursive=True)
        self.notes.delete(person, recursive=True)
        self.clock.now = "2026-12-01T12:00:00.000Z"
        self.assertGreater(TrashRepository(self.db, clock=self.clock, keep_days=7).purge(), 0)
        self.assertEqual([(each["name"], each["person_id"]) for each in plan_tasks.roles()], [("QA", None)])
        task = next(each for each in plan_tasks.tasks() if each["id"] == mine)
        self.assertEqual(task["assignee_id"], None)
        with self.db.reading() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM plan_roles WHERE project_id = ?", (gone,)).fetchone()[0], 0)
            # The gone project's stories went with it, their waits too; the kept one's stayed.
            self.assertEqual(conn.execute("SELECT count(*) FROM plan_stories").fetchone()[0], 1)
            self.assertEqual(conn.execute("SELECT count(*) FROM plan_story_waits").fetchone()[0], 0)

    def test_purging_a_phase_takes_its_stories_and_the_waits_on_them(self) -> None:
        project = self.hub("Northwind", "project")
        gone_phase = self.plan.create_phase(project, "Design", "2026-11-23", "2026-12-04")
        kept_phase = self.plan.create_phase(project, "Build", "2026-11-23", "2026-12-04")
        lead, _ = self.story(gone_phase, "Spec", 2)
        kept, _ = self.story(kept_phase, "Form", 2, waits_for=[lead["id"]])
        stories = PlanStoryRepository(self.db, clock=self.clock)
        stories.set_settings(project, ["Build", "Test"])
        self.notes.delete(gone_phase, recursive=True)
        self.assertEqual([each["code"] for each in stories.stories()], ["US2"])
        self.clock.now = "2026-12-01T12:00:00.000Z"
        TrashRepository(self.db, clock=self.clock, keep_days=7, replan=reschedule_for_notes).purge()
        self.assertEqual([(each["id"], each["waits_for"]) for each in stories.stories()], [(kept["id"], [])])
        with self.db.reading() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM plan_stories").fetchone()[0], 1)
            self.assertEqual(conn.execute("SELECT count(*) FROM plan_settings").fetchone()[0], 1)

    def test_purging_a_person_reworks_their_tasks_round_your_days_off(self) -> None:
        plan_tasks = PlanTaskRepository(self.db, clock=self.clock)
        project = self.hub("Northwind", "project")
        phase = self.plan.create_phase(project, "Build", "2026-12-07", "2026-12-11")
        person, _ = PeopleRepository(self.db, clock=self.clock).create("Ben Ortiz")
        TimeRepository(self.db, clock=self.clock).add_time_off("time_off", "2026-12-08", "2026-12-08")
        story, theirs = self.story(phase, "API", 3, assignee_id=person)
        self.assertEqual((story["start"], story["end"]), ("2026-12-07", "2026-12-09"))
        self.notes.delete(person, recursive=True)
        self.clock.now = "2026-12-01T12:00:00.000Z"
        TrashRepository(self.db, clock=self.clock, keep_days=7, replan=reschedule_for_notes).purge()
        task = next(each for each in plan_tasks.tasks() if each["id"] == theirs)
        # Now yours, so it skips your day off.
        self.assertEqual((task["assignee_id"], task["start"], task["end"]), (None, "2026-12-07", "2026-12-10"))


if __name__ == "__main__":
    unittest.main()
