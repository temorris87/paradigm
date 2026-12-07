// The notes marker on task rows (spec 106): a task whose notes aren't blank shows the document
// glyph after its title, "Has notes" on hover and "has notes" for a screen reader, on a
// dashboard's task rows (project, person: Tasks, Waiting On, I Owe), Today's Up Next, History's
// Done rows and the Week tray; blank notes (spaces and newlines) draw none, nor do subtask lines.
import { HUB_STORE, TAB_STORE, TaskSidebar } from "../../static/js/calendar/task-sidebar.js";
import { HistoryPage } from "../../static/js/history/history-page.js";
import { historyRows } from "../../static/js/history/history-model.js";
import { HubPanel } from "../../static/js/hubs/hub-panel.js";
import { HUB_SECTIONS } from "../../static/js/hubs/hub-sections.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Records } from "../../static/js/records/records-model.js";
import { NOTES_TIP, hasNotes, notesMarker } from "../../static/js/tasks/task-marker.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { upNext } from "../../static/js/today/today-model.js";
import { TodayPage } from "../../static/js/today/today-page.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-01T12:00:00.000Z";
// Wednesday 25 November 2026, 10:00; its week runs 23–29 Nov.
const NOW = new Date(2026, 10, 25, 10, 0);
const TODAY = "2026-11-25";
const NOTES = [
  { id: 1, parent_id: null, title: "Acme", kind: "project", status: "active", due: "", updated_at: T },
  { id: 2, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
];
const BLANK = "  \n\t\n  ";
const task = (id, title, more = {}) => ({ id, note_id: 1, parent_id: null, title, notes: "", due: "", delegate_id: null,
  follow_up: "", done: false, done_day: "", position: id, snoozed_until: "", estimate_min: null, for_person_id: null, ...more });
const TASKS = [
  task(10, "Write runbook", { due: "2026-11-24", notes: "Started the outline.\n" }),
  task(11, "Order kit", { due: "2026-11-24", notes: BLANK }),
  task(12, "Ship it", { done: true, done_day: "2026-11-24", notes: "- tried A\n- B worked" }),
  task(13, "Tidy up", { done: true, done_day: "2026-11-24" }),
  task(14, "Chase vendor", { delegate_id: 2, follow_up: "2026-11-24", notes: "Asked on Monday." }),
  task(15, "Quiet chase", { delegate_id: 2, follow_up: "2026-11-24", notes: BLANK }),
  task(16, "Draft for Ben", { due: "2026-11-24", for_person_id: 2, notes: "First pass done." }),
  task(17, "Sub with notes", { parent_id: 10, notes: "a subtask's own log" }),
];
const PEOPLE = [{ id: 2, org: "", job: "", email: "", hubs: [{ hub_id: 1, role: "" }] }];
const SETTINGS = { settings: { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" }, upcoming: [] };
const ctx = (tasks = TASKS, more = {}) => ({ tree: new NoteTree(NOTES), tasks: new Tasks(tasks), sessions: [],
  meetings: new Meetings([]), records: new Records([]), people: new People(PEOPLE), timeSettings: SETTINGS, today: NOW,
  expanded: new Set(), ...more });
const section = (key) => HUB_SECTIONS.find((each) => each.key === key);
const marked = (rows) => rows.filter((row) => row.hasNotes).map((row) => row.title).join(",");

/** The titles a drawn list shows a marker on: each marker's box (the title holding it, or the
 * box holding the title and it), its title's text. */
function markedTitles(root, boxClass) {
  return [...root.querySelectorAll(`.${boxClass}`)].filter((node) => node.querySelector(":scope > .notes-marker"))
    .map((node) => node.firstChild.textContent.trim()).join(",");
}

function checkMarker(marker, where) {
  assertEqual(marker.title, NOTES_TIP, `${where}: the tooltip`);
  assertEqual(marker.title, "Has notes", `${where}: no key cap in it`);
  assertEqual(marker.querySelector(".notes-marker__label").textContent, "has notes", `${where}: for a screen reader`);
  const svg = marker.querySelector("svg");
  assertEqual(`${svg.getAttribute("aria-hidden")} ${svg.getAttribute("width")}`, "true 14", `${where}: a hidden 14 px glyph`);
  assertTrue(svg.classList.contains("icon--notes"), `${where}: the document glyph`);
  assertTrue(!marker.closest("a, button") && !marker.querySelector("a, button, [tabindex]") && !marker.hasAttribute("tabindex"),
    `${where}: no link, no button, no focus`);
}

test("notes marker: hasNotes is true only for notes with more than spaces and newlines", () => {
  assertTrue(hasNotes({ notes: "x" }));
  assertTrue(hasNotes({ notes: "\n  log\n" }));
  assertTrue(!hasNotes({ notes: "" }));
  assertTrue(!hasNotes({ notes: BLANK }), "spaces, tabs and newlines");
  assertTrue(!hasNotes({}), "no notes field");
  assertTrue(!hasNotes(null));
});

test("notes marker: the span: tooltip, hidden glyph, the screen-reader words, no focus", () => {
  const marker = notesMarker();
  assertEqual(marker.tagName, "SPAN");
  assertEqual(marker.className, "notes-marker");
  checkMarker(marker, "notesMarker()");
  assertTrue(notesMarker() !== notesMarker(), "a new element each time");
});

test("notes marker: a project's task rows carry hasNotes; a subtask line opened under it doesn't", () => {
  const c = ctx(TASKS, { expanded: new Set([10]) });
  const rows = section("openTasks").rows(c, c.tree.get(1));
  assertEqual(marked(rows), "Write runbook,Draft for Ben,Chase vendor", "blank notes: none");
  assertTrue(rows.some((row) => row.title === "Sub with notes" && !row.hasNotes), "the subtask line: none");
  assertTrue(rows.filter((row) => row.subheading !== undefined).every((row) => !row.hasNotes), "subheadings: none");
});

test("notes marker: a person's Tasks, Waiting On and I Owe rows carry hasNotes", () => {
  const c = ctx();
  const person = c.tree.get(2);
  assertEqual(marked(section("waiting").rows(c, person)), "Chase vendor", "Waiting On");
  assertEqual(marked(section("owe").rows(c, person)), "Draft for Ben", "I Owe");
  assertEqual(marked(section("personTasks").rows(c, person)), "Draft for Ben,Chase vendor", "a person's Tasks");
});

test("notes marker: a dashboard draws it right after the title, not as a row or a stop", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const panel = new HubPanel(root, { onRow() {}, onAdd() {}, onRowAction() {} });
    const draw = (tasks) => {
      const cc = ctx(tasks, { expanded: new Set([10]) });
      panel.draw([{ key: "openTasks", label: "Tasks", detail: "", rows: section("openTasks").rows(cc, cc.tree.get(1)),
        empty: "No tasks yet", add: "New Task", more: 0 }]);
    };
    draw(TASKS);
    assertEqual(markedTitles(root, "hub__titled"), "Write runbook,Draft for Ben,Chase vendor");
    const markers = [...root.querySelectorAll(".notes-marker")];
    assertEqual(markers.length, 3, "one per task with notes; none on the subtask line");
    markers.forEach((marker, index) => checkMarker(marker, `dashboard row ${index}`));
    const box = markers[0].parentElement;
    assertTrue(box.classList.contains("hub__titled"), "in the title's box");
    assertTrue(box.querySelector(".hub__title").nextElementSibling === markers[0], "right after the title");
    assertEqual(box.querySelector(".hub__title").textContent, "Write runbook", "the title's text alone");
    assertTrue(markers.every((marker) => !marker.hasAttribute("role") && !marker.hasAttribute("id")), "no option of its own: j k skip it");
    // Notes cleared in the note window: the list refreshes and the marker goes, with no reload.
    draw(TASKS.map((each) => (each.id === 10 ? { ...each, notes: "" } : each)));
    assertEqual(markedTitles(root, "hub__titled"), "Draft for Ben,Chase vendor", "cleared: gone on the redraw");
    draw(TASKS.map((each) => (each.id === 11 ? { ...each, notes: "Now a log" } : each)));
    assertEqual(markedTitles(root, "hub__titled"), "Write runbook,Order kit,Draft for Ben,Chase vendor", "added: shown on the redraw");
  } finally {
    root.remove();
  }
});

test("notes marker: Today's Up Next items carry hasNotes and draw it after the title", () => {
  const items = upNext(ctx(), NOW);
  assertEqual(items.filter((item) => item.hasNotes).map((item) => item.title).join(), "Chase vendor,Write runbook,Draft for Ben");
  assertTrue(items.some((item) => item.title === "Order kit" && !item.hasNotes), "blank notes: none");
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const page = new TodayPage(root, { onOpen() {}, onLeave() {}, today: () => NOW, actions: {},
      storage: { getItem: () => "all", setItem() {} } });
    page.show(ctx());
    // Up Next shows one tab at a time: every tab's rows, drawn by the same upNextRow.
    const rows = items.map((item) => page.upNextRow(item, () => ({})));
    const holder = document.createElement("div");
    holder.append(...rows);
    assertEqual(markedTitles(holder, "today-next__title"), "Chase vendor,Write runbook,Draft for Ben");
    const marker = holder.querySelector(".notes-marker");
    checkMarker(marker, "Up Next");
    const title = marker.parentElement;
    assertTrue(title.classList.contains("today-next__title"), "inside the title");
    assertTrue(marker.nextElementSibling === null || marker.nextElementSibling.classList.contains("today-next__detail"),
      "before the detail");
    assertTrue(root.querySelectorAll(".today-next__row .notes-marker").length >= 1, "the page draws it too");
  } finally {
    root.remove();
  }
});

test("notes marker: History's Done rows carry hasNotes and draw it after the title", () => {
  const c = ctx();
  const rows = historyRows(c, c.tree.get(1));
  assertEqual(rows.filter((row) => row.kind === "task").map((row) => `${row.title}${row.hasNotes ? " *" : ""}`).join(),
    "Tidy up,Ship it *");
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const app = { currentId: 1, historyRequest: { id: 1, tab: "tasks" }, api: { get: async () => ({ body: "" }) },
      guard: (work) => Promise.resolve(work), showTask() {}, open() {} };
    const page = new HistoryPage(root, { app: () => app, onLeave() {} });
    page.enter();
    page.show(ctx());
    assertEqual(markedTitles(root, "history__titled"), "Ship it");
    assertEqual(root.querySelectorAll(".notes-marker").length, 1, "Tidy up has none");
    checkMarker(root.querySelector(".notes-marker"), "History");
    assertEqual(root.querySelector(".history__titled > .history__row-title").textContent, "Ship it", "the title's text alone");
  } finally {
    root.remove();
  }
});

test("notes marker: the Week tray draws it after the title", () => {
  localStorage.removeItem(HUB_STORE);
  localStorage.removeItem(TAB_STORE);
  const root = document.createElement("div");
  document.body.append(root);
  try {
    const side = new TaskSidebar(root, { onTaskDown() {}, onToggle() {}, onOpen() {}, onFile() {}, onIgnore() {}, onFilter() {} });
    const shown = (tasks) => side.draw({ ...ctx(tasks), pending: [], hubs: [], today: TODAY, monday: "2026-11-23" });
    shown(TASKS.map((each) => ({ ...each, delegate_id: null, follow_up: "" })));
    assertEqual(markedTitles(root, "cal-task__title"), "Write runbook,Draft for Ben", "Late Tasks, the tab it opens on");
    assertTrue([...root.querySelectorAll(".cal-task__title")].some((node) => node.firstChild.textContent === "Order kit"
      && !node.querySelector(".notes-marker")), "blank notes: none");
    checkMarker(root.querySelector(".notes-marker"), "the tray");
    shown(TASKS.map((each) => ({ ...each, delegate_id: null, follow_up: "", notes: "" })));
    assertEqual(root.querySelectorAll(".notes-marker").length, 0, "cleared: gone on the redraw");
  } finally {
    root.remove();
  }
});
