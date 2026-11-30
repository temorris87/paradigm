"""The paste grammar (082-gantt-paste): story lines, keys in any case, steps, waits, problems
and limits. Pure: no server."""
import unittest

from paradigm.notes.schedule import BadSchedule
from paradigm.notes.story_paste import MAX_PASTE_CHARS, parse_paste

STEPS = ["Build", "Test"]

SAMPLE = """## US1 · Start a return
As a buyer, I want to start a return, so that I get my money back.
Criteria:
- The form opens from an order
- Note: it works on a phone
Build: 5 d · Ben Ortiz
Test: 2 d · QA
Waits for: —

## US2 · Choose items
Story: As a buyer, I want to pick the items.
Acceptance criteria: Only items on the order
- Quantities up to what was bought
build:4 days, Dev 2
Waits for: US1
"""


def parse(text, steps=STEPS):
    return parse_paste(text, steps)


class StoryLineTest(unittest.TestCase):
    def test_a_block_has_its_parts(self) -> None:
        parsed = parse(SAMPLE)
        self.assertEqual(parsed.problems, [])
        first, second = parsed.blocks
        self.assertEqual((first.line, first.code, first.title), (1, "US1", "Start a return"))
        self.assertEqual(first.story_text, "As a buyer, I want to start a return, so that I get my money back.")
        self.assertEqual(first.criteria, "- The form opens from an order\n- Note: it works on a phone")
        self.assertEqual(first.steps, {"Build": (5, "Ben Ortiz"), "Test": (2, "QA")})
        self.assertEqual((first.waits, first.step_lines), ([], {"Build": 6, "Test": 7}))
        self.assertEqual(second.story_text, "As a buyer, I want to pick the items.")
        self.assertEqual(second.criteria, "Only items on the order\n- Quantities up to what was bought")
        self.assertEqual((second.steps, second.waits, second.waits_line), ({"Build": (4, "Dev 2")}, ["US1"], 15))

    def test_separators_on_the_story_line(self) -> None:
        for line in ("## US1 · Start a return", "# US1 - Start a return", "### US1: Start a return",
                     "## US1 Start a return", "## US1 – Start a return", "## US1—Start a return",
                     "## US1. Start a return", "##US1:Start a return"):
            block = parse(line).blocks[0]
            self.assertEqual((block.code, block.title), ("US1", "Start a return"), line)
        block = parse("## AB-12 Partial refunds").blocks[0]
        self.assertEqual((block.code, block.title), ("AB-12", "Partial refunds"))
        self.assertEqual(parse("## US1 .NET upgrade").blocks[0].title, ".NET upgrade")

    def test_four_hashes_are_text(self) -> None:
        block = parse("## US1 · A\n#### Not a story").blocks[0]
        self.assertEqual(block.story_text, "#### Not a story")

    def test_windows_line_endings_read_the_same(self) -> None:
        unix, windows, old_mac = parse(SAMPLE), parse(SAMPLE.replace("\n", "\r\n")), parse(SAMPLE.replace("\n", "\r"))
        self.assertEqual(unix, windows)
        self.assertEqual(unix, old_mac)


class StepLineTest(unittest.TestCase):
    def block(self, *lines):
        parsed = parse("\n".join(("## US6 · Refund",) + lines))
        return parsed.blocks[0], [each.message for each in parsed.problems]

    def test_step_values(self) -> None:
        block, problems = self.block("BUILD : 5", "test: 0 d")
        self.assertEqual((block.steps, problems), ({"Build": (5, ""), "Test": (0, "")}, []))
        for value, who in (("5 d · Ben Ortiz", "Ben Ortiz"), ("5 days, QA", "QA"), ("5 day / QA", "QA"),
                           ("5 d by Ben", "Ben"), ("5 Dev 2", "Dev 2"), ("5d - You", "You"), ("5 Dave", "Dave")):
            self.assertEqual(self.block("Build: " + value)[0].steps["Build"], (5, who), value)

    def test_bad_days(self) -> None:
        for value in ("three d", "261 d", "-1 d", "5x", ""):
            block, problems = self.block("Build: " + value, "Test: 1 d · QA")
            self.assertEqual(block.steps, {"Test": (1, "QA")}, value)
            self.assertEqual(problems, ['US6 · Build: "{}": days must be a whole number from 0 to 260'.format(value)])

    def test_a_step_given_twice(self) -> None:
        block, problems = self.block("Build: 2 d", "build: 3 d")
        self.assertEqual((block.steps, problems), ({"Build": (2, "")}, ["US6 · Build is given twice: the second is left out"]))

    def test_an_unknown_step_and_ordinary_colons(self) -> None:
        block, problems = self.block("Criteria:", "- Refund: within 2 days", "Deploy: 2 d · Ben", "See: 3 things")
        self.assertEqual(problems, ['US6 · Deploy: there is no step "Deploy" in this plan (Build, Test)'])
        self.assertEqual(block.criteria, "- Refund: within 2 days\nSee: 3 things")

    def test_waits(self) -> None:
        for value, waits in (("US1, US2", ["US1", "US2"]), ("US1 us1 US3", ["US1", "US3"]), ("none", []), ("-", []),
                             ("", [])):
            self.assertEqual(self.block("Waits on: " + value)[0].waits, waits, value)


class ProblemTest(unittest.TestCase):
    def test_block_problems_leave_the_block_out(self) -> None:
        text = "\n".join(["Intro text", "", "## US1", "Build: 2 d", "## US5 · A", "## us5 · B",
                          "## " + "X" * 21 + " · Long ID", "## US7 · " + "t" * 501, "## US8 · Kept"])
        parsed = parse(text)
        self.assertEqual([each.title for each in parsed.blocks], ["A", "Kept"])
        self.assertEqual([(each.line, each.code, each.message) for each in parsed.problems], [
            (1, "", "Line 1: text before the first story (## US1 · Title) is left out"),
            (3, "US1", "Line 3: a story starts with ## US1 · Title"),
            (6, "US5", "US5 is given twice: the second is left out"),
            (7, "X" * 21, "{} · A story's ID must be one line of at most 20 characters: the story is left "
                          "out".format("X" * 21)),
            (8, "US7", "US7 · A task can be at most 500 characters: the story is left out")])

    def test_limits(self) -> None:
        with self.assertRaisesRegex(BadSchedule, "^A paste is at most 200000 characters$"):
            parse("x" * (MAX_PASTE_CHARS + 1))
        with self.assertRaisesRegex(BadSchedule, "^At most 200 stories in one paste$"):
            parse("\n".join("## US{} · S".format(n) for n in range(201)))
        self.assertEqual(len(parse("\n".join("## US{} · S".format(n) for n in range(200))).blocks), 200)
        with self.assertRaisesRegex(BadSchedule, "^text must be text$"):
            parse(None)

    def test_too_much_story_text(self) -> None:
        parsed = parse("## US1 · A\n" + "x" * 20001 + "\n## US2 · B")
        self.assertEqual([each.code for each in parsed.blocks], ["US2"])
        self.assertIn("US1 · A story's text must be text of at most 20000 characters", parsed.problems[0].message)

    def test_empty(self) -> None:
        self.assertEqual((parse("").blocks, parse("").problems), ([], []))


if __name__ == "__main__":
    unittest.main()
