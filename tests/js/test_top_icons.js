// The main window's top bar icons in the sidebar's place (spec 054, layout/top-icons.js): the
// lit icon per view, the badges, the tooltips, a click's page; the note window's bar with no
// navigator; the pages' breakpoints held to the --page-stack token.
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { TOP_ICONS, drawTopIcons, iconBadges, iconLabel, iconTitle, litIcon, openIcon } from "../../static/js/layout/top-icons.js";
import { NOTE_COMMANDS } from "../../static/js/notes/commands.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const T = "2026-11-20T09:00:00.000Z";
const NOTES = [
  { id: 1, parent_id: null, title: "Platform", kind: "area", updated_at: T },
  { id: 2, parent_id: null, title: "Northwind rollout", kind: "project", area_id: 1, status: "active", updated_at: T },
  { id: 3, parent_id: 2, title: "Pilot", kind: "phase", updated_at: T },
  { id: 4, parent_id: null, title: "Old site", kind: "project", archived_at: "2026-11-02 10:00:00", updated_at: T },
  { id: 5, parent_id: null, title: "Style guide", kind: "resource", updated_at: T },
  { id: 6, parent_id: null, title: "Stray idea", updated_at: T },
  { id: 7, parent_id: null, title: "Call notes", updated_at: T },
  { id: 8, parent_id: null, title: "Ada Example", kind: "person", updated_at: T },
  { id: 9, parent_id: null, title: "Kick-off", kind: "template", updated_at: T },
];
const tree = () => new NoteTree(NOTES);
const icon = (key) => TOP_ICONS.find((each) => each.key === key);

test("top icons: in the bar's order, in three groups: the days, PARA, then the tools (spec 064)", () => {
  const part = (name) => TOP_ICONS.filter((each) => each.part === name).map((each) => each.label).join();
  assertEqual(part("days"), "Today,Week");
  assertEqual(part("para"), "Inbox,Projects,Areas,Resources,Archive");
  assertEqual(part("tools"), "People,Templates,Trash,Settings");
  assertEqual(TOP_ICONS.map((each) => each.part).filter((name, at, all) => name !== all[at - 1]).join(), "days,para,tools",
    "each group in one run");
});

test("top icons: index.html has the three groups in that order, a divider before each", async () => {
  const doc = new DOMParser().parseFromString(await (await fetch("../../static/index.html")).text(), "text/html");
  const groups = [...doc.querySelectorAll(".topbar--main [role=group]")];
  assertEqual(groups.map((node) => node.getAttribute("aria-label")).join("|"),
    "Days|PARA|People, templates, trash and settings");
  const parts = ["days", "para", "tools"];
  groups.forEach((group, at) => {
    assertEqual([...group.querySelectorAll("[data-icon]")].map((node) => node.dataset.icon).join(),
      TOP_ICONS.filter((each) => each.part === parts[at]).map((each) => each.key).join(), parts[at]);
    assertTrue(group.previousElementSibling?.classList.contains("topbar__divider"), `a divider before ${parts[at]}`);
  });
  assertTrue(groups[0].previousElementSibling.previousElementSibling?.classList.contains("topbar__palette"),
    "the magnifying glass first, before a divider");
});

test("top bar: the main window's is pinned, opaque, over the page and under the menus (spec 064)", async () => {
  const css = await (await fetch("../../static/css/topbar.css")).text();
  const rule = css.match(/\.topbar--main \{([^}]*)\}/)?.[1] ?? "";
  assertTrue(/position:\s*sticky/.test(rule) && /top:\s*calc\(-1 \* var\(--sp-4\)\)/.test(rule), "sticky flush at 0: top takes back the scroller's top padding");
  assertTrue(/background:\s*var\(--surface-page\)/.test(rule), "opaque");
  const layer = Number(rule.match(/z-index:\s*(\d+)/)?.[1]);
  assertTrue(layer > 5 && layer < 30, `over the page's layers, under the menus: ${layer}`);
  const base = await (await fetch("../../static/css/base.css")).text();
  assertTrue(/scroll-padding-top:\s*var\(--topbar-main-height\)/.test(base), "rows scrolled into view land below it");
  // The bar sits in that padded band: its controls' scroll boxes move down by its height, so
  // focusing one (the crumb after the note menu closes) never scrolls the page.
  const controls = css.match(/\.topbar--main \* \{([^}]*)\}/)?.[1] ?? "";
  assertTrue(/scroll-margin-top:\s*calc\(-1 \* var\(--topbar-main-height\)\)/.test(controls)
    && /scroll-margin-bottom:\s*var\(--topbar-main-height\)/.test(controls), "focus in the bar does not scroll the page");
});

test("top bar: in Live it is not pinned, its dim line scrolls away with the note (spec 064)", async () => {
  const css = await (await fetch("../../static/css/topbar.css")).text();
  const rule = css.match(/\.app__note\[data-view="live"\] \.topbar--main \{([^}]*)\}/)?.[1] ?? "";
  assertTrue(/position:\s*static/.test(rule), "Live's bar scrolls with the note");
  const band = css.match(/\.app__note\[data-view="live"\] \{([^}]*)\}/)?.[1] ?? "";
  assertTrue(/--topbar-main-height:\s*0px/.test(band), "no pinned band for rows to keep out of");
});

test("top icons: the page shown lights its icon; a dashboard its group's", () => {
  const lit = (view, noteId = null) => litIcon({ view, tree: tree(), noteId });
  assertEqual(lit("home"), "today");
  assertEqual(lit("week"), "week");
  for (const key of ["inbox", "projects", "areas", "resources", "archive", "people", "templates", "trash", "settings"]) {
    assertEqual(lit(key, 2), key, `${key} over a project's dashboard`);
  }
  assertEqual(lit("folder"), "resources", "a folder's page is in Resources");
  assertEqual(lit(null, 2), "projects", "a project's dashboard lights Projects");
  assertEqual(lit(null, 3), "projects", "its phase too");
  assertEqual(lit(null, 1), "areas", "an area lights Areas");
  assertEqual(lit(null, 4), "archive", "an archived hub lights Archive");
  assertEqual(lit(null, 8), "people", "a person lights People");
  assertEqual(lit("task", 2), "projects", "a task over its project's dashboard");
  assertEqual(lit("history", 2), "projects");
  assertEqual(lit("meetings", 2), null, "no icon of its own");
  assertEqual(lit("live", 2), null);
  assertEqual(lit(null, null), null);
  assertEqual(lit(null, 99), null, "a note gone");
  // The Templates area (spec 060) and a plan template's page light Templates, not Areas.
  assertEqual(litIcon({ view: null, tree: tree(), noteId: 1, templatesAreaId: 1 }), "templates", "the Templates area");
  assertEqual(litIcon({ view: "template", tree: tree(), noteId: 1, templatesAreaId: 1 }), "templates", "a plan template");
});

test("top icons: Today's badge is the overdue count, the Inbox's its notes; none at 0", () => {
  assertEqual(JSON.stringify(iconBadges({ tree: tree(), overdue: 4 })),
    JSON.stringify({ today: { count: 4, tone: "danger" }, inbox: { count: 2, tone: "info" } }));
  assertEqual(iconBadges({ tree: tree(), overdue: 3 }).today.count, 3, "one ticked: 3");
  const none = iconBadges({ tree: new NoteTree([]), overdue: 0 });
  assertEqual(Object.keys(none).length, 0, "nothing overdue, nothing in the Inbox: no badges");
});

test("top icons: tooltips name the icon and its key; Today's says its count in words", () => {
  assertEqual(iconTitle(icon("today")), "Today  g t");
  assertEqual(iconTitle(icon("week")), "Week  g w");
  assertEqual(iconTitle(icon("settings")), "Settings  g ,");
  assertEqual(iconTitle(icon("projects")), "Projects", "no key");
  assertEqual(iconTitle(icon("today"), { count: 4, tone: "danger" }), "Today · 4 overdue  g t");
  assertEqual(iconLabel(icon("today"), { count: 4, tone: "danger" }), "Today, 4 overdue");
  assertEqual(iconLabel(icon("inbox"), { count: 2, tone: "info" }), "Inbox, 2 to file");
});

test("top icons: drawn on the bar's buttons, lit and badged, and drawn again as the data changes", () => {
  const bar = document.createElement("header");
  bar.innerHTML = TOP_ICONS.map((each) => `<button type="button" data-icon="${each.key}"></button>`).join("");
  drawTopIcons(bar, { lit: "projects", badges: iconBadges({ tree: tree(), overdue: 4 }) });
  assertEqual([...bar.querySelectorAll("[aria-current=page]")].map((node) => node.dataset.icon).join(), "projects");
  const badge = (key) => bar.querySelector(`[data-icon=${key}] .topbar__badge`);
  assertEqual(badge("today").textContent, "4");
  assertTrue(badge("today").classList.contains("badge--danger"));
  assertEqual(badge("inbox").textContent, "2");
  assertEqual(badge("week"), null);
  assertEqual(bar.querySelector("[data-icon=today]").title, "Today · 4 overdue  g t");
  drawTopIcons(bar, { lit: "today", badges: iconBadges({ tree: tree(), overdue: 3 }) });
  assertEqual(badge("today").textContent, "3", "ticked one: 3");
  assertEqual(bar.querySelectorAll(".topbar__badge").length, 2, "one badge each, not another");
  assertEqual([...bar.querySelectorAll("[aria-current=page]")].map((node) => node.dataset.icon).join(), "today");
  drawTopIcons(bar, { lit: null, badges: iconBadges({ tree: new NoteTree([]), overdue: 0 }) });
  assertEqual(bar.querySelectorAll(".topbar__badge, [aria-current]").length, 0, "none at 0, none lit");
  assertEqual(bar.querySelector("[data-icon=today]").getAttribute("aria-label"), "Today");
});

test("top icons: a click opens the icon's page", () => {
  const calls = [];
  const notes = { showView: (key, how) => calls.push(`${key}:${how}`), calendarCommand: () => calls.push("week") };
  for (const each of TOP_ICONS) openIcon(notes, each.key);
  assertEqual(calls.join(), "home:push,week,inbox:push,projects:push,areas:push,resources:push,archive:push,people:push,"
    + "templates:push,trash:push,settings:push");
});

test("top icons: index.html has a button per icon, the magnifying glass, and no sidebar or ☰", async () => {
  const doc = new DOMParser().parseFromString(await (await fetch("../../static/index.html")).text(), "text/html");
  assertEqual([...doc.querySelectorAll(".topbar--main [data-icon]")].map((node) => node.dataset.icon).join(),
    TOP_ICONS.map((each) => each.key).join());
  assertTrue(doc.querySelector(".topbar--main .topbar__palette svg") !== null, "the palette is a magnifying glass");
  assertEqual(doc.querySelector(".topbar__brand")?.textContent, "Paradigm");
  for (const gone of [".app__sidebar", ".topbar__nav", ".navigator__backdrop", ".navigator__links"]) {
    assertEqual(doc.querySelector(gone), null, gone);
  }
  assertTrue(doc.querySelector(".live-context") !== null, "Live keeps its context column");
});

test("note window: no navigator; its bar is the breadcrumb, the save state, the magnifying glass, Archive (spec 070), Dashboard ↗", async () => {
  const doc = new DOMParser().parseFromString(await (await fetch("../../static/note.html")).text(), "text/html");
  for (const gone of [".app__sidebar", ".topbar__nav", ".tree", ".navigator__pins", ".navigator__save", ".navigator__backdrop"]) {
    assertEqual(doc.querySelector(gone), null, gone);
  }
  const bar = doc.querySelector(".topbar");
  assertEqual([...bar.children].map((node) => node.className.split(" ").at(-1)).join(),
    "crumbs,topbar__save,topbar__goto,topbar__archive,topbar__dashboard");
  assertTrue(bar.querySelector(".topbar__archive").hidden, "Archive hides until the note is one it archives");
  assertTrue(bar.querySelector(".topbar__goto svg") !== null, "Go to is a magnifying glass");
  assertTrue(!NOTE_COMMANDS.some((command) => command.name === "nav"), ":nav is gone");
});

test("page widths: every page breakpoint is --page-stack (1100 px), and no page caps itself at 60rem", async () => {
  const tokens = await (await fetch("../../static/css/tokens.css")).text();
  assertTrue(/--page-max:\s*90rem/.test(tokens) && /--page-stack:\s*1100px/.test(tokens), "the tokens");
  for (const file of ["dashboard", "person-cards", "today", "week", "task-page", "plan-template", "dash-head"]) {
    const css = await (await fetch(`../../static/css/${file}.css`)).text();
    const widths = [...css.matchAll(/@media \(max-width: ([\d.]+)px\)/g)].map((match) => match[1]);
    assertTrue(widths.length > 0, `${file}: has a breakpoint`);
    for (const width of widths) assertEqual(width, "1099.98", file);
  }
  for (const file of ["base", "folder-page", "settings", "landing", "today", "task-page", "plan-template"]) {
    const css = await (await fetch(`../../static/css/${file}.css`)).text();
    assertTrue(!css.includes("max-width: 60rem"), `${file}: no 60rem cap`);
  }
});
