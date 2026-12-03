// Tabbed cards (spec 078): a project's, an area's and a phase's dashboard hold their right lane
// (an area its Projects too) in one card with a row of icon tabs, only the chosen one drawn.
// The layout table, the opening tab (remembered, stale keys, Questions while one is open, else
// Decisions), the counts, < > wrapping, a following the tab, trashed rows leaving the count, the
// area's Status tab, and the note window left as it was.
import { HubPage } from "../../static/js/hubs/hub-page.js";
import { chosenTab } from "../../static/js/hubs/hub-folds.js";
import { DASHBOARD_LAYOUT, HUB_SECTIONS, dashboardFor, sectionsFor } from "../../static/js/hubs/hub-sections.js";
import { cardTabs, openingCardTab, tabCount } from "../../static/js/hubs/tabbed-card.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Plan } from "../../static/js/plan/plan-model.js";
import { Records } from "../../static/js/records/records-model.js";
import { StatusLogs } from "../../static/js/status/status-model.js";
import { Tasks } from "../../static/js/tasks/tasks-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const FOLDS_KEY = "paradigm.hub.folds";
const T = "2026-11-21T12:00:00.000Z";
// Friday 27 Nov 2026, noon.
const NOW = new Date(2026, 10, 27, 12, 0);
const NOTES = [
  { id: 1, parent_id: null, title: "Operations", kind: "area", updated_at: T },
  { id: 2, parent_id: null, title: "Acme", kind: "project", area_id: 1, status: "active", due: "", updated_at: T },
  { id: 3, parent_id: 2, title: "Build", kind: "phase", updated_at: T },
  { id: 5, parent_id: 2, title: "Budget", updated_at: T },
  { id: 6, parent_id: null, title: "Empty phase project", kind: "project", status: "active", due: "", updated_at: T },
  { id: 7, parent_id: 6, title: "Quiet", kind: "phase", updated_at: T },
  { id: 20, parent_id: 2, title: "2026-11-26 Standup", kind: "meeting", updated_at: T },
  { id: 21, parent_id: 2, title: "2026-11-30 Review", kind: "meeting", updated_at: T },
  { id: 22, parent_id: 2, title: "2026-11-02 Planning", kind: "meeting", updated_at: T },
  { id: 23, parent_id: 3, title: "2026-12-01 Build sync", kind: "meeting", updated_at: T },
  { id: 30, parent_id: 2, title: "Use Postgres", kind: "decision", updated_at: T },
  { id: 31, parent_id: 2, title: "Ship in March", kind: "decision", updated_at: T },
  { id: 32, parent_id: 1, title: "Weekly review", kind: "decision", updated_at: T },
  { id: 40, parent_id: 2, title: "Who owns the feed?", kind: "question", updated_at: T },
  { id: 41, parent_id: 1, title: "Which team?", kind: "question", updated_at: T },
  { id: 42, parent_id: 1, title: "Which budget?", kind: "question", updated_at: T },
];
const MEETINGS = [
  { id: 20, day: "2026-11-26", time: "09:00", end_time: "09:30", attendees: [] },
  { id: 21, day: "2026-11-30", time: "10:00", end_time: "", attendees: [] },
  { id: 22, day: "2026-11-02", time: "10:00", end_time: "", attendees: [] },
  { id: 23, day: "2026-12-01", time: "11:00", end_time: "", attendees: [] },
];
const RECORDS = [
  { id: 30, kind: "decision", day: "2026-11-01", people: [] },
  { id: 31, kind: "decision", day: "2026-11-10", people: [] },
  { id: 32, kind: "decision", day: "2026-11-12", people: [] },
  { id: 40, kind: "question", day: "2026-11-23", answered: "", people: [] },
  { id: 41, kind: "question", day: "2026-11-20", answered: "", people: [] },
  { id: 42, kind: "question", day: "2026-11-10", answered: "2026-11-15", people: [] },
];
const PLAN = { phases: [
  { id: 3, start: "2026-11-23", end: "2026-12-04", baseline_start: "2026-11-23", baseline_end: "2026-12-04", done_day: "" },
  { id: 7, start: "2026-11-23", end: "2026-12-04", baseline_start: "2026-11-23", baseline_end: "2026-12-04", done_day: "" },
], milestones: [], changes: [], applied: [] };
const LOGS = [
  { id: 1, note_id: 1, day: "2026-11-20", health: "on_track", text: "Steady. All fine." },
  { id: 2, note_id: 2, day: "2026-11-24", health: "at_risk", text: "Vendor late." },
];
const section = (key) => HUB_SECTIONS.find((each) => each.key === key);
const ctx = (more = {}) => ({ tree: new NoteTree(NOTES), people: new People([]), meetings: new Meetings(MEETINGS),
  records: new Records(RECORDS), tasks: new Tasks([]), plan: new Plan(PLAN), statusLogs: new StatusLogs(LOGS), today: NOW, ...more });
const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

/** A main-window HubPage on a fresh store; calls collects what its buttons and keys ask for. */
function withDashboard(body) {
  localStorage.removeItem(FOLDS_KEY);
  const page = document.createElement("main");
  const host = document.createElement("section");
  // dashboard.css's lanes side by side (the test page loads no CSS), so h and l cross them.
  page.append(host, Object.assign(document.createElement("style"), {
    textContent: ".hub__list { display: grid; grid-template-columns: 300px 200px; align-items: start } .hub__lane--wide { grid-column: 1 / -1 }" }));
  document.body.append(page);
  const calls = [];
  const tabActions = { add: (key, hub) => calls.push(`add ${key} ${hub.id}`), row: (key, sectionKey, hub, row) => calls.push(`${key} ${sectionKey} ${row.id}`),
    menu: (key, hub) => calls.push(`menu ${key} ${hub.id}`), command: (action, hub, tab) => calls.push(`${action} ${hub.id}${tab ? ` ${tab}` : ""}`) };
  const make = () => new HubPage({ page, line: document.createElement("div"), section: host, onOpen: () => {}, onLeave: () => {},
    dashboard: true, tabActions });
  try {
    body({ host, calls, make });
  } finally {
    page.remove();
    localStorage.removeItem(FOLDS_KEY);
  }
}

const tabsOf = (host, card) => [...host.querySelectorAll(`.hub__section--${card} [role=tab]`)];
const chosenOf = (host, card) => tabsOf(host, card).find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.tab;
const activeText = (host) => {
  const node = host.querySelector("[role=option][aria-selected=true]");
  return node?.querySelector(".hub__title")?.textContent ?? (node?.classList.contains("hub__heading") ? "heading" : node?.textContent);
};

// ---- the layout and the pure rules ---------------------------------------------------------

test("tabbed cards: the layout table resolves a card entry to its sections, in the spec's order", () => {
  const project = dashboardFor({ kind: "project" });
  assertEqual(project.act.map((each) => each.key).join(), "openTasks", "Tasks alone on the left");
  const [card] = project.know;
  assertTrue(card.card && card.key === "projectCard", "one card on the right");
  assertEqual(card.tabs.map((tab) => tab.key).join(), "nextMeetings,projectQuestions,latestDecisions,projectPeople,notes,files");
  assertTrue(card.tabs.every((tab) => tab === section(tab.key)), "the table's own sections");
  const area = dashboardFor({ kind: "area" });
  assertEqual(area.wide[0].tabs.map((tab) => tab.key).join(), "projects,portfolio");
  assertEqual(area.know[0].tabs.map((tab) => tab.tabLabel ?? tab.label).join(), "Meetings,Status,Questions,Decisions,People,Notes,Files");
  assertEqual(dashboardFor({ kind: "phase" }).know[0].tabs.map((tab) => tab.tabLabel ?? tab.label).join(), "Meetings,Decisions,Questions,Files");
  assertTrue(!HUB_SECTIONS.some((each) => each.key === "projectAnswered"), "Answered Questions went: Questions' footer opens History");
  const person = dashboardFor({ kind: "person" }).know[1];
  assertTrue(person.card && person.key === "personCard", "a person's tabbed card (spec 088)");
  assertEqual(person.tabs.map((tab) => tab.tabLabel ?? tab.label).join(), "Backlinks,Notes,Together");
  assertEqual(person.tabs.map((tab) => tab.icon).join(), "backlinks,notes,people");
  assertTrue(DASHBOARD_LAYOUT.project.know.every((key) => typeof key === "object"), "the project's card");
});

test("tabbed cards: each tab's icon, tone and count; Status and Portfolio have no count", () => {
  const c = ctx();
  const project = c.tree.get(2);
  const tabs = cardTabs(dashboardFor(project).know[0].tabs, (each) => each.rows(c, project), c, project);
  assertEqual(tabs.map((tab) => `${tab.label}:${tab.icon}:${tab.count}${tab.tone ? `:${tab.tone}` : ""}`).join(" "),
    "Meetings:meeting:4 Questions:question:1:info Decisions:decision:2 People:people:0 Notes:notes:1 Files:files:0",
    "the phase's meeting is the project's too; its phase's notes are not");
  assertEqual(tabCount(section("areaStatus"), [], c, c.tree.get(1)), null);
  assertEqual(tabCount(section("portfolio"), [], c, c.tree.get(1)), null);
  const areaRows = section("questions").rows(c, c.tree.get(1));
  assertEqual(`${areaRows.length} ${tabCount(section("questions"), areaRows, c, c.tree.get(1))}`, "2 1", "an area's Questions count its open ones");
});

test("tabbed cards: the opening tab: remembered; a stale key counts as none; Questions while one is open, else Decisions; else the first", () => {
  const tabs = (open) => [{ key: "m", kind: "meetings", count: 2 }, { key: "q", kind: "questions", count: open }, { key: "d", kind: "decisions", count: 0 }];
  assertEqual(openingCardTab("m", tabs(1)), "m", "a remembered tab wins, even over an open question");
  assertEqual(openingCardTab("d", tabs(1)), "d", "a remembered empty tab stays chosen");
  assertEqual(openingCardTab(null, tabs(1)), "q");
  assertEqual(openingCardTab(null, tabs(0)), "d", "no question open: Decisions");
  assertEqual(openingCardTab("bogus", tabs(0)), "d", "a stale key: the rule");
  assertEqual(openingCardTab(null, [{ key: "projects", kind: "projects", count: 3 }, { key: "portfolio", kind: "portfolio", count: null }]), "projects");
  const folds = { "tab:2:projectCard": "bogus", "tab:2:openTasks": "late" };
  assertEqual(chosenTab(folds, 2, { key: "projectCard" }, tabs(0)), null, "chosenTab checks against the card's tabs");
  assertEqual(chosenTab({ "tab:2:projectCard": "m" }, 2, { key: "projectCard" }, tabs(0)), "m");
  assertEqual(chosenTab(folds, 2, { key: "openTasks" }), "late", "the task tabs as before");
});

test("tabbed cards: an archived project keeps its own open questions in its Questions tab, muted, with no Answer", () => {
  const live = section("projectQuestions").rows(ctx(), NOTES[1]);
  assertEqual(live.map((row) => row.id).join(), "40");
  assertEqual(live[0].muted, false);
  const notes = NOTES.map((note) => (note.id === 2 ? { ...note, archived_at: T } : note));
  const archived = section("projectQuestions").rows(ctx({ tree: new NoteTree(notes) }), notes[1]);
  assertEqual(archived.map((row) => row.id).join(), "40", "listed as its decisions are");
  assertEqual(archived[0].muted, true);
  assertEqual(archived[0].actions.length, 0);
});

test("tabbed cards: a project's Meetings: Next, Last, the earlier ones; an area's name the project; a phase's its own", () => {
  const c = ctx();
  const rows = section("nextMeetings").rows(c, c.tree.get(2));
  assertEqual(rows.map((row) => `${row.lead}|${row.title}|${row.detail}|${row.date}`).join(" / "),
    "Next|Review|0 attending|10:00 / Last|Standup|0 attending|09:00 / |Planning|0 attending|10:00 / |Build sync|0 attending|11:00",
    "the rest to come after the earlier ones");
  const area = section("areaMeetings").rows(c, c.tree.get(1));
  assertEqual(area.map((row) => `${row.lead} ${row.title} ${row.detail}`).join(" / "),
    "Next Review on Acme · 0 attending / Last Standup on Acme · 0 attending /  Planning on Acme · 0 attending /  Build sync on Acme · 0 attending",
    "on its project");
  assertEqual(section("phaseMeetings").rows(c, c.tree.get(3)).map((row) => `${row.lead} ${row.title} ${row.detail}`).join(), "Next Build sync 0 attending");
});

test("tabbed cards: a cancelled meeting stays listed but never leads as Next or Last", () => {
  const cancelled = new Set([20, 21]);
  const c = ctx({ meetings: new Meetings(MEETINGS.map((each) => ({ ...each, cancelled: cancelled.has(each.id) }))) });
  const rows = section("nextMeetings").rows(c, c.tree.get(2));
  assertEqual(rows.map((row) => `${row.lead}|${row.title}|${row.detail}`).join(" / "),
    "Next|Build sync|0 attending / Last|Planning|0 attending / |Standup|0 attending · cancelled / |Review|0 attending · cancelled");
});

test("tabbed cards: an area's Status: the latest statuses, then the Weekly Digest under its subheading; none logged: a quiet line", () => {
  const c = ctx();
  const rows = section("areaStatus").rows(c, c.tree.get(1));
  assertEqual(rows.map((row) => row.subheading ?? (row.digest ? "digest" : row.title)).join(), "On Track,digest,digest");
  assertEqual(rows[1].title, "Weekly Digest");
  assertTrue(rows[2].pre.length > 0 && rows[2].digest, "the digest's text, Enter copies it");
  assertEqual(section("areaStatus").base, "where", "a: Log Status");
  const none = section("areaStatus").rows(ctx({ statusLogs: new StatusLogs([]) }), c.tree.get(1));
  assertEqual(`${none[0].subheading} ${none[0].title}`, "quiet Nothing logged yet");
  assertEqual(none[1].title, "Weekly Digest");
});

// ---- on the page -----------------------------------------------------------------------------

test("tabbed cards: a project's card: six icon tabs, 'Name · n' tooltips, 0 faint without a badge, Questions' badge info", () => withDashboard(({ host, make }) => {
  make().show(ctx(), 2);
  const tabs = tabsOf(host, "projectCard");
  assertEqual(tabs.map((tab) => tab.title).join("|"), "Meetings · 4|Questions · 1|Decisions · 2|People · 0|Notes · 1|Files · 0");
  assertEqual(tabs.map((tab) => tab.getAttribute("aria-label")).join("|"), tabs.map((tab) => tab.title).join("|"));
  assertEqual(tabs.map((tab) => tab.querySelector("svg").getAttribute("class")).join(),
    "icon icon--meeting,icon icon--question,icon icon--decision,icon icon--people,icon icon--notes,icon icon--files");
  const people = tabs[3];
  assertTrue(people.classList.contains("task-tabs__tab--empty") && !people.querySelector(".badge"), "0: faint, no badge");
  assertTrue(tabs[1].querySelector(".badge--info") && tabs[0].querySelector(".badge--neutral"), "Questions blue, the rest neutral");
  const card = host.querySelector(".hub__section--projectCard");
  assertTrue(card.classList.contains("hub__section--card") && card.classList.contains("hub__section--main"), "the lane's main card");
  assertEqual(card.querySelector(".hub__heading [role=tablist]") !== null, true, "the tab row is its heading");
  assertEqual(card.querySelector(".hub__heading .hub__label"), null, "no label or count of its own");
  assertEqual(chosenOf(host, "projectCard"), "projectQuestions", "a question open: Questions");
  assertEqual(card.querySelector(".hub__footer-text").textContent, "0 answered");
  assertTrue(!host.querySelector(".hub__empties"), "no Nothing yet line");
}));

test("tabbed cards: answering the last open question moves an unchosen card to Decisions", () => withDashboard(({ host, make }) => {
  const hub = make();
  hub.show(ctx(), 2);
  assertEqual(chosenOf(host, "projectCard"), "projectQuestions");
  const answered = RECORDS.map((record) => (record.id === 40 ? { ...record, answered: "2026-11-27" } : record));
  hub.show(ctx({ records: new Records(answered) }), 2);
  assertEqual(chosenOf(host, "projectCard"), "latestDecisions");
  assertEqual(host.querySelector(".hub__section--projectCard .hub__footer-text").textContent, "2 in all");
}));

test("tabbed cards: the cursor on the last open question stays in the card when it moves to Decisions", () => withDashboard(({ host, make }) => {
  const hub = make();
  const tasks = new Tasks([{ id: 1, note_id: 2, parent_id: null, title: "Draft", notes: "", due: "", delegate_id: null, follow_up: "",
    done: false, done_day: "", position: 1, snoozed_until: "" }]);
  hub.show(ctx({ tasks }), 2);
  hub.focus();
  press("l");
  assertEqual(activeText(host), "Who owns the feed?");
  const answered = RECORDS.map((record) => (record.id === 40 ? { ...record, answered: "2026-11-27" } : record));
  hub.show(ctx({ tasks, records: new Records(answered) }), 2);
  assertEqual(chosenOf(host, "projectCard"), "latestDecisions");
  const active = host.querySelector("[role=option][aria-selected=true]");
  assertTrue(host.querySelector(".hub__section--projectCard").contains(active), "still in the card, not the Phases strip");
}));

test("tabbed cards: a click chooses a tab, remembered per hub; a new question doesn't move it; a stale key falls back to the rule", () => withDashboard(({ host, make }) => {
  const answered = new Records(RECORDS.map((record) => (record.id === 40 ? { ...record, answered: "2026-11-27" } : record)));
  make().show(ctx({ records: answered }), 2);
  tabsOf(host, "projectCard")[0].click();
  assertEqual(JSON.parse(localStorage.getItem(FOLDS_KEY))["tab:2:projectCard"], "nextMeetings");
  assertEqual(chosenOf(host, "projectCard"), "nextMeetings");
  assertEqual(host.querySelector(".hub__section--projectCard .hub__footer-text").textContent, "4 in all");
  // A reload, with a question open again.
  make().show(ctx(), 2);
  assertEqual(chosenOf(host, "projectCard"), "nextMeetings", "kept over a reload and a new open question");
  localStorage.setItem(FOLDS_KEY, JSON.stringify({ "tab:2:projectCard": "bogus" }));
  make().show(ctx(), 2);
  assertEqual(chosenOf(host, "projectCard"), "projectQuestions", "a stale key: Questions while one is open");
}));

test("tabbed cards: > and < step the card's tabs, wrapping; the cursor goes to the tab's first row; Tasks keep their own tabs", () => withDashboard(({ host, make }) => {
  const hub = make();
  const tasks = new Tasks([{ id: 1, note_id: 2, parent_id: null, title: "Draft", notes: "", due: "", delegate_id: null, follow_up: "",
    done: false, done_day: "", position: 1, snoozed_until: "" }]);
  hub.show(ctx({ tasks }), 2);
  hub.focus();
  press("l");
  assertTrue(host.querySelector(".hub__lane--know").contains(host.querySelector("[role=option][aria-selected=true]")), "in the card");
  const seen = [];
  for (let i = 0; i < 6; i += 1) {
    press(">");
    seen.push(`${chosenOf(host, "projectCard")}:${activeText(host)}`);
  }
  assertEqual(seen.join(" "), "latestDecisions:Ship in March projectPeople:heading notes:Budget files:heading nextMeetings:Review projectQuestions:Who owns the feed?",
    "Questions → … → Files → Meetings → Questions");
  press("<");
  press("<");
  assertEqual(chosenOf(host, "projectCard"), "files", "< the other way, round past Meetings");
  press("h");
  press(">");
  assertEqual(chosenOf(host, "projectCard"), "files", "in Tasks, > steps the task tabs, not the card");
  assertEqual(JSON.parse(localStorage.getItem(FOLDS_KEY))["tab:2:openTasks"], "late", "No Due Date → Late Tasks");
}));

test("tabbed cards: a follows the chosen tab, the heading's button too; m on Files opens its menu", () => withDashboard(({ host, calls, make }) => {
  const hub = make();
  hub.show(ctx(), 2);
  hub.focus();
  // From the Phases strip down to Tasks, then across to the card.
  press("j");
  press("l");
  const labels = [];
  for (let i = 0; i < 6; i += 1) {
    press(">");
    press("a");
    labels.push(host.querySelector(".hub__section--projectCard .hub__heading .hub__add").textContent);
  }
  assertEqual(calls.splice(0).join(), "add decisions 2,add people 2,add notes 2,add files 2,add meetings 2,add questions 2");
  assertEqual(labels.join(), "+ Decision,+ Person,+ New Note,+ Add File,+ Meeting,+ Question");
  press("<");
  press("<");
  assertEqual(chosenOf(host, "projectCard"), "files", "Questions < Meetings < Files");
  press("m");
  assertEqual(calls.join(), "menu files 2", "m on Files: its ··· menu");
}));

test("tabbed cards: a trashed decision leaves its tab and its count; restored, it is back", () => withDashboard(({ host, make }) => {
  localStorage.setItem(FOLDS_KEY, JSON.stringify({ "tab:2:projectCard": "latestDecisions" }));
  const hub = make();
  hub.show(ctx(), 2);
  const decisions = () => tabsOf(host, "projectCard")[2].title;
  assertEqual(decisions(), "Decisions · 2");
  hub.show(ctx({ tree: new NoteTree(NOTES.filter((note) => note.id !== 31)) }), 2);
  assertEqual(decisions(), "Decisions · 1");
  assertEqual([...host.querySelectorAll(".hub__section--projectCard .hub__title")].map((node) => node.textContent).join(), "Use Postgres");
  hub.show(ctx(), 2);
  assertEqual(decisions(), "Decisions · 2", "restored");
}));

test("tabbed cards: z on the heading folds the whole card, remembered per kind; a folded card doesn't step", () => withDashboard(({ host, make }) => {
  const hub = make();
  hub.show(ctx(), 2);
  hub.focus();
  // From the Phases strip down to Tasks, then across to the card.
  press("j");
  press("l");
  press("z");
  assertEqual(JSON.parse(localStorage.getItem(FOLDS_KEY))["project:projectCard"], true);
  assertTrue(host.querySelector(".hub__section--projectCard").classList.contains("hub__section--folded"));
  press(">");
  assertEqual(chosenOf(host, "projectCard"), "projectQuestions", "folded: < > do nothing");
  press("z");
  assertTrue(!host.querySelector(".hub__section--projectCard").classList.contains("hub__section--folded"));
}));

test("tabbed cards: selectNote finds only the chosen tab's rows", () => withDashboard(({ make }) => {
  const hub = make();
  hub.show(ctx(), 2);
  assertEqual(hub.selectNote(5), false, "Budget is in Notes, not the chosen tab");
  localStorage.setItem(FOLDS_KEY, JSON.stringify({ "tab:2:projectCard": "notes" }));
  const again = make();
  again.show(ctx(), 2);
  assertEqual(again.selectNote(5), true);
}));

test("tabbed cards: an area: Projects and Portfolio over Tasks and one card; Status icon only; + Add Project on Projects alone", () => withDashboard(({ host, calls, make }) => {
  const hub = make();
  hub.show(ctx(), 1);
  assertEqual(tabsOf(host, "areaProjects").map((tab) => tab.title).join("|"), "Projects · 1|Portfolio");
  const portfolio = tabsOf(host, "areaProjects")[1];
  assertTrue(!portfolio.classList.contains("task-tabs__tab--empty") && !portfolio.querySelector(".badge"), "no count: the icon alone, never faint");
  assertEqual(chosenOf(host, "areaProjects"), "projects");
  const wide = host.querySelector(".hub__lane--wide .hub__section--areaProjects");
  assertTrue(wide.querySelector(".hub__columns") && !wide.classList.contains("hub__section--main"), "the table's columns; capped, not the main card");
  assertEqual(wide.querySelector(".hub__heading .hub__add").textContent, "+ Add Project");
  portfolio.click();
  assertEqual(host.querySelector(".hub__section--areaProjects .hub__heading .hub__add"), null, "Portfolio adds nothing");
  assertEqual(host.querySelector(".hub__lane--act").children.length, 1, "Tasks alone on the left");
  assertEqual(tabsOf(host, "areaCard").map((tab) => tab.title).join("|"),
    "Meetings · 4|Status|Questions · 1|Decisions · 1|People · 0|Notes · 0|Files · 0");
  assertEqual(chosenOf(host, "areaCard"), "questions", "an open question: Questions");
  assertEqual([...host.querySelectorAll(".hub__section--areaCard .hub__row")].map((row) => row.classList.contains("hub__row--muted")).join(),
    "false,true", "open first, answered muted after");
  tabsOf(host, "areaCard")[1].click();
  const status = host.querySelector(".hub__section--areaCard");
  assertEqual([...status.querySelectorAll(".hub__subheading-label")].map((node) => node.textContent).join(), "Weekly Digest");
  assertTrue(status.querySelector(".hub__row--box") && status.querySelector(".hub__pre"), "the newest status boxed, then the digest");
  status.querySelector(".hub__pre").closest("[role=option]").click();
  status.querySelector(".hub__heading .hub__add").click();
  assertEqual(calls.join(), "add digest 1,add where 1", "Enter on the digest copies it; + Log Status logs one");
  assertTrue(!host.querySelector(".hub__empties"), "no Nothing yet line");
}));

test("tabbed cards: a phase with nothing in it shows Tasks, Milestones and its card, each with its own empty line", () => withDashboard(({ host, make }) => {
  make().show(ctx(), 7);
  assertTrue(!host.querySelector(".hub__empties"), "no Nothing yet line");
  assertEqual([...host.querySelectorAll(".hub__lane--act > .hub__section")].map((node) => node.querySelector(".hub__empty")?.textContent).join("|"),
    "No tasks in this phase yet|No milestones in this phase yet");
  assertEqual(tabsOf(host, "phaseCard").map((tab) => tab.title).join("|"), "Meetings · 0|Decisions · 0|Questions · 0|Files · 0");
  assertEqual(chosenOf(host, "phaseCard"), "phaseDecisions", "no open question: Decisions");
  assertEqual(host.querySelector(".hub__section--phaseCard .hub__empty").textContent, "No decisions yet");
}));

test("tabbed cards: the note window keeps its sections, with no tabbed card", () => withDashboard(({ host }) => {
  const page = host.parentElement;
  const hub = new HubPage({ page, line: document.createElement("div"), section: host, onOpen() {}, onLeave() {} });
  hub.show(ctx(), 2);
  assertEqual(sectionsFor({ kind: "project" }).map((each) => each.key).join(), "plan,tasks,questions,decisions,meetings,files,notes,people");
  assertEqual(host.querySelector(".hub__section--card"), null);
  assertTrue(host.querySelector(".hub__section--questions, .hub__empties"), "its Questions as before");
}));
