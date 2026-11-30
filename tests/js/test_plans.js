// Phases, milestones and their slips; the Gantt chart's maths; plan templates' rows; note
// templates; OneDrive files; the roll-up of questions and decisions.
import { barBox, chartAxis, dayAt, dragged, fitDayPx } from "../../static/js/gantt/gantt-model.js";
import { ganttAction } from "../../static/js/gantt/gantt-keys.js";
import { Files, fileDir, filesOn, folderSummary, foldersFor, foldersOf, unlinkText } from "../../static/js/files/files-model.js";
import { HUB_SECTIONS, sectionsFor } from "../../static/js/hubs/hub-sections.js";
import { noteMenuItems } from "../../static/js/notes/note-menu.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Plan, addDays, addWorkingDays, changeText, firstWorkingDay, dayNumber, dayString, milestonesOf, nextMilestone, phasesOf, projectSpan,
  savedText, shortDay, slipOf, slipText } from "../../static/js/plan/plan-model.js";
import { PHASE_WORKING_DAYS, makePhaseDialog, newPhaseDialog } from "../../static/js/plan/plan-commands.js";
import { areaRows, projectChartRows, projectRows, templateRows } from "../../static/js/plan/plan-rows.js";
import { Records, recordsOn } from "../../static/js/records/records-model.js";
import { fillTemplate } from "../../static/js/templates/template-text.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";
// Loaded so a slip in them fails here: they need a page to run, not to load.
import { hubTabActions } from "../../static/js/hubs/hub-actions.js";
import { HubPage } from "../../static/js/hubs/hub-page.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import "../../static/js/hubs/dashboard.js";
import "../../static/js/plan/template-page.js";
import { searchFilesDialog, unlinkFolderDialog } from "../../static/js/files/file-commands.js";
import "../../static/js/templates/template-commands.js";
import "../../static/js/notes/app.js";
import "../../static/js/calendar/calendar-page.js";
import "../../static/js/timesheet/time-page.js";

const assertEqual = (actual, expected) => same(JSON.stringify(actual), JSON.stringify(expected));

const T = "2026-11-21T12:00:00.000Z";
const NOTES = [
  { id: 1, parent_id: null, title: "Grid ops", kind: "area", updated_at: T },
  { id: 2, parent_id: null, title: "Pilot", kind: "project", area_id: 1, status: "active", updated_at: T },
  { id: 3, parent_id: 2, title: "Design", kind: "phase", updated_at: T },
  { id: 4, parent_id: 2, title: "Build", kind: "phase", updated_at: T },
  { id: 5, parent_id: 3, title: "Sign-off", kind: "milestone", updated_at: T },
  { id: 6, parent_id: 2, title: "Go-live", kind: "milestone", updated_at: T },
  { id: 7, parent_id: 3, title: "Sketches", updated_at: T },
  { id: 8, parent_id: 2, title: "Spec", updated_at: T },
  { id: 9, parent_id: 1, title: "Q?", kind: "question", updated_at: T },
  { id: 10, parent_id: 2, title: "Who signs?", kind: "question", updated_at: T },
  { id: 11, parent_id: null, title: "Site visit", kind: "template", updated_at: T },
];
const PLAN = {
  phases: [
    { id: 3, start: "2026-11-02", end: "2026-11-20", baseline_start: "2026-11-02", baseline_end: "2026-11-13" },
    { id: 4, start: "2026-11-23", end: "2026-12-18", baseline_start: "2026-11-23", baseline_end: "2026-12-18" },
  ],
  milestones: [
    { id: 5, day: "2026-11-20", baseline_day: "2026-11-13", done_day: "2026-11-20" },
    { id: 6, day: "2026-12-18", baseline_day: "2026-12-18", done_day: "" },
  ],
  changes: [
    { id: 1, note_id: 3, field: "end", old: "2026-11-13", new: "2026-11-16", changed_at: "2026-11-09T10:00:00Z", reason: "late" },
    { id: 2, note_id: 3, field: "end", old: "2026-11-16", new: "2026-11-18", changed_at: "2026-11-12T10:00:00Z", reason: "" },
    { id: 3, note_id: 3, field: "end", old: "2026-11-18", new: "2026-11-20", changed_at: "2026-11-16T10:00:00Z", reason: "vendor" },
    // The same move as id 3: a bar dragged moves both ends at once.
    { id: 4, note_id: 3, field: "start", old: "2026-10-30", new: "2026-11-02", changed_at: "2026-11-16T10:00:00Z", reason: "vendor" },
  ],
  applied: [{ project_id: 2, template_id: 1, title: "Standard", applied_at: T }],
};
const tree = () => new NoteTree(NOTES);
const plan = () => new Plan(PLAN);

test("plan: days, phases, milestones", () => {
  assertEqual([dayString(dayNumber("2026-11-30")), addDays("2026-11-30", 2), shortDay("2026-12-03", "2026-11-01"), shortDay("2027-01-04", "2026-11-01")],
    ["2026-11-30", "2026-12-02", "3 Dec", "4 Jan 2027"]);
  assertEqual(phasesOf(tree(), plan(), 2).map(({ note }) => note.title), ["Design", "Build"]);
  assertEqual(milestonesOf(tree(), plan(), 2).map(({ note, phase }) => [note.title, phase?.title ?? null]), [["Sign-off", "Design"], ["Go-live", null]]);
  assertEqual(milestonesOf(tree(), plan(), 3).map(({ note }) => note.title), ["Sign-off"]);
  assertEqual(nextMilestone(tree(), plan(), 2).note.title, "Go-live");
  assertEqual(projectSpan(tree(), plan(), 2), { start: "2026-11-02", end: "2026-12-18" });
  assertEqual(plan().appliedTo(2).title, "Standard");
});

test("plan: a slip against the baseline, and one that keeps slipping", () => {
  const slip = slipOf(plan(), 3);
  // Working days: Fri 13 Nov to Fri 20 Nov is 5 (the weekend skipped).
  assertEqual(slip, { days: 5, moves: 3, later: 3, keepsSlipping: true });
  assertEqual(slipText(slip), "+5 d, moved 3×");
  assertEqual(slipText(slipOf(plan(), 4)), "");
  assertEqual(slipOf(plan(), 5).days, 5);
  assertEqual(changeText(PLAN.changes[0], "2026-11-01"), "Mon 9 Nov: end Fri 13 Nov → Mon 16 Nov — late");
});

test("plan: the status line after a date save, logged or not", () => {
  const before = { start: "2026-11-30", end: "2026-12-04" };
  // Scope not finalized: the server logs nothing, but the end did move.
  assertEqual(savedText("Build", before, { start: "2026-11-30", end: "2026-12-11" }, [], "2026-11-01"),
    "\"Build\": end Fri 4 Dec → Fri 11 Dec");
  assertEqual(savedText("Build", before, { ...before }, [], "2026-11-01"), "\"Build\" kept its dates");
  assertEqual(savedText("Go-live", { day: "2026-12-04" }, { day: "2026-12-07" }, [], "2026-11-01"),
    "\"Go-live\": day Fri 4 Dec → Mon 7 Dec");
  // Logged: the server's changes are said, as changeText words them.
  assertEqual(savedText("Build", before, { end: "2026-11-16" }, [PLAN.changes[0]], "2026-11-01"),
    "\"Build\": Mon 9 Nov: end Fri 13 Nov → Mon 16 Nov — late");
});

test("gantt: the axis, bars, drags", () => {
  const rows = projectRows(tree(), plan(), 2, "2026-11-24");
  assertEqual(rows.map((row) => [row.key, row.marks.length]), [["phase:3", 1], ["phase:4", 0], ["milestones:2", 1]]);
  assertTrue(rows[0].late && rows[0].badge.includes("keeps slipping"), rows[0].badge);
  const axis = chartAxis(rows, { today: "2026-11-24" });
  assertEqual(dayString(axis.first), "2026-11-02");                  // a Monday
  assertEqual(new Date(axis.last * 86400000).getUTCDay(), 0);      // a Sunday
  assertEqual(axis.ticks[0].label, "2 Nov");
  assertEqual(barBox(axis, rows[0], 10), { left: 0, width: 190 });
  assertEqual(dayString(dayAt(axis, 25, 10)), "2026-11-04");
  assertEqual(dragged({ start: 10, end: 20 }, "body", 3), { start: 13, end: 23 });
  assertEqual(dragged({ start: 10, end: 20 }, "end", -15), { start: 10, end: 10 });
  assertEqual(dragged({ start: 10, end: 20 }, "start", 15), { start: 20, end: 20 });
  assertEqual(fitDayPx({ days: 1000 }, 900), 12);
  const offsets = chartAxis([{ start: 0, end: 12, marks: [] }], { mode: "offsets" });
  assertEqual([offsets.first, offsets.ticks[1].label], [0, "Day 5"]);
  const key = (k) => ganttAction({ key: k, ctrlKey: false, altKey: false, metaKey: false });
  assertEqual([key("j"), key("e"), key(" "), key("p"), key("q")], ["next", "edit", "done", "newPhase", null]);
  assertEqual([key("t"), key("h")], ["history", null], "t is the date history (timeline); h no longer");
});

test("gantt: a moved phase says its slip once under its label, as slipText words it", () => {
  const rows = projectChartRows(tree(), plan(), tree().get(2), "2026-11-10");
  const design = rows.find((row) => row.key === "phase:3");
  const lines = [design.badge, design.note].filter(Boolean);
  assertEqual(lines, ["+5 d, moved 3× · keeps slipping"]);
  assertEqual(lines.join(" ").split("moved").length - 1, 1);
  const done = projectChartRows(tree(), plan(), tree().get(2), "2026-11-24").find((row) => row.key === "phase:3");
  assertEqual([done.badge, done.note], ["+5 d, moved 3× · keeps slipping", "done"]);
});

// A hub's page with the real row actions (hub-actions.js), so t goes as far as the dialog.
function withPlanPage(noteId, { dashboard, style = () => {} }, body) {
  const moved = new Plan({ ...PLAN, changes: [...PLAN.changes,
    { id: 5, note_id: 5, field: "day", old: "2026-11-13", new: "2026-11-20", changed_at: "2026-11-16T10:00:00Z", reason: "vendor" }] });
  const ctx = { tree: tree(), plan: moved, today: new Date(2026, 10, 10), tasks: new Tasks([
    { id: 1, note_id: 3, parent_id: null, title: "Draw it", notes: "", due: "", delegate_id: null, follow_up: "", done: false, done_day: "",
      position: 1, snoozed_until: "", estimate_min: null }]) };
  const app = { tree: ctx.tree, plan: moved, today: () => ctx.today, guard: (promise) => promise, focusNote() {}, say() {} };
  const page = document.createElement("main");
  const section = document.createElement("section");
  page.append(section);
  document.body.append(page);
  try {
    const hub = new HubPage({ page, line: document.createElement("div"), section, onOpen: () => {}, onLeave: () => {}, dashboard,
      tabActions: hubTabActions(app) });
    hub.show(ctx, noteId);
    style(section);
    hub.focus();
    const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    const active = () => section.querySelector("[aria-selected=true] .hub__title")?.textContent ?? "";
    const dialog = () => document.querySelector("dialog.dialog");
    body({ press, active, dialog });
  } finally {
    document.querySelectorAll("dialog.dialog").forEach((node) => node.remove());
    page.remove();
  }
}

test("phase dashboard: Tasks over Milestones in the left lane; t on a moved milestone opens its date history", () => {
  // dashboard.css: the two lanes side by side.
  const style = (section) => Object.assign(section.querySelector(".hub__list").style,
    { display: "grid", gridTemplateColumns: "300px 300px", alignItems: "start" });
  withPlanPage(3, { dashboard: true, style }, ({ press, active, dialog }) => {
    assertEqual(active(), "Draw it", "it starts on the phase's task");
    press("j");
    press("j");
    assertEqual(active(), "◆ Sign-off", "its milestone, under its Tasks");
    press("t");
    assertEqual(dialog()?.querySelector("h2, .dialog__title")?.textContent, 'Date History of "Sign-off"');
    assertTrue(dialog().textContent.includes("+5 d, moved 1×"), dialog().textContent);
  });
});

test("project page: t on a moved phase row opens its date history; h does not", () => {
  withPlanPage(2, { dashboard: false }, ({ press, active, dialog }) => {
    press("g");
    press("g");
    press("j");
    assertEqual(active(), "Design", "the Plan section's first phase, moved 3 times");
    press("h");
    assertTrue(!dialog(), "h is no longer the date history");
    assertEqual(active(), "Design", "one lane: h has no column to go to");
    press("t");
    assertEqual(dialog()?.querySelector("h2, .dialog__title")?.textContent, 'Date History of "Design"');
  });
});

test("gantt: an area's bar per project, a template's rows", () => {
  const rows = areaRows(tree(), plan(), 1, "2026-11-24");
  assertEqual(rows.map((row) => [row.label, dayString(row.start), dayString(row.end), row.marks.length]), [["Pilot", "2026-11-02", "2026-12-18", 2]]);
  const template = { id: 1, items: [
    { id: 1, kind: "phase", title: "Design", start: 0, end: 4, phase_id: null, tasks: [{ id: 1, parent_id: null, title: "Load study" }] },
    { id: 2, kind: "milestone", title: "Sign-off", start: 4, end: 4, phase_id: 1, tasks: [] },
    { id: 3, kind: "milestone", title: "Go-live", start: 20, end: 20, phase_id: null, tasks: [] },
  ] };
  assertEqual(templateRows(template).map((row) => [row.label, row.marks.map((mark) => mark.label)]), [["Design", ["Sign-off"]], ["Milestones", ["Go-live"]]]);
});

test("sections: a project's plan, a phase's milestones and tasks; roll-up to the project only", () => {
  assertEqual(sectionsFor(tree().get(2)).map((section) => section.key), ["plan", "tasks", "questions", "decisions", "meetings", "files", "notes", "people"]);
  assertEqual(sectionsFor(tree().get(3)).map((section) => section.key), ["tasks", "milestones", "files", "notes"]);
  assertEqual(sectionsFor(tree().get(8)).map((section) => section.key), ["tasks", "files"]);
  const ctx = { tree: tree(), plan: plan(), today: new Date(2026, 10, 24) };
  const planRows = HUB_SECTIONS.find((section) => section.key === "plan").rows(ctx, tree().get(2));
  assertEqual(planRows.map((row) => row.title), ["Design", "Build", "◆ Sign-off", "◆ Go-live"]);
  assertTrue(planRows[0].detail.includes("+5 d, moved 3×"), planRows[0].detail);
  // A project's Notes leave its phases (and what is in them) to the Plan.
  const notes = HUB_SECTIONS.find((section) => section.key === "notes").rows(ctx, tree().get(2));
  assertEqual(notes.map((row) => row.title), ["Spec"]);
  const records = new Records([{ id: 9, kind: "question", day: "2026-11-20", answered: "" }, { id: 10, kind: "question", day: "2026-11-21", answered: "" }]);
  assertEqual(recordsOn(tree(), records, tree().get(1), "question").map((entry) => entry.note.title), ["Q?"]);
  assertEqual(recordsOn(tree(), records, tree().get(2), "question").map((entry) => entry.note.title), ["Who signs?"]);
  const projects = HUB_SECTIONS.find((section) => section.key === "projects").rows({ ...ctx, records, meetings: { all: () => [], get: () => ({}) } }, tree().get(1));
  assertTrue(projects[0].detail.includes("1 open question") && projects[0].detail.includes("◆ Go-live"), projects[0].detail);
});

test("note menu: insert a template, make a phase", () => {
  const keys = (id, window = "note") => noteMenuItems(tree(), id, { window }).map((item) => item.key).filter(Boolean);
  assertTrue(keys(8).includes("makePhase") && keys(8).includes("insertTemplate") && keys(8).includes("dashboard"));
  assertTrue(keys(3).includes("unmakePhase") && !keys(3).includes("file"));
  assertTrue(!keys(8, "main").includes("insertTemplate"));
  assertEqual(keys(11), ["rename", "insertTable", "insertDiagram", "export", "trash"]);
});

test("templates: placeholders, the cursor, boxes become tasks", () => {
  const body = "# {{title}} {{date}}\n\nAt {{time}}\n{{cursor}}\n- [ ] Photos\n  - [ ] Wide shots\n    - [x] Deeper\n- [ ] Report\n\nEnd\n";
  const filled = fillTemplate(body, { date: "2026-11-24", time: "09:30", title: "Substation" });
  assertEqual(filled.text, "# Substation 2026-11-24\n\nAt 09:30\n\n\nEnd");
  assertEqual(filled.cursorAt, 3);
  assertEqual(filled.tasks, [{ title: "Photos", done: false, parent: null }, { title: "Wide shots", done: false, parent: 0 },
    { title: "Deeper", done: true, parent: 0 }, { title: "Report", done: false, parent: null }]);
});

test("files: one file on many notes, a project's with its phases', folders of the hub and its area", () => {
  const files = new Files({
    folders: [{ id: 1, note_id: 2, path: "/od/Pilot", name: "Pilot" }, { id: 2, note_id: 1, path: "/od/Ops", name: "Ops" }],
    files: [{ id: 1, folder_id: 1, rel_path: "Design/Load study.xlsx", name: "Load study.xlsx", missing: false },
      { id: 2, folder_id: 1, rel_path: "Quote.pdf", name: "Quote.pdf", missing: true }],
    links: [{ file_id: 1, note_id: 3 }, { file_id: 1, note_id: 9 }, { file_id: 2, note_id: 2 }],
  });
  const on = filesOn(tree(), files, tree().get(2));
  assertEqual(on.map((entry) => [entry.file.name, entry.own, entry.via?.title ?? null]), [["Load study.xlsx", false, "Design"], ["Quote.pdf", true, null]]);
  assertEqual(filesOn(tree(), files, tree().get(1)).map((entry) => entry.file.name), ["Load study.xlsx"]);
  assertEqual(foldersFor(tree(), files, 7).map((folder) => folder.name), ["Pilot", "Ops"]);
  assertEqual([fileDir(files.file(1)), fileDir(files.file(2))], ["Design", ""]);
  const rows = HUB_SECTIONS.find((section) => section.key === "files").rows({ tree: tree(), files }, tree().get(2));
  assertTrue(rows[2].late && rows[2].detail.includes("not in the folder"), rows[2].detail);
});

test("files: a hub's linked folders come first in its Files, with what they hold; only on the hub", () => {
  const files = new Files({
    folders: [{ id: 1, note_id: 2, path: "/od/Pilot", name: "Pilot" }, { id: 2, note_id: 2, path: "/od/Contracts", name: "Contracts" },
      { id: 3, note_id: 1, path: "/od/Ops", name: "Ops" }],
    files: [{ id: 1, folder_id: 1, rel_path: "a.xlsx", name: "a.xlsx", missing: false },
      { id: 2, folder_id: 1, rel_path: "b.pdf", name: "b.pdf", missing: false },
      { id: 3, folder_id: 1, rel_path: "c.pdf", name: "c.pdf", missing: false },
      { id: 4, folder_id: 3, rel_path: "d.pdf", name: "d.pdf", missing: false }],
    links: [{ file_id: 1, note_id: 3 }, { file_id: 1, note_id: 8 }, { file_id: 2, note_id: 8 }],
  });
  assertEqual(foldersOf(files, 2).map((folder) => folder.name), ["Contracts", "Pilot"]);
  assertEqual(folderSummary(files, 1), { files: 3, attached: 2, noteIds: [3, 8], trashed: 0 });
  assertEqual(folderSummary(files, 2), { files: 0, attached: 0, noteIds: [], trashed: 0 });
  const binned = new Files({ folders: [{ id: 5, note_id: 2, path: "/od/C", name: "C", trashed: 1 }],
    files: [{ id: 9, folder_id: 5, rel_path: "Lease.pdf", name: "Lease.pdf", missing: false }], links: [] });
  assertEqual(folderSummary(binned, 5), { files: 1, attached: 0, noteIds: [], trashed: 1 });
  const section = HUB_SECTIONS.find((each) => each.key === "files");
  const rows = section.rows({ tree: tree(), files }, tree().get(2));
  assertEqual(rows.map((row) => [row.title, row.folder ?? null]),
    [["📁 Contracts", 2], ["📁 Pilot", 1], ["a.xlsx", null], ["b.pdf", null]]);
  assertEqual(rows[1].detail, "OneDrive folder · 3 files · 2 on notes");
  assertEqual(rows[0].detail, "OneDrive folder · 0 files");
  assertEqual([rows[1].tip, rows[1].actions], ["/od/Pilot", [{ key: "remove", label: "Unlink" }]]);
  assertEqual(section.detail(rows), "2");
  assertEqual(section.rows({ tree: tree(), files }, tree().get(3)).some((row) => row.folder !== undefined), false);
  assertEqual(section.rows({ tree: tree(), files }, tree().get(1)).map((row) => row.title), ["📁 Ops"]);
});

test("files: the unlink confirm names the notes its files come off", () => {
  const titles = { 3: "Kickoff", 4: "Phase 1", 5: "Review", 6: "Wrap-up" };
  const titleOf = (id) => titles[id] ?? null;
  assertEqual(unlinkText("Contracts", "Northwind rollout", { files: 4, attached: 0, noteIds: [] }, titleOf),
    'Unlink "Contracts" from "Northwind rollout"? Nothing in OneDrive changes.');
  assertEqual(unlinkText("Contracts", "Northwind rollout", { files: 4, attached: 3, noteIds: [3, 4] }, titleOf),
    'Unlink "Contracts" from "Northwind rollout"? Its 3 files on notes come off them (Kickoff, Phase 1). Nothing in OneDrive changes.');
  assertEqual(unlinkText("C", "N", { files: 1, attached: 1, noteIds: [3] }, titleOf),
    'Unlink "C" from "N"? Its 1 file on notes comes off it (Kickoff). Nothing in OneDrive changes.');
  assertEqual(unlinkText("C", "N", { files: 9, attached: 5, noteIds: [3, 4, 5, 6, 99] }, titleOf),
    'Unlink "C" from "N"? Its 5 files on notes come off them (Kickoff, Phase 1, Review, …). Nothing in OneDrive changes.');
  assertEqual(unlinkText("C", "N", { files: 1, attached: 0, noteIds: [], trashed: 1 }, titleOf),
    'Unlink "C" from "N"? 1 attachment on notes in the trash goes too, for good. Nothing in OneDrive changes.');
  assertEqual(unlinkText("C", "N", { files: 2, attached: 1, noteIds: [3], trashed: 2 }, titleOf),
    'Unlink "C" from "N"? Its 1 file on notes comes off it (Kickoff). 2 attachments on notes in the trash go too, for good. Nothing in OneDrive changes.');
});

test("gantt: the axis thins its ticks so labels never collide", async () => {
  const { chartAxis, ticksFor, TICK_PX } = await import("../../static/js/gantt/gantt-model.js");
  const at = dayNumber("2026-09-07");
  const axis = chartAxis([{ key: "a", start: at, end: at + 180, marks: [] }], { today: null });
  assertEqual(ticksFor(axis, 10).length, axis.ticks.length, "70 px a week: every week");
  for (const dayPx of [5, 3.6, 2, 1]) {
    const ticks = ticksFor(axis, dayPx);
    assertTrue(ticks.every((tick, i) => i === 0 || (tick.at - ticks[i - 1].at) * dayPx >= TICK_PX), `${dayPx} px a day: no two labels closer than one`);
    assertTrue(ticks.length >= Math.floor((axis.days * dayPx) / (TICK_PX * 2)), `${dayPx} px a day: still labelled`);
  }
});

test("files: a folder row left over after an unlink elsewhere says the folder is no longer linked", async () => {
  // The page still holds folder 1; the reload the dialog does first finds it gone.
  const app = {
    tree: tree(),
    files: new Files({ folders: [{ id: 1, note_id: 2, path: "/od/C", name: "C" }] }),
    refreshTree: async () => { app.files = new Files(); },
  };
  const rejects = async (promise) => {
    try { await promise; } catch (error) { return error.message; }
    return "no error";
  };
  assertEqual(await rejects(unlinkFolderDialog(app, 1)), "E: that folder is no longer linked");
  app.files = new Files({ folders: [{ id: 1, note_id: 2, path: "/od/C", name: "C" }] });
  assertEqual(await rejects(searchFilesDialog(app, app.tree.get(2), { folderId: 1 })), "E: that folder is no longer linked");
});

// changed_at is a UTC moment: the status line after Edit dates names the local day of the move.
test("BUG-1 plan: a change's day is its local day, not its UTC day", () => {
  const late = { ...PLAN.changes[0], changed_at: new Date(2026, 10, 29, 23, 30).toISOString() };
  const early = { ...PLAN.changes[0], changed_at: new Date(2026, 10, 29, 0, 30).toISOString() };
  assertEqual([changeText(late, "2026-11-01"), changeText(early, "2026-11-01")].map((text) => text.slice(0, 10)),
    ["Sun 29 Nov", "Sun 29 Nov"]);
});

// Working days everywhere: weekends and the plan's holidays (the timesheet's) are skipped.
test("BUG-2 plan: a slip and the Gantt row's label count working days", () => {
  const moved = new Plan({ ...PLAN, holidays: ["2026-11-26"],
    phases: [{ id: 3, start: "2026-11-02", end: "2026-11-30", baseline_start: "2026-11-02", baseline_end: "2026-11-25" }],
    changes: [{ id: 1, note_id: 3, field: "end", old: "2026-11-25", new: "2026-11-30", changed_at: "2026-11-24T10:00:00Z", reason: "" }] });
  assertEqual(slipText(slipOf(moved, 3)), "+2 d, moved 1×", "Thu 26 a holiday, Sat and Sun skipped");
  assertEqual(slipText(slipOf(new Plan({ ...PLAN, holidays: ["2026-11-26"] }), 3)), "+5 d, moved 3×", "Fri 13 to Fri 20 Nov");
});

test("BUG-2 plan: Edit dates' live text counts working days", async () => {
  const { moveImpact } = await import("../../static/js/plan/plan-model.js");
  const moved = new Plan({ ...PLAN, holidays: ["2026-11-26"],
    phases: [{ id: 3, start: "2026-11-02", end: "2026-11-25", baseline_start: "2026-11-02", baseline_end: "2026-11-25" }, PLAN.phases[1]],
    changes: [] });
  assertEqual(moveImpact(tree(), moved, 3, { start: "2026-11-02", end: "2026-12-01" }), "+3 d · 1st move later");
  assertEqual(moveImpact(tree(), moved, 3, { start: "2026-11-02", end: "2026-12-01" }, "2026-12-21"),
    "+3 d · 1st move later · 1 d slack left before due", "Fri 18 Dec to Mon 21 Dec");
});

// ---- spec 081: a milestone the work ends after ---------------------------------------------
const FORECAST_NOTES = (due, extra = []) => new NoteTree([
  { id: 20, parent_id: null, title: "Northwind ops", kind: "area", updated_at: T },
  { id: 21, parent_id: null, title: "Self-service returns", kind: "project", area_id: 20, status: "active", due, updated_at: T },
  { id: 22, parent_id: 21, title: "Build", kind: "phase", updated_at: T },
  { id: 23, parent_id: 22, title: "Go-live", kind: "milestone", updated_at: T },
  { id: 24, parent_id: 21, title: "Design", kind: "phase", updated_at: T },
  { id: 25, parent_id: 24, title: "Sign-off", kind: "milestone", updated_at: T },
  ...extra,
]);
const forecastPlan = (extra = []) => new Plan({
  phases: [
    { id: 22, start: "2026-11-30", end: "2026-12-11", baseline_start: "2026-11-30", baseline_end: "2026-12-11" },
    { id: 24, start: "2026-11-30", end: "2026-12-04", baseline_start: "2026-11-30", baseline_end: "2026-12-04" },
  ],
  milestones: [
    { id: 23, day: "2026-12-11", baseline_day: "2026-12-11", done_day: "" },
    { id: 25, day: "2026-12-04", baseline_day: "2026-12-04", done_day: "" },
    ...extra,
  ],
  tasks: [
    { id: 30, project_id: 21, phase_id: 22, title: "Build US1", start: "2026-12-14", end: "2026-12-24", done: false },
    { id: 31, project_id: 21, phase_id: 24, title: "Design US1", start: "2026-11-30", end: "2026-12-03", done: false },
  ],
  holidays: ["2026-12-25"],
});
const PILOT = { id: 26, parent_id: 21, title: "Pilot", kind: "milestone", updated_at: T };
const PILOT_DAY = { id: 26, day: "2026-12-14", baseline_day: "2026-12-14", done_day: "" };
const marksOf = (rows) => new Map(rows.flatMap((row) => row.marks).map((mark) => [mark.key, mark]));

test("gantt rows: a milestone is missed against its phase's work end, a project's own against the plan's", () => {
  const notes = FORECAST_NOTES("", [PILOT]);
  const rows = projectChartRows(notes, forecastPlan([PILOT_DAY]), notes.get(21), "2026-11-29");
  const marks = marksOf(rows);
  const golive = marks.get("milestone:23");
  assertTrue(golive.missed, "Build's work ends Thu 24 Dec, after Fri 11 Dec");
  assertTrue(golive.detail.endsWith("work ends 9 working days later"), golive.detail);
  const signoff = marks.get("milestone:25");
  assertTrue(!signoff.missed, "Design's own work ends Thu 3 Dec, before its sign-off");
  assertTrue(!signoff.detail.includes("work ends"), signoff.detail);
  assertTrue(marks.get("milestone:26").missed, "a project's own milestone: the whole plan's work end");
  const own = rows.find((row) => row.kind === "milestone");
  assertEqual([own.note, own.noteTone], ["Pilot · Mon 14 Dec · work ends 8 working days later", "late"]);
  const area = areaRows(notes, forecastPlan([PILOT_DAY]), 20, "2026-11-29");
  assertTrue(marksOf(area).get("milestone:23").missed, "an area's chart shares the red diamond");
  const ticked = forecastPlan([{ ...PILOT_DAY, done_day: "2026-12-14" }]);
  assertTrue(!marksOf(projectChartRows(notes, ticked, notes.get(21), "2026-11-29")).get("milestone:26").missed, "a done one never misses");
});

test("gantt rows: the Due diamond misses too; the Milestones row says the first by day, and + n more", () => {
  const dueOnly = FORECAST_NOTES("2026-12-18");
  const rows = projectChartRows(dueOnly, forecastPlan(), dueOnly.get(21), "2026-11-29");
  const due = marksOf(rows).get("due:21");
  assertTrue(due.missed);
  assertEqual(due.detail, "due Fri 18 Dec · work ends 4 working days later");
  assertEqual(rows.find((row) => row.kind === "milestone").note, "Due · Fri 18 Dec · work ends 4 working days later");
  const both = FORECAST_NOTES("2026-12-18", [PILOT]);
  const more = projectChartRows(both, forecastPlan([PILOT_DAY]), both.get(21), "2026-11-29").find((row) => row.kind === "milestone");
  assertEqual(more.note, "Pilot · Mon 14 Dec · work ends 8 working days later · +1 more");
  const spare = FORECAST_NOTES("2026-12-29");
  const fine = projectChartRows(spare, forecastPlan(), spare.get(21), "2026-11-29");
  const dueFine = marksOf(fine).get("due:21");
  assertTrue(!dueFine.missed);
  assertEqual(dueFine.detail, "due Tue 29 Dec");
  assertEqual(fine.find((row) => row.kind === "milestone").note, undefined, "none missing: no second line");
});

test("plan: the first working day on or after a day, and working days after one", () => {
  const holidays = new Set(["2026-12-07"]);
  assertEqual([firstWorkingDay("2026-12-05"), firstWorkingDay("2026-12-06"), firstWorkingDay("2026-12-02"),
    firstWorkingDay("2026-12-05", holidays), firstWorkingDay("2026-12-07", holidays)],
    ["2026-12-07", "2026-12-07", "2026-12-02", "2026-12-08", "2026-12-08"], "Sat, Sun, Wed, Sat before a holiday Monday, the holiday");
  assertEqual([addWorkingDays("2026-12-04", 1), addWorkingDays("2026-12-07", 9), addWorkingDays("2026-12-04", 1, holidays),
    addWorkingDays("2026-12-08", 9, holidays), addWorkingDays("2026-12-03", 0), addWorkingDays("2026-12-03", 3, new Set(["2026-12-04"]))],
    ["2026-12-07", "2026-12-18", "2026-12-08", "2026-12-21", "2026-12-03", "2026-12-09"]);
});

// The New Phase and Make It a Phase dialogs' first dates, on a stand-in app.
async function phaseDates(open, { phases = [], holidays = [], today }) {
  const app = { tree: tree(), plan: new Plan({ ...PLAN, phases, holidays }), today: () => today, focusNote() {} };
  const project = app.tree.get(2);
  const closing = open(app, project);
  await Promise.resolve();
  const dialog = [...document.querySelectorAll("dialog")].at(-1);
  const dates = [...dialog.querySelectorAll("input[type=date]")].map((node) => node.value);
  dialog.querySelector(".dialog__button:not(.dialog__button--ok):not(.dialog__button--extra)").click();
  const result = await closing;
  document.querySelectorAll("dialog").forEach((node) => node.remove());
  return { dates, result };
}

test("plan: New Phase starts on the working day after the latest phase end, 10 working days long", async () => {
  assertEqual(PHASE_WORKING_DAYS, 10);
  const phase = (id, start, end) => ({ id, start, end, baseline_start: start, baseline_end: end });
  const wed = new Date(2026, 11, 2);
  // Design ends latest though Build starts later: its end counts.
  const fridayEnd = [phase(3, "2026-11-02", "2026-12-04"), phase(4, "2026-11-23", "2026-11-27")];
  assertEqual((await phaseDates(newPhaseDialog, { phases: fridayEnd, today: wed })).dates, ["2026-12-07", "2026-12-18"]);
  assertEqual((await phaseDates(newPhaseDialog, { phases: fridayEnd, holidays: ["2026-12-07"], today: wed })).dates, ["2026-12-08", "2026-12-21"]);
  assertEqual((await phaseDates(newPhaseDialog, { today: new Date(2026, 10, 29) })).dates, ["2026-11-30", "2026-12-11"], "no phase, a Sunday");
  assertEqual((await phaseDates(newPhaseDialog, { today: wed })).dates, ["2026-12-02", "2026-12-15"], "no phase, a Wednesday");
  const past = [phase(3, "2026-10-01", "2026-10-09")];
  assertEqual((await phaseDates(newPhaseDialog, { phases: past, today: wed })).dates, ["2026-10-12", "2026-10-23"], "a past end isn't moved to today");
  assertEqual((await phaseDates(newPhaseDialog, { today: wed })).result, null, "Cancel: null");
});

test("plan: Make It a Phase starts on the first working day on or after today, 10 working days long", async () => {
  const make = (app) => makePhaseDialog(app, app.tree.get(8));
  assertEqual((await phaseDates(make, { today: new Date(2026, 10, 29) })).dates, ["2026-11-30", "2026-12-11"], "a Sunday");
  assertEqual((await phaseDates(make, { today: new Date(2026, 11, 2) })).dates, ["2026-12-02", "2026-12-15"], "a Wednesday");
  assertEqual((await phaseDates(make, { today: new Date(2026, 11, 5), holidays: ["2026-12-07"] })).dates, ["2026-12-08", "2026-12-21"]);
});
