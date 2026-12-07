// Shared task entries (spec 102): the task entries, a kind's records and their groupings are
// built once per (tree, tasks) or (tree, records) and shared by every card of a draw. The shared
// lists are frozen, so a caller that edits one fails here rather than spoiling the next card.
import { historyCounts } from "../../static/js/history/history-model.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { frozenList, groupedBy, memoised } from "../../static/js/notes/memo.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { owedTo } from "../../static/js/people/one-on-one.js";
import { Records, allOfKind, recordsOn } from "../../static/js/records/records-model.js";
import { Tasks, entriesByNote, openCount, taskEntries, tasksByNote, tasksOn, waitingOn } from "../../static/js/tasks/tasks-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-21T12:00:00.000Z";
const NOTES = [
  { id: 1, parent_id: null, title: "Acme", kind: "project", status: "active", updated_at: T },
  { id: 2, parent_id: 1, title: "Design", kind: "", updated_at: T },
  { id: 3, parent_id: 1, title: "2026-11-20 Sync", kind: "meeting", updated_at: T },
  { id: 4, parent_id: null, title: "Northwind", kind: "project", status: "active", updated_at: T },
  { id: 5, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
  { id: 6, parent_id: 1, title: "Use Postgres", kind: "decision", updated_at: T },
  { id: 7, parent_id: 1, title: "Ship in March", kind: "decision", updated_at: T },
  { id: 8, parent_id: 4, title: "Which vendor?", kind: "question", updated_at: T },
];
const task = (id, noteId, more = {}) => ({ id, note_id: noteId, parent_id: null, title: `Task ${id}`, notes: "", due: "",
  delegate_id: null, for_person_id: null, follow_up: "", done: false, done_day: "", position: id, ...more });
const TASKS = [
  task(10, 1), task(11, 1, { parent_id: 10 }), task(12, 2, { done: true, done_day: "2026-11-19" }),
  task(13, 3), task(14, 3, { delegate_id: 5, follow_up: "2026-11-25" }), task(15, 4, { for_person_id: 5 }),
  task(16, 1, { delegate_id: 5, follow_up: "2026-11-22" }),
];
const RECORDS = [
  { id: 6, kind: "decision", day: "2026-11-20", people: [5], source_id: 3 },
  { id: 7, kind: "decision", day: "2026-11-18", people: [], source_id: 2 },
  { id: 8, kind: "question", day: "2026-11-17", people: [5], answered: "", source_id: 4 },
];
const ids = (entries) => entries.map((entry) => entry.task?.id ?? entry.note.id).join(",");
const throws = (fn) => {
  try {
    fn();
  } catch {
    return true;
  }
  return false;
};

test("shared entries: memoised builds once per key and again for a new key", () => {
  const cache = new WeakMap();
  const a = {};
  let builds = 0;
  const build = () => ++builds;
  assertEqual(memoised(cache, [a, null, "x"], build), 1);
  assertEqual(memoised(cache, [a, null, "x"], build), 1, "the same keys");
  assertEqual(memoised(cache, [a, null, "y"], build), 2, "another primitive key");
  assertEqual(memoised(cache, [{}, null, "x"], build), 3, "another object key");
});

test("shared entries: frozenList and groupedBy freeze what they share", () => {
  const list = frozenList([{ n: 1 }, { n: 2 }]);
  assertTrue(Object.isFrozen(list) && Object.isFrozen(list[0]), "list and entries frozen");
  const groups = groupedBy([{ k: "a", n: 1 }, { k: "b", n: 2 }, { k: "a", n: 3 }], (item) => item.k);
  assertEqual(groups.get("a").map((item) => item.n).join(","), "1,3", "in the list's order");
  assertTrue(Object.isFrozen(groups.get("a")), "each group frozen");
});

test("shared entries: taskEntries is built once per (tree, tasks), frozen, and fresh after a refresh", () => {
  const tree = new NoteTree(NOTES);
  const tasks = new Tasks(TASKS);
  const first = taskEntries(tree, tasks);
  assertTrue(first === taskEntries(tree, tasks), "the same list for the same lists");
  assertTrue(Object.isFrozen(first) && Object.isFrozen(first[0]), "frozen");
  assertTrue(throws(() => first.push(first[0])), "a caller that pushes fails");
  assertTrue(throws(() => first.sort(() => 0)), "a caller that sorts in place fails");
  assertTrue(throws(() => { first[0].depth = 3; }), "a caller that edits an entry fails");
  assertTrue(!Object.isFrozen(first[0].task), "the tasks themselves are not frozen");
  assertTrue(first !== taskEntries(tree, new Tasks(TASKS)), "new tasks, new entries");
  assertTrue(first !== taskEntries(new NoteTree(NOTES), tasks), "a new tree, new entries");
});

test("shared entries: entries and tasks grouped by note", () => {
  const tree = new NoteTree(NOTES);
  const tasks = new Tasks(TASKS);
  const byNote = entriesByNote(tree, tasks);
  assertEqual(ids(byNote.get(1)), "10,11,16", "a note's entries, subtasks too, in taskEntries order");
  assertTrue(byNote === entriesByNote(tree, tasks) && Object.isFrozen(byNote.get(1)), "shared and frozen");
  assertEqual(tasksByNote(tasks).get(3).length, 2);
  assertTrue(tasksByNote(tasks) === tasksByNote(tasks), "built once");
});

test("shared entries: openCount agrees with tasksOn", () => {
  const tree = new NoteTree(NOTES);
  const tasks = new Tasks(TASKS);
  for (const id of [1, 2, 3, 4]) {
    const owner = tree.get(id);
    assertEqual(openCount(tree, tasks, owner), tasksOn(tree, tasks, owner).filter((entry) => !entry.task.done).length, `note ${id}`);
  }
  assertEqual(openCount(tree, tasks, tree.get(1)), 4, "the project and its notes' open top tasks");
});

test("shared entries: waitingOn and owedTo hand out lists a caller may sort", () => {
  const tree = new NoteTree(NOTES);
  const tasks = new Tasks(TASKS);
  const waiting = waitingOn(tree, tasks, 5);
  assertEqual(ids(waiting), "16,14", "soonest follow-up first");
  assertEqual(ids(waitingOn(tree, tasks)), "16,14", "anyone's");
  assertEqual(waitingOn(tree, tasks, 99).length, 0, "no one's");
  waiting.reverse();
  assertEqual(ids(waitingOn(tree, tasks, 5)), "16,14", "a caller's sort leaves the next one be");
  const owed = owedTo(tree, tasks, 5);
  assertEqual(ids(owed), "15");
  owed.push(owed[0]);
  assertEqual(owedTo(tree, tasks, 5).length, 1, "a caller's push leaves the next one be");
  assertEqual(owedTo(tree, tasks, 99).length, 0);
});

test("shared entries: allOfKind is shared and frozen; recordsOn by meeting, hub and person", () => {
  const tree = new NoteTree(NOTES);
  const records = new Records(RECORDS);
  const decisions = allOfKind(tree, records, "decision");
  assertTrue(decisions === allOfKind(tree, records, "decision") && Object.isFrozen(decisions), "shared and frozen");
  assertTrue(throws(() => decisions.sort(() => 0)), "a caller that sorts it in place fails");
  assertTrue(decisions !== allOfKind(tree, new Records(RECORDS), "decision"), "new records, a new list");
  assertEqual(ids(recordsOn(tree, records, tree.get(3), "decision")), "6", "from the meeting");
  assertEqual(ids(recordsOn(tree, records, tree.get(1), "decision")), "6,7", "the hub's, newest first");
  assertEqual(ids(recordsOn(tree, records, tree.get(2), "decision")), "7", "made from a note inside");
  assertEqual(ids(recordsOn(tree, records, tree.get(5), "question")), "8", "a person's");
  assertEqual(recordsOn(tree, records, tree.get(4), "decision").length, 0, "a hub with none");
  const own = recordsOn(tree, records, tree.get(1), "decision");
  own.reverse();
  assertEqual(ids(recordsOn(tree, records, tree.get(1), "decision")), "6,7", "a caller's sort leaves the next one be");
});

test("shared entries: historyCounts is counted once for the four footers, again after a refresh", () => {
  const tree = new NoteTree(NOTES);
  const ctx = { tree, tasks: new Tasks(TASKS), records: new Records(RECORDS), meetings: new Meetings([]), today: new Date(2026, 10, 27, 12, 0) };
  const counts = historyCounts(ctx, tree.get(1));
  assertTrue(counts === historyCounts({ ...ctx }, tree.get(1)), "the same lists, the same counts");
  assertTrue(Object.isFrozen(counts), "frozen");
  assertEqual(counts.tasks, 1, "the done task");
  assertEqual(counts.decisions, 2);
  const later = historyCounts({ ...ctx, tasks: new Tasks(TASKS.map((each) => ({ ...each, done: true, done_day: "2026-11-26" }))) }, tree.get(1));
  assertEqual(later.tasks, 6, "new tasks are counted anew");
  assertTrue(historyCounts({ ...ctx, today: new Date(2026, 10, 27, 12, 1) }, tree.get(1)) !== counts, "a minute on, counted anew");
});
