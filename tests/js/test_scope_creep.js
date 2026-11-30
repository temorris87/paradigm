// A project's Scope Creep report (spec 072): its words (scope-creep-model.js), its modal, :scope
// and the Gantt's c.
import { NOT_FINAL_TEXT, WORKED_OUT_TEXT, scopeCreepView, scopeSummary, slipBadge } from "../../static/js/plan/scope-creep-model.js";
import { SCOPE_REFUSAL, openScopeCreepDialog, scopeCommand } from "../../static/js/plan/scope-creep-dialog.js";
import { ganttAction } from "../../static/js/gantt/gantt-keys.js";
import { viewTable } from "../../static/js/layout/view-keys.js";
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { PlanPage } from "../../static/js/plan/plan-page.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const TODAY = "2026-11-29";

const REPORT = {
  project_id: 12, project_title: "Customer portal v2", scope_final_day: "2026-11-09",
  moved_count: 3, move_count: 4, end_slip_days: 6,
  items: [
    { note_id: 41, kind: "milestone", title: "Go-live", baseline_start: "2026-12-07", baseline_end: "2026-12-07",
      start: "2026-12-04", end: "2026-12-04", slip_days: -1,
      changes: [{ changed_at: "2026-11-20T10:00:00Z", field: "day", old: "2026-12-07", new: "2026-12-04", delta_days: -1,
        reason: "Pulled in", worked_out: false }] },
    { note_id: 40, kind: "phase", title: "Build", baseline_start: "2026-11-23", baseline_end: "2026-12-04",
      start: "2026-11-23", end: "2026-12-14", slip_days: 6,
      changes: [
        { changed_at: "2026-11-12T08:00:00Z", field: "end", old: "2026-12-04", new: "2026-12-08", delta_days: 2,
          reason: "Vendor late", worked_out: false },
        { changed_at: "2026-11-26T09:12:00Z", field: "end", old: "2026-12-08", new: "2026-12-14", delta_days: 4,
          reason: "Worked out from its tasks", worked_out: true },
      ] },
    { note_id: 39, kind: "phase", title: "Alpha", baseline_start: "2026-11-16", baseline_end: "2026-11-20",
      start: "2026-11-16", end: "2026-11-20", slip_days: 0,
      changes: [{ changed_at: "2026-11-18T08:00:00Z", field: "start", old: "2026-11-16", new: "2026-11-17", delta_days: 1,
        reason: "", worked_out: false }] },
  ],
};

test("scope creep: the summary counts the moves and words the end's slip", () => {
  assertEqual(scopeSummary(REPORT, TODAY),
    "Scope finalized Mon 9 Nov. Since then 3 dates moved, 4 times. Work ends 6 working days later than first planned.");
  const one = { ...REPORT, moved_count: 1, move_count: 1, end_slip_days: 1 };
  assertEqual(scopeSummary(one, TODAY),
    "Scope finalized Mon 9 Nov. Since then 1 date moved, 1 time. Work ends 1 working day later than first planned.");
  assertTrue(scopeSummary({ ...REPORT, end_slip_days: 0 }, TODAY).endsWith("Work ends on time."));
  assertTrue(scopeSummary({ ...REPORT, end_slip_days: -2 }, TODAY).endsWith("Work ends 2 working days early."));
});

test("scope creep: the slip badge is danger when later, neutral when earlier or back", () => {
  assertEqual(JSON.stringify(slipBadge(6)), JSON.stringify({ text: "+6 d", tone: "danger" }));
  assertEqual(JSON.stringify(slipBadge(-2)), JSON.stringify({ text: "−2 d", tone: "neutral" }));
  assertEqual(JSON.stringify(slipBadge(0)), JSON.stringify({ text: "0 d", tone: "neutral" }));
});

test("scope creep: cards go biggest slip first (ties by title), each move newest first", () => {
  const view = scopeCreepView(REPORT, TODAY);
  assertEqual(view.title, "Scope Creep · Customer portal v2");
  assertEqual(view.empty, "");
  assertEqual(view.cards.map((card) => card.title).join(), "Build,Alpha,Go-live");
  const [build, alpha, live] = view.cards;
  assertEqual(build.kind, "Phase");
  assertEqual(build.badge, "+6 d");
  assertEqual(build.tone, "danger");
  assertEqual(build.spans, "First planned 23 Nov – 4 Dec · now 23 Nov – 14 Dec");
  assertEqual(build.rows.map((row) => row.what).join(" | "), "End +4 d → Mon 14 Dec | End +2 d → Tue 8 Dec");
  assertEqual(build.rows[0].day, "26 Nov");
  assertEqual(build.rows[0].why, WORKED_OUT_TEXT);
  assertEqual(build.rows[1].why, "Vendor late");
  assertEqual(alpha.badge, "0 d");
  assertEqual(alpha.rows[0].what, "Start +1 d → Tue 17 Nov");
  assertEqual(alpha.rows[0].why, "no reason given");
  assertEqual(live.kind, "Milestone");
  assertEqual(live.badge, "−1 d");
  assertEqual(live.spans, "First planned 7 Dec · now 4 Dec", "a milestone shows one day");
  assertEqual(live.rows[0].what, "Day −1 d → Fri 4 Dec");
  const tie = scopeCreepView({ ...REPORT, items: [{ ...REPORT.items[1], title: "Zed" }, { ...REPORT.items[1], title: "Beta" }] }, TODAY);
  assertEqual(tie.cards.map((card) => card.title).join(), "Beta,Zed");
});

test("scope creep: not finalized, and finalized with nothing moved, each say so", () => {
  const off = scopeCreepView({ project_title: "Pilot", scope_final_day: "", items: [] }, TODAY);
  assertEqual(off.empty, NOT_FINAL_TEXT);
  assertEqual(off.empty, "Turn on Scope Finalized to start counting moves.");
  assertEqual(off.summary, "");
  assertEqual(off.cards.length, 0);
  const still = scopeCreepView({ ...REPORT, moved_count: 0, move_count: 0, end_slip_days: 0, items: [] }, TODAY);
  assertEqual(still.empty, "Nothing has moved since the scope was finalized on Mon 9 Nov.");
  assertEqual(still.cards.length, 0);
});

test("scope creep: the modal shows the cards; Escape shuts it and the focus goes to the chart", async () => {
  const chart = document.createElement("button");
  document.body.append(chart);
  let returned = 0;
  try {
    const closed = openScopeCreepDialog(scopeCreepView(REPORT, TODAY), { returnFocus: () => { returned += 1; chart.focus(); } });
    const dialog = document.querySelector("dialog.scope-creep-dialog");
    assertTrue(dialog?.open, "open");
    assertEqual(dialog.querySelector(".dialog__title").textContent, "Scope Creep · Customer portal v2");
    assertTrue(dialog.querySelector(".scope-creep-dialog__summary").textContent.startsWith("Scope finalized Mon 9 Nov."));
    const cards = dialog.querySelectorAll(".scope-creep-dialog__card");
    assertEqual(cards.length, 3);
    assertTrue(cards[0].querySelector(".scope-creep-dialog__slip").classList.contains("badge--danger"));
    assertTrue(cards[1].querySelector(".scope-creep-dialog__slip").classList.contains("badge--neutral"));
    assertEqual(cards[0].querySelectorAll(".history-dialog__move").length, 2);
    assertEqual([...dialog.querySelectorAll("button")].map((button) => button.textContent).join(), "Close");
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await closed;
    assertEqual(document.querySelector("dialog.scope-creep-dialog"), null);
    assertEqual(returned, 1);
    assertEqual(document.activeElement, chart);
  } finally {
    chart.remove();
  }
});

test("scope creep: not finalized, the modal has the one sentence and Close only", async () => {
  const closed = openScopeCreepDialog(scopeCreepView({ project_title: "Pilot", scope_final_day: "", items: [] }, TODAY));
  const dialog = document.querySelector("dialog.scope-creep-dialog");
  assertEqual(dialog.querySelector(".history-dialog__empty").textContent, NOT_FINAL_TEXT);
  assertEqual(dialog.querySelectorAll(".scope-creep-dialog__card, .scope-creep-dialog__summary").length, 0);
  dialog.querySelector(".dialog__button").click();
  await closed;
  assertEqual(document.querySelector("dialog.scope-creep-dialog"), null);
});

test("scope creep: :scope runs on a project's Gantt and is refused anywhere else", async () => {
  let asked = 0;
  const plan = { scopeCreep: () => { asked += 1; } };
  await scopeCommand({ role: "main", views: { shown: "plan", pages: { plan } } });
  assertEqual(asked, 1);
  for (const app of [{ role: "main", views: { shown: "home", pages: { plan } } }, { role: "note", views: null }]) {
    let error = null;
    await scopeCommand(app).catch((each) => { error = each; });
    assertEqual(error?.message, SCOPE_REFUSAL);
  }
  assertEqual(SCOPE_REFUSAL, "E: Open a project's Gantt first");
  const command = NOTE_COMMANDS.find((each) => each.name === "scope");
  assertEqual(command?.label, "Scope Creep");
  assertTrue(!command.onNote, "it acts on the chart, not on a note");
});

test("scope creep: c on a Gantt is Scope Creep; a plan template's chart has none", () => {
  assertEqual(ganttAction(new KeyboardEvent("keydown", { key: "c" })), "scopeCreep");
  assertTrue(viewTable("plan").table.some((entry) => entry.action === "scopeCreep"));
  assertTrue(!viewTable("template").table.some((entry) => entry.action === "scopeCreep"));
});

// A PlanPage on a project (2, with a phase) and an area (30), its scope finalized on `day` ("" off).
function withPlanPage(currentId, day, body) {
  const T = "2026-11-21T12:00:00.000Z";
  const notes = new NoteTree([
    { id: 2, parent_id: null, title: "Portal", kind: "project", status: "active", updated_at: T },
    { id: 3, parent_id: 2, title: "Build", kind: "phase", updated_at: T },
    { id: 30, parent_id: null, title: "Ops", kind: "area", updated_at: T },
  ]);
  const plan = new Plan({ phases: [{ id: 3, start: "2026-11-23", end: "2026-12-04", baseline_start: "2026-11-23",
    baseline_end: "2026-12-04" }], milestones: [], changes: [], applied: [], tasks: [], roles: [], scope: { 2: day } });
  const asked = [];
  const app = { tree: notes, plan, currentId, today: () => new Date(2026, 10, 29), guard: (promise) => promise,
    open: async () => {}, say() {}, planApi: { scopeCreep: async (id) => { asked.push(id); return REPORT; } } };
  const section = document.createElement("section");
  document.body.append(section);
  const page = new PlanPage(section, { app: () => app, onLeave() {} });
  page.show({ tree: notes, plan, today: new Date(2026, 10, 29) });
  const button = section.querySelector(".plan-page__creep");
  return Promise.resolve(body({ page, section, button, asked })).finally(() => {
    document.querySelectorAll("dialog").forEach((node) => node.remove());
    section.remove();
  });
}

const closeDialog = async (closed) => {
  document.querySelector("dialog.scope-creep-dialog")
    .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  await closed;
};

test("scope creep: the head's button shows only while Scope Finalized is on, and opens the report", async () => {
  await withPlanPage(2, "", ({ button }) => {
    assertEqual(button.textContent, "Scope Creep");
    assertTrue(button.hidden, "hidden while still planning");
  });
  await withPlanPage(2, "2026-11-09", async ({ button, asked }) => {
    assertTrue(!button.hidden, "shown once finalized");
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assertEqual(asked.join(), "2", "it asks the server for the project shown");
    const dialog = document.querySelector("dialog.scope-creep-dialog");
    assertEqual(dialog?.querySelector(".dialog__title").textContent, "Scope Creep · Customer portal v2");
    await closeDialog(new Promise((resolve) => setTimeout(resolve, 0)));
    assertEqual(document.querySelector("dialog.scope-creep-dialog"), null);
  });
});

test("scope creep: not finalized, c and :scope on the project open the one sentence without asking the server", async () => {
  await withPlanPage(2, "", async ({ page, asked }) => {
    const closed = page.scopeCreep();
    await Promise.resolve();
    const dialog = document.querySelector("dialog.scope-creep-dialog");
    assertEqual(dialog.querySelector(".history-dialog__empty").textContent, NOT_FINAL_TEXT);
    assertEqual(asked.length, 0);
    await closeDialog(closed);
  });
});

test("scope creep: on an area's Gantt there is no button, :scope is refused and c does nothing", async () => {
  await withPlanPage(30, "", async ({ page, button, asked }) => {
    assertTrue(button.hidden);
    let error = null;
    await page.scopeCreep().catch((each) => { error = each; });
    assertEqual(error?.message, SCOPE_REFUSAL);
    assertEqual(page.action("scopeCreep", null), undefined, "c on an area's chart does nothing");
    assertEqual(document.querySelector("dialog.scope-creep-dialog"), null);
    assertEqual(asked.length, 0);
  });
  let error = null;
  await scopeCommand({ role: "main", views: { shown: "plan", pages: { plan: { scopeCreep: () => new PlanPage(
    document.createElement("section"), { app: () => ({}), onLeave() {} }).scopeCreep() } } } })
    .catch((each) => { error = each; });
  assertEqual(error?.message, SCOPE_REFUSAL, "a plan page with no project shown refuses too");
});

// changed_at is a UTC moment: a move made late on Sun 29 Nov in a zone behind UTC is still 29 Nov.
test("BUG-1 scope creep: a move is dated by the local day it was made on, not its UTC day", () => {
  const [change] = REPORT.items[0].changes;
  const late = { ...change, changed_at: new Date(2026, 10, 29, 23, 30).toISOString() };
  const early = { ...change, changed_at: new Date(2026, 10, 29, 0, 30).toISOString(), reason: "Early" };
  const view = scopeCreepView({ ...REPORT, items: [{ ...REPORT.items[0], changes: [late, early] }] }, TODAY);
  assertEqual(view.cards[0].rows.map((row) => row.day).join(), "29 Nov,29 Nov");
});
