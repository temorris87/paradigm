// Scheduled tasks on a project's Gantt (spec 061): the rows, their labels, the roles strip's
// words, Who and After in the dialogs, a template task's schedule, the After line's elbow, the
// a key, and the dialogs closing on Esc without saving.
import { elbowSegments, ELBOW_PX } from "../../static/js/gantt/gantt-model.js";
import { ganttAction } from "../../static/js/gantt/gantt-keys.js";
import { GanttView } from "../../static/js/gantt/gantt-view.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Plan, dayNumber } from "../../static/js/plan/plan-model.js";
import { projectChartRows } from "../../static/js/plan/plan-rows.js";
import { PlanPage } from "../../static/js/plan/plan-page.js";
import { fillRoleDialog, rolesDialog, taskDialog } from "../../static/js/plan/plan-task-commands.js";
import { NO_AFTER, afterChoices, fillText, planDays, resolveWho, roleText, taskFacts, taskRows, templateAfterChoices,
  templateRoleNames, templateSchedule, templateTaskFacts, whoChoices, whoFields, whoLine, whoOf, whoSuggestions } from "../../static/js/plan/plan-tasks-model.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";

const assertEqual = (actual, expected, message) => same(JSON.stringify(actual), JSON.stringify(expected), message);

const T = "2026-11-21T12:00:00.000Z";
const NOTES = [
  { id: 2, parent_id: null, title: "Portal", kind: "project", status: "active", updated_at: T },
  { id: 3, parent_id: 2, title: "Build", kind: "phase", updated_at: T },
  { id: 20, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
  { id: 21, parent_id: null, title: "Grace Liu", kind: "person", updated_at: T },
  { id: 22, parent_id: null, title: "Ada Moss", kind: "person", updated_at: T },
];
const task = (fields) => ({ phase_id: 3, project_id: 2, assignee_id: null, assignee_title: "", role_id: null, role_name: "",
  role_filled: false, after_id: null, done: false, ...fields });
const PLAN = {
  phases: [{ id: 3, start: "2026-11-23", end: "2026-12-10", baseline_start: "2026-11-23", baseline_end: "2026-12-04" }],
  milestones: [], changes: [], applied: [],
  tasks: [
    task({ id: 9, title: "Sign-in page", plan_days: 4, after_id: 7, start: "2026-11-26", end: "2026-12-01" }),
    task({ id: 7, title: "API contract", plan_days: 3, assignee_id: 20, assignee_title: "Ben Ortiz", start: "2026-11-23", end: "2026-11-25" }),
    task({ id: 8, title: "Request form UI", plan_days: 8, role_id: 1, role_name: "Dev 1", start: "2026-11-23", end: "2026-12-02" }),
  ],
  roles: [
    { id: 1, project_id: 2, name: "Dev 1", person_id: null, person_title: "", tasks: 1 },
    { id: 2, project_id: 2, name: "QA", person_id: 21, person_title: "Grace Liu", tasks: 0 },
  ],
};
const tree = () => new NoteTree(NOTES);
const plan = () => new Plan(PLAN);
// Ben is on the project; Grace and Ada are not.
const people = () => new People([{ id: 20, org: "", job: "", email: "", hubs: [{ hub_id: 2, role: "Dev" }] },
  { id: 21, org: "", job: "", email: "", hubs: [] }, { id: 22, org: "", job: "", email: "", hubs: [] }]);

test("plan tasks: a phase's rows by start then title, their labels and chips", () => {
  const rows = taskRows(plan(), 3, "2026-11-23");
  assertEqual(rows.map((row) => row.label), ["API contract", "Request form UI", "Sign-in page"]);
  assertEqual(rows.map((row) => row.note), ["3 d · Ben Ortiz", "8 d", "4 d · You · after API contract"]);
  assertEqual(rows[1].role, { text: "Dev 1", filled: false });
  assertTrue(rows[1].unfilled && !rows[0].unfilled, "a role not filled draws dashed");
  assertEqual([rows[2].follows, rows[0].follows], ["task:7", null]);
  // One solid bar from start to end, through the weekend: the end day is the last working one.
  assertEqual([rows[1].start, rows[1].end], [dayNumber("2026-11-23"), dayNumber("2026-12-02")]);
  assertEqual(rows[0].detail, "23 Nov → 25 Nov");
  const chart = projectChartRows(tree(), plan(), tree().get(2), "2026-11-23");
  assertEqual(chart.map((row) => row.key), ["phase:3", "task:7", "task:8", "task:9"]);
  assertEqual(taskFacts(plan(), { ...PLAN.tasks[1], assignee_id: null }), "3 d · You");
});

test("plan tasks: the roles strip and Fill Role's words", () => {
  const [dev, qa] = plan().rolesOf(2);
  assertEqual([roleText(dev), roleText(qa)], ["Dev 1 · not filled · Fill…", "QA → Grace Liu"]);
  assertEqual([fillText({ tasks: 2 }), fillText({ tasks: 1 })], ["Its 2 tasks move to the person you pick.", "Its 1 task moves to the person you pick."]);
  assertEqual(plan().rolesOf(99), []);
});

test("plan tasks: Who lists You, the project's people and its roles; anyone typed still resolves", () => {
  const choices = whoChoices(tree(), people(), tree().get(2), plan());
  assertEqual(choices.map((each) => each.text), ["You", "Ben Ortiz", "Dev 1", "QA", "Ada Moss", "Grace Liu"]);
  assertEqual(whoSuggestions(choices), ["You", "Ben Ortiz", "Dev 1", "QA"]);
  assertEqual(resolveWho("grace liu", choices), { kind: "person", id: 21, text: "Grace Liu" });
  assertEqual(resolveWho("", choices), { kind: "you" });
  assertEqual(resolveWho("you", choices), { kind: "you" });
  assertEqual(resolveWho("ben ortiz", choices), { kind: "person", id: 20, text: "Ben Ortiz" });
  assertEqual(resolveWho("Dev 1", choices), { kind: "role", id: 1, text: "Dev 1" });
  const fresh = resolveWho(" Dev 3 ", choices);
  assertEqual([fresh, whoLine(fresh), whoLine(resolveWho("QA", choices))], [{ kind: "new", text: "Dev 3" }, 'New role "Dev 3"', ""]);
  assertEqual(whoFields(fresh), { assignee_id: null, role_id: null, role_name: "Dev 3" });
  assertEqual(whoFields({ kind: "person", id: 20 }), { assignee_id: 20, role_id: null, role_name: null });
  assertEqual(whoFields({ kind: "role", id: 1 }), { assignee_id: null, role_id: 1, role_name: null });
  assertEqual(whoFields({ kind: "you" }), { assignee_id: null, role_id: null, role_name: null });
  assertEqual(PLAN.tasks.map(whoOf), ["You", "Ben Ortiz", "Dev 1"]);
});

test("plan tasks: After offers nothing first, then the project's other tasks; a length is 1–260", () => {
  assertEqual(afterChoices(plan(), 2, 9), [["", NO_AFTER], ["7", "API contract"], ["8", "Request form UI"]]);
  assertEqual([planDays("8"), planDays(" 260 ")], [8, 260]);
  for (const bad of ["0", "261", "2.5", "", "x"]) {
    let message = "";
    try {
      planDays(bad);
    } catch (error) {
      message = error.message;
    }
    assertEqual(message, "Length is a whole number of working days, 1–260", bad);
  }
});

test("plan tasks: a template task's schedule, its line and its After choices", () => {
  const template = { items: [{ id: 1, title: "Build", tasks: [
    { id: 4, title: "Fix", parent_id: null, plan_days: 2, role_name: "Dev 1", after_task_id: null },
    { id: 5, title: "Verify", parent_id: null, plan_days: 1, role_name: "", after_task_id: 4 },
    { id: 6, title: "Notes", parent_id: null, plan_days: null, role_name: "", after_task_id: null },
    { id: 7, title: "Sub", parent_id: 4, plan_days: null, role_name: "", after_task_id: null },
  ] }] };
  const tasks = template.items[0].tasks;
  assertEqual(tasks.map((each) => templateTaskFacts(each, tasks)), ["2 d · Dev 1", "1 d · You · after Fix", "", ""]);
  assertEqual(templateAfterChoices(template, 5), [["", NO_AFTER], ["4", "Fix (Build)"]]);
  assertEqual(templateRoleNames(template), ["Dev 1"]);
  assertEqual(templateSchedule({ days: "3", who: "You", after: "4" }), { plan_days: 3, role_name: "", after_task_id: 4 });
  assertEqual(templateSchedule({ days: "", who: " QA ", after: "" }), { plan_days: null, role_name: "", after_task_id: null });
});

test("gantt: an After's elbow runs from the bar it follows down into its own start", () => {
  assertEqual(elbowSegments({ x: 30, y: 10 }, { x: 30, y: 50 }),
    [{ kind: "h", left: 30, top: 10, length: ELBOW_PX }, { kind: "v", left: 30 + ELBOW_PX, top: 10, length: 40 }]);
  assertEqual(elbowSegments({ x: 100, y: 60 }, { x: 40, y: 20 }), [{ kind: "v", left: 100, top: 20, length: 40 }]);
  const key = (k) => ganttAction({ key: k, ctrlKey: false, altKey: false, metaKey: false });
  assertEqual([key("a"), key("e"), key("t")], ["addTask", "edit", "history"]);
});

test("gantt view: task bars, a dashed role, the After line", () => {
  const box = document.createElement("div");
  document.body.append(box);
  try {
    const chart = new GanttView(box);
    chart.draw({ rows: projectChartRows(tree(), plan(), tree().get(2), "2026-11-23"), today: "2026-11-23" });
    const bars = [...box.querySelectorAll(".gantt__bar--task")];
    assertEqual(bars.length, 3);
    assertEqual(box.querySelectorAll(".gantt__bar--unfilled").length, 1);
    assertTrue(box.querySelector(".gantt__role--unfilled")?.textContent === "Dev 1", "Dev 1's chip is dashed");
    assertEqual(box.querySelectorAll(".gantt__label--task").length, 3);
    assertTrue(box.querySelectorAll(".gantt__links .gantt__link").length >= 1, "an elbow joins API contract and Sign-in page");
  } finally {
    box.remove();
  }
});

// A NotesApp stand-in: records what the dialogs would save.
function fakeApp(saved) {
  const record = (name) => async (...args) => {
    saved.push([name, ...args]);
    return { task: {}, role: {}, moved: 0 };
  };
  return {
    tree: tree(), plan: plan(), people: people(), today: () => new Date(2026, 10, 23),
    planApi: { createTask: record("createTask"), updateTask: record("updateTask"), createRole: record("createRole"),
      renameRole: record("renameRole"), fillRole: record("fillRole"), removeRole: record("removeRole") },
    changes: { send() {} }, refreshTree: async () => {}, say() {}, focusNote() {}, guard: (promise) => promise,
  };
}

const escape = (node) => node.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const openDialog = () => [...document.querySelectorAll("dialog")].at(-1);

test("plan tasks: Esc closes Add Task, Roles and Fill Role without saving", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const adding = taskDialog(app, app.tree.get(2), { phaseId: 3 });
    await Promise.resolve();
    const add = openDialog();
    assertEqual(add.querySelector(".dialog__title").textContent, "Add Task to Build");
    assertEqual([...add.querySelectorAll(".dialog__label")].map((node) => node.textContent), ["Task", "Length in working days", "Who", "After"]);
    escape(add.querySelector("input"));
    assertEqual(await adding, null);
    const roles = rolesDialog(app, app.tree.get(2));
    const list = openDialog();
    assertEqual([...list.querySelectorAll(".plan-roles__name")].map((node) => node.textContent), ["Dev 1 · not filled", "QA → Grace Liu"]);
    escape(list.querySelector("input"));
    await roles;
    const filling = fillRoleDialog(app, 1);
    const fill = openDialog();
    assertEqual([fill.querySelector(".dialog__title").textContent, fill.querySelector(".dialog__text").textContent],
      ["Fill Dev 1", "Its 1 task moves to the person you pick."]);
    escape(fill.querySelector("input"));
    assertEqual(await filling, null);
    assertEqual(saved, []);
    assertEqual(document.querySelectorAll("dialog").length, 0);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan tasks: Add Task saves the length, a new role and the After; Edit Task offers Remove", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const adding = taskDialog(app, app.tree.get(2), { phaseId: 3 });
    await Promise.resolve();
    const add = openDialog();
    const [title, days, who] = add.querySelectorAll("input");
    title.value = "Load test";
    days.value = "5";
    who.value = "Dev 3";
    add.querySelector("select").value = "8";
    add.querySelector("form").dispatchEvent(new Event("input", { bubbles: true }));
    assertEqual(add.querySelector(".dialog__live").textContent, 'New role "Dev 3"');
    add.querySelector("form").requestSubmit();
    await adding;
    assertEqual(saved, [["createTask", 3, { title: "Load test", plan_days: 5, assignee_id: null, role_id: null, role_name: "Dev 3", after_id: 8 }]]);
    const editing = taskDialog(app, app.tree.get(2), { task: app.plan.task(7) });
    await Promise.resolve();
    const edit = openDialog();
    assertEqual(edit.querySelector(".dialog__title").textContent, "Edit Task");
    assertEqual([...edit.querySelectorAll("input")].map((node) => node.value), ["API contract", "3", "Ben Ortiz"]);
    assertTrue(edit.querySelector(".dialog__button--extra")?.textContent === "Remove", "Edit Task has Remove");
    escape(edit.querySelector("input"));
    assertEqual(await editing, null);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan page: Add Task and Roles in the head, the roles strip over the chart", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    assertEqual([...section.querySelectorAll(".gantt__tool")].map((node) => node.textContent).slice(0, 4),
      ["Add Phase", "Add Milestone", "Add Task", "Roles"]);
    const strip = section.querySelector(".plan-page__roles");
    assertTrue(!strip.hidden, "the strip shows when the project has roles");
    assertEqual([...strip.querySelectorAll(".plan-page__role")].map((node) => node.textContent),
      ["Dev 1 · not filled · Fill…", "QA → Grace Liu"]);
    assertEqual(strip.querySelectorAll(".plan-page__role--unfilled").length, 1);
  } finally {
    section.remove();
  }
});
