// Spec 110: the window layout at launch (windows/note-window.js mainWindowBox,
// placeMainOnFirstLoad), the windows' presence (windows/note-presence.js) and the notepad asked
// for at launch (windows/launch-layout.js).
import { startWindowLayout } from "../../static/js/windows/launch-layout.js";
import { Presence, announceWindow } from "../../static/js/windows/note-presence.js";
import { mainWindowBox, noteWindowBox, openNoteWindow, placeMainOnFirstLoad, placeOnFirstLoad, showMainWindow,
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
  assertTrue(openNoteWindow(7, { changes, presence, win, screen: SCREENS.work, mode: "auto" }));
  assertEqual(opens, 0);
  assertEqual(changes.sent.at(-1), { type: "open", to: "note", id: 7, at: null });
});

test("presence: with no note window answering, window.open as before", () => {
  const changes = makeBus()();
  const presence = new Presence("note", changes);
  const calls = [];
  const opened = { closed: false, location: { href: "about:blank", replace: (url) => calls.push(["load", url]) },
    focus: () => calls.push(["focus"]), moveTo() {}, resizeTo() {} };
  const win = { open: (url, name) => { calls.push(["open", url, name]); return opened; } };
  assertTrue(openNoteWindow(7, { changes, presence, win, screen: SCREENS.work, mode: "auto" }));
  assertEqual(calls, [["open", "", "paradigm-note"], ["load", "/note.html?note=7"], ["focus"]]);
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
