"""The pure half of full-text search (paradigm/notes/search_text.py)."""
import unittest

from paradigm.notes.search_text import (MAX_LINE, hit_line, holds_all, long_words, marks_in, match_expression,
                                        query_words, short_words)


class QueryWordsTest(unittest.TestCase):
    def test_words_split_on_spaces_and_repeats_go(self) -> None:
        self.assertEqual(query_words("  rollback  old_dw Rollback\tab "), ["rollback", "old_dw", "ab"])
        self.assertEqual(query_words(""), [])

    def test_long_and_short_words(self) -> None:
        words = ["ab", "fiscal", "x", "dw_"]
        self.assertEqual(long_words(words), ["fiscal", "dw_"])
        self.assertEqual(short_words(words), ["ab", "x"])

    def test_the_match_expression_quotes_each_long_word(self) -> None:
        self.assertEqual(match_expression(["fiscal", "ab", 'say"hi']), '"fiscal" "say""hi"')
        self.assertEqual(match_expression(["OR", "NOT"]), '"NOT"')
        self.assertIsNone(match_expression(["ab", "c"]))
        self.assertIsNone(match_expression([]))

    def test_holds_all_ignores_case_and_matches_inside_words(self) -> None:
        self.assertTrue(holds_all("Check FISCAL_PERIOD here", ["fiscal_per", "he"]))
        self.assertFalse(holds_all("Check fiscal", ["fiscal", "zz"]))
        self.assertTrue(holds_all("anything", []))


class HitLineTest(unittest.TestCase):
    def test_the_first_line_holding_every_word(self) -> None:
        text = "rollback first\nnothing\nold_dw and Rollback\nrollback old_dw again"
        self.assertEqual(hit_line(text, ["rollback", "old_dw"]), (2, "old_dw and Rollback", [[0, 6], [11, 19]]))

    def test_else_the_first_line_holding_any(self) -> None:
        text = "intro\nthe old_dw\nthen rollback"
        self.assertEqual(hit_line(text, ["rollback", "old_dw"]), (1, "the old_dw", [[4, 10]]))

    def test_no_line_holds_a_word_gives_the_first(self) -> None:
        self.assertEqual(hit_line("one\ntwo", ["zzz"]), (0, "one", []))

    def test_marks_cover_every_occurrence_with_overlaps_joined(self) -> None:
        self.assertEqual(marks_in("Fiscal fiscal_period", ["fiscal", "cal_p"]), [[0, 6], [7, 15]])
        self.assertEqual(marks_in("abcabc", ["abc"]), [[0, 3], [3, 6]])

    def test_a_long_line_is_cut_around_its_first_mark(self) -> None:
        line = "x" * 1000 + " rollback " + "y" * 1000
        number, text, marks = hit_line(line, ["rollback"])
        self.assertEqual((number, len(text)), (0, MAX_LINE))
        start, end = marks[0]
        self.assertEqual(text[start:end], "rollback")
        self.assertEqual(start, 100)

    def test_a_long_line_with_the_mark_near_the_end_keeps_its_last_400(self) -> None:
        line = "x" * 1000 + " rollback"
        _, text, marks = hit_line(line, ["rollback"])
        self.assertEqual(text, line[-MAX_LINE:])
        self.assertEqual(text[marks[0][0]:marks[0][1]], "rollback")

    def test_a_mark_cut_by_the_window_is_clipped(self) -> None:
        line = "rollback " + "z" * 500 + "rollback"
        _, text, marks = hit_line(line, ["rollback"])
        self.assertEqual(text, line[:MAX_LINE])
        self.assertEqual(marks, [[0, 8]])


if __name__ == "__main__":
    unittest.main()
