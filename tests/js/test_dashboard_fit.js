// Dashboards fit the window (spec 077): in a frame the size of the main window's page on a
// 1080p screen at 125% (1536 × 730), with the app's own CSS, a dashboard never scrolls the
// page: the head keeps its height, the lanes take the rest, the main list card the height its
// lane leaves, and a card's rows scroll under its heading. j past the visible rows scrolls the
// card, never the page. Under 1100 px the lanes stack, the page scrolls and each card is capped.
import { HubPage } from "../../static/js/hubs/hub-page.js";
import { HubPanel } from "../../static/js/hubs/hub-panel.js";
import { dashboardFor } from "../../static/js/hubs/hub-sections.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { Records } from "../../static/js/records/records-model.js";
import { StatusLogs } from "../../static/js/status/status-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { TodayPage } from "../../static/js/today/today-page.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const FIT = { width: 1536, height: 730 };

/** A frame holding the main window's page (index.html without its scripts), with its CSS. */
async function mainFrame({ width, height }) {
  const source = await (await fetch(new URL("../../static/index.html", import.meta.url))).text();
  const parsed = new DOMParser().parseFromString(source, "text/html");
  parsed.querySelectorAll("script").forEach((node) => node.remove());
  for (const link of parsed.querySelectorAll("link[rel=stylesheet]")) {
    link.setAttribute("href", new URL(`../../static${link.getAttribute("href")}`, import.meta.url).href);
  }
  const frame = document.createElement("iframe");
  Object.assign(frame.style, { width: `${width}px`, height: `${height}px`, border: "0", position: "fixed", left: "0", top: "0",
    visibility: "hidden" });
  document.body.append(frame);
  const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  frame.srcdoc = `<!DOCTYPE html>${parsed.documentElement.outerHTML}`;
  await loaded;
  const doc = frame.contentDocument;
  await Promise.all([...doc.querySelectorAll("link[rel=stylesheet]")].map((link) => (link.sheet ? null
    : new Promise((resolve) => { link.addEventListener("load", resolve, { once: true }); link.addEventListener("error", resolve, { once: true }); }))));
  const main = doc.querySelector(".app__note");
  return { frame, doc, main, remove: () => frame.remove() };
}

/** A dashboard's head: a title and a line of facts, about as tall as a project's. */
function showHead(doc) {
  const head = doc.querySelector(".dash-head");
  head.hidden = false;
  const title = doc.createElement("h1");
  title.textContent = "Acme rollout";
  const facts = doc.createElement("p");
  facts.textContent = "On track · due 4 Dec · 3 of 5 phases";
  head.append(title, facts);
}

const taskRows = (n) => Array.from({ length: n }, (_, i) => ({ id: 2, title: `Task ${i + 1}`, depth: 0, detail: "", task: i + 1 }));
const plainRows = (n, name) => Array.from({ length: n }, (_, i) => ({ id: 100 + i, title: `${name} ${i + 1}`, depth: 0, detail: "" }));
const section = (key, label, rows, more = {}) => ({ key, label, detail: String(rows.length), folded: false, rows, empty: "Nothing yet",
  add: null, menu: null, ...more });

function projectLayout(tasks) {
  return {
    act: [section("openTasks", "Tasks", taskRows(tasks), { main: true, tabs: { chosen: "all", counts: { all: tasks } },
      footer: { text: "Open and upcoming only · 4 done", tab: "tasks" } }), section("projectQuestions", "Open Questions", plainRows(2, "Question"))],
    know: [section("outcome", "Outcome", plainRows(1, "Outcome")), section("nextMeetings", "Meetings", plainRows(2, "Meeting")),
      section("latestDecisions", "Decisions", plainRows(3, "Decision")), section("projectPeople", "People", plainRows(4, "Person"))],
    emptyLine: "foot",
    page: "project",
  };
}

/** The project's dashboard drawn in the frame: its head, then the panel. */
function drawProject(doc, main, tasks) {
  main.dataset.page = "project";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const panel = new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} });
  panel.draw(projectLayout(tasks));
  return panel;
}

const overflows = (node) => node.scrollHeight > node.clientHeight + 1;

async function inFrame(size, body) {
  const frame = await mainFrame(size);
  try {
    await body(frame);
  } finally {
    frame.remove();
  }
}

test("dashboard fit: the layout table marks each lane's main list card", () => {
  assertEqual(dashboardFor({ kind: "project" }).main, "openTasks");
  assertEqual(dashboardFor({ kind: "area" }).main, "tasks");
  assertEqual(dashboardFor({ kind: "phase" }).main, "phaseTasks");
  assertEqual(dashboardFor({ kind: "person" }).main, "personTasks");
  assertEqual(dashboardFor({ kind: "area" }, { templatesAreaId: 1 }).main, "tasks", "another area: an area's");
  assertEqual(dashboardFor({ id: 1, kind: "area" }, { templatesAreaId: 1 }).main, null, "the Templates area: its cards share the height");
});

test("dashboard fit: the main card carries its class; rows sit in one box under the heading and tabs, over the footer", () => {
  const host = document.createElement("section");
  document.body.append(host);
  try {
    new HubPanel(host, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw(projectLayout(4));
    const tasks = host.querySelector(".hub__section--openTasks");
    assertTrue(tasks.classList.contains("hub__section--main"), "Tasks is the main card");
    assertTrue(!host.querySelector(".hub__section--projectQuestions").classList.contains("hub__section--main"));
    assertEqual([...tasks.children].map((node) => node.className.split(" ")[0]).join(), "hub__heading,task-tabs,hub__rows,hub__footer");
    assertEqual(tasks.querySelectorAll(".hub__rows > .hub__row").length, 4);
  } finally {
    host.remove();
  }
});

test("dashboard fit: 30 tasks at 1536×730 don't scroll the page; the Tasks card scrolls, its heading and tabs in view", () => inFrame(FIT, ({ doc, main }) => {
  drawProject(doc, main, 30);
  assertTrue(!overflows(main), `the main scroller: ${main.scrollHeight} in ${main.clientHeight}`);
  assertTrue(!overflows(doc.scrollingElement), "the document");
  const tasks = doc.querySelector(".hub__section--openTasks");
  const rows = tasks.querySelector(".hub__rows");
  assertTrue(overflows(rows), "the Tasks rows scroll inside the card");
  const bottom = main.getBoundingClientRect().bottom;
  for (const part of [".hub__heading", ".task-tabs", ".hub__footer"]) {
    const box = tasks.querySelector(part).getBoundingClientRect();
    assertTrue(box.top >= 0 && box.bottom <= bottom + 1, `${part} in view`);
  }
  assertTrue(tasks.getBoundingClientRect().height > doc.querySelector(".hub__section--projectQuestions").getBoundingClientRect().height,
    "the main card takes the free height");
}));

test("dashboard fit: j down the Tasks card past its visible rows scrolls the card, never the page", () => inFrame(FIT, ({ doc, main }) => {
  const panel = drawProject(doc, main, 30);
  panel.focus();
  const list = doc.querySelector(".hub__list");
  for (let i = 0; i < 28; i += 1) list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
  const rows = doc.querySelector(".hub__section--openTasks .hub__rows");
  assertTrue(rows.scrollTop > 0, "the card scrolled");
  assertEqual(main.scrollTop, 0, "the page did not");
  const cursor = doc.getElementById(list.getAttribute("aria-activedescendant")).getBoundingClientRect();
  const box = rows.getBoundingClientRect();
  assertTrue(cursor.top >= box.top - 1 && cursor.bottom <= box.bottom + 1, "the cursor's row is in view");
}));

test("dashboard fit: a redraw keeps the Tasks card's scroll and the cursor in view (keys pressed while the data arrived)", () => inFrame(FIT, ({ doc, main }) => {
  const panel = drawProject(doc, main, 30);
  panel.focus();
  const list = doc.querySelector(".hub__list");
  for (let i = 0; i < 28; i += 1) list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
  panel.draw(projectLayout(30));
  const rows = doc.querySelector(".hub__section--openTasks .hub__rows");
  assertTrue(rows.scrollTop > 0, "the new rows box kept the scroll");
  assertEqual(main.scrollTop, 0, "the page did not scroll");
  const cursor = doc.getElementById(list.getAttribute("aria-activedescendant")).getBoundingClientRect();
  const box = rows.getBoundingClientRect();
  assertTrue(cursor.top >= box.top - 1 && cursor.bottom <= box.bottom + 1, "the cursor's row is in view");
}));

test("dashboard fit: a Phases band keeps its natural height; with 15 open questions, Tasks and Questions both keep rows", () => inFrame(FIT, ({ doc, main }) => {
  main.dataset.page = "project";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const layout = projectLayout(30);
  layout.wide = [section("phases", "Phases", plainRows(4, "Phase"))];
  layout.act[1] = section("projectQuestions", "Open Questions", plainRows(15, "Question"));
  new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw(layout);
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  const phases = doc.querySelector(".hub__section--phases .hub__rows");
  assertTrue(!overflows(phases), `the Phases row is part of the head, never clipped: ${phases.clientHeight} of ${phases.scrollHeight}`);
  const tasks = doc.querySelector(".hub__section--openTasks .hub__rows");
  // A short lane: each card keeps its floor, about two rows (dashboard.css), and the lane fits.
  assertTrue(tasks.clientHeight >= 48, `Tasks shows rows: ${tasks.clientHeight}`);
  const questions = doc.querySelector(".hub__section--projectQuestions .hub__rows");
  assertTrue(questions.clientHeight >= 48, `Open Questions shows rows: ${questions.clientHeight}`);
  assertTrue(!overflows(doc.querySelector(".hub__lane--act")), "the lane itself doesn't scroll");
}));

test("dashboard fit: a project with 2 tasks shows no scrollbars at all", () => inFrame(FIT, ({ doc, main }) => {
  drawProject(doc, main, 2);
  assertTrue(!overflows(main), "the page");
  const scrolling = [...doc.querySelectorAll(".hub__rows, .hub__lane")].filter(overflows);
  assertEqual(scrolling.length, 0, "no card or lane overflows");
}));

test("dashboard fit: at 1000 px the lanes stack, the page scrolls and each card is capped", () => inFrame({ width: 1000, height: FIT.height }, ({ doc, main }) => {
  drawProject(doc, main, 30);
  assertTrue(overflows(main), "the page scrolls");
  const [act, know] = [".hub__lane--act", ".hub__lane--know"].map((lane) => doc.querySelector(lane).getBoundingClientRect());
  assertTrue(know.top >= act.bottom - 1, "stacked");
  const tasks = doc.querySelector(".hub__section--openTasks");
  assertTrue(tasks.getBoundingClientRect().height <= 20 * 16 + 1, `capped: ${tasks.getBoundingClientRect().height}`);
  assertTrue(overflows(tasks.querySelector(".hub__rows")), "its rows scroll inside");
}));

test("dashboard fit: an area with a long text, 20 projects and full lanes doesn't scroll the page", () => inFrame(FIT, ({ doc, main }) => {
  main.dataset.page = "area";
  showHead(doc);
  const text = doc.querySelector(".dash-text");
  text.hidden = false;
  doc.querySelector(".dash-text__body").innerHTML = Array.from({ length: 30 }, (_, i) => `<p>Purpose line ${i + 1}</p>`).join("");
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const projects = plainRows(20, "Project").map((row) => ({ ...row, cells: ["On track", "Fine", "2 d", "Beta", "3 · 1?"] }));
  new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw({
    wide: [section("projects", "Projects", projects, { columns: ["Health", "Latest Status", "Updated", "Next Milestone", "Open"] })],
    act: [section("portfolio", "Portfolio", plainRows(20, "Bar")), section("tasks", "Tasks", taskRows(30), { main: true }),
      section("openQuestions", "Open Questions", plainRows(9, "Question"))],
    know: ["digest", "meetings", "decisions", "answeredQuestions", "notes", "files", "people"].map((key) => section(key, key, plainRows(12, key))),
    emptyLine: "lane",
    page: "area",
  });
  const parts = [...main.children].filter((node) => node.getBoundingClientRect().height).map((node) => `${node.className.split(" ")[0]} ${Math.round(node.getBoundingClientRect().height)}`).join("; ");
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}: ${parts}`);
  assertTrue(overflows(doc.querySelector(".dash-text__body")), "the text scrolls inside its band");
  const table = doc.querySelector(".hub__section--projects");
  assertTrue(overflows(table.querySelector(".hub__rows")), "the Projects table's rows scroll");
  assertTrue(table.querySelector(":scope > .hub__columns") !== null, "under its column names, which stay put");
  // The bands over the lanes give way first: the lanes keep at least 12rem.
  for (const lane of doc.querySelectorAll(".hub__lane--act, .hub__lane--know")) {
    assertTrue(lane.getBoundingClientRect().height >= 12 * 16 - 1, `a lane keeps its rows' room: ${lane.getBoundingClientRect().height}`);
  }
  // An unfolded Portfolio over the main Tasks card still shows rows, and Tasks shows several.
  const portfolio = doc.querySelector(".hub__section--portfolio .hub__rows");
  assertTrue(portfolio.clientHeight >= 20, `Portfolio shows rows: ${portfolio.clientHeight}`);
  const tasks = doc.querySelector(".hub__section--tasks .hub__rows");
  assertTrue(tasks.clientHeight >= 100, `Tasks shows several rows: ${tasks.clientHeight}`);
  // Every other card in the lane keeps about two rows: none is squeezed to its heading.
  assertTrue(portfolio.clientHeight >= 60, `Portfolio keeps its floor: ${portfolio.clientHeight}`);
  const questions = doc.querySelector(".hub__section--openQuestions .hub__rows");
  assertTrue(questions.clientHeight >= 60, `Open Questions keeps its floor: ${questions.clientHeight}`);
}));

test("dashboard fit: when an area's Act lane can't hold every card's floor, it scrolls inside and j reveals each question, never the page", () => inFrame(FIT, ({ doc, main }) => {
  main.dataset.page = "area";
  showHead(doc);
  const text = doc.querySelector(".dash-text");
  text.hidden = false;
  doc.querySelector(".dash-text__body").innerHTML = Array.from({ length: 30 }, (_, i) => `<p>Purpose line ${i + 1}</p>`).join("");
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const projects = plainRows(12, "Project").map((row) => ({ ...row, cells: ["On track", "Fine", "2 d", "Beta", "3 · 1?"] }));
  const panel = new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} });
  panel.draw({
    wide: [section("projects", "Projects", projects, { columns: ["Health", "Latest Status", "Updated", "Next Milestone", "Open"] })],
    act: [section("portfolio", "Portfolio", plainRows(12, "Bar")), section("tasks", "Tasks", taskRows(30), { main: true, tabs: { chosen: "all", counts: { all: 30 } } }),
      section("openQuestions", "Open Questions", plainRows(8, "Question"))],
    know: [section("digest", "Weekly Digest", plainRows(12, "Line"))],
    emptyLine: "lane",
    page: "area",
  });
  panel.focus();
  const list = doc.querySelector(".hub__list");
  const lane = doc.querySelector(".hub__lane--act");
  for (let i = 0; i < 60; i += 1) {
    list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
    const cursor = doc.getElementById(list.getAttribute("aria-activedescendant"));
    if (!cursor?.closest(".hub__section--openQuestions .hub__rows")) continue;
    const at = cursor.getBoundingClientRect();
    for (const box of [cursor.closest(".hub__rows"), lane]) {
      const frame = box.getBoundingClientRect();
      assertTrue(at.top >= frame.top - 1 && at.bottom <= frame.bottom + 1, `${cursor.textContent} in view in ${box.className}`);
    }
  }
  assertEqual(main.scrollTop, 0, "the page did not scroll");
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
}));

test("dashboard fit: a person's Tasks take the left two-thirds; To Raise keeps its height, the tabbed card the rest", () => inFrame(FIT, ({ doc, main }) => {
  main.dataset.page = "person";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const card = { card: { key: "personCard", chosen: "personBacklinks", tabs: [{ key: "personBacklinks", label: "Backlinks", icon: "backlinks", count: 40 },
    { key: "personNotes", label: "Notes", icon: "notes", count: null }, { key: "together", label: "Together", icon: "people", count: null }] } };
  new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw({
    act: [section("personTasks", "Tasks", taskRows(30), { main: true })],
    know: [section("raise", "To Raise", plainRows(2, "Topic")), section("personBacklinks", "Backlinks", plainRows(40, "Note"), { main: true, ...card })],
    emptyLine: "none",
    stops: "sections",
    page: "person",
  });
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  const act = doc.querySelector(".hub__lane--act").getBoundingClientRect();
  const know = doc.querySelector(".hub__lane--know").getBoundingClientRect();
  assertTrue(Math.abs(act.width - 2 * know.width) < 40, `two-thirds and one-third: ${act.width} / ${know.width}`);
  const tasks = doc.querySelector(".hub__section--personTasks");
  assertTrue(act.bottom - tasks.getBoundingClientRect().bottom <= 2, "Tasks runs to the lane's foot");
  assertTrue(overflows(tasks.querySelector(".hub__rows")), "Tasks scrolls inside");
  const raise = doc.querySelector(".hub__section--raise");
  assertTrue(!overflows(raise.querySelector(".hub__rows")), "To Raise's two rows: its own height");
  const tabbed = doc.querySelector(".hub__section--personCard");
  assertTrue(tabbed.getBoundingClientRect().top >= raise.getBoundingClientRect().bottom, "the tabbed card under To Raise");
  assertTrue(know.bottom - tabbed.getBoundingClientRect().bottom <= 2, "the tabbed card takes the rest of the column");
  assertTrue(overflows(tabbed.querySelector(".hub__rows")), "Backlinks scrolls inside");
}));

test("dashboard fit: Today at 1536×730 doesn't scroll; Up Next, the day, Projects and the Inbox scroll inside", () => inFrame(FIT, async ({ doc, main }) => {
  const now = new Date(2026, 10, 23, 10, 0);
  const T = "2026-11-01T12:00:00.000Z";
  const projects = Array.from({ length: 25 }, (_, i) => ({ id: 1 + i, parent_id: null, title: `Project ${i + 1}`, kind: "project",
    status: "active", updated_at: T }));
  const inbox = Array.from({ length: 25 }, (_, i) => ({ id: 100 + i, parent_id: null, title: `Loose note ${i + 1}`, updated_at: T }));
  const tasks = Array.from({ length: 40 }, (_, i) => ({ id: 200 + i, note_id: 1 + (i % 25), parent_id: null, title: `Late task ${i + 1}`,
    notes: "", due: "2026-11-20", delegate_id: null, follow_up: "", done: false, done_day: "", position: i, snoozed_until: "" }));
  const sessions = Array.from({ length: 16 }, (_, i) => ({ id: 1 + i, task_id: 200 + i, day: "2026-11-23",
    start: `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
    end: `${String(8 + Math.floor((i + 1) / 2)).padStart(2, "0")}:${(i + 1) % 2 ? "30" : "00"}` }));
  main.dataset.view = "home";
  const home = doc.querySelector(".home");
  home.hidden = false;
  const page = new TodayPage(home, { onOpen() {}, onLeave() {}, today: () => now, actions: {}, storage: { getItem: () => null, setItem() {} } });
  page.show({ tree: new NoteTree([...projects, ...inbox]), tasks: new Tasks(tasks), sessions, meetings: new Meetings([]),
    records: new Records([]), statusLogs: new StatusLogs([]),
    timeSettings: { settings: { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" }, upcoming: [] },
    importStatus: { days: { "2026-11-23": { imported: true } } } });
  // The Import panel may cover the day; it isn't what this checks.
  const panel = home.querySelector(".today-daycell > .import-panel");
  if (panel) panel.hidden = true;
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  assertTrue(overflows(home.querySelector(".today-next__rows")), "Up Next scrolls under its heading and tabs");
  assertTrue(overflows(home.querySelector(".today-projects__rows")), "Projects scrolls inside its card");
  assertTrue(overflows(home.querySelector(".today-inbox__rows")), "the Inbox scrolls inside its card");
  const heading = home.querySelector(".today-next__heading").getBoundingClientRect();
  assertTrue(heading.top >= 0, "Up Next's heading in view");
}));

/** An area with a 30-line Purpose, its Projects table over full lanes. */
function drawArea(doc, main, projectCount) {
  main.dataset.page = "area";
  showHead(doc);
  const text = doc.querySelector(".dash-text");
  text.hidden = false;
  doc.querySelector(".dash-text__body").innerHTML = Array.from({ length: 30 }, (_, i) => `<p>Purpose line ${i + 1}</p>`).join("");
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const projects = plainRows(projectCount, "Project").map((row) => ({ ...row, cells: ["On track", "Fine", "2 d", "Beta", "3 · 1?"] }));
  new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw({
    wide: [section("projects", "Projects", projects, { columns: ["Health", "Latest Status", "Updated", "Next Milestone", "Open"] })],
    act: [section("portfolio", "Portfolio", plainRows(12, "Bar")), section("tasks", "Tasks", taskRows(30), { main: true, tabs: { chosen: "all", counts: { all: 30 } } }),
      section("openQuestions", "Open Questions", plainRows(8, "Question"))],
    know: [section("digest", "Weekly Digest", plainRows(12, "Line"))],
    emptyLine: "lane",
    page: "area",
  });
}

for (const size of [FIT, { width: 1257, height: 730 }, { width: 1400, height: 813 }]) {
  for (const count of [12, 20]) {
    test(`dashboard fit: an area's Projects table keeps rows in view at ${size.width}×${size.height} (${count} projects), the text giving way first`, () => inFrame(size, ({ doc, main }) => {
      drawArea(doc, main, count);
      const parts = [".dash-text", ".hub", ".hub__section--projects", ".hub__lane--act"].map((sel) => `${sel} ${Math.round(doc.querySelector(sel).getBoundingClientRect().height)}`).join("; ");
      assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}: ${parts}`);
      const table = doc.querySelector(".hub__section--projects");
      const rows = table.querySelector(".hub__rows");
      assertTrue(rows.clientHeight >= 48, `the Projects table shows about two rows: ${rows.clientHeight} of ${rows.scrollHeight}: ${parts}`);
      assertTrue(overflows(rows), "the rest scroll inside the table");
      const lanes = doc.querySelector(".hub__lane--act").getBoundingClientRect();
      assertTrue(table.getBoundingClientRect().bottom <= lanes.top + 1, `the table isn't drawn over the lanes: ${parts}`);
      assertTrue(lanes.height >= 12 * 16 - 1, `the lanes keep their room: ${parts}`);
    }));
  }
}

test("dashboard fit: under a Phases row a short Know lane keeps each card's rows, never one drawn over the next", () => inFrame({ width: 1257, height: 730 }, ({ doc, main }) => {
  main.dataset.page = "project";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const layout = projectLayout(20);
  layout.wide = [section("phases", "Phases", plainRows(3, "Phase"))];
  layout.act[1] = section("projectQuestions", "Open Questions", plainRows(6, "Question"));
  layout.know = [section("outcome", "Outcome", plainRows(1, "Outcome")),
    section("nextMeetings", "Meetings", plainRows(1, "Meeting"), { footer: { text: "0 earlier", tab: "meetings" } }),
    section("latestDecisions", "Decisions", plainRows(1, "Decision"), { footer: { text: "Latest 3 shown", tab: "decisions" } }),
    section("projectPeople", "People", plainRows(3, "Person"))];
  new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw(layout);
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  const cards = [...doc.querySelectorAll(".hub__lane--know > .hub__section")];
  for (const card of cards) {
    const rows = card.querySelector(".hub__rows");
    assertTrue(rows.clientHeight >= Math.min(rows.scrollHeight, 48) - 1, `${card.className}: rows ${rows.clientHeight} of ${rows.scrollHeight}`);
  }
  for (let i = 1; i < cards.length; i += 1) {
    const last = cards[i - 1].lastElementChild.getBoundingClientRect();
    assertTrue(last.bottom <= cards[i].getBoundingClientRect().top + 1, `${cards[i - 1].className} ends above the next card`);
  }
}));

test("dashboard fit: k back up to the Tasks card's first row scrolls its rows to the top, so leaving the card leaves them unscrolled", () => inFrame(FIT, ({ doc, main }) => {
  // The rows open with a group's subheading, which sits over the first row.
  main.dataset.page = "project";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const panel = new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} });
  const layout = projectLayout(30);
  layout.act[0].rows.unshift({ subheading: "late", title: "Late Tasks", count: 30 });
  panel.draw(layout);
  panel.focus();
  const list = doc.querySelector(".hub__list");
  const press = (key, times) => {
    for (let i = 0; i < times; i += 1) list.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  };
  press("j", 28);
  const rows = doc.querySelector(".hub__section--openTasks .hub__rows");
  assertTrue(rows.scrollTop > 0, "the card scrolled");
  const first = rows.querySelector("[role=option]");
  for (let i = 0; i < 60 && doc.getElementById(list.getAttribute("aria-activedescendant")) !== first; i += 1) press("k", 1);
  assertEqual(doc.getElementById(list.getAttribute("aria-activedescendant")), first, "the cursor is on the first row");
  assertEqual(rows.scrollTop, 0, "the rows are back at the top");
  assertEqual(main.scrollTop, 0, "the page did not scroll");
}));

test("dashboard fit: an area's tall Weekly Digest gives way in its Know lane, so the cards under it still show rows", () => inFrame(FIT, ({ doc, main }) => {
  main.dataset.page = "area";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  const digest = Array.from({ length: 18 }, (_, i) => `Project ${i + 1}: on track, fine this week`).join("\n");
  const panel = new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} });
  panel.draw({
    wide: [section("projects", "Projects", plainRows(4, "Project").map((row) => ({ ...row, cells: ["On track", "Fine", "2 d", "Beta", "3"] })),
      { columns: ["Health", "Latest Status", "Updated", "Next Milestone", "Open"] })],
    act: [section("tasks", "Tasks", taskRows(5), { main: true, tabs: { chosen: "all", counts: { all: 5 } } })],
    know: [section("digest", "Weekly Digest", [{ id: 1, title: "", depth: 0, pre: digest, digest: true }]),
      section("meetings", "Meetings", plainRows(6, "Meeting")), section("decisions", "Decisions", plainRows(6, "Decision"))],
    emptyLine: "lane",
    page: "area",
  });
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  const lane = doc.querySelector(".hub__lane--know").getBoundingClientRect();
  for (const key of ["meetings", "decisions"]) {
    const row = doc.querySelector(`.hub__section--${key} .hub__rows [role=option]`).getBoundingClientRect();
    assertTrue(row.top >= lane.top && row.bottom <= lane.bottom + 1, `a ${key} row shows in the lane`);
  }
}));

test("dashboard fit: a phase with 30 tasks at 1536×730 doesn't scroll the page; its Tasks card scrolls inside", () => inFrame(FIT, ({ doc, main }) => {
  main.dataset.page = "phase";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw({
    act: [section("phaseTasks", "Tasks", taskRows(30), { main: true }), section("phaseMilestones", "Milestones", plainRows(6, "Milestone"))],
    know: ["phaseOutcome", "phaseMeetings", "phaseDecisions", "phaseQuestions", "phaseFiles"].map((key) => section(key, key, plainRows(8, key))),
    emptyLine: "foot",
    page: "phase",
  });
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  assertTrue(overflows(doc.querySelector(".hub__section--phaseTasks .hub__rows")), "the phase's Tasks rows scroll inside the card");
  const heading = doc.querySelector(".hub__section--phaseTasks .hub__heading").getBoundingClientRect();
  assertTrue(heading.top >= 0 && heading.bottom <= main.getBoundingClientRect().bottom, "its heading in view");
}));

test("dashboard fit: the Templates area at 1536×730 doesn't scroll the page; its cards share the height, the foot line in view", () => inFrame(FIT, ({ doc, main }) => {
  main.dataset.page = "area";
  showHead(doc);
  const hub = doc.querySelector(".hub");
  hub.hidden = false;
  new HubPanel(hub, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {}, onLeave() {} }).draw({
    act: [section("planTemplates", "Plan Templates", plainRows(30, "Plan"))],
    know: [section("textTemplates", "Text Templates", plainRows(30, "Text"))],
    emptyLine: "lane",
    foot: "The area can't be trashed while it holds templates.",
    main: null,
    page: "area",
  });
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  for (const key of ["planTemplates", "textTemplates"]) {
    assertTrue(overflows(doc.querySelector(`.hub__section--${key} .hub__rows`)), `${key} rows scroll inside the card`);
  }
  const foot = doc.querySelector(".hub__foot").getBoundingClientRect();
  assertTrue(foot.height > 0 && foot.bottom <= main.getBoundingClientRect().bottom + 1, "the foot line is in view");
}));

test("dashboard fit: another note's dashboard opens with its cards unscrolled, the first task in view", () => inFrame(FIT, ({ doc, main }) => {
  const panel = drawProject(doc, main, 30);
  panel.focus();
  const list = doc.querySelector(".hub__list");
  for (let i = 0; i < 28; i += 1) list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
  assertTrue(doc.querySelector(".hub__section--openTasks .hub__rows").scrollTop > 0, "project A's Tasks card scrolled");
  panel.reset(); // HubPage.show on another hub
  panel.draw(projectLayout(30));
  const rows = doc.querySelector(".hub__section--openTasks .hub__rows");
  assertEqual(rows.scrollTop, 0, "project B's Tasks card starts at the top");
  const cursor = doc.getElementById(list.getAttribute("aria-activedescendant")).getBoundingClientRect();
  const box = rows.getBoundingClientRect();
  assertTrue(cursor.top >= box.top - 1 && cursor.bottom <= box.bottom + 1, "the first task is in view");
  // Within one note, a redraw keeps the scroll again.
  for (let i = 0; i < 28; i += 1) list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
  panel.draw(projectLayout(30));
  assertTrue(doc.querySelector(".hub__section--openTasks .hub__rows").scrollTop > 0, "a later redraw keeps the scroll");
}));

// ---- spec 078: the tabbed cards' layouts, drawn by HubPage from generated data ----------------

const FIT_T = "2026-11-21T12:00:00.000Z";
const FIT_NOW = new Date(2026, 10, 27, 12, 0);

/** An area (1) with a project (2) holding n phases, meetings, decisions and tasks; extra projects;
 * a person (900) with backlinks. */
function fitData({ phases = 3, meetings = 30, decisions = 30, tasks = 30, projects = 0, backlinks = 0, hubs = 0 } = {}) {
  const notes = [{ id: 1, parent_id: null, title: "Team", kind: "area", updated_at: FIT_T },
    { id: 2, parent_id: null, title: "Customer portal v2", kind: "project", area_id: 1, status: "active", due: "", updated_at: FIT_T },
    { id: 900, parent_id: null, title: "Ada Park", kind: "person", updated_at: FIT_T }];
  const plan = { phases: [], milestones: [], changes: [], applied: [] };
  const pad = (n) => String(n).padStart(2, "0");
  for (let i = 0; i < phases; i += 1) {
    notes.push({ id: 100 + i, parent_id: 2, title: `Phase number ${i + 1}`, kind: "phase", updated_at: FIT_T });
    const day = (offset) => new Date(Date.UTC(2026, 10, 2 + offset)).toISOString().slice(0, 10);
    plan.phases.push({ id: 100 + i, start: day(i * 14), end: day(i * 14 + 11), baseline_start: day(i * 14), baseline_end: day(i * 14 + 11), done_day: "" });
  }
  const meetingList = [];
  for (let i = 0; i < meetings; i += 1) {
    notes.push({ id: 200 + i, parent_id: 2, title: `2026-11-${pad(1 + (i % 28))} Sync ${i + 1}`, kind: "meeting", updated_at: FIT_T });
    meetingList.push({ id: 200 + i, day: `2026-11-${pad(1 + (i % 28))}`, time: "10:00", end_time: "", attendees: [] });
  }
  const records = [];
  for (let i = 0; i < decisions; i += 1) {
    notes.push({ id: 300 + i, parent_id: 2, title: `Decision ${i + 1}`, kind: "decision", updated_at: FIT_T });
    records.push({ id: 300 + i, kind: "decision", day: `2026-11-${pad(1 + (i % 26))}`, people: [] });
  }
  for (let i = 0; i < projects; i += 1) {
    notes.push({ id: 400 + i, parent_id: null, title: `Project ${i + 1}`, kind: "project", area_id: 1, status: "active", due: "", updated_at: FIT_T });
  }
  const mentions = [];
  for (let i = 0; i < backlinks; i += 1) {
    notes.push({ id: 500 + i, parent_id: 2, title: `Note ${i + 1}`, updated_at: FIT_T });
    mentions.push({ id: 500 + i, field: "body", line: 0, name: "AdaPark", context: `- @AdaPark item ${i + 1}` });
  }
  const links = [];
  for (let i = 0; i < hubs; i += 1) {
    notes.push({ id: 600 + i, parent_id: null, title: `Hub ${i + 1}`, kind: "project", status: "active", due: "", updated_at: FIT_T });
    links.push({ hub_id: 600 + i, role: "" });
  }
  const taskList = Array.from({ length: tasks }, (_, i) => ({ id: 1 + i, note_id: 2, parent_id: null, title: `Task ${i + 1}`, notes: "",
    due: "2026-11-20", delegate_id: null, follow_up: "", done: false, done_day: "", position: i, snoozed_until: "" }));
  return { tree: new NoteTree(notes), meetings: new Meetings(meetingList), records: new Records(records), tasks: new Tasks(taskList),
    plan: new Plan(plan), statusLogs: new StatusLogs([]), people: new People([{ id: 900, hubs: links }]), mentions, today: FIT_NOW };
}

/** The dashboard of a note in the frame: its head, then HubPage's sections. */
function showDashboard(doc, main, ctx, id) {
  showHead(doc);
  const hub = new HubPage({ page: main, line: doc.createElement("div"), section: doc.querySelector(".hub"), onOpen() {}, onLeave() {},
    dashboard: true });
  hub.show(ctx, id);
  return hub;
}

const inView = (node, box) => {
  const at = node.getBoundingClientRect();
  return at.height > 0 && at.top >= box.top - 1 && at.bottom <= box.bottom + 1;
};

test("dashboard fit (078): a project at 1536×730: a one-line Phases strip, Tasks to the foot, one card whose rows scroll", () => inFrame(FIT, ({ doc, main }) => {
  showDashboard(doc, main, fitData(), 2);
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  assertTrue(!overflows(doc.scrollingElement), "the document");
  const strip = doc.querySelector(".hub__section--strip");
  assertTrue(strip.getBoundingClientRect().height < 4 * 16, `the strip is one line: ${strip.getBoundingClientRect().height}`);
  assertEqual(strip.querySelectorAll(".phase-card").length, 3);
  const act = doc.querySelector(".hub__lane--act").getBoundingClientRect();
  const tasks = doc.querySelector(".hub__section--openTasks").getBoundingClientRect();
  assertTrue(act.bottom - tasks.bottom <= 2, "Tasks runs to the lane's foot");
  const card = doc.querySelector(".hub__section--projectCard");
  const know = doc.querySelector(".hub__lane--know").getBoundingClientRect();
  assertTrue(know.bottom - card.getBoundingClientRect().bottom <= 2, "the card takes the lane's height");
  assertTrue(overflows(card.querySelector(".hub__rows")), "its rows scroll inside");
  const frame = main.getBoundingClientRect();
  for (const part of ["[role=tablist]", ".hub__footer"]) assertTrue(inView(card.querySelector(part), frame), `${part} in view`);
  for (const lane of doc.querySelectorAll(".hub__lane--act, .hub__lane--know")) assertTrue(!overflows(lane), "no lane scrolls as a whole");
}));

test("dashboard fit (078): j past the card's visible rows scrolls the card, not the page", () => inFrame(FIT, ({ doc, main }) => {
  const hub = showDashboard(doc, main, fitData({ tasks: 2 }), 2);
  hub.focus();
  const list = doc.querySelector(".hub__list");
  const key = (k) => list.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  key("l");
  for (let i = 0; i < 25; i += 1) key("j");
  const rows = doc.querySelector(".hub__section--projectCard .hub__rows");
  assertTrue(rows.scrollTop > 0, "the card scrolled");
  assertEqual(main.scrollTop, 0, "the page did not");
  assertTrue(inView(doc.getElementById(list.getAttribute("aria-activedescendant")), rows.getBoundingClientRect()), "the cursor's row in view");
}));

test("dashboard fit (078): an area at 1536×730 with 12 projects, 20 tasks and 20 meetings: no page or lane scrolls", () => inFrame(FIT, ({ doc, main }) => {
  const text = doc.querySelector(".dash-text");
  text.hidden = false;
  doc.querySelector(".dash-text__body").innerHTML = "<p>Run the team well.</p>";
  showDashboard(doc, main, fitData({ phases: 0, meetings: 20, decisions: 3, tasks: 0, projects: 12 }), 1);
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  for (const lane of doc.querySelectorAll(".hub__lane--act, .hub__lane--know")) assertTrue(!overflows(lane), `${lane.className} doesn't scroll`);
  const wide = doc.querySelector(".hub__section--areaProjects");
  assertTrue(wide.getBoundingClientRect().height <= 14 * 16 + 1, `capped: ${wide.getBoundingClientRect().height}`);
  assertTrue(overflows(wide.querySelector(".hub__rows")), "the Projects rows scroll inside");
  assertTrue(inView(wide.querySelector(".hub__columns"), wide.getBoundingClientRect()), "under the column row, which stays");
  assertTrue(doc.querySelector(".hub__section--areaCard"), "the right lane's card");
}));

test("dashboard fit (078): a phase at 1536×730: Tasks over Milestones and one card, no page scroll", () => inFrame(FIT, ({ doc, main }) => {
  const data = fitData({ phases: 1, meetings: 0, decisions: 0, tasks: 0 });
  showDashboard(doc, main, data, 100);
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  assertEqual([...doc.querySelectorAll(".hub__lane--act > .hub__section")].map((node) => node.classList[1]).join(),
    "hub__section--phaseTasks,hub__section--phaseMilestones");
  assertTrue(doc.querySelector(".hub__lane--know > .hub__section--phaseCard"), "one card on the right");
  assertTrue(!doc.querySelector(".hub__empties"), "no Nothing yet line");
}));

test("dashboard fit (088): a person at 1536×730 with 12 tasks, 40 backlinks and 10 hubs: no page scroll; Tasks scroll inside", () => inFrame(FIT, ({ doc, main }) => {
  const data = fitData({ phases: 0, meetings: 0, decisions: 0, tasks: 0, backlinks: 40, hubs: 10 });
  const tasks = new Tasks(Array.from({ length: 12 }, (_, i) => ({ id: 1 + i, note_id: 2, parent_id: null, title: `Task ${i + 1}`, notes: "",
    due: i % 2 ? "2026-11-20" : "", delegate_id: i % 2 ? null : 900, for_person_id: i % 2 ? 900 : null, follow_up: i % 2 ? "" : "2026-11-30",
    done: false, done_day: "", position: i, snoozed_until: "" })));
  showDashboard(doc, main, { ...data, tasks, body: { id: 900, text: "Prefers mornings." } }, 900);
  assertTrue(!overflows(main), `the page: ${main.scrollHeight} in ${main.clientHeight}`);
  const card = doc.querySelector(".hub__section--personTasks");
  assertEqual(card.querySelectorAll(".hub__row--task").length, 12, "All: every task");
  assertTrue(overflows(card.querySelector(".hub__rows")), "the Tasks card scrolls inside");
  for (const lane of doc.querySelectorAll(".hub__lane--act, .hub__lane--know")) assertTrue(!overflows(lane), `${lane.className} doesn't scroll`);
  const tabbed = doc.querySelector(".hub__section--personCard");
  assertTrue(doc.defaultView.getComputedStyle(tabbed).borderTopStyle === "solid", "a card with its border");
  assertTrue(overflows(tabbed.querySelector(".hub__rows")), "Backlinks scrolls inside");
}));

test("dashboard fit (088): a person with 4 tasks shows all 4 at 1536×730, none scrolled away", () => inFrame(FIT, ({ doc, main }) => {
  const data = fitData({ phases: 0, meetings: 0, decisions: 0, tasks: 0, backlinks: 3, hubs: 2 });
  const task = (id, more) => ({ id, note_id: 2, parent_id: null, title: `A rather long task title number ${id} to wrap`, notes: "", due: "",
    delegate_id: null, for_person_id: null, follow_up: "", done: false, done_day: "", position: id, snoozed_until: "", ...more });
  const tasks = new Tasks([task(1, { delegate_id: 900, follow_up: "2026-11-30" }), task(2, { delegate_id: 900, follow_up: "2026-12-03" }),
    task(3, { for_person_id: 900, due: "2026-11-20" }), task(4, { for_person_id: 900, due: "2026-12-04" })]);
  showDashboard(doc, main, { ...data, tasks }, 900);
  const box = doc.querySelector(".hub__section--personTasks .hub__rows").getBoundingClientRect();
  const rows = [...doc.querySelectorAll(".hub__section--personTasks .hub__row--task")];
  assertEqual(rows.length, 4);
  for (const row of rows) assertTrue(inView(row, box), `${row.textContent} in view`);
}));

test("dashboard fit (078): at 1000 px the card is full width and capped, its tabs in view; 8 phases scroll sideways on one line", () => inFrame({ width: 1000, height: FIT.height }, ({ doc, main }) => {
  showDashboard(doc, main, fitData({ phases: 8 }), 2);
  assertTrue(overflows(main), "the page scrolls");
  const card = doc.querySelector(".hub__section--projectCard");
  const box = card.getBoundingClientRect();
  assertTrue(box.height <= 20 * 16 + 1, `capped: ${box.height}`);
  assertTrue(Math.abs(box.width - doc.querySelector(".hub__section--openTasks").getBoundingClientRect().width) <= 1, "full width, as Tasks");
  assertTrue(inView(card.querySelector("[role=tablist]"), box), "its tab row");
  assertTrue(overflows(card.querySelector(".hub__rows")), "its rows scroll");
  const pills = doc.querySelector(".phase-cards");
  assertTrue(pills.scrollWidth > pills.clientWidth, "the pills scroll sideways");
  assertTrue(doc.querySelector(".hub__section--strip").getBoundingClientRect().height < 4 * 16, "still one line");
}));

/** Today in the frame (spec 079): `tasks` late tasks, `inbox` loose notes, `projects` live projects. */
function drawToday(doc, main, { tasks, inbox, projects }) {
  const now = new Date(2026, 10, 23, 10, 0);
  const T = "2026-11-01T12:00:00.000Z";
  const hubs = Array.from({ length: projects }, (_, i) => ({ id: 1 + i, parent_id: null, title: `Project ${i + 1}`, kind: "project",
    status: "active", updated_at: T }));
  const loose = Array.from({ length: inbox }, (_, i) => ({ id: 100 + i, parent_id: null, title: `Loose note ${i + 1}`, updated_at: T }));
  const rows = Array.from({ length: tasks }, (_, i) => ({ id: 200 + i, note_id: 1 + (i % projects), parent_id: null, title: `Late task ${i + 1}`,
    notes: "", due: "2026-11-20", delegate_id: null, follow_up: "", done: false, done_day: "", position: i, snoozed_until: "" }));
  main.dataset.view = "home";
  const home = doc.querySelector(".home");
  home.hidden = false;
  const page = new TodayPage(home, { onOpen() {}, onLeave() {}, today: () => now, actions: {}, storage: { getItem: () => null, setItem() {} } });
  page.show({ tree: new NoteTree([...hubs, ...loose]), tasks: new Tasks(rows), sessions: [], meetings: new Meetings([]),
    records: new Records([]), statusLogs: new StatusLogs([]),
    timeSettings: { settings: { day_start: "08:00", day_end: "17:00", lunch_start: "12:00", lunch_end: "13:00" }, upcoming: [] },
    importStatus: { days: { "2026-11-23": { imported: true } } } });
  const panel = home.querySelector(".today-daycell > .import-panel");
  if (panel) panel.hidden = true;
  return { page, home };
}

const bottomOf = (node) => node.getBoundingClientRect().bottom;
const level = (a, b) => Math.abs(a - b) <= 1;

test("today fits: with 2 tasks each part is a card; Up Next and the day reach their column's foot, the Inbox the side's", () => inFrame(FIT, ({ doc, main }) => {
  const { home } = drawToday(doc, main, { tasks: 2, inbox: 2, projects: 2 });
  assertTrue(!overflows(main), `the main scroller: ${main.scrollHeight} in ${main.clientHeight}`);
  assertTrue(!overflows(doc.scrollingElement), "the document");
  // The raised surface, read off a probe (the empty Now card draws none).
  const probe = doc.createElement("div");
  probe.style.background = "var(--surface-raised)";
  doc.body.append(probe);
  const raised = doc.defaultView.getComputedStyle(probe).backgroundColor;
  probe.remove();
  for (const name of ["today-day", "today-next", "today-projects", "today-inbox"]) {
    const style = doc.defaultView.getComputedStyle(home.querySelector(`.${name}`));
    assertEqual(style.backgroundColor, raised, `${name} on the raised surface`);
    assertEqual(style.borderTopStyle, "solid", `${name} has a border`);
  }
  const columns = [...home.querySelectorAll(".today__col")];
  assertTrue(level(bottomOf(home.querySelector(".today-next")), bottomOf(columns[1])), "Up Next's card runs to the column's foot");
  assertTrue(level(bottomOf(home.querySelector(".today-day")), bottomOf(columns[0])), "the day's card runs to the column's foot");
  assertTrue(level(bottomOf(home.querySelector(".today-inbox")), bottomOf(columns[2])), "the Inbox sits at the side column's foot");
  const projects = home.querySelector(".today-projects").getBoundingClientRect();
  assertTrue(level(projects.top, columns[2].getBoundingClientRect().top), "Projects at the side column's top");
  assertTrue(projects.height > 200, `Projects fills the space above the Inbox: ${projects.height}`);
  const heading = home.querySelector(".today-next__heading");
  assertEqual(heading.querySelector(".today-next__plan").textContent, "Plan the Week ↗");
}));

test("today fits: with 40 tasks, 20 inbox notes and 15 projects the page doesn't scroll; j and k scroll the cards, never the page", () => inFrame(FIT, ({ doc, main }) => {
  const { page, home } = drawToday(doc, main, { tasks: 40, inbox: 20, projects: 15 });
  assertTrue(!overflows(main), `the main scroller: ${main.scrollHeight} in ${main.clientHeight}`);
  assertTrue(!overflows(doc.scrollingElement), "the document");
  const columns = [...home.querySelectorAll(".today__col")];
  assertTrue(level(bottomOf(home.querySelector(".today-inbox")), bottomOf(columns[2])), "the Inbox at the side column's foot");
  assertTrue(overflows(home.querySelector(".today-projects__rows")), "Projects' rows scroll inside its card");
  const projectsHeading = home.querySelector("#today-heading-projects").getBoundingClientRect();
  assertTrue(projectsHeading.top >= columns[2].getBoundingClientRect().top && projectsHeading.height > 0, "Projects' heading in view");
  const inbox = home.querySelector(".today-inbox");
  const cap = parseFloat(doc.defaultView.getComputedStyle(inbox).maxHeight);
  assertTrue(inbox.getBoundingClientRect().height <= cap + 1, "the Inbox card is capped");
  assertTrue(overflows(home.querySelector(".today-inbox__rows")), "the Inbox's rows scroll");
  const key = (k) => page.list.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  const rows = home.querySelector(".today-next__rows");
  const tabsTop = home.querySelector(".today-next > .task-tabs").getBoundingClientRect().top;
  for (let i = 0; i < 30; i += 1) key("j");
  assertTrue(rows.scrollTop > 0, "j past the visible rows scrolls Up Next's card");
  assertEqual(main.scrollTop, 0, "never the page");
  assertTrue(level(home.querySelector(".today-next > .task-tabs").getBoundingClientRect().top, tabsTop), "the heading and tabs stay put");
  for (let i = 0; i < 30; i += 1) key("k");
  assertEqual(rows.scrollTop, 0, "k back to the first row scrolls the card back to its top");
  // } to the Inbox (after the day and Projects), then down its rows.
  while (page.options[page.active].part !== "inbox") key("}");
  for (let i = 0; i < 15; i += 1) key("j");
  const box = home.querySelector(".today-inbox__rows").getBoundingClientRect();
  const row = home.querySelector(`[data-index="${page.active}"]`).getBoundingClientRect();
  assertTrue(row.top >= box.top - 1 && row.bottom <= box.bottom + 1, "j keeps the Inbox's row in view");
  assertEqual(main.scrollTop, 0, "never the page");
}));

test("today fits: at 1000 px the parts stack, each a card, the page scrolls and the rows are capped", () => inFrame({ width: 1000, height: FIT.height }, ({ doc, main }) => {
  const { home } = drawToday(doc, main, { tasks: 40, inbox: 20, projects: 15 });
  assertTrue(overflows(main), "the page scrolls");
  const tops = ["today-now", "today-next", "today-daycell", "today-projects", "today-inbox"]
    .map((name) => home.querySelector(`.${name}`).getBoundingClientRect().top);
  assertTrue(tops.every((top, i) => i === 0 || top > tops[i - 1]), `stacked in order: ${tops.join()}`);
  for (const name of ["today-next__rows", "today-projects__rows", "today-inbox__rows"]) {
    const node = home.querySelector(`.${name}`);
    assertTrue(overflows(node), `${name} capped and scrolling`);
  }
  assertEqual(doc.defaultView.getComputedStyle(home.querySelector(".today-inbox")).borderTopStyle, "solid", "still a card");
}));
