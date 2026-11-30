// Phases first (spec 059): a phase's state and week, the project's Phases cards, a phase's
// dashboard (its lanes, keys and key-hint bar), the done colour on the Gantt chart.
import { DASHBOARD_LAYOUT, HUB_SECTIONS, dashboardFor } from "../../static/js/hubs/hub-sections.js";
import { HubPage } from "../../static/js/hubs/hub-page.js";
import { DashHead } from "../../static/js/hubs/dash-head.js";
import { makeMeeting } from "../../static/js/meetings/meetings-commands.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { togglePhaseDone } from "../../static/js/plan/plan-commands.js";
import { makeRecord } from "../../static/js/records/records-commands.js";
import { Records } from "../../static/js/records/records-model.js";
import { HubPanel } from "../../static/js/hubs/hub-panel.js";
import { hubAction, keysFor } from "../../static/js/hubs/hub-keys.js";
import { phaseCardsNode } from "../../static/js/hubs/phase-cards.js";
import { viewHints, viewTable } from "../../static/js/layout/view-keys.js";
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { projectRows } from "../../static/js/plan/plan-rows.js";
import { neighbourPhases, phaseCards, phaseChip, phaseDates, phaseMilestone, phaseShortDates, phaseSlip, phaseSlipShort, phaseState,
  phaseTaskEntries, phaseTasks, phaseWeek, phasesSummary } from "../../static/js/plan/phase-state.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-21T12:00:00.000Z";
const TODAY = "2026-11-25";
const NOTES = [
  { id: 1, parent_id: null, title: "Acme rollout", kind: "project", status: "active", updated_at: T },
  { id: 2, parent_id: 1, title: "Discover", kind: "phase", updated_at: T },
  { id: 3, parent_id: 1, title: "Build", kind: "phase", updated_at: T },
  { id: 4, parent_id: 1, title: "Pilot", kind: "phase", updated_at: T },
  { id: 5, parent_id: 3, title: "API frozen", kind: "milestone", updated_at: T },
  { id: 6, parent_id: 2, title: "Scope agreed", kind: "milestone", updated_at: T },
  { id: 7, parent_id: 3, title: "Notes on the API", updated_at: T },
];
const PHASES = [
  { id: 2, start: "2026-11-02", end: "2026-11-20", baseline_start: "2026-11-02", baseline_end: "2026-11-20", done_day: "2026-11-20",
    tasks_done: 2, tasks_total: 2 },
  { id: 3, start: "2026-11-23", end: "2026-12-04", baseline_start: "2026-11-23", baseline_end: "2026-12-02", done_day: "",
    tasks_done: 1, tasks_total: 3 },
  { id: 4, start: "2026-12-07", end: "2026-12-18", baseline_start: "2026-12-07", baseline_end: "2026-12-18", done_day: "",
    tasks_done: 0, tasks_total: 0 },
];
const PLAN = {
  phases: PHASES,
  milestones: [
    { id: 5, day: "2026-12-02", baseline_day: "2026-11-30", done_day: "" },
    { id: 6, day: "2026-11-13", baseline_day: "2026-11-13", done_day: "2026-11-13" },
  ],
  changes: [
    { id: 1, note_id: 3, field: "end", old: "2026-12-02", new: "2026-12-04", changed_at: "2026-11-24T10:00:00Z", reason: "vendor" },
    { id: 2, note_id: 5, field: "day", old: "2026-11-30", new: "2026-12-02", changed_at: "2026-11-24T10:00:00Z", reason: "vendor" },
  ],
  applied: [],
};
const tree = () => new NoteTree(NOTES);
const plan = () => new Plan(PLAN);
const phase = (id) => PHASES.find((each) => each.id === id);
const task = (id, noteId, title, extra = {}) => ({ id, note_id: noteId, parent_id: null, title, notes: "", due: "", delegate_id: null,
  follow_up: "", done: false, done_day: "", position: id, snoozed_until: "", estimate_min: null, ...extra });

test("phase state: done when marked, late once its end has passed, current inside its dates, else upcoming", () => {
  const open = { start: "2026-11-23", end: "2026-12-04", done_day: "" };
  assertEqual(phaseState(open, "2026-11-22"), "upcoming");
  assertEqual(phaseState(open, "2026-11-23"), "current", "its first day");
  assertEqual(phaseState(open, "2026-12-04"), "current", "its last day");
  assertEqual(phaseState(open, "2026-12-05"), "late", "the day after its end, not done");
  assertEqual(phaseState({ ...open, done_day: "2026-11-25" }, "2026-11-22"), "done", "done beats every date");
  assertEqual(phaseState({ ...open, done_day: "2026-12-10" }, "2026-12-10"), "done");
});

test("phase state: week n of m, counted from its start; the chip's words and tones", () => {
  const build = phase(3);
  assertEqual(JSON.stringify(phaseWeek(build, "2026-11-23")), '{"week":1,"weeks":2}');
  assertEqual(JSON.stringify(phaseWeek(build, "2026-11-29")), '{"week":1,"weeks":2}');
  assertEqual(JSON.stringify(phaseWeek(build, "2026-11-30")), '{"week":2,"weeks":2}');
  assertEqual(phaseWeek({ start: "2026-11-23", end: "2026-11-23" }, "2026-11-23").weeks, 1, "a one-day phase is one week");
  const chip = (each, day) => { const c = phaseChip(each, day); return `${c.text}/${c.tone}`; };
  assertEqual(chip(build, TODAY), "Current · week 1 of 2/info");
  assertEqual(chip(phase(2), TODAY), "Done/success");
  assertEqual(chip(phase(4), TODAY), "Upcoming/neutral");
  assertEqual(chip(build, "2026-12-07"), "Late/danger");
  assertEqual(phaseDates(build, TODAY), "Mon 23 Nov – Fri 4 Dec");
});

test("phase state: tasks from the plan's counts (else counted), slip, next milestone or the last reached", () => {
  assertEqual(JSON.stringify(phaseTasks(phase(3))), '{"done":1,"total":3}');
  assertEqual(JSON.stringify(phaseTasks({ start: "", end: "" }, { done: 1, total: 4 })), '{"done":1,"total":4}', "an older server: counted here");
  assertEqual(JSON.stringify(phaseSlip(plan(), 3)), '{"text":"+2 d, moved 1×","later":true}');
  assertEqual(JSON.stringify(phaseSlip(plan(), 4)), '{"text":"on time","later":false}');
  assertEqual(phaseMilestone(tree(), plan(), 3, TODAY).text, "Next: API frozen · Wed 2 Dec");
  assertEqual(phaseMilestone(tree(), plan(), 2, TODAY).text, "Scope agreed · Fri 13 Nov ✓", "all reached: the last one, ticked");
  assertEqual(phaseMilestone(tree(), plan(), 4, TODAY), null);
});

test("phase tasks: the phase note's and its milestones' (the API's scope), not its other notes'; subtasks ride along", () => {
  const tasks = new Tasks([task(1, 3, "Wire the API"), task(2, 5, "Freeze the schema", { done: true, done_day: "2026-11-24" }),
    task(3, 7, "Sketch the endpoints"), task(4, 3, "Write the client", { parent_id: 1 }), task(5, 4, "Pilot plan")]);
  const entries = phaseTaskEntries(tree(), tasks, plan(), 3);
  assertEqual(entries.map((entry) => entry.task.title).join(), "Wire the API,Freeze the schema", "open first; no plain-note or other-phase task");
  assertEqual(entries[0].subtasks.length, 1);
});

test("phase cards: one per phase in date order, the current one lit; the heading's summary", () => {
  const cards = phaseCards(tree(), plan(), 1, TODAY);
  assertEqual(cards.map((card) => `${card.title}:${card.chip.text}:${card.tasks}`).join(" | "),
    "Discover:Done:Tasks 2/2 | Build:Current · week 1 of 2:Tasks 1/3 | Pilot:Upcoming:Tasks 0/0");
  assertEqual(cards.filter((card) => card.current).map((card) => card.title).join(), "Build");
  assertEqual(phasesSummary(cards), "3 · Build is current");
  assertEqual(phasesSummary([]), "0");
  const late = phaseCards(tree(), plan(), 1, "2026-12-08");
  assertEqual(late.map((card) => card.chip.text).join(), "Done,Late,Current · week 1 of 2", "Build ended, not done: Late");
  const node = phaseCardsNode(cards, 1);
  assertEqual(node.querySelectorAll(".phase-card").length, 3);
  assertTrue(node.querySelector(".phase-card--current").textContent.startsWith("Build"));
  assertTrue(node.querySelector(".phase-card--cursor").classList.contains("phase-card--current"));
  assertTrue(node.querySelectorAll(".phase-card")[1].querySelector(".phase-card__slip--later"), "it moved later: danger text");
  assertEqual(phaseCardsNode([], 0).textContent, "No phases yet");
});

test("phases strip: a compact pill per phase: name, chip, short dates, tasks, +n d only when later; the tooltip keeps the rest", () => {
  const cards = phaseCards(tree(), plan(), 1, TODAY);
  assertEqual(cards.map((card) => `${card.short}|${card.slipShort}`).join(" / "), "2–20 Nov| / 23 Nov – 4 Dec|+2 d / 7–18 Dec|");
  assertEqual(phaseShortDates({ start: "2027-01-04", end: "2027-01-15" }, TODAY), "4–15 Jan 2027", "another year: its year");
  assertEqual(phaseShortDates({ start: "2026-12-28", end: "2027-01-08" }, TODAY), "28 Dec – 8 Jan 2027");
  assertEqual(cards[1].tip, "Build: +2 d, moved 1× · Next: API frozen · Wed 2 Dec · Enter opens");
  assertEqual(cards[2].tip, "Pilot: on time · Enter opens");
  const earlier = new Plan({ ...PLAN, changes: [{ id: 9, note_id: 4, field: "end", old: "2026-12-18", new: "2026-12-16",
    changed_at: "2026-11-24T10:00:00Z", reason: "" }], phases: PHASES.map((each) => (each.id === 4 ? { ...each, end: "2026-12-16" } : each)) });
  assertEqual(phaseSlipShort(earlier, 4), "", "moved earlier: nothing on the pill");
  assertEqual(phaseSlipShort(plan(), 3), "+2 d");
  const node = phaseCardsNode(cards, 1);
  const build = node.querySelectorAll(".phase-card")[1];
  assertEqual(build.textContent, "BuildCurrent · week 1 of 223 Nov – 4 DecTasks 1/3+2 d");
  assertEqual(build.title, cards[1].tip);
  assertEqual(node.querySelectorAll(".phase-card")[2].querySelector(".phase-card__slip"), null, "on time: no slip on the pill");
});

test("phase cards: the phases before and after, in date order", () => {
  const around = (id) => { const { project, previous, next } = neighbourPhases(tree(), plan(), id);
    return [project?.title, previous?.title ?? "-", next?.title ?? "-"].join(); };
  assertEqual(around(3), "Acme rollout,Discover,Pilot");
  assertEqual(around(2), "Acme rollout,-,Build");
  assertEqual(around(4), "Acme rollout,Build,-");
});

test("phase dashboard: its layout; the project's Phases row first, across both lanes", () => {
  const keyOf = (each) => (each.card ? `${each.key}[${each.tabs.map((tab) => tab.key).join()}]` : each.key);
  const lanes = (kind) => ["wide", "act", "know"].map((lane) => dashboardFor({ kind })[lane].map(keyOf).join()).join(" | ");
  assertEqual(lanes("phase"), " | phaseTasks,phaseMilestones | phaseCard[phaseMeetings,phaseDecisions,phaseQuestions,phaseFiles]",
    "Tasks over Milestones; one tabbed card (spec 078)");
  assertEqual(dashboardFor({ kind: "phase" }).emptyLine, "none", "each card its own empty line");
  assertEqual(DASHBOARD_LAYOUT.project.wide.join(), "phases");
  const keys = new Set(HUB_SECTIONS.map((each) => each.key));
  for (const key of [...DASHBOARD_LAYOUT.phase.act, ...DASHBOARD_LAYOUT.phase.know.flatMap((entry) => entry.tabs ?? [entry])]) {
    assertTrue(keys.has(key), key);
  }
  const base = (key) => HUB_SECTIONS.find((each) => each.key === key).base;
  assertEqual(["phaseTasks", "phaseMilestones", "phaseMeetings", "phaseDecisions", "phaseQuestions", "phaseFiles"].map(base).join(),
    "tasks,milestones,meetings,decisions,questions,files", "each adds and acts as its base");
});

test("phase head: its Outcome on the status line after the slip; a click edits it (spec 075)", () => {
  const root = document.createElement("header");
  const ran = [];
  const head = new DashHead(root, { onLog() {}, onDigest() {}, onEdit: (note) => ran.push(`edit ${note.id}`) });
  const ctx = { tree: tree(), plan: plan(), tasks: new Tasks([]), today: new Date(2026, 10, 25) };
  head.show(ctx, tree().get(3), "The API frozen and documented.\nThe details.");
  const status = root.querySelector(".dash-head__status");
  const line = status.querySelector(".dash-head__outcome");
  assertEqual(line.textContent, "Outcome: The API frozen and documented.");
  assertEqual(line.title, "The API frozen and documented.");
  assertTrue(line.previousElementSibling.classList.contains("dash-head__sep"), "after a ·");
  assertTrue(line.previousElementSibling.previousElementSibling.classList.contains("dash-head__slip"), "after the slip");
  line.click();
  assertEqual(ran.join(), "edit 3");
  head.show(ctx, tree().get(4), "");
  assertEqual(root.querySelector(".dash-head__status .dash-head__outcome--empty").textContent, "Outcome: none yet");
});

test("phase dashboard: milestones with ◆, their day and was …; project tasks name their phase first", () => {
  const tasks = new Tasks([task(1, 3, "Write the API spec"), task(2, 5, "Freeze the schema"), task(3, 1, "Book the room")]);
  const ctx = { tree: tree(), plan: plan(), tasks, today: new Date(2026, 10, 25) };
  const milestones = HUB_SECTIONS.find((each) => each.key === "phaseMilestones").rows(ctx, tree().get(3));
  assertEqual(milestones.map((row) => `${row.title} | ${row.detail}`).join(), "◆ API frozen | Wed 2 Dec · was Mon 30 Nov");
  assertEqual(milestones[0].actions.map((action) => action.key).join(), "done,history", "Space reaches it, t its history");
  const phaseTasksRows = HUB_SECTIONS.find((each) => each.key === "phaseTasks").rows(ctx, tree().get(3));
  assertEqual(phaseTasksRows.filter((row) => !row.subheading).map((row) => row.title).join(), "Write the API spec,Freeze the schema", "its milestones' tasks too");
  assertEqual(phaseTasksRows[0].subheading, "undated", "under the task lists' subheadings (057)");
  const open = HUB_SECTIONS.find((each) => each.key === "openTasks").rows(ctx, tree().get(1));
  assertEqual(open.filter((row) => !row.subheading).map((row) => `${row.title}: ${row.detail}`).join(" | "),
    "Book the room:  | Write the API spec: Build | Freeze the schema: Build");
  const phases = HUB_SECTIONS.find((each) => each.key === "phases");
  const rows = phases.rows(ctx, tree().get(1));
  assertEqual(rows.length, 1, "one row of cards");
  assertEqual(phases.detail(rows), "3 · Build is current");
  assertEqual(phases.tools(tree().get(1), rows).map((tool) => tool.action).join(), "applyTemplate,plan");
  assertEqual(phases.tools({ ...tree().get(1), archived_at: T }, rows).map((tool) => tool.action).join(), "plan", "nothing applied to an archived project");
  assertEqual(phases.tools(tree().get(1), [{ cards: [] }]).map((tool) => tool.action).join(), "applyTemplate",
    "no Gantt tool on a project with no phases");
});

test("phase keys: [ ] and c only on a phase; its bar", () => {
  const actions = (page) => keysFor(page).map((entry) => entry.action);
  for (const action of ["phaseDone", "previousPhase", "nextPhase"]) {
    assertTrue(actions("phase").includes(action), action);
    assertTrue(!actions("project").includes(action) && !actions(null).includes(action) && !actions("person").includes(action), action);
  }
  const key = (k, page) => hubAction(new KeyboardEvent("keydown", { key: k }), page);
  assertEqual([key("[", "phase"), key("]", "phase"), key("c", "phase")].join(), "previousPhase,nextPhase,phaseDone");
  assertEqual(key("c", "project"), null);
  assertEqual(viewTable(null, "plan", { phase: true }).name, "Phase");
  assertEqual(viewHints(null, "plan", { phase: true }).map(({ cap, words }) => `${cap} ${words}`).join(),
    "j k move,Space done,n new task,d delegate,c phase done,[ ] prev/next phase,g p Gantt,f follow,? all keys");
  const command = NOTE_COMMANDS.find((each) => each.name === "phase");
  assertTrue(command && command.onNote && command.usage === ":phase done", "the palette's :phase done");
});

test("phase cards row: j k reach it, h l cross its cards, Enter opens the card's phase", () => {
  const root = document.createElement("section");
  document.body.append(root);
  const opened = [];
  const commands = [];
  try {
    const panel = new HubPanel(root, { onRow: (section, row) => opened.push(row.id), onToggle() {}, onAdd() {}, onRowAction() {},
      onCommand: (action) => commands.push(action), onLeave() {} });
    const cards = phaseCards(tree(), plan(), 1, TODAY);
    panel.draw({ wide: [{ key: "phases", label: "Phases", detail: "3 · Build is current", folded: false, empty: "No phases yet", add: "Phase", strip: true,
      tools: [{ label: "Apply Plan Template…", title: "", action: "applyTemplate" }, { label: "Gantt", title: "", action: "plan", end: true }],
      rows: [{ id: 1, title: "Phases", depth: 0, cards }], more: 0 }],
    act: [], know: [], page: "project" });
    panel.focus();
    const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    press("j");
    assertTrue(root.querySelector("[aria-selected=true]").classList.contains("hub__row--cards"), "j: the cards row");
    press("Enter");
    assertEqual(opened.pop(), 3, "it starts on the current phase, Build");
    press("l");
    press("Enter");
    assertEqual(opened.pop(), 4, "l: Pilot");
    press("h");
    press("h");
    assertEqual(root.querySelector(".phase-card--cursor").dataset.card, "0", "h h: Discover");
    press("Enter");
    assertEqual(opened.pop(), 2);
    root.querySelectorAll(".phase-card")[2].click();
    assertEqual(opened.pop(), 4, "a click opens that card's phase");
    root.querySelector(".hub__tool--end").click();
    root.querySelector(".hub__tool:not(.hub__tool--end)").click();
    assertEqual(commands.join(), "plan,applyTemplate", "the heading's Gantt and Apply Plan Template…");
  } finally {
    root.remove();
  }
});

test("phase dashboard: c, [ and ] ask for their commands; n a new task; Esc leaves", () => {
  const notes = [...NOTES];
  const page = document.createElement("main");
  const section = document.createElement("section");
  page.append(section);
  document.body.append(page);
  const calls = [];
  try {
    const hub = new HubPage({ page, line: document.createElement("div"), section, onOpen: () => {}, onLeave: () => calls.push("leave"),
      dashboard: true, tabActions: { add() {}, row() {}, command: (action, owner) => calls.push(`${action} ${owner.id}`) } });
    hub.show({ tree: new NoteTree(notes), plan: plan(), today: new Date(2026, 10, 25), tasks: new Tasks([task(1, 3, "Write the API spec")]) }, 3);
    assertEqual(page.dataset.page, "phase");
    hub.focus();
    const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    for (const key of ["c", "[", "]", "n", "Escape"]) press(key);
    assertEqual(calls.join(), "phaseDone 3,previousPhase 3,nextPhase 3,newTask 3,leave");
  } finally {
    page.remove();
  }
});

test("gantt: a phase marked done is drawn in the done colour", () => {
  const rows = projectRows(tree(), plan(), 1, TODAY);
  assertEqual(rows.filter((row) => row.kind === "phase").map((row) => `${row.label}:${row.done}`).join(), "Discover:true,Build:false,Pilot:false");
});

test("phase dashboard: + Meeting, + Decision and + Question make them under the phase in one request", async () => {
  const calls = [];
  let next = 20;
  const app = {
    tree: tree(),
    saveBeforeSwitching: async () => true,
    meetingsApi: { create: async (...args) => { calls.push(["meeting", ...args]); return { note: { id: next++, title: args[1] } }; },
      attend: async () => {} },
    recordsApi: { create: async (...args) => { calls.push(["record", ...args]); return { note: { id: next++, title: args[2] } }; },
      involve: async () => {} },
    api: { move: async (...args) => calls.push(["move", ...args]) },
    refreshTree: async () => {}, open: async () => {}, say: (text) => calls.push(["say", text]),
  };
  const project = app.tree.get(1);
  const build = app.tree.get(3);
  await makeMeeting(app, project, "Build sync", "2026-11-25", "10:00", { under: 3 });
  await makeRecord(app, "decision", build, "REST, not gRPC", "2026-11-25", { under: 3 });
  await makeRecord(app, "question", build, "Who owns the schema?", "2026-11-25", { under: 3 });
  assertTrue(!calls.some((call) => call[0] === "move"), "no move afterwards: the server makes them there");
  const made = calls.filter((call) => call[0] !== "say");
  assertEqual(JSON.stringify(made[0]), JSON.stringify(["meeting", 1, "Build sync", "2026-11-25", "10:00", "", { phaseId: 3 }]));
  assertEqual(made.slice(1).map((call) => `${call[1]}:${call[2]}:${call[5].phaseId}`).join(), "3:decision:3,3:question:3");
  assertEqual(calls.filter((call) => call[0] === "say").map((call) => call[1]).join(" | "),
    '"Build sync" made in Build | Decision "REST, not gRPC" made in Build | Question "Who owns the schema?" made in Build');
  calls.length = 0;
  await makeMeeting(app, project, "Kickoff", "2026-11-25", "");
  assertEqual(calls[0][6].phaseId, null, "not on a phase: the hub, as before");
});

test("phase dashboard: its Meetings, Decisions and Open questions are the ones under the phase note", () => {
  const notes = [...NOTES,
    { id: 30, parent_id: 3, title: "Build sync", kind: "meeting", updated_at: T },
    { id: 31, parent_id: 3, title: "REST, not gRPC", kind: "decision", updated_at: T },
    { id: 32, parent_id: 3, title: "Who owns the schema?", kind: "question", updated_at: T },
    { id: 33, parent_id: 1, title: "Project sync", kind: "meeting", updated_at: T },
    { id: 34, parent_id: 1, title: "Project-wide call", kind: "decision", updated_at: T },
  ];
  const ctx = { tree: new NoteTree(notes), plan: plan(), today: new Date(2026, 10, 25), tasks: new Tasks([]),
    meetings: new Meetings([{ id: 30, day: "2026-11-26", time: "10:00", end_time: "", cancelled: false, attendees: [] },
      { id: 33, day: "2026-11-26", time: "11:00", end_time: "", cancelled: false, attendees: [] }]),
    records: new Records([{ id: 31, kind: "decision", day: "2026-11-24", source_id: 3 },
      { id: 32, kind: "question", day: "2026-11-24", source_id: null, answered: "" },
      { id: 34, kind: "decision", day: "2026-11-24", source_id: null }]) };
  const rows = (key, owner) => HUB_SECTIONS.find((each) => each.key === key).rows(ctx, ctx.tree.get(owner)).map((row) => row.id).join();
  assertEqual(rows("phaseMeetings", 3), "30");
  assertEqual(rows("phaseDecisions", 3), "31");
  assertEqual(rows("phaseQuestions", 3), "32", "under the phase, though it was not made from text in it");
  assertEqual(rows("phaseDecisions", 4), "", "another phase lists none of them");
});

test("phase tasks: the list, the card's and the head's fallback counts all take the phase and its milestones only", () => {
  const tasks = new Tasks([task(1, 3, "Wire the API"), task(2, 5, "Freeze the schema", { done: true, done_day: "2026-11-24" }),
    task(3, 7, "Sketch the endpoints")]);
  const uncounted = new Plan({ ...PLAN, phases: PHASES.map(({ tasks_done, tasks_total, ...rest }) => rest) });
  const ctx = { tree: tree(), plan: uncounted, tasks, today: new Date(2026, 10, 25) };
  const list = HUB_SECTIONS.find((each) => each.key === "phaseTasks").rows(ctx, tree().get(3));
  assertEqual(list.filter((row) => !row.subheading).map((row) => row.title).join(), "Wire the API,Freeze the schema", "not the task in a plain note under it");
  const cards = HUB_SECTIONS.find((each) => each.key === "phases").rows(ctx, tree().get(1))[0].cards;
  assertEqual(cards.find((card) => card.id === 3).tasks, "Tasks 1/2", "the card's count, counted here, agrees");
});

test("phase done: c in an archived project changes nothing and says so", async () => {
  const notes = NOTES.map((note) => (note.id === 1 ? { ...note, archived_at: T } : note));
  const sent = [];
  const app = { tree: new NoteTree(notes), plan: plan(), planApi: { phaseDone: async (...args) => sent.push(args) },
    changes: { send() {} }, refreshTree: async () => {}, say() {} };
  let error = null;
  try {
    await togglePhaseDone(app, 3);
  } catch (caught) {
    error = caught;
  }
  assertEqual(error?.message, 'E: "Acme rollout" is archived (restore it first)');
  assertEqual(sent.length, 0, "the server is not asked");
  app.tree = tree();
  await togglePhaseDone(app, 3);
  assertEqual(JSON.stringify(sent), "[[3,true]]", "live again: c marks it done");
});
