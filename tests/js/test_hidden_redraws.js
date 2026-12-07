// No hidden redraws (spec 101): while a page covers the main window's dashboard, a redraw draws
// only the page; the dashboard is drawn when it shows again, and the first load onto a page
// never draws the one under it.
import { HubPanel } from "../../static/js/hubs/hub-panel.js";
import { NotesApp } from "../../static/js/notes/app.js";
import { PageViews } from "../../static/js/notes/page-views.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { People } from "../../static/js/people/people-model.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const NOTES = [
  { id: 2, parent_id: null, title: "Ada Park", kind: "person" },
  { id: 14, parent_id: null, title: "Northwind rollout", kind: "project" },
];

function page(log, key) {
  return { section: document.createElement("section"), focus() {}, show: () => log.push(`page ${key}`) };
}

// NotesApp's real redraw over stand-ins: what it draws goes into log.
function drawnApp({ role = "main", currentId = 14 } = {}) {
  const log = [];
  const tab = { state: null, step: 1, arrival: "on", pushState() {}, replaceState() {}, go() { return false; } };
  const app = Object.create(NotesApp.prototype);
  Object.assign(app, {
    role, tree: new NoteTree(NOTES), people: new People([]), meetings: new Meetings([]),
    records: undefined, trash: { entries: [] }, sessions: [], tasks: undefined, files: undefined,
    linkIndex: { links: { from: () => [], into: () => [] }, mentions: [] },
    linkTexts: { want: () => log.push("link texts") },
    templateLines: { load: () => new Map() }, templatesArea: null,
    session: { note: currentId === null ? null : { id: currentId, body: "" } }, crumbs: document.createElement("nav"), editor: {},
    events: new EventTarget(), history: tab, location: { search: "" },
    today: () => new Date(2026, 11, 6),
    hubPage: { show: (_ctx, id) => log.push(`dashboard ${id}`), focus() {} },
    drawContext() {}, markEmptyFields() {}, placeScroll() {},
  });
  const pages = role === "main" ? { live: page(log, "live"), home: page(log, "home") } : {};
  app.views = new PageViews({ main: document.createElement("main"), pages, history: tab, noteUrl: () => `/?note=${app.currentId}`,
    onDashboardShown: () => app.drawStaleDashboard() });
  return { app, log };
}

test("hidden redraws: a change while Live covers the dashboard draws only Live", () => {
  const { app, log } = drawnApp({ currentId: 2 });
  app.views.show("live", "push");
  app.redraw();
  assertEqual(log.join(), "page live", "no dashboard, no backlinks read for the person under Live");
  assertTrue(app.dashboardStale, "the dashboard is marked stale");
});

test("hidden redraws: the dashboard shown again is drawn once, before anything else", () => {
  const { app, log } = drawnApp();
  app.views.show("live", "push");
  app.redraw();
  log.length = 0;
  // Escape from Live: leave() then the app's redraw. The redraw draws it, not the hook too.
  app.leaveViewNow();
  assertEqual(log.filter((line) => line.startsWith("dashboard")).join(), "dashboard 14", "drawn once");
  assertTrue(!app.dashboardStale);
});

test("hidden redraws: a page leaving on its own draws the stale dashboard (the hook)", () => {
  const { app, log } = drawnApp();
  app.views.show("home", "push");
  app.redraw();
  log.length = 0;
  app.views.hide();
  assertEqual(log.join(), "dashboard 14");
  assertTrue(!app.dashboardStale);
  log.length = 0;
  app.views.show("home", "push");
  app.views.hide();
  assertEqual(log.join(), "", "nothing changed while covered: not drawn again");
});

test("hidden redraws: no hook from page to page, and none in the note window", () => {
  const { app, log } = drawnApp();
  app.views.show("home", "push");
  app.redraw();
  log.length = 0;
  app.views.show("live", "push");
  assertEqual(log.join(), "", "Today to Live draws no dashboard");
  const note = drawnApp({ role: "note" });
  note.app.redraw();
  assertEqual(note.log.join(), "dashboard 14", "the note window draws its sections as before");
});

test("hidden redraws: while a page is on its way (mainFromUrl) the dashboard waits", () => {
  const { app, log } = drawnApp();
  app.pageComing = "home";
  app.redraw();
  assertEqual(log.join(), "", "nothing under Today on the first load");
  app.views.hide();
  assertEqual(log.join(), "", "and the hook waits for the page too");
});

test("hidden redraws: the first load onto Today opens the note under it without drawing it", async () => {
  const { app, log } = drawnApp({ currentId: null });
  app.location = { search: "?note=14&home" };
  app.say = () => {};
  app.open = async (id) => {
    app.session.note = { id, body: "" };
    app.redraw();
    return true;
  };
  app.showView = (key, how) => {
    app.views.show(key, how);
    app.redraw();
  };
  await app.openFromUrl("replace");
  assertEqual(app.views.shown, "home");
  assertTrue(!log.some((line) => line.startsWith("dashboard")), `no dashboard drawn: ${log.join()}`);
  assertTrue(app.pageComing === null);
  log.length = 0;
  app.leaveViewNow();
  assertEqual(log.filter((line) => line.startsWith("dashboard")).join(), "dashboard 14", "drawn when it shows");
});

test("hidden redraws: the covering hook runs before data-view, once, as a page first covers", () => {
  const main = document.createElement("main");
  const seen = [];
  const tab = { state: null, pushState() {}, replaceState() {}, go() { return false; } };
  const views = new PageViews({ main, pages: { home: page([], "home"), live: page([], "live") }, history: tab,
    noteUrl: () => "/?note=14", onDashboardCovered: () => seen.push(main.dataset.view ?? "none") });
  views.show("home", "push");
  views.show("live", "push");
  views.hide();
  assertEqual(seen.join(), "none", "once, with the dashboard still uncovered");
});

// The page's CSS stops a card's rows scrolling while it covers them, which sets them back to 0.
test("hidden redraws: a card's deep scroll comes back with the dashboard, drawn again or not", () => {
  const panel = new HubPanel(document.createElement("section"), {});
  const box = () => {
    const rows = document.createElement("div");
    rows.className = "hub__rows";
    rows.dataset.section = "openTasks";
    rows.style.cssText = "height: 50px; overflow-y: auto";
    const tall = document.createElement("div");
    tall.style.height = "400px";
    rows.append(tall);
    return rows;
  };
  document.body.append(panel.list);
  try {
    panel.list.replaceChildren(box());
    panel.list.firstChild.scrollTop = 300;
    panel.holdScrolls();
    panel.list.firstChild.scrollTop = 0;
    panel.releaseScrolls();
    assertEqual(panel.list.firstChild.scrollTop, 300, "put back with no draw");
    panel.holdScrolls();
    // A stale draw on the way back builds the card anew.
    panel.list.replaceChildren(box());
    panel.releaseScrolls();
    assertEqual(panel.list.firstChild.scrollTop, 300, "put back after a draw");
    panel.holdScrolls();
    panel.reset();
    panel.list.replaceChildren(box());
    panel.releaseScrolls();
    assertEqual(panel.list.firstChild.scrollTop, 0, "another note's cards keep none");
  } finally {
    panel.list.remove();
  }
});

// Back from Today onto Live's step (mainFromUrl): the dashboard is uncovered only between the
// two pages, so the scrolls held when Live first covered it are kept, not read again off rows
// the page's CSS dropped.
test("hidden redraws: the held scrolls survive Back from Today onto Live", () => {
  const { app } = drawnApp();
  const calls = [];
  app.hubPage = { show() {}, focus() {}, holdScrolls: () => calls.push("hold"), releaseScrolls: () => calls.push("release") };
  app.views.onDashboardCovered = () => app.hubPage.holdScrolls();
  app.views.onDashboardShown = () => app.dashboardShown();
  app.views.show("live", "push");
  app.views.show("home", "push");
  app.pageComing = "live";
  app.views.hide();
  assertEqual(calls.join(), "hold", "not put back while Live is on its way");
  app.views.show("live", "none");
  app.pageComing = null;
  app.views.hide();
  assertEqual(calls.join(), "hold,hold,release", "held again (a no-op in the panel), put back when the dashboard really shows");
  const panel = new HubPanel(document.createElement("section"), {});
  panel.held = new Map([["openTasks", { top: 310 }]]);
  const kept = panel.held;
  panel.holdScrolls();
  assertTrue(panel.held === kept, "a second hold keeps the first one's scrolls");
});
