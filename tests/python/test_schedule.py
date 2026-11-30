"""The pure Gantt scheduler: queues (one step at a time per worker), capacity, Afters, working days,
days off, phase spans, story loops."""
import unittest
from datetime import date

from paradigm.notes.schedule import (BadSchedule, Piece, clean_plan_days, clean_role_name, loop_path, phase_spans,
                                     schedule, stretched, work_out, would_loop)

MON_23 = date(2026, 11, 23)
BUILD = 1


def d(day: int, month: int = 11) -> date:
    return date(2026, month, day)


class WorkOutTest(unittest.TestCase):
    def test_two_workers_run_side_by_side(self) -> None:
        dates = work_out([Piece(1, BUILD, 3), Piece(2, BUILD, 8, worker="person:7")], {BUILD: MON_23})
        self.assertEqual(dates[1], (d(23), d(25)))
        self.assertEqual(dates[2], (d(23), d(2, 12)))     # through the weekend of 28-29 Nov

    def test_a_phase_starting_on_a_weekend_starts_its_tasks_on_monday(self) -> None:
        self.assertEqual(work_out([Piece(1, BUILD, 1)], {BUILD: d(21)})[1], (d(23), d(23)))

    def test_after_starts_the_working_day_after_it_ends(self) -> None:
        dates = work_out([Piece(2, BUILD, 4, after_ids=(1,)), Piece(1, BUILD, 3)], {BUILD: MON_23})
        self.assertEqual(dates[2], (d(26), d(1, 12)))

    def test_several_afters_start_after_the_latest(self) -> None:
        pieces = [Piece(1, BUILD, 3), Piece(2, BUILD, 5, worker="role:1"), Piece(3, BUILD, 1, after_ids=(1, 2, 99))]
        self.assertEqual(work_out(pieces, {BUILD: MON_23})[3], (d(30), d(30)))

    def test_holidays_count_for_everyone_and_days_off_only_for_you(self) -> None:
        pieces = [Piece(1, BUILD, 5, mine=True), Piece(2, BUILD, 5, mine=False, worker="person:7")]
        dates = work_out(pieces, {BUILD: d(30)}, holidays={d(1, 12)}, days_off={d(4, 12)})
        self.assertEqual(dates[1], (d(30), d(8, 12)))     # skips the holiday and the day off
        self.assertEqual(dates[2], (d(30), d(7, 12)))     # skips only the holiday

    def test_a_done_task_keeps_its_dates_and_still_leads(self) -> None:
        pieces = [Piece(1, BUILD, 3, done=True, start="2026-11-16", end="2026-11-17"), Piece(2, BUILD, 1, after_ids=(1,))]
        dates = work_out(pieces, {BUILD: MON_23})
        self.assertEqual(dates[1], (d(16), d(17)))
        self.assertEqual(dates[2], (d(18), d(18)))

    def test_an_after_that_is_not_here_or_a_stored_loop_is_survived(self) -> None:
        dates = work_out([Piece(1, BUILD, 1, after_ids=(99,))], {BUILD: MON_23})
        self.assertEqual(dates[1], (d(23), d(23)))
        dates = work_out([Piece(1, BUILD, 1, after_ids=(2,)), Piece(2, BUILD, 1, after_ids=(1,))], {BUILD: MON_23})
        self.assertEqual(set(dates), {1, 2})


BEN = "person:7"


def ben(task_id: int, days: int, rank: int = 0, **more) -> Piece:
    return Piece(task_id, BUILD, days, mine=False, worker=BEN, rank=(rank, 0, task_id), **more)


class QueueTest(unittest.TestCase):
    def test_one_worker_works_one_step_at_a_time(self) -> None:
        worked = schedule([ben(1, 5, rank=1), ben(2, 4, rank=2)], {BUILD: MON_23})
        self.assertEqual(worked.tasks[1], (d(23), d(27)))
        self.assertEqual(worked.tasks[2], (d(30), d(3, 12)))
        self.assertEqual(worked.ready, {2: d(23)})     # waited in the queue from the phase's start

    def test_priority_order_beats_the_list_order(self) -> None:
        dates = work_out([ben(1, 5, rank=2), ben(2, 4, rank=1)], {BUILD: MON_23})
        self.assertEqual(dates[2], (d(23), d(26)))
        self.assertEqual(dates[1], (d(27), d(3, 12)))

    def test_a_ready_step_goes_before_a_better_one_still_waiting_for_its_afters(self) -> None:
        # Ben's best step waits for Dev 2's 3 days; his other one is ready now, so he takes it.
        pieces = [Piece(1, BUILD, 3, worker="role:2"), ben(2, 2, rank=1, after_ids=(1,)), ben(3, 2, rank=2)]
        dates = work_out(pieces, {BUILD: MON_23})
        self.assertEqual(dates[3], (d(23), d(24)))
        self.assertEqual(dates[2], (d(26), d(27)))

    def test_with_none_ready_the_worker_waits_for_the_first(self) -> None:
        pieces = [Piece(1, BUILD, 3, worker="role:2"), ben(2, 2, after_ids=(1,))]
        ready = {}
        dates = work_out(pieces, {BUILD: MON_23}, ready=ready)
        self.assertEqual(dates[2], (d(26), d(27)))
        self.assertEqual(ready, {})                    # it never waited for Ben

    def test_a_later_test_waits_for_the_earlier_test_of_the_same_worker(self) -> None:
        qa = "role:3"
        pieces = [ben(1, 5, rank=1), Piece(2, BUILD, 2, after_ids=(1,), worker=qa, rank=(1, 1, 2)),
                  ben(3, 1, rank=2), Piece(4, BUILD, 2, after_ids=(3,), worker=qa, rank=(2, 1, 4))]
        worked = schedule(pieces, {BUILD: MON_23})
        self.assertEqual(worked.tasks[3], (d(30), d(30)))
        self.assertEqual(worked.tasks[2], (d(30), d(1, 12)))
        self.assertEqual(worked.tasks[4], (d(2, 12), d(3, 12)))
        self.assertEqual(worked.ready[4], d(1, 12))

    def test_capacity_stretches_and_rounds_up(self) -> None:
        self.assertEqual((stretched(1, 30), stretched(5, 50), stretched(4, 100), stretched(3, 99)), (4, 10, 4, 4))
        dates = work_out([ben(1, 5, capacity=50), ben(2, 1, rank=1, capacity=30)], {BUILD: MON_23})
        self.assertEqual(dates[1], (d(23), d(4, 12)))   # 10 working days
        self.assertEqual(dates[2], (d(7, 12), d(10, 12)))

    def test_done_steps_keep_their_dates_and_hold_no_queue(self) -> None:
        pieces = [ben(1, 5, done=True, start="2026-11-23", end="2026-12-04"), ben(2, 2, rank=1)]
        dates = work_out(pieces, {BUILD: MON_23})
        self.assertEqual(dates[1], (d(23), d(4, 12)))
        self.assertEqual(dates[2], (d(23), d(24)))

    def test_a_stored_loop_goes_best_ranked_first(self) -> None:
        pieces = [ben(1, 1, rank=2, after_ids=(2,)), ben(2, 1, rank=1, after_ids=(1,))]
        dates = work_out(pieces, {BUILD: MON_23})
        self.assertEqual(dates[2], (d(23), d(23)))
        self.assertEqual(dates[1], (d(24), d(24)))

    def test_a_filled_roles_step_shares_its_persons_queue(self) -> None:
        # reschedule_project gives a filled role's step its person's worker, so it queues with them.
        role_step = Piece(2, BUILD, 2, mine=False, worker=BEN, rank=(2, 0, 2))
        dates = work_out([ben(1, 3, rank=1), role_step], {BUILD: MON_23})
        self.assertEqual(dates[2], (d(26), d(27)))


class SpansTest(unittest.TestCase):
    def test_a_phase_covers_its_open_tasks(self) -> None:
        pieces = [Piece(1, BUILD, 3), Piece(2, BUILD, 5, after_ids=(1,)), Piece(3, BUILD, 20, done=True,
                                                                          start="2026-11-02", end="2026-11-27")]
        worked = schedule(pieces, {BUILD: MON_23, 2: d(1, 12)})
        self.assertEqual(worked.phases, {BUILD: (d(23), d(2, 12))})    # the done task and phase 2 left alone

    def test_a_phase_start_pulled_earlier_takes_its_free_tasks_with_it(self) -> None:
        # Task 2 in phase 2 follows task 1, which ends before phase 2 starts.
        pieces = [Piece(1, BUILD, 1), Piece(2, 2, 1, after_ids=(1,)), Piece(3, 2, 1, worker="person:7")]
        worked = schedule(pieces, {BUILD: MON_23, 2: d(30)})
        self.assertEqual(worked.tasks[2], (d(24), d(24)))
        self.assertEqual(worked.tasks[3], (d(24), d(24)))
        self.assertEqual(worked.phases[2], (d(24), d(24)))

    def test_a_queue_wait_never_pushes_a_phase_start_later(self) -> None:
        # Ben's Build in phase 2 waits for his Build in phase 1: phase 2 still starts on its own day.
        pieces = [Piece(1, BUILD, 5, worker="person:7", rank=(1, 0, 1)),
                  Piece(2, 2, 3, worker="person:7", rank=(2, 0, 2))]
        worked = schedule(pieces, {BUILD: MON_23, 2: MON_23})
        self.assertEqual(worked.tasks[2], (d(30), d(2, 12)))
        self.assertEqual(worked.ready, {2: MON_23})
        self.assertEqual(worked.phases[2], (MON_23, d(2, 12)))
        # With the wait gone, the step goes back to the phase's start.
        alone = schedule(pieces[1:], {2: worked.phases[2][0]})
        self.assertEqual(alone.tasks[2], (MON_23, d(25)))

    def test_phase_spans_skip_done_pieces(self) -> None:
        pieces = [Piece(1, BUILD, 1, done=True)]
        self.assertEqual(phase_spans(pieces, {1: (d(23), d(23))}), {})


class CleaningTest(unittest.TestCase):
    def test_loops_over_the_waits_graph(self) -> None:
        waits = {2: [1], 3: [2], 4: [1, 3]}
        self.assertTrue(would_loop(waits, 1, [3]))
        self.assertTrue(would_loop(waits, 1, [5, 4]))
        self.assertTrue(would_loop(waits, 1, [1]))
        self.assertFalse(would_loop(waits, 3, [1]))
        self.assertFalse(would_loop(waits, 1, []))
        self.assertEqual(loop_path(waits, 1, [3]), [1, 3, 2, 1])
        self.assertEqual(loop_path(waits, 1, [1]), [1, 1])
        self.assertIsNone(loop_path(waits, 4, [2]))

    def test_lengths_and_role_names(self) -> None:
        self.assertEqual(clean_plan_days(260), 260)
        for bad in (0, 261, 1.5, True, "3", None):
            with self.assertRaises(BadSchedule):
                clean_plan_days(bad)
        # A story's step may be 0: it then has no task.
        self.assertEqual(clean_plan_days(0, allow_zero=True), 0)
        for bad in (-1, 261, False):
            with self.assertRaises(BadSchedule):
                clean_plan_days(bad, allow_zero=True)
        self.assertEqual(clean_role_name("  Dev   1 "), "Dev 1")
        for bad in ("", "  ", None, "x" * 101, "a\x00b"):
            with self.assertRaises(BadSchedule):
                clean_role_name(bad)


if __name__ == "__main__":
    unittest.main()
