// 055: a person's Backlinks front and centre (static/js/notes/backlink-context.js, the
// personBacklinks section of static/js/hubs/hub-sections.js); since 088 the first tab of the
// right column's tabbed card, beside Notes and Together.
import { HubPage } from "../../static/js/hubs/hub-page.js";
import { HubPanel } from "../../static/js/hubs/hub-panel.js";
import { DASHBOARD_LAYOUT, HUB_SECTIONS, dashboardFor } from "../../static/js/hubs/hub-sections.js";
import { contextLine, kindLabel, linkLine } from "../../static/js/notes/backlink-context.js";
import { LinkTexts } from "../../static/js/notes/link-texts.js";
import { NotesApp } from "../../static/js/notes/app.js";
import { Links } from "../../static/js/notes/links.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { Records } from "../../static/js/records/records-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const at = (day) => `2026-11-${day}T12:00:00.000Z`;
const NOTES = [
  { id: 1, parent_id: null, title: "Customer portal v2", kind: "project", updated_at: at(20) },
  { id: 10, parent_id: null, title: "Ada Park", kind: "person", updated_at: at(20) },
  { id: 11, parent_id: null, title: "Bob Smith", kind: "person", updated_at: at(20) },
  { id: 20, parent_id: 1, title: "Kick-off", kind: "meeting", updated_at: at(23) },
  { id: 21, parent_id: 1, title: "Design review", kind: "meeting", updated_at: at(25) },
  { id: 22, parent_id: 1, title: "Launch plan", updated_at: at(24) },
];
const MENTIONS = [
  { id: 20, field: "body", line: 2, name: "Ada", context: "- @Ada owns the **rollout** dates\n  - and the comms" },
  { id: 20, field: "body", line: 5, name: "AdaPark", context: "- ask @AdaPark again" },
  { id: 21, field: "agenda", line: 0, name: "AdaPark", context: "1. [[Launch plan]] with @AdaPark" },
];
const LINKS = new Links([{ id: 22, targets: ["Ada Park"] }]);
// Objects and arrays compared by their JSON (the harness's assertEqual is Object.is).
const same = (actual, expected, message) => assertEqual(JSON.stringify(actual), JSON.stringify(expected), message);
const section = (key) => HUB_SECTIONS.find((each) => each.key === key);
const ctx = (more = {}) => ({ tree: new NoteTree(NOTES), people: new People([]), meetings: new Meetings([]), records: new Records(),
  links: LINKS, mentions: MENTIONS, today: new Date(2026, 10, 26), ...more });

test("backlink context: the mention's line as plain words, its marks and nested lines dropped", () => {
  assertEqual(contextLine("- @Ada owns the **rollout** dates\n  - and the comms"), "@Ada owns the rollout dates");
  assertEqual(contextLine("1. [[Launch plan]] with @AdaPark"), "Launch plan with @AdaPark");
  assertEqual(contextLine("- [ ] send [[Plan|the plan]] to `@Ada`"), "send the plan to @Ada");
  assertEqual(contextLine("## Notes for   @Ada"), "Notes for @Ada");
  assertEqual(contextLine("> see [the doc](docs/plan.md) @Ada"), "see the doc @Ada");
  assertEqual(contextLine(""), "");
});

test("backlink context: a long line is trimmed around the mention, cut at words", () => {
  const words = (n, word) => Array.from({ length: n }, () => word).join(" ");
  const line = `${words(30, "before")} @Ada said yes ${words(30, "after")}`;
  const trimmed = contextLine(line, { max: 60 });
  assertTrue(trimmed.startsWith("…") && trimmed.endsWith("…"), trimmed);
  assertTrue(trimmed.includes("@Ada said yes"), trimmed);
  assertTrue(trimmed.length <= 62, `${trimmed.length}`);
  assertTrue(!/\bbefor\b|\bafte\b/.test(trimmed), "no half words");
  const start = contextLine(`@Ada ${words(40, "word")}`, { max: 40 });
  assertTrue(start.startsWith("@Ada") && start.endsWith("…"), start);
});

test("backlink context: the kind word", () => {
  assertEqual(["meeting", "decision", "project", null, undefined].map((kind) => kindLabel({ kind })).join(), "Meeting,Decision,Project,Note,Note");
});

test("person backlinks: one row per note, newest first; kind · hub · day; the context line", () => {
  const person = new NoteTree(NOTES).get(10);
  const rows = section("personBacklinks").rows(ctx(), person);
  assertEqual(rows.map((row) => row.title).join(), "Design review,Launch plan,Kick-off");
  assertEqual(rows.map((row) => row.meta).join(" / "),
    "Meeting · Customer portal v2 · Wed 25 Nov / Note · Customer portal v2 · Tue 24 Nov / Meeting · Customer portal v2 · Mon 23 Nov");
  assertEqual(rows.map((row) => row.context).join(" / "), "Launch plan with @AdaPark / Links to Ada Park / @Ada owns the rollout dates");
  assertEqual(JSON.stringify(rows[0].at), '{"field":"agenda","line":0}', "Enter opens it at the mention");
  assertEqual(rows[2].at.line, 2, "a note's first mention");
  assertEqual(rows[1].at, undefined, "a link whose text is not in yet opens the note at the top");
  assertEqual(section("personBacklinks").caption, undefined, "no caption (spec 087)");
  assertEqual(section("personBacklinks").empty(person), "No notes link here yet.");
  assertEqual(section("personBacklinks").rows(ctx({ mentions: [], links: new Links() }), person).length, 0);
  assertTrue(!section("personBacklinks").folded, "unfolded");
});

test("person backlinks: the layout (088): the tabbed card's first tab, under To Raise", () => {
  assertEqual(DASHBOARD_LAYOUT.person.act.join(), "personTasks");
  const [raise, card] = dashboardFor({ kind: "person" }).know;
  assertEqual(raise.key, "raise");
  assertEqual(card.tabs.map((each) => each.key).join(), "personBacklinks,personNotes,together");
  assertTrue(!HUB_SECTIONS.some((each) => each.key === "togetherBacklinks" || each.key === "togetherArchived"), "no Backlinks or Archived under Together");
});

test("backlink context: a link's field, line and words, trimmed around it; none without the text", () => {
  const body = "# Vendors\n- see [[Bob Smith]]\n- Ask [[Ada Park#Topics|Ada]] about the **pricing** tiers";
  same(linkLine({ body }, ["Ada Park"]), { field: "body", line: 2, text: "Ask Ada about the pricing tiers" });
  same(linkLine({ body: "nothing here", agenda: "x\n1. [[ada park]] first" }, ["Ada Park"]),
    { field: "agenda", line: 1, text: "ada park first" }, "the agenda, case ignored");
  same(linkLine({ body: "a\n[[Ada Park]] once\n[[Ada Park]] twice" }, ["Ada Park"]),
    { field: "body", line: 1, text: "Ada Park once" }, "several lines: the first");
  same(linkLine({ body }, ["Carol"]), null);
  same(linkLine(undefined, ["Ada Park"]), null);
});

test("person backlinks: a link's row shows the line around it once its text is in", () => {
  const person = new NoteTree(NOTES).get(10);
  const linkTexts = { of: (id) => (id === 22 ? { body: "Ask [[Ada Park]] about the pricing tiers before Friday.", agenda: "" } : undefined) };
  const rows = section("personBacklinks").rows(ctx({ linkTexts }), person);
  assertEqual(rows.find((row) => row.id === 22).context, "Ask Ada Park about the pricing tiers before Friday.");
  same(rows.find((row) => row.id === 22).at, { field: "body", line: 0 }, "Enter opens it at the link's line");
});

test("person backlinks: a link row carries its line, a meeting's agenda link its field; the note window's section too", () => {
  const person = new NoteTree(NOTES).get(10);
  const links = new Links([{ id: 22, targets: ["Ada Park"] }, { id: 1, targets: ["Ada Park"] }]);
  const texts = { 22: { body: "intro\n\n- [[Ada Park]] owns it", agenda: "" }, 1: { body: "", agenda: "1. Pricing\n2. [[Ada Park]] on tiers" } };
  const linkTexts = { of: (id) => texts[id] };
  const rows = section("personBacklinks").rows(ctx({ links, linkTexts, mentions: [] }), person);
  same(rows.find((row) => row.id === 22).at, { field: "body", line: 2 });
  same(rows.find((row) => row.id === 1).at, { field: "agenda", line: 1 }, "a dashboard source carries its line too");
  const side = section("backlinks").rows(ctx({ links, linkTexts, mentions: [] }), person);
  same(side.find((row) => row.id === 22).at, { field: "body", line: 2 }, "the note window's Backlinks");
  same(side.find((row) => row.id === 1).at, { field: "agenda", line: 1 });
  const unloaded = section("backlinks").rows(ctx({ links, mentions: [] }), person);
  assertEqual(unloaded.find((row) => row.id === 22).at, undefined, "no text yet: the top");
});

test("open from a backlink: a dashboard source with a line opens in the note window there; without, the dashboard", async () => {
  const calls = [];
  const app = { role: "main", isDashboard: (id) => id === 1,
    openInNoteWindow: (id, at, options) => calls.push(["window", id, at, options]), open: async (id) => { calls.push(["open", id]); return false; } };
  await NotesApp.prototype.openFromHub.call(app, 1, { field: "body", line: 3 });
  same(calls.at(-1), ["window", 1, { field: "body", line: 3 }, { live: false }], "the main window stays where it is");
  await NotesApp.prototype.openFromHub.call(app, 22, { field: "agenda", line: 1 });
  same(calls.at(-1), ["window", 22, { field: "agenda", line: 1 }, undefined], "a plain note: as before");
  await NotesApp.prototype.openFromHub.call(app, 1, null);
  same(calls.at(-1), ["open", 1], "no line: the dashboard, as before");
});

test("open from a backlink: the note window's live message for a dashboard's line leaves the main window where it was", () => {
  const shown = [];
  const sent = [];
  const app = { quietLiveId: null, say() {}, tree: new NoteTree(NOTES), changes: { send: (message) => sent.push(message) },
    views: { pages: { live: {} } }, showView: (view) => shown.push(view) };
  // The note window already open: the main window sends it { type: "open" }.
  const opened = window.open;
  window.open = () => ({ focus() {}, location: { href: "http://127.0.0.1/note.html" } });
  try {
    NotesApp.prototype.openInNoteWindow.call(app, 1, { field: "body", line: 3 }, { live: false });
  } finally {
    window.open = opened;
  }
  same(sent.map((message) => [message.type, message.id]), [["open", 1]]);
  same(shown, [], "openInNoteWindow itself leaves the main window alone");
  NotesApp.prototype.noteWindowOpened.call(app, 1);
  same(shown, [], "Live stays down for the backlink's note");
  NotesApp.prototype.noteWindowOpened.call(app, 22);
  same(shown, ["live"], "a note opened in the note window afterwards brings Live up, as before");
});

test("open from a backlink: in the note window, the cursor goes to the line in its field (clamped by goToLine)", async () => {
  const went = [];
  const box = (name) => ({ goToLine: (line) => went.push([name, line]), focus() {} });
  const app = { role: "note", isDashboard: () => false, open: async () => true, editor: box("body"), agendaEditor: box("agenda"), agenda: { id: 20 } };
  await NotesApp.prototype.openFromHub.call(app, 20, { field: "agenda", line: 4 });
  await NotesApp.prototype.openFromHub.call(app, 20, { field: "body", line: 12 });
  same(went, [["agenda", 4], ["body", 12]]);
});

test("person backlinks: a meeting's meta line and order go by its own day, not its last change", () => {
  const person = new NoteTree(NOTES).get(10);
  const meetings = new Meetings([{ id: 20, day: "2026-11-26", time: "09:00", attendees: [] },
    { id: 21, day: "2026-11-21", time: "09:00", attendees: [] }]);
  const rows = section("personBacklinks").rows(ctx({ meetings }), person);
  assertEqual(rows.map((row) => row.title).join(), "Kick-off,Launch plan,Design review");
  assertEqual(rows[0].meta, "Meeting · Customer portal v2 · Thu 26 Nov");
  assertEqual(rows[2].meta, "Meeting · Customer portal v2 · Sat 21 Nov");
});

test("link texts: fetched once per change, then held; a failure is not asked again", async () => {
  const asked = [];
  let loads = 0;
  const texts = new LinkTexts({ get: async (id) => { asked.push(id); if (id === 2) throw new Error("gone"); return { body: `b${id}` }; },
    onLoad: () => { loads += 1; } });
  texts.want([{ id: 1, updated_at: "a" }, { id: 2, updated_at: "a" }]);
  texts.want([{ id: 1, updated_at: "a" }, { id: 2, updated_at: "a" }]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(asked.join(), "1,2");
  assertEqual(loads, 1);
  assertEqual(texts.of(1).body, "b1");
  assertEqual(texts.of(2), undefined);
  texts.want([{ id: 1, updated_at: "b" }]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(asked.join(), "1,2,1", "changed: fetched again");
});

test("link texts: a changed note keeps its last texts until the new ones arrive", async () => {
  let body = "old";
  let release = () => {};
  const texts = new LinkTexts({ get: (id) => new Promise((resolve) => { release = () => resolve({ id, body }); }) });
  texts.want([{ id: 1, updated_at: "a" }]);
  release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  body = "new";
  texts.want([{ id: 1, updated_at: "b" }]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(texts.of(1).body, "old", "while the change is fetched");
  release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assertEqual(texts.of(1).body, "new");
});

test("person page: the cursor stays on a link row when its line arrives", () => {
  const page = document.createElement("main");
  page.dataset.role = "main";
  const host = document.createElement("section");
  page.append(document.createElement("div"), host);
  document.body.append(page);
  const opened = [];
  try {
    const hub = new HubPage({ page, line: document.createElement("div"), section: host,
      onOpen: (id, where) => opened.push(`${id}${where ? `@${where.line}` : ""}`), onLeave() {}, dashboard: true });
    hub.show(ctx(), 10);
    hub.focus();
    const list = host.querySelector(".hub__list");
    const tab = () => list.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    while (!host.querySelector(".hub__section--personBacklinks [role=option][aria-selected=true]")) tab();
    press("j");
    assertTrue(activeText(host).startsWith("Launch plan"), `the link row: ${activeText(host)}`);
    const linkTexts = { of: (id) => (id === 22 ? { body: "# Plan\n- ask [[Ada Park]] for dates" } : undefined) };
    hub.show(ctx({ linkTexts }), 10);
    assertTrue(activeText(host).startsWith("Launch plan"), `still the link row: ${activeText(host)}`);
    press("Enter");
    assertEqual(opened.pop(), "22@1", "at the link's line");
  } finally {
    page.remove();
    localStorage.removeItem("paradigm.hub.folds");
  }
});

function withPage(body) {
  const page = document.createElement("main");
  page.dataset.role = "main";
  const line = document.createElement("div");
  const sectionNode = document.createElement("section");
  page.append(line, sectionNode);
  document.body.append(page);
  const opened = [];
  try {
    const hub = new HubPage({ page, line, section: sectionNode, onOpen: (id, where) => opened.push(`${id}${where ? `@${where.line}` : ""}`),
      onLeave: () => {}, tabActions: { add: () => {}, row: () => {}, command: () => {} }, renderSnippet: (text) => `<p>${text}</p>`,
      dashboard: true });
    hub.show(ctx({ body: { id: 10, text: "Likes short updates" } }), 10);
    body({ section: sectionNode, hub, opened });
  } finally {
    page.remove();
    localStorage.removeItem("paradigm.hub.folds");
  }
}

const activeText = (node) => node.querySelector("[role=option][aria-selected=true]")?.textContent ?? "";

test("person page: Backlinks, the tabbed card's first tab: its count, its rows and no caption; Together says Archived n", () => withPage(({ section: node }) => {
  const backlinks = node.querySelector(".hub__lane--know .hub__section--personCard.hub__section--personBacklinks");
  assertTrue(backlinks, "Backlinks in the right column's tabbed card, chosen");
  assertEqual([...backlinks.querySelectorAll(".hub__heading [role=tab]")].map((tab) => tab.title).join(), "Backlinks · 3,Notes,Together");
  const first = backlinks.querySelector(".hub__row");
  assertEqual(first.querySelector(".hub__title").textContent, "Design review");
  assertEqual(first.querySelector(".hub__meta").textContent, "Meeting · Customer portal v2 · Wed 25 Nov");
  assertEqual(first.querySelector(".hub__context").textContent, "Launch plan with @AdaPark");
  assertEqual(backlinks.querySelector(".hub__caption"), null, "no caption line under its rows (spec 087)");
  backlinks.querySelector("[data-tab=together]").click();
  const quiet = [...node.querySelectorAll(".hub__section--together .hub__row")].pop().textContent;
  assertEqual(quiet, "Archived 0");
}));

test("person page: Tab goes Tasks, To Raise, the tabbed card and round (spec 091); Enter on a backlink opens it; h to Tasks", () => withPage(({ section: node, hub, opened }) => {
  hub.focus();
  const list = node.querySelector(".hub__list");
  // person-cards.css's columns from 1100 px (the test page loads no CSS).
  Object.assign(list.style, { display: "grid", gridTemplateColumns: "200px 100px", alignItems: "start" });
  const tab = () => list.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
  assertTrue(node.querySelector(".hub__section--personTasks [role=option][aria-selected=true]"), `Tasks first: ${activeText(node)}`);
  tab();
  assertTrue(node.querySelector(".hub__section--raise [role=option][aria-selected=true]"), "Tab: To Raise");
  tab();
  assertTrue(activeText(node).startsWith("Design review"), `Backlinks' first row: ${activeText(node)}`);
  assertTrue(!tab(), "Tab is taken past the last card, not left to the browser");
  assertTrue(node.querySelector(".hub__section--personTasks [role=option][aria-selected=true]"), "Tab from the last card: Tasks again");
  list.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
  assertTrue(node.querySelector(".hub__section--personCard [role=option][aria-selected=true]"), "Shift+Tab from Tasks: the tabbed card");
  tab();
  tab();
  tab();
  press("Enter");
  assertEqual(opened.pop(), "21@0", "the note, at the mention");
  press("h");
  assertTrue(node.querySelector(".hub__section--personTasks [role=option][aria-selected=true]"), "h: Tasks");
}));

test("person backlinks: no captions; Together still counts what is archived (spec 087)", () => {
  const notes = [...NOTES, { id: 30, parent_id: null, title: "Old pilot", kind: "project", archived_at: at(10), updated_at: at(10) },
    { id: 31, parent_id: null, title: "Older pilot", kind: "project", archived_at: at(11), updated_at: at(11) }];
  const people = new People([{ id: 10, hubs: [{ hub_id: 1, role: "" }, { hub_id: 30, role: "" }, { hub_id: 31, role: "Lead" }] }]);
  const c = ctx({ tree: new NoteTree(notes), people });
  const person = c.tree.get(10);
  assertEqual(section("together").rows(c, person).at(-1).title, "Archived 2", "Together's line keeps the count");
  const open = section("together").rows({ ...c, revealed: true }, person);
  assertEqual(open.slice(-2).map((row) => row.title).join(), "Old pilot,Older pilot", "unfolded: the archived list under the line");
  assertTrue(open.slice(-2).every((row) => row.muted), "muted");
  assertEqual(open.slice(-2).map((row) => (row.actions ?? []).map((action) => action.label).join("+")).join(),
    "Role…+Remove,Role…+Remove", "unfolded hub rows keep Role… and Remove (spec 092)");
  assertEqual(section("personBacklinks").caption, undefined);
  assertEqual(section("waiting").caption, undefined);
  assertEqual(section("waiting").empty(person), "Nothing delegated.");
});

test("Together: x on an unfolded archived hub leaves the cursor on the next archived row, not Last Together (spec 092)", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const panel = new HubPanel(root, { onRow() {}, onToggle() {}, onAdd() {}, onRowAction() {} });
    // Last Together and the archived meeting under Archived open the same note (6).
    const rows = (hub) => [{ id: 6, idKey: "last", title: "Last Together", depth: 0 },
      { id: 10, title: "Meetings This Month", depth: 0, inert: true },
      { id: 10, title: "Archived 2", depth: 0, muted: true, reveal: true },
      ...(hub ? [{ id: 30, title: "Old pilot", depth: 0, muted: true }] : []),
      { id: 6, title: "Acme Sync", depth: 0, muted: true }];
    const draw = (hub) => panel.draw([{ key: "together", label: "Together", detail: "", folded: false, rows: rows(hub), empty: "", add: null, more: 0 }]);
    draw(true);
    const list = root.querySelector(".hub__list");
    const active = () => list.querySelector("[aria-selected=true]")?.querySelector(".hub__title")?.textContent ?? "";
    list.focus();
    while (active() !== "Old pilot") press("j");
    draw(false);
    assertEqual(active(), "Acme Sync", "the next archived row");
  } finally {
    root.remove();
  }
});

test("person dashboard: To Raise over one tabbed card in the right column; no caption on the dashboard either", () => {
  const page = document.createElement("main");
  const host = document.createElement("section");
  page.append(host);
  document.body.append(page);
  try {
    const hub = new HubPage({ page, line: document.createElement("div"), section: host, onOpen() {}, onLeave() {}, dashboard: true });
    hub.show(ctx(), 10);
    const know = host.querySelector(".hub__lane--know");
    assertEqual([...know.children].map((node) => node.className.split(" ")[1]).join(), "hub__section--raise,hub__section--personBacklinks");
    assertEqual(host.querySelector(".hub__caption"), null, "no card shows a caption line (spec 087)");
  } finally {
    page.remove();
  }
});
