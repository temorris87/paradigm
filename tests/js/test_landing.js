// The main window's sidebar links (layout/sidebar-links.js, its keys) and the landing pages they
// open (pages/landing-model.js, landing-page.js): rows, sort, counts, the lit link, h and l.
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { localDay } from "../../static/js/meetings/meeting-days.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { Folders } from "../../static/js/resources/folders-model.js";
import { StatusLogs } from "../../static/js/status/status-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { SIDEBAR_KEYS, sidebarAction } from "../../static/js/layout/sidebar-keys.js";
import { SIDEBAR_LINKS, SidebarLinks, linkDetails, litLink } from "../../static/js/layout/sidebar-links.js";
import { LANDING_PAGES, archiveRows, areaRows, firstLine, inboxRows, linkCounts, projectCounts, projectRows, resourceRows,
  templateRows } from "../../static/js/pages/landing-model.js";
import { landingPage } from "../../static/js/pages/landing-page.js";
import { PAGE_VIEWS, PageViews } from "../../static/js/notes/page-views.js";
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { findCommand } from "../../static/js/palette/palette-model.js";
import { viewHints, viewTable } from "../../static/js/layout/view-keys.js";
import { CALENDAR_KEYS, calendarAction } from "../../static/js/calendar/calendar-keys.js";
import { TIME_KEYS, timeAction } from "../../static/js/timesheet/time-keys.js";
import { ONCALL_KEYS, onCallAction } from "../../static/js/oncall/oncall-keys.js";
import { pageAction, pageKeysFor } from "../../static/js/pages/page-keys.js";
import { SIDEBAR_EVENT, askForSidebar } from "../../static/js/ui/sidebar-ask.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const TODAY = "2026-11-28";
const T = "2026-11-20T09:00:00.000Z";
const NOTES = [
  { id: 1, parent_id: null, title: "Platform", kind: "area", updated_at: T },
  { id: 2, parent_id: null, title: "Northwind rollout", kind: "project", area_id: 1, status: "active", updated_at: T },
  { id: 3, parent_id: null, title: "Acme portal", kind: "project", area_id: 1, status: "active", updated_at: T },
  { id: 4, parent_id: null, title: "Billing", kind: "project", status: "active", updated_at: T },
  { id: 5, parent_id: null, title: "Old site", kind: "project", status: "active", archived_at: "2026-11-02 10:00:00", updated_at: T },
  { id: 6, parent_id: 2, title: "Pilot", kind: "phase", updated_at: T },
  { id: 7, parent_id: null, title: "Ops", kind: "area", archived_at: "2026-10-01 08:00:00", updated_at: T },
  { id: 8, parent_id: null, title: "Style guide", kind: "resource", folder_id: 1, updated_at: T },
  { id: 9, parent_id: null, title: "Glossary", kind: "resource", updated_at: T },
  { id: 10, parent_id: null, title: "Stray idea", created_at: "2026-11-19T09:00:00.000Z", updated_at: "2026-11-25T09:00:00.000Z" },
  { id: 11, parent_id: null, title: "Call notes", created_at: "2026-11-21T09:00:00.000Z", updated_at: "2026-11-26T09:00:00.000Z" },
  { id: 12, parent_id: null, title: "Kick-off", kind: "template", version: 3, updated_at: T },
  { id: 13, parent_id: null, title: "Ada Northwind", kind: "person", updated_at: T },
];
const log = (id, noteId, day, health, text) => ({ id, note_id: noteId, day, health, text, created_at: T });
const task = (id, noteId, title, more = {}) => ({ id, note_id: noteId, parent_id: null, title, done: false, due: "", position: id,
  delegate_id: null, ...more });

function context() {
  return {
    tree: new NoteTree(NOTES),
    statusLogs: new StatusLogs([log(1, 2, "2026-11-25", "on_track", "Pilot on track. Next: training."),
      log(2, 3, "2026-11-26", "blocked", "Waiting on the vendor."), log(3, 1, "2026-11-20", "at_risk", "Two projects late.")], 14),
    tasks: new Tasks([task(1, 2, "Book room", { due: "2026-12-03" }), task(2, 2, "Send deck", { due: "2026-12-01" }),
      task(3, 3, "Chase vendor"), task(4, 2, "Old", { done: true })]),
    plan: new Plan({ phases: [{ id: 6, start: "2026-11-01", end: "2026-12-15" }] }),
    folders: new Folders([{ id: 1, parent_id: null, title: "Design" }]),
    trash: { entries: [{ id: 99 }] },
  };
}

test("landing: Projects lists the active ones most at risk first, with phase, health, next due, open tasks, status, area", () => {
  const ctx = context();
  const rows = projectRows(ctx, { view: "active" }, TODAY);
  assertEqual(rows.map((row) => row.title).join(), "Acme portal,Billing,Northwind rollout", "off track, never logged, on track");
  const northwind = rows[2];
  assertEqual(northwind.phase, "Pilot");
  assertEqual(`${northwind.health.label}|${northwind.health.tone}`, "On track|success");
  assertEqual(northwind.next, "2026-12-01", "the soonest due open task");
  assertEqual(northwind.open, 2, "done tasks don't count");
  assertEqual(northwind.status, "Pilot on track.");
  assertEqual(northwind.logged, "3 d ago");
  assertEqual(northwind.area, "Platform");
  assertEqual(rows[1].health.label, "", "nothing logged: no chip");
  assertEqual(projectRows(ctx, { view: "archived" }, TODAY).map((row) => row.title).join(), "Old site");
  assertEqual(projectRows(ctx, { view: "active", name: "north" }, TODAY).map((row) => row.title).join(), "Northwind rollout");
  const counts = projectCounts(ctx.tree);
  assertEqual(`${counts.active}/${counts.archived}`, "3/1");
});

test("landing: Areas, Resources, Inbox, Archive and Templates", () => {
  const ctx = context();
  const areas = areaRows(ctx, {}, TODAY);
  assertEqual(areas.map((row) => `${row.title}:${row.health.label}:${row.projects}:${row.open}`).join(), "Platform:At risk:2:3",
    "an archived area isn't here; open tasks count its projects'");
  assertEqual(resourceRows(ctx).map((row) => `${row.title}:${row.notes}:${row.folderId ?? "-"}`).join(), "Design:1:1,Glossary:0:-",
    "folders first, then the resources in none");
  assertEqual(resourceRows(ctx)[0].id, "folder:1");
  assertEqual(inboxRows(ctx).map((row) => row.title).join(), "Call notes,Stray idea", "newest first");
  assertEqual(inboxRows(ctx)[0].created, localDay(new Date("2026-11-21T09:00:00.000Z")), "the day it was made, not last edited");
  // A UTC stamp just past midnight is still the evening before west of Greenwich: the local day.
  const late = "2026-11-29T00:12:00.000Z";
  const lateCtx = { ...ctx, tree: new NoteTree([...NOTES, { id: 99, parent_id: null, title: "Late idea", created_at: late, updated_at: late }]) };
  assertEqual(inboxRows(lateCtx).find((row) => row.title === "Late idea").created, localDay(new Date(late)),
    "the local day, not the UTC date's text");
  assertEqual(archiveRows(ctx).map((row) => `${row.title}:${row.kind}:${row.archived}`).join(),
    "Old site:Project:2026-11-02,Ops:Area:2026-10-01");
  assertEqual(templateRows(ctx.tree, {}, new Map([[12, "Kick-off notes"]])).map((row) => `${row.title}:${row.first}`).join(),
    "Kick-off:Kick-off notes");
  assertEqual(firstLine("\n\n# {{title}} notes\n\n- [ ] agenda"), "{{title}} notes");
  assertEqual(firstLine("   \n- [ ] Book the room"), "Book the room");
  assertEqual(firstLine(""), "");
});

test("sidebar: the links in order, their counts, and the lit one", () => {
  const ctx = context();
  assertEqual(SIDEBAR_LINKS.map((link) => link.label).join(), "Today,Week,Inbox,Projects,Areas,Resources,Archive,Trash");
  const counts = linkCounts(ctx);
  assertEqual(Object.values(counts).join(), "2,3,1,2,2", "inbox, active projects, areas, resources, archive");
  const details = linkDetails({ tree: ctx.tree, trash: ctx.trash, overdue: 2, freeMin: 24 * 60 });
  assertEqual(`${details.today.text}|${details.today.tone}`, "2 overdue|late");
  assertEqual(details.week.text, "24 h free");
  assertEqual(details.trash.text, "1");
  assertEqual(linkDetails({ tree: ctx.tree }).today.text, "", "nothing overdue: no chip");
  const lit = (view, noteId = null) => litLink({ view, tree: ctx.tree, noteId });
  assertEqual(lit("home"), "today");
  assertEqual(lit("week"), "week");
  assertEqual(lit("projects"), "projects");
  assertEqual(lit("folder"), "resources", "a folder's page is in Resources");
  assertEqual(lit(null, 2), "projects", "a project's dashboard lights Projects");
  assertEqual(lit(null, 1), "areas");
  assertEqual(lit(null, 7), "archive", "an archived hub lights Archive");
  assertEqual(lit("task", 3), "projects", "a task over its project's dashboard");
  assertEqual(lit(null, 13), null, "a person: People is the top bar's");
  assertEqual(lit("people", 2), null);
  assertEqual(lit("templates", 2), null);
  assertEqual(lit("settings", 2), null);
});

test("sidebar: with the focus on its links, the bar and the ? list are the sidebar's keys", () => {
  assertEqual(viewTable("sidebar").name, "Sidebar");
  const bar = viewHints("sidebar").map(({ cap, words }) => `${cap} ${words}`);
  assertTrue(bar.includes("j k move") && bar.includes("Enter open") && bar.includes("l back to the page"), bar.join());
  assertTrue(!bar.some((hint) => hint.startsWith("[ ]")), "not the Week's keys");
});

test("sidebar: every landing page is a page view with its key table; the commands don't take over the singulars", () => {
  for (const { key, heading } of LANDING_PAGES) {
    assertEqual(PAGE_VIEWS.find((view) => view.key === key)?.label, heading, key);
    assertEqual(viewTable(key).name, heading);
    assertTrue(viewHints(key).some(({ cap, words }) => cap === "h" && words === "sidebar"), `${key}: h sidebar`);
  }
  assertTrue(!viewHints("archive").some(({ cap }) => cap === "a"), "nothing is made in the Archive");
  assertTrue(viewHints("inbox").some(({ cap, words }) => cap === "F" && words === "file all…"), "the Inbox: F File all…");
  assertTrue(!viewHints("projects").some(({ cap }) => cap === "F"), "F is the Inbox's only");
  const named = (typed) => findCommand(NOTE_COMMANDS, typed)?.name;
  assertEqual(named("project"), "project", ":project still files a note");
  assertEqual(named("projects"), "projects");
  assertEqual(named("area"), "area");
  assertEqual(named("areas"), "areas");
  assertEqual(named("resource"), "resource");
  assertEqual(named("resources"), "resources");
  assertEqual(named("inbox"), "inbox");
  assertEqual(named("inboxed"), "inboxed");
  assertEqual(named("arch"), "archive", ":arch still archives");
  assertEqual(named("archived"), "archived");
  assertEqual(named("template"), "template");
  assertEqual(named("templates"), "templates");
  const names = NOTE_COMMANDS.map((command) => command.name);
  assertEqual(names.length, new Set(names).size, "each name once");
});

test("sidebar keys: j k gg G Enter l Esc; h does nothing there", () => {
  const key = (k, more = {}) => sidebarAction({ key: k, ...more });
  assertEqual([key("j"), key("k"), key("G", { shiftKey: true }), key("Enter"), key("l"), key("Escape"), key("h")].join(),
    "next,previous,last,open,back,leave,");
  assertEqual(key("g"), "pending");
  assertEqual(key("g"), "first");
  assertTrue(SIDEBAR_KEYS.every((entry) => entry.help));
});

test("week keys: h and l no longer change the week; [ ] still do; h asks for the sidebar", () => {
  const target = document.createElement("div");
  const event = (k) => ({ key: k, target });
  for (const [name, read] of [["plan", calendarAction], ["time", timeAction], ["oncall", onCallAction]]) {
    assertEqual(read(event("[")), "previousWeek", name);
    assertEqual(read(event("]")), "nextWeek", name);
    assertEqual(read(event("h")), "sidebar", name);
    assertEqual(read(event("l")), null, `${name}: l is nothing`);
  }
  for (const table of [CALENDAR_KEYS, TIME_KEYS, ONCALL_KEYS]) {
    assertTrue(!table.some((entry) => entry.action.endsWith("Week") && (entry.keys.includes("h") || entry.keys.includes("l"))));
  }
  for (const tab of ["plan", "timesheet", "oncall"]) {
    const bar = viewHints("week", tab).map(({ cap, words }) => `${cap} ${words}`);
    assertTrue(bar.includes("[ ] week") && bar.includes("h sidebar"), `${tab}: ${bar}`);
  }
  assertEqual(pageAction({ key: "h" }, "list", "people"), "sidebar", "the list pages too");
});

test("sidebar: drawn links, one tab stop on the lit one; j k move, l goes back where the focus came from", () => {
  const page = document.createElement("button");
  const root = document.createElement("div");
  document.body.append(page, root);
  const calls = [];
  const links = new SidebarLinks(root, { onOpen: (key) => calls.push(`open ${key}`), onBack: (to) => calls.push(to === page ? "back page" : "back ?"),
    onLeave: () => calls.push("leave") });
  const press = (k) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  try {
    links.draw({ lit: "projects", details: { projects: { text: "3", tone: "" } } });
    const buttons = [...root.querySelectorAll("[data-link]")];
    assertEqual(buttons.length, 8);
    assertEqual(buttons.filter((node) => node.tabIndex === 0).map((node) => node.dataset.link).join(), "projects", "one tab stop");
    assertEqual(root.querySelector("[aria-current=page]").dataset.link, "projects");
    assertEqual(root.querySelector("[data-link=projects] .navigator__link-detail").textContent, "3");
    assertEqual(root.querySelectorAll(".navigator__part").length, 3, "pages, groups, the foot");
    page.focus();
    links.focus();
    assertEqual(document.activeElement.dataset.link, "projects", "the lit link takes the focus");
    press("j");
    assertEqual(document.activeElement.dataset.link, "areas");
    press("k");
    press("k");
    assertEqual(document.activeElement.dataset.link, "inbox");
    press("G");
    assertEqual(document.activeElement.dataset.link, "trash");
    press("Enter");
    press("l");
    press("Escape");
    assertEqual(calls.join("|"), "open trash|back page|leave");
    links.draw({ lit: "today" });
    assertEqual(document.activeElement.dataset.link, "trash", "a redraw keeps the focus on its link");
  } finally {
    page.remove();
    root.remove();
  }
});

test("landing page: h on its list asks for the sidebar; a page with no rows says Nothing here yet", () => {
  const section = document.createElement("section");
  document.body.append(section);
  const asked = [];
  const listen = (event) => asked.push(event.type);
  window.addEventListener(SIDEBAR_EVENT, listen);
  try {
    const app = { guard: () => {}, leaveView: () => {}, newInGroup: () => {} };
    const page = landingPage("resources", section, { app: () => app, today: () => new Date(2026, 10, 28) });
    page.show({ tree: new NoteTree([]), folders: new Folders([]) });
    assertEqual(section.querySelector(".list-page__empty")?.textContent, "Nothing here yet");
    assertEqual(section.querySelector(".list-page__add")?.textContent, "+ New resource");
    page.focus();
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "h", bubbles: true, cancelable: true }));
    assertEqual(asked.join(), SIDEBAR_EVENT);
    askForSidebar(null);
    assertEqual(asked.length, 1, "nothing asks with no node");
  } finally {
    window.removeEventListener(SIDEBAR_EVENT, listen);
    section.remove();
  }
});

test("landing: Archived projects sort by name, as its footnote says, not most at risk first", () => {
  const ctx = context();
  const archived = (id, title) => ({ id, parent_id: null, title, kind: "project", status: "active", archived_at: "2026-11-02 10:00:00",
    updated_at: T });
  ctx.tree = new NoteTree([...NOTES, archived(20, "Zephyr"), archived(21, "Apex")]);
  ctx.statusLogs = new StatusLogs([log(9, 20, "2026-11-01", "blocked", "Stopped.")], 14);
  assertEqual(projectRows(ctx, { view: "archived" }, TODAY).map((row) => row.title).join(), "Apex,Old site,Zephyr",
    "an off-track archived project is not first");
});

test("landing: the Meetings-only keys (} { p) are listed and bound on Meetings only", () => {
  const actions = (page) => pageKeysFor(page).map((entry) => entry.action);
  for (const action of ["nextGroup", "previousGroup", "prepOnly"]) {
    assertTrue(actions("meetings").includes(action), `Meetings keeps ${action}`);
    for (const page of ["projects", "areas", "resources", "inbox", "archive", "templates", "people", "trash"]) {
      assertTrue(!actions(page).includes(action), `${page} has no ${action}`);
      assertTrue(!viewTable(page).table.some((entry) => entry.action === action), `${page}'s ? list has no ${action}`);
    }
  }
  const key = (name) => new KeyboardEvent("keydown", { key: name });
  assertEqual(pageAction(key("}"), "list", "meetings"), "nextGroup");
  assertEqual(pageAction(key("p"), "list", "meetings"), "prepOnly");
  assertEqual(pageAction(key("}"), "list", "projects"), null, "} does nothing on Projects");
  assertEqual(pageAction(key("p"), "list", "inbox"), null, "p does nothing on the Inbox");
});

function fakeHistory() {
  return {
    state: null,
    pushState(state) { this.state = state; },
    replaceState(state) { this.state = state; },
    go() { return false; },
  };
}

test("landing: the Projects link and :projects always open Active; Back keeps the segment it had", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const ctx = context();
    const app = { guard: () => {}, leaveView: () => {}, newInGroup: () => {} };
    const projects = landingPage("projects", section, { app: () => app, today: () => TODAY });
    const other = { section: document.createElement("section"), show() {}, focus() {} };
    const views = new PageViews({ main: document.createElement("main"), pages: { projects, home: other }, history: fakeHistory(),
      noteUrl: () => "/" });
    const segment = () => section.querySelector(".list-page__pills [aria-pressed=\"true\"]").textContent;
    views.show("projects", "push");
    projects.show(ctx);
    assertTrue(segment().startsWith("Active"));
    [...section.querySelectorAll(".list-page__pills button")].find((each) => each.textContent.startsWith("Archived")).click();
    assertTrue(segment().startsWith("Archived"));
    views.show("home", "push");
    views.show("projects", "none"); // Back (H) to Projects
    projects.show(ctx);
    assertTrue(segment().startsWith("Archived"), "Back keeps what page history restores");
    views.show("home", "push");
    views.show("projects", "push"); // the sidebar link, :projects, the palette
    projects.show(ctx);
    assertTrue(segment().startsWith("Active"), "opened afresh: Active");
    [...section.querySelectorAll(".list-page__pills button")].find((each) => each.textContent.startsWith("Archived")).click();
    views.show("projects", "push"); // the link again while Archived shows
    projects.show(ctx);
    assertTrue(segment().startsWith("Active"), "the link while on Archived: Active again");
  } finally {
    section.remove();
  }
});

test("landing: :projects and the Projects link both reach the page with a push", () => {
  const shown = [];
  const app = { showView: (key, history) => shown.push(`${key}:${history}`) };
  findCommand(NOTE_COMMANDS, "projects").run(app, {});
  assertEqual(shown.join(), "projects:push");
});
