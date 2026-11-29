// The tabs over every grouped task list (spec 065): All, Late Tasks, Follow Up, Due This Week,
// Later, No Due Date, each with its count badge. The pure counts, filter and wrap; the tab row's
// DOM; a project's Tasks on sample data (the acceptance checks): the badges, a click showing one
// group alone, the tab kept over a reload and per hub, < > wrapping, j k skipping the row and a
// tab gone empty staying chosen.
import { HUB_SECTIONS } from "../../static/js/hubs/hub-sections.js";
import { HubPage } from "../../static/js/hubs/hub-page.js";
import { HUB_KEYS } from "../../static/js/hubs/hub-keys.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { TASK_TABS, filterGroup, groupCounts, stepTab, tabCounts } from "../../static/js/tasks/task-groups.js";
import { badgeTone, tabName, taskTabs } from "../../static/js/tasks/task-tabs.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const FOLDS_KEY = "paradigm.hub.folds";

// ---- pure ----------------------------------------------------------------------------------

test("task tabs: All, then every group, in the lists' order", () => {
  assertEqual(TASK_TABS.map((tab) => tab.label).join(), "All,Late Tasks,Follow Up,Due This Week,Later,No Due Date");
});

test("task tabs: counts: every group (0 when absent), All the sum; Done and questions aren't counted", () => {
  const counts = tabCounts([{ key: "late", count: 2 }, { key: "follow", count: 1 }, { key: "week", count: 1 },
    { key: "done", count: 5 }, { key: "questions", count: 3 }]);
  assertEqual(TASK_TABS.map((tab) => counts[tab.key]).join(), "4,2,1,1,0,0");
  const rows = [{ subheading: "late", count: 2 }, { title: "a" }, { title: "b" }, { subheading: "done", count: 1 }, { title: "c" }];
  assertEqual(groupCounts(rows).all, 2, "from the subheadings; Done left out");
});

test("task tabs: a group's rows alone, without its subheading; All as they are; none: []", () => {
  const rows = [{ subheading: "late", count: 2 }, { title: "L1" }, { title: "L1 sub" }, { title: "L2" },
    { subheading: "week", count: 1 }, { title: "W1" }, { subheading: "done", count: 1 }, { title: "D1" }];
  assertEqual(filterGroup(rows, "all"), rows);
  assertEqual(filterGroup(rows, "late").map((row) => row.title).join(), "L1,L1 sub,L2", "with what sits under a task");
  assertEqual(filterGroup(rows, "week").map((row) => row.title).join(), "W1", "Done isn't shown with a group");
  assertEqual(filterGroup(rows, "later").length, 0);
});

test("task tabs: the next and previous tab wrap round", () => {
  assertEqual(stepTab("all", 1), "late");
  assertEqual(stepTab("late", 1), "follow");
  assertEqual(stepTab("follow", -1), "late");
  assertEqual(stepTab("undated", 1), "all", "No Due Date wraps to All");
  assertEqual(stepTab("all", -1), "undated");
  assertEqual(stepTab("nonsense", 1), "late", "an unknown key reads as All");
});

// ---- the tab row ------------------------------------------------------------------------------

test("task tabs: a tablist of tabs, the chosen one selected, badges toned, an empty tab dimmed with none", () => {
  const chosen = [];
  const row = taskTabs({ chosen: "late", counts: tabCounts([{ key: "late", count: 2 }, { key: "follow", count: 1 }, { key: "week", count: 1 }]),
    label: "Tasks", onChoose: (key) => chosen.push(key) });
  assertEqual(row.getAttribute("role"), "tablist");
  const tabs = [...row.querySelectorAll("[role=tab]")];
  assertEqual(tabs.map((tab) => tab.getAttribute("aria-label")).join("|"),
    "All, 4|Late Tasks, 2|Follow Up, 1|Due This Week, 1|Later, 0|No Due Date, 0");
  assertEqual(tabs.map((tab) => tab.getAttribute("aria-selected")).join(), "false,true,false,false,false,false");
  assertEqual(tabs.map((tab) => tab.querySelector(".badge")?.className ?? "-").join("|"),
    "badge badge--neutral|badge badge--danger|badge badge--info|badge badge--neutral|-|-");
  assertTrue(tabs[4].classList.contains("task-tabs__tab--empty") && !tabs[1].classList.contains("task-tabs__tab--empty"));
  assertTrue(tabs.every((tab) => tab.tabIndex === -1), "the tabs are for the mouse: < > are the keys");
  tabs[4].click();
  assertEqual(chosen.join(), "later", "an empty tab can still be chosen");
  assertEqual(`${badgeTone("late")} ${badgeTone("follow")} ${badgeTone("undated")}`, "danger info neutral");
  assertEqual(tabName(TASK_TABS[1], 2), "Late Tasks, 2");
});

// ---- a project's Tasks (acceptance checks 1-4, 6) ----------------------------------------------

const T = "2026-11-01T12:00:00.000Z";
// Wednesday 25 November 2026.
const TODAY = new Date(2026, 10, 25);
const NOTES = [
  { id: 1, parent_id: null, title: "Northwind", kind: "area", status: "active", updated_at: T },
  { id: 2, parent_id: null, title: "Acme rollout", kind: "project", status: "active", area_id: 1, updated_at: T },
  { id: 6, parent_id: null, title: "Ben Ortiz", kind: "person", updated_at: T },
];
const task = (id, noteId, title, more = {}) => ({ id, note_id: noteId, parent_id: null, title, notes: "", due: "", delegate_id: null,
  follow_up: "", done: false, done_day: "", position: id, estimate_min: null, ...more });
const TASKS = [
  task(10, 2, "Late one", { due: "2026-11-20" }),
  task(11, 2, "Late two", { due: "2026-11-23" }),
  task(12, 2, "Chase it", { delegate_id: 6, follow_up: "2026-11-27" }),
  task(13, 2, "Thursday", { due: "2026-11-26" }),
  task(14, 1, "Area task", { due: "2026-11-20" }),
];

function withPage(run) {
  localStorage.removeItem(FOLDS_KEY);
  const page = document.createElement("main");
  const section = document.createElement("section");
  page.append(section);
  document.body.append(page);
  const make = () => new HubPage({ page, line: document.createElement("div"), section, onOpen() {}, onLeave() {},
    tabActions: { add() {}, row() {} } });
  try {
    run({ section, make });
  } finally {
    page.remove();
    localStorage.removeItem(FOLDS_KEY);
  }
}

const tasksSection = (section) => section.querySelector(".hub__section--tasks");
const tabsOf = (section) => [...tasksSection(section).querySelectorAll("[role=tab]")];
const chosenOf = (section) => tabsOf(section).find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.tab;
const titlesOf = (section) => [...tasksSection(section).querySelectorAll(".hub__title")].map((node) => node.textContent).join();
const subheadingsOf = (section) => tasksSection(section).querySelectorAll(".hub__subheading").length;
const activeTitle = (section) => section.querySelector("[aria-selected=true][role=option] .hub__title")?.textContent ?? "";

test("task tabs: a project's Tasks: badges, All with subheadings; a click shows one group; kept over a reload", () => {
  withPage(({ section, make }) => {
    const ctx = { tree: new NoteTree(NOTES), tasks: new Tasks(TASKS), today: TODAY };
    const hub = make();
    hub.show(ctx, 2);
    assertEqual(tabsOf(section).map((tab) => `${tab.dataset.tab}:${tab.querySelector(".badge")?.textContent ?? "-"}`).join(),
      "all:4,late:2,follow:1,week:1,later:-,undated:-");
    assertTrue(tabsOf(section)[1].querySelector(".badge--danger") && tabsOf(section)[2].querySelector(".badge--info"));
    assertEqual(chosenOf(section), "all");
    assertEqual(subheadingsOf(section), 3, "All: the list as before, subheadings included");
    tabsOf(section)[1].click();
    assertEqual(chosenOf(section), "late");
    assertEqual(titlesOf(section), "Late one,Late two");
    assertEqual(subheadingsOf(section), 0, "no subheading");
    assertEqual(activeTitle(section), "Late one", "the cursor on the first row shown");
    const reloaded = make();
    reloaded.show(ctx, 2);
    assertEqual(chosenOf(section), "late", "kept over a reload");
  });
});

test("task tabs: > and < choose the next and previous tab of the cursor's list, wrapping; j k skip the row", () => {
  withPage(({ section, make }) => {
    const hub = make();
    hub.show({ tree: new NoteTree(NOTES), tasks: new Tasks(TASKS), today: TODAY }, 2);
    const list = section.querySelector(".hub__list");
    const press = (key) => list.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    hub.focus();
    press(">");
    assertEqual(chosenOf(section), "late");
    press(">");
    assertEqual(chosenOf(section), "follow");
    assertEqual(titlesOf(section), "Chase it");
    press("<");
    assertEqual(chosenOf(section), "late");
    press("k");
    assertTrue(section.querySelector("[aria-selected=true][role=option]").matches(".hub__heading"), "k from the first row: the heading");
    press("j");
    assertEqual(activeTitle(section), "Late one", "j from the heading passes over the tabs");
    press("<");
    press("<");
    assertEqual(chosenOf(section), "undated");
    assertEqual(tasksSection(section).querySelector(".hub__empty").textContent, "Nothing here");
    press(">");
    assertEqual(chosenOf(section), "all", "No Due Date wraps to All");
  });
});

test("task tabs: ticking the last late task: Late Tasks stays chosen, Nothing here, no badge", () => {
  withPage(({ section, make }) => {
    const hub = make();
    const ctx = (tasks) => ({ tree: new NoteTree(NOTES), tasks: new Tasks(tasks), today: TODAY });
    hub.show(ctx(TASKS), 2);
    tabsOf(section)[1].click();
    hub.show(ctx(TASKS.map((each) => ([10, 11].includes(each.id) ? { ...each, done: true, done_day: "2026-11-25" } : each))), 2);
    assertEqual(chosenOf(section), "late");
    assertEqual(tasksSection(section).querySelector(".hub__empty").textContent, "Nothing here");
    assertTrue(!tabsOf(section)[1].querySelector(".badge") && tabsOf(section)[1].classList.contains("task-tabs__tab--empty"));
    assertEqual(tabsOf(section)[0].querySelector(".badge").textContent, "2", "All counts the open ones");
  });
});

test("task tabs: an area's Tasks keep a tab of their own, apart from its project's", () => {
  withPage(({ section, make }) => {
    const hub = make();
    const ctx = { tree: new NoteTree(NOTES), tasks: new Tasks(TASKS), today: TODAY };
    hub.show(ctx, 2);
    tabsOf(section)[2].click();
    hub.show(ctx, 1);
    assertEqual(chosenOf(section), "all", "the area: still All");
    assertTrue(HUB_SECTIONS.filter((each) => each.tabs).map((each) => each.key).join() === "phaseTasks,tasks,openTasks");
    hub.show(ctx, 2);
    assertEqual(chosenOf(section), "follow", "the project's kept");
  });
});

test("task tabs: < and > are in the sections' key table, so ? lists them", () => {
  const entry = (key) => HUB_KEYS.find((each) => each.keys.includes(key));
  assertEqual(`${entry("<").action} ${entry(">").action}`, "previousTab nextTab");
  assertTrue(entry("<").help.includes("previous task tab") && entry(">").help.includes("next task tab"));
});

// ---- review fixes: an emptied list, folded sections, two windows, the chosen tab's look --------

test("task tabs: a project's open Tasks emptied with Late Tasks chosen keep the tabs and Nothing here", () => {
  withPage(({ section, make }) => {
    const page = section.parentElement;
    const hub = new HubPage({ page, line: document.createElement("div"), section, onOpen() {}, onLeave() {},
      tabActions: { add() {}, row() {} }, dashboard: true });
    const open = section => section.querySelector(".hub__section--openTasks");
    const ctx = (tasks) => ({ tree: new NoteTree(NOTES), tasks: new Tasks(tasks), today: TODAY });
    hub.show(ctx(TASKS), 2);
    open(section).querySelectorAll("[role=tab]")[1].click();
    const ticked = TASKS.map((each) => (each.note_id === 2 ? { ...each, done: true, done_day: "2026-11-25" } : each));
    hub.show(ctx(ticked), 2);
    const tabs = [...open(section).querySelectorAll("[role=tab]")];
    assertEqual(tabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.tab, "late", "still chosen");
    assertEqual(open(section).querySelector(".hub__empty")?.textContent, "Nothing here");
    open(section).querySelectorAll("[role=tab]")[0].click();
    assertEqual(open(section)?.querySelector("[role=tab]") ?? null, null, "All with no open tasks: no tabs");
  });
});

test("task tabs: < and > on a folded section change nothing", () => {
  withPage(({ section, make }) => {
    localStorage.setItem(FOLDS_KEY, JSON.stringify({ "project:tasks": true }));
    const hub = make();
    hub.show({ tree: new NoteTree(NOTES), tasks: new Tasks(TASKS), today: TODAY }, 2);
    const list = section.querySelector(".hub__list");
    hub.focus();
    const heading = tasksSection(section).querySelector(".hub__heading");
    for (let step = 0; step < 20 && section.querySelector("[aria-selected=true][role=option]") !== heading; step += 1) {
      list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
    }
    assertTrue(section.querySelector("[aria-selected=true][role=option]") === heading, "the cursor on the folded heading");
    list.dispatchEvent(new KeyboardEvent("keydown", { key: ">", bubbles: true, cancelable: true }));
    assertEqual(JSON.parse(localStorage.getItem(FOLDS_KEY))["tab:2:tasks"], undefined, "no tab saved");
  });
});

test("task tabs: a choice in one window survives the other window's next save", () => {
  withPage(({ section, make }) => {
    const ctx = { tree: new NoteTree(NOTES), tasks: new Tasks(TASKS), today: TODAY };
    // Each window's page loads the store at its start, before the other window chooses.
    const first = make();
    const otherSection = document.createElement("section");
    section.parentElement.append(otherSection);
    const second = new HubPage({ page: section.parentElement, line: document.createElement("div"), section: otherSection,
      onOpen() {}, onLeave() {}, tabActions: { add() {}, row() {} } });
    first.show(ctx, 2);
    tabsOf(section)[1].click();
    second.show(ctx, 1);
    tabsOf(otherSection)[2].click();
    const store = JSON.parse(localStorage.getItem(FOLDS_KEY));
    assertEqual(`${store["tab:2:tasks"]} ${store["tab:1:tasks"]}`, "late follow");
  });
});

test("task tabs: the chosen tab inside a focused list is underlined, not drawn as the cursor's row", async () => {
  const sheets = [];
  for (const file of ["tokens.css", "themes/nord-light.css", "hub.css", "today.css", "ui.css"]) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(await (await fetch(`../../static/css/${file}`)).text());
    sheets.push(sheet);
  }
  // A copy: the live list would take in the sheets added below, and the restore would keep them.
  const before = [...document.adoptedStyleSheets];
  const theme = document.documentElement.getAttribute("data-theme");
  document.adoptedStyleSheets = [...before, ...sheets];
  document.documentElement.setAttribute("data-theme", "nord-light");
  try {
    for (const listClass of ["hub__list", "today__grid"]) {
      const list = document.createElement("div");
      list.className = listClass;
      list.tabIndex = 0;
      const cursor = document.createElement("div");
      cursor.setAttribute("role", "option");
      cursor.setAttribute("aria-selected", "true");
      list.append(taskTabs({ chosen: "late", counts: { all: 2, late: 2 } }), cursor);
      document.body.append(list);
      list.focus();
      const tab = getComputedStyle(list.querySelector("[role=tab][aria-selected=true]"));
      assertTrue(getComputedStyle(cursor).backgroundColor !== "rgba(0, 0, 0, 0)", "the cursor row is filled");
      assertEqual(tab.backgroundColor, "rgba(0, 0, 0, 0)", `${listClass}: no cursor fill`);
      assertTrue(tab.boxShadow.includes("-2px"), `${listClass}: underlined, got ${tab.boxShadow}`);
      list.remove();
    }
  } finally {
    document.adoptedStyleSheets = before;
    if (theme === null) document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
  }
});
