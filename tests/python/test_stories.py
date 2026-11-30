"""A story's pure fields and a project's step list (076-gantt-stories)."""
import unittest

from paradigm.notes.schedule import BadSchedule
from paradigm.notes.stories import (clean_code, clean_steps, clean_story_text, find_step, loop_message, next_code,
                                    steps_from_text, steps_to_text)


class StoryFieldsTest(unittest.TestCase):
    def test_next_code_is_one_past_the_highest_us_number(self) -> None:
        self.assertEqual(next_code([]), "US1")
        self.assertEqual(next_code(["US1", "US7", "Login", "US3"]), "US8")
        self.assertEqual(next_code(["US2a", "X9"]), "US1")

    def test_codes_and_texts(self) -> None:
        self.assertEqual(clean_code("  US 9 "), "US 9")
        self.assertEqual(clean_code("US\n9"), "US 9")
        for bad in ("", "  ", None, "x" * 21, "a\x00b"):
            with self.assertRaises(BadSchedule):
                clean_code(bad)
        self.assertEqual(clean_story_text(None), "")
        self.assertEqual(clean_story_text("As a user\r\nI want "), "As a user\nI want")
        with self.assertRaises(BadSchedule):
            clean_story_text(3)

    def test_loop_message_names_the_stories(self) -> None:
        self.assertEqual(loop_message([1, 2, 1], {1: "US1", 2: "US2"}),
                         "That would make a loop: US1 waits for US2, which waits for US1")


class StepListTest(unittest.TestCase):
    def test_the_default_is_build_then_test(self) -> None:
        self.assertEqual(steps_from_text(None), ["Build", "Test"])
        self.assertEqual(steps_from_text("Design\nBuild\n"), ["Design", "Build"])
        self.assertEqual(steps_to_text(["Design", "Build"]), "Design\nBuild")

    def test_clean_steps(self) -> None:
        self.assertEqual(clean_steps([" Design ", "Build"]), ["Design", "Build"])
        for bad in ([], None, ["Build", "build"], [" "], ["x" * 41], ["S{}".format(n) for n in range(13)], [3]):
            with self.assertRaises(BadSchedule):
                clean_steps(bad)
        self.assertEqual(len(clean_steps(["S{}".format(n) for n in range(12)])), 12)

    def test_find_step_in_any_case(self) -> None:
        self.assertEqual(find_step(["Build", "Test"], " test"), "Test")
        self.assertIsNone(find_step(["Build"], "Review"))
        self.assertIsNone(find_step(["Build"], None))


if __name__ == "__main__":
    unittest.main()
