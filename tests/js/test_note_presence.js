// Spec 110: the window layout at launch (windows/note-window.js mainWindowBox,
// placeMainOnFirstLoad), the windows' presence (windows/note-presence.js) and the notepad asked
// for at launch (windows/launch-layout.js). Spec 112: a busy notepad drops a late asked open.
import { NotesApp } from "../../static/js/notes/app.js";
import { startWindowLayout } from "../../static/js/windows/launch-layout.js";
import { Presence, announceWindow } from "../../static/js/windows/note-presence.js";
import { ACCEPT_MS, ANSWER_MS, isLate, mainWindowBox, noteWindowBox, openNoteWindow, placeMainOnFirstLoad, placeOnFirstLoad, showMainWindow,
  splitsScreen } from "../../static/js/windows/note-window.js";
import { assertEqual as same, assertTrue, test } from "./harness.js";

// Values compared as JSON: arrays and objects by what they hold.
const assertEqual = (actual, expected, message = "") => same(JSON.stringify(actual), JSON.stringify(expected), message);

/** A BroadcastChannel stand-in: each Changes made by bus() hears every other one, never itself. */
function makeBus() {
  const ends = [];
  return () => {
    const end = { handlers: [], sent: [],
      send(message) {
        end.sent.push(message);
        for (const other of ends) if (other !== end) for (const handler of other.handlers) handler(structuredClone(message));
      },
      listen(handler) { end.handlers.push(handler); } };
    ends.push(end);
    return end;
  };
}

/** setTimeout and clearTimeout held until run() fires what is still due. */
function fakeTimers() {
  const due = new Map();
  let next = 0;
  return {
    setTimeout(fn, ms) { next += 1; due.set(next, { fn, ms }); return next; },
    clearTimeout(id) { due.delete(id); },
    waits: () => [...due.values()].map((timer) => timer.ms),
    run() {
      const fns = [...due.values()].map((timer) => timer.fn);
      due.clear();
      for (const fn of fns) fn();
    },
  };
}

/** A window window.open hands back: blank until a URL is loaded, then that URL's ?search. */
function fakeOpened() {
  const loads = [];
  const opened = { closed: false, loads, focus() {}, moveTo() {}, resizeTo() {}, addEventListener() {},
    location: { href: "about:blank", search: "",
      replace(url) {
        loads.push(url);
        opened.location.href = url;
        opened.location.search = url.slice(url.indexOf("?"));
      } } };
  return opened;
}

/** Enough of a note window's NotesApp for its onMessage (spec 111): records what it opened. */
function noteApp(changes, windowId) {
  const app = { role: "note", windowId, changes, opened: [], tree: { has: () => true },
    refreshTree: async () => {}, openFromHub: async (id) => { app.opened.push(id); } };
  app.onMessage = NotesApp.prototype.onMessage;
  changes.listen((message) => app.onMessage(message));
  return app;
}

/** Runs fn with window.focus counted instead of done. */
async function countingFocus(fn) {
  const real = window.focus;
  let count = 0;
  window.focus = () => { count += 1; };
  try {
    await fn();
  } finally {
    window.focus = real;
  }
  return count;
}

/** Runs fn with Date.now reading clock.now, set by the test as it goes. */
async function withClock(clock, fn) {
  const real = Date.now;
  Date.now = () => clock.now;
  try {
    await fn();
  } finally {
    Date.now = real;
  }
}

function memoryStorage() {
  const stored = new Map();
  return { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key) };
}

function fakeWindow({ screen, app = true, storage = memoryStorage(), search = "", opener = null } = {}) {
  const moves = [];
  return { moves, opener, screen, sessionStorage: storage, devicePixelRatio: 1, outerWidth: 1000, innerWidth: 1000,
    locationbar: { visible: !app }, location: { search }, document: { readyState: "complete" },
    addEventListener() {}, moveTo: (x, y) => moves.push(["move", x, y]), resizeTo: (w, h) => moves.push(["size", w, h]) };
}

const SCREENS = {
  work: { availLeft: 0, availTop: 0, availWidth: 3840, availHeight: 1560 },
  big: { availLeft: 0, availTop: 0, availWidth: 5120, availHeight: 2112 },
  scaled: { availLeft: 0, availTop: 0, availWidth: 2560, availHeight: 1027 },
  ultrawide: { availLeft: 0, availTop: 0, availWidth: 3440, availHeight: 1400 },
};
const LAPTOP = { availLeft: 0, availTop: 0, availWidth: 1280, availHeight: 690 };

test("window layout: the main window's right edge meets the note window's left, full height", () => {
  for (const [name, screen] of Object.entries(SCREENS)) {
    for (const ratio of [1, 1.25, 1.5]) {
      const main = mainWindowBox(screen, "auto", { ratio });
      const note = noteWindowBox(screen, "auto", { ratio });
      assertEqual(main.left, 0, `${name} left`);
      assertEqual(main.left + main.width, note.left, `${name} at ${ratio}: no gap, no overlap`);
      assertEqual(main.height, screen.availHeight, `${name} full height`);
      assertTrue(Object.values(main).every(Number.isInteger), `${name} whole CSS px`);
    }
  }
  assertEqual(mainWindowBox(SCREENS.work), { left: 0, top: 0, width: 2560, height: 1560 });
  assertEqual(mainWindowBox(LAPTOP), { left: 0, top: 0, width: 1280, height: 690 });
  // The setting forces either.
  assertEqual(mainWindowBox(LAPTOP, "split").width, 853);
  assertEqual(mainWindowBox(SCREENS.work, "full"), { left: 0, top: 0, width: 3840, height: 1560 });
  assertEqual([splitsScreen(SCREENS.work), splitsScreen(LAPTOP), splitsScreen(LAPTOP, "split"), splitsScreen(SCREENS.work, "full")],
    [true, false, true, false]);
  // A screen left of the main one.
  assertEqual(mainWindowBox({ ...SCREENS.work, availLeft: -3840 }), { left: -3840, top: 0, width: 2560, height: 1560 });
});

test("window layout: an app window moves on its first load only; a tab never moves", () => {
  const storage = memoryStorage();
  const win = fakeWindow({ screen: SCREENS.work, storage });
  assertTrue(placeMainOnFirstLoad(win, { mode: "auto" }));
  assertEqual(win.moves, [["move", 0, 0], ["size", 2560, 1560], ["move", 0, 0]]);
  // Reloaded: the same session's mark, so a window moved by hand stays.
  const reloaded = fakeWindow({ screen: SCREENS.work, storage });
  assertEqual(placeMainOnFirstLoad(reloaded, { mode: "auto" }), false);
  assertEqual(reloaded.moves, []);
  const tab = fakeWindow({ screen: SCREENS.work, app: false });
  assertEqual(placeMainOnFirstLoad(tab, { mode: "auto" }), false);
  assertEqual(tab.moves, []);
  const laptop = fakeWindow({ screen: LAPTOP });
  placeMainOnFirstLoad(laptop, { mode: "auto" });
  assertEqual(laptop.moves, [["move", 0, 0], ["size", 1280, 690], ["move", 0, 0]]);
});

test("window layout: the notepad (no opener, notepad=1) places itself on its first load", () => {
  const notepad = fakeWindow({ screen: SCREENS.work, search: "?note=12&notepad=1" });
  assertTrue(placeOnFirstLoad(notepad, { mode: "auto" }));
  assertEqual(notepad.moves[0], ["move", 2560, 0]);
  const stray = fakeWindow({ screen: SCREENS.work, search: "?note=12" });
  assertEqual(placeOnFirstLoad(stray, { mode: "auto" }), false);
});

test("presence: here on load and when asked, gone on pagehide; two windows told apart", async () => {
  const bus = makeBus();
  const watcher = new Presence("note", bus()).ask();
  assertEqual(watcher.present, false);
  const listeners = {};
  const noteWin = { addEventListener: (type, handler) => { listeners[type] = handler; } };
  const noteChanges = bus();
  announceWindow("note", noteChanges, noteWin, { id: "a" });
  assertTrue(watcher.present, "announced on load");
  // A watcher started later asks, and the note window answers.
  const later = new Presence("note", bus()).ask();
  assertTrue(later.present, "answered the ask");
  announceWindow("note", bus(), { addEventListener() {} }, { id: "b" });
  listeners.pagehide();
  assertTrue(watcher.present, "the other one is still there");
  assertEqual(noteChanges.sent.at(-1), { type: "note-gone", from: "a" });
  // answered(): at once when there, else false after the wait.
  assertEqual(await watcher.answered(5), true);
  assertEqual(await new Presence("main", bus()).ask().answered(5), false);
});

test("presence: a note window this page didn't open gets the open message, not window.open", () => {
  const bus = makeBus();
  const changes = bus();
  const presence = new Presence("note", changes);
  let opens = 0;
  const win = { open: () => { opens += 1; return null; } };
  announceWindow("note", bus(), { addEventListener() {} }, { id: "notepad" });
  presence.ask();
  const timers = fakeTimers();
  assertTrue(openNoteWindow(7, { changes, presence, win, timers, screen: SCREENS.work, mode: "auto" }));
  assertEqual(opens, 0);
  const { ask, sent: when, ...sent } = changes.sent.at(-1);
  assertEqual(sent, { type: "open", to: "note", id: 7, at: null, target: "notepad" });
  assertTrue(typeof ask === "string" && ask.length > 0, "an ask id");
  assertTrue(typeof when === "number", "when it was sent (spec 112)");
});

test("presence: with no note window answering, window.open as before", () => {
  const changes = makeBus()();
  const presence = new Presence("note", changes);
  const calls = [];
  const opened = { closed: false, location: { href: "about:blank", replace: (url) => calls.push(["load", url]) },
    focus: () => calls.push(["focus"]), moveTo() {}, resizeTo() {} };
  const win = { open: (url, name) => { calls.push(["open", url, name]); return opened; } };
  assertTrue(openNoteWindow(7, { changes, presence, win, screen: SCREENS.work, mode: "auto" }));
  assertEqual(calls.length, 3);
  assertEqual([calls[0], calls[2]], [["open", "", "paradigm-note"], ["focus"]]);
  // Named in its URL, so the window it announces is known as this page's own (spec 111).
  assertTrue(/^\/note\.html\?note=7&win=[\w-]+$/.test(calls[1][1]), calls[1][1]);
  // Closed again: it no longer counts as this page's own note window.
  opened.closed = true;
});

test("presence: showMainWindow with no opener and a main window there opens none", () => {
  const bus = makeBus();
  const changes = bus();
  const presence = new Presence("main", changes);
  announceWindow("main", bus(), { addEventListener() {} }, { id: "main" });
  presence.ask();
  let opens = 0;
  const win = { opener: null, open: () => { opens += 1; return null; } };
  assertTrue(showMainWindow({ type: "view", key: "home" }, changes, { presence, win }));
  assertEqual(opens, 0);
  assertEqual(changes.sent.at(-1), { type: "view", key: "home", to: "main" });
  // No main window: one is opened, as before.
  const alone = new Presence("main", makeBus()());
  showMainWindow({ type: "view", key: "home" }, changes, { presence: alone, win });
  assertEqual(opens, 1);
});

test("launch: the notepad is asked for once, on a wide screen with no note window, in an app window", async () => {
  const calls = [];
  const api = { notepad: async () => { calls.push("notepad"); return { id: 12, opened: true }; } };
  const storage = memoryStorage();
  let bus = makeBus();
  assertTrue(await startWindowLayout(bus(), { win: fakeWindow({ screen: SCREENS.work, storage }), api, mode: "auto", wait: 5 }));
  assertEqual(calls.length, 1);
  // A reload: no place, no notepad.
  assertEqual(await startWindowLayout(bus(), { win: fakeWindow({ screen: SCREENS.work, storage }), api, mode: "auto", wait: 5 }), false);
  // A note window already there answers: none asked for.
  bus = makeBus();
  let hide = null;
  announceWindow("note", bus(), { addEventListener: (type, handler) => { if (type === "pagehide") hide = handler; } }, { id: "n" });
  assertEqual(await startWindowLayout(bus(), { win: fakeWindow({ screen: SCREENS.work }), api, mode: "auto", wait: 5 }), false);
  // Gone again, so the page's own watcher (watching("note")) doesn't hold a stale note window.
  hide();
  // A laptop, Whole Screen, or a normal tab: none.
  assertEqual(await startWindowLayout(makeBus()(), { win: fakeWindow({ screen: LAPTOP }), api, mode: "auto", wait: 5 }), false);
  assertEqual(await startWindowLayout(makeBus()(), { win: fakeWindow({ screen: SCREENS.work }), api, mode: "full", wait: 5 }), false);
  assertEqual(await startWindowLayout(makeBus()(), { win: fakeWindow({ screen: SCREENS.work, app: false }), api, mode: "auto", wait: 5 }), false);
  assertEqual(calls.length, 1);
  // The 429 within 10 s: no error, no notepad.
  const busy = { notepad: async () => { throw new Error("already opening"); } };
  assertEqual(await startWindowLayout(makeBus()(), { win: fakeWindow({ screen: SCREENS.work }), api: busy, mode: "auto", wait: 5 }), false);
});

test("notepad fixes: Dashboard or Home from the note window gives the main window the keyboard", async () => {
  const shown = [];
  const app = { role: "main", tree: { has: () => true }, views: { pages: { home: {} } },
    refreshTree: async () => {}, open: async (id) => { shown.push(["open", id]); },
    showView: (key) => { shown.push(["view", key]); } };
  app.onMessage = NotesApp.prototype.onMessage;
  const focused = await countingFocus(async () => {
    await app.onMessage({ type: "show", to: "main", id: 10 });
    await app.onMessage({ type: "view", to: "main", key: "home" });
  });
  assertEqual(shown, [["open", 10], ["view", "home"]]);
  assertEqual(focused, 2, "once for each, after the page is shown");
});

test("notepad fixes: a notepad that never answers is forgotten and a note window opened", () => {
  const bus = makeBus();
  const changes = bus();
  const presence = new Presence("note", changes);
  announceWindow("note", bus(), { addEventListener() {} }, { id: "pad" });
  presence.ask();
  // The browser refuses the popup: onBlocked says so.
  const timers = fakeTimers();
  let opens = 0;
  let blocked = 0;
  let shown = 0;
  const onOpened = () => { shown += 1; };
  const refused = { open: () => { opens += 1; return null; } };
  assertTrue(openNoteWindow(7, { changes, presence, win: refused, timers, onBlocked: () => { blocked += 1; },
    onOpened, screen: SCREENS.work, mode: "auto" }), "synchronous: true at once");
  assertEqual([opens, blocked, shown, timers.waits()], [0, 0, 0, [ANSWER_MS]], "nothing said before the wait ends");
  timers.run();
  assertEqual([opens, blocked, shown, presence.present], [1, 1, 0, false], "blocked: only the error");
  // Allowed: a note window, named in its URL.
  announceWindow("note", bus(), { addEventListener() {} }, { id: "pad" });
  const opened = fakeOpened();
  const win = { open: () => { opens += 1; return opened; } };
  assertTrue(openNoteWindow(7, { changes, presence, win, timers, onBlocked: () => { blocked += 1; },
    onOpened, screen: SCREENS.work, mode: "auto" }));
  assertEqual(shown, 0);
  timers.run();
  assertEqual([opens, blocked, shown, presence.has("pad")], [2, 1, 1, false]);
  assertTrue(opened.loads[0].startsWith("/note.html?note=7&win="), opened.loads[0]);
  opened.closed = true;
});

test("notepad fixes: a notepad that answers opened keeps the note; no window.open", async () => {
  const bus = makeBus();
  const changes = bus();
  const presence = new Presence("note", changes);
  const pad = noteApp(bus(), "pad");
  announceWindow("note", pad.changes, { addEventListener() {} }, { id: "pad" });
  presence.ask();
  const timers = fakeTimers();
  let opens = 0;
  let shown = 0;
  const win = { open: () => { opens += 1; return null; } };
  await countingFocus(async () => {
    assertTrue(openNoteWindow(7, { changes, presence, win, timers, screen: SCREENS.work, mode: "auto",
      onOpened: () => { shown += 1; } }));
    await Promise.resolve();
  });
  assertEqual(timers.waits(), [], "answered: the wait is off");
  assertEqual(shown, 1, "answered: onOpened once");
  timers.run();
  assertEqual([opens, presence.has("pad"), pad.opened], [0, true, [7]]);
  const answer = pad.changes.sent.find((message) => message.type === "opened");
  assertEqual(answer.from, "pad");
});

test("notepad fixes: with two note windows each open goes to one: this page's own, else the last heard", async () => {
  const bus = makeBus();
  const changes = bus();
  const presence = new Presence("note", changes);
  const timers = fakeTimers();
  const own = fakeOpened();
  const win = { open: () => own };
  await countingFocus(async () => {
    // Opened in the first moments, before the notepad said it is there.
    assertTrue(openNoteWindow(7, { changes, presence, win, timers, screen: SCREENS.work, mode: "auto" }));
    const ownChanges = bus();
    const ownId = announceWindow("note", ownChanges, own);
    assertTrue(own.loads[0].endsWith(`&win=${ownId}`), "its id came from its URL");
    const ownApp = noteApp(ownChanges, ownId);
    const pad = noteApp(bus(), "pad");
    announceWindow("note", pad.changes, { addEventListener() {} }, { id: "pad" });
    assertEqual(presence.latest(), "pad");
    openNoteWindow(8, { changes, presence, win, timers, screen: SCREENS.work, mode: "auto" });
    await Promise.resolve();
    assertEqual(changes.sent.at(-1).target, ownId);
    assertEqual([ownApp.opened, pad.opened], [[8], []], "the notepad ignores it");
    // Its own window closed: the one heard last takes the next.
    own.closed = true;
    openNoteWindow(9, { changes, presence, win: { open: () => null }, timers, screen: SCREENS.work, mode: "auto" });
    await Promise.resolve();
    assertEqual(changes.sent.at(-1).target, "pad");
    assertEqual([ownApp.opened, pad.opened], [[8], [9]]);
    assertEqual(timers.waits(), [], "the notepad answered");
  });
});

test("notepad fixes: an open with no target is taken by any note window", async () => {
  const bus = makeBus();
  const first = noteApp(bus(), "a");
  const second = noteApp(bus(), "b");
  await countingFocus(async () => {
    await first.onMessage({ type: "open", to: "note", id: 5 });
    await second.onMessage({ type: "open", to: "note", id: 5 });
  });
  assertEqual([first.opened, second.opened], [[5], [5]]);
  assertEqual(first.changes.sent, [], "no ask: no answer");
});

test("busy notepad: isLate drops an asked open over ACCEPT_MS old, never one with no ask or no sent", () => {
  assertEqual([ACCEPT_MS, ANSWER_MS - ACCEPT_MS], [300, 100], "accept 300 ms, 100 ms left for the answer's trip back");
  const asked = { type: "open", to: "note", id: 7, ask: "a", sent: 1000 };
  assertEqual([isLate(asked, 1000), isLate(asked, 1300), isLate(asked, 1301)], [false, false, true]);
  assertEqual(isLate({ type: "open", to: "note", id: 7, sent: 1000 }, 5000), false, "no ask: a window this page opened");
  assertEqual(isLate({ type: "open", to: "note", id: 7, ask: "a" }, 5000), false, "no sent: an older sender");
});

test("busy notepad: an asked open 350 ms old gets no answer and no load; at 100 ms both", async () => {
  const clock = { now: 1000 };
  const late = noteApp(makeBus()(), "pad");
  const prompt = noteApp(makeBus()(), "pad");
  const message = { type: "open", to: "note", id: 7, at: null, target: "pad", ask: "a", sent: 1000 };
  await withClock(clock, () => countingFocus(async () => {
    clock.now = 1350;
    await late.onMessage(message);
    clock.now = 1100;
    await prompt.onMessage(message);
  }));
  assertEqual([late.opened, late.changes.sent], [[], []], "late: dropped");
  assertEqual(prompt.opened, [7]);
  assertEqual(prompt.changes.sent, [{ type: "opened", ask: "a", from: "pad" }]);
});

test("busy notepad: a notepad held back 450 ms: the main window's fallback opens, the note loads once", async () => {
  const clock = { now: 1000 };
  const bus = makeBus();
  const changes = bus();
  const presence = new Presence("note", changes);
  // The notepad's main thread is busy: what it hears waits in a queue until it is free.
  const padChanges = bus();
  const held = [];
  const pad = { role: "note", windowId: "pad", changes: padChanges, opened: [], tree: { has: () => true },
    refreshTree: async () => {}, openFromHub: async (id) => { pad.opened.push(id); } };
  pad.onMessage = NotesApp.prototype.onMessage;
  padChanges.listen((message) => held.push(message));
  announceWindow("note", padChanges, { addEventListener() {} }, { id: "pad" });
  presence.ask();
  const timers = fakeTimers();
  const fallback = fakeOpened();
  let opens = 0;
  let shown = 0;
  const win = { open: () => { opens += 1; return fallback; } };
  await withClock(clock, () => countingFocus(async () => {
    assertTrue(openNoteWindow(7, { changes, presence, win, timers, screen: SCREENS.work, mode: "auto",
      onOpened: () => { shown += 1; } }));
    const asked = changes.sent.at(-1);
    assertEqual([asked.ask !== undefined, asked.sent], [true, 1000], "the open carries ask and sent");
    clock.now = 1400;
    timers.run();
    assertEqual([opens, shown], [1, 1], "no answer in ANSWER_MS: a note window of its own");
    clock.now = 1450;
    for (const message of held.splice(0)) await pad.onMessage(message);
  }));
  assertEqual(pad.opened, [], "the late open is dropped");
  assertEqual(padChanges.sent.filter((message) => message.type === "opened"), [], "and not answered");
  assertEqual(fallback.loads.length, 1, "the note loads in exactly one window");
  assertTrue(fallback.loads[0].startsWith("/note.html?note=7&win="), fallback.loads[0]);
  fallback.closed = true;
});
