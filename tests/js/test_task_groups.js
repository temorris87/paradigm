// Every task list grouped under subheadings (spec 057): Late Tasks, Follow Up, Due This Week,
// Later, No Due Date. The grouping's boundaries (today, Sunday, no date, delegated with no
// day), the rows' texts, a project's page and an area's on sample data,
// j k over the panel skipping the subheadings, the cursor kept on its task after a regroup, and
// moved to the next task when a tick drops its row.
import { HUB_SECTIONS } from "../../static/js/hubs/hub-sections.js";
import { HubPanel, doneRows } from "../../static/js/hubs/hub-panel.js";
import { sectionSummary } from "../../static/js/hubs/section-summary.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { PERSON_TASK_TABS, TASK_GROUPS, TASK_TABS, allRows, dueText, followText, groupOf, groupTasks, openingTab, stepTab, wasDueText,
  weekSunday, withAllCount } from "../../static/js/tasks/task-groups.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { UP_NEXT_GROUPS } from "../../static/js/today/today-model.js";
import { survivorIndex } from "../../static/js/ui/reselect.js";
import { assertEqual, assertTrue, test } from "./harness.js";

// Wednesday 25 November 2026; its week ends on Sunday 29 November.
const TODAY = "2026-11-25";
const task = (id, more = {}) => ({ id, note_id: 2, parent_id: null, title: `T${id}`, notes: "", due: "", delegate_id: null,
  follow_up: "", done: false, done_day: "", position: id, estimate_min: null, ...more });
const keys = (groups) => groups.map((group) => `${group.key}:${group.tasks.map((each) => each.id).join("+")}`).join(" | ");

test("task groups: the names and order every list uses", () => {
  assertEqual(TASK_GROUPS.map((group) => group.label).join(), "Late Tasks,Follow Up,Due This Week,Later,No Due Date");
  assertEqual(UP_NEXT_GROUPS.map((group) => group.label).join(), "Follow Up,Late Tasks,Due This Week,Later,Open Questions",
    "Today's Up Next: follow-ups first, its open questions last");
});

test("task groups: this week ends on Sunday; on a Sunday, today", () => {
  assertEqual(weekSunday("2026-11-23"), "2026-11-29", "Monday");
  assertEqual(weekSunday(TODAY), "2026-11-29");
  assertEqual(weekSunday("2026-11-29"), "2026-11-29", "Sunday");
  assertEqual(weekSunday("2026-12-31"), "2027-01-03", "across a year");
});

test("task groups: boundaries: yesterday late, today and Sunday this week, Monday later, delegated always Follow Up", () => {
  assertEqual(groupOf(task(1, { due: "2026-11-24" }), TODAY), "late");
  assertEqual(groupOf(task(1, { due: TODAY }), TODAY), "week", "today is this week, not late");
  assertEqual(groupOf(task(1, { due: "2026-11-29" }), TODAY), "week", "Sunday");
  assertEqual(groupOf(task(1, { due: "2026-11-30" }), TODAY), "later", "next Monday");
  assertEqual(groupOf(task(1), TODAY), "undated");
  assertEqual(groupOf(task(1, { delegate_id: 6, due: "2026-11-01" }), TODAY), "follow", "delegated and past due: Follow Up, not late");
  assertEqual(groupOf(task(1, { delegate_id: 6 }), TODAY), "follow", "delegated with no day");
  assertEqual(groupOf(task(1, { done: true, due: "2026-11-01" }), TODAY), null, "done: no group");
});

test("task groups: each keeps its own order; Follow Up by day, no day last; empty groups left out", () => {
  const list = [task(1), task(2, { due: "2026-12-10" }), task(3, { delegate_id: 6 }), task(4, { due: "2026-11-20" }),
    task(5, { delegate_id: 6, follow_up: "2026-11-27" }), task(6, { due: "2026-11-02" }), task(7, { delegate_id: 6, follow_up: "2026-11-26" }),
    task(8), task(9, { done: true })];
  assertEqual(keys(groupTasks(list, TODAY)), "late:4+6 | follow:7+5+3 | later:2 | undated:1+8", "no Due This Week group");
  const entries = list.map((each) => ({ task: each }));
  const groups = groupTasks(entries, TODAY, { taskOf: (entry) => entry.task });
  assertEqual(groups[0].tasks[0], entries[3], "items as passed in");
  assertEqual(groups.map((group) => group.label).join(), "Late Tasks,Follow Up,Later,No Due Date");
});

test("task groups: the rows' words: was due, due, a follow-up's name and day", () => {
  assertEqual(wasDueText("2026-11-24", TODAY), "was due Tue");
  assertEqual(wasDueText("2026-11-19", TODAY), "was due Thu", "6 days ago: still a weekday");
  assertEqual(wasDueText("2026-11-18", TODAY), "was due 18 Nov", "a week ago: the date");
  assertEqual(dueText(TODAY, TODAY), "due today");
  assertEqual(dueText("2026-11-26", TODAY), "due Thu");
  assertEqual(dueText("2026-12-04", TODAY), "due 4 Dec");
  assertEqual(followText("Ben Ortiz", "2026-11-27", TODAY), "Ben Ortiz · Fri");
  assertEqual(followText("Ben Ortiz", TODAY, TODAY), "Ben Ortiz · today");
  assertEqual(followText("Ben Ortiz", "", TODAY), "Ben Ortiz");
});

// ---- on a page: sample data --------------------------------------------------------------

const T = "2026-11-01T12:00:00.000Z";
const NOTES = [
  { id: 1, parent_id: null, title: "Northwind", kind: "area", status: "active", updated_at: T },
  { id: 2, parent_id: null, title: "Acme rollout", kind: "project", status: "active", area_id: 1, updated_at: T },
  { id: 6, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
];
// A project with a task due 2 days ago, one delegated with a follow-up on Friday, one due later
// this week, one due next month and one with no date (acceptance check 1).
const SAMPLE = [
  task(10, { title: "Undated", estimate_min: 60 }),
  task(11, { title: "Next month", due: "2026-12-20", estimate_min: 30 }),
  task(12, { title: "Thursday", due: "2026-11-26", estimate_min: 45 }),
  task(13, { title: "Chase it", delegate_id: 6, follow_up: "2026-11-27" }),
  task(14, { title: "Two days late", due: "2026-11-23", estimate_min: 90 }),
  task(15, { title: "Its subtask", parent_id: 12 }),
];
const tasksOf = (list = SAMPLE) => new Tasks(list);
const ctxOf = (list = SAMPLE, more = {}) => ({ tree: new NoteTree(NOTES), tasks: tasksOf(list), sessions: [{ id: 1, task_id: 12, day: TODAY, start: "09:00", end: "10:00" }],
  today: new Date(2026, 10, 25), expanded: new Set(), ...more });
const section = (key) => HUB_SECTIONS.find((each) => each.key === key);
const headings = (rows) => rows.filter((row) => row.subheading !== undefined).map((row) => `${row.title} ${row.count}`).join(", ");

test("task groups: a project's Tasks under Late Tasks, Follow Up, Due This Week, Later, No Due Date", () => {
  const ctx = ctxOf();
  const rows = section("openTasks").rows(ctx, ctx.tree.get(2));
  assertEqual(headings(rows), "Late Tasks 1, Follow Up 1, Due This Week 1, Later 1, No Due Date 1");
  const tasks = rows.filter((row) => row.subheading === undefined);
  assertEqual(tasks.map((row) => `${row.title}|${row.date}`).join(" / "),
    "Two days late|was due Mon / Chase it|Ben Ortiz · Fri / Thursday|due Thu / Next month|due 20 Dec / Undated|");
  assertTrue(tasks.every((row) => !/min|placed|\bh\b/.test(row.detail)), "no estimate, no placed text");
  assertEqual(tasks[2].detail, "0/1 subtask", "the subtask count stays");
  assertTrue(tasks.every((row) => !row.late && !row.chip), "no red late chip or dot");
  // Ticking the late task: it leaves, and so does its heading.
  const ticked = SAMPLE.map((each) => (each.id === 14 ? { ...each, done: true } : each));
  const after = section("openTasks").rows(ctxOf(ticked), ctxOf(ticked).tree.get(2));
  assertEqual(headings(after), "Follow Up 1, Due This Week 1, Later 1, No Due Date 1");
});

test("task groups: an area's Tasks are grouped the same way, with done ones under Done; the bar still counts late", () => {
  const list = SAMPLE.map((each) => ({ ...each, note_id: 1 })).concat(task(16, { note_id: 1, title: "Finished", done: true, done_day: "2026-11-20" }));
  const ctx = ctxOf(list);
  const rows = section("tasks").rows(ctx, ctx.tree.get(1));
  assertEqual(headings(rows), "Late Tasks 1, Follow Up 1, Due This Week 1, Later 1, No Due Date 1, Done 1");
  const follow = rows.find((row) => row.title === "Chase it");
  assertEqual(`${follow.date}|${follow.detail}`, "Ben Ortiz · Fri|", "the delegate once, in the date column");
  const [summary] = sectionSummary([{ key: "tasks", label: "Tasks", rows }]);
  assertEqual(`${summary.count} ${summary.flagged}`, "5 1", "subheadings aren't counted; the late one still is");
  // Opened in place, a task's subtasks stay under it, not grouped.
  const open = section("tasks").rows({ ...ctx, expanded: new Set([12]) }, ctx.tree.get(1));
  const at = open.findIndex((row) => row.title === "Thursday");
  assertEqual(open.slice(at, at + 3).map((row) => row.title).join(), "Thursday,Its subtask,+ Add Subtask");
});

// ---- the panel: j k skip the subheadings, the cursor stays on its task -------------------

const press = (node, key) => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

function drawnTasks(rows) {
  return [{ key: "tasks", label: "Tasks", detail: "", folded: false, rows, empty: "No tasks yet", add: "New Task", more: 0 }];
}

test("task groups: j k move over task rows and skip the subheadings; a regroup keeps the cursor on its task", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const panel = new HubPanel(root, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {} });
    const ctx = ctxOf();
    panel.draw(drawnTasks(section("openTasks").rows(ctx, ctx.tree.get(2))));
    const list = root.querySelector(".hub__list");
    const active = () => list.querySelector("[aria-selected=true]")?.querySelector(".hub__title")?.textContent ?? "";
    assertEqual([...root.querySelectorAll(".hub__subheading")].map((node) => node.textContent).join(","),
      "Late Tasks1,Follow Up1,Due This Week1,Later1,No Due Date1");
    assertTrue(root.querySelector(".hub__subheading--late"), "Late Tasks carries its own class (the danger tone)");
    assertTrue([...root.querySelectorAll(".hub__subheading")].every((node) => node.getAttribute("role") !== "option"), "not options");
    list.focus();
    assertEqual(active(), "Two days late", "the first task, under its heading");
    const seen = [];
    for (let i = 0; i < 4; i += 1) {
      press(list, "j");
      seen.push(active());
    }
    assertEqual(seen.join(), "Chase it,Thursday,Next month,Undated", "j never stops on a heading");
    press(list, "k");
    assertEqual(active(), "Next month");
    // Delegating "Next month" moves it to Follow Up: the cursor goes with it.
    const moved = SAMPLE.map((each) => (each.id === 11 ? { ...each, delegate_id: 6, follow_up: "2026-11-26" } : each));
    panel.draw(drawnTasks(section("openTasks").rows(ctxOf(moved), ctxOf(moved).tree.get(2))));
    assertEqual(active(), "Next month", "the same task, in its new group");
    press(list, "k");
    assertEqual(active(), "Two days late", "Follow Up now sorts it first (follow-up Thursday)");
  } finally {
    root.remove();
  }
});

// ---- a tick that drops the row: the cursor goes to the next task, not the heading -------------

test("task groups: the cursor's next row after its own went: below, else above, else none", () => {
  assertEqual(survivorIndex(["h", "a", "b", "c"], 2, ["h", "a", "b", "c"]), 2, "still there: the same row");
  assertEqual(survivorIndex(["h", "a", "b", "c"], 2, ["h", "a", "c"]), 2, "gone: the row that took its place");
  assertEqual(survivorIndex(["h", "a", "b", "c"], 3, ["h", "a", "b"]), 2, "the last one: the one above");
  assertEqual(survivorIndex(["h", "a", "b"], 1, ["h", "b"], (index) => index > 0), 1, "the eligible one");
  assertEqual(survivorIndex(["h", "a"], 1, ["h"], (index) => index > 0), -1, "none left: the caller decides");
  assertEqual(survivorIndex(["h", "a", "b"], 1, ["h", "a", "a"]), 1, "an id listed twice: its first place");
});

test("task groups: ticking a task in an open-tasks list moves the cursor to the next task, skipping subheadings", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const panel = new HubPanel(root, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {} });
    let list = SAMPLE;
    const redraw = () => panel.draw(drawnTasks(section("openTasks").rows(ctxOf(list), ctxOf(list).tree.get(2))));
    const tick = (id) => {
      list = list.map((each) => (each.id === id ? { ...each, done: true } : each));
      redraw();
    };
    redraw();
    const node = root.querySelector(".hub__list");
    const active = () => node.querySelector("[aria-selected=true]");
    const title = () => active()?.querySelector(".hub__title")?.textContent ?? "";
    node.focus();
    press(node, "j");
    assertEqual(title(), "Chase it");
    tick(13);
    assertEqual(title(), "Thursday", "the next task down, past the Due This Week subheading");
    press(node, "j");
    press(node, "j");
    assertEqual(title(), "Undated", "the last task");
    tick(10);
    assertEqual(title(), "Next month", "the last one went: the one above");
    tick(11);
    tick(12);
    tick(14);
    assertTrue(active()?.matches(".hub__heading, .hub__empty-item"), "no task left: the section's own item");
  } finally {
    root.remove();
  }
});

test("task groups: on an area's Tasks (done ones stay, under Done) a tick moves the cursor to the next open task", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const panel = new HubPanel(root, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {} });
    let list = SAMPLE.map((each) => ({ ...each, note_id: 1 })).concat(task(16, { note_id: 1, title: "Finished", done: true, done_day: "2026-11-20" }));
    const redraw = () => panel.draw(drawnTasks(section("tasks").rows(ctxOf(list), ctxOf(list).tree.get(1))));
    const set = (id, done) => {
      list = list.map((each) => (each.id === id ? { ...each, done, done_day: done ? TODAY : "" } : each));
      redraw();
    };
    redraw();
    const node = root.querySelector(".hub__list");
    const active = () => node.querySelector("[aria-selected=true]");
    const title = () => active()?.querySelector(".hub__title")?.textContent ?? "";
    node.focus();
    press(node, "j");
    assertEqual(title(), "Chase it");
    set(13, true);
    assertEqual(title(), "Thursday", "the open task that took its place, not the ticked one under Done");
    press(node, "j");
    press(node, "j");
    assertEqual(title(), "Undated", "the last open task");
    set(10, true);
    assertEqual(title(), "Next month", "the last open one went: the open one above, not a done one below");
    set(11, true);
    set(12, true);
    set(14, true);
    assertTrue(active()?.matches(".hub__heading, .hub__empty-item"), "no open task left: the section's own item");
    // Unticking keeps the cursor where it is drawn; a reopened task is a plain regroup.
    set(14, false);
    assertTrue(active() !== null, "a row is still selected");
  } finally {
    root.remove();
  }
});

test("task groups: doneRows marks a done task's row and the rows under it, nothing else", () => {
  const opt = (row) => ({ type: "row", row });
  const options = [
    { type: "heading" },
    opt({ task: 1, depth: 0, done: false }),
    opt({ task: 2, depth: 1, done: false }),
    opt({ task: 3, depth: 0, done: true }),
    opt({ task: 4, depth: 1, done: false }),
    opt({ addSubtask: 3, depth: 1 }),
    { type: "heading" },
    opt({ task: 5, depth: 0, done: false }),
  ];
  assertEqual([...doneRows(options)].join(), "3,4,5");
});

// ---- 088: a person's Tasks: an All tab first ---------------------------------------------------

test("task groups (088): All's rows: every open group's in order, no subheadings, no Done", () => {
  const head = (key, count) => ({ subheading: key, title: key, count });
  const rows = [head("late", 1), { title: "a" }, head("follow", 2), { title: "b" }, { title: "c" }, head("undated", 1), { title: "d" },
    head("done", 1), { title: "e" }];
  assertEqual(allRows(rows).map((row) => row.title).join(), "a,b,c,d");
  assertEqual(allRows([]).length, 0);
});

test("task groups (088): All counts every group's tasks; it is the person's first tab and the one it opens on", () => {
  const counts = withAllCount({ late: 1, follow: 2, week: 0, later: 3, undated: 0 });
  assertEqual(counts.all, 6);
  assertEqual(withAllCount({ late: 0, follow: 0, week: 0, later: 0, undated: 0 }).all, 0);
  assertEqual(PERSON_TASK_TABS.map((tab) => tab.key).join(), "all,late,follow,week,later,undated");
  assertEqual(PERSON_TASK_TABS[0].label, "All");
  assertEqual(openingTab(null, counts, PERSON_TASK_TABS), "all");
  assertEqual(openingTab(null, withAllCount({}), PERSON_TASK_TABS), "all", "no tasks: All still");
  assertEqual(openingTab("later", counts, PERSON_TASK_TABS), "later", "a remembered tab");
  assertEqual(stepTab("all", 1, PERSON_TASK_TABS), "late");
  assertEqual(stepTab("all", -1, PERSON_TASK_TABS), "undated", "wraps round");
  // Every other task list keeps its tabs without All (spec 074).
  assertTrue(!TASK_TABS.some((tab) => tab.key === "all"), "no All on a project's, an area's or Today's");
  assertEqual(openingTab("all", counts), "late", "a stored all is no tab there");
  assertEqual(HUB_SECTIONS.filter((section) => section.allTab).map((section) => section.key).join(), "personTasks", "All on a person's Tasks alone");
});
