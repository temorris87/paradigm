// Spec 104: [[ completion of note and task titles in the note window's editor.
import { linkCompletion, linkItems, openLinkAt, rankTitles } from "../../static/js/notes/link-completion.js";
import { mermaidCompletion } from "../../static/js/diagrams/mermaid-syntax.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const NOTES = [
  { id: 1, parent_id: null, title: "Northwind move", kind: "project" },
  { id: 2, parent_id: 1, title: "Move plan" },
  { id: 3, parent_id: null, title: "Moving notes" },
  { id: 4, parent_id: null, title: "Gone", kind: "project" },
];
const task = (id, title, more = {}) => ({ id, note_id: 1, parent_id: null, title, done: false, done_day: "", position: id, ...more });
const TASKS = [task(10, "Move the finance reports", { done: true, done_day: "2026-12-07" }), task(11, "Remove old racks"),
  task(12, "On a trashed note", { note_id: 99 })];
const tree = new NoteTree(NOTES);
const tasks = new Tasks(TASKS);
const items = linkItems(tree, tasks);
const at = (line, col = line.length, lines = [line], row = lines.length - 1) => linkCompletion({ lines, row, col }, items);

test("link completion: the unclosed [[ before the cursor, spaces included", () => {
  assertEqual(JSON.stringify(openLinkAt(["See [[Move the"], 0, 14)), JSON.stringify({ query: "Move the", start: 6 }));
  assertEqual(openLinkAt(["See [[Move]] and"], 0, 16), null, "closed by ]]");
  assertEqual(openLinkAt(["plain text"], 0, 5), null);
  assertEqual(openLinkAt(["[[Move#Head"], 0, 11), null, "a heading typed: the title is done");
  assertEqual(openLinkAt(["[[Move|alias"], 0, 12), null, "an alias typed");
  assertEqual(openLinkAt(["```", "[[Move"], 1, 6), null, "inside a code fence");
  assertEqual(openLinkAt(["```", "x", "```", "[[Move"], 3, 6).query, "Move", "after the fence closes");
  assertEqual(openLinkAt(["```mermaid", "    sub", "    ```", "[[Move"], 3, 6), null,
    "a closer indented 4 spaces doesn't close the fence, as the renderer reads it");
  assertEqual(openLinkAt(["  ```", "x", "   ```", "[[Move"], 3, 6).query, "Move", "a closer indented 3 spaces does");
  assertEqual(openLinkAt(["````", "```", "[[Move"], 2, 6), null, "a shorter closer doesn't close a longer fence");
  assertEqual(openLinkAt(["~~~", "```", "[[Move"], 2, 6), null, "nor does the other fence character");
  assertEqual(openLinkAt(["[[a]] [[b"], 0, 9).query, "b", "the last [[ counts");
});

test("link completion: items are notes and live tasks, with their details", () => {
  const byTitle = new Map(items.map((item) => [item.title, item]));
  assertEqual(byTitle.get("Move plan").detail, "Projects › Northwind move");
  assertEqual(byTitle.get("Northwind move").detail, "Projects");
  assertEqual(byTitle.get("Move the finance reports").detail, "Task · Northwind move · Done");
  assertEqual(byTitle.get("Remove old racks").detail, "Task · Northwind move");
  assertTrue(!byTitle.has("On a trashed note"), "a task whose note isn't in the tree is not offered");
  assertTrue(linkItems(tree, tasks) === items, "built once per (tree, tasks)");
});

test("link completion: prefix, word prefix, then anywhere; notes before tasks, then shorter", () => {
  const list = [{ title: "Remove old racks", kind: "task" }, { title: "Northwind move", kind: "note" },
    { title: "Move plan", kind: "note" }, { title: "Move the finance reports", kind: "task" }, { title: "Moving notes", kind: "note" }];
  assertEqual(rankTitles(list, "move").map((item) => item.title).join(" | "),
    "Move plan | Move the finance reports | Northwind move | Remove old racks");
  assertEqual(rankTitles(list, "MOV").map((item) => item.title).slice(0, 3).join(" | "), "Move plan | Moving notes | Move the finance reports",
    "case ignored; a note before a task on a tie");
  assertEqual(rankTitles(list, "").length, 5, "[[ alone offers everything");
  const many = Array.from({ length: 30 }, (_, index) => ({ title: `Note ${index}`, kind: "note" }));
  assertEqual(rankTitles(many, "note").length, 12, "at most 12");
});

test("link completion: picking writes Title]], or Title when ]] follows already", () => {
  const open = at("See [[Move the f");
  assertEqual(open.replace, 10);
  assertEqual(open.items[0].insert, "Move the finance reports]]");
  assertEqual(open.items[0].label, "Move the finance reports");
  const closed = linkCompletion({ lines: ["See [[Move the f]]"], row: 0, col: 16 }, items);
  assertEqual(closed.items[0].insert, "Move the finance reports", "no ]] doubled");
  assertEqual(at("See [[Move the finance reports]]"), null, "closes on ]]");
  assertEqual(at("[[zzz"), null, "nothing matches: no list");
});

test("link completion: chained after Mermaid's, each in its own place", () => {
  const chained = (context) => mermaidCompletion(context) ?? linkCompletion(context, items);
  const mermaid = ["```mermaid", "flowchart LR", "  A --> [[Move"];
  const answer = chained({ lines: mermaid, row: 2, col: mermaid[2].length });
  assertTrue(!answer || !answer.items.some((item) => item.label === "Move plan"), "no links inside a fence");
  const header = chained({ lines: ["```mermaid", ""], row: 1, col: 0, forced: true });
  assertTrue(header?.items.length > 0, "Mermaid still answers in its fence");
  assertEqual(chained({ lines: ["[[Move p"], row: 0, col: 8 }).items[0].label, "Move plan", "links outside");
});

test("task links: drawn as a link with data-task; a click opens the task, not the note", async () => {
  const { renderMarkdown } = await import("../../static/js/markdown/index.js");
  const { followNoteLinks } = await import("../../static/js/ui/rendered-text.js");
  const html = renderMarkdown("See [[Book van]] and [[Gone]]", { resolveWikiLink: (link) => (link.target === "Book van"
    ? { href: "/?note=1&task=12", exists: true, task: 12 } : { href: null, exists: false }) });
  const root = document.createElement("div");
  root.innerHTML = html;
  const [task, gone] = root.querySelectorAll("a");
  assertEqual(task.className, "md-wikilink");
  assertEqual(task.dataset.task, "12");
  assertTrue(gone.classList.contains("md-wikilink-missing"), "a removed task's link is missing");
  const opened = [];
  followNoteLinks(root, (id) => opened.push(["note", id]), (id) => opened.push(["task", id]));
  task.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  assertEqual(JSON.stringify(opened), JSON.stringify([["task", 12]]));
});
