// Soft wrap at word breaks (108): editor/text-layout.js rowBreaks, the one rule that cuts rows,
// and the rows the engine counts for a line (textRows, with an insert cursor's cell).
import { lineRows, rowBreaks, rowIndexOf, textRows } from "../../static/js/editor/text-layout.js";
import { Vim } from "../../static/js/editor/vim.js";
import { assertEqual, test } from "./harness.js";
import { type } from "./editor-helpers.js";

/** "the rows | as | text" */
function cut(text, width) {
  return rowBreaks(text, width).map(([start, end]) => text.slice(start, end)).join("|");
}

test("row breaks: a row ends after the last space that fits; words stay whole", () => {
  assertEqual(cut("see mappings/gl.yaml for it", 18), "see |mappings/gl.yaml |for it", "never gl.yam | l");
  assertEqual(cut("one two three", 8), "one two |three");
  assertEqual(cut("one two three", 13), "one two three", "fits: one row");
  assertEqual(JSON.stringify(rowBreaks("one two three", 8)), JSON.stringify([[0, 8], [8, 13]]));
});

test("row breaks: a word longer than the width is cut at the width", () => {
  const word = "a".repeat(200);
  assertEqual(JSON.stringify(rowBreaks(word, 80)), JSON.stringify([[0, 80], [80, 160], [160, 200]]));
  assertEqual(cut(`go ${"b".repeat(12)} on`, 5), "go |bbbbb|bbbbb|bb on");
});

test("row breaks: spaces at a break stay at the end of the upper row, even past the width", () => {
  assertEqual(cut("abcde fgh", 5), "abcde |fgh", "the space right after a full row");
  assertEqual(cut("ab    cd", 4), "ab    |cd", "a run of spaces hangs whole");
  assertEqual(cut("abcd   ", 4), "abcd   ", "trailing spaces add no row");
  assertEqual(cut("  indented words", 10), "  indented |words");
  assertEqual(cut("  indented words", 6), "  |indent|ed |words", "an indent's spaces are a break too");
});

test("row breaks: an empty line is one row; width 1 and below still cut", () => {
  assertEqual(JSON.stringify(rowBreaks("", 10)), JSON.stringify([[0, 0]]));
  assertEqual(cut("a b", 1), "a |b");
  assertEqual(cut("abc", 1), "a|b|c");
  assertEqual(cut("abc", 0), "a|b|c", "a width under 1 counts as 1");
});

test("row breaks: a column at a break is on the lower row; the line's end on the last", () => {
  const rows = rowBreaks("one two three", 8);
  assertEqual(rowIndexOf(rows, 7), 0);
  assertEqual(rowIndexOf(rows, 8), 1, "the break's column starts the lower row");
  assertEqual(rowIndexOf(rows, 13), 1, "past the end: the last row");
});

test("row breaks: the engine's rows: words wrap, an insert cursor at a full row's end takes a row", () => {
  const vim = new Vim({ text: "one two three\nabcdefghij\nab cd" });
  vim.resize(5, 10);
  assertEqual(textRows(vim, 0), 2);
  assertEqual(textRows(vim, 1), 1, "exactly the width");
  type(vim, "jA");
  assertEqual(textRows(vim, 1), 2, "the insert cursor's cell past the end");
  assertEqual(JSON.stringify(lineRows(vim, 1)), JSON.stringify([[0, 10], [10, 11]]));
  type(vim, "<Esc>jA");
  assertEqual(JSON.stringify(lineRows(vim, 2)), JSON.stringify([[0, 6]]), "room on the row: the cell joins it");
  type(vim, "<Esc>:set nowrap<CR>");
  assertEqual(textRows(vim, 0), 1, "no wrap: one row");
});
