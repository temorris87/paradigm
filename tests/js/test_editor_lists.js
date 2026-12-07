// Markdown lists in insert mode: Enter continues an item, Tab / Shift-Tab nest it
// (list-items.js through the Vim engine). "|" marks the cursor.
import { childIndent, listItem, shiftItem } from "../../static/js/editor/list-items.js";
import { assertEqual, test } from "./harness.js";
import { run } from "./editor-helpers.js";

test("lists: an item's marker, box and text", () => {
  const item = listItem("  12) [x] done");
  assertEqual(item.indent, 2);
  assertEqual(item.number, 12);
  assertEqual(item.delimiter, ")");
  assertEqual(item.box, "[ ] ");
  assertEqual(item.text, "done");
  assertEqual(childIndent(listItem("1. a")), 3, "under a number: its text column");
  assertEqual(listItem("-no space"), null);
  assertEqual(listItem("plain"), null);
});

test("lists: Enter continues bullets, numbers and task boxes", () => {
  assertEqual(run("|- a", "A<CR>b<Esc>"), "- a\n- |b");
  assertEqual(run("|* a", "A<CR>b<Esc>"), "* a\n* |b");
  assertEqual(run("|1. a", "A<CR>b<Esc>"), "1. a\n2. |b");
  assertEqual(run("|9) a", "A<CR>b<Esc>"), "9) a\n10) |b");
  assertEqual(run("|- [x] a", "A<CR>b<Esc>"), "- [x] a\n- [ ] |b", "a new box starts open");
  assertEqual(run("|  - a", "A<CR>b<Esc>"), "  - a\n  - |b", "at the item's depth");
});

test("lists: Enter mid-item carries the rest into the new item", () => {
  assertEqual(run("- one |two", "i<CR><Esc>"), "- one\n-| two");
  assertEqual(run("- one| two", "i<CR><Esc>"), "- one\n-| two", "spaces at the split go");
});

test("lists: Enter on an empty item ends the list, a nested one steps out first", () => {
  assertEqual(run("|- a", "A<CR><CR>x<Esc>"), "- a\n|x");
  assertEqual(run("- a\n|  - b", "A<CR><CR>c<Esc>"), "- a\n  - b\n- |c");
  assertEqual(run("1. a\n|   1. b", "A<CR><CR>c<Esc>"), "1. a\n   1. b\n2. |c", "numbered after its sibling");
});

test("lists: Tab nests an item under the one above, Shift-Tab brings it back", () => {
  assertEqual(run("|- a", "A<CR><Tab>b<Esc>"), "- a\n  - |b", "2 spaces under a bullet");
  assertEqual(run("|- a", "A<CR><Tab><Tab>b<Esc>"), "- a\n    - |b", "no item above at that depth: one shiftwidth");
  assertEqual(run("- a\n|  - b", "A<S-Tab><Esc>"), "- a\n- |b");
  assertEqual(run("|- a", "A<CR>b<Tab><Esc>"), "- a\n  - |b", "the cursor stays on its text");
  assertEqual(run("|- a", "A<CR><S-Tab>b<Esc>"), "- a\n- |b", "a top item stays put");
});

test("lists: a numbered item nests at its parent's text and is numbered at its new depth", () => {
  assertEqual(run("|1. a", "A<CR><Tab>b<Esc>"), "1. a\n   1. |b");
  assertEqual(run("1. a\n|   1. b", "A<CR>c<Esc>"), "1. a\n   1. b\n   2. |c");
  assertEqual(run("1. a\n2. b\n|   1. c", "A<S-Tab><Esc>"), "1. a\n2. b\n3. |c");
});

test("lists: Shift-Enter starts a line under the item's text, no marker", () => {
  assertEqual(run("|- a", "A<S-CR>b<Esc>"), "- a\n  |b");
  assertEqual(run("|1. a", "A<S-CR>b<Esc>"), "1. a\n   |b");
});

test("lists: nothing changes inside a code fence or before the marker", () => {
  assertEqual(run("```\n|- a\n```", "A<CR>b<Esc>"), "```\n- a\n|b\n```");
  assertEqual(run("|- a", "i<CR><Esc>"), "\n|- a");
});

test("lists: shiftItem is pure and keeps the rest of the line", () => {
  const lines = ["- a", "- [ ] b"];
  assertEqual(shiftItem(lines, 1, 1, 2).line, "  - [ ] b");
  assertEqual(shiftItem(lines, 0, -1, 2), null);
});
