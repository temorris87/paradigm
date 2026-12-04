import { HUB_KEYS, hubAction, keysFor } from "../../static/js/hubs/hub-keys.js";
import { archivedProjectsIn, areaOf, projectsIn } from "../../static/js/hubs/hub-areas.js";
import { HubPage } from "../../static/js/hubs/hub-page.js";
import { DASHBOARD_LAYOUT, HUB_SECTIONS, dashboardFor, dayOf, sectionsFor } from "../../static/js/hubs/hub-sections.js";
import { fieldsFor } from "../../static/js/hubs/fields.js";
import { chosenTab, loadTabChoices, rememberTab } from "../../static/js/hubs/hub-folds.js";
import { showHubLine } from "../../static/js/hubs/hub-line.js";
import { dueText, isOverdue, statusText } from "../../static/js/hubs/project-facts.js";
import { NOTE_COMMANDS, runNoteCommand } from "../../static/js/notes/commands.js";
import { isHub } from "../../static/js/notes/hub-groups.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { Files } from "../../static/js/files/files-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-21T12:00:00.000Z";
const NOTES = [
  { id: 1, parent_id: null, title: "Operations", kind: "area", updated_at: T },
  { id: 2, parent_id: null, title: "Acme", kind: "project", area_id: 1, status: "active", due: "", updated_at: "2026-11-01T12:00:00.000Z" },
  { id: 3, parent_id: 2, title: "Kickoff", updated_at: "2026-11-02T12:00:00.000Z" },
  { id: 4, parent_id: 3, title: "Minutes", updated_at: "2026-11-20T12:00:00.000Z" },
  { id: 5, parent_id: 2, title: "Budget", updated_at: T },
  { id: 6, parent_id: null, title: "Northwind", kind: "project", area_id: 1, status: "on_hold", due: "2026-11-01", updated_at: T },
  { id: 7, parent_id: null, title: "Manuals", kind: "resource", updated_at: T },
  { id: 8, parent_id: null, title: "Loose", updated_at: T },
  { id: 9, parent_id: null, title: "Solo", kind: "project", area_id: 7, status: "active", due: "", updated_at: T },
];
const tree = () => new NoteTree(NOTES);
const section = (key) => HUB_SECTIONS.find((each) => each.key === key);
const TODAY = new Date(2026, 10, 22);

test("hubs: only top-level notes with a kind are hubs", () => {
  const t = tree();
  assertEqual([1, 2, 3, 7, 8].map((id) => isHub(t, id)).join(), "true,true,false,false,false", "a resource is a plain note");
});

test("hubs: a project's area, an area's projects; a non-area target counts as none", () => {
  const t = tree();
  assertEqual(areaOf(t, 2).title, "Operations");
  assertEqual(areaOf(t, 9), null, "area_id points at a resource");
  assertEqual(areaOf(t, 1), null, "an area has no area");
  assertEqual(projectsIn(t, 1).map((n) => n.title).join(), "Acme,Northwind");
  // A trashed area is not in the tree: its projects show no area.
  assertEqual(areaOf(new NoteTree(NOTES.filter((n) => n.id !== 1)), 2), null);
});

test("hub sections: each kind's sections, top to bottom", () => {
  const keys = (kind) => sectionsFor({ kind }).map((each) => each.key).join();
  assertEqual(keys("project"), "tasks,questions,decisions,meetings,files,notes,people", "no Plan (spec 086)");
  assertEqual(keys("phase") + keys("milestone"), "", "no phase or milestone pages");
  assertEqual(keys("area"), "projects,tasks,questions,decisions,meetings,files,notes,people");
  assertEqual(keys("resource"), "tasks,files", "a resource: as a plain note");
  assertEqual(keys("meeting"), "agreed,tasks,files");
  assertEqual(keys("person"), "waiting,owe,raise,active,archived,backlinks");
  assertEqual(keys(null), "tasks,files", "a plain note: its tasks and files");
  assertEqual(sectionsFor({ kind: "decision" }).length, 0);
});

test("fields: each page labels its text boxes", () => {
  assertEqual(fieldsFor({ kind: "project" }).main.label, "Outcome");
  assertEqual(fieldsFor({ kind: "area" }).main.label, "Purpose");
  assertEqual(fieldsFor({ kind: "meeting" }).agenda.label, "Agenda");
  assertEqual(fieldsFor({ kind: "meeting" }).main.label, "Notes");
  assertEqual(fieldsFor({ kind: "decision" }).main.label, "Why");
  assertEqual(fieldsFor({ kind: "question" }).main.label, "Answer");
  assertEqual(fieldsFor({ kind: null }).main.label, "Notes");
  assertTrue(fieldsFor({ kind: null }, true).main.hint.includes("right-click"), "a note in a hub hints at the menu");
  assertEqual(fieldsFor({ kind: null }, false).main.hint, "");
});

test("hub sections: Notes lists the whole subtree in tree order with depths", () => {
  const t = tree();
  const rows = section("notes").rows({ tree: t }, t.get(2));
  assertEqual(rows.map((r) => `${r.title}:${r.depth}`).join(), "Budget:0,Kickoff:0,Minutes:1");
  assertEqual(rows[0].date, "21 Nov", "the day it changed, in the date column");
  assertEqual(rows[0].detail, "");
  assertEqual(section("notes").empty(t.get(1)), "No notes.");
  assertEqual(dayOf(""), "");
  assertEqual(dayOf("nonsense"), "");
});

test("hub sections: an area's projects say on hold and overdue, muted when on hold", () => {
  const t = tree();
  const rows = section("projects").rows({ tree: t, today: TODAY }, t.get(1));
  assertEqual(rows.map((r) => `${r.title}${r.muted ? "~" : ""}`).join(), "Acme,Northwind~");
  assertEqual(rows[1].detail, "on hold · overdue since Sun 1 Nov");
  assertEqual(section("projects").detail(rows), "1 live");
});

test("project facts: status and due texts", () => {
  assertEqual(statusText({ status: "on_hold" }), "on hold");
  assertEqual(statusText({ status: "active" }), "");
  assertEqual(dueText({ due: "2026-12-15" }, TODAY), "due Tue 15 Dec");
  assertTrue(isOverdue({ due: "2026-11-21" }, TODAY));
  assertTrue(!isOverdue({ due: "2026-11-22" }, TODAY), "due today is not overdue");
  assertEqual(dueText({ due: "" }, TODAY), "");
});

test("hub keys: one table, Tab bound on every dashboard (spec 091), modifiers left to the browser", () => {
  for (const page of [null, "project", "person"]) {
    const all = keysFor(page).flatMap((entry) => entry.keys);
    assertEqual(new Set(all).size, all.length, `no key bound twice on ${page}`);
  }
  assertTrue(keysFor("project").flatMap((entry) => entry.keys).includes("Tab"));
  assertTrue(HUB_KEYS.filter((entry) => entry.keys.includes("Tab")).every((entry) => entry.page === undefined));
  assertEqual(hubAction({ key: "Tab" }), "nextColumn", "the panel leaves it to the browser off a dashboard");
  assertEqual(hubAction({ key: "Tab", shiftKey: true }, "area"), "previousColumn");
  assertEqual(hubAction({ key: "Tab", ctrlKey: true }, "project"), null, "Ctrl+Tab is the browser's");
  assertEqual(hubAction({ key: "Tab" }, "person"), "nextColumn");
  assertEqual(hubAction({ key: "Tab", shiftKey: true }, "person"), "previousColumn");
  assertEqual(hubAction({ key: "a" }, "person"), "add", "a person's a: the section's add, on Tasks and To Raise (spec 088)");
  assertEqual(hubAction({ key: "z" }, "person"), "snooze", "z on a person's task snoozes it");
  assertEqual(hubAction({ key: "z" }), "expand", "z elsewhere: a task opens in place (spec 093)");
  assertEqual(hubAction({ key: "a" }), "add");
  assertEqual(hubAction({ key: "r" }, "person"), "raised");
  assertEqual(hubAction({ key: "n" }, "person"), "oneOnOne");
  assertEqual(hubAction({ key: "n" }, "project"), "newTask", "n on a project: a new task");
  assertEqual(hubAction({ key: "o" }, "person"), "openRow");
  assertEqual(hubAction({ key: "j" }), "next");
  for (const page of [null, "project", "person"]) {
    assertEqual(hubAction({ key: "h" }, page), "previousLane", `h on ${page}: the column on the left`);
    assertEqual(hubAction({ key: "l" }, page), "nextLane", `l on ${page}`);
    for (const key of ["t", "S", "c", "[", "]"]) assertEqual(hubAction({ key, shiftKey: key === "S" }, page), null, `${key} on ${page}: nothing (spec 086)`);
  }
  assertEqual(hubAction({ key: "}" }), "nextSection");
  assertEqual(hubAction({ key: "j", ctrlKey: true }), null);
  assertEqual(hubAction({ key: "x" }), "remove");
  assertEqual(hubAction({ key: "r" }), "second");
  assertEqual(hubAction({ key: "q" }), null);
});

test("note commands: :inarea and :hub, typed in full", () => {
  const calls = [];
  const app = { inAreaCommand: (arg) => calls.push(`inarea ${arg}`), hubCommand: () => calls.push("hub") };
  runNoteCommand(app, { name: "inarea", arg: "Operations" });
  runNoteCommand(app, { name: "hub" });
  assertEqual(calls.join(), "inarea Operations,hub");
  assertEqual(NOTE_COMMANDS.find((c) => c.name === "inarea").min, 6);
  assertEqual(NOTE_COMMANDS.find((c) => c.name === "hub").min, 3);
});

// ---- the page (DOM) ---------------------------------------------------------------------

const STORE = ["paradigm.hub.folds"];

function withPage(body, { tabActions, hideSections = ["files"] } = {}) {
  STORE.forEach((key) => localStorage.removeItem(key));
  const page = document.createElement("main");
  const line = document.createElement("div");
  const main = document.createElement("div");
  const editor = document.createElement("textarea");
  editor.className = "app__editor";
  const section = document.createElement("section");
  page.append(line, main, editor, section);
  document.body.append(page);
  const opened = [];
  let left = 0;
  const hub = new HubPage({ page, line, section, labels: { main }, onOpen: (id, at) => opened.push(at ? `${id}@${at.line}` : id),
    onLeave: () => { left += 1; }, hideSections, ...(tabActions ? { tabActions } : {}) });
  try {
    body({ page, line, main, section, editor, hub, opened, left: () => left });
  } finally {
    page.remove();
    STORE.forEach((key) => localStorage.removeItem(key));
  }
}

const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const rowTitles = (section) => [...section.querySelectorAll(".hub__title")].map((n) => n.textContent).join(",");
const headings = (section) => [...section.querySelectorAll(".hub__heading")].map((n) => n.querySelector(".hub__label").textContent).join(",");
const empties = (section) => [...section.querySelectorAll(".hub__empty-label")].map((n) => n.textContent).join(",");
const active = (section) => {
  const node = section.querySelector("[role=option][aria-selected=true]");
  return node?.querySelector(".hub__title, .hub__label, .hub__empty-label")?.textContent ?? node?.textContent;
};
const rows = (line) => [...line.querySelectorAll(".hub-line__row")].map((row) => row.textContent);

const hubTask = (id, noteId, title) => ({ id, note_id: noteId, parent_id: null, title, notes: "", due: "", delegate_id: null,
  follow_up: "", done: false, done_day: "", position: id, snoozed_until: "", estimate_min: null });

test("hub page: the first task is selected first, even when the tasks arrive after the first draw", () => withPage(({ section, hub }) => {
  hub.show({ tree: tree(), today: TODAY }, 9);
  hub.show({ tree: tree(), today: TODAY, tasks: new Tasks([hubTask(1, 9, "Solo one")]) }, 9);
  assertEqual(active(section), "Solo one", "the tasks came in later");
  hub.show({ tree: tree(), today: TODAY, tasks: new Tasks([hubTask(2, 2, "Acme first"), hubTask(3, 2, "Acme second")]) }, 2);
  assertEqual(active(section), "Acme first", "another hub starts on its own first task");
  section.querySelector("#hub-list").focus();
  press("j");
  hub.show({ tree: tree(), today: TODAY, tasks: new Tasks([hubTask(2, 2, "Acme first"), hubTask(3, 2, "Acme second")]) }, 2);
  assertEqual(active(section), "Acme second", "once moved, a redraw keeps the row");
}));

test("hub page: shows only on a hub, a person or a meeting; labels the text box", () => withPage(({ page, line, main, section, hub }) => {
  hub.show({ tree: tree() }, 8);
  assertTrue(!section.hidden && line.hidden, "an Inbox note has no card, only its Tasks");
  assertEqual(headings(section), "", "an empty section has no heading of its own");
  assertEqual(empties(section), "Tasks", "it is on the Nothing yet line");
  assertEqual(page.dataset.page, "note");
  assertEqual(main.textContent, "Notes");
  hub.show({ tree: tree() }, 3);
  assertTrue(!section.hidden && line.hidden, "a nested note: its Tasks, no card");
  assertTrue(main.textContent.startsWith("Notes"), "a note in a hub hints at the menu");
  hub.show({ tree: tree(), today: TODAY }, 2);
  assertTrue(!section.hidden && !line.hidden);
  assertEqual(page.dataset.page, "project");
  assertEqual(main.querySelector(".field-label__name").textContent, "Outcome");
  assertEqual(headings(section), "Notes");
  assertEqual(empties(section), "Tasks,Questions,Decisions,Meetings,People", "the empty ones, in their order, on one line");
  assertEqual(rows(line)[0], "Project▾·Active▾·Set Due Date·Area: Operations✎·Set Time Code");
  assertEqual(rows(line)[1], "People:no one yet+ Add Person");
  hub.show({ tree: tree() }, 1);
  assertEqual(rows(line)[0], "Area▾·1 live project·1 on hold·0 people·Set Time Code");
  hub.show({ tree: tree() }, 7);
  assertTrue(line.hidden, "a resource has no card: it is a plain note");
  hub.show({ tree: tree(), today: TODAY }, 6);
  assertEqual(rows(line)[0], "Project▾·On Hold▾·overdue since Sun 1 Nov·Area: Operations✎·Set Time Code");
  assertTrue(line.querySelector(".hub-line__when--late") !== null);
  hub.show({ tree: tree() }, 9);
  assertEqual(rows(line)[0], "Project▾·Active▾·Set Due Date·no areaSet Area·Set Time Code");
}));

test("hub page: the area on the card opens it", () => withPage(({ line, hub, opened }) => {
  hub.show({ tree: tree() }, 2);
  line.querySelector(".hub-line__link").click();
  assertEqual(opened.join(), "1");
}));

test("hub page: j k gg G move over headings and rows, Enter opens, Escape leaves", () => withPage(({ section, hub, opened, left }) => {
  hub.show({ tree: tree() }, 2);
  hub.focus();
  assertEqual(rowTitles(section), "Budget,Kickoff,Minutes");
  assertEqual(active(section), "Notes");
  press("j");
  assertEqual(active(section), "Budget");
  press("j");
  press("j");
  press("j");
  assertEqual(active(section), "Tasks", "j goes on to the empty sections' line");
  press("k");
  assertEqual(active(section), "Minutes");
  press("{");
  assertEqual(active(section), "Notes", "{ goes to the section's own heading first");
  press("G");
  assertEqual(active(section), "People");
  press("g");
  assertEqual(active(section), "People", "g waits for its second key");
  press("g");
  assertEqual(active(section), "Notes");
  press("j");
  press("Enter");
  assertEqual(opened.join(), "5");
  press("Escape");
  assertEqual(left(), 1);
}));

test("hub page: a heading has no twisty and Enter, z or a click on it change nothing (spec 093)", () => withPage(({ section, hub, opened }) => {
  hub.show({ tree: tree() }, 2);
  hub.focus();
  const heading = section.querySelector(".hub__heading");
  assertEqual(heading.querySelector(".hub__twisty"), null, "no ▾/▸");
  assertTrue(!heading.hasAttribute("aria-expanded"), "no aria-expanded");
  press("Enter");
  press("z");
  heading.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assertEqual(headings(section), "Notes");
  assertTrue(rowTitles(section).length > 0, "its rows still drawn");
  assertEqual(section.querySelectorAll(".hub__section--folded").length, 0);
  assertEqual(active(section), "Notes", "the heading stays active");
  assertEqual(opened.join(), "", "nothing opened");
  assertEqual(localStorage.getItem("paradigm.hub.folds"), null, "nothing remembered");
}));

test("hub page: a fold the browser remembered is dropped; tab choices are kept (spec 093)", () => withPage(({ section, hub }) => {
  localStorage.setItem("paradigm.hub.folds", JSON.stringify({ "project:notes": true, "project:tasks": true, "tab:2:tasks": "later" }));
  assertEqual(JSON.stringify(loadTabChoices()), JSON.stringify({ "tab:2:tasks": "later" }), "only the tab choices load");
  assertEqual(chosenTab(loadTabChoices(), 2, { key: "tasks" }), "later");
  hub.show({ tree: tree() }, 2);
  assertEqual(headings(section), "Notes", "Notes drawn open");
  assertTrue(rowTitles(section).length > 0, "with its rows");
  rememberTab("tab:2:questions", "open");
  assertEqual(JSON.stringify(JSON.parse(localStorage.getItem("paradigm.hub.folds"))),
    JSON.stringify({ "tab:2:tasks": "later", "tab:2:questions": "open" }), "the old folds pruned at the next write");
}));

test("hub folds: a store that is not an object loads as no choices", () => {
  try {
    localStorage.setItem("paradigm.hub.folds", "[1,2]");
    assertEqual(JSON.stringify(loadTabChoices()), "{}");
    localStorage.setItem("paradigm.hub.folds", "not json");
    assertEqual(JSON.stringify(loadTabChoices()), "{}");
  } finally {
    localStorage.removeItem("paradigm.hub.folds");
  }
});

test("hub page: a Files section draws every folder and file, folders first, no Show All (spec 077)", () => withPage(({ section, hub }) => {
  const folders = [1, 2, 3].map((id) => ({ id, note_id: 1, path: `/od/F${id}`, name: `F${id}` }));
  const names = Array.from({ length: 10 }, (_, i) => `f${String(i).padStart(2, "0")}.xlsx`);
  const files = new Files({ folders, files: names.map((name, i) => ({ id: i + 1, folder_id: 1, rel_path: name, name, missing: false })),
    links: names.map((_, i) => ({ file_id: i + 1, note_id: 1 })) });
  hub.show({ tree: tree(), files }, 1);
  const filesSection = section.querySelector(".hub__section--files");
  const shownRows = [...filesSection.querySelectorAll(".hub__row .hub__title")].map((n) => n.textContent);
  assertEqual(shownRows.length, 13, "3 folders and 10 files");
  assertTrue(shownRows.slice(0, 3).every((t) => t.startsWith("📁")), "the folders first");
  assertEqual(filesSection.querySelector(".hub__count").textContent, "10");
  assertEqual(section.querySelectorAll(".hub__more").length, 0);
  assertTrue(!section.textContent.includes("Show All"), "no Show All anywhere");
}, { hideSections: [] }));

test("hub page: a long section draws all its rows, inside its rows box; heading and footer outside it (spec 077)", () => withPage(({ section, hub }) => {
  const many = [...NOTES, ...Array.from({ length: 7 }, (_, i) => ({ id: 100 + i, parent_id: 2, title: `Q${i}` }))];
  const records = { get: (id) => ({ id, kind: "question", day: `2026-11-0${(id % 9) + 1}`, people: [], answered: "", source_id: null }), all: () => [] };
  const t = new NoteTree(many.map((n) => (n.id >= 100 ? { ...n, kind: "question" } : n)));
  hub.show({ tree: t, records }, 2);
  const questions = section.querySelector(".hub__section--questions");
  assertEqual(questions.querySelectorAll(".hub__row").length, 7);
  assertEqual(questions.querySelectorAll(":scope > .hub__rows > .hub__row").length, 7, "the rows in the one box that scrolls");
  assertTrue(questions.querySelector(":scope > .hub__heading") !== null, "the heading stays outside the rows box");
  assertEqual(questions.querySelector(".hub__count").textContent, "7 open");
  assertEqual(section.querySelectorAll(".hub__more").length, 0, "no Show All");
}));

test("hub page: a redraw of the same hub keeps the active row; a click on a row opens it", () => withPage(({ section, hub, opened }) => {
  hub.show({ tree: tree() }, 2);
  hub.focus();
  press("j");
  press("j");
  hub.show({ tree: tree() }, 2);
  assertEqual(active(section), "Kickoff");
  [...section.querySelectorAll(".hub__row")].find((row) => row.textContent.startsWith("Minutes")).click();
  assertEqual(opened.join(), "4");
}));

// ---- archived hubs -----------------------------------------------------------------------

const A = "2026-11-15T12:00:00.000Z";
const WITH_ARCHIVED = [
  ...NOTES,
  { id: 10, parent_id: null, title: "Zeta", kind: "project", area_id: 1, archived_at: A, status: "active", due: "", updated_at: T },
];

test("hubs: an area's archived projects are apart from its active ones", () => {
  const t = new NoteTree(WITH_ARCHIVED);
  assertEqual(projectsIn(t, 1).map((n) => n.title).join(), "Acme,Northwind");
  assertEqual(archivedProjectsIn(t, 1).map((n) => n.title).join(), "Zeta");
  const archivedArea = new NoteTree(NOTES.map((n) => (n.id === 1 ? { ...n, archived_at: A } : n)));
  assertEqual(areaOf(archivedArea, 2).title, "Operations", "an archived area is still the project's area");
});

test("hub sections: archived projects come last, muted", () => {
  const t = new NoteTree(WITH_ARCHIVED);
  const projectRows = section("projects").rows({ tree: t, today: TODAY }, t.get(1));
  assertEqual(projectRows.map((r) => `${r.title}${r.muted ? "~" : ""}`).join(), "Acme,Northwind~,Zeta~");
  assertEqual(projectRows[2].detail, "archived");
  assertEqual(projectRows[2].date, "15 Nov");
});

test("hub page: an archived hub says so; an archived area is muted on its projects", () => withPage(({ line, hub }) => {
  const t = new NoteTree(WITH_ARCHIVED);
  hub.show({ tree: t }, 10);
  assertTrue(rows(line)[0].startsWith("Archived·Project▾"));
  const archivedArea = new NoteTree(NOTES.map((n) => (n.id === 1 ? { ...n, archived_at: A } : n)));
  hub.show({ tree: archivedArea }, 2);
  assertTrue(rows(line)[0].endsWith("Area: Operations(archived)✎·Set Time Code"));
  assertTrue(line.querySelector(".hub-line__link--archived") !== null);
}));

test("hub card: its buttons call the controls with the hub", () => {
  const line = document.createElement("div");
  const calls = [];
  const controls = new Proxy({}, { get: (_, name) => (...args) => calls.push([name, ...args.filter((arg) => arg?.id).map((arg) => arg.id)]) });
  const ctx = { tree: tree(), people: { get: () => ({ hubs: [] }) }, meetings: { get: () => ({}) }, records: { all: () => [] } };
  showHubLine(line, ctx, tree().get(2), () => {}, controls);
  line.querySelector(".hub-line__kind").click();
  line.querySelector(".hub-line__state").click();
  line.querySelector("[aria-label='Change the area']").click();
  [...line.querySelectorAll(".hub-line__set")].find((b) => b.textContent === "Set Due Date").click();
  [...line.querySelectorAll(".hub-line__set")].find((b) => b.textContent === "+ Add Person").click();
  assertEqual(calls.map((call) => call.join(":")).join(), "file:2,status:2,area:2,due:2,addPerson:2");
});

test("hub sections: add buttons; link rows can be changed", () => {
  const withAdd = HUB_SECTIONS.filter((each) => each.add).map((each) => each.key).join();
  assertEqual(withAdd, "projects,questions,openQuestions,tasks,owe,personTasks,raise,waiting,personNotes,together,files,textTemplates,decisions,notes,meetings,areaMeetings,upcomingMeetings,openTasks,projectQuestions,nextMeetings,latestDecisions,projectPeople,people,active");
  const projectRows = section("projects").rows({ tree: tree(), today: TODAY }, tree().get(1));
  assertEqual(projectRows.map((row) => row.actions.map((action) => action.key).join("+")).join(), "remove,remove");
});

test("hub page: a adds in the section, x and r work only on rows offering them", () => {
  const calls = [];
  const tabActions = { add: (key, hub) => calls.push(`add ${key} ${hub.id}`), row: (key, sectionKey, hub, row) => calls.push(`${key} ${sectionKey} ${row.id}`) };
  withPage(({ section, hub }) => {
    hub.show({ tree: tree(), today: TODAY }, 1);
    hub.focus();
    press("a");
    assertEqual(calls.join("|"), "add projects 1", "a on the Projects heading");
    press("j");
    press("x");
    press("r");
    assertEqual(calls.join("|"), "add projects 1|remove projects 2", "a project row has no second button");
    press("G");
    press("x");
    assertEqual(calls.length, 2, "an empty section's item has no Remove");
    press("a");
    assertEqual(calls.pop(), "add people 1", "a on an empty section's item adds there");
    [...section.querySelectorAll(".hub__empty-item")].find((n) => n.textContent.startsWith("Notes")).querySelector("[data-action=add]").click();
    assertEqual(calls.pop(), "add notes 1");
    section.querySelector("[data-action=remove]").click();
    assertEqual(calls.pop(), "remove projects 2");
  }, { tabActions });
});

// ---- the main window's dashboard: two lanes ---------------------------------------------

test("dashboard: every lane's section is in the table; a project's and an area's lanes", () => {
  const keys = new Set(HUB_SECTIONS.map((each) => each.key));
  for (const [kind, lanes] of Object.entries(DASHBOARD_LAYOUT)) {
    for (const entry of [...(lanes.wide ?? []), ...(lanes.cards ?? []), ...lanes.act, ...lanes.know]) {
      for (const key of typeof entry === "object" ? entry.tabs : [entry]) assertTrue(keys.has(key), `${kind}: ${key}`);
    }
  }
  // A tabbed card shows as "card[tab,tab]" (spec 078).
  const keyOf = (each) => (each.card ? `${each.key}[${each.tabs.map((tab) => tab.key).join()}]` : each.key);
  const lanes = (kind) => ["wide", "act", "know"].map((lane) => dashboardFor({ kind })[lane].map(keyOf).join()).join(" | ");
  assertEqual(lanes("project"), " | openTasks | projectCard[nextMeetings,projectQuestions,latestDecisions,projectPeople,notes,files]",
    "now and next: no Phases strip (spec 086), the rest in one card and on History");
  assertEqual(dashboardFor({ kind: "project" }).emptyLine, "none", "every card its own empty line: no Nothing yet line");
  assertEqual(dashboardFor({ kind: "area" }).emptyLine, "none");
  assertEqual(lanes("area"), "projects | tasks | areaCard[areaMeetings,questions,decisions,people,notes,files]",
    "an area's Projects come first, across both lanes, a plain card (no Portfolio, no Status tab: spec 086)");
  assertEqual(lanes("person"), " | personTasks | raise,personCard[personBacklinks,personNotes,together]",
    "a person (spec 088): Tasks, then To Raise over one tabbed card");
  assertEqual(dashboardFor({ kind: "person" }).cards.length, 0, "no row of cards any more");
  assertEqual(dashboardFor({ kind: "person" }).stops, "sections", "Tab stops at each card");
  assertEqual(dashboardFor({ kind: "project" }).stops, "lanes");
  assertEqual(dashboardFor({ kind: "meeting" }), null, "the note window's single list for the rest");
  assertEqual(DASHBOARD_LAYOUT.phase, undefined, "no phase dashboard");
});

test("dashboard: an area's Projects as a table: open tasks and questions only (spec 086)", () => {
  const tasks = new Tasks([hubTask(1, 2, "Draft"), hubTask(2, 2, "Send")]);
  const rows = section("projects").rows({ tree: tree(), today: TODAY, tasks }, tree().get(1));
  assertEqual(rows.map((row) => `${row.title}:${row.cells.join("|")}${row.muted ? "~" : ""}`).join(" / "), "Acme:2 / Northwind:~");
  assertEqual(section("projects").columns.join(), "Open", "no Health, Latest Status, Updated or Next Milestone");
  assertEqual(section("projects").columns.length, rows[0].cells.length);
  assertTrue(rows.every((row) => row.cellClasses === undefined && !row.late), "no health colours, nothing slipping");
});

test("dashboard: two lanes; arrows cross between them; split sections act as their base", () => {
  const calls = [];
  const tabActions = { add: (key, hub) => calls.push(`add ${key} ${hub.id}`), row: (key, sectionKey, hub, row) => calls.push(`${key} ${sectionKey} ${row.id}`),
    command: (action, hub, tab) => calls.push(`${action} ${hub.id}${tab ? ` ${tab}` : ""}`) };
  STORE.forEach((key) => localStorage.removeItem(key));
  const page = document.createElement("main");
  const section = document.createElement("section");
  page.append(section);
  document.body.append(page);
  try {
    const hub = new HubPage({ page, line: document.createElement("div"), section, onOpen: () => {}, onLeave: () => {},
      dashboard: true, tabActions });
    // dashboard.css's two lanes at 1400 px and wider (the test page loads no CSS). A sheet, as a
    // tab choice draws the lanes again.
    page.append(Object.assign(document.createElement("style"), {
      textContent: ".hub__list { display: grid; grid-template-columns: 300px 200px; align-items: start } .hub__lane--wide { grid-column: 1 / -1 }" }));
    hub.show({ tree: tree(), today: TODAY, tasks: new Tasks([hubTask(1, 2, "Draft the plan")]) }, 2);
    const lanes = [...section.querySelectorAll(".hub__lane:not(.hub__lane--wide)")];
    assertEqual(lanes.length, 2);
    assertEqual(headings(lanes[0]), "Tasks", "Tasks alone on the left");
    const card = lanes[1].querySelector(".hub__section--projectCard");
    assertTrue(card && lanes[1].children.length === 1, "one tabbed card on the right");
    const tabs = () => [...card.ownerDocument.querySelectorAll(".hub__section--projectCard [role=tab]")];
    assertEqual(tabs().map((tab) => tab.getAttribute("aria-label")).join("|"),
      "Meetings · 0|Questions · 0|Decisions · 0|People · 0|Notes · 3|Files · 0");
    assertEqual(tabs().find((tab) => tab.getAttribute("aria-selected") === "true").dataset.tab, "latestDecisions",
      "no open question: Decisions");
    assertTrue(!section.querySelector(".hub__empties"), "no Nothing yet line");
    assertEqual(section.querySelector(".hub__section--projectCard .hub__empty").textContent, "No decisions yet.");
    hub.focus();
    assertEqual(active(section), "Draft the plan");
    press("e");
    assertEqual(calls.pop(), "edit tasks 2", "e on a task still edits the task, not the Outcome");
    press("ArrowRight");
    assertTrue(lanes[1].contains(section.querySelector("[role=option][aria-selected=true]")), "the card's heading, in the lane beside");
    press("a");
    assertEqual(calls.pop(), "add decisions 2", "a: the chosen tab's add");
    press(">");
    press(">");
    assertEqual(active(section), "Budget", "> > Notes: the cursor on its first row");
    press("a");
    assertEqual(calls.pop(), "add notes 2");
    press(">");
    press(">");
    assertEqual(section.querySelector(".hub__section--projectCard [aria-selected=true][role=tab]").dataset.tab, "nextMeetings",
      "past Files, Meetings again");
    press("<");
    press("a");
    assertEqual(calls.pop(), "add files 2", "< Files");
    press("ArrowLeft");
    // A tab choice drew the lanes again.
    assertTrue(section.querySelector(".hub__lane--act").contains(section.querySelector("[role=option][aria-selected=true]")), "back in the left lane");
    press("g");
    press("g");
    assertEqual(section.querySelector("[aria-selected=true] .hub__label")?.textContent, "Tasks", "Tasks first: no Phases strip");
    press("j");
    press("j");
    assertEqual(section.querySelector("[role=option][aria-selected=true]").textContent, "Open and upcoming only · 0 doneHistory ↗");
    press("Enter");
    assertEqual(calls.pop(), "projectHistory 2 tasks", "History ↗ opens on the Done tasks tab");
    press("n");
    assertEqual(calls.pop(), "newTask 2");
    press("G");
    press("e");
    assertEqual(calls.pop(), "editOutcome 2", "e where there is no row to edit edits the Outcome (a line in the head)");
  } finally {
    page.remove();
    STORE.forEach((key) => localStorage.removeItem(key));
  }
});

