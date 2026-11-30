// Paste Stories (spec 082): the words read from the server's dry runs (paste-model.js), the AI
// prompt, the Paste dialog (its dry run on typing, Add n Stories), the Preview (Apply, the
// remove box, Cancel back), P on the Gantt and the head's Paste Stories button.
import { ganttAction } from "../../static/js/gantt/gantt-keys.js";
import { viewTable } from "../../static/js/layout/view-keys.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { PlanPage } from "../../static/js/plan/plan-page.js";
import { COPIED, COPY_REFUSED, pasteStoriesDialog } from "../../static/js/plan/paste-dialog.js";
import { NOTHING_CHANGES, PROBLEMS_SHOWN, addedText, aiPrompt, appliedText, endText, leftOutLines, nextNumber, pasteCounts,
  pasteIntro, previewSections, problemLines, promptNumber, submitText } from "../../static/js/plan/paste-model.js";
import { ApiError } from "../../static/js/notes/api.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";

const assertEqual = (actual, expected, message) => same(JSON.stringify(actual), JSON.stringify(expected), message);

const T = "2026-11-21T12:00:00.000Z";
const NOTES = [
  { id: 2, parent_id: null, title: "Acme returns", kind: "project", status: "active", updated_at: T },
  { id: 3, parent_id: 2, title: "Build", kind: "phase", updated_at: T },
  { id: 4, parent_id: 2, title: "Launch", kind: "phase", updated_at: T },
  { id: 20, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
];
const PHASES = [
  { id: 3, start: "2026-11-23", end: "2026-12-18", baseline_start: "2026-11-23", baseline_end: "2026-12-18" },
  { id: 4, start: "2026-12-21", end: "2026-12-31", baseline_start: "2026-12-21", baseline_end: "2026-12-31" },
];
const ROLES = [{ id: 5, project_id: 2, name: "QA", person_id: null, person_title: "", tasks: 0 }];
const story = (id, code, title, position) => ({ id, project_id: 2, phase_id: 3, code, title, story_text: "", criteria: "", position,
  waits_for: [], steps: [] });
const plan = (more = {}) => new Plan({ phases: PHASES, milestones: [], changes: [], applied: [], tasks: [], roles: ROLES, stories: [],
  settings: { 2: ["Build", "Test"] }, ...more });
const people = () => new People([{ id: 20, org: "", job: "", email: "", hubs: [{ hub_id: 2, role: "Dev" }] }]);

const ANSWER = {
  applied: false, stories: 8, steps: 16,
  problems: [{ line: 23, code: "US6", message: "US6 · Build: \"three d\": days must be a whole number from 0 to 260" }],
  new: [{ code: "US9", title: "Partial refunds", summary: "Build 3 d · Dev 2 → Test 1 d · QA" }],
  changed: [{ id: 43, code: "US2", title: "Choose items and reason", changes: ["Build 4 d → 5 d", "Priority 4 → 2"] }],
  missing: [{ id: 45, code: "US3", title: "Print a shipping label", steps: 2 }, { id: 46, code: "US7", title: "Email the label", steps: 1 }],
  unchanged: 1, removed: 0, plan_end_before: "2026-12-24", plan_end: "2027-01-05", end_shift: 7,
};
const EMPTY = { applied: false, stories: 0, steps: 0, problems: [], new: [], changed: [], missing: [], unchanged: 0, removed: 0,
  plan_end_before: "", plan_end: "", end_shift: 0 };

test("paste model: the chips, problems and submit words come from the dry run's answer", () => {
  assertEqual(pasteCounts(null), [], "nothing pasted yet: no chips");
  assertEqual(pasteCounts(ANSWER), [{ text: "8 stories · 16 steps", tone: "success" }, { text: "1 problem", tone: "danger" }]);
  assertEqual(pasteCounts({ ...EMPTY, stories: 1, steps: 1 }), [{ text: "1 story · 1 step", tone: "success" }]);
  assertEqual(problemLines(ANSWER), ["US6 · Build: \"three d\": days must be a whole number from 0 to 260. Fix it here, or add the rest and fix US6 after."]);
  const many = { problems: Array.from({ length: 7 }, (_, i) => ({ line: i, code: "", message: `Line ${i}: wrong` })) };
  const lines = problemLines(many);
  assertEqual([lines.length, lines[0], lines[5]], [6, "Line 0: wrong. Fix it here, or add the rest and fix it after.", "and 2 more"]);
  assertEqual(problemLines(null), []);
  assertEqual([submitText(null, false), submitText(ANSWER, false), submitText({ stories: 1 }, false), submitText(ANSWER, true), submitText(EMPTY, true)],
    [{ text: "Add Stories", disabled: true }, { text: "Add 8 Stories", disabled: false }, { text: "Add 1 Story", disabled: false },
      { text: "Preview…", disabled: false }, { text: "Preview…", disabled: true }]);
});

test("paste model: the Preview's chips, lists, remove box and the nothing line", () => {
  const view = previewSections(ANSWER);
  assertEqual(view.chips, [{ text: "1 new", tone: "success" }, { text: "1 changed", tone: "info" }, { text: "2 not in the paste", tone: "neutral" }]);
  assertEqual(view.added, [{ head: "US9 Partial refunds", detail: "Build 3 d · Dev 2 → Test 1 d · QA" }]);
  assertEqual(view.changed, [{ head: "US2 Choose items and reason", detail: "Build 4 d → 5 d · Priority 4 → 2" }]);
  assertEqual(view.missing.map((each) => each.head), ["US3 Print a shipping label", "US7 Email the label"]);
  assertEqual([view.missingHeading, previewSections(ANSWER, { removeMissing: true }).missingHeading],
    ["Not in the Paste (kept)", "Not in the Paste (removed)"]);
  assertEqual(view.removeLabel, "Remove them (2 stories, 3 steps; their tasks are removed)");
  assertEqual(previewSections({ ...EMPTY, missing: [{ id: 1, code: "US3", title: "A", steps: 1 }] }).removeLabel,
    "Remove them (1 story, 1 step; their tasks are removed)");
  assertEqual([view.nothing, previewSections({ ...EMPTY, stories: 2, unchanged: 2 }).nothing], ["", NOTHING_CHANGES]);
  assertEqual(previewSections({ ...EMPTY, unchanged: 2 }).chips, [], "no zero chips");
});

test("paste model: the end line, later in red, earlier in green, else plain", () => {
  const today = "2026-11-29";
  assertEqual(endText(ANSWER, today), { text: "Ends Thu 24 Dec → Tue 5 Jan 2027 (+7 working days)", tone: "later" });
  assertEqual(endText({ plan_end_before: "2026-12-24", plan_end: "2026-12-22", end_shift: -2 }, today),
    { text: "Ends Thu 24 Dec → Tue 22 Dec (−2 working days)", tone: "earlier" });
  assertEqual(endText({ plan_end_before: "2026-12-24", plan_end: "2026-12-28", end_shift: 1 }, today).text,
    "Ends Thu 24 Dec → Mon 28 Dec (+1 working day)");
  assertEqual(endText({ plan_end_before: "2026-12-24", plan_end: "2026-12-24", end_shift: 0 }, today),
    { text: "Ends Thu 24 Dec (no change)", tone: "same" });
  assertEqual([endText(EMPTY, today), endText({ ...EMPTY, plan_end: "2026-12-24" }, today).text], [null, "Ends Thu 24 Dec"]);
});

test("paste model: the status lines, the next US number and the dialog's lines", () => {
  assertEqual([addedText({ ...EMPTY, stories: 8, new: new Array(8).fill({}) }, "Build"), addedText({ ...EMPTY, stories: 1, new: [{}] }, "Build")],
    ["8 stories added to Build", "1 story added to Build"]);
  const applied = { ...ANSWER, new: [{}, {}], changed: [{}, {}, {}], removed: 3 };
  assertEqual([appliedText(applied, false), appliedText(applied, true)], ["2 added, 3 changed", "2 added, 3 changed, 3 removed"]);
  assertEqual([nextNumber([]), nextNumber(["US1", "us12", "Login", "US3"])], [1, 13]);
  assertEqual([promptNumber("US8", ["US1", "US3"]), promptNumber(null, ["US1", "US3"]), promptNumber("Login", ["US2"])], [8, 4, 3],
    "the server's next ID (trashed phases' stories counted) wins over the live stories' count");
  assertEqual([plan({ next_codes: { 2: "US8" } }).nextCodeOf(2), plan().nextCodeOf(2)], ["US8", null]);
  const many = Array.from({ length: PROBLEMS_SHOWN + 2 }, (_, n) => ({ line: n + 1, code: "", message: `P${n}` }));
  assertEqual([leftOutLines([]), leftOutLines(many).length, leftOutLines(many).at(-1)], [[], PROBLEMS_SHOWN + 1, "and 2 more"]);
  assertEqual(pasteIntro(["Build", "Test"], ["You", "Ben Ortiz", "Dev 2", "QA"], "Build"), [
    "One block per story, most important first. Steps: Build → Test (Plan Settings). Who: You, Ben Ortiz, Dev 2, QA, or a new role.",
    "New stories go into Build."]);
});

test("paste model: the AI prompt, a step line per project step, numbered from the next free US", () => {
  const prompt = aiPrompt({ title: "Acme returns" }, ["Build", "Test"], ["You", "Ben Ortiz", "Dev 2", "QA"], 1);
  assertEqual(prompt.split("\n"), [
    "Write the user stories for \"Acme returns\".",
    "",
    "Give them in priority order, most important first, in exactly this format, one",
    "block per story and nothing else:",
    "",
    "## US1 · <short title>",
    "As a <who>, I want <what>, so that <why>.",
    "Criteria:",
    "- <a testable acceptance criterion>",
    "Build: <whole working days> d · <who>",
    "Test: <whole working days> d · <who>",
    "Waits for: <story IDs, comma-separated, or —>",
    "",
    "Steps, in this order: Build, Test.",
    "Who is one of: You, Ben Ortiz, Dev 2, QA.",
    "Number the stories US1, US2, … and use each ID once.",
    "Keep stories small: no step longer than 10 days.",
    "",
    "The build:",
    "<describe it here>",
  ]);
  const later = aiPrompt({ title: "X" }, ["Design", "Build"], ["You"], 9);
  assertTrue(later.includes("Number the stories US9, US10, …") && later.includes("Design: <whole working days> d · <who>\nBuild:"));
});

test("paste keys: P on the Gantt is Paste Stories; a plan template doesn't list it", () => {
  assertEqual(ganttAction({ key: "P", shiftKey: true, ctrlKey: false, altKey: false, metaKey: false }), "pasteStories");
  const actions = (view) => viewTable(view).table.map((each) => each.action);
  assertTrue(actions("plan").includes("pasteStories") && !actions("template").includes("pasteStories"));
});

// A NotesApp stand-in: pasteStories answers with reply(text, options) and records each call.
function fakeApp(calls, { planned = plan(), reply = () => ANSWER } = {}) {
  const said = [];
  const app = {
    tree: new NoteTree(NOTES), plan: planned, people: people(), today: () => new Date(2026, 10, 29), said, sent: [],
    planApi: {
      pasteStories: async (projectId, phaseId, text, options) => {
        calls.push([projectId, phaseId, text, options]);
        return reply(text, options);
      },
    },
    changes: { send(message) { app.sent.push(message); } }, refreshTree: async () => {}, say(text) { said.push(text); },
    focusNote() {}, guard: (promise) => promise,
  };
  return app;
}

const dialogs = () => [...document.querySelectorAll("dialog")];
const openDialog = () => dialogs().filter((node) => node.open).at(-1);
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const type = (area, text) => {
  area.value = text;
  area.dispatchEvent(new Event("input", { bubbles: true }));
};
const key = (node, name, more = {}) => node.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more }));
const texts = (root, selector) => [...root.querySelectorAll(selector)].map((node) => node.textContent);
const cleanUp = () => dialogs().forEach((node) => node.remove());

test("paste dialog: its lines, no chips until a dry run answers, then Add n Stories adds them", async () => {
  const calls = [];
  const app = fakeApp(calls, { reply: (text, { dryRun }) => ({ ...ANSWER, applied: !dryRun, new: new Array(3).fill(ANSWER.new[0]), stories: 3, steps: 5 }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { phaseId: 4, delay: 0 });
    await Promise.resolve();
    const paste = openDialog();
    assertEqual(paste.querySelector(".dialog__title").textContent, "Paste Stories into Acme returns");
    assertEqual(texts(paste, ".paste-dialog__line"), [
      "One block per story, most important first. Steps: Build → Test (Plan Settings). Who: You, Ben Ortiz, QA, or a new role.",
      "New stories go into Launch."]);
    const area = paste.querySelector("textarea");
    const ok = paste.querySelector(".dialog__button--ok");
    assertEqual([document.activeElement === area, texts(paste, ".chip"), ok.textContent, ok.disabled], [true, [], "Add Stories", true]);
    key(area, "Enter", { ctrlKey: true });
    await tick();
    assertEqual(calls.length, 0, "Ctrl-Enter on an empty box does nothing");
    type(area, "## US1 · Start a return\nBuild: 5 d · Ben Ortiz");
    await tick(5);
    assertEqual(calls, [[2, 4, "## US1 · Start a return\nBuild: 5 d · Ben Ortiz", { removeMissing: false, dryRun: true }]]);
    assertEqual(texts(paste, ".chip"), ["3 stories · 5 steps", "1 problem"]);
    assertTrue(texts(paste, ".paste-dialog__problem")[0].endsWith("Fix it here, or add the rest and fix US6 after."));
    assertEqual([ok.textContent, ok.disabled], ["Add 3 Stories", false]);
    key(area, "Enter", { ctrlKey: true });
    assertEqual(await opening, true);
    assertEqual(calls.at(-1)[3], { removeMissing: false, dryRun: false });
    assertEqual([app.said, app.sent], [["3 stories added to Launch"], [{ type: "changed", what: ["plan", "tasks"] }]]);
    assertEqual(dialogs().length, 0);
  } finally {
    cleanUp();
  }
});

test("paste dialog: only the latest dry run is drawn; emptying the box clears the chips", async () => {
  const calls = [];
  let release = null;
  const app = fakeApp(calls, { reply: (text) => (text === "slow" ? new Promise((resolve) => { release = () => resolve({ ...ANSWER, stories: 99 }); })
    : { ...ANSWER, stories: 2 }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0 });
    await Promise.resolve();
    const paste = openDialog();
    const area = paste.querySelector("textarea");
    type(area, "slow");
    await tick(5);
    type(area, "fast");
    await tick(5);
    release();
    await tick();
    assertEqual(texts(paste, ".chip")[0], "2 stories · 16 steps", "the older answer arriving late is dropped");
    type(area, "  ");
    await tick(5);
    assertEqual(texts(paste, ".chip"), []);
    key(area, "Escape");
    assertEqual(await opening, null);
  } finally {
    cleanUp();
  }
});

test("paste dialog: a refused dry run shows its words and keeps the submit off", async () => {
  const app = fakeApp([], { reply: () => { throw new Error("Nothing to add: paste at least one story, starting with ## US1 · Title"); } });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0 });
    await Promise.resolve();
    const paste = openDialog();
    type(paste.querySelector("textarea"), "hello");
    await tick(5);
    assertEqual(texts(paste, ".paste-dialog__problem"), ["Nothing to add: paste at least one story, starting with ## US1 · Title"]);
    assertTrue(paste.querySelector(".dialog__button--ok").disabled);
    paste.querySelector(".dialog__buttons .dialog__button").click();
    assertEqual(await opening, null);
    let message = "";
    await pasteStoriesDialog({ ...app, plan: plan({ phases: [] }) }, app.tree.get(2)).catch((error) => { message = error.message; });
    assertEqual(message, "E: add a phase first: a task on the chart belongs to one");
  } finally {
    cleanUp();
  }
});

test("paste dialog: a dry run refused with a 200 error answer is drawn as the 400 would be", async () => {
  const problems = [{ line: 1, code: "US7", message: "US7 is used by a story in a trashed phase: the story is left out (restore the phase, or use another ID)" }];
  const nothing = "Nothing to add: paste at least one story, starting with ## US1 · Title";
  const app = fakeApp([], { reply: () => ({ applied: false, stories: 0, steps: 0, problems, new: [], changed: [], missing: [],
    unchanged: 0, removed: 0, plan_end_before: "", plan_end: "", end_shift: 0, error: nothing }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0 });
    await Promise.resolve();
    const paste = openDialog();
    type(paste.querySelector("textarea"), "## US7 · Again");
    await tick(5);
    assertEqual(texts(paste, ".paste-dialog__problem"), [nothing, problems[0].message]);
    assertEqual(paste.querySelectorAll(".paste-dialog__chips").length, 0);
    assertTrue(paste.querySelector(".dialog__button--ok").disabled);
    key(paste.querySelector("textarea"), "Escape");
    assertEqual(await opening, null);
  } finally {
    cleanUp();
  }
});

test("paste dialog: a dry run with no block left shows the problems that left them out", async () => {
  const problems = [{ line: 1, code: "US7", message: "US7 is used by a story in a trashed phase: the story is left out (restore the phase, or use another ID)" }];
  const nothing = "Nothing to add: paste at least one story, starting with ## US1 · Title";
  const app = fakeApp([], { reply: () => { throw new ApiError(400, nothing, { error: nothing, problems }); } });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0 });
    await Promise.resolve();
    const paste = openDialog();
    type(paste.querySelector("textarea"), "## US7 · Again");
    await tick(5);
    assertEqual(texts(paste, ".paste-dialog__problem"), [nothing, problems[0].message]);
    assertTrue(paste.querySelector(".dialog__button--ok").disabled);
    key(paste.querySelector("textarea"), "Escape");
    assertEqual(await opening, null);
  } finally {
    cleanUp();
  }
});

test("paste dialog: the AI Prompt numbers from the server's next ID, trashed phases' stories counted", async () => {
  const app = fakeApp([], { planned: plan({ stories: [story(1, "US4", "Start a return", 1)], next_codes: { 2: "US8" } }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0 });
    await Promise.resolve();
    openDialog().querySelector(".paste-dialog__prompt").click();
    const box = openDialog().querySelector("textarea");
    assertTrue(box.value.includes("Number the stories US8, US9, …"), box.value);
    key(box, "Escape");
    key(openDialog(), "Escape");
    await opening;
  } finally {
    cleanUp();
  }
});

test("paste dialog: two quick submits open one Preview", async () => {
  const calls = [];
  const app = fakeApp(calls, { planned: plan({ stories: [story(1, "US2", "Choose items and reason", 1)] }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 1000 });
    await Promise.resolve();
    const paste = openDialog();
    type(paste.querySelector("textarea"), "## US2 · Choose items and reason");
    key(paste.querySelector("textarea"), "Enter", { ctrlKey: true });
    key(paste.querySelector("textarea"), "Enter", { ctrlKey: true });
    await tick(5);
    assertEqual([dialogs().filter((node) => node.classList.contains("paste-preview")).length, calls.length], [1, 1]);
    key(openDialog(), "Escape");
    key(openDialog(), "Escape");
    await opening;
  } finally {
    cleanUp();
  }
});

test("paste preview: a second quick Ctrl-Enter or a key repeat doesn't apply the Preview it opened", async () => {
  const calls = [];
  const app = fakeApp(calls, { planned: plan({ stories: [story(1, "US2", "Choose items and reason", 1)] }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0, settle: 40 });
    await Promise.resolve();
    const area = openDialog().querySelector("textarea");
    type(area, "## US6 · Profile\nBuild: 3 d");
    await tick(5);
    key(area, "Enter", { ctrlKey: true });
    const preview = openDialog();
    assertTrue(preview.classList.contains("paste-preview"), "the dry run in hand opens the Preview at once");
    assertEqual(document.activeElement, preview.querySelector(".dialog__button--ok"));
    const second = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true });
    document.activeElement.dispatchEvent(second);
    await tick();
    assertEqual([preview.open, second.defaultPrevented], [true, true], "the second tap is eaten, not applied");
    await tick(50);
    key(document.activeElement, "Enter", { ctrlKey: true, repeat: true });
    await tick();
    assertEqual([preview.open, calls.filter(([, , , options]) => !options.dryRun).length], [true, 0], "a key repeat doesn't apply");
    key(document.activeElement, "Enter", { ctrlKey: true });
    assertEqual(await opening, true);
    assertEqual(calls.at(-1)[3], { removeMissing: false, dryRun: false });
  } finally {
    cleanUp();
  }
});

test("paste dialog: the AI Prompt shows the prompt, copies it, and Close goes back", async () => {
  const copied = [];
  const app = fakeApp([], { planned: plan({ stories: [story(1, "US4", "Start a return", 1)] }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0, clipboard: { writeText: async (text) => { copied.push(text); } } });
    await Promise.resolve();
    const paste = openDialog();
    type(paste.querySelector("textarea"), "kept text");
    paste.querySelector(".paste-dialog__prompt").click();
    const prompt = openDialog();
    assertEqual([prompt.querySelector(".dialog__title").textContent, paste.open], ["AI Prompt for Acme returns", false]);
    const box = prompt.querySelector("textarea");
    assertTrue(box.readOnly && box.value.includes("Who is one of: You, Ben Ortiz, QA.") && box.value.includes("US5, US6, …"));
    prompt.querySelector(".dialog__button--ok").click();
    await tick();
    assertEqual([copied, app.said], [[box.value], [COPIED]]);
    key(box, "Escape");
    assertEqual([openDialog(), paste.querySelector("textarea").value], [paste, "kept text"], "back to the paste with its text");
    paste.querySelector(".paste-dialog__prompt").click();
    openDialog().querySelector(".dialog__button").click();
    assertEqual(openDialog(), paste, "Close goes back too");
    key(paste.querySelector("textarea"), "Escape");
    await opening;
  } finally {
    cleanUp();
  }
  const refused = fakeApp([]);
  try {
    const opening = pasteStoriesDialog(refused, refused.tree.get(2), { clipboard: { writeText: async () => { throw new Error("no"); } } });
    await Promise.resolve();
    openDialog().querySelector(".paste-dialog__prompt").click();
    const prompt = openDialog();
    prompt.querySelector(".dialog__button--ok").click();
    await tick();
    assertEqual(prompt.querySelector(".dialog__error").textContent, COPY_REFUSED);
    key(prompt, "Escape");
    key(openDialog(), "Escape");
    await opening;
  } finally {
    cleanUp();
  }
});

test("paste preview: a plan with stories previews first; the remove box asks again; Apply applies", async () => {
  const calls = [];
  const reply = (text, { removeMissing, dryRun }) => ({ ...ANSWER, applied: !dryRun, removed: removeMissing ? 2 : 0,
    plan_end: removeMissing ? "2026-12-22" : ANSWER.plan_end, end_shift: removeMissing ? -2 : 7 });
  const app = fakeApp(calls, { planned: plan({ stories: [story(1, "US2", "Choose items and reason", 1)] }), reply });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0 });
    await Promise.resolve();
    const paste = openDialog();
    const area = paste.querySelector("textarea");
    type(area, "## US2 · Choose items and reason");
    const ok = paste.querySelector(".dialog__button--ok");
    await tick(5);
    assertEqual(ok.textContent, "Preview…");
    ok.click();
    await tick();
    const preview = openDialog();
    assertEqual([preview.querySelector(".dialog__title").textContent, paste.open], ["Paste into Acme returns · Preview", false]);
    assertEqual(texts(preview, ".chip"), ["1 new", "1 changed", "2 not in the paste"]);
    assertEqual(texts(preview, ".paste-preview__heading"), ["New", "Changed", "Not in the Paste (kept)"]);
    assertEqual(texts(preview, ".paste-preview__item")[1], "US2 Choose items and reason · Build 4 d → 5 d · Priority 4 → 2");
    const remove = preview.querySelector(".paste-preview__remove input");
    assertEqual([remove.checked, preview.querySelector(".paste-preview__remove").textContent],
      [false, "Remove them (2 stories, 3 steps; their tasks are removed)"]);
    assertEqual(preview.querySelector(".paste-preview__end").className, "paste-preview__end paste-preview__end--later");
    assertEqual(calls.filter(([, , , options]) => !options.dryRun).length, 0, "nothing applied yet");
    preview.querySelector(".dialog__button").click();
    assertEqual([openDialog(), area.value], [paste, "## US2 · Choose items and reason"], "Cancel goes back with the text");
    ok.click();
    await tick();
    const again = openDialog();
    const box = again.querySelector(".paste-preview__remove input");
    box.focus();
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    await tick();
    assertEqual(document.activeElement, box, "the remove box keeps the focus across the redraw");
    assertEqual(calls.at(-1)[3], { removeMissing: true, dryRun: true });
    assertEqual([texts(again, ".paste-preview__heading")[2], again.querySelector(".paste-preview__end").textContent],
      ["Not in the Paste (removed)", "Ends Thu 24 Dec → Tue 22 Dec (−2 working days)"]);
    again.querySelector(".dialog__button--ok").click();
    assertEqual(await opening, true);
    assertEqual([calls.at(-1)[3], app.said], [{ removeMissing: true, dryRun: false }, ["1 added, 1 changed, 2 removed"]]);
    assertEqual(dialogs().length, 0);
  } finally {
    cleanUp();
  }
});

test("paste preview: a paste that matches the plan says so and Apply is off", async () => {
  const app = fakeApp([], { planned: plan({ stories: [story(1, "US1", "A", 1)] }), reply: () => ({ ...EMPTY, stories: 1, steps: 1, unchanged: 1 }) });
  try {
    const opening = pasteStoriesDialog(app, app.tree.get(2), { delay: 0 });
    await Promise.resolve();
    const paste = openDialog();
    type(paste.querySelector("textarea"), "## US1 · A");
    key(paste.querySelector("textarea"), "Enter", { ctrlKey: true });
    await tick(5);
    const preview = openDialog();
    assertTrue(preview.textContent.includes(NOTHING_CHANGES));
    assertTrue(preview.querySelector(".dialog__button--ok").disabled);
    key(preview, "Escape");
    key(openDialog(), "Escape");
    assertEqual(await opening, null);
  } finally {
    cleanUp();
  }
});

test("plan page: Paste Stories sits between Add Milestone and Add Story; P opens it, not on an archived project", async () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    const tools = texts(section, ".gantt__tool");
    assertEqual(tools.slice(tools.indexOf("Add Milestone"), tools.indexOf("Add Milestone") + 3), ["Add Milestone", "Paste Stories", "Add Story"]);
    page.action("pasteStories", { kind: "phase", id: 4, marks: [] });
    await Promise.resolve();
    assertEqual(texts(openDialog(), ".paste-dialog__line")[1], "New stories go into Launch.");
    key(openDialog().querySelector("textarea"), "Escape");
    const archived = new NoteTree(NOTES.map((note) => (note.id === 2 ? { ...note, archived_at: T } : note)));
    app.tree = archived;
    page.show({ tree: archived, plan: app.plan, today: new Date(2026, 10, 23) });
    page.action("pasteStories", null);
    await Promise.resolve();
    assertEqual([dialogs().length, texts(section, ".gantt__tool").includes("Paste Stories")], [0, false]);
  } finally {
    cleanUp();
    section.remove();
  }
});
