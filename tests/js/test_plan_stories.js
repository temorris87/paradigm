// User stories on a project's Gantt (spec 076): codes, step rows and their elbows, the loop check,
// the step list and Plan Settings, the Add Story / Edit Story form, the "US1 · Build" chip on the
// task page, and my lists leaving out steps given to someone else or a role.
import { ganttAction } from "../../static/js/gantt/gantt-keys.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { DEFAULT_STEPS, Plan, dayNumber } from "../../static/js/plan/plan-model.js";
import { PlanPage } from "../../static/js/plan/plan-page.js";
import { planSettingsDialog } from "../../static/js/plan/plan-settings-dialog.js";
import { HIDDEN_WAIT, MOVE_HINT, checkSteps, chosenCode, codeTaken, deleteStoryText, endText, loopText, moveTarget, moved,
  nextCode, nowPriorityText, priorityPlace, priorityText, stepDates, stepDays, stepFields, stepLabel, stepRows, stepUsers, storyLoop,
  storyRows, usedText, waitChoices, waitsUpdate } from "../../static/js/plan/plan-stories-model.js";
import { storyDialog } from "../../static/js/plan/story-dialog.js";
import { headChips } from "../../static/js/tasks/task-page-model.js";
import { closeMenu, openedMenu } from "../../static/js/ui/menu.js";
import { Tasks, isMine, openTasks } from "../../static/js/tasks/tasks-model.js";
import { upNext } from "../../static/js/today/today-model.js";
import { trayGroups } from "../../static/js/week/tray-model.js";
import { HUB_STORE, TAB_STORE, TaskSidebar } from "../../static/js/calendar/task-sidebar.js";
import { HUB_SECTIONS } from "../../static/js/hubs/hub-sections.js";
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

test("plan stories: a step that waited in its worker's queue gets its span and the waited words (spec 080)", () => {
  const queued = plan({ tasks: [...PLAN.tasks.slice(0, 2),
    { ...PLAN.tasks[2], queued_from: "2026-11-26", start: "2026-11-30", end: "2026-12-01" }] });
  const rows = storyRows(queued, 3, "2026-11-23");
  assertEqual(rows[2].queued, { start: dayNumber("2026-11-26"), end: dayNumber("2026-11-29") }, "ready to the day before it starts");
  assertEqual(rows[2].detail, "Mon 30 Nov → Tue 1 Dec · waited 2 working days for Ben Ortiz");
  assertEqual([rows[0].queued, rows[1].queued], [null, null], "never waited: no span");
  const done = storyRows(plan({ tasks: [{ ...PLAN.tasks[0], done: true, queued_from: "2026-11-20" }] }), 3, "2026-11-23");
  assertEqual(done[0].queued, null, "a done step isn't in the queue");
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
    planApi: { createStory: record("createStory"), updateStory: record("updateStory"), setSteps: record("setSteps"), updateTask: record("updateTask"),
      removeStory: record("removeStory"), moveStory: record("moveStory") },
    changes: { send() {} }, refreshTree: async () => {}, say() {}, focusNote() {}, guard: (promise) => promise,
  };
}

const escape = (node) => node.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const openDialog = () => [...document.querySelectorAll("dialog")].at(-1);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const input = (dialog, label) => dialog.querySelector(`[aria-label="${label}"]`);
const chipTexts = (dialog) => [...dialog.querySelectorAll(".chip-picker__chip")].map((node) => node.firstChild.textContent);

/** Add… on Waits For, then the picker's match for what is typed taken with Enter. */
async function addWait(dialog, typed) {
  dialog.querySelector(".chip-picker__add").click();
  await tick();
  const picker = openDialog();
  const box = picker.querySelector(".picker__box");
  box.value = typed;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  await tick();
}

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
      ["ID", "Title", "Phase", "Story", "Acceptance Criteria", "Waits For"]);
    assertEqual([add.querySelector("input").value, add.querySelector("select").value], ["US8", "4"]);
    assertEqual([chipTexts(add), add.querySelector(".chip-picker__add").textContent], [[], "Add…"]);
    assertEqual([add.querySelector(".dialog__subtitle"), add.querySelector(".dialog__button--extra"),
      [...add.querySelectorAll(".dialog__row-note")].map((node) => node.textContent)], [null, null, ["", "", "", ""]],
      "Add Story: no priority line, no Delete Story, no dates");
    assertEqual(["Design", "Build", "Review", "Test"].map((name) => input(add, `${name} Days`).value), ["1", "0", "0", "0"]);
    add.querySelectorAll("input")[1].value = "Request form v2";
    input(add, "Design Days").value = "0";
    input(add, "Build Days").value = "3";
    input(add, "Test Days").value = "2";
    input(add, "Test Who").value = "QA";
    input(add, "Review Who").value = "Dev 9";
    await addWait(add, "US1");
    assertEqual(chipTexts(add), ["US1 Request form"]);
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

test("story dialog: no phase opens New Phase first; Cancel makes nothing, Add Phase then opens Add Story in it", async () => {
  const saved = [];
  const app = fakeApp(saved, plan({ phases: [] }));
  let focused = 0;
  app.focusNote = () => { focused += 1; };
  app.planApi.createPhase = async (...args) => {
    saved.push(["createPhase", ...args]);
    return { note: { id: 3, title: args[1] } };
  };
  // The new phase is in the plan once the tree is read again.
  app.refreshTree = async () => { app.plan = plan(); };
  try {
    const cancelling = storyDialog(app, app.tree.get(2));
    await Promise.resolve();
    const first = openDialog();
    assertEqual([first.querySelector(".dialog__title").textContent, first.querySelector(".dialog__text").textContent],
      ['New Phase in "Portal"', "A story belongs to a phase: add the first one, and Add Story opens in it."]);
    first.querySelector(".dialog__button:not(.dialog__button--ok)").click();
    assertEqual([await cancelling, saved, focused > 0], [null, [], true]);
    const adding = storyDialog(app, app.tree.get(2));
    await Promise.resolve();
    const phase = openDialog();
    phase.querySelector("input").value = "Build";
    phase.querySelector("form").requestSubmit();
    for (let i = 0; i < 10 && openDialog()?.querySelector(".dialog__title").textContent !== "Add Story to Build"; i += 1) await tick();
    const add = openDialog();
    assertEqual([add.querySelector(".dialog__title").textContent, add.querySelector("select").value], ["Add Story to Build", "3"]);
    assertEqual(saved.map(([name, ...args]) => [name, ...args.slice(0, 2)]), [["createPhase", 2, "Build"]]);
    add.querySelectorAll("input")[1].value = "Sign-in";
    add.querySelector("form").requestSubmit();
    await adding;
    assertEqual(saved.map(([name, fields]) => [name, name === "createStory" ? fields.phase_id : null]), [["createPhase", null], ["createStory", 3]]);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("story dialog: a taken ID and a loop are refused before saving", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const editing = storyDialog(app, app.tree.get(2), { story: app.plan.story(1) });
    await Promise.resolve();
    const edit = openDialog();
    assertEqual([edit.querySelector(".dialog__title").textContent, edit.querySelector(".dialog__button--extra")?.textContent],
      ["Edit Story · US1", "Delete Story"]);
    assertEqual([...edit.querySelectorAll("input[type=text], input:not([type])")].slice(0, 2).map((node) => node.value), ["US1", "Request form"]);
    assertEqual([input(edit, "Build Days").value, input(edit, "Test Days").value, input(edit, "Test Who").value], ["3", "2", "QA"]);
    assertEqual(chipTexts(edit), []);
    edit.querySelector("input").value = "US7";
    edit.querySelector("form").requestSubmit();
    await tick();
    assertEqual(edit.querySelector(".dialog__error").textContent, "US7 is already used");
    edit.querySelector("input").value = "US1";
    await addWait(edit, "US4");
    edit.querySelector("form").requestSubmit();
    await tick();
    assertEqual([saved, edit.querySelector(".dialog__error").textContent], [[], "That would make a loop: US1 waits for US4, which waits for US1"]);
    edit.querySelector(".chip-picker__remove").click();
    assertEqual(chipTexts(edit), []);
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
    assertEqual([openDialog().querySelector(".dialog__title").textContent, openDialog().querySelector("input").value], ["Edit Story · US1", "US1"]);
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
    assertEqual([openDialog().querySelector(".dialog__title").textContent, openDialog().querySelector("input").value], ["Edit Story · US1", "US1"]);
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

// A move button that becomes disabled can't hold the focus: it goes to the step's other move button.
test("BUG-3 plan settings: a step moved to the top or bottom keeps the focus on its other move button", async () => {
  const app = fakeApp([]);
  app.planApi.setSteps = async (_, steps) => {
    app.plan = plan({ settings: { 2: steps } });
    return { settings: { project_id: 2, steps } };
  };
  try {
    const open = planSettingsDialog(app, app.tree.get(2));
    const dialog = openDialog();
    const button = (key) => dialog.querySelector(`[data-focus-key="${key}"]`);
    button("up:Test").focus();
    button("up:Test").click();
    await tick();
    assertEqual([...dialog.querySelectorAll(".plan-roles__name")].map((node) => node.textContent), ["Test", "Build"]);
    assertEqual([button("up:Test").disabled, document.activeElement?.dataset.focusKey], [true, "down:Test"]);
    button("down:Test").click();
    await tick();
    assertEqual([button("down:Test").disabled, document.activeElement?.dataset.focusKey], [true, "up:Test"]);
    escape(dialog.querySelector("input"));
    await open;
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

function storyPage() {
  const section = document.createElement("section");
  document.body.append(section);
  const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
  const page = new PlanPage(section, { app: () => app, onLeave() {} });
  page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
  const labels = [...section.querySelectorAll(".gantt__label")];
  return { section, page, labels, grid: section.querySelector(".gantt__grid"),
    testLabel: labels.find((node) => node.textContent.includes("US1 Request form · Test")) };
}

test("BUG-4 plan page: Esc on a step row's menu gives the focus back to the chart, the row still chosen", () => {
  const { section, page, grid, testLabel } = storyPage();
  try {
    testLabel.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    const item = document.querySelector(".menu [role=menuitem]");
    assertTrue(document.activeElement === item, "the menu has the focus");
    item.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    assertTrue(!openedMenu(), "closed");
    assertTrue(document.activeElement === grid, `the chart has the focus again, not ${document.activeElement?.tagName}`);
    assertEqual(page.chart.activeRow.label, "US1 Request form · Test");
  } finally {
    closeMenu();
    section.remove();
  }
});

test("BUG-5 plan page: the context-menu key on the chart opens the chosen step row's menu at its row", () => {
  const { section, page, labels, grid, testLabel } = storyPage();
  try {
    testLabel.click();
    assertTrue(document.activeElement === grid);
    const key = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    grid.dispatchEvent(key);
    assertTrue(key.defaultPrevented, "the browser's own menu stays away");
    assertTrue(openedMenu()?.anchor === testLabel, "anchored at the chosen row");
    assertEqual([...document.querySelectorAll(".menu [role=menuitem]")].map((node) => node.textContent), ["Edit Story…"]);
    closeMenu();
    labels.find((node) => node.textContent.startsWith("Build") && !node.textContent.includes("·")).click();
    const plain = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    grid.dispatchEvent(plain);
    assertTrue(!plain.defaultPrevented && !openedMenu(), "a phase row has no menu");
    assertEqual(page.chart.activeRow.kind, "phase");
  } finally {
    closeMenu();
    section.remove();
  }
});

// Two steps of one story, both mine, have the same title: each row names its step.
test("BUG-6 task lists: a story's step shows its step chip after the title", () => {
  const task = (id, title, more = {}) => ({ id, note_id: 3, parent_id: null, title, notes: "", due: "2026-11-23", delegate_id: null,
    follow_up: "", done: false, done_day: "", position: id, snoozed_until: "", follow_up_count: 0, estimate_min: null,
    story_id: 1, step: "Build", mine: true, ...more });
  const tasks = new Tasks([task(51, "Request form"), task(52, "Request form", { step: "Test" }),
    task(53, "Plain task", { story_id: null, step: "" })]);
  const planned = plan();
  const chipOf = (id, items) => items.find((each) => each.id === id)?.chip ?? null;
  const want = [{ text: "US1 · Build", tone: "task" }, { text: "US1 · Test", tone: "task" }, null];

  const ctx = { tree: tree(), tasks, plan: planned, sessions: [], today: new Date(2026, 10, 23), expanded: new Set() };
  const rows = HUB_SECTIONS.find((each) => each.key === "phaseTasks").rows(ctx, ctx.tree.get(3)).filter((row) => row.task);
  assertEqual([51, 52, 53].map((id) => chipOf(id, rows.map((row) => ({ id: row.task, chip: row.chip })))), want, "a phase's Tasks card");

  const settings = { settings: { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" }, upcoming: [] };
  const next = upNext({ tree: tree(), tasks, plan: planned, sessions: [], timeSettings: settings }, new Date(2026, 10, 23, 10, 0));
  assertEqual([51, 52, 53].map((id) => chipOf(id, next.map((item) => ({ id: item.taskId, chip: item.chip })))), want, "Today's Up Next");

  const tray = trayGroups({ tree: tree(), tasks, plan: planned, sessions: [] }, "2026-11-23", "2026-11-23")
    .flatMap((group) => group.items.map((item) => ({ id: item.entry.task.id, chip: item.chip })));
  assertEqual([51, 52, 53].map((id) => chipOf(id, tray)), want, "the Week tray");
  assertEqual(chipOf(51, trayGroups({ tree: tree(), tasks, sessions: [] }, "2026-11-23", "2026-11-23")
    .flatMap((group) => group.items.map((item) => ({ id: item.entry.task.id, chip: item.chip })))), { text: "Build", tone: "task" },
    "no story at hand: the step alone");

  const root = document.createElement("div");
  document.body.append(root);
  localStorage.removeItem(HUB_STORE);
  localStorage.removeItem(TAB_STORE);
  try {
    const side = new TaskSidebar(root, { onFilter() {} });
    side.draw({ tree: tree(), tasks, plan: planned, sessions: [], pending: [], hubs: [], today: "2026-11-23", monday: "2026-11-23" });
    const drawn = [...root.querySelectorAll(".cal-task")].map((row) => [row.querySelector(".cal-task__title")?.textContent,
      row.querySelector(".chip")?.textContent ?? ""]);
    assertEqual(drawn.sort(), [["Plain task", ""], ["Request form", "US1 · Build"], ["Request form", "US1 · Test"]]);
  } finally {
    root.remove();
  }
});

// ---- spec 083: Edit Story's whole-story form, Delete Story, the story name's click, J / K ----

test("edit story: the priority line, a step's dates, the delete confirm's words", () => {
  assertEqual([priorityPlace(plan(), plan().story(2)), priorityPlace(plan(), plan().story(3))], [{ place: 2, count: 3 }, { place: 3, count: 3 }]);
  assertEqual(priorityText(plan(), plan().story(1), "2026-11-23"), "Priority 1 of 3 · ends Fri 27 Nov", "ends on its last step's end");
  assertEqual(priorityText(plan(), plan().story(3), "2026-11-23"), "Priority 3 of 3", "no steps: no end");
  assertEqual(nowPriorityText(plan(), plan().story(2)), "US4 is now priority 2 of 3");
  assertEqual([stepDates({ start: "2026-12-07", end: "2026-12-10" }, "2026-11-23"), stepDates({ start: "2026-11-30", end: "2026-12-03" }, "2026-11-23"),
    stepDates({ start: "2026-12-07", end: "2026-12-07" }, "2026-11-23"), stepDates(null)],
  ["Mon 7 – Thu 10 Dec", "Mon 30 Nov – Thu 3 Dec", "Mon 7 Dec", ""]);
  assertEqual([deleteStoryText(2), deleteStoryText(1), deleteStoryText(0)], ["Its 2 step tasks are removed (their logged time stays); stories that wait for it stop waiting.",
    "Its step task is removed (their logged time stays); stories that wait for it stop waiting.", "It has no step tasks."]);
});

test("J / K: the neighbour in the same phase, none at its ends; other phases' stories are skipped", () => {
  // US9 in Launch sits between US1 and US4 in the priority, but not on Build's rows.
  const mixed = plan({ stories: [...PLAN.stories, story(9, "US9", "Elsewhere", 1.5, [], { phase_id: 4 })] });
  const code = (found) => found?.code ?? null;
  assertEqual([code(moveTarget(mixed, mixed.story(1), 1)), code(moveTarget(mixed, mixed.story(2), -1)), code(moveTarget(mixed, mixed.story(2), 1))],
    ["US4", "US1", "US7"]);
  assertEqual([code(moveTarget(mixed, mixed.story(1), -1)), code(moveTarget(mixed, mixed.story(3), 1)), code(moveTarget(mixed, mixed.story(9), 1)),
    code(moveTarget(mixed, mixed.story(9), -1))], [null, null, null, null]);
  assertEqual([endText(mixed.story(1), "Build", -1), endText(mixed.story(3), { title: "Build" }, 1)],
    ["US1 is first in Build already", "US7 is last in Build already"]);
});

test("story rows: a step row's story name is its own part of the label", () => {
  const rows = storyRows(plan(), 3, "2026-11-23");
  assertEqual(rows.map((row) => row.nameLink), ["US1 Request form", "US1 Request form", "US4 Search", "US7 Export"]);
});

function movePage({ archived = false, planned = plan() } = {}) {
  const section = document.createElement("section");
  document.body.append(section);
  const saved = [];
  const said = [];
  const app = { ...fakeApp(saved, planned), currentId: 2, open: async () => {}, say: (text) => said.push(text) };
  if (archived) app.tree = new NoteTree(NOTES.map((note) => (note.id === 2 ? { ...note, archived_at: T } : note)));
  const page = new PlanPage(section, { app: () => app, onLeave() {} });
  page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
  return { section, page, app, saved, said };
}

test("plan page: J and K move the chosen story, say its new place; at an end or on a phase they only say why", async () => {
  const { section, page, app, saved, said } = movePage();
  try {
    const rows = storyRows(app.plan, 3, "2026-11-23");
    app.refreshTree = async () => {
      app.plan = plan({ stories: [story(2, "US4", "Search", 1, [1]), story(1, "US1", "Request form", 2), story(3, "US7", "Export", 3)] });
    };
    await page.moveStory(app, app.tree.get(2), rows[0], 1);
    assertEqual([saved, said.at(-1)], [[["moveStory", 1, 1]], "US1 is now priority 2 of 3"]);
    app.plan = plan();
    app.refreshTree = async () => {};
    await page.moveStory(app, app.tree.get(2), rows[3], 1);
    assertEqual(said.at(-1), "US7 is last in Build already");
    page.action("moveStoryUp", rows[3]);
    await tick();
    assertEqual([saved.at(-1), said.at(-1)], [["moveStory", 3, -1], "US7 is now priority 3 of 3"]);
    page.action("moveStoryUp", rows[0]);
    await tick();
    assertEqual(said.at(-1), "US1 is first in Build already");
    page.action("moveStoryDown", { kind: "phase", id: 3, marks: [] });
    await tick();
    assertEqual(said.at(-1), MOVE_HINT);
    assertEqual(saved.map(([name]) => name), ["moveStory", "moveStory"], "only the moves that could happen were sent");
  } finally {
    section.remove();
  }
});

test("plan page: on an archived project J, K, e on a story's row and a name's click do nothing", async () => {
  const { section, page, app, saved, said } = movePage({ archived: true });
  try {
    const rows = storyRows(app.plan, 3, "2026-11-23");
    page.action("moveStoryDown", rows[0]);
    page.action("moveStoryUp", { kind: "phase", id: 3, marks: [] });
    page.action("edit", rows[3]);
    await tick();
    assertEqual([saved, said, document.querySelectorAll("dialog").length], [[], [], 0]);
    assertEqual(section.querySelectorAll(".gantt__name-link").length, 0, "no name is a link");
  } finally {
    section.remove();
  }
});

test("plan page: a click on a story's name opens Edit Story; the step part only chooses the row; e on a story's row too", async () => {
  const { section, page, app } = movePage();
  try {
    const label = [...section.querySelectorAll(".gantt__label")].find((node) => node.textContent.includes("US4 Search · Build"));
    const link = label.querySelector(".gantt__name-link");
    assertEqual([link.textContent, label.querySelector(".gantt__name").textContent], ["US4 Search", "US4 Search · Build"]);
    label.querySelector(".gantt__name").click();
    await tick();
    assertEqual([document.querySelectorAll("dialog").length, page.chart.activeRow.label], [0, "US4 Search · Build"]);
    link.click();
    await tick();
    assertEqual(openDialog().querySelector(".dialog__title").textContent, "Edit Story · US4");
    assertEqual(openDialog().querySelector(".dialog__subtitle").textContent, "Priority 2 of 3 · ends Tue 1 Dec");
    assertEqual([...openDialog().querySelectorAll(".dialog__row-note")].map((node) => node.textContent), ["Mon 30 Nov – Tue 1 Dec", ""]);
    assertEqual(chipTexts(openDialog()), ["US1 Request form"]);
    assertEqual(openDialog().querySelector(".dialog__below").textContent,
      "Steps come from the project's step list (Plan Settings). 0 d skips a step for this story.");
    escape(openDialog().querySelector("input"));
    page.action("edit", storyRows(app.plan, 3, "2026-11-23")[3]);
    await tick();
    assertEqual(openDialog().querySelector(".dialog__title").textContent, "Edit Story · US7", "e on a story's own row");
    escape(openDialog().querySelector("input"));
    page.action("edit", storyRows(app.plan, 3, "2026-11-23")[0]);
    await tick();
    assertEqual(openDialog().querySelector(".dialog__title").textContent, "Edit Task", "e on a step row keeps Edit Task");
    escape(openDialog().querySelector("input"));
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
    section.remove();
  }
});

test("delete story: Cancel goes back to the form with its edits; Delete removes it and says so", async () => {
  const saved = [];
  const said = [];
  const app = { ...fakeApp(saved), say: (text) => said.push(text) };
  try {
    const editing = storyDialog(app, app.tree.get(2), { story: app.plan.story(1) });
    await Promise.resolve();
    const edit = openDialog();
    edit.querySelectorAll("input")[1].value = "Edited title";
    edit.querySelector(".dialog__button--extra").click();
    await tick();
    const sure = openDialog();
    assertTrue(sure !== edit, "the confirm is over the form");
    assertEqual([sure.querySelector(".dialog__title").textContent, sure.querySelector(".dialog__text").textContent],
      ["Delete US1 Request form?", "Its 2 step tasks are removed (their logged time stays); stories that wait for it stop waiting."]);
    assertTrue(sure.querySelector(".dialog__button--ok").classList.contains("dialog__button--danger"), "Delete is red");
    [...sure.querySelectorAll(".dialog__button")].find((node) => node.textContent === "Cancel").click();
    await tick();
    assertTrue(edit.isConnected && edit.querySelectorAll("input")[1].value === "Edited title", "back on the form, its edits kept");
    edit.querySelector(".dialog__button--extra").click();
    await tick();
    openDialog().querySelector("form").requestSubmit();
    assertEqual(await editing, "deleted");
    assertEqual([saved, said], [[["removeStory", 1]], ["US1 deleted"]]);
    assertEqual(document.querySelectorAll("dialog").length, 0);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("edit story: removing a chip while it waits for a story in a trashed phase is refused at Save", async () => {
  const saved = [];
  const hidden = plan({ stories: [...PLAN.stories, story(6, "US3", "Other", 6, [1, 99])] });
  const app = fakeApp(saved, hidden);
  try {
    const editing = storyDialog(app, app.tree.get(2), { story: hidden.story(6) });
    await Promise.resolve();
    const edit = openDialog();
    assertEqual(chipTexts(edit), ["US1 Request form"], "the trashed phase's story has no chip");
    edit.querySelector(".chip-picker__remove").click();
    edit.querySelector("form").requestSubmit();
    await tick();
    assertEqual([saved, edit.querySelector(".dialog__error").textContent], [[], HIDDEN_WAIT]);
    escape(edit.querySelector("input"));
    await editing;
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("J and K on the Gantt are moveStoryDown and moveStoryUp", () => {
  const key = (k) => ganttAction({ key: k, ctrlKey: false, altKey: false, metaKey: false });
  assertEqual([key("J"), key("K"), key("j"), key("k")], ["moveStoryDown", "moveStoryUp", "next", "previous"]);
});
