import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

from paradigm.db.connection import Database
from paradigm.db.meetings_repo import MeetingRepository
from paradigm.db.migrate import migrate
from paradigm.db.notes_repo import NoteRepository
from paradigm.db.tasks_repo import TaskRepository
from paradigm.db.time_repo import BadSetting, NoSuchEntry, NotATimeBlock, TimeRepository, whole_days_off
from paradigm.timesheet.holidays import BadRule, holiday_days, parse_rule
from paradigm.timesheet.report import Item, Off, Settings, scale, split_day, week_report, working_spans

MONDAY = date(2026, 11, 23)
SPANS = working_spans(8 * 60, 17 * 60, 12 * 60, 13 * 60)
SETTINGS = Settings("ADMIN", {"holiday": "HOL", "time_off": "VAC", "sick": "SCK"}, SPANS)


def item(day, start, end, code, label="x", hub="Hub"):
    return Item(MONDAY.replace(day=MONDAY.day + day), start * 60, end * 60, code, label, hub, "task")


class ReportMathTest(unittest.TestCase):
    def test_overlaps_share_each_minute(self) -> None:
        mix = split_day([item(0, 9, 11, "A"), item(0, 10, 12, "B")])
        self.assertEqual(mix, {"A": 90.0, "B": 90.0})

    def test_largest_remainder(self) -> None:
        self.assertEqual(scale({"A": 1, "B": 1, "C": 1}, 4), {"A": 2, "B": 1, "C": 1})
        self.assertEqual(scale({"A": 10}, 0), {})
        self.assertEqual(sum(scale({"A": 7, "B": 3, "C": 13}, 32).values()), 32)

    def test_a_week(self) -> None:
        report = week_report(MONDAY, [
            item(0, 9, 11, "A"), item(0, 10, 12, "B"),          # Monday: 3 h shared, lunch is free
            item(0, 12, 13, "A"),                               # at lunch: not counted
            item(1, 7, 9, "A"),                                 # Tuesday: 1 h inside the day
            item(2, 9, 10, "", hub="Reading"),                  # no code
        ], [(MONDAY, "Untimed", "Hub")], {date(2026, 11, 26): [Off("holiday", 0, "Thanksgiving")],
                                          date(2026, 11, 27): [Off("time_off", 240, "Errands")]}, SETTINGS)
        hours = {row["code"]: row["hours"] for row in report["rows"]}
        self.assertEqual(hours["A"], [1.5, 1.0, 0, 0, 0])
        self.assertEqual(hours["B"], [1.5, 0, 0, 0, 0])
        self.assertEqual(hours["HOL"], [0, 0, 0, 8.0, 0])
        self.assertEqual(hours["VAC"], [0, 0, 0, 0, 4.0])
        self.assertEqual(hours["ADMIN"], [5.0, 7.0, 8.0, 0, 4.0])
        self.assertEqual(report["totals"], [8.0] * 5)
        self.assertEqual(report["total"], 40.0)
        self.assertEqual([entry["reason"] for entry in report["not_counted"]], ["no time", "no time code"])
        self.assertIn("No time code: Reading.", report["warnings"])

    def test_no_codes_set(self) -> None:
        report = week_report(MONDAY, [], [], {MONDAY: [Off("sick", 0, "Sick")]}, Settings("", {}, SPANS))
        self.assertEqual({row["code"] for row in report["rows"]}, {"DEFAULT", "SICK"})
        self.assertEqual(len(report["warnings"]), 2)

    def test_pto_entries_carry_their_entry(self) -> None:
        # The Week edits and removes a whole entry from any of its days, so each day names it.
        entry = Off("time_off", 0, "Trip", 7, date(2026, 11, 20), date(2026, 11, 24))
        report = week_report(MONDAY, [], [], {MONDAY: [entry], MONDAY + timedelta(days=1): [entry],
                                              date(2026, 11, 26): [Off("holiday", 0, "Thanksgiving")]}, SETTINGS)
        self.assertEqual([(each["day"], each["id"], each["first"], each["last"]) for each in report["pto"]], [
            ("2026-11-23", 7, "2026-11-20", "2026-11-24"),
            ("2026-11-24", 7, "2026-11-20", "2026-11-24"),
            ("2026-11-26", None, "2026-11-26", "2026-11-26"),
        ])
        self.assertEqual({(each["start"], each["end"]) for each in report["pto"]}, {("", "")})

    def test_time_blocks_take_their_working_hours(self) -> None:
        # 11:00-15:00 is 3 working hours (lunch left out); two blocks on a day both count.
        report = week_report(MONDAY, [], [], {MONDAY: [Off("sick", 0, "Doctor", 3, MONDAY, MONDAY, 11 * 60, 15 * 60),
                                                       Off("time_off", 0, "Out", 4, MONDAY, MONDAY, 16 * 60, 17 * 60)]},
                             SETTINGS)
        hours = {row["code"]: row["hours"] for row in report["rows"]}
        self.assertEqual((hours["SCK"][0], hours["VAC"][0], hours["ADMIN"][0]), (3.0, 1.0, 4.0))
        self.assertEqual([(each["start"], each["end"], each["hours"]) for each in report["pto"]],
                         [("11:00", "15:00", 3.0), ("16:00", "17:00", 1.0)])

    def test_a_whole_day_leaves_a_time_block_no_hours(self) -> None:
        report = week_report(MONDAY, [], [], {MONDAY: [Off("time_off", 0, "Trip", 1),
                                                       Off("sick", 0, "Doctor", 2, MONDAY, MONDAY, 9 * 60, 10 * 60)]},
                             SETTINGS)
        self.assertEqual([each["hours"] for each in report["pto"]], [8.0, 0.0])
        self.assertEqual(report["totals"][0], 8.0)


class HolidaysTest(unittest.TestCase):
    def test_rules(self) -> None:
        self.assertEqual(parse_rule("4th Thu of Nov + 1").on(2026), date(2026, 11, 27))
        self.assertEqual(parse_rule("last Monday of May").on(2026), date(2026, 5, 25))
        self.assertEqual(parse_rule("July 4th").on(2026), date(2026, 7, 4))
        self.assertIsNone(parse_rule("2026-12-24").on(2027))
        for bad in ("", "Smarch 3", "Feb 30", "9th Mon of May", "2026-02-30"):
            with self.assertRaises(BadRule):
                parse_rule(bad)

    def test_observed(self) -> None:
        days, bad = holiday_days([("NY", "Jan 1"), ("Odd", "nonsense")], date(2027, 12, 1), date(2027, 12, 31))
        self.assertEqual((days, bad), ({date(2027, 12, 31): "NY"}, ["Odd: nonsense"]))
        days, _ = holiday_days([("July", "Jul 4")], date(2026, 7, 1), date(2026, 7, 31), observed=False)
        self.assertEqual(list(days), [date(2026, 7, 4)])


class TimeRepositoryTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name))
        migrate(self.db)
        self.notes = NoteRepository(self.db)
        self.time = TimeRepository(self.db)

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def hub(self, title, kind, code=""):
        note = self.notes.create(None, title)
        self.notes.set_kind(note["id"], kind)
        self.notes.set_time_code(note["id"], code) if kind != "resource" else None
        return note["id"]

    def test_settings(self) -> None:
        settings = self.time.settings()
        self.assertEqual(settings["settings"]["day_start"], "08:00")
        self.assertEqual(len(settings["holidays"]), 12)
        settings = self.time.set_settings({"default_code": " ADM ", "observed": False, "lunch_start": "",
                                           "lunch_end": ""})
        self.assertEqual((settings["settings"]["default_code"], settings["settings"]["observed"]), ("ADM", "0"))
        for bad in ({"nope": 1}, {"day_end": "07:00"}, {"lunch_start": "12:00"}, {"observed": "yes"}):
            with self.assertRaises(BadSetting):
                self.time.set_settings(bad)
        settings = self.time.add_time_off("sick", "2026-11-24", "", 2.5, "Dentist")
        self.assertEqual(settings["time_off"][0]["hours"], 2.5)

    def test_a_week_from_meetings_and_tasks(self) -> None:
        self.time.set_settings({"default_code": "ADM"})
        area = self.hub("Ops", "area", "OPS")
        project = self.hub("Move", "project")
        self.notes.set_area(project, area)
        own = self.hub("Budget", "project", "BUD")
        meetings = MeetingRepository(self.db)
        meetings.create(own, "Sync", "2026-11-23", "09:00", "10:00")
        meetings.create(own, "Quick", "2026-11-23", "15:00")                      # 30 min
        cancelled, _ = meetings.create(own, "Gone", "2026-11-23", "13:00", "14:00")
        meetings.set_cancelled(cancelled, True)
        tasks = TaskRepository(self.db)
        tasks.add_session(tasks.create(project, "Pack")["id"], "2026-11-24", "13:00", "15:00")
        report = self.time.week(date(2026, 11, 25))
        hours = {row["code"]: row["hours"] for row in report["rows"]}
        self.assertEqual(hours["BUD"][0], 1.5)
        self.assertEqual(hours["OPS"][1], 2.0)                                      # the area's code
        self.assertEqual(report["total"], 40.0)

    def test_a_week_names_each_day_offs_entry(self) -> None:
        self.time.add_time_off("time_off", "2026-11-20", "2026-11-24", 0, "Trip")
        entry_id = self.time.settings()["time_off"][0]["id"]
        self.time.add_time_off("sick", "2026-11-25", "", 4, "")
        sick_id = [each["id"] for each in self.time.settings()["time_off"] if each["kind"] == "sick"][0]
        pto = self.time.week(date(2026, 11, 23))["pto"]
        by_day = {each["day"]: each for each in pto}
        for day in ("2026-11-23", "2026-11-24"):
            self.assertEqual((by_day[day]["id"], by_day[day]["first"], by_day[day]["last"]),
                             (entry_id, "2026-11-20", "2026-11-24"))
        self.assertEqual((by_day["2026-11-25"]["id"], by_day["2026-11-25"]["first"], by_day["2026-11-25"]["last"],
                          by_day["2026-11-25"]["hours"]), (sick_id, "2026-11-25", "2026-11-25", 4.0))
        self.assertIsNone(by_day["2026-11-26"]["id"])                                # Thanksgiving, a holiday
        self.assertEqual(by_day["2026-11-26"]["first"], "2026-11-26")


class TimeBlockTest(unittest.TestCase):
    """Sick and Time Off dropped on a time of the Week (073-week-time-blocks)."""

    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Database.in_folder(Path(self.tmp.name))
        migrate(self.db)
        self.time = TimeRepository(self.db)

    def tearDown(self) -> None:
        self.db.close()
        self.tmp.cleanup()

    def test_a_block_is_added_with_its_working_hours(self) -> None:
        answer = self.time.add_time_off("sick", "2026-11-23", "", 8, "doctor", "11:00", "15:00")
        off = answer["off"]
        self.assertEqual((off["kind"], off["first"], off["last"], off["hours"], off["note"], off["start"], off["end"]),
                         ("sick", "2026-11-23", "2026-11-23", 3.0, "doctor", "11:00", "15:00"))
        self.assertIn(off, answer["time_off"])
        self.assertEqual(self.time.add_time_off("time_off", "2026-11-24", "2026-11-24", 0, "", "15:00", "17:00")
                         ["off"]["hours"], 2.0)

    def test_untimed_rows_say_so(self) -> None:
        off = self.time.add_time_off("time_off", "2026-11-23", "2026-11-24")["off"]
        self.assertEqual((off["start"], off["end"], off["hours"]), ("", "", 0))

    def test_bad_blocks_are_refused(self) -> None:
        for start, end, last in (("15:00", "", ""), ("", "15:00", ""), ("15:00", "14:00", ""), ("15:00", "15:00", ""),
                                 ("9:00", "10:00", ""), ("14:00", "15:00", "2026-11-24")):
            with self.assertRaises(ValueError, msg=(start, end, last)):
                self.time.add_time_off("sick", "2026-11-23", last, 0, "", start, end)
        for day in ("2026-11-28", "2026-11-26"):                     # a Saturday, Thanksgiving
            with self.assertRaisesRegex(BadSetting, "That's not a working day"):
                self.time.add_time_off("sick", day, "", 0, "", "14:00", "15:00")
        self.assertEqual(self.time.settings()["time_off"], [])

    def test_a_block_moves_and_its_end_changes(self) -> None:
        entry = self.time.add_time_off("sick", "2026-11-23", "", 0, "", "14:00", "17:00")["off"]["id"]
        off = self.time.move_time_off(entry, "2026-11-23", "14:00", "15:30")["off"]
        self.assertEqual((off["start"], off["end"], off["hours"]), ("14:00", "15:30", 1.5))
        off = self.time.move_time_off(entry, "2026-11-24", "10:00", "11:30")["off"]
        self.assertEqual((off["first"], off["last"], off["start"], off["end"]), ("2026-11-24", "2026-11-24", "10:00", "11:30"))
        with self.assertRaisesRegex(BadSetting, "That's not a working day"):
            self.time.move_time_off(entry, "2026-11-29", "10:00", "11:00")
        with self.assertRaises(ValueError):
            self.time.move_time_off(entry, "2026-11-24", "11:00", "10:00")

    def test_only_a_block_moves(self) -> None:
        whole = self.time.add_time_off("time_off", "2026-11-23")["off"]["id"]
        run = self.time.add_time_off("time_off", "2026-11-23", "2026-11-25", 4)["off"]["id"]
        for entry in (whole, run):
            with self.assertRaises(NotATimeBlock):
                self.time.move_time_off(entry, "2026-11-24", "10:00", "11:00")
        with self.assertRaises(NoSuchEntry):
            self.time.move_time_off(999, "2026-11-24", "10:00", "11:00")

    def test_update_makes_an_entry_timed_or_untimed(self) -> None:
        entry = self.time.add_time_off("time_off", "2026-11-23")["off"]["id"]
        off = self.time.update_time_off(entry, "sick", "2026-11-24", "", 0, "dentist", "09:00", "10:00")["off"]
        self.assertEqual((off["id"], off["kind"], off["first"], off["start"], off["end"], off["hours"], off["note"]),
                         (entry, "sick", "2026-11-24", "09:00", "10:00", 1.0, "dentist"))
        off = self.time.update_time_off(entry, "sick", "2026-11-24", "2026-11-25", 2)["off"]
        self.assertEqual((off["start"], off["end"], off["last"], off["hours"]), ("", "", "2026-11-25", 2.0))
        with self.assertRaises(NoSuchEntry):
            self.time.update_time_off(999, "sick", "2026-11-24")

    def test_the_week_shows_blocks_and_counts_their_hours(self) -> None:
        self.time.set_settings({"default_code": "ADM", "sick_code": "SCK", "time_off_code": "VAC"})
        self.time.add_time_off("time_off", "2026-11-25", "", 0, "", "15:00", "17:00")
        self.time.add_time_off("sick", "2026-11-24", "", 0, "", "09:00", "10:00")
        self.time.add_time_off("time_off", "2026-11-24", "", 0, "", "14:00", "16:00")
        self.time.add_time_off("time_off", "2026-11-23")
        report = self.time.week(date(2026, 11, 23))
        hours = {row["code"]: row["hours"] for row in report["rows"]}
        self.assertEqual(hours["VAC"], [8.0, 2.0, 2.0, 0, 0])
        self.assertEqual(hours["SCK"], [0, 1.0, 0, 0, 0])
        self.assertEqual([(each["day"], each["kind"], each["start"], each["end"]) for each in report["pto"]
                          if each["kind"] != "holiday"],
                         [("2026-11-23", "time_off", "", ""), ("2026-11-24", "sick", "09:00", "10:00"),
                          ("2026-11-24", "time_off", "14:00", "16:00"), ("2026-11-25", "time_off", "15:00", "17:00")])

    def test_the_report_follows_a_changed_working_day(self) -> None:
        self.time.add_time_off("sick", "2026-11-23", "", 0, "", "15:00", "17:00")
        self.time.set_settings({"day_end": "16:00"})
        self.assertEqual(self.time.week(date(2026, 11, 23))["pto"][0]["hours"], 1.0)

    def test_a_block_is_never_a_whole_day_off(self) -> None:
        self.time.add_time_off("sick", "2026-11-23", "", 0, "", "12:00", "13:00")   # all lunch: 0 minutes
        self.time.add_time_off("time_off", "2026-11-25")
        with self.db.reading() as conn:
            self.assertEqual(whole_days_off(conn), {date(2026, 11, 25)})


if __name__ == "__main__":
    unittest.main()
