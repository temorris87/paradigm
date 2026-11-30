"""Sick and Time Off as time blocks on the Week, over HTTP (073-week-time-blocks): add with a
start and an end, move, update, and the week's pto rows with their times. Sample data only."""
import unittest

from helpers import RunningServer


class TimeBlocksApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.running = RunningServer()

    def tearDown(self) -> None:
        self.running.close()

    def post(self, path, payload, status=200):
        got, body = self.running.post_json(path, payload)
        self.assertEqual(got, status, body)
        return body

    def test_drop_move_and_resize(self) -> None:
        off = self.post("/api/time/off/add", {"kind": "sick", "first": "2026-11-23", "hours": 8,
                                              "start": "14:00", "end": "17:00"})["off"]
        self.assertEqual((off["hours"], off["start"], off["end"]), (3.0, "14:00", "17:00"))
        moved = self.post("/api/time/off/move", {"id": off["id"], "day": "2026-11-23", "start": "14:00",
                                                 "end": "15:30"})["off"]
        self.assertEqual(moved, {"id": off["id"], "kind": "sick", "first": "2026-11-23", "last": "2026-11-23",
                                 "hours": 1.5, "note": "", "start": "14:00", "end": "15:30"})
        self.post("/api/time/off/move", {"id": off["id"], "day": "2026-11-24", "start": "10:00", "end": "11:30"})
        _, week = self.running.get_json("/api/time/week?monday=2026-11-23")
        self.assertEqual([(each["day"], each["start"], each["end"], each["hours"]) for each in week["pto"]
                          if each["kind"] == "sick"], [("2026-11-24", "10:00", "11:30", 1.5)])
        _, settings = self.running.get_json("/api/time/settings")
        self.assertEqual((settings["time_off"][0]["start"], settings["time_off"][0]["end"]), ("10:00", "11:30"))

    def test_refusals(self) -> None:
        for payload in ({"kind": "sick", "first": "2026-11-23", "start": "14:00"},
                        {"kind": "sick", "first": "2026-11-23", "end": "14:00"},
                        {"kind": "sick", "first": "2026-11-23", "start": "15:00", "end": "14:00"},
                        {"kind": "sick", "first": "2026-11-23", "last": "2026-11-24", "start": "14:00", "end": "15:00"},
                        {"kind": "nap", "first": "2026-11-23", "start": "14:00", "end": "15:00"}):
            self.post("/api/time/off/add", payload, 400)
        body = self.post("/api/time/off/add", {"kind": "sick", "first": "2026-11-28", "start": "14:00", "end": "15:00"},
                         400)
        self.assertEqual(body["error"], "That's not a working day")
        whole = self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-11-23"})["off"]["id"]
        self.post("/api/time/off/move", {"id": whole, "day": "2026-11-24", "start": "10:00", "end": "11:00"}, 409)
        self.post("/api/time/off/move", {"id": 999, "day": "2026-11-24", "start": "10:00", "end": "11:00"}, 404)
        self.post("/api/time/off/move", {"id": whole, "day": "nope", "start": "10:00", "end": "11:00"}, 400)
        # A whole day off takes no block (it would log a 0 h line); a part day off still does.
        block = self.post("/api/time/off/add", {"kind": "sick", "first": "2026-11-24", "start": "09:00", "end": "10:00"})
        for path, payload in (("/api/time/off/add", {"kind": "time_off", "first": "2026-11-23", "start": "15:00",
                                                     "end": "17:00"}),
                              ("/api/time/off/move", {"id": block["off"]["id"], "day": "2026-11-23", "start": "15:00",
                                                      "end": "17:00"})):
            self.assertEqual(self.post(path, payload, 400)["error"], "That's already a whole day off")
        self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-11-25", "hours": 4})
        self.post("/api/time/off/add", {"kind": "sick", "first": "2026-11-25", "start": "09:00", "end": "10:00"})

    def test_whole_day_over_a_block(self) -> None:
        # The reverse order: a block first, then a whole day over it, would leave the block 0 h.
        block = self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-12-04", "start": "15:00",
                                                "end": "17:00"})["off"]["id"]
        for payload in ({"kind": "time_off", "first": "2026-12-04"},
                        {"kind": "sick", "first": "2026-12-03", "last": "2026-12-07"},
                        {"kind": "time_off", "first": "2026-12-04", "hours": 8}):
            self.assertEqual(self.post("/api/time/off/add", payload, 400)["error"],
                             "Fri Dec 4 has a time block: move or remove it first")
        # A part day still goes with it, and the block itself can be edited in place.
        self.post("/api/time/off/add", {"kind": "sick", "first": "2026-12-04", "hours": 2})
        self.post("/api/time/off/update", {"id": block, "kind": "sick", "first": "2026-12-04", "start": "14:00",
                                           "end": "17:00"})
        # The block edited into a whole day is not refused by its own old times.
        off = self.post("/api/time/off/update", {"id": block, "kind": "sick", "first": "2026-12-04"})["off"]
        self.assertEqual((off["start"], off["hours"]), ("", 0.0))

    def test_part_day_that_fills_the_day_takes_no_block(self) -> None:
        # The working day is 8 h (8 to 5 less lunch), so 8 h untimed is the whole day.
        self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-11-23", "hours": 8})
        self.assertEqual(self.post("/api/time/off/add", {"kind": "sick", "first": "2026-11-23", "start": "15:00",
                                                         "end": "17:00"}, 400)["error"],
                         "That's already a whole day off")
        self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-11-24", "hours": 7.5})
        self.post("/api/time/off/add", {"kind": "sick", "first": "2026-11-24", "start": "16:30", "end": "17:00"})

    def test_update(self) -> None:
        entry = self.post("/api/time/off/add", {"kind": "time_off", "first": "2026-11-23"})["off"]["id"]
        off = self.post("/api/time/off/update", {"id": entry, "kind": "sick", "first": "2026-11-24", "note": "doctor",
                                                 "start": "09:00", "end": "10:30"})["off"]
        self.assertEqual((off["id"], off["kind"], off["hours"], off["note"], off["start"]),
                         (entry, "sick", 1.5, "doctor", "09:00"))
        self.post("/api/time/off/update", {"id": 999, "kind": "sick", "first": "2026-11-24"}, 404)
        self.post("/api/time/off/update", {"id": entry, "kind": "sick", "first": "2026-11-24", "start": "09:00"}, 400)


if __name__ == "__main__":
    unittest.main()
