// Pages open at the top (spec 047): a page gone to opens at its top, Back returns to where it
// was left, a redraw keeps the scroll, and only a move by a key or a click brings the cursor's
// row into view.
import { OWN_SCROLL_VIEWS, ScrollMemory, storedScroll } from "../../static/js/layout/scroll-memory.js";
import { PageHistory } from "../../static/js/layout/page-history.js";
import { HubPanel } from "../../static/js/hubs/hub-panel.js";
import { GanttView } from "../../static/js/gantt/gantt-view.js";
import { ListPage } from "../../static/js/pages/list-page.js";
import { NotesApp } from "../../static/js/notes/app.js";
import { countingReveals } from "./reveals.js";
import { assertEqual, assertTrue, test } from "./harness.js";

// A tab's history: entries, the one shown, popstate at once on Back and Forward.
function tabHistory() {
  const tab = {
    entries: [{ state: null, url: "/" }],
    index: 0,
    onPop: () => {},
    get state() { return tab.entries[tab.index].state; },
    get url() { return tab.entries[tab.index].url; },
    pushState(state, _title, url) {
      tab.entries = [...tab.entries.slice(0, tab.index + 1), { state: structuredClone(state), url }];
      tab.index += 1;
    },
    replaceState(state, _title, url = tab.url) {
      tab.entries[tab.index] = { state: structuredClone(state), url };
    },
    go(by) {
      const next = tab.index + by;
      if (next < 0 || next >= tab.entries.length) return;
      tab.index = next;
      tab.onPop();
    },
    fragment(hash) {
      tab.pushState(null, "", `${tab.url.split("#")[0]}${hash}`);
      tab.onPop();
    },
  };
  return tab;
}

// The app as far as the scroll goes: its scroller, and a draw after each page change.
function scrolledApp() {
  const tab = tabHistory();
  const page = { top: 0 };
  const history = new PageHistory(tab, null, { timers: { setTimeout: () => 0, clearTimeout() {} },
    where: () => tab.url, scrollTop: () => page.top });
  const draw = (how = {}) => {
    const top = history.scrollToPlace(tab.url, how);
    if (top !== null) page.top = top;
  };
  tab.onPop = () => {
    history.popped();
    // The draws on the way (the dashboard under a page) place nothing; the last one does.
    draw();
    draw();
    draw({ landing: true });
    history.landed();
  };
  const go = (url) => {
    history.pushState({}, "", url);
    draw();
  };
  draw();
  return { tab, page, history, draw, go };
}

test("scroll memory: a page gone to opens at the top; a redraw of the page shown keeps its scroll", () => {
  const scrolls = new ScrollMemory();
  assertEqual(scrolls.drawn("0|/"), 0, "the first page drawn: at the top");
  assertEqual(scrolls.drawn("0|/"), null, "drawn again: the scroll is left be");
  scrolls.leave(0, 400);
  scrolls.arrive(1, {}, "on");
  assertEqual(scrolls.drawn("1|/?people"), 0, "a push: the top");
  scrolls.arrive(0, {}, "back");
  assertEqual(scrolls.drawn("0|/"), 400, "Back: where it was left");
  assertEqual(scrolls.drawn("0|/?home"), 0, "the address replaced in place: the top");
});

test("scroll memory: Live keeps its own scroll, on a push and on Back; the other pages do not", () => {
  assertTrue(OWN_SCROLL_VIEWS.has("live"), "Live places its own scroll");
  const scrolls = new ScrollMemory();
  scrolls.drawn("0|/");
  scrolls.leave(0, 300);
  scrolls.arrive(1, {}, "on");
  assertEqual(scrolls.drawn("1|/?live", "live"), null, "gn: left alone, not the top");
  assertEqual(scrolls.drawn("1|/?live", "live"), null, "a redraw of Live: left alone");
  scrolls.leave(1, 900);
  scrolls.arrive(2, {}, "on");
  assertEqual(scrolls.drawn("2|/?people", "people"), 0, "a page from Live: the top");
  scrolls.arrive(1, { scroll: 900 }, "back");
  assertEqual(scrolls.drawn("1|/?live", "live"), null, "Back to Live: no stored value restored");
  scrolls.arrive(0, {}, "back");
  assertEqual(scrolls.drawn("0|/"), 300, "Back from Live: the page before it returns where it was left");
});

test("page scroll: Live opened by a push or by Back is left where it scrolled itself", () => {
  const { tab, page, history } = scrolledApp();
  // Each draw names the view shown, as NotesApp.placeScroll does.
  const draw = (view, how = {}) => {
    const top = history.scrollToPlace(tab.url, { ...how, view });
    if (top !== null) page.top = top;
  };
  tab.onPop = () => {
    history.popped();
    draw(tab.url.includes("live") ? "live" : null, { landing: true });
    history.landed();
  };
  page.top = 200;
  history.pushState({}, "", "/?live");
  page.top = 700; // Live's first draw scrolled to the caret
  draw("live");
  assertEqual(page.top, 700, "gn: Live's own scroll, not the top");
  history.pushState({}, "", "/?people");
  draw("people");
  assertEqual(page.top, 0, "a page from Live opens at the top");
  page.top = 50;
  assertTrue(history.goBack(), "H");
  assertEqual(page.top, 50, "Back to Live: no stored value restored");
  assertTrue(history.goBack(), "H");
  assertEqual(page.top, 200, "Back past Live: the first page returns where it was left");
});

test("scroll memory: a \"#\" link leaves the browser's scroll; Back with only the entry's state uses it", () => {
  const scrolls = new ScrollMemory();
  scrolls.drawn("0|/");
  scrolls.arrive(1, null, "hash");
  assertEqual(scrolls.drawn("1|/#fn1"), null, "a footnote link: the browser scrolled to it");
  scrolls.arrive(4, { scroll: 250 }, "back");
  assertEqual(scrolls.drawn("4|/"), 250, "after a reload of the tab's script: the entry's own scroll");
  assertEqual(storedScroll({ scroll: -3 }), 0);
  assertEqual(storedScroll({}), null);
});

test("page scroll: the entry left keeps its scroll; Back returns there, Forward opens at the top", () => {
  const { tab, page, history, go } = scrolledApp();
  page.top = 300;
  go("/?note=2");
  assertEqual(tab.entries[0].state.scroll, 300, "the entry left has its scroll in its state");
  assertEqual(page.top, 0, "the page gone to: at the top");
  page.top = 120;
  assertTrue(history.goBack(), "H");
  assertEqual(page.top, 300, "Back: where the first page was left");
  assertTrue(history.goForward(), "L");
  assertEqual(page.top, 0, "Forward: at the top, not where it was left");
});

test("page scroll: a page opened again by a link opens at the top, not where it was before", () => {
  const { page, go } = scrolledApp();
  go("/?note=2");
  page.top = 500;
  go("/?note=3");
  go("/?note=2");
  assertEqual(page.top, 0, "visited before, reached by a link: the top");
});

test("page scroll: the browser's own Back keeps the latest scroll of the page it returns to", () => {
  const { tab, page, history, go } = scrolledApp();
  page.top = 100;
  go("/?people");
  history.goBack();
  page.top = 700;
  history.goForward();
  // Back pressed in the browser: the app is told only by popstate, the page still on screen.
  tab.go(-1);
  assertEqual(page.top, 700, "the scroll it was left at last, not the first time");
});

test("page scroll: a \"#\" link on a page leaves the scroll the browser gave it", () => {
  const { tab, page } = scrolledApp();
  page.top = 640;
  tab.fragment("#fn1");
  assertEqual(page.top, 640);
});

test("page scroll: no scroller given, no scroll is written in the entries", () => {
  const tab = tabHistory();
  const history = new PageHistory(tab, null, { where: () => tab.url });
  history.pushState({}, "", "/?people");
  assertEqual(tab.entries[0].state.scroll, undefined);
});

const section = (key, ...titles) => ({ key, label: key, detail: "", folded: false,
  rows: titles.map((title) => ({ id: `${key}-${title}`, title, actions: [] })),
  empty: "", add: null, addPlain: false, menu: null, more: 0, footer: null, history: null });

test("hub panel: its first draw and a redraw never scroll to the cursor; a key's move does", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    countingReveals((reveals) => {
      const panel = new HubPanel(root, { onRow() {}, onToggle() {}, onMore() {}, onAdd() {}, onRowAction() {} });
      const layout = [section("notes", "One", "Two", "Three")];
      panel.draw(layout);
      panel.draw(layout);
      assertEqual(reveals(), 0, "drawn twice: no scroll");
      panel.perform("next");
      assertEqual(reveals(), 1, "j: the row comes into view");
      panel.selectNote("notes-Three");
      assertEqual(reveals(), 1, "the app putting the cursor on a note: no scroll");
    });
  } finally {
    root.remove();
  }
});

test("gantt: a draw never scrolls to the cursor; j does", () => {
  const root = document.createElement("div");
  document.body.append(root);
  try {
    countingReveals((reveals) => {
      const chart = new GanttView(root);
      const rows = [{ key: "a", label: "A", start: 0, end: 4, kind: "phase", marks: [] },
        { key: "b", label: "B", start: 5, end: 9, kind: "phase", marks: [] }];
      chart.draw({ rows, mode: "offsets" });
      assertEqual(reveals(), 0, "first draw: no scroll");
      chart.list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true }));
      assertEqual(reveals(), 1, "j: the row comes into view");
    });
  } finally {
    root.remove();
  }
});

test("page scroll: a scroll held before the page is hidden is the one the push keeps", () => {
  const { tab, page, history, go } = scrolledApp();
  page.top = 1200;
  history.holdScroll();
  // Hidden, the page leaves the shorter dashboard under it: the browser clamps the scroll.
  page.top = 0;
  go("/?note=2");
  assertEqual(tab.entries[0].state.scroll, 1200, "the page's own scroll, not the clamped one");
  history.goBack();
  assertEqual(page.top, 1200, "Back: where the page was left");
  page.top = 80;
  history.holdScroll();
  history.releaseScroll();
  page.top = 90;
  go("/?note=3");
  assertEqual(tab.entries[tab.index - 1].state.scroll, 90, "released: the push reads the scroll then");
});

test("page scroll: while Back is still drawing, no draw places the scroll; the landing one does", () => {
  const tab = tabHistory();
  const page = { top: 0 };
  const history = new PageHistory(tab, null, { timers: { setTimeout: () => 0, clearTimeout() {} },
    where: () => tab.url, scrollTop: () => page.top });
  history.scrollToPlace(tab.url);
  page.top = 400;
  history.pushState({}, "", "/?people");
  assertEqual(history.scrollToPlace(tab.url), 0, "a push: the top");
  tab.index -= 1;
  history.popped();
  assertEqual(history.scrollToPlace("/"), null, "a draw on the way: nothing placed");
  assertEqual(history.scrollToPlace("/"), null, "another: still nothing");
  assertEqual(history.scrollToPlace("/", { landing: true }), 400, "the landing draw: where Back returns to");
  history.landed();
  assertEqual(history.scrollToPlace("/"), null, "a redraw after it lands: the scroll left be");
});

// Pages whose content can come late (spec 053): a scroller cut down to each page's height,
// popstate at once, and the frame after a landing (the re-apply, then landed) run by hand.
function framedApp() {
  const tab = tabHistory();
  const heights = new Map(); // a page's URL -> the furthest it scrolls just now
  const scroller = { top: 0, set(top) { this.top = Math.min(top, heights.get(tab.url) ?? Infinity); } };
  const clock = { ms: 0 };
  const history = new PageHistory(tab, null, { timers: { setTimeout: () => 0, clearTimeout() {} },
    where: () => tab.url, scrollTop: () => scroller.top, now: () => clock.ms });
  const frames = [];
  tab.onPop = () => {
    history.popped();
    const top = history.scrollToPlace(tab.url, { landing: true });
    if (top !== null) scroller.set(top);
    frames.push(() => {
      if (top !== null) scroller.set(top);
      history.landed();
    });
  };
  const frame = () => { while (frames.length) frames.shift()(); };
  const go = (url) => {
    history.pushState({}, "", url);
    const top = history.scrollToPlace(tab.url);
    if (top !== null) scroller.set(top);
  };
  history.scrollToPlace(tab.url);
  // As main.js binds H and L: each waits for the page before it to land.
  const press = (key) => history.whenSettled(() => (key === "H" ? history.goBack() : history.goForward()));
  const threePages = () => {
    scroller.set(600);
    go("/?b");
    scroller.set(300);
    go("/?c");
  };
  return { tab, heights, scroller, history, frame, press, threePages, clock };
}

test("page scroll: H H over a page whose content comes late keeps that page's own scroll; L then opens it at the top", () => {
  const { tab, heights, scroller, history, frame, press, threePages } = framedApp();
  threePages();
  heights.set("/?b", 100); // B's data not drawn yet when Back reaches it: its scroll is cut short
  press("H");
  press("H");
  assertEqual(scroller.top, 100, "B landed clamped; the second H waits for the frame");
  frame();
  assertEqual(tab.url, "/", "both H done");
  assertEqual(scroller.top, 600, "A where it was left");
  assertEqual(history.scrolls.left.get(1), 300, "B keeps its own scroll, not the clamped one");
  assertEqual(tab.entries[1].state.scroll, 300, "in its entry too");
  heights.delete("/?b");
  press("L");
  frame();
  assertEqual(scroller.top, 0, "L: B opens at the top (spec 047)");
  press("H");
  frame();
  assertEqual(scroller.top, 600, "H: A still where it was left");
});

test("page scroll: L L over a page keeps the scroll it was left at; Back to it returns there", () => {
  const { tab, scroller, history, frame, press, threePages } = framedApp();
  threePages();
  press("H");
  press("H");
  frame();
  press("L");
  press("L");
  frame();
  assertEqual(tab.url, "/?c", "both L done");
  assertEqual(scroller.top, 0, "C: at the top");
  assertEqual(history.scrolls.left.get(1), 300, "B passed through: its scroll, not A's or the top");
  assertEqual(history.scrolls.left.get(0), 600, "A's own");
  press("H");
  frame();
  assertEqual(scroller.top, 300, "Back: B where it was left");
});

test("page scroll: the browser's Back pressed twice before the page lands keeps the page in between's scroll", () => {
  const { tab, heights, scroller, history, frame, threePages } = framedApp();
  threePages();
  heights.set("/?b", 100);
  tab.go(-1);
  tab.go(-1);
  frame();
  assertEqual(scroller.top, 600, "A where it was left");
  assertEqual(history.scrolls.left.get(1), 300, "B's own scroll, read from no scroller the browser moved");
});

test("page scroll: the browser's Forward pressed twice quickly, each landing, keeps the page in between's scroll", () => {
  const { tab, scroller, history, frame, threePages, clock } = framedApp();
  threePages();
  tab.go(-1);
  tab.go(-1);
  frame();
  assertEqual(scroller.top, 600, "A where it was left");
  tab.go(1);
  frame();
  assertEqual(scroller.top, 0, "B: at the top (Forward)");
  clock.ms += 150; // the second click: B has landed, nothing waited for it
  tab.go(1);
  frame();
  assertEqual(tab.url, "/?c", "on C");
  assertEqual(history.scrolls.left.get(1), 300, "B passed through: its own scroll, not the top");
  clock.ms += 2000;
  tab.go(-1);
  frame();
  assertEqual(scroller.top, 300, "Back: B where it was left");
});

test("page scroll: the browser's Forward pressed again only after a while stores the live scroll", () => {
  const { tab, history, frame, threePages, clock } = framedApp();
  threePages();
  tab.go(-1);
  frame();
  clock.ms += 2000;
  tab.go(-1);
  frame();
  clock.ms += 2000;
  tab.go(1);
  frame();
  clock.ms += 2000; // read at the top for long enough: that is where B was left
  tab.go(1);
  frame();
  assertEqual(history.scrolls.left.get(1), 0, "B left at the top: the live scroll");
});

test("page scroll: a slow H stores the live scroll, even of a page that landed clamped once it is moved", () => {
  const { heights, scroller, history, frame, press, threePages } = framedApp();
  threePages();
  press("H");
  frame();
  assertEqual(scroller.top, 300, "B where it was left");
  scroller.set(450); // scrolled by hand
  press("H");
  frame();
  assertEqual(history.scrolls.left.get(1), 450, "the live scroll");
  press("L");
  frame();
  scroller.set(200);
  press("L");
  frame();
  assertEqual(history.scrolls.left.get(1), 200, "Forward onto it, then scrolled: the live scroll");
  heights.set("/?b", 100);
  press("H");
  frame();
  assertEqual(scroller.top, 100, "landed clamped");
  press("H");
  frame();
  assertEqual(history.scrolls.left.get(1), 200, "left unmoved: the scroll it was to open at");
  heights.delete("/?b");
  press("L");
  frame();
  scroller.set(50);
  press("H");
  frame();
  assertEqual(history.scrolls.left.get(1), 50, "moved by hand: the live scroll");
});

// NotesApp as far as Back and its scroll go: its draws call placeScroll as redraw() does.
function poppingApp({ middleDraws }) {
  const tab = tabHistory();
  const scroller = { scrollTop: 0 };
  const history = new PageHistory(tab, null, { timers: { setTimeout: () => 0, clearTimeout() {} },
    where: () => tab.url, scrollTop: () => scroller.scrollTop });
  const app = { history, scroller, location: { get search() { return tab.url; } },
    clearStatus() {}, guard() {} };
  app.placeScroll = NotesApp.prototype.placeScroll;
  app.onPopState = NotesApp.prototype.onPopState;
  app.openFromUrl = async () => {
    for (let draw = 0; draw < middleDraws; draw += 1) {
      app.placeScroll();
      // The dashboard under the page, shorter: the browser clamps the scroll.
      scroller.scrollTop = Math.min(scroller.scrollTop, 30);
    }
  };
  return { tab, scroller, history, app };
}

test("notes app: Back places the scroll once its entry is drawn in full, not on the draws on the way", async () => {
  const { tab, scroller, history, app } = poppingApp({ middleDraws: 2 });
  app.placeScroll();
  scroller.scrollTop = 900;
  history.pushState({}, "", "/?people");
  app.placeScroll();
  assertEqual(scroller.scrollTop, 0, "the page gone to: at the top");
  tab.index -= 1;
  await app.onPopState();
  assertEqual(scroller.scrollTop, 900, "Back: where it was left, placed once drawn");
  assertTrue(!history.drawing, "landed");
  app.placeScroll();
  assertEqual(scroller.scrollTop, 900, "a redraw after: the scroll left be");
});

test("notes app: a key that waited for Back runs after the frame that re-applies the scroll", async () => {
  const { tab, scroller, history, app } = poppingApp({ middleDraws: 0 });
  const frames = [];
  const realFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  try {
    app.placeScroll();
    scroller.scrollTop = 900;
    history.pushState({}, "", "/?people");
    app.placeScroll();
    tab.index -= 1;
    const ran = [];
    const drawn = app.onPopState();
    history.whenSettled(() => ran.push("H"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assertEqual(scroller.scrollTop, 900, "placed on landing");
    assertEqual(ran.length, 0, "not in the landing's tick");
    while (frames.length) frames.shift()();
    await drawn;
    assertEqual(ran.join(), "H", "after the frame");
  } finally {
    globalThis.requestAnimationFrame = realFrame;
  }
});

test("notes app: leaving a page for the dashboard keeps the page's scroll from before it was hidden", async () => {
  const tab = tabHistory();
  const scroller = { scrollTop: 0 };
  const history = new PageHistory(tab, null, { where: () => tab.url, scrollTop: () => scroller.scrollTop });
  const app = { role: "main", currentId: "under", history, filesApi: null, tree: null,
    isDashboard: () => true, redraw() {}, focusNote() {},
    views: { shown: "home", hide() { this.shown = null; scroller.scrollTop = 0; } },
    async switchTo(id) {
      history.pushState({}, "", `/?note=${id}`);
      return true;
    } };
  app.openLeaving = NotesApp.prototype.openLeaving;
  scroller.scrollTop = 1200;
  await NotesApp.prototype.open.call(app, "project", { history: "push" });
  assertEqual(tab.entries[0].state.scroll, 1200, "Today's scroll, not the one the dashboard clamped");
  assertEqual(history.held, null, "nothing held after the open");
});

const listSpec = (rows) => ({ name: "sample", heading: "Sample", filters: [], search: { key: "q", label: "Search" },
  options: () => ({}), rows: () => rows, cells: (row) => [["sample", row.title]], empty: "None",
  onOpen() {}, onLeave() {} });

test("list page: its first draw and a redraw never scroll to the cursor; j and a filter do", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    countingReveals((reveals) => {
      const page = new ListPage(root, listSpec([{ id: 1, title: "One" }, { id: 2, title: "Two" }]));
      page.show({});
      page.show({});
      assertEqual(reveals(), 0, "drawn twice: no scroll");
      page.list.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true, cancelable: true }));
      assertEqual(reveals(), 1, "j: the row comes into view");
      page.setFilter("q", "o");
      assertEqual(reveals(), 2, "a filter: the first row comes into view");
    });
  } finally {
    root.remove();
  }
});

test("list page: its list scrolls in its own box, and comes back to its top when the page is entered", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const rows = Array.from({ length: 60 }, (_, index) => ({ id: index + 1, title: `Row ${index + 1}` }));
    const page = new ListPage(root, listSpec(rows));
    Object.assign(page.list.style, { height: "100px", overflow: "auto", display: "block" });
    page.show({});
    page.list.scrollTop = 400;
    assertTrue(page.list.scrollTop > 0, "the list scrolled");
    page.show({});
    assertTrue(page.list.scrollTop > 0, "a redraw keeps the list's scroll");
    page.enter();
    assertEqual(page.list.scrollTop, 0, "entered again: at the top");
  } finally {
    root.remove();
  }
});

test("list page: entered again, the cursor is back on the first row with the list at its top", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const rows = Array.from({ length: 60 }, (_, index) => ({ id: index + 1, title: `Row ${index + 1}` }));
    const page = new ListPage(root, listSpec(rows));
    Object.assign(page.list.style, { height: "100px", overflow: "auto", display: "block" });
    page.enter({ step: 1 });
    page.show({});
    for (let index = 0; index < 25; index += 1) page.moveTo(page.active + 1);
    assertTrue(page.list.scrollTop > 0, "the cursor's moves scrolled the list");
    page.enter({ step: 3 });
    page.show({});
    assertEqual(page.list.scrollTop, 0, "gone to again: at the top");
    assertEqual(page.active, 0, "the cursor on the first row, in view");
    assertEqual(page.list.getAttribute("aria-activedescendant"), "sample-row-0");
  } finally {
    root.remove();
  }
});

test("list page: Back returns the list to where it was left at that step, the cursor with it", () => {
  const root = document.createElement("section");
  document.body.append(root);
  try {
    const rows = Array.from({ length: 60 }, (_, index) => ({ id: index + 1, title: `Row ${index + 1}` }));
    const page = new ListPage(root, listSpec(rows));
    Object.assign(page.list.style, { height: "100px", overflow: "auto", display: "block" });
    page.enter({ step: 1 });
    page.show({});
    for (let index = 0; index < 25; index += 1) page.moveTo(page.active + 1);
    page.list.dispatchEvent(new Event("scroll"));
    const left = page.list.scrollTop;
    assertTrue(left > 0, "the list scrolled");
    // A person opened (the page hidden), then Back: the list is redrawn where it was.
    root.hidden = true;
    page.list.scrollTop = 0;
    root.hidden = false;
    page.enter({ back: true, step: 1 });
    page.show({});
    assertEqual(page.list.scrollTop, left, "Back: the list where it was left");
    assertEqual(page.active, 25, "the cursor where it was");
    // A step never seen (a reload): Back shows the cursor's row.
    page.list.scrollTop = 0;
    page.enter({ back: true, step: 7 });
    page.show({});
    assertTrue(page.list.scrollTop > 0, "unknown step: the cursor's row comes into view");
  } finally {
    root.remove();
  }
});

test("page views: a page entered on Back is told so, with its step; a push is not", async () => {
  const { PageViews } = await import("../../static/js/notes/page-views.js");
  const main = document.createElement("main");
  const entered = [];
  const people = { section: document.createElement("section"), show() {}, focus() {}, enter: (how) => entered.push(how) };
  const history = { state: null, step: 4, arrival: "back", pushState() {}, replaceState() {}, go() { return false; } };
  const views = new PageViews({ main, pages: { people }, history, noteUrl: () => "/?note=1" });
  views.show("people", "none");
  assertEqual(JSON.stringify(entered[0]), JSON.stringify({ back: true, step: 4 }));
  views.hide();
  history.arrival = "on";
  views.show("people", "push");
  assertEqual(entered[1].back, false, "a push: not Back");
});

test("time page: shown (its tab or its page), its own scroller is back at the top", async () => {
  const { TimePage } = await import("../../static/js/timesheet/time-page.js");
  const root = document.createElement("div");
  const bar = document.createElement("div");
  const main = document.createElement("div");
  Object.assign(main.style, { height: "100px", overflow: "auto" });
  root.append(bar, main);
  document.body.append(root);
  try {
    const api = { week: async () => ({ days: [], rows: [], totals: [], total: 0, default_code: "",
      unbooked_hours: 0, warnings: [], pto: [], not_counted: [], details: {} }) };
    const page = new TimePage({ root, bar, main, api, changes: { listen() {} }, today: () => new Date(2026, 10, 25) });
    const tall = document.createElement("div");
    tall.style.height = "1000px";
    main.append(tall);
    main.scrollTop = 300;
    assertTrue(main.scrollTop > 0, "the timesheet scrolled");
    page.show();
    assertEqual(main.scrollTop, 0);
    await new Promise((resolve) => setTimeout(resolve, 0));
  } finally {
    root.remove();
  }
});
