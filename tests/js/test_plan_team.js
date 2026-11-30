// A project's Team (spec 080): capacity and its rounding, the Team strip's chips and the head
// line, the Team member and Team role dialogs (the dry run's live lines, a bad capacity blocking
// Save, Remove from Team off while they have steps, Save's order), the "waiting in the queue"
// legend and Add Story's capacity hint.
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { PlanPage, legendItems } from "../../static/js/plan/plan-page.js";
import { CAPACITY_ERROR, capacityHint, capacityText, checkCapacity, endLine, memberKey, memberLine, memberText, memberTitle,
  removeTitle, roleLine, savedText, stretched, waitedText, workLine } from "../../static/js/plan/plan-team-model.js";
import { storyDialog } from "../../static/js/plan/story-dialog.js";
import { teamDialog } from "../../static/js/plan/team-dialogs.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";

const assertEqual = (actual, expected, message) => same(JSON.stringify(actual), JSON.stringify(expected), message);

const T = "2026-11-21T12:00:00.000Z";
const TODAY = "2026-11-23";
const NOTES = [
  { id: 2, parent_id: null, title: "Acme returns", kind: "project", status: "active", updated_at: T },
  { id: 3, parent_id: 2, title: "Build", kind: "phase", updated_at: T },
  { id: 20, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
  { id: 21, parent_id: null, title: "Grace Liu", kind: "person", updated_at: T },
];
const member = (kind, id, name, fields = {}) => ({ kind, id, name, capacity: 100, steps: 0, booked_days: 0, work_days: 0,
  free_from: "", filled_by: null, roles: [], ...fields });
const TEAM = [
  member("you", null, "You", { steps: 1, booked_days: 4, work_days: 4, free_from: "2026-11-27" }),
  member("person", 20, "Ben Ortiz", { capacity: 50, steps: 2, booked_days: 9, work_days: 18, free_from: "2026-12-22" }),
  member("person", 21, "Grace Liu", { roles: [2] }),
  member("role", 1, "Dev 2", { steps: 1, booked_days: 3, work_days: 3, free_from: "2026-11-26" }),
  member("role", 2, "QA", { filled_by: { id: 21, name: "Grace Liu" } }),
];
const step = (id, fields = {}) => ({ id, title: "Form", phase_id: 3, project_id: 2, story_id: 1, step: "Build", step_pos: 0,
  plan_days: 5, assignee_id: 20, assignee_title: "Ben Ortiz", role_id: null, role_name: "", role_filled: false, done: false,
  start: "2026-11-23", end: "2026-11-27", worker: "person:20", queued_from: "", ...fields });
const PLAN = {
  phases: [{ id: 3, start: "2026-11-23", end: "2026-12-18", baseline_start: "2026-11-23", baseline_end: "2026-12-18" }],
  milestones: [], changes: [], applied: [],
  tasks: [step(51), step(61, { story_id: 2, plan_days: 4, start: "2026-11-30", end: "2026-12-03", queued_from: "2026-11-23" })],
  roles: [{ id: 1, project_id: 2, name: "Dev 2", person_id: null, person_title: "", tasks: 1 },
    { id: 2, project_id: 2, name: "QA", person_id: 21, person_title: "Grace Liu", tasks: 0 }],
  stories: [{ id: 1, project_id: 2, phase_id: 3, code: "US1", title: "Form", position: 1, waits_for: [], steps: [] },
    { id: 2, project_id: 2, phase_id: 3, code: "US2", title: "Search", position: 2, waits_for: [], steps: [] }],
  team: { 2: TEAM },
};
const tree = () => new NoteTree(NOTES);
const plan = (more = {}) => new Plan({ ...PLAN, ...more });
const people = () => new People([{ id: 20, org: "", job: "", email: "", hubs: [{ hub_id: 2, role: "Dev" }] },
  { id: 21, org: "", job: "", email: "", hubs: [] }]);

const ANSWER = { member: { ...TEAM[1], capacity: 50, work_days: 18, free_from: "2026-12-29" }, plan_end_before: "2026-12-11",
  plan_end: "2026-12-29", saved: false };

function fakeApp(saved, { planned = plan(), refuse = "" } = {}) {
  const record = (name, answer = {}) => async (...args) => {
    saved.push([name, ...args]);
    if (refuse === name) throw new Error(`${name} refused`);
    return answer;
  };
  return {
    tree: tree(), plan: planned, people: people(), today: () => new Date(2026, 10, 23),
    planApi: { setCapacity: record("setCapacity", ANSWER), removeFromTeam: record("removeFromTeam", { ok: true }),
      renameRole: record("renameRole", { role: {} }), fillRole: record("fillRole", { role: {}, moved: 1 }),
      removeRole: record("removeRole", { ok: true }), createStory: record("createStory", { story: {} }) },
    said: [], changes: { send() {} }, refreshTree: async () => {}, focusNote() {}, guard: (promise) => promise,
    say(text) { this.said.push(text); },
  };
}

const openDialog = () => [...document.querySelectorAll("dialog")].at(-1);
const escape = (node) => node.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const type = (dialog, input, value) => {
  input.value = value;
  dialog.querySelector("form").dispatchEvent(new Event("input", { bubbles: true }));
};
const lines = (dialog) => [...dialog.querySelectorAll(".dialog__preview .dialog__live")].map((node) => node.textContent);

test("plan team: a step's days stretch by capacity, rounded up; a capacity is a whole 1–100", () => {
  assertEqual([stretched(1, 30), stretched(5, 50), stretched(4, 50), stretched(3, 100), stretched(2, 33)], [4, 10, 8, 3, 7]);
  assertEqual([checkCapacity("50"), checkCapacity(" 100 "), checkCapacity("1")], [{ capacity: 50 }, { capacity: 100 }, { capacity: 1 }]);
  for (const bad of ["0", "101", "33.5", "abc", "", "-5"]) assertEqual(checkCapacity(bad), { error: CAPACITY_ERROR }, bad);
  assertEqual(capacityText(50), "50%");
});

test("plan team: the plan reads each project's Team, in the strip's order", () => {
  assertEqual(plan().teamOf(2).map((each) => each.name), ["You", "Ben Ortiz", "Grace Liu", "Dev 2", "QA"]);
  assertEqual([plan().teamOf(9), new Plan().teamOf(2)], [[], []]);
  assertEqual([plan().member(2, "person", 20)?.capacity, plan().member(2, "you")?.name, plan().member(2, "role", 9)], [50, "You", null]);
});

test("plan team: the strip's chips and the head line", () => {
  assertEqual(TEAM.map((each) => memberText(each, TODAY)), ["You 100% · 4 d · free from Fri 27 Nov",
    "Ben Ortiz 50% · 9 d · free from Tue 22 Dec", "Grace Liu 100% · 0 d", "Dev 2 100% · 3 d · free from Thu 26 Nov · not filled · Fill…",
    "QA → Grace Liu"]);
  assertEqual(TEAM.map(memberKey), ["you:", "person:20", "person:21", "role:1", "role:2"]);
  assertEqual(workLine(TEAM), "You 4 d, Ben 9 d, Dev 2 3 d of work, one step at a time");
  assertEqual([workLine([TEAM[2], TEAM[4]]), workLine([])], ["", ""]);
});

test("plan team: the dialogs' words", () => {
  const project = { title: "Acme returns" };
  assertEqual([memberTitle(TEAM[1], project), memberTitle(TEAM[0], project)], ["Ben Ortiz on Acme returns", "You on Acme returns"]);
  assertEqual(memberLine(TEAM[1], ANSWER, TODAY), "Ben's 2 steps (9 d of work) take 18 working days at 50%: free from Tue 29 Dec.");
  assertEqual(memberLine(TEAM[0], null, TODAY), "Your 1 step (4 d of work) takes 4 working days at 100%: free from Fri 27 Nov.");
  assertEqual(memberLine(TEAM[2], null, TODAY), "Grace has no open steps here.");
  assertEqual(endLine(ANSWER, TODAY), "The plan ends Fri 11 Dec → Tue 29 Dec.");
  assertEqual([endLine({ plan_end_before: "2026-12-11", plan_end: "2026-12-11" }), endLine({ plan_end_before: "", plan_end: "" })], ["", ""]);
  assertEqual([roleLine(TEAM[3]), roleLine({ ...TEAM[3], steps: 4 }), roleLine(TEAM[4])], ["Not filled: its 1 step is planned for whoever fills it.",
    "Not filled: its 4 steps are planned for whoever fills it.", "Filled by Grace Liu: its steps are in their queue, at their capacity."]);
  assertEqual([removeTitle(TEAM[1]), removeTitle(TEAM[2]), removeTitle({ ...TEAM[2], roles: [] })], ["Give their 2 steps to someone else first",
    "They fill a role here: fill it with someone else or remove it first", ""]);
  assertEqual(savedText(TEAM[1], 50, project), "Ben Ortiz at 50% on Acme returns");
});

test("plan team: Add Story's hint for a Who under 100%; a filled role uses its person's capacity", () => {
  const p = plan();
  assertEqual(capacityHint(p, 2, { kind: "person", id: 20, text: "Ben Ortiz" }, 4, "Build"), "Build: Ben Ortiz at 50%, 4 d take 8");
  assertEqual(capacityHint(p, 2, { kind: "you" }, 4, "Build"), "");
  assertEqual(capacityHint(p, 2, { kind: "person", id: 20, text: "Ben Ortiz" }, 0, "Build"), "");
  assertEqual(capacityHint(p, 2, { kind: "new", text: "Dev 9" }, 4, "Build"), "");
  const busy = plan({ team: { 2: [TEAM[0], member("person", 21, "Grace Liu", { capacity: 30 }), member("role", 1, "Dev 2", { capacity: 80 }), TEAM[4]] } });
  assertEqual(capacityHint(busy, 2, { kind: "role", id: 2, text: "QA" }, 1, "Test"), "Test: Grace Liu at 30%, 1 d take 4");
  assertEqual(capacityHint(busy, 2, { kind: "role", id: 1, text: "Dev 2" }, 5), "Dev 2 at 80%, 5 d take 7");
});

test("plan team: a step that waited says for how long and for whom", () => {
  const p = plan();
  assertEqual([waitedText(p, p.task(61)), waitedText(p, p.task(51))], ["waited 5 working days for Ben Ortiz", ""]);
  assertEqual(waitedText(p, { ...p.task(61), done: true }), "", "a done step isn't queued");
  assertEqual(waitedText(p, { ...p.task(61), assignee_id: null, role_id: 2, role_name: "QA" }), "waited 5 working days for Grace Liu");
  assertEqual(waitedText(p, { ...p.task(61), assignee_id: null, start: "2026-11-24" }), "waited 1 working day for you");
});

test("plan team: the legend lists waiting in the queue only when the chart has it", () => {
  assertEqual(legendItems({ due: "" }, { scheduled: true, queued: true }).map((item) => item.textContent).join(),
    "a phase,a task,waiting in the queue,where it was first planned,today");
  assertTrue(!legendItems({ due: "" }, { scheduled: true }).some((item) => item.textContent === "waiting in the queue"));
});

function withPage(app, run) {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const page = new PlanPage(section, { app: () => app, onLeave() {} });
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    return run(section, page);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
    section.remove();
  }
}

test("plan page: the Team strip over the chart, the head line, no Roles button; a chip keeps the focus", () => {
  const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
  withPage(app, (section, page) => {
    const strip = section.querySelector(".plan-page__team");
    assertEqual([strip.hidden, strip.getAttribute("aria-label"), strip.querySelector(".plan-page__team-label").textContent], [false, "Team", "Team"]);
    const chips = [...strip.querySelectorAll(".plan-page__member")];
    assertEqual(chips.map((node) => node.textContent), TEAM.map((each) => memberText(each, TODAY)));
    assertEqual(chips.map((node) => node.classList.contains("plan-page__member--unfilled")), [false, false, false, true, false]);
    assertEqual(section.querySelector(".plan-page__work").textContent, "You 4 d, Ben 9 d, Dev 2 3 d of work, one step at a time");
    assertTrue(!section.querySelector(".plan-page__line").hidden, "the head line shows");
    assertTrue(![...section.querySelectorAll(".gantt__tool")].some((node) => node.textContent === "Roles"), "no Roles button");
    assertTrue([...section.querySelectorAll(".plan-page__key")].some((node) => node.textContent === "waiting in the queue"));
    chips[1].focus();
    page.show({ tree: app.tree, plan: app.plan, today: new Date(2026, 10, 23) });
    assertEqual(document.activeElement?.dataset.focusKey, "person:20", "the redrawn chip has the focus");
  });
});

test("plan page: an archived project's Team chips are disabled; nobody on it hides the strip", () => {
  const archived = new NoteTree(NOTES.map((note) => (note.id === 2 ? { ...note, archived_at: T } : note)));
  withPage({ ...fakeApp([]), tree: archived, currentId: 2, open: async () => {} }, (section) => {
    assertTrue([...section.querySelectorAll(".plan-page__member")].every((node) => node.disabled), "disabled");
  });
  withPage({ ...fakeApp([], { planned: plan({ team: {} }) }), currentId: 2, open: async () => {} }, (section) => {
    // The head line also holds 081's forecast, so it is the booked work's part that goes.
    assertEqual([section.querySelector(".plan-page__team").hidden, section.querySelector(".plan-page__work").hidden], [true, true]);
  });
});

test("plan page: a step that waited draws its hollow span before its bar", () => {
  const app = { ...fakeApp([]), currentId: 2, open: async () => {} };
  withPage(app, (section) => {
    assertEqual(section.querySelectorAll(".gantt__queued").length, 1);
    assertEqual(section.querySelectorAll(".gantt__queued-line").length, 1);
  });
});

test("team member: the live line from a dry run, the plan's end, a bad capacity blocks Save; Cancel keeps nothing", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const project = app.tree.get(2);
    const editing = teamDialog(app, project, app.plan.member(2, "person", 20));
    await wait(0);
    const dialog = openDialog();
    assertEqual(dialog.querySelector(".dialog__title").textContent, "Ben Ortiz on Acme returns");
    assertEqual(dialog.querySelector(".dialog__label").textContent, "Capacity on This Project");
    assertEqual(dialog.querySelector(".dialog__suffix").textContent, "%");
    const box = dialog.querySelector("input");
    assertEqual(box.value, "50");
    assertEqual(lines(dialog), ["Ben's 2 steps (9 d of work) take 18 working days at 50%: free from Tue 22 Dec."]);
    assertEqual(saved, [], "unchanged: no dry run");
    const remove = dialog.querySelector(".dialog__button--extra");
    assertEqual([remove.textContent, remove.disabled, remove.title], ["Remove from Team", true, "Give their 2 steps to someone else first"]);
    type(dialog, box, "40");
    type(dialog, box, "25");
    assertEqual(saved, [], "asked only once typing stops");
    await wait(350);
    assertEqual(saved, [["setCapacity", 2, { kind: "person", id: 20 }, 25, { dryRun: true }]]);
    assertEqual(lines(dialog), ["Ben's 2 steps (9 d of work) take 18 working days at 50%: free from Tue 29 Dec.",
      "The plan ends Fri 11 Dec → Tue 29 Dec."]);
    for (const bad of ["0", "101", "33.5"]) {
      type(dialog, box, bad);
      assertEqual([dialog.querySelector(".dialog__live").textContent, dialog.querySelector(".dialog__button--ok").disabled],
        [CAPACITY_ERROR, true], bad);
    }
    escape(box);
    assertEqual(await editing, null);
    await wait(350);
    assertEqual(saved.length, 1, "nothing asked or kept after Cancel");
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("team member: Save sets the capacity and says so; Remove from Team for someone with no steps", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const project = app.tree.get(2);
    const editing = teamDialog(app, project, app.plan.member(2, "person", 20));
    await wait(0);
    const dialog = openDialog();
    type(dialog, dialog.querySelector("input"), "100");
    dialog.querySelector("form").requestSubmit();
    await editing;
    assertEqual(saved.at(-1), ["setCapacity", 2, { kind: "person", id: 20 }, 100]);
    assertEqual(app.said, ["Ben Ortiz at 100% on Acme returns"]);
    // Grace fills QA: she stays on the strip through it, so she can't come off until it is refilled.
    const filling = teamDialog(app, project, app.plan.member(2, "person", 21));
    await wait(0);
    assertEqual(openDialog().querySelector(".dialog__button--extra").disabled, true);
    escape(openDialog().querySelector("input"));
    await filling;
    const removing = teamDialog(app, project, { ...app.plan.member(2, "person", 21), roles: [] });
    await wait(0);
    const grace = openDialog();
    assertEqual(grace.querySelector(".dialog__button--extra").disabled, false);
    grace.querySelector(".dialog__button--extra").click();
    await removing;
    assertEqual(saved.at(-1), ["removeFromTeam", 2, 21]);
    // The chip that opened it is gone (the strip was drawn again): back() finds the new one.
    let backs = 0;
    const yours = teamDialog(app, project, app.plan.member(2, "you"), { back: () => { backs += 1; } });
    await wait(0);
    assertEqual([openDialog().querySelector(".dialog__title").textContent, openDialog().querySelector(".dialog__button--extra")],
      ["You on Acme returns", null]);
    escape(openDialog().querySelector("input"));
    await yours;
    assertEqual(backs, 1);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("team role: Save sends rename, fill and capacity in that order, only what changed; a refusal stops the rest", async () => {
  try {
    const saved = [];
    const app = fakeApp(saved);
    const project = app.tree.get(2);
    let editing = teamDialog(app, project, app.plan.member(2, "role", 1));
    await wait(0);
    let dialog = openDialog();
    assertEqual([dialog.querySelector(".dialog__title").textContent, dialog.querySelector(".dialog__text").textContent],
      ["Dev 2 on Acme returns", "Not filled: its 1 step is planned for whoever fills it."]);
    assertEqual([...dialog.querySelectorAll(".dialog__label")].map((node) => node.textContent), ["Name", "Fill With", "Capacity on This Project"]);
    assertEqual(dialog.querySelector(".dialog__button--extra").textContent, "Remove Role");
    const [name, , capacity] = dialog.querySelectorAll("input");
    type(dialog, capacity, "80");
    type(dialog, name, "Dev 3");
    dialog.querySelector("form").requestSubmit();
    await editing;
    assertEqual(saved.filter(([what, ...rest]) => !(what === "setCapacity" && rest[3]?.dryRun)),
      [["renameRole", 1, "Dev 3"], ["setCapacity", 2, { kind: "role", id: 1 }, 80]]);

    const refused = [];
    const strict = fakeApp(refused, { refuse: "fillRole" });
    editing = teamDialog(strict, project, strict.plan.member(2, "role", 1));
    await wait(0);
    dialog = openDialog();
    const [name2, fill2] = dialog.querySelectorAll("input");
    type(dialog, name2, "Dev 4");
    type(dialog, fill2, "Nobody Here");
    assertEqual([dialog.querySelector(".dialog__live").textContent, dialog.querySelector(".dialog__button--ok").disabled],
      ["No one by that name", true]);
    type(dialog, fill2, "Ben Ortiz");
    assertEqual(dialog.querySelectorAll(".dialog__field")[2].hidden, true, "a role being filled has no capacity of its own");
    dialog.querySelector("form").requestSubmit();
    await wait(0);
    assertEqual(refused, [["renameRole", 1, "Dev 4"], ["fillRole", 1, 20]]);
    assertEqual(dialog.querySelector(".dialog__error").textContent, "fillRole refused");
    dialog.querySelector("form").requestSubmit();
    await wait(0);
    assertEqual(refused.slice(2), [["fillRole", 1, 20]], "Save again: the rename isn't sent twice");
    escape(name2);
    await editing;

    const filled = fakeApp([]);
    editing = teamDialog(filled, project, filled.plan.member(2, "role", 2));
    await wait(0);
    dialog = openDialog();
    assertEqual(dialog.querySelector(".dialog__text").textContent, "Filled by Grace Liu: its steps are in their queue, at their capacity.");
    assertEqual(dialog.querySelectorAll(".dialog__field")[2].hidden, true, "a filled role: no capacity");
    escape(dialog.querySelector("input"));
    await editing;
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("team role: Remove Role asks first, its tasks becoming yours", async () => {
  const saved = [];
  const app = fakeApp(saved);
  try {
    const editing = teamDialog(app, app.tree.get(2), app.plan.member(2, "role", 1));
    await wait(0);
    openDialog().querySelector(".dialog__button--extra").click();
    await wait(0);
    const ask = openDialog();
    assertEqual([ask.querySelector(".dialog__title").textContent, ask.querySelector(".dialog__text").textContent], ["Remove Dev 2", "Its task becomes yours."]);
    ask.querySelector(".dialog__button--ok").click();
    await editing;
    assertEqual(saved.at(-1), ["removeRole", 1]);
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});

test("story dialog: a step whose Who is under 100% says what its days take", async () => {
  const app = fakeApp([]);
  try {
    const adding = storyDialog(app, app.tree.get(2), { phaseId: 3 });
    await Promise.resolve();
    const dialog = openDialog();
    const field = (label) => dialog.querySelector(`[aria-label="${label}"]`);
    field("Build Days").value = "4";
    type(dialog, field("Build Who"), "Ben Ortiz");
    assertEqual(dialog.querySelector(".dialog__live").textContent, "Build: Ben Ortiz at 50%, 4 d take 8");
    field("Test Days").value = "2";
    type(dialog, field("Test Who"), "Dev 9");
    assertEqual(dialog.querySelector(".dialog__live").textContent, 'New role "Dev 9" · Build: Ben Ortiz at 50%, 4 d take 8');
    escape(field("Build Who"));
    await adding;
  } finally {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
  }
});
