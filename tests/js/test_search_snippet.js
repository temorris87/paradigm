// A Text hit's line (spec 103): trimmed around the first mark, the marks split out.
import { WIDTH, snippetParts } from "../../static/js/palette/search-snippet.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const show = (parts) => parts.map((part) => (part.marked ? `[${part.text}]` : part.text)).join("");

test("search snippet: a short line is whole, each mark split out", () => {
  assertEqual(show(snippetParts("- see the finance mapping", [[10, 17]])), "- see the [finance] mapping");
  assertEqual(show(snippetParts("Rollback old_dw, then rollback", [[22, 30], [0, 8], [14, 15]])), "[Rollback] old_d[w], then [rollback]",
    "marks in any order");
  assertEqual(show(snippetParts("fiscal_period", [[0, 6], [3, 10]])), "[fiscal_per]iod", "overlapping marks join");
  assertEqual(show(snippetParts("no marks", [])), "no marks");
  assertEqual(show(snippetParts("", [[0, 3]])), "", "marks past the line are dropped");
});

test("search snippet: a long line is cut around the first mark, with … where it was cut", () => {
  const line = `${"a".repeat(100)} rollback ${"b".repeat(100)}`;
  const parts = snippetParts(line, [[101, 109]]);
  const text = show(parts);
  assertTrue(text.startsWith("… "), "cut before");
  assertTrue(text.endsWith(" …"), "cut after");
  assertTrue(text.includes("[rollback]"), "the mark is shown");
  assertEqual(text.length - "… ".length - " …".length - 2, WIDTH, "about WIDTH characters of the line");
  const start = show(snippetParts(`rollback ${"c".repeat(200)}`, [[0, 8]]));
  assertTrue(start.startsWith("[rollback]") && start.endsWith(" …"), "a mark at the start: cut only after");
  const end = show(snippetParts(`${"c".repeat(200)} rollback`, [[201, 209]]));
  assertTrue(end.startsWith("… ") && end.endsWith("[rollback]"), "a mark at the end: cut only before");
  const far = show(snippetParts(line, [[101, 109], [205, 209]]));
  assertTrue(!far.includes("[bbbb]"), "a mark outside the part shown is left out");
});

test("search snippet: marks count code points, as the server's do, so an emoji is one", () => {
  // Python: "\u{1F680} rollback".find("rollback") is 2; in UTF-16 it would be 3.
  assertEqual(show(snippetParts("\u{1F680} rollback now", [[2, 10]])), "\u{1F680} [rollback] now");
});
