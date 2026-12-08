// The two windows: the main window (dashboards, Home, People, Meetings, the calendar, the
// timesheet; Tyson keeps it on the left 2/3 of the screen) and the note window, where notes
// are written. There is one note window: opening a note reuses it.
//
// Where the note window goes depends on the screen the main window is on:
//   a wide screen (an ultrawide: at least 2400 CSS px wide and over 2.1 times as wide as
//   tall)                         the right third, full height, beside the main window
//   anything else (the laptop)    the whole screen
// In an app window (the launcher's --app window, which has no location bar) the main window
// places itself too, on its first load in the session: the left 2/3 beside the note window on a
// wide screen, the whole available area on a laptop (spec 110). A normal tab can't move itself,
// so it is left where it is. The notepad (the server opens it at launch, note.html?notepad=1)
// places itself like a note window the main window opened.
//
//   isWideScreen(screen)                    pure
//   splitsScreen(screen, mode)              whether the windows sit side by side; pure
//   mainWindowBox(screen, mode, { ratio })  the main window's box: left of noteWindowBox's,
//                                           its right edge on the note window's left; pure
//   placeMainOnFirstLoad(win)               the main window, once loaded, in an app window
//   isAppWindow(win)                        no location bar: the launcher's app window
//   noteWindowBox(screen, mode, { border, ratio })   { left, top, width, height }; pure
//     mode: "auto" (the rule above), "split" (always the right third), "full" (always all of it)
//     border: Windows' invisible resize border, which the right third would grow by (left,
//     right, bottom); placing passes 0, see placeNoteWindow; ratio: devicePixelRatio, the left edge
//     moves (by up to 2 px) to a whole CSS px that is also a whole device pixel. Every number
//     is a whole CSS px: moveTo/resizeTo drop fractions, which would open a gap at the right.
//   frameBorder(win)                        that border, estimated from outer - inner; pure
//                                           (measured only: placing doesn't grow by it)
//   isZoomed(win)                           the page zoomed (Ctrl+=): outer - inner is then
//                                           no border, and devicePixelRatio no screen grid; pure
//   placeOnFirstLoad(win)                   the note window, once note.html has loaded
//   forgetPlaced()                          the main window, at start: windows it opens
//                                           don't inherit the note window's "placed" mark
//   placeNoteWindow(win, mode)              places it again (Settings > Note window: Right third)
//   windowMode() / setWindowMode(mode)      the setting, kept per browser
//   openNoteWindow(id, { at, changes, onBlocked, onOpened })   shows a note there; false when popups
//                                           are blocked. A note window this page didn't open
//                                           (the notepad, note-presence.js) gets an "open"
//                                           message instead, with an ask it answers ("opened");
//                                           no answer in ANSWER_MS and it is forgotten and a
//                                           note window opened, onBlocked() if that is refused.
//                                           onOpened() once a window has the note: at once, or
//                                           on the answer or the fallback's open (not if blocked)
//                                           Each open names one note window (target, spec 111):
//                                           the one this page opened while it is open, else
//                                           the one heard last. An asked open carries sent
//                                           (the sender's Date.now()), see isLate
//   isLate(message, now)                    an asked open over ACCEPT_MS old: dropped; pure
//   openNoteWindow({ task }, { changes })   shows a task's notes there (note.html?task=ID)
//   showMainWindow(message, changes)        brings the main window forward with a message:
//                                           { type: "show", id } (a hub's dashboard) or
//                                           { type: "view", key } (Home, People...); with no
//                                           opener and a main window there (note-presence.js)
//                                           the message alone, never a second main window
import { newId, watching } from "./note-presence.js";

export const NOTE_SHARE = 1 / 3;
export const WIDE_MIN_WIDTH = 2400;
export const WIDE_MIN_RATIO = 2.1;
export const NOTE_WINDOW = "paradigm-note";
export const MAIN_WINDOW = "paradigm-main";
// How long a note window this page didn't open has to answer an open: as changes.ask.
export const ANSWER_MS = 400;
// How old an asked open may be when a note window acts on it (spec 112): a busy notepad that
// gets it later drops it, as the main window has given up and opened its own by then. The
// 100 ms between the two covers the answer's trip back.
export const ACCEPT_MS = 300;
export const BLOCKED = "E: the browser blocked the note window: allow popups for this address";
export const WINDOW_MODES = [
  { key: "auto", label: "By Screen", help: "on a wide screen the app on the left 2/3 and notes on the right third; on a laptop both the whole screen" },
  { key: "split", label: "Right Third", help: "always the app on the left 2/3 and notes on the right third, a notepad open at launch" },
  { key: "full", label: "Whole Screen", help: "both windows the whole screen, no notepad at launch" },
];
export const MAX_FRAME_BORDER = 10;
const MODE_KEY = "paradigm.noteWindow";
const PLACED_KEY = "paradigm.noteWindowPlaced";
const MAIN_PLACED_KEY = "paradigm.mainWindowPlaced";

export function isWideScreen(screen) {
  const width = screen.availWidth ?? screen.width ?? 0;
  const height = screen.availHeight ?? screen.height ?? 1;
  return width >= WIDE_MIN_WIDTH && width / Math.max(height, 1) >= WIDE_MIN_RATIO;
}

/** Whether the note window goes on the right third, beside the main window, or over it. */
export function splitsScreen(screen, mode = "auto") {
  return mode === "split" || (mode === "auto" && isWideScreen(screen));
}

/** The main window's box: the whole available area, or the left of it up to the note window's
 * left edge (the same device-pixel rounding, so the two meet with no gap). */
export function mainWindowBox(screen, mode = "auto", { ratio = 1 } = {}) {
  const left = screen.availLeft ?? 0;
  const top = screen.availTop ?? 0;
  const width = screen.availWidth ?? screen.width;
  const height = screen.availHeight ?? screen.height;
  if (!splitsScreen(screen, mode)) return { left, top, width, height };
  const note = noteWindowBox(screen, mode, { ratio });
  return { left, top, width: note.left - left, height };
}

export function noteWindowBox(screen, mode = "auto", { border = 0, ratio = 1 } = {}) {
  const left = screen.availLeft ?? 0;
  const top = screen.availTop ?? 0;
  const width = screen.availWidth ?? screen.width;
  const height = screen.availHeight ?? screen.height;
  if (!splitsScreen(screen, mode)) return { left, top, width, height };
  const share = Math.round(width * NOTE_SHARE);
  // The right edge stays on the screen's (plus the border, off screen); the left edge moves
  // to a whole device pixel, so under 125% scaling it doesn't land between two.
  const right = left + width + border;
  const start = toDevicePixel(left + width - share - border, ratio);
  return { left: start, top, width: right - start, height: height + border };
}

/** Windows 10/11's invisible resize border, one side, in whole CSS px: 0 on the Mac. Page zoom
 * skews it (innerWidth is zoomed, outerWidth isn't): the cap keeps that to a few px. */
export function frameBorder(win) {
  const side = Math.round(frameSide(win));
  return Number.isFinite(side) ? Math.min(Math.max(side, 0), MAX_FRAME_BORDER) : 0;
}

/** Zoomed in, outer - inner is far over any border; zoomed out, it is below 0. */
export function isZoomed(win) {
  const side = frameSide(win);
  return Number.isFinite(side) && (side < 0 || side > MAX_FRAME_BORDER);
}

function frameSide(win) {
  return ((win.outerWidth ?? 0) - (win.innerWidth ?? 0)) / 2;
}

// The nearest whole CSS px (within 2) that is also a whole device pixel: at 125% every 4th
// CSS px is, at 150% every 2nd. Else just the nearest whole CSS px.
const DEVICE_PIXEL_REACH = 2;

function toDevicePixel(value, ratio) {
  const base = Math.round(value);
  if (!(ratio > 0)) return base;
  for (let step = 0; step <= DEVICE_PIXEL_REACH; step += 1) {
    // Left first: a pixel under the main window beats a gap beside it.
    for (const candidate of [base - step, base + step]) {
      if (onDevicePixel(candidate, ratio)) return candidate;
    }
  }
  return base;
}

function onDevicePixel(value, ratio) {
  const device = value * ratio;
  return Math.abs(device - Math.round(device)) < 1e-6;
}

export function windowMode(storage = globalThis.localStorage) {
  const stored = storage?.getItem(MODE_KEY);
  return WINDOW_MODES.some((mode) => mode.key === stored) ? stored : "auto";
}

export function setWindowMode(mode, storage = globalThis.localStorage) {
  storage?.setItem(MODE_KEY, mode);
}

/** The URL the note window loads for a note (at: { field, line } puts the cursor there; win: the
 * window's id, see note-presence.js). */
export function noteWindowUrl(id, at = null, win = null) {
  const params = new URLSearchParams({ note: String(id) });
  if (at) {
    params.set("line", String(at.line));
    if (at.field && at.field !== "body") params.set("field", at.field);
  }
  if (win) params.set("win", win);
  return `/note.html?${params}`;
}

/** The URL the note window loads for a task's notes. */
export function taskNotesUrl(taskId, win = null) {
  const params = new URLSearchParams({ task: String(taskId) });
  if (win) params.set("win", win);
  return `/note.html?${params}`;
}

// The note window this page opened (window.open finds it by name), and its id; a note window
// there that isn't it (the notepad) is reached by message. Owned only while its closed is
// false: a real window's is a boolean, so a stand-in without one never counts.
let openedHere = null;
let openedHereId = null;

export function openNoteWindow(id, { at = null, changes, screen = globalThis.window?.screen, mode = windowMode(),
  presence = watching("note"), win = globalThis.window, timers = globalThis, onBlocked = () => {}, onOpened = () => {} } = {}) {
  // { task }: a task's notes, else a note's id.
  const task = typeof id === "object" && id !== null ? id.task : undefined;
  const url = (winId) => (task === undefined ? noteWindowUrl(id, at, winId) : taskNotesUrl(task, winId));
  const message = task === undefined ? { type: "open", to: "note", id, at } : { type: "open", to: "note", task };
  if (presence?.present && openedHere?.closed !== false) {
    // It loads the note and brings itself forward (notes/app.js onMessage), and answers first.
    const target = presence.latest();
    askOpen(changes, { ...message, target }, timers, onOpened, () => {
      // Closed or crashed without a note-gone: still within the key press's popup allowance.
      presence.forget(target);
      if (openHere(url, message, { changes, screen, mode, win })) onOpened();
      else onBlocked();
    });
    return true;
  }
  const opened = openHere(url, message, { changes, screen, mode, win });
  if (opened) onOpened();
  return opened;
}

/** Sends the open with an ask: answered() runs when a note window answers, noAnswer() when
 * none does in ANSWER_MS. */
function askOpen(changes, message, timers, answered, noAnswer) {
  const ask = newId();
  const asks = asksOf(changes);
  const timer = timers.setTimeout(() => {
    asks.delete(ask);
    noAnswer();
  }, ANSWER_MS);
  asks.set(ask, () => {
    timers.clearTimeout(timer);
    answered();
  });
  changes.send({ ...message, ask, sent: Date.now() });
}

/** An asked open sent over ACCEPT_MS ago (both windows share the machine's clock). One with no
 * ask (to a window this page opened) or no sent (an older sender) is never late. */
export function isLate(message, now) {
  if (message.ask === undefined || typeof message.sent !== "number") return false;
  return now - message.sent > ACCEPT_MS;
}

// One "opened" listener per channel: the asks waiting there, by id.
const askLists = new WeakMap();

function asksOf(changes) {
  let asks = askLists.get(changes);
  if (!asks) {
    asks = new Map();
    askLists.set(changes, asks);
    changes.listen((message) => {
      if (message.type !== "opened") return;
      const answered = asks.get(message.ask);
      asks.delete(message.ask);
      answered?.();
    });
  }
  return asks;
}

/** The note window by name: a new one loads the URL (named by a new id), one already open gets
 * the message, named for it alone so a second note window (the notepad) leaves it be. */
function openHere(url, message, { changes, screen, mode, win }) {
  const box = noteWindowBox(screen, mode);
  const features = `popup=yes,left=${box.left},top=${box.top},width=${box.width},height=${box.height}`;
  // An empty URL finds the named window without reloading it, if it is open.
  const note = win.open("", NOTE_WINDOW, features);
  if (!note) return false;
  if (note !== openedHere) openedHereId = null;
  openedHere = note;
  if (isBlank(note)) {
    openedHereId = newId();
    note.location.replace(url(openedHereId));
    place(note, box);
  } else {
    openedHereId = windowIdOf(note) ?? openedHereId;
    // Its id unknown (this page reloaded since it opened it): any note window takes the open.
    changes.send(openedHereId ? { ...message, target: openedHereId } : message);
  }
  note.focus();
  return true;
}

/** The id a loaded note window announced with (note-presence.js announceWindow). */
function windowIdOf(note) {
  try {
    return note.paradigmWindowId ?? null;
  } catch {
    return null;
  }
}

export function showMainWindow(message, changes, { presence = watching("main"), win = globalThis.window } = {}) {
  changes.send({ ...message, to: "main" });
  // The opener is the main window when it opened this one; else find it by name.
  let main = win.opener && !win.opener.closed ? win.opener : null;
  // No opener (the notepad, opened by the server): a main window that said it is there has the
  // message; opening by name would make a second one, as it is in another browser group.
  if (!main && presence?.present) return true;
  if (!main) {
    main = win.open("", MAIN_WINDOW);
    if (main && isBlank(main)) {
      const flag = message.folderId ? `${message.key}=${encodeURIComponent(message.folderId)}` : message.key;
      const url = message.type === "show" ? `/?note=${encodeURIComponent(message.id)}` : `/?${flag}`;
      main.location.replace(url);
    }
  }
  // Browsers may refuse to raise another window: then it is Alt-Tab.
  main?.focus();
  return Boolean(main);
}

/** Once note.html has loaded: the box again, now that the frame can be measured. Only in a
 * window the app opened, and only on its first load (a reload or the next note leaves it be). */
export function placeOnFirstLoad(win = window, { storage = win.sessionStorage, mode = windowMode() } = {}) {
  if (!(win.opener || isNotepad(win)) || storage?.getItem(PLACED_KEY)) return false;
  storage?.setItem(PLACED_KEY, "1");
  placeNoteWindow(win, mode);
  return true;
}

/** The notepad the server opened at launch (note.html?notepad=1): it has no opener. */
function isNotepad(win) {
  try {
    return new URLSearchParams(win.location?.search ?? "").get("notepad") === "1";
  } catch {
    return false;
  }
}

/** The launcher's app window has no location bar; a normal tab can't move itself. */
export function isAppWindow(win = window) {
  return win.locationbar?.visible === false;
}

/** The main window, once loaded: on its first load in the session, in an app window only, it
 * moves to its box. After that a window moved by hand stays; a reload doesn't move it back. */
export function placeMainOnFirstLoad(win = window, { storage = win.sessionStorage, mode = windowMode() } = {}) {
  if (!isAppWindow(win) || storage?.getItem(MAIN_PLACED_KEY)) return false;
  storage?.setItem(MAIN_PLACED_KEY, "1");
  const ratio = isZoomed(win) ? 1 : win.devicePixelRatio ?? 1;
  place(win, mainWindowBox(win.screen, mode, { ratio }));
  return true;
}

/** A window opened with window.open starts with a copy of its opener's sessionStorage. A main
 * window the note window opened would hand the mark on to the next note window it opens, which
 * would then skip its first-load place: so the main window drops it at start. */
export function forgetPlaced(storage = globalThis.sessionStorage) {
  storage?.removeItem(PLACED_KEY);
}

/** Places the note window by mode. It doesn't grow by the invisible border: Chrome (Blink)
 * clamps every moveTo/resizeTo rect to screen.avail*, so a box past the screen's edge is pulled
 * back in, 8 px over the main window, and loses its extra height. */
export function placeNoteWindow(win = window, mode = windowMode()) {
  // Zoomed, devicePixelRatio is the zoom times the screen's scaling: no grid to round to.
  const ratio = isZoomed(win) ? 1 : win.devicePixelRatio ?? 1;
  place(win, noteWindowBox(win.screen, mode, { ratio }));
}

function isBlank(win) {
  try {
    return win.location.href === "about:blank";
  } catch {
    return true;
  }
}

function place(win, box) {
  // The features place it; this makes the outer size (frame included) fit too. Chrome clamps
  // each step to the screen: a window wider than its box is held at the left edge by the
  // first move, so it moves again once it has its size.
  try {
    win.moveTo(box.left, box.top);
    win.resizeTo(box.width, box.height);
    win.moveTo(box.left, box.top);
  } catch {
    // Some browsers refuse: the features still placed it.
  }
}
