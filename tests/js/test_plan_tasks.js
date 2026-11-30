// Scheduled tasks on a project's Gantt (spec 061; each a story's step since spec 076, whose own
// tests are test_plan_stories.js): the rows, their labels, the roles strip's words, Who in the
// dialogs, a template task's schedule, the elbow, the a key, and the dialogs closing on Esc
// without saving.
import { elbowSegments, ELBOW_PX } from "../../static/js/gantt/gantt-model.js";
import { ganttAction } from "../../static/js/gantt/gantt-keys.js";
import { GanttView } from "../../static/js/gantt/gantt-view.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Plan, dayNumber, moveImpact, movesLogged } from "../../static/js/plan/plan-model.js";
import { editDatesDialog, historyDialog, setScopeFinal } from "../../static/js/plan/plan-commands.js";
import { projectChartRows } from "../../static/js/plan/plan-rows.js";
import { PlanPage } from "../../static/js/plan/plan-page.js";
import { fillRoleDialog, rolesDialog, taskDialog } from "../../static/js/plan/plan-task-commands.js";
import { storyRows } from "../../static/js/plan/plan-stories-model.js";
import { NO_AFTER, fillText, planDays, resolveWho, roleText, taskFacts, templateAfterChoices,
  templateRoleNames, templateSchedule, templateTaskFacts, templateWouldLoop, whoChoices, whoFields, whoHint, whoLine, whoOf, whoSuggestions, whoUpdate,
  withAssignee } from "../../static/js/plan/plan-tasks-model.js";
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
  role_filled: false, done: false, story_id: fields.id, step: "Build", step_pos: 0, ...fields });
const story = (id, code, title, position, waits = []) => ({ id, project_id: 2, phase_id: 3, code, title, story_text: "", criteria: "",
  position, waits_for: waits, steps: [] });
const PLAN = {
  phases: [{ id: 3, start: "2026-11-23", end: "2026-12-10", baseline_start: "2026-11-23", baseline_end: "2026-12-04" }],
  milestones: [], changes: [], applied: [],
  tasks: [
    task({ id: 9, title: "Sign-in page", plan_days: 4, start: "2026-11-26", end: "2026-12-01" }),
    task({ id: 7, title: "API contract", plan_days: 3, assignee_id: 20, assignee_title: "Ben Ortiz", start: "2026-11-23", end: "2026-11-25" }),
    task({ id: 8, title: "Request form UI", plan_days: 8, role_id: 1, role_name: "Dev 1", start: "2026-11-23", end: "2026-12-02" }),
  ],
  roles: [
    { id: 1, project_id: 2, name: "Dev 1", person_id: null, person_title: "", tasks: 1 },
    { id: 2, project_id: 2, name: "QA", person_id: 21, person_title: "Grace Liu", tasks: 0 },
  ],
  stories: [story(7, "US1", "API contract", 1), story(8, "US2", "Request form UI", 2), story(9, "US3", "Sign-in page", 3, [7])],
};
const tree = () => new NoteTree(NOTES);
const plan = () => new Plan(PLAN);
// Ben is on the project; Grace and Ada are not.
const people = () => new People([{ id: 20, org: "", job: "", email: "", hubs: [{ hub_id: 2, role: "Dev" }] },
  { id: 21, org: "", job: "", email: "", hubs: [] }, { id: 22, org: "", job: "", email: "", hubs: [] }]);

test("plan tasks: a phase's rows in story order, their labels and chips", () => {
  const rows = storyRows(plan(), 3, "2026-11-23");
  assertEqual(rows.map((row) => row.label), ["US1 API contract · Build", "US2 Request form UI · Build", "US3 Sign-in page · Build"]);
  assertEqual(rows.map((row) => row.note), ["3 d · Ben Ortiz", "8 d", "4 d · You · after US1"]);
  assertEqual(rows[1].role, { text: "Dev 1", filled: false });
  assertTrue(rows[1].unfilled && !rows[0].unfilled, "a role not filled draws dashed");
  assertEqual([rows[2].follows, rows[0].follows], [["task:7"], []]);
  // One solid bar from start to end, through the weekend: the end day is the last working one.
  assertEqual([rows[1].start, rows[1].end], [dayNumber("2026-11-23"), dayNumber("2026-12-02")]);
  assertEqual(rows[0].detail, "Mon 23 Nov → Wed 25 Nov", "dates read as ui/dates.js says");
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

test("plan tasks: Who's live line says the names being typed, New role only when none begins with it", () => {
  const choice = (kind, id, text, listed = true) => ({ kind, id, text, listed });
  const choices = [choice("you", null, "You"), choice("person", 20, "Ben Ortiz"), choice("role", 1, "Dev 1"), choice("role", 2, "Dev 2"),
    choice("role", 3, "Dev 3"), choice("role", 4, "Dev 4"), choice("role", 5, "Dev 5"), choice("role", 6, "Ada Moss"),
    choice("person", 22, "Ada Moss", false), choice("person", 23, "Devi Rao", false)];
  assertEqual([whoHint("", choices), whoHint("  ", choices), whoHint("you", choices), whoHint("Ben Ortiz", choices), whoHint(" dev 2 ", choices)],
    ["", "", "", "", ""], "empty, You and exact names: no line");
  assertEqual([whoHint("Be", choices), whoHint("  bEN o ", choices), whoHint("Y", choices)], ["Ben Ortiz?", "Ben Ortiz?", "You?"]);
  assertEqual(whoHint("Dev", choices), "Matches: Dev 1, Dev 2, Dev 3 +3 more", "at most 3, in the choices' order");
  assertEqual(whoHint(" DEV  ", choices), "Matches: Dev 1, Dev 2, Dev 3 +3 more", "case and spaces ignored; Devi Rao too");
  assertEqual(whoHint("Dev ", choices.slice(0, 9)), "Matches: Dev 1, Dev 2, Dev 3 +2 more");
  assertEqual(whoHint("Ada", choices), "Ada Moss?", "a person and a role of one name listed once");
  assertEqual(whoHint("Ort", choices), 'New role "Ort"', "a later word isn't matched");
  assertEqual(whoHint(" Bex ", choices), 'New role "Bex"');
  assertEqual(whoHint("Dev", choices.slice(0, 4)), "Matches: Dev 1, Dev 2");
});

test("plan tasks: Edit Task's Who keeps a person who isn't among the choices (trashed), never a new role", () => {
  const choices = whoChoices(tree(), people(), tree().get(2), plan());
  const gone = { id: 50, assignee_id: 77, assignee_title: "Cal Gone", role_id: null, role_name: null };
  const kept = withAssignee(choices, gone);
  assertEqual(resolveWho(whoOf(gone), choices).kind, "new");
  assertEqual(resolveWho(whoOf(gone), kept), { kind: "person", id: 77, text: "Cal Gone" });
  assertEqual(whoFields(resolveWho(whoOf(gone), kept)), { assignee_id: 77, role_id: null, role_name: null });
  // Save with Who untouched sends no Who at all: the server refuses a trashed person's id.
  assertEqual(whoUpdate(gone, resolveWho(whoOf(gone), kept)), {});
  assertEqual(whoUpdate(gone, resolveWho("Dev 1", kept)), { assignee_id: null, role_id: 1, role_name: null });
  assertEqual(whoUpdate(gone, resolveWho("You", kept)), { assignee_id: null, role_id: null, role_name: null });
  const onRole = { id: 52, assignee_id: null, role_id: 1, role_name: "Dev 1" };
  assertEqual([whoUpdate(onRole, resolveWho("Dev 1", kept)), whoUpdate({ id: 53, assignee_id: null, role_id: null }, { kind: "you" })], [{}, {}]);
  assertEqual(whoUpdate(onRole, resolveWho("Ben Ortiz", kept)), { assignee_id: 20, role_id: null, role_name: null });
  assertEqual(whoUpdate(onRole, { kind: "new", text: "Dev 9" }), { assignee_id: null, role_id: null, role_name: "Dev 9" });
  assertEqual(whoSuggestions(kept), whoSuggestions(choices));
  // Changed to someone else, Who goes to them; a live person already among the choices isn't added twice.
  assertEqual(resolveWho("Dev 1", kept), { kind: "role", id: 1, text: "Dev 1" });
  const live = { id: 51, assignee_id: 20, assignee_title: "Ben Ortiz", role_id: null };
  assertEqual(withAssignee(choices, live), choices);
  assertEqual([withAssignee(choices, null), withAssignee(choices, { assignee_id: null })], [choices, choices]);
});

test("plan tasks: a template task's loop is seen before saving; a length is 1–260", () => {
  const template = { items: [{ id: 1, title: "Build", tasks: [
    { id: 4, title: "Fix", parent_id: null, plan_days: 2, after_task_id: null },
    { id: 5, title: "Verify", parent_id: null, plan_days: 1, after_task_id: 4 },
  ] }] };
  assertEqual([templateWouldLoop(template, 4, 5), templateWouldLoop(template, 5, 4), templateWouldLoop(template, 4, null)],
    [true, false, false]);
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
  assertEqual([key("a"), key("e"), key("E"), key("t")], ["addStory", "edit", "editStory", "history"]);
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
    // The chip shares the second line with the facts, so the row is no taller than the others.
    const meta = box.querySelector(".gantt__role--unfilled").parentElement;
    assertEqual([meta.className, meta.querySelector(".gantt__note-line")?.textContent], ["gantt__meta", "8 d"]);
    assertEqual(box.querySelectorAll(".gantt__label--task").length, 3);
    assertTrue(box.querySelectorAll(".gantt__links .gantt__link").length >= 1, "an elbow joins US1 and US3, which waits for it");
  } finally {
    box.remove();
  }
});

// A NotesApp stand-in: records what the dialogs would save.
test("gantt: a redraw keeps the focus on the tool button that had it, not the grid", () => {
  const box = document.createElement("div");
  document.body.append(box);
  const tools = () => ["Add Phase", "Roles"].map((text) => Object.assign(document.createElement("button"), { type: "button", textContent: text }));
  try {
    const chart = new GanttView(box);
    const rows = projectChartRows(tree(), plan(), tree().get(2), "2026-11-23");
    chart.draw({ rows, today: "2026-11-23", tools: tools() });
    box.querySelectorAll(".gantt__tools button")[1].focus();
    chart.draw({ rows, today: "2026-11-23", tools: tools() });
    assertTrue(document.activeElement === box.querySelectorAll(".gantt__tools button")[1], "Roles keeps the focus");
    chart.focus();
    chart.draw({ rows, today: "2026-11-23", tools: tools() });
    assertTrue(document.activeElement === box.querySelector(".gantt__grid"), "the grid keeps it too");
  } finally {
    box.remove();
  }
});

function fakeApp(saved) {
  const record = (name) => async (...args) => {
    saved.push([name, ...args]);
    return { task: {}, role: {}, moved: 0 };
  };
  return {
    tree: tree(), plan: plan(), people: people(), today: () => new Date(2026, 10, 23),
    planApi: { createStory: record("createStory"), updateStory: record("updateStory"), setSteps: record("setSteps"),
      updateTask: record("updateTask"), createRole: record("createRole"),
      renameRole: record("renameRole"), fillRole: record("fillRole"), removeRole: record("removeRole"),
      setScope: record("setScope"), setDates: async () => ({ changes: [] }) },
    changes: { send() {} }, refreshTree: async () => {}, say() {}, focusNote() {}, guard: (promise) => promise,
  };
}

const escape = (node) => node.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const openDialog = () => [...document.querySelectorAll("dialog")].at(-1);

test("plan tasks: Esc closes Edit Task, Roles and Fill Role without saving", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const editing = taskDialog(app, app.tree.get(2), { task: app.plan.task(8) });
    await Promise.resolve();
    const edit = openDialog();
    assertEqual([edit.querySelector(".dialog__title").textContent, edit.querySelector(".dialog__text").textContent],
      ["Edit Task", "US2 Request form UI · Build"]);
    assertEqual([...edit.querySelectorAll(".dialog__label")].map((node) => node.textContent), ["Length in Working Days", "Who"]);
    escape(edit.querySelector("input"));
    assertEqual(await editing, null);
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

test("plan tasks: Edit Task saves one step's days and a new role, never an After; it offers Remove", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const editing = taskDialog(app, app.tree.get(2), { task: app.plan.task(7) });
    await Promise.resolve();
    const edit = openDialog();
    assertEqual([...edit.querySelectorAll("input")].map((node) => node.value), ["3", "Ben Ortiz"]);
    assertEqual(edit.querySelectorAll("select").length, 0, "no After: a story waits for stories");
    assertTrue(edit.querySelector(".dialog__button--extra")?.textContent === "Remove", "Edit Task has Remove");
    const [days, who] = edit.querySelectorAll("input");
    days.value = "5";
    who.value = "Dev 3";
    edit.querySelector("form").dispatchEvent(new Event("input", { bubbles: true }));
    assertEqual(edit.querySelector(".dialog__live").textContent, 'New role "Dev 3"');
    edit.querySelector("form").requestSubmit();
    await editing;
    assertEqual(saved, [["updateTask", 7, { plan_days: 5, assignee_id: null, role_id: null, role_name: "Dev 3" }]]);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan tasks: Esc in a role's Rename gives the focus back to its Rename… button", async () => {
  const app = fakeApp([]);
  try {
    const roles = rolesDialog(app, app.tree.get(2));
    const list = openDialog();
    for (const focusFirst of [true, false]) {
      const rename = list.querySelectorAll(".plan-roles__button")[4];
      assertEqual(rename.textContent, "Rename…");
      // A mouse click on a Mac never focuses the button: the Add box still has the focus then.
      if (focusFirst) rename.focus();
      else list.querySelector("input").focus();
      rename.click();
      await Promise.resolve();
      escape(openDialog().querySelector("input"));
      await new Promise((resolve) => setTimeout(resolve, 0));
      const focused = document.activeElement;
      assertEqual([focused.textContent, focused.dataset.focusKey], ["Rename…", "rename:2"], focusFirst ? "focused" : "clicked");
    }
    escape(list.querySelector("input"));
    await roles;
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan page: Add Story, Roles and Plan Settings in the head, the roles strip over the chart", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    assertEqual([...section.querySelectorAll(".gantt__tool")].map((node) => node.textContent).slice(0, 5),
      ["Add Phase", "Add Milestone", "Add Story", "Roles", "Plan Settings"]);
    const strip = section.querySelector(".plan-page__roles");
    assertTrue(!strip.hidden, "the strip shows when the project has roles");
    assertEqual([...strip.querySelectorAll(".plan-page__role")].map((node) => node.textContent),
      ["Dev 1 · not filled · Fill…", "QA → Grace Liu"]);
    assertEqual(strip.querySelectorAll(".plan-page__role--unfilled").length, 1);
  } finally {
    section.remove();
  }
});

test("plan page: a click on a task's bar opens the task", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const shown = [];
    const app = { ...fakeApp([]), currentId: 2, open: async () => {}, showTask: async (id) => { shown.push(id); } };
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    const bar = [...section.querySelectorAll(".gantt__bar--task")].find((node) => node.textContent === "US1 API contract · Build");
    bar.click();
    assertEqual(shown, [7]);
  } finally {
    section.remove();
  }
});

// Scope Finalized (spec 061, 2026-11-29): until it is on, date moves aren't logged.
const AREA_NOTES = [...NOTES, { id: 30, parent_id: null, title: "Ops", kind: "area", updated_at: T },
  { id: 31, parent_id: 30, title: "Audit", kind: "milestone", updated_at: T },
  { id: 32, parent_id: 3, title: "Demo", kind: "milestone", updated_at: T }];
const scoped = (day) => new Plan({ ...PLAN, scope: { 2: day },
  milestones: [{ id: 31, day: "2026-12-01", baseline_day: "2026-12-01", done_day: "" },
    { id: 32, day: "2026-12-01", baseline_day: "2026-12-01", done_day: "" }] });

test("plan scope: finalized or not, per project; an area's milestones always log", () => {
  const notes = new NoteTree(AREA_NOTES);
  assertEqual([scoped("").scopeOf(2), scoped("2026-11-29").scopeOf(2), scoped("").scopeFinal(2), scoped("2026-11-29").scopeFinal(2)],
    ["", "2026-11-29", false, true]);
  assertTrue(new Plan(PLAN).scopeFinal(2), "a plan read without scope behaves as before it");
  assertEqual([movesLogged(notes, scoped(""), 3), movesLogged(notes, scoped(""), 32), movesLogged(notes, scoped(""), 31)], [false, false, true]);
  assertEqual([movesLogged(notes, scoped("2026-11-29"), 3), movesLogged(notes, scoped("2026-11-29"), 32)], [true, true]);
  // A move before finalizing isn't counted as the nth of anything.
  assertEqual(moveImpact(notes, scoped(""), 3, { start: "2026-11-23", end: "2026-12-11" }), "+1 d");
  assertEqual(moveImpact(notes, scoped("2026-11-29"), 3, { start: "2026-11-23", end: "2026-12-11" }), "+1 d · 1st move later");
});

test("plan scope: Edit Dates asks no why and the history says so until it is finalized", async () => {
  try {
    for (const [day, labels, text] of [["", ["Starts", "Ends"], "Scope not finalized: date moves aren't logged yet."],
      ["2026-11-29", ["Starts", "Ends", "Why It Moved (kept in its history)"], "First planned Mon 23 Nov → Fri 4 Dec, never moved"]]) {
      const app = { ...fakeApp([]), plan: scoped(day) };
      const editing = editDatesDialog(app, 3);
      await Promise.resolve();
      const edit = openDialog();
      assertEqual([...edit.querySelectorAll(".dialog__label")].map((node) => node.textContent), labels);
      escape(edit.querySelector("input"));
      await editing;
      const history = historyDialog(app, 3);
      await Promise.resolve();
      assertEqual(openDialog().querySelector(".dialog__text").textContent, text);
      escape(openDialog().querySelector("button"));
      await history;
    }
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan scope: the head's switch, on with its day; off asks first", async () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const saved = [];
    const app = { ...fakeApp(saved), currentId: 2, open: async () => {}, plan: scoped("2026-11-29") };
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 29) });
    const input = section.querySelector(".plan-page__scope-input");
    assertEqual([input.type, input.getAttribute("role"), input.checked, section.querySelector(".plan-page__scope").textContent],
      ["checkbox", "switch", true, "Scope Finalized· since 29 Nov"]);
    input.click();
    await Promise.resolve();
    const ask = openDialog();
    assertEqual(ask.querySelector(".dialog__title").textContent, "Back to planning?");
    assertEqual(input.checked, true, "still on while it asks");
    assertEqual(document.activeElement.textContent, "Cancel", "it opens on Cancel, as the other confirms do");
    escape(ask.querySelector("button"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assertEqual([input.checked, saved], [true, []], "Cancel leaves it on");
    assertTrue(await setScopeFinal(app, app.tree.get(2), true), "turning it on asks nothing");
    assertEqual(saved, [["setScope", 2, true]]);
    page.show({ tree: app.tree, plan: scoped(""), today: new Date(2026, 10, 29) });
    assertEqual([input.checked, section.querySelector(".plan-page__scope-since").textContent], [false, ""]);
    // Turning it on: no toggle of its own; the switch shows on once the server has said so.
    input.click();
    assertEqual([input.checked, saved.length], [false, 2], "off until the server answers");
    await new Promise((resolve) => setTimeout(resolve, 0));
    assertEqual([input.checked, saved[1]], [true, ["setScope", 2, true]]);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
    section.remove();
  }
});
