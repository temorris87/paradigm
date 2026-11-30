"""The Scope Creep report built from plan rows (paradigm/notes/scope_creep.py): pure, made-up data."""
import os
import tempfile
import time
import unittest
from datetime import date
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.db.plan_repo import PlanRepository
from paradigm.notes.schedule import WORKED_OUT_REASON
from paradigm.notes.scope_creep import build_report, empty_report


def phase(note_id, title, baseline, now):
    return {"note_id": note_id, "kind": "phase", "title": title, "baseline_start": baseline[0],
            "baseline_end": baseline[1], "start": now[0], "end": now[1]}


def milestone(note_id, title, baseline_day, day):
    return {"note_id": note_id, "kind": "milestone", "title": title, "baseline_start": baseline_day,
            "baseline_end": baseline_day, "start": day, "end": day}


def move(change_id, note_id, field, old, new, at, reason=""):
    return {"id": change_id, "note_id": note_id, "field": field, "old": old, "new": new, "changed_at": at,
            "reason": reason}


BUILD = phase(40, "Build", ("2026-11-23", "2026-12-04"), ("2026-11-23", "2026-12-14"))
DESIGN = phase(41, "Design", ("2026-11-09", "2026-11-20"), ("2026-11-09", "2026-11-18"))
LAUNCH = milestone(42, "Go-live", "2026-12-07", "2026-12-07")
QUIET = phase(43, "Docs", ("2026-11-16", "2026-11-27"), ("2026-11-16", "2026-11-27"))


class ScopeCreepReportTest(unittest.TestCase):
    def report(self, items, changes, holidays=()):
        return build_report(12, "Northwind portal", "2026-11-09", items, changes, holidays)

    def test_not_finalized_counts_nothing(self) -> None:
        got = build_report(12, "Northwind portal", "", [BUILD], [move(1, 40, "end", "2026-12-04", "2026-12-14",
                                                                      "2026-11-26T09:12:00Z")])
        self.assertEqual(got, {"project_id": 12, "project_title": "Northwind portal", "scope_final_day": "",
                               "moved_count": 0, "move_count": 0, "end_slip_days": 0, "items": []})
        self.assertEqual(got, empty_report(12, "Northwind portal"))

    def test_nothing_moved(self) -> None:
        got = self.report([QUIET], [])
        self.assertEqual((got["scope_final_day"], got["moved_count"], got["move_count"], got["end_slip_days"],
                          got["items"]), ("2026-11-09", 0, 0, 0, []))

    def test_a_phase_with_two_moves_newest_first(self) -> None:
        changes = [move(1, 40, "end", "2026-12-04", "2026-12-10", "2026-11-26T09:12:00Z", WORKED_OUT_REASON),
                   move(2, 40, "end", "2026-12-10", "2026-12-14", "2026-11-27T10:00:00Z", "vendor late")]
        got = self.report([BUILD, QUIET], changes)
        self.assertEqual((got["moved_count"], got["move_count"]), (1, 2))
        item = got["items"][0]
        self.assertEqual({k: v for k, v in item.items() if k != "changes"},
                         {"note_id": 40, "kind": "phase", "title": "Build", "baseline_start": "2026-11-23",
                          "baseline_end": "2026-12-04", "start": "2026-11-23", "end": "2026-12-14", "slip_days": 6})
        self.assertEqual(item["changes"], [
            {"changed_at": "2026-11-27T10:00:00Z", "field": "end", "old": "2026-12-10", "new": "2026-12-14",
             "delta_days": 2, "reason": "vendor late", "worked_out": False},
            {"changed_at": "2026-11-26T09:12:00Z", "field": "end", "old": "2026-12-04", "new": "2026-12-10",
             "delta_days": 4, "reason": WORKED_OUT_REASON, "worked_out": True}])

    def test_biggest_slip_first_then_title_order(self) -> None:
        early = phase(44, "Alpha", ("2026-11-09", "2026-11-20"), ("2026-11-09", "2026-11-20"))
        changes = [move(1, 41, "end", "2026-11-20", "2026-11-18", "2026-11-10T09:00:00Z"),
                   move(2, 40, "end", "2026-12-04", "2026-12-14", "2026-11-11T09:00:00Z"),
                   move(3, 44, "end", "2026-11-20", "2026-11-24", "2026-11-12T09:00:00Z"),
                   move(4, 44, "end", "2026-11-24", "2026-11-20", "2026-11-13T09:00:00Z"),
                   move(5, 42, "day", "2026-12-07", "2026-12-09", "2026-11-14T09:00:00Z"),
                   move(6, 42, "day", "2026-12-09", "2026-12-07", "2026-11-15T09:00:00Z")]
        got = self.report([DESIGN, BUILD, LAUNCH, early], changes)
        self.assertEqual([(each["title"], each["slip_days"]) for each in got["items"]],
                         [("Build", 6), ("Alpha", 0), ("Go-live", 0), ("Design", -2)])
        self.assertEqual((got["moved_count"], got["move_count"]), (4, 6))

    def test_a_milestone_is_one_day_and_moves_by_day(self) -> None:
        moved = milestone(42, "Go-live", "2026-12-07", "2026-12-04")
        got = self.report([moved], [move(1, 42, "day", "2026-12-07", "2026-12-04", "2026-11-20T09:00:00Z")])
        item = got["items"][0]
        self.assertEqual((item["kind"], item["baseline_start"], item["baseline_end"], item["start"], item["end"],
                          item["slip_days"]), ("milestone", "2026-12-07", "2026-12-07", "2026-12-04", "2026-12-04", -1))
        self.assertEqual((item["changes"][0]["field"], item["changes"][0]["delta_days"]), ("day", -1))
        self.assertEqual(got["end_slip_days"], -1)

    def test_working_days_skip_weekends_and_holidays(self) -> None:
        changes = [move(1, 40, "end", "2026-12-04", "2026-12-14", "2026-11-26T09:00:00Z")]
        got = self.report([BUILD], changes, holidays={date(2026, 12, 8)})
        self.assertEqual(got["items"][0]["slip_days"], 5)
        self.assertEqual(got["items"][0]["changes"][0]["delta_days"], 5)
        self.assertEqual(got["end_slip_days"], 5)

    def test_end_slip_is_latest_end_against_latest_baseline_end(self) -> None:
        # Build slips, but the unmoved Go-live on 7 Dec was the latest planned end: work now ends
        # on 14 Dec, 5 working days after it.
        changes = [move(1, 40, "end", "2026-12-04", "2026-12-14", "2026-11-26T09:00:00Z")]
        got = self.report([BUILD, LAUNCH, QUIET], changes)
        self.assertEqual(got["end_slip_days"], 5)
        self.assertEqual(got["moved_count"], 1)
        # Work ending early is a negative slip.
        got = self.report([DESIGN], [move(1, 41, "end", "2026-11-20", "2026-11-18", "2026-11-10T09:00:00Z")])
        self.assertEqual(got["end_slip_days"], -2)

    def test_no_phases_or_milestones(self) -> None:
        self.assertEqual(self.report([], [])["end_slip_days"], 0)

    def test_a_start_and_end_moved_together_count_as_one_move(self) -> None:
        changes = [move(1, 40, "start", "2026-11-23", "2026-11-25", "2026-11-26T09:12:00Z", "late start"),
                   move(2, 40, "end", "2026-12-04", "2026-12-14", "2026-11-26T09:12:00Z", "late start"),
                   move(3, 40, "end", "2026-12-14", "2026-12-15", "2026-11-27T09:00:00Z", "again")]
        got = self.report([BUILD], changes)
        # Every row is still listed on the card; the summary counts the edits.
        self.assertEqual((got["move_count"], len(got["items"][0]["changes"])), (2, 3))



class ScopeCreepRepositoryTest(unittest.TestCase):
    """PlanRepository.scope_creep on a database in a temporary folder."""

    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name) / "data")
        migrate(self.db)
        self.now, self.today = "2026-11-09T12:00:00.000Z", "2026-11-09"
        self.notes = NoteRepository(self.db, clock=lambda: self.now)
        self.plan = PlanRepository(self.db, clock=lambda: self.now, today=lambda: self.today)
        project = self.notes.create(None, "Northwind portal")
        self.notes.set_kind(project["id"], "project")
        self.project = project["id"]
        self.build = self.plan.create_phase(self.project, "Build", "2026-11-23", "2026-12-04")

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def test_only_moves_since_the_latest_finalize_day_count(self) -> None:
        self.plan.set_scope(self.project, True)
        self.now = "2026-11-10T09:00:00.000Z"
        self.plan.set_dates(self.build, {"end": "2026-12-08"}, "first round")
        self.plan.set_scope(self.project, False)
        self.today, self.now = "2026-11-20", "2026-11-20T09:00:00.000Z"
        self.plan.set_scope(self.project, True)
        self.assertEqual(self.plan.scope_creep(self.project)["items"], [])
        self.now = "2026-11-20T15:00:00.000Z"
        self.plan.set_dates(self.build, {"end": "2026-12-09"}, "second round")
        got = self.plan.scope_creep(self.project)
        self.assertEqual(got["scope_final_day"], "2026-11-20")
        self.assertEqual([(c["reason"], c["delta_days"]) for c in got["items"][0]["changes"]], [("second round", 1)])
        # Re-baselined on 20 Nov at 8 Dec: one working day of slip.
        self.assertEqual((got["items"][0]["baseline_end"], got["items"][0]["slip_days"]), ("2026-12-08", 1))

    def test_a_move_just_after_finalizing_ahead_of_utc_counts(self) -> None:
        # UTC+11: finalized at 09:00 local on 30 Nov, which is still 29 Nov in UTC.
        self.today, self.now = "2026-11-30", "2026-11-29T22:00:00.000Z"
        self.plan.set_scope(self.project, True)
        self.now = "2026-11-29T22:05:00.000Z"
        self.plan.set_dates(self.build, {"end": "2026-12-08"}, "vendor late")
        got = self.plan.scope_creep(self.project)
        self.assertEqual((got["scope_final_day"], got["moved_count"], got["move_count"]), ("2026-11-30", 1, 1))
        self.assertEqual(self.plan.scopes()[str(self.project)], "2026-11-30")

    def test_moves_before_a_same_day_re_finalize_are_left_out(self) -> None:
        self.plan.set_scope(self.project, True)
        self.now = "2026-11-09T13:00:00.000Z"
        self.plan.set_dates(self.build, {"end": "2026-12-09"}, "first round")
        self.plan.set_scope(self.project, False)
        self.now = "2026-11-09T14:00:00.000Z"
        self.assertEqual(self.plan.set_scope(self.project, True), "2026-11-09")
        self.assertEqual(self.plan.scope_creep(self.project)["items"], [])
        self.now = "2026-11-09T15:00:00.000Z"
        self.plan.set_dates(self.build, {"end": "2026-12-10"}, "second round")
        got = self.plan.scope_creep(self.project)
        self.assertEqual([c["reason"] for c in got["items"][0]["changes"]], ["second round"])
        self.assertEqual(got["move_count"], 1)

    def test_finalizing_again_keeps_the_first_moment(self) -> None:
        self.plan.set_scope(self.project, True)
        self.now = "2026-11-09T13:00:00.000Z"
        self.plan.set_dates(self.build, {"end": "2026-12-09"}, "vendor late")
        self.today = "2026-11-12"
        self.assertEqual(self.plan.set_scope(self.project, True), "2026-11-09")
        self.assertEqual(self.plan.scope_creep(self.project)["move_count"], 1)

    def test_a_bare_finalize_day_counts_moves_by_local_day(self) -> None:
        # 036's migration stored a day alone. Noon UTC is the same day in every zone within 11 hours.
        self.plan.set_scope(self.project, True)
        for at, end in (("2026-11-08T12:00:00.000Z", "2026-12-07"), ("2026-11-09T12:00:00.000Z", "2026-12-08")):
            self.now = at
            self.plan.set_dates(self.build, {"end": end}, at)
        with self.db.transaction() as conn:
            conn.execute("UPDATE notes SET scope_final_day = '2026-11-09' WHERE id = ?", (self.project,))
        got = self.plan.scope_creep(self.project)
        self.assertEqual([c["reason"] for c in got["items"][0]["changes"]], ["2026-11-09T12:00:00.000Z"])
        self.assertEqual(self.plan.scopes()[str(self.project)], "2026-11-09")

    @unittest.skipUnless(hasattr(time, "tzset"), "needs time.tzset to change the zone")
    def test_bug_1_a_bare_finalize_day_counts_a_late_evening_move_behind_utc_by_its_local_day(self) -> None:
        # UTC-8: 21:00 on Sun 29 Nov is already 30 Nov in UTC; 00:30 on Mon 30 Nov is 08:30 UTC.
        before = os.environ.get("TZ")
        os.environ["TZ"] = "America/Los_Angeles"
        time.tzset()
        try:
            self.plan.set_scope(self.project, True)
            for at, end in (("2026-11-30T05:00:00.000Z", "2026-12-07"), ("2026-11-30T08:30:00.000Z", "2026-12-08")):
                self.now = at
                self.plan.set_dates(self.build, {"end": end}, at)
            with self.db.transaction() as conn:
                conn.execute("UPDATE notes SET scope_final_day = '2026-11-30' WHERE id = ?", (self.project,))
            got = self.plan.scope_creep(self.project)
            self.assertEqual([c["reason"] for c in got["items"][0]["changes"]], ["2026-11-30T08:30:00.000Z"])
        finally:
            if before is None:
                os.environ.pop("TZ", None)
            else:
                os.environ["TZ"] = before
            time.tzset()

    def test_a_trashed_phase_takes_its_milestones_out(self) -> None:
        milestone = self.plan.create_milestone(self.build, "Go-live", "2026-12-04")
        self.plan.set_scope(self.project, True)
        self.plan.set_dates(milestone, {"day": "2026-12-07"})
        self.assertEqual([each["note_id"] for each in self.plan.scope_creep(self.project)["items"]], [milestone])
        self.notes.delete(self.build, recursive=True)
        self.assertEqual(self.plan.scope_creep(self.project)["items"], [])


if __name__ == "__main__":
    unittest.main()
