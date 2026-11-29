// The landing pages the top bar's icons open (pages/landing-model.js, landing-page.js): rows,
// sort, counts. The icons themselves: test_top_icons.js.
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { localDay } from "../../static/js/meetings/meeting-days.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { Folders } from "../../static/js/resources/folders-model.js";
import { StatusLogs } from "../../static/js/status/status-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { LANDING_PAGES, archiveRows, areaRows, inboxRows, linkCounts, projectCounts, projectRows, resourceRows } from "../../static/js/pages/landing-model.js";
import { landingPage } from "../../static/js/pages/landing-page.js";
import { PAGE_VIEWS, PageViews } from "../../static/js/notes/page-views.js";
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { findCommand } from "../../static/js/palette/palette-model.js";
import { viewHints, viewTable } from "../../static/js/layout/view-keys.js";
import { CALENDAR_KEYS, calendarAction } from "../../static/js/calendar/calendar-keys.js";
import { TIME_KEYS, timeAction } from "../../static/js/timesheet/time-keys.js";
import { ONCALL_KEYS, onCallAction } from "../../static/js/oncall/oncall-keys.js";
import { pageAction, pageKeysFor } from "../../static/js/pages/page-keys.js";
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
});

test("landing: the groups' counts", () => {
  const counts = linkCounts(context());
  assertEqual(Object.values(counts).join(), "2,3,1,2,2", "inbox, active projects, areas, resources, archive");
});

test("landing: every landing page is a page view with its key table; the commands don't take over the singulars", () => {
  for (const { key, heading } of LANDING_PAGES) {
    assertEqual(PAGE_VIEWS.find((view) => view.key === key)?.label, heading, key);
    assertEqual(viewTable(key).name, heading);
    assertTrue(!viewHints(key).some(({ cap }) => cap === "h"), `${key}: no h`);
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

test("week keys: h and l don't change the week; [ ] do; h is nothing (spec 054)", () => {
  const target = document.createElement("div");
  const event = (k) => ({ key: k, target });
  for (const [name, read] of [["plan", calendarAction], ["time", timeAction], ["oncall", onCallAction]]) {
    assertEqual(read(event("[")), "previousWeek", name);
    assertEqual(read(event("]")), "nextWeek", name);
    assertEqual(read(event("h")), null, `${name}: h is nothing`);
    assertEqual(read(event("l")), null, `${name}: l is nothing`);
  }
  for (const table of [CALENDAR_KEYS, TIME_KEYS, ONCALL_KEYS]) {
    assertTrue(!table.some((entry) => entry.action.endsWith("Week") && (entry.keys.includes("h") || entry.keys.includes("l"))));
  }
  for (const tab of ["plan", "timesheet", "oncall"]) {
    const bar = viewHints("week", tab).map(({ cap, words }) => `${cap} ${words}`);
    assertTrue(bar.includes("[ ] week") && !bar.some((hint) => hint.startsWith("h ")), `${tab}: ${bar}`);
  }
  assertEqual(pageAction({ key: "h" }, "list", "people"), null, "the list pages too");
});

test("landing page: h on its list does nothing; a page with no rows says Nothing here yet", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const app = { guard: () => {}, leaveView: () => {}, newInGroup: () => {} };
    const page = landingPage("resources", section, { app: () => app, today: () => new Date(2026, 10, 28) });
    page.show({ tree: new NoteTree([]), folders: new Folders([]) });
    assertEqual(section.querySelector(".list-page__empty")?.textContent, "Nothing here yet");
    assertEqual(section.querySelector(".list-page__add")?.textContent, "+ New resource");
    page.focus();
    const focused = document.activeElement;
    const event = new KeyboardEvent("keydown", { key: "h", bubbles: true, cancelable: true });
    focused.dispatchEvent(event);
    assertTrue(!event.defaultPrevented, "h is not the list's");
    assertEqual(document.activeElement, focused, "the focus stays");
  } finally {
    section.remove();
  }
});

test("landing: Archived projects sort by name, not most at risk first", () => {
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
    for (const page of ["projects", "areas", "resources", "inbox", "archive", "people", "trash"]) {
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
    views.show("projects", "push"); // the top bar's icon, :projects, the palette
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

test("landing pages: no help line under the list, and no / cap in the Projects filter (spec 069)", () => {
  const section = document.createElement("section");
  document.body.append(section);
  try {
    const app = { guard: () => {}, leaveView: () => {}, newInGroup: () => {} };
    for (const key of ["projects", "areas", "resources", "inbox", "archive"]) {
      section.replaceChildren();
      const page = landingPage(key, section, { app: () => app, today: () => TODAY });
      page.show(context());
      assertTrue(section.querySelectorAll(".list-page__row:not(.list-page__head)").length > 0, `${key} has rows`);
      assertEqual(section.querySelector(".list-page__foot"), null, `${key} draws no help line`);
      if (key === "projects") {
        [...section.querySelectorAll(".list-page__pills button")].find((each) => each.textContent.startsWith("Archived")).click();
        assertEqual(section.querySelector(".list-page__foot"), null, "nor with Archived on");
        const box = section.querySelector(".list-page__label--search-inline input");
        assertEqual(box.getAttribute("aria-label"), "Filter by name");
        assertEqual(box.parentElement.querySelector(".key"), null, "no / cap in the filter");
      }
    }
  } finally {
    section.remove();
  }
});
