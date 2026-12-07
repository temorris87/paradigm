// Which of the app's windows are open, told on the windows' channel (connection/changes.js).
// The notepad the server opens at launch (spec 110) is in another browser group from the main
// window: window.open("", name) can't find it, and it has no opener. So each window says it is
// there, the same way as live-ask / live:
//
//   announceWindow(role, changes, win)   role "note" or "main": sends "<role>-here" now, again
//                                        when asked ("<role>-ask") or back from the page cache,
//                                        and "<role>-gone" on pagehide
//   watchWindows(role, changes)          the other window's Presence: asks once, then follows
//                                        its here and gone messages; kept for watching(role)
//   watching(role)                       that Presence, or null (none started in this window)
//
//   presence.present                     true while a window of the role is there
//   presence.answered(ms)                resolves true once one is, false after ms
//
// Every message carries from: one id per window, so two main windows (two tabs) are told apart:
// one going doesn't make the other look gone.
const watchers = new Map();

export function announceWindow(role, changes, win = window, { id = newId() } = {}) {
  const here = () => changes.send({ type: `${role}-here`, from: id });
  changes.listen((message) => {
    if (message.type === `${role}-ask`) here();
  });
  win.addEventListener("pagehide", () => changes.send({ type: `${role}-gone`, from: id }));
  // A page kept in the back-forward cache comes back without loading: it is there again.
  win.addEventListener("pageshow", (event) => {
    if (event.persisted) here();
  });
  here();
  return id;
}

export class Presence {
  constructor(role, changes, { timers = globalThis } = {}) {
    this.role = role;
    this.changes = changes;
    this.timers = timers;
    this.windows = new Set();
    this.waiting = new Set();
    changes.listen((message) => this.heard(message));
  }

  get present() {
    return this.windows.size > 0;
  }

  ask() {
    this.changes.send({ type: `${this.role}-ask` });
    return this;
  }

  heard(message) {
    if (message.type === `${this.role}-here`) {
      this.windows.add(message.from ?? "");
      for (const resolve of [...this.waiting]) resolve(true);
    } else if (message.type === `${this.role}-gone`) {
      this.windows.delete(message.from ?? "");
    }
  }

  answered(ms) {
    if (this.present) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = (answer) => {
        this.timers.clearTimeout(timer);
        this.waiting.delete(done);
        resolve(answer);
      };
      const timer = this.timers.setTimeout(() => done(false), ms);
      this.waiting.add(done);
    });
  }
}

export function watchWindows(role, changes, options = {}) {
  const presence = new Presence(role, changes, options).ask();
  watchers.set(role, presence);
  return presence;
}

export function watching(role) {
  return watchers.get(role) ?? null;
}

function newId() {
  if (globalThis.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
