// Spec 100: the title index, the resolved and reverse link indexes, mentions per tree, one
// redraw per frame.
import { oncePerFrame } from "../../static/js/notes/link-texts.js";
import { personForMention } from "../../static/js/notes/mentions.js";
import { Links, linksInto, resolvedLinks } from "../../static/js/notes/links.js";
import { resolveLink } from "../../static/js/notes/resolve.js";
import { titleIndex } from "../../static/js/notes/title-index.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const NOTES = [
  { id: 1, parent_id: null, title: "Style guide", kind: "resource", updated_at: "2026-11-10T12:00:00.000Z" },
  { id: 2, parent_id: 1, title: "Colours", updated_at: "2026-11-10T12:00:00.000Z" },
  { id: 3, parent_id: null, title: "Pilot", kind: "project", updated_at: "2026-11-10T12:00:00.000Z" },
  { id: 4, parent_id: 3, title: "Rollout", updated_at: "2026-11-20T12:00:00.000Z" },
  { id: 6, parent_id: null, title: "Old", kind: "project", archived_at: "2026-11-01T12:00:00.000Z", updated_at: "2026-11-22T12:00:00.000Z" },
  { id: 7, parent_id: null, title: "Loose", updated_at: "2026-11-05T12:00:00.000Z" },
  { id: 8, parent_id: 3, title: "colours", updated_at: "2026-11-05T12:00:00.000Z" },
  { id: 10, parent_id: 6, title: "Colours", updated_at: "2026-11-05T12:00:00.000Z" },
];
const renamed = (id, title) => new NoteTree(NOTES.map((note) => (note.id === id ? { ...note, title } : note)));

test("title index: notes by parent in tree order, live apart from archived, one index per tree", () => {
  const tree = new NoteTree(NOTES);
  const index = titleIndex(tree);
  assertTrue(titleIndex(tree) === index, "built once per tree");
  assertEqual(index.under(3, "COLOURS").map((note) => note.id).join(), "8");
  assertEqual(index.under(null, "pilot").map((note) => note.id).join(), "3");
  assertEqual(index.under(99, "Colours").length, 0);
  const { live, archived } = index.anywhere("colours");
  assertEqual(live.map((note) => note.id).sort().join(), "2,8");
  assertEqual(archived.map((note) => note.id).join(), "10");
  assertTrue(titleIndex(new NoteTree(NOTES)) !== index, "a new tree, a new index");
});

test("title index: resolving keeps its rules (shared live title reaches nothing)", () => {
  const tree = new NoteTree(NOTES);
  assertEqual(resolveLink(tree, 7, "Colours").reason, "ambiguous", "two live Colours; the archived one doesn't count");
  assertEqual(resolveLink(tree, 4, "Colours").note.id, 8, "nearest wins");
  assertEqual(resolveLink(renamed(8, "Palette"), 7, "Colours").note.id, 2);
});

test("reverse index: a rename that retargets a link elsewhere updates Backlinks", () => {
  const links = new Links([{ id: 7, targets: ["Colours"] }]);
  assertEqual(linksInto(new NoteTree(NOTES), links, { id: 1 }).length, 0, "ambiguous at first");
  const entries = linksInto(renamed(8, "Palette"), links, { id: 1 });
  assertEqual(entries.map((entry) => entry.note.id).join(), "7");
  assertEqual(entries[0].reached.map((note) => note.id).join(), "2");
  assertEqual(linksInto(renamed(2, "Shades"), links, { id: 3 }).map((entry) => entry.note.id).join(), "7",
    "the other Colours now");
});

test("reverse index: a save adding or dropping a link shows without a new tree", () => {
  const tree = new NoteTree(NOTES);
  const links = new Links([{ id: 4, targets: ["Style guide"] }]);
  const first = linksInto(tree, links, tree.get(1));
  assertTrue(linksInto(tree, links, tree.get(1)) === first, "memoised while nothing changes");
  assertEqual(first.map((entry) => entry.note.id).join(), "4");
  links.set(7, ["Style guide/Colours"]);
  const after = linksInto(tree, links, tree.get(1));
  assertEqual(after.map((entry) => entry.note.id).join(), "4,7", "newest first");
  links.set(4, ["Nowhere"]);
  assertEqual(linksInto(tree, links, tree.get(1)).map((entry) => entry.note.id).join(), "7");
  assertEqual(JSON.stringify(resolvedLinks(tree, links, 4)), JSON.stringify([{ text: "Nowhere", targetId: null }]));
  assertEqual(resolvedLinks(tree, links, 7)[0].targetId, 2);
});

test("reverse index: ties keep the index's order, archived sources last", () => {
  const tree = new NoteTree(NOTES.map((note) => ({ ...note, updated_at: "2026-11-01T00:00:00.000Z" })));
  const links = new Links([{ id: 6, targets: ["/Style guide"] }, { id: 7, targets: ["Style guide"] },
    { id: 4, targets: ["Style guide"] }]);
  assertEqual(linksInto(tree, links, tree.get(1)).map((entry) => entry.note.id).join(), "7,4,6");
});

test("once per frame: calls within a frame run the function once", () => {
  const frames = [];
  let runs = 0;
  const redraw = oncePerFrame(() => { runs += 1; }, (run) => frames.push(run));
  redraw();
  redraw();
  redraw();
  assertEqual(frames.length, 1);
  frames.shift()();
  assertEqual(runs, 1);
  redraw();
  assertEqual(frames.length, 1, "the next call waits for the next frame");
});

test("mentions: who a name reaches is kept per tree, a new tree asks again", () => {
  const people = [{ id: 20, parent_id: null, title: "Ada Park", kind: "person" }];
  const tree = new NoteTree(people);
  assertEqual(personForMention(tree, "AdaPark")?.id, 20);
  assertEqual(personForMention(tree, "Ada")?.id, 20, "a first name alone");
  const renamed = new NoteTree([{ ...people[0], title: "Ada Lee" }, { id: 21, parent_id: null, title: "Ada Moss", kind: "person" }]);
  assertEqual(personForMention(renamed, "AdaPark"), null);
  assertEqual(personForMention(renamed, "Ada"), null, "two Adas now");
});

// Spec 104: a [[link]] no note answers reaches a task.
const TASK_NOTES = [
  { id: 1, parent_id: null, title: "Acme", kind: "project", updated_at: "2026-12-01T12:00:00.000Z" },
  { id: 2, parent_id: 1, title: "Kickoff", updated_at: "2026-12-03T12:00:00.000Z" },
  { id: 3, parent_id: null, title: "Northwind", kind: "project", updated_at: "2026-12-02T12:00:00.000Z" },
  { id: 4, parent_id: null, title: "Loose", updated_at: "2026-12-04T12:00:00.000Z" },
  { id: 5, parent_id: null, title: "Shared title", updated_at: "2026-12-01T12:00:00.000Z" },
  { id: 6, parent_id: null, title: "Old", kind: "project", archived_at: "2026-11-01T12:00:00.000Z" },
];
const aTask = (id, title, noteId, more = {}) => ({ id, note_id: noteId, parent_id: null, title, done: false, done_day: "", position: id, ...more });

test("task links: a note first, then a task on the linking note's hub, open before done, the newest", async () => {
  const { resolveTarget } = await import("../../static/js/notes/resolve.js");
  const { Tasks } = await import("../../static/js/tasks/tasks-model.js");
  const tree = new NoteTree(TASK_NOTES);
  const tasks = new Tasks([aTask(10, "Shared title", 1), aTask(11, "Book van", 3), aTask(12, "Book van", 1),
    aTask(13, "Order", 3, { done: true }), aTask(14, "Order", 3), aTask(15, "Order", 3), aTask(16, "Archived one", 6),
    aTask(17, "On a trashed note", 99)]);
  const taskOf = (from, text) => resolveTarget(tree, tasks, from, text).task?.id ?? null;
  assertEqual(resolveTarget(tree, tasks, 2, "Shared title").note.id, 5, "a note with the title wins");
  assertEqual(taskOf(2, "book van"), 12, "the task on the linking note's hub");
  assertEqual(taskOf(3, "Book van"), 11);
  assertEqual(taskOf(4, "Book van"), 12, "no hub: the newest");
  assertEqual(taskOf(2, "Order"), 15, "open before done, then the newest");
  assertEqual(taskOf(2, "Archived one"), 16, "a task on an archived hub is still reached");
  assertEqual(taskOf(2, "On a trashed note"), null);
  assertEqual(taskOf(2, "Nothing"), null);
  assertEqual(resolveTarget(tree, tasks, 2, "Nothing").reason, "none");
  assertEqual(resolveTarget(tree, null, 2, "Book van").note, null, "no tasks: as resolveLink");
});

test("task links: the reverse index keyed by task, trash and restore, a save", async () => {
  const { linksIntoTask } = await import("../../static/js/notes/links.js");
  const { Tasks } = await import("../../static/js/tasks/tasks-model.js");
  const tasks = new Tasks([aTask(12, "Book van", 1), aTask(20, "Lonely", 1)]);
  const links = new Links([{ id: 2, targets: ["Book van"] }, { id: 4, targets: ["Book van", "Acme"] }, { id: 3, targets: ["Nowhere"] }]);
  const tree = new NoteTree(TASK_NOTES);
  const first = linksIntoTask(tree, links, tasks, 12);
  assertEqual(first.map((entry) => entry.note.id).join(), "4,2", "newest first");
  assertEqual(first[0].texts.join(), "Book van", "only the texts that reach it");
  assertTrue(linksIntoTask(tree, links, tasks, 12) === first, "memoised while nothing changes");
  assertEqual(linksIntoTask(tree, links, tasks, 20).length, 0);
  const trashed = new NoteTree(TASK_NOTES.filter((note) => note.id !== 4));
  assertEqual(linksIntoTask(trashed, links, tasks, 12).map((entry) => entry.note.id).join(), "2", "a trashed source is gone");
  assertEqual(linksIntoTask(tree, links, tasks, 12).map((entry) => entry.note.id).join(), "4,2", "restored: back");
  links.set(2, []);
  assertEqual(linksIntoTask(tree, links, tasks, 12).map((entry) => entry.note.id).join(), "4", "a save drops it");
  const renamed = new Tasks([aTask(12, "Hire van", 1)]);
  assertEqual(linksIntoTask(tree, links, renamed, 12).length, 0, "new tasks, read again");
});
