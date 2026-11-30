// User stories on a project's Gantt (spec 076): codes, step rows and their elbows, the loop check,
// the step list and Plan Settings, the Add Story / Edit Story form, the "US1 · Build" chip on the
// task page, and my lists leaving out steps given to someone else or a role.
import { ganttAction } from "../../static/js/gantt/gantt-keys.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { DEFAULT_STEPS, Plan } from "../../static/js/plan/plan-model.js";
import { PlanPage } from "../../static/js/plan/plan-page.js";
import { planSettingsDialog } from "../../static/js/plan/plan-settings-dialog.js";
import { HIDDEN_WAIT, checkSteps, chosenCode, codeTaken, loopText, moved, nextCode, stepDays, stepFields, stepLabel, stepRows,
  stepUsers, storyLoop, storyRows, usedText, waitChoices, waitsUpdate } from "../../static/js/plan/plan-stories-model.js";
import { storyDialog } from "../../static/js/plan/story-dialog.js";
import { headChips } from "../../static/js/tasks/task-page-model.js";
import { closeMenu, openedMenu } from "../../static/js/ui/menu.js";
import { Tasks, isMine, openTasks } from "../../static/js/tasks/tasks-model.js";
import { upNext } from "../../static/js/today/today-model.js";
import { trayGroups } from "../../static/js/week/tray-model.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";

const assertEqual = (actual, expected, message) => same(JSON.stringify(actual), JSON.stringify(expected), message);

const T = "2026-11-21T12:00:00.000Z";
const NOTES = [
  { id: 2, parent_id: null, title: "Portal", kind: "project", status: "active", updated_at: T },
  { id: 3, parent_id: 2, title: "Build", kind: "phase", updated_at: T },
  { id: 4, parent_id: 2, title: "Launch", kind: "phase", updated_at: T },
  { id: 20, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
];
const step = (id, storyId, name, pos, fields = {}) => ({ id, title: "", phase_id: 3, project_id: 2, story_id: storyId, step: name,
  step_pos: pos, plan_days: 2, assignee_id: null, assignee_title: "", role_id: null, role_name: "", role_filled: false, done: false,
  start: "2026-11-23", end: "2026-11-24", ...fields });
const story = (id, code, title, position, waits = [], fields = {}) => ({ id, project_id: 2, phase_id: 3, code, title,
  story_text: "", criteria: "", position, waits_for: waits, steps: [], ...fields });
const PLAN = {
  phases: [
    { id: 3, start: "2026-11-23", end: "2026-12-18", baseline_start: "2026-11-23", baseline_end: "2026-12-18" },
    { id: 4, start: "2026-12-21", end: "2026-12-31", baseline_start: "2026-12-21", baseline_end: "2026-12-31" },
  ],
  milestones: [], changes: [], applied: [],
  tasks: [
    step(51, 1, "Build", 0, { title: "Request form", plan_days: 3, start: "2026-11-23", end: "2026-11-25" }),
    step(52, 1, "Test", 1, { title: "Request form", role_id: 5, role_name: "QA", start: "2026-11-26", end: "2026-11-27" }),
    step(61, 2, "Build", 0, { title: "Search", assignee_id: 20, assignee_title: "Ben Ortiz", start: "2026-11-30", end: "2026-12-01" }),
  ],
  roles: [{ id: 5, project_id: 2, name: "QA", person_id: null, person_title: "", tasks: 1 }],
  stories: [story(2, "US4", "Search", 2, [1]), story(1, "US1", "Request form", 1), story(3, "US7", "Export", 3)],
  settings: { 2: ["Build", "Test"] },
};
const tree = () => new NoteTree(NOTES);
const plan = (more = {}) => new Plan({ ...PLAN, ...more });
const people = () => new People([{ id: 20, org: "", job: "", email: "", hubs: [{ hub_id: 2, role: "Dev" }] }]);

test("plan stories: the plan reads stories in priority order, their steps and the step list", () => {
  assertEqual(plan().storiesOf(2).map((each) => each.code), ["US1", "US4", "US7"]);
  assertEqual(plan().tasksOfStory(1).map((task) => task.step), ["Build", "Test"]);
  assertEqual([plan().storyOf(61)?.code, plan().storyOf(99)], ["US4", null]);
  assertEqual([plan().stepsOf(2), plan().stepsOf(99), new Plan().stepsOf(2)], [["Build", "Test"], DEFAULT_STEPS, DEFAULT_STEPS]);
  assertEqual(plan({ settings: { 2: ["Design", "Build", "Review", "Test"] } }).stepsOf(2), ["Design", "Build", "Review", "Test"]);
});

test("plan stories: a new story's ID is one past the highest US number; a code is taken case-insensitively", () => {
  assertEqual(nextCode(plan(), 2), "US8");
  assertEqual(nextCode(plan(), 99), "US1");
  assertEqual(nextCode(plan({ stories: [story(1, "Login", "A", 1), story(2, "us12", "B", 2)] }), 2), "US13");
  assertEqual([codeTaken(plan(), 2, " us4 "), codeTaken(plan(), 2, "US4", 2), codeTaken(plan(), 2, "US9")], [true, false, false]);
});

// Stories in trashed phases aren't sent, so the suggested ID can be one of theirs: left as it
// is, the server picks the next free one.
test("plan stories: a suggested ID left as it was is not sent; a typed one is", () => {
  assertEqual([chosenCode("US8", "US8"), chosenCode(" us8 ", "US8"), chosenCode("US9", "US8"), chosenCode(" Login ", "US8")],
    [null, null, "US9", "Login"]);
});

test("plan stories: Edit Story sends waits only when they change, never dropping one on a trashed phase's story", () => {
  const hidden = plan({ stories: [...PLAN.stories, story(5, "US2", "Hidden", 5, []), story(6, "US3", "Other", 6, [1, 99])] });
  const waiting = hidden.story(6);
  assertEqual(waitsUpdate(hidden, waiting, ["1"]), {}, "the same visible waits: none sent, so 99 stays");
  let message = "";
  try { waitsUpdate(hidden, waiting, []); } catch (error) { message = error.message; }
  assertEqual(message, HIDDEN_WAIT);
  assertEqual(waitsUpdate(plan(), plan().story(2), [1]), {});
  assertEqual(waitsUpdate(plan(), plan().story(2), [3, 1]), { waits_for: [3, 1] });
  assertEqual(waitsUpdate(plan(), plan().story(2), []), { waits_for: [] });
});

test("plan stories: one row per step, its elbows from the step before and the waited-for story's last step", () => {
  const rows = storyRows(plan(), 3, "2026-11-23");
  assertEqual(rows.map((row) => row.key), ["task:51", "task:52", "task:61", "story:3"]);
  assertEqual(rows.map((row) => row.label), ["US1 Request form · Build", "US1 Request form · Test", "US4 Search · Build",
    "US7 Export · no steps"]);
  assertEqual(rows.map((row) => row.follows), [[], ["task:51"], ["task:52"], []]);
  assertEqual(rows.map((row) => row.note), ["3 d · You", "2 d", "2 d · Ben Ortiz · after US1", "0 d"]);
  assertEqual([rows[2].storyId, rows[2].phaseId, rows[3].kind, Number.isNaN(rows[3].start)], [2, 3, "story", true]);
  assertEqual(stepLabel(null, { title: "Old task", step: "" }), "Old task", "a task without its story keeps its title");
  assertEqual(storyRows(plan(), 4, "2026-11-23"), []);
});

test("plan stories: waiting for a story that waits back is a loop, named by its codes", () => {
  assertEqual(storyLoop(plan(), 1, [2]), ["US1", "US4", "US1"]);
  assertEqual(loopText(storyLoop(plan(), 1, [2])), "That would make a loop: US1 waits for US4, which waits for US1");
  assertEqual([storyLoop(plan(), 1, [3]), storyLoop(plan(), 2, [1, 3]), storyLoop(plan(), null, [1])], [null, null, null]);
  assertEqual(storyLoop(plan(), 1, [1]), ["US1", "US1"], "waiting for itself");
  const chain = plan({ stories: [story(1, "US1", "A", 1), story(2, "US2", "B", 2, [1]), story(3, "US3", "C", 3, [2])] });
  assertEqual(storyLoop(chain, 1, [3]), ["US1", "US3", "US2", "US1"]);
  assertEqual(waitChoices(plan(), 2, 2), [["1", "US1 Request form"], ["3", "US7 Export"]]);
});

test("plan stories: step days 0–260, a 0-day step sends no Who; the form's step rows", () => {
  assertEqual([stepDays(""), stepDays(" 0 "), stepDays("260")], [0, 0, 260]);
  for (const bad of ["-1", "261", "1.5", "x"]) {
    let message = "";
    try {
      stepDays(bad);
    } catch (error) {
      message = error.message;
    }
    assertEqual(message, "Days are a whole number, 0–260 (0 skips the step)", bad);
  }
  assertEqual(stepFields("Build", 3, { kind: "role", id: 5 }), { step: "Build", days: 3, assignee_id: null, role_id: 5, role_name: null });
  assertEqual(stepFields("Test", 0, { kind: "new", text: "QA 2" }), { step: "Test", days: 0 });
  const project = tree().get(2);
  assertEqual(stepRows(plan(), project).map(({ step: name, days, task }) => [name, days, task]), [["Build", 1, null], ["Test", 0, null]]);
  const four = plan({ settings: { 2: ["Design", "Build", "Review", "Test"] } });
  assertEqual(stepRows(four, project, four.story(1)).map(({ step: name, days, task }) => [name, days, task?.id ?? null]),
    [["Design", 0, null], ["Build", 3, 51], ["Review", 0, null], ["Test", 2, 52]]);
});

test("plan stories: the step list's checks; a used step can't be removed", () => {
  assertEqual(checkSteps([" Design ", "Build"]), ["Design", "Build"]);
  const refused = (names) => {
    try {
      checkSteps(names);
      return "";
    } catch (error) {
      return error.message;
    }
  };
  assertEqual([refused([]), refused(["Build", " "]), refused(["Build", "build"]), refused(Array.from({ length: 13 }, (_, i) => `S${i}`)),
    refused(["x".repeat(41)])], ["A plan needs at least one step", "A step needs a name", "There is a step called build already",
    "At most 12 steps", "A step's name is at most 40 characters"]);
  assertEqual([stepUsers(plan(), 2, "Build"), stepUsers(plan(), 2, "Test"), stepUsers(plan(), 2, "Review")], [["US1", "US4"], ["US1"], []]);
  assertEqual(usedText(["US1", "US4"]), "Used by US1, US4 — move their days to 0 first.");
  assertEqual([moved(["A", "B", "C"], 1, -1), moved(["A", "B", "C"], 1, 1), moved(["A", "B"], 0, -1)], [["B", "A", "C"], ["A", "C", "B"], ["A", "B"]]);
});

test("plan stories: a and E on the Gantt are Add Story and Edit Story", () => {
  const key = (k) => ganttAction({ key: k, ctrlKey: false, altKey: false, metaKey: false });
  assertEqual([key("a"), key("E")], ["addStory", "editStory"]);
});

// A NotesApp stand-in: records what the dialogs would save.
function fakeApp(saved, planned = plan()) {
  const record = (name) => async (...args) => {
    saved.push([name, ...args]);
    return { story: {}, settings: {} };
  };
  return {
    tree: tree(), plan: planned, people: people(), today: () => new Date(2026, 10, 23),
    planApi: { createStory: record("createStory"), updateStory: record("updateStory"), setSteps: record("setSteps"), updateTask: record("updateTask") },
    changes: { send() {} }, refreshTree: async () => {}, say() {}, focusNote() {}, guard: (promise) => promise,
  };
}

const escape = (node) => node.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const openDialog = () => [...document.querySelectorAll("dialog")].at(-1);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const input = (dialog, label) => dialog.querySelector(`[aria-label="${label}"]`);

test("story dialog: Add Story's fields, its steps from the project's list, and what it sends", async () => {
  const saved = [];
  const app = fakeApp(saved, plan({ settings: { 2: ["Design", "Build", "Review", "Test"] } }));
  try {
    const adding = storyDialog(app, app.tree.get(2), { phaseId: 4 });
    await Promise.resolve();
    const add = openDialog();
    assertEqual(add.querySelector(".dialog__title").textContent, "Add Story to Launch");
    assertEqual([...add.querySelectorAll(".dialog__row-label")].map((node) => node.textContent), ["Design", "Build", "Review", "Test"]);
    assertEqual([...add.querySelectorAll(".dialog__field > .dialog__label")].map((node) => node.textContent),
      ["ID", "Title", "Phase", "Waits For", "Story Text", "Acceptance Criteria"]);
    assertEqual([add.querySelector("input").value, add.querySelector("select").value], ["US8", "4"]);
    assertEqual([...add.querySelectorAll(".dialog__check-text")].map((node) => node.textContent), ["US1 Request form", "US4 Search", "US7 Export"]);
    assertEqual(["Design", "Build", "Review", "Test"].map((name) => input(add, `${name} Days`).value), ["1", "0", "0", "0"]);
    add.querySelectorAll("input")[1].value = "Request form v2";
    input(add, "Design Days").value = "0";
    input(add, "Build Days").value = "3";
    input(add, "Test Days").value = "2";
    input(add, "Test Who").value = "QA";
    input(add, "Review Who").value = "Dev 9";
    add.querySelector(".dialog__check-box").checked = true;
    add.querySelector("textarea").value = "As a user I want a form so that I can ask";
    add.querySelector("form").requestSubmit();
    await adding;
    assertEqual(saved, [["createStory", { phase_id: 4, title: "Request form v2", story_text: "As a user I want a form so that I can ask",
      criteria: "", steps: [{ step: "Design", days: 0 }, { step: "Build", days: 3, assignee_id: null, role_id: null, role_name: null },
        { step: "Review", days: 0 }, { step: "Test", days: 2, assignee_id: null, role_id: 5, role_name: null }], waits_for: [1] }]]);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("story dialog: no phase says so; a taken ID and a loop are refused before saving", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    let message = "";
    await storyDialog({ ...app, plan: plan({ phases: [] }) }, app.tree.get(2)).catch((error) => { message = error.message; });
    assertEqual(message, "E: add a phase first: a task on the chart belongs to one");
    const editing = storyDialog(app, app.tree.get(2), { story: app.plan.story(1) });
    await Promise.resolve();
    const edit = openDialog();
    assertEqual([edit.querySelector(".dialog__title").textContent, edit.querySelector(".dialog__button--extra")], ["Edit Story", null]);
    assertEqual([...edit.querySelectorAll("input[type=text], input:not([type])")].slice(0, 2).map((node) => node.value), ["US1", "Request form"]);
    assertEqual([input(edit, "Build Days").value, input(edit, "Test Days").value, input(edit, "Test Who").value], ["3", "2", "QA"]);
    assertEqual([...edit.querySelectorAll(".dialog__check-text")].map((node) => node.textContent), ["US4 Search", "US7 Export"]);
    edit.querySelector("input").value = "US7";
    edit.querySelector("form").requestSubmit();
    await tick();
    assertEqual(edit.querySelector(".dialog__error").textContent, "US7 is already used");
    edit.querySelector("input").value = "US1";
    edit.querySelector(".dialog__check-box").checked = true;
    edit.querySelector("form").requestSubmit();
    await tick();
    assertEqual([saved, edit.querySelector(".dialog__error").textContent], [[], "That would make a loop: US1 waits for US4, which waits for US1"]);
    edit.querySelector(".dialog__check-box").checked = false;
    edit.querySelectorAll("input")[1].value = "Request form, renamed";
    edit.querySelector("form").requestSubmit();
    await editing;
    assertEqual(saved.map(([name, id, fields]) => [name, id, fields.title, "waits_for" in fields, fields.steps.map((each) => each.days)]),
      [["updateStory", 1, "Request form, renamed", false, [3, 2]]], "waits left as they were are not sent");
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan settings: the steps a row each; a used step's Remove is refused; Add saves the longer list", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const open = planSettingsDialog(app, app.tree.get(2));
    const dialog = openDialog();
    assertEqual(dialog.querySelector(".dialog__title").textContent, "Plan Settings");
    assertEqual([...dialog.querySelectorAll(".plan-roles__name")].map((node) => node.textContent), ["Build", "Test"]);
    const buttons = () => [...dialog.querySelectorAll(".plan-roles__button")];
    assertEqual(buttons().slice(0, 4).map((node) => [node.textContent, node.disabled]),
      [["↑", true], ["↓", false], ["Rename…", false], ["Remove", false]]);
    buttons()[3].click();
    await tick();
    assertEqual([saved, dialog.querySelector(".dialog__error").textContent], [[], "Used by US1, US4 — move their days to 0 first."]);
    buttons()[1].click();
    await tick();
    assertEqual(saved.at(-1), ["setSteps", 2, ["Test", "Build"], null]);
    dialog.querySelector("form input").value = "Review";
    dialog.querySelector("form").requestSubmit();
    await tick();
    assertEqual(saved.at(-1), ["setSteps", 2, ["Build", "Test", "Review"], null]);
    escape(dialog.querySelector("input"));
    await open;
    assertEqual(document.querySelectorAll("dialog").length, 0);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan settings: Rename sends the new list and the rename together", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const open = planSettingsDialog(app, app.tree.get(2));
    const dialog = openDialog();
    [...dialog.querySelectorAll(".plan-roles__button")][2].click();
    await Promise.resolve();
    const rename = openDialog();
    assertEqual(rename.querySelector(".dialog__title").textContent, "Rename Build");
    rename.querySelector("input").value = "Develop";
    rename.querySelector("form").requestSubmit();
    await tick();
    assertEqual(saved, [["setSteps", 2, ["Develop", "Test"], { from: "Build", to: "Develop" }]]);
    escape(dialog.querySelector("input"));
    await open;
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan page: E on a step row (or a story with no steps) opens Edit Story", async () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    const rows = storyRows(app.plan, 3, "2026-11-23");
    page.action("editStory", rows[1]);
    await Promise.resolve();
    assertEqual([openDialog().querySelector(".dialog__title").textContent, openDialog().querySelector("input").value], ["Edit Story", "US1"]);
    escape(openDialog().querySelector("input"));
    page.action("editStory", rows[3]);
    await Promise.resolve();
    assertEqual(openDialog().querySelector("input").value, "US7", "a story with no steps is edited from its row too");
    escape(openDialog().querySelector("input"));
    page.action("editStory", { kind: "phase", id: 3, marks: [] });
    await Promise.resolve();
    assertEqual(document.querySelectorAll("dialog").length, 0, "a phase row has no story");
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
    section.remove();
  }
});

test("story dialog: a typed ID is sent on Add Story", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const adding = storyDialog(app, app.tree.get(2), { phaseId: 3 });
    await Promise.resolve();
    const add = openDialog();
    add.querySelector("input").value = "US20";
    add.querySelectorAll("input")[1].value = "Sign-in";
    add.querySelector("form").requestSubmit();
    await adding;
    assertEqual(saved.map(([name, fields]) => [name, fields.code]), [["createStory", "US20"]]);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("plan page: a right-click on a step row's label opens its menu, and Edit Story… opens the form", async () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    const labels = [...section.querySelectorAll(".gantt__label")];
    const label = labels.find((node) => node.textContent.includes("US1 Request form · Test"));
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    label.dispatchEvent(menu);
    assertTrue(menu.defaultPrevented, "the browser's own menu stays away");
    const items = [...document.querySelectorAll(".menu [role=menuitem]")].map((node) => node.textContent);
    assertEqual(items, ["Edit Story…"]);
    document.querySelector(".menu [role=menuitem]").click();
    await Promise.resolve();
    assertEqual([openDialog().querySelector(".dialog__title").textContent, openDialog().querySelector("input").value], ["Edit Story", "US1"]);
    escape(openDialog().querySelector("input"));
    const phase = labels.find((node) => node.textContent.startsWith("Build") && !node.textContent.includes("·"));
    const plain = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    phase?.dispatchEvent(plain);
    assertTrue(!plain.defaultPrevented && !openedMenu(), "a phase row has no menu");
  } finally {
    closeMenu();
    document.querySelectorAll("dialog").forEach((node) => node.remove());
    section.remove();
  }
});

test("task page: a story's step shows its chip, US1 · Build", () => {
  const chips = headChips({ plan: plan(), sessions: [] }, { id: 51, story_id: 1, step: "Build", due: "", done: false }, new Date(2026, 10, 23));
  assertEqual(chips[0], { text: "US1 · Build", tone: "task" });
  assertEqual(headChips({ sessions: [] }, { id: 5, story_id: null, step: "", due: "", done: false }, new Date(2026, 10, 23)), []);
});

// Today, the Week tray and the open-task lists: my Build step shows, QA's Test step doesn't.
test("my lists: a step given to a person or a role is left out", () => {
  const notes = new NoteTree([{ id: 1, parent_id: null, title: "Portal", kind: "project", status: "active", updated_at: T }]);
  const task = (id, title, more = {}) => ({ id, note_id: 1, parent_id: null, title, notes: "", due: "2026-11-23", delegate_id: null,
    follow_up: "", done: false, done_day: "", position: id, snoozed_until: "", follow_up_count: 0, estimate_min: null,
    story_id: 1, step: "Build", mine: true, ...more });
  const tasks = new Tasks([task(51, "Request form"), task(52, "Request form test", { step: "Test", mine: false }),
    task(53, "Plain task", { story_id: null, step: "", mine: undefined })]);
  assertEqual([isMine({ mine: false }), isMine({ mine: true }), isMine({})], [false, true, true]);
  assertEqual(openTasks(notes, tasks).map((entry) => entry.task.id), [51, 53]);
  const settings = { settings: { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" }, upcoming: [] };
  const today = upNext({ tree: notes, tasks, sessions: [], timeSettings: settings }, new Date(2026, 10, 23, 10, 0));
  assertEqual(today.map((item) => item.taskId).sort(), [51, 53]);
  const tray = trayGroups({ tree: notes, tasks, sessions: [] }, "2026-11-23", "2026-11-23");
  assertEqual(tray.flatMap((group) => group.items.map((item) => item.entry.task.id)).sort(), [51, 53]);
});
