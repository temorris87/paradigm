// The main window at launch (spec 110): it says it is there, follows the note window
// (note-presence.js), and on its first load in an app window moves to its box (note-window.js
// mainWindowBox). When the windows sit side by side and no note window answers, it asks the
// server for the notepad: a page can't open a window nobody clicked for, so the server opens it.
//
//   startWindowLayout(changes, { win, api, mode, wait })   -> Promise<boolean>: notepad asked for
import { windowsApi } from "./api.js";
import { announceWindow, watchWindows } from "./note-presence.js";
import { placeMainOnFirstLoad, splitsScreen, windowMode } from "./note-window.js";

// As long as connection/changes.js waits for an answer.
export const NOTE_ANSWER_MS = 400;

export async function startWindowLayout(changes, { win = window, api = windowsApi, mode = windowMode(),
  wait = NOTE_ANSWER_MS } = {}) {
  announceWindow("main", changes, win);
  const notes = watchWindows("note", changes);
  // Placed once loaded: the frame can be measured then, as the note window does.
  await loaded(win);
  if (!placeMainOnFirstLoad(win, { mode })) return false;
  // A laptop, or Whole Screen: only the main window at launch.
  if (!splitsScreen(win.screen, mode)) return false;
  if (await notes.answered(wait)) return false;
  try {
    await api.notepad();
    return true;
  } catch {
    // 429 (a reload within 10 s) or the server away: no notepad this time.
    return false;
  }
}

function loaded(win) {
  if (win.document?.readyState === "complete") return Promise.resolve();
  return new Promise((resolve) => win.addEventListener("load", resolve, { once: true }));
}
